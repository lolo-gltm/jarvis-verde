package com.jarvisverde.app

import android.Manifest
import android.app.AlertDialog
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.Bundle
import android.provider.Settings
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.ConsoleMessage
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebResourceResponse
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.lifecycleScope
import androidx.webkit.WebViewAssetLoader
import com.jarvisverde.app.ai.GroqClient
import com.jarvisverde.app.actions.ActionExecutor
import com.jarvisverde.app.capture.ScreenCaptureService
import com.jarvisverde.app.scheduling.ReminderScheduler
import com.jarvisverde.app.scheduling.ReminderStore
import com.jarvisverde.app.triggers.BluetoothTriggerStore
import com.jarvisverde.app.notifications.JarvisNotificationListenerService
import com.jarvisverde.app.notifications.NotificationVault
import com.jarvisverde.app.overlay.FloatingBubbleService
import com.jarvisverde.app.projects.ProjectWorkspace
import com.jarvisverde.app.security.AppDataVault
import com.jarvisverde.app.security.GroqApiKeyVault
import com.jarvisverde.app.voice.VoiceCommandController
import com.jarvisverde.app.voice.WakeWordService
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.ByteArrayInputStream

/** Android host reconstructed from the supplied APKs; the original Kotlin project was not included. */
class MainActivity : ComponentActivity() {
    private lateinit var webView: WebView
    private lateinit var nativeBridge: NativeBridge
    private lateinit var voiceController: VoiceCommandController
    private lateinit var assetLoader: WebViewAssetLoader
    private var pendingFileChooser: ValueCallback<Array<Uri>>? = null
    private var receiverRegistered = false
    private var activityReceiver: BroadcastReceiver? = null
    private var pendingAssistantLaunch = false
    private var pageLoaded = false
    private var pendingShared: String? = null
    private var pendingTriggerRoutine: String? = null
    /** At most one Android-owned approval dialog may be pending at a time. */
    private var pendingActionConfirmationId: String? = null
    private var pendingActionDialog: AlertDialog? = null

    internal val secureAppData by lazy { AppDataVault(applicationContext) }
    internal val groqKeyVault by lazy { GroqApiKeyVault(applicationContext) }
    internal val notificationVault by lazy { NotificationVault(applicationContext) }
    internal val groqClient by lazy { GroqClient(groqKeyVault) }
    internal val actionExecutor by lazy { ActionExecutor(this) }
    internal val reminderStore by lazy { ReminderStore(applicationContext) }
    internal val bluetoothTriggers by lazy { BluetoothTriggerStore(applicationContext) }
    internal val projects by lazy { ProjectWorkspace(applicationContext) }
    private var pendingProjectDialog: AlertDialog? = null
    internal val tts by lazy { MotorTts(applicationContext) { status, message -> callJs("onJarvisNativeTtsStatus", status, message) } }

    private val audioPermissionLauncher = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) {
            callJs("onJarvisNativeVoiceStatus", false, "Permiso de micrófono concedido. Volvé a tocar el micrófono.")
        } else {
            callJs("onJarvisNativeVoiceStatus", false, "El permiso de micrófono fue rechazado.")
        }
    }

    private val notificationPermissionLauncher = registerForActivityResult(ActivityResultContracts.RequestPermission()) { /* Service state is reported separately. */ }

    private val bluetoothPermissionLauncher = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        callJs("onJarvisNativeNotice", if (granted) "Permiso de Bluetooth concedido. Repetí el comando." else "Sin permiso de Bluetooth no puedo detectar el dispositivo.")
    }

    private val screenCaptureLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val data = result.data
        if (result.resultCode == RESULT_OK && data != null) {
            runCatching { ScreenCaptureService.start(this, result.resultCode, data) }
                .onFailure { callJs("onJarvisNativeScreenCaptureError", it.message ?: "No se pudo iniciar el servicio de captura.") }
        } else {
            callJs("onJarvisNativeScreenCaptureError", "Cancelaste el permiso de captura de pantalla. No se tomó ninguna imagen.")
        }
    }

    private val fileChooserLauncher = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        val callback = pendingFileChooser
        pendingFileChooser = null
        callback?.onReceiveValue(if (uri == null) null else arrayOf(uri))
    }

    // ---------- 2.9: proyectos del teléfono ----------
    private val projectFileLauncher = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri == null) { callJs("onJarvisNativeProjectOpened", JSONObject().put("ok", false).put("cancelled", true).toString()); return@registerForActivityResult }
        projects.takePermission(uri, write = true)
        openProjectUri(uri, null)
    }

    private val projectFolderLauncher = registerForActivityResult(ActivityResultContracts.OpenDocumentTree()) { uri ->
        if (uri == null) { callJs("onJarvisNativeProjectFolder", JSONObject().put("ok", false).put("cancelled", true).toString()); return@registerForActivityResult }
        projects.takePermission(uri, write = true)
        projects.setFolder(uri)
        lifecycleScope.launch {
            val result = withContext(Dispatchers.IO) {
                runCatching { projects.listFolder().put("ok", true) }
                    .getOrElse { JSONObject().put("ok", false).put("error", it.message ?: "No pude leer la carpeta.") }
            }
            callJs("onJarvisNativeProjectFolder", result.toString())
        }
    }

    private val projectCopyLauncher = registerForActivityResult(ActivityResultContracts.CreateDocument("text/plain")) { uri ->
        if (uri == null) { callJs("onJarvisNativeProjectResult", "copy", JSONObject().put("ok", false).put("cancelled", true).put("error", "No se guardó la copia.").toString()); return@registerForActivityResult }
        lifecycleScope.launch {
            val result = withContext(Dispatchers.IO) {
                runCatching { projects.writeCopyTo(uri); JSONObject().put("ok", true).put("detail", "Copia guardada.") }
                    .getOrElse { JSONObject().put("ok", false).put("error", it.message ?: "No pude guardar la copia.") }
            }
            callJs("onJarvisNativeProjectResult", "copy", result.toString())
        }
    }

    internal fun pickProjectFile() = runOnUiThread {
        runCatching { projectFileLauncher.launch(arrayOf("text/*", "application/javascript", "application/json", "application/xml", "image/svg+xml", "application/octet-stream", "*/*")) }
            .onFailure { callJs("onJarvisNativeProjectOpened", JSONObject().put("ok", false).put("error", "No se pudo abrir el selector de archivos.").toString()) }
    }

    internal fun pickProjectFolder() = runOnUiThread {
        runCatching { projectFolderLauncher.launch(null) }
            .onFailure { callJs("onJarvisNativeProjectFolder", JSONObject().put("ok", false).put("error", "No se pudo abrir el selector de carpetas.").toString()) }
    }

    internal fun saveProjectCopy(suggestedName: String) = runOnUiThread {
        runCatching { projectCopyLauncher.launch(suggestedName.ifBlank { "proyecto-jarvis.html" }) }
            .onFailure { callJs("onJarvisNativeProjectResult", "copy", JSONObject().put("ok", false).put("error", "No se pudo abrir el selector para guardar.").toString()) }
    }

    internal fun openProjectUri(uri: Uri, displayName: String?) {
        lifecycleScope.launch {
            val result = withContext(Dispatchers.IO) {
                runCatching { projects.open(uri, displayName).put("ok", true) }
                    .getOrElse { JSONObject().put("ok", false).put("error", if (it is SecurityException) "Perdí el permiso para ese archivo. Volvé a elegirlo." else it.message ?: "No pude abrir el archivo.") }
            }
            callJs("onJarvisNativeProjectOpened", result.toString())
        }
    }

    /** Escribir en tus archivos siempre pasa por un diálogo de Android; la IA no puede aprobarlo. */
    internal fun confirmProjectWrite(requestId: String, editsJson: String, undo: Boolean) {
        val report = if (undo) null else runCatching { projects.preview(editsJson) }.getOrElse { error ->
            callJs("onJarvisNativeProjectResult", requestId, JSONObject().put("ok", false).put("error", error.message ?: "Cambios inválidos.").toString())
            return
        }
        if (report != null && !report.optBoolean("ok")) {
            callJs("onJarvisNativeProjectResult", requestId, report.toString())
            return
        }
        val fileName = projects.info().optString("name")
        runOnUiThread {
            if (isFinishing || isDestroyed || !lifecycle.currentState.isAtLeast(androidx.lifecycle.Lifecycle.State.RESUMED) || pendingProjectDialog?.isShowing == true) {
                callJs("onJarvisNativeProjectResult", requestId, JSONObject().put("ok", false).put("cancelled", true).put("error", "No pude mostrar la autorización. Probá de nuevo.").toString())
                return@runOnUiThread
            }
            var resolved = false
            val count = report?.optJSONArray("results")?.length() ?: 0
            val message = if (undo) "Voy a devolver “$fileName” a cómo estaba antes del último cambio." else "Voy a aplicar $count cambio(s) en “$fileName”.\n\nAntes de escribir guardo una copia dentro de JARVIS para que puedas deshacerlo."
            val dialog = AlertDialog.Builder(this)
                .setTitle(if (undo) "¿Deshacer el cambio?" else "¿Modificar tu proyecto?")
                .setMessage("$message\n\nLa IA no puede aprobarlo por vos.")
                .setPositiveButton(if (undo) "Deshacer" else "Guardar cambios") { _, _ ->
                    resolved = true
                    lifecycleScope.launch {
                        val result = withContext(Dispatchers.IO) {
                            runCatching { if (undo) projects.undo().put("ok", true) else projects.apply(editsJson) }
                                .getOrElse { JSONObject().put("ok", false).put("error", it.message ?: "No pude guardar el archivo.") }
                        }
                        callJs("onJarvisNativeProjectResult", requestId, result.toString())
                    }
                }
                .setNegativeButton("Cancelar") { _, _ -> }
                .create()
            dialog.setOnDismissListener {
                pendingProjectDialog = null
                if (!resolved) callJs("onJarvisNativeProjectResult", requestId, JSONObject().put("ok", false).put("cancelled", true).put("error", "Cancelaste el cambio. El archivo quedó igual.").toString())
            }
            pendingProjectDialog = dialog
            dialog.show()
            hardenDialogTouches(dialog)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        pendingAssistantLaunch = intent?.getBooleanExtra(EXTRA_FROM_ASSISTANT, false) == true
        captureIncoming(intent)
        configureWindow()
        configureWebView()
        configureNativeControllers()
        registerNativeEventReceiver()
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (::webView.isInitialized && webView.canGoBack()) webView.goBack() else finish()
            }
        })

        if (savedInstanceState == null) {
            webView.loadUrl(APP_URL)
        } else {
            val restored = webView.restoreState(savedInstanceState)
            if (restored == null || webView.url != APP_URL) {
                webView.stopLoading()
                webView.clearHistory()
                webView.loadUrl(APP_URL)
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.getBooleanExtra(EXTRA_FROM_ASSISTANT, false)) {
            pendingAssistantLaunch = true
            dispatchAssistantLaunch()
        }
        captureIncoming(intent)
        dispatchIncoming()
    }

    /** Texto compartido desde otra app (acción voluntaria del usuario) o rutina elegida desde una notificación. */
    private fun captureIncoming(source: Intent?) {
        if (source == null) return
        if (source.action == Intent.ACTION_SEND && source.type?.startsWith("text/") == true) {
            source.getStringExtra(Intent.EXTRA_TEXT)?.takeIf { it.isNotBlank() }?.let { pendingShared = it.take(8_000) }
            source.removeExtra(Intent.EXTRA_TEXT)
        }
        source.getStringExtra(EXTRA_TRIGGER_ROUTINE)?.takeIf { it.isNotBlank() }?.let {
            pendingTriggerRoutine = it.take(60)
            source.removeExtra(EXTRA_TRIGGER_ROUTINE)
        }
    }

    private fun dispatchIncoming() {
        if (!pageLoaded) return
        pendingShared?.let { pendingShared = null; callJs("onJarvisNativeShared", it) }
        pendingTriggerRoutine?.let { pendingTriggerRoutine = null; callJs("onJarvisNativeTrigger", it) }
    }

    internal fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) runOnUiThread { notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS) }
    }

    internal fun bluetoothPermissionGranted(): Boolean =
        Build.VERSION.SDK_INT < 31 || ContextCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED

    internal fun requestBluetoothPermission() {
        if (Build.VERSION.SDK_INT >= 31) runOnUiThread { bluetoothPermissionLauncher.launch(Manifest.permission.BLUETOOTH_CONNECT) }
    }

    internal fun openExactAlarmSettings() {
        runOnUiThread {
            runCatching {
                if (Build.VERSION.SDK_INT >= 31) startActivity(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:$packageName")))
            }
        }
    }

    /** Espera a que la interfaz esté lista y entrega una única activación desde el asistente Android. */
    private fun dispatchAssistantLaunch() {
        if (!pendingAssistantLaunch || !pageLoaded) return
        pendingAssistantLaunch = false
        callJs("onJarvisNativeAssistantLaunch")
    }

    private fun configureWindow() {
        window.statusBarColor = Color.rgb(2, 17, 14)
        window.navigationBarColor = Color.rgb(2, 17, 14)
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }
    }

    private fun configureWebView() {
        assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(Color.rgb(2, 17, 14))
            layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.databaseEnabled = true
            settings.allowFileAccess = false
            settings.allowFileAccessFromFileURLs = false
            settings.allowUniversalAccessFromFileURLs = false
            // Needed only for the user-selected JSON backup content:// URI.
            settings.allowContentAccess = true
            settings.safeBrowsingEnabled = true
            settings.javaScriptCanOpenWindowsAutomatically = false
            settings.setSupportMultipleWindows(false)
            settings.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
            settings.mediaPlaybackRequiresUserGesture = true
            settings.userAgentString = "${settings.userAgentString} JARVISAndroid/2.7"
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            overScrollMode = WebView.OVER_SCROLL_NEVER
        }

        nativeBridge = NativeBridge(this)
        webView.addJavascriptInterface(nativeBridge, BRIDGE_NAME)
        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                val uri = request?.url ?: return blockedWebResponse()
                val localAsset = uri.scheme == "https" && uri.host == APP_HOST &&
                    uri.path.orEmpty().startsWith("/assets/") && request.method.equals("GET", ignoreCase = true)
                if (localAsset) return assetLoader.shouldInterceptRequest(uri) ?: blockedWebResponse()
                // No direct web request leaves this WebView: Groq is called only from native code with the encrypted key.
                return blockedWebResponse()
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                pageLoaded = url == APP_URL
                if (pageLoaded) {
                    dispatchIncoming()
                    dispatchAssistantLaunch()
                }
            }

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val uri = request?.url ?: return true
                val localPage = uri.scheme == "https" && uri.host == APP_HOST && uri.path.orEmpty().startsWith("/assets/")
                if (localPage && request.isForMainFrame) return false
                if (!request.isForMainFrame) return true
                return openExternalUri(uri)
            }
        }
        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                pendingFileChooser?.onReceiveValue(null)
                pendingFileChooser = filePathCallback
                return try {
                    val wantsImage = fileChooserParams?.acceptTypes?.any { it.startsWith("image/") } == true
                    val wantsBook = fileChooserParams?.acceptTypes?.any { it == ".html" } == true
                    fileChooserLauncher.launch(if (wantsImage) "image/*" else if (wantsBook) "*/*" else "application/json")
                    true
                } catch (_: Exception) {
                    pendingFileChooser = null
                    filePathCallback?.onReceiveValue(null)
                    false
                }
            }

            override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                // Kept available for debugging without forwarding user content to external services.
                return super.onConsoleMessage(consoleMessage)
            }

            override fun onCreateWindow(view: WebView?, isDialog: Boolean, isUserGesture: Boolean, resultMsg: android.os.Message?): Boolean {
                val hit = view?.hitTestResult?.extra ?: return false
                return runCatching { openExternalUri(Uri.parse(hit)) }.getOrDefault(false)
            }
        }

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.rgb(2, 17, 14))
            addView(webView)
        }
        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }
        setContentView(root)
        ViewCompat.requestApplyInsets(root)
    }

    private fun blockedWebResponse(): WebResourceResponse = WebResourceResponse(
        "text/plain", "UTF-8", 403, "Blocked by JARVIS WebView policy",
        mapOf("Cache-Control" to "no-store", "X-Content-Type-Options" to "nosniff"),
        ByteArrayInputStream(ByteArray(0))
    )

    private fun openExternalUri(uri: Uri): Boolean {
        val scheme = uri.scheme?.lowercase() ?: return true
        if (scheme !in setOf("https", "http", "tel", "sms", "geo", "market", "mailto")) return true
        return runCatching {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
            true
        }.getOrElse { false }
    }

    private fun configureNativeControllers() {
        // Initialize TextToSpeech while the Activity is in the foreground.
        tts
        voiceController = VoiceCommandController(
            publishLevel = { level -> callJs("onJarvisNativeRms", level) },
            activity = this,
            publishStatus = { active, message -> callJs("onJarvisNativeVoiceStatus", active, message) },
            publishResult = { transcript -> callJs("onJarvisNativeDictationResult", transcript) }
        )
    }

    private fun registerNativeEventReceiver() {
        activityReceiver = object : BroadcastReceiver() {
            override fun onReceive(context: Context?, intent: Intent?) {
                when (intent?.action) {
                    WakeWordService.ACTION_EVENT -> when (intent.getStringExtra(WakeWordService.EXTRA_EVENT)) {
                        WakeWordService.EVENT_TRANSCRIPT -> callJs("onJarvisNativeWakeResult", intent.getStringExtra(WakeWordService.EXTRA_TEXT).orEmpty())
                        WakeWordService.EVENT_STATUS -> callJs(
                            "onJarvisNativeWakeStatus",
                            intent.getBooleanExtra(WakeWordService.EXTRA_ACTIVE, false),
                            intent.getStringExtra(WakeWordService.EXTRA_TEXT).orEmpty()
                        )
                    }
                    ScreenCaptureService.ACTION_EVENT -> when (intent.getStringExtra(ScreenCaptureService.EXTRA_EVENT)) {
                        ScreenCaptureService.EVENT_CAPTURED -> callJs("onJarvisNativeScreenCapture", intent.getStringExtra(ScreenCaptureService.EXTRA_IMAGE_BASE64).orEmpty())
                        ScreenCaptureService.EVENT_FAILED -> callJs("onJarvisNativeScreenCaptureError", intent.getStringExtra(ScreenCaptureService.EXTRA_ERROR).orEmpty())
                    }
                    JarvisNotificationListenerService.ACTION_EVENT -> callJs("onJarvisNativeNotificationsUpdated")
                    FloatingBubbleService.ACTION_EVENT -> callJs(
                        "onJarvisNativeBubbleStatus",
                        intent.getStringExtra(FloatingBubbleService.EXTRA_STATUS).orEmpty(),
                        intent.getStringExtra(FloatingBubbleService.EXTRA_MESSAGE).orEmpty()
                    )
                }
            }
        }
        val filter = IntentFilter().apply {
            addAction(WakeWordService.ACTION_EVENT)
            addAction(ScreenCaptureService.ACTION_EVENT)
            addAction(JarvisNotificationListenerService.ACTION_EVENT)
            addAction(FloatingBubbleService.ACTION_EVENT)
        }
        ContextCompat.registerReceiver(this, activityReceiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED)
        receiverRegistered = true
    }

    internal fun askGroq(payloadJson: String) {
        lifecycleScope.launch {
            val payload = runCatching { JSONObject(payloadJson) }.getOrNull()
            val requestId = payload?.optString("requestId").orEmpty()
            if (requestId.isBlank()) {
                callJs("onJarvisNativeAIResult", "", JSONObject().put("ok", false).put("error", "Solicitud Groq inválida.").toString())
                return@launch
            }
            try {
                val answer = withContext(Dispatchers.IO) { groqClient.ask(payloadJson) }
                callJs("onJarvisNativeAIResult", requestId, JSONObject().put("ok", true).put("text", answer).toString())
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                callJs(
                    "onJarvisNativeAIResult",
                    requestId,
                    JSONObject().put("ok", false).put("error", error.message ?: "No se pudo consultar Groq.").toString()
                )
            }
        }
    }

    internal fun callJs(functionName: String, vararg args: Any?) {
        if (!::webView.isInitialized || isFinishing || isDestroyed) return
        val encoded = args.joinToString(",") { value ->
            when (value) {
                null -> "null"
                is Boolean, is Number -> value.toString()
                else -> JSONObject.quote(value.toString())
            }
        }
        runOnUiThread {
            if (::webView.isInitialized && !isFinishing && !isDestroyed) {
                webView.evaluateJavascript("window.$functionName && window.$functionName($encoded);", null)
            }
        }
    }

    /** Rejects touches obscured by another window (tapjacking/overlay mitigation). Call after show(). */
    private fun hardenDialogTouches(dialog: AlertDialog) {
        dialog.window?.decorView?.filterTouchesWhenObscured = true
        dialog.getButton(AlertDialog.BUTTON_POSITIVE)?.filterTouchesWhenObscured = true
        dialog.getButton(AlertDialog.BUTTON_NEGATIVE)?.filterTouchesWhenObscured = true
        dialog.getButton(AlertDialog.BUTTON_NEUTRAL)?.filterTouchesWhenObscured = true
    }

    internal fun requestAudioPermission() {
        runOnUiThread {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                audioPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
            }
        }
    }

    internal fun stopVoiceCommand() {
        runCatching { voiceController.stop() }
    }

    private var conversationTurns = 0

    internal fun startConversation() = runOnUiThread {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestAudioPermission()
            return@runOnUiThread
        }
        AlertDialog.Builder(this)
            .setTitle("¿Activar conversación continua?")
            .setMessage("JARVIS volverá a escuchar después de cada respuesta, hasta 20 turnos. Se corta si decís \"listo\" o salís de la app.")
            .setPositiveButton("Activar") { _, _ -> conversationTurns = 20; callJs("onJarvisNativeConversation", true); voiceController.start() }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    internal fun stopConversation() = runOnUiThread {
        conversationTurns = 0
        if (::voiceController.isInitialized) voiceController.stop()
        callJs("onJarvisNativeConversation", false)
    }

    internal fun startVoiceCommand(): String {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestAudioPermission()
            return "PERMISSION_REQUIRED"
        }
        if (!android.speech.SpeechRecognizer.isRecognitionAvailable(this)) return "ERROR:Reconocimiento de voz no disponible."
        if (conversationTurns > 0) {
            conversationTurns--
            runOnUiThread { voiceController.start() }
            return "STARTED"
        }
        runOnUiThread {
            AlertDialog.Builder(this)
                .setTitle("¿Permitir una escucha puntual?")
                .setMessage("JARVIS usará el micrófono para reconocer una sola orden. El audio o la transcripción pueden ser procesados por el servicio de reconocimiento de voz configurado en Android. Esta captura no se envía directamente a Groq.")
                .setPositiveButton("Permitir una vez") { _, _ ->
                    val result = voiceController.start()
                    if (result != "STARTED") callJs("onJarvisNativeVoiceStatus", false, result.removePrefix("ERROR:"))
                }
                .setNegativeButton("Cancelar") { _, _ -> callJs("onJarvisNativeVoiceStatus", false, "No activé el micrófono.") }
                .setOnCancelListener { callJs("onJarvisNativeVoiceStatus", false, "No activé el micrófono.") }
                .show().also(::hardenDialogTouches)
        }
        return "PENDING_CONFIRMATION"
    }

    internal fun startWakeWord(phrase: String): String {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestAudioPermission()
            return "PERMISSION_REQUIRED"
        }
        if (!android.speech.SpeechRecognizer.isRecognitionAvailable(this)) return "ERROR:Reconocimiento de voz no disponible."
        runOnUiThread {
            AlertDialog.Builder(this)
                .setTitle("¿Activar reconocimiento de voz continuo?")
                .setMessage("""JARVIS mantendrá el micrófono activo en segundo plano hasta que lo detengas. Android mostrará una notificación persistente con el botón para apagarlo. El reconocimiento puede usar el proveedor de voz de Android; no envía el audio directamente a Groq.

Frase de activación (se busca en la transcripción): $phrase""")
                .setPositiveButton("Activar escucha") { _, _ ->
                    runCatching {
                        requestNotificationsIfNeeded()
                        WakeWordService.start(this, phrase)
                    }.onFailure { callJs("onJarvisNativeWakeStatus", false, it.message ?: "Android no permitió iniciar la escucha.") }
                }
                .setNegativeButton("No activar") { _, _ -> callJs("onJarvisNativeWakeStatus", false, "La escucha continua quedó desactivada.") }
                .setOnCancelListener { callJs("onJarvisNativeWakeStatus", false, "La escucha continua quedó desactivada.") }
                .show().also(::hardenDialogTouches)
        }
        return "PENDING_CONFIRMATION"
    }

    /** Android-owned, one-action-at-a-time gate. A JS approval alone cannot invoke native phone actions. */
    internal fun confirmAndExecuteAction(requestId: String, requestJson: String) {
        if (requestJson.length > 20_000) {
            callJs("onJarvisNativeActionResult", requestId, JSONObject().put("ok", false).put("error", "Solicitud demasiado grande.").toString())
            return
        }
        val preview = runCatching { actionExecutor.preview(requestJson) }.getOrElse { error ->
            callJs("onJarvisNativeActionResult", requestId, JSONObject().put("ok", false).put("error", error.message ?: "Acción inválida.").toString())
            return
        }
        runOnUiThread {
            if (isFinishing || isDestroyed || !lifecycle.currentState.isAtLeast(androidx.lifecycle.Lifecycle.State.RESUMED)) {
                callJs("onJarvisNativeActionResult", requestId, JSONObject().put("ok", false).put("cancelled", true).put("error", "JARVIS no está visible; no ejecuté la acción.").toString())
                return@runOnUiThread
            }
            if (pendingActionConfirmationId != null) {
                callJs("onJarvisNativeActionResult", requestId, JSONObject().put("ok", false).put("cancelled", true).put("error", "Ya hay otra autorización abierta. Repetí el comando cuando termine.").toString())
                return@runOnUiThread
            }
            pendingActionConfirmationId = requestId
            var resolved = false
            lateinit var dialog: AlertDialog
            fun releasePending() {
                if (pendingActionConfirmationId == requestId) pendingActionConfirmationId = null
                if (pendingActionDialog === dialog) pendingActionDialog = null
            }
            fun rejectPending(message: String) {
                if (resolved) return
                resolved = true
                releasePending()
                callJs("onJarvisNativeActionResult", requestId, JSONObject().put("ok", false).put("cancelled", true).put("error", message).toString())
            }
            dialog = AlertDialog.Builder(this)
                .setTitle("JARVIS solicita permiso")
                .setMessage("""$preview

Esta acción se ejecutará una sola vez. La IA no puede aprobarla por vos.""")
                .setPositiveButton("Permitir una vez") { _, _ ->
                    if (!resolved) {
                        resolved = true
                        releasePending()
                        Thread({
                            val result = actionExecutor.execute(requestJson)
                            callJs("onJarvisNativeActionResult", requestId, result)
                        }, "jarvis-approved-action").start()
                    }
                }
                .setNegativeButton("Cancelar") { _, _ -> rejectPending("Cancelaste la acción.") }
                .create()
            val expiryHandler = Handler(Looper.getMainLooper())
            val expiry = Runnable {
                if (!resolved && dialog.isShowing) {
                    rejectPending("La autorización caducó. No ejecuté la acción.")
                    dialog.dismiss()
                }
            }
            dialog.setOnCancelListener { rejectPending("Cancelaste la acción.") }
            dialog.setOnDismissListener {
                expiryHandler.removeCallbacks(expiry)
                if (!resolved) rejectPending("La autorización se cerró. No ejecuté la acción.")
            }
            pendingActionDialog = dialog
            dialog.show()
            hardenDialogTouches(dialog)
            expiryHandler.postDelayed(expiry, 90_000L)
        }
    }

    internal fun stopWakeWord() {
        runCatching { WakeWordService.stop(this) }
    }

    internal fun requestScreenCapture(): Boolean {
        val manager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as? android.media.projection.MediaProjectionManager
            ?: return false
        return runCatching {
            screenCaptureLauncher.launch(manager.createScreenCaptureIntent())
            true
        }.getOrDefault(false)
    }

    internal fun stopScreenCapture() {
        runCatching { ScreenCaptureService.stop(this) }
    }

    internal fun launchAppSettings() {
        runCatching {
            startActivity(Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
        }
    }

    internal fun launchAssistantSettings() {
        runOnUiThread {
            val preferred = Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS)
            val fallback = Intent(Settings.ACTION_VOICE_INPUT_SETTINGS)
            runCatching {
                startActivity(if (preferred.resolveActivity(packageManager) != null) preferred else fallback)
            }.onFailure {
                runCatching { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))) }
                    .onFailure { error ->
                        Toast.makeText(this, error.message ?: "No se pudieron abrir los ajustes del asistente.", Toast.LENGTH_LONG).show()
                    }
            }
        }
    }

    internal fun launchNotificationSettings() {
        runCatching {
            val intent = if (Build.VERSION.SDK_INT >= 26) {
                Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, packageName)
            } else {
                Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))
            }
            startActivity(intent)
        }
    }

    internal fun hasOverlayPermission(): Boolean = Settings.canDrawOverlays(this)

    internal fun requestOverlayPermission() {
        if (hasOverlayPermission()) return
        runOnUiThread {
            runCatching {
                startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")))
            }.onFailure { Toast.makeText(this, "No pude abrir el permiso de superposición.", Toast.LENGTH_SHORT).show() }
        }
    }

    internal fun setFloatingBubble(enabled: Boolean): String {
        if (enabled && !hasOverlayPermission()) {
            requestOverlayPermission()
            return "PERMISSION_REQUIRED"
        }
        return runCatching {
            if (enabled) FloatingBubbleService.start(this) else FloatingBubbleService.stop(this)
            if (enabled) "STARTING" else "STOPPED"
        }.getOrElse { "ERROR:${it.message ?: "No se pudo cambiar la burbuja flotante."}" }
    }

    internal fun isNotificationAccessEnabled(): Boolean {
        val enabled = Settings.Secure.getString(contentResolver, "enabled_notification_listeners").orEmpty()
        val component = ComponentName(this, JarvisNotificationListenerService::class.java).flattenToString()
        return enabled.split(':').any { it.equals(component, ignoreCase = true) }
    }

    internal fun openNotificationAccessSettings() {
        runCatching { startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) }
            .onFailure { launchNotificationSettings() }
    }

    internal fun securityStatusJson(): String = runCatching {
        JSONObject()
            .put("platform", "android-native")
            .put("overlayPermission", hasOverlayPermission())
            .put("floatingBubbleActive", FloatingBubbleService.isVisible)
            .put("notificationAccess", isNotificationAccessEnabled())
            .put("microphonePermission", ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
            .put("postNotificationsPermission", Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)
            .put("groqConfigured", groqKeyVault.hasKey())
            .put("encryptedStorage", true)
            .put("screenCaptureRequiresConsent", true)
            .toString()
    }.getOrElse { JSONObject().put("error", it.message ?: "No se pudo consultar la seguridad.").toString() }

    internal fun recentNotificationsJson(): String = notificationVault.readJson()

    internal fun clearRecentNotifications() {
        notificationVault.clear()
    }

    internal fun copyText(text: String): String = runCatching {
        val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
        clipboard.setPrimaryClip(android.content.ClipData.newPlainText("JARVIS", text.take(20_000)))
        "OK"
    }.getOrElse { "ERROR:${it.message ?: "No se pudo copiar el texto."}" }

    internal fun shareText(text: String): String {
        runOnUiThread {
            runCatching {
                val intent = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_TEXT, text.take(20_000))
                }
                startActivity(Intent.createChooser(intent, "Compartir desde JARVIS"))
            }.onFailure { Toast.makeText(this, it.message ?: "No se pudo compartir el texto.", Toast.LENGTH_SHORT).show() }
        }
        return "OK"
    }

    internal fun ttsSpeak(text: String, rate: Double): String = tts.speak(text, rate)

    internal fun stopSpeaking() {
        tts.stop()
    }

    internal fun requestNotificationsIfNeeded() {
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    override fun onPause() {
        // A pending approval must not survive after JARVIS leaves the foreground.
        pendingActionDialog?.takeIf { it.isShowing }?.dismiss()
        pendingProjectDialog?.takeIf { it.isShowing }?.dismiss()
        if (conversationTurns > 0) stopConversation()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        if (::webView.isInitialized) {
            callJs("onJarvisNativeSecurityChanged", securityStatusJson())
            callJs("onJarvisNativeNotificationsUpdated")
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        if (::webView.isInitialized) webView.saveState(outState)
        super.onSaveInstanceState(outState)
    }

    override fun onDestroy() {
        if (receiverRegistered) runCatching { unregisterReceiver(activityReceiver) }
        activityReceiver = null
        runCatching { if (::voiceController.isInitialized) voiceController.stop() }
        runCatching { nativeBridge.destroy() }
        runCatching { tts.destroy() }
        if (::webView.isInitialized) {
            webView.removeJavascriptInterface(BRIDGE_NAME)
            webView.stopLoading()
            webView.loadUrl("about:blank")
            webView.clearHistory()
            webView.removeAllViews()
            webView.destroy()
        }
        super.onDestroy()
    }

    companion object {
        private const val BRIDGE_NAME = "JarvisNative"
        private const val APP_HOST = "appassets.androidplatform.net"
        private const val APP_URL = "https://appassets.androidplatform.net/assets/public/index.html"
        const val EXTRA_FROM_ASSISTANT = "com.jarvisverde.app.FROM_ASSISTANT"
        const val EXTRA_TRIGGER_ROUTINE = "com.jarvisverde.app.TRIGGER_ROUTINE"
    }
}
