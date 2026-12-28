package com.jarvisverde.app

import android.webkit.JavascriptInterface
import com.jarvisverde.app.diagnostics.SystemDiagnostics
import org.json.JSONObject

/** Stable JavaScript bridge expected by the recovered 1.4.4 web UI. */
class NativeBridge(private val activity: MainActivity) {
    @JavascriptInterface
    fun askGroq(payloadJson: String) {
        activity.askGroq(payloadJson.take(1_000_000))
    }

    @JavascriptInterface
    fun copyToClipboard(text: String): String = activity.copyText(text)

    @JavascriptInterface
    fun deleteGroqApiKey(): String = runCatching {
        activity.groqKeyVault.clear()
        "OK"
    }.getOrElse { "ERROR:${it.message ?: "No se pudo eliminar la clave."}" }

    @JavascriptInterface
    fun groqKeyStatus(): String = runCatching {
        JSONObject().put("configured", activity.groqKeyVault.hasKey()).toString()
    }.getOrElse {
        JSONObject().put("configured", false).put("error", it.message ?: "No se pudo consultar el estado de la clave.").toString()
    }

    @JavascriptInterface
    fun getPlatform(): String = "android-native"

    @JavascriptInterface
    fun loadAppState(): String = runCatching { activity.secureAppData.read() }
        .getOrElse { "ERROR:${it.message ?: "No se pudieron leer los datos cifrados."}" }

    @JavascriptInterface
    fun openAppSettings() {
        activity.runOnUiThread { activity.launchAppSettings() }
    }

    @JavascriptInterface
    fun openAssistantSettings() {
        activity.launchAssistantSettings()
    }

    @JavascriptInterface
    fun openNotificationSettings() {
        activity.runOnUiThread { activity.launchNotificationSettings() }
    }

    @JavascriptInterface
    fun saveAppState(json: String): String = runCatching {
        require(json.length <= 3_000_000) { "Los datos de JARVIS superan el límite seguro." }
        JSONObject(json) // Reject malformed state before encrypting it.
        activity.secureAppData.save(json)
        "OK"
    }.getOrElse { "ERROR:${it.message ?: "No se pudieron guardar los datos cifrados."}" }

    @JavascriptInterface
    fun saveGroqApiKey(key: String): String = runCatching {
        activity.groqKeyVault.save(key)
        "OK"
    }.getOrElse { "ERROR:${it.message ?: "No se pudo guardar la clave Groq."}" }

    @JavascriptInterface
    fun floatingBubbleStatus(): String = JSONObject()
        .put("permission", activity.hasOverlayPermission())
        .put("active", com.jarvisverde.app.overlay.FloatingBubbleService.isVisible)
        .toString()

    @JavascriptInterface
    fun setFloatingBubble(enabled: Boolean): String = activity.setFloatingBubble(enabled)

    @JavascriptInterface
    fun requestOverlayPermission() {
        activity.runOnUiThread { activity.requestOverlayPermission() }
    }

    @JavascriptInterface
    fun notificationAccessStatus(): String = JSONObject()
        .put("enabled", activity.isNotificationAccessEnabled())
        .toString()

    @JavascriptInterface
    fun mediaPlaybackStatus(provider: String): String = runCatching {
        com.jarvisverde.app.media.MediaSessionAccess.status(activity, provider.take(24).lowercase())
    }.getOrElse {
        JSONObject().put("ok", false).put("error", it.message ?: "No se pudo consultar la reproducción multimedia.").toString()
    }

    @JavascriptInterface
    fun openNotificationAccessSettings() {
        activity.runOnUiThread { activity.openNotificationAccessSettings() }
    }

    @JavascriptInterface
    fun recentNotifications(): String = runCatching { activity.recentNotificationsJson() }
        .getOrElse { JSONObject().put("ok", false).put("error", it.message ?: "No se pudieron leer los avisos cifrados.").toString() }

    @JavascriptInterface
    fun clearRecentNotifications(): String = runCatching {
        activity.clearRecentNotifications()
        "OK"
    }.getOrElse { "ERROR:${it.message ?: "No se pudieron borrar las notificaciones."}" }

    @JavascriptInterface
    fun securityStatus(): String = activity.securityStatusJson()

    @JavascriptInterface
    fun shareText(text: String): String = activity.shareText(text)

    @JavascriptInterface
    fun speakText(text: String, rate: Double): String = activity.ttsSpeak(text, rate)

    @JavascriptInterface
    fun startScreenCapture(): String {
        activity.runOnUiThread {
            if (!activity.requestScreenCapture()) {
                activity.callJs("onJarvisNativeScreenCaptureError", "No se pudo abrir el permiso de captura de pantalla.")
            }
        }
        return "REQUESTING_PERMISSION"
    }

    @JavascriptInterface
    fun nextVoice(): String = activity.tts.nextVoice()

    @JavascriptInterface
    fun startConversation() = activity.startConversation()

    @JavascriptInterface
    fun stopConversation() = activity.stopConversation()

    @JavascriptInterface
    fun fetchWeather(city: String) {
        Thread {
            val text = runCatching { com.jarvisverde.app.weather.WeatherClient.summary(city) }
                .getOrElse { "No pude consultar el clima." }
            activity.callJs("onJarvisNativeWeather", text)
        }.start()
    }

    @JavascriptInterface
    fun startVoiceCommand(): String = activity.startVoiceCommand()

    @JavascriptInterface
    fun startWakeWord(phrase: String): String {
        val clean = phrase.trim()
        if (clean.length !in 2..24 || !clean.matches(Regex("[A-Za-zÁÉÍÓÚáéíóúÑñ ]+"))) return "INVALID_WAKE_PHRASE"
        return activity.startWakeWord(clean)
    }

    @JavascriptInterface
    fun stopVoiceCommand() {
        activity.stopVoiceCommand()
    }

    @JavascriptInterface
    fun stopSpeaking() {
        activity.stopSpeaking()
    }

    @JavascriptInterface
    fun stopWakeWord() {
        activity.stopWakeWord()
    }

    @JavascriptInterface
    fun stopScreenCapture(): String {
        activity.stopScreenCapture()
        return "OK"
    }

    @JavascriptInterface
    fun systemStatus(): String = runCatching {
        SystemDiagnostics.collect(
            context = activity,
            secureData = true,
            groqConfigured = activity.groqKeyVault.hasKey()
        ).toString()
    }.getOrElse { JSONObject().put("platform", "android-native").put("diagnosticError", it.message ?: "Error").toString() }

    // ---------- 2.7: motor de acciones, recordatorios, disparadores ----------
    /** Legacy synchronous entry point is intentionally denied: phone actions need Android-owned approval. */
    @JavascriptInterface
    fun executeAction(requestJson: String): String =
        JSONObject().put("ok", false).put("error", "Esta acción requiere confirmación visible de Android. Usá el flujo seguro asíncrono.").toString()

    /** Android shows a native confirmation dialog before the action can run. */
    @JavascriptInterface
    fun executeActionAsync(requestId: String, requestJson: String) {
        val id = requestId.filter { it.isLetterOrDigit() || it == '-' || it == '_' }.take(64)
        if (id.isBlank()) return
        if (requestJson.length > 20_000) {
            activity.callJs("onJarvisNativeActionResult", id, JSONObject().put("ok", false).put("error", "Solicitud demasiado grande.").toString())
            return
        }
        activity.confirmAndExecuteAction(id, requestJson)
    }

    @JavascriptInterface
    fun listReminders(): String = runCatching {
        val arr = org.json.JSONArray()
        activity.reminderStore.all().filter { !it.done }.forEach {
            arr.put(JSONObject().put("id", it.id).put("at", it.atMillis).put("text", it.text))
        }
        arr.toString()
    }.getOrElse { JSONObject().put("ok", false).put("error", it.message ?: "No se pudieron leer los recordatorios cifrados.").toString() }

    @JavascriptInterface
    fun cancelReminder(id: String): String = runCatching {
        val clean = id.take(64)
        com.jarvisverde.app.scheduling.ReminderScheduler.cancel(activity, clean)
        activity.reminderStore.remove(clean)
        "OK"
    }.getOrElse { "ERROR:${it.message ?: "No se pudo cancelar."}" }

    @JavascriptInterface
    fun exactAlarmStatus(): String = JSONObject()
        .put("exact", com.jarvisverde.app.scheduling.ReminderScheduler.canScheduleExact(activity)).toString()

    @JavascriptInterface
    fun openExactAlarmSettings() = activity.openExactAlarmSettings()

    @JavascriptInterface
    fun addBluetoothTrigger(device: String, routine: String): String = runCatching {
        if (!activity.bluetoothPermissionGranted()) {
            activity.requestBluetoothPermission()
            return@runCatching JSONObject().put("ok", false).put("needsPermission", true).toString()
        }
        val t = activity.bluetoothTriggers.add(device, routine)
        activity.requestNotificationPermissionIfNeeded()
        JSONObject().put("ok", true).put("id", t.id).put("device", t.device).put("routine", t.routine).toString()
    }.getOrElse { JSONObject().put("ok", false).put("error", it.message ?: "No se pudo guardar.").toString() }

    @JavascriptInterface
    fun listBluetoothTriggers(): String = runCatching {
        val arr = org.json.JSONArray()
        activity.bluetoothTriggers.all().forEach { arr.put(JSONObject().put("id", it.id).put("device", it.device).put("routine", it.routine)) }
        arr.toString()
    }.getOrElse { JSONObject().put("ok", false).put("error", it.message ?: "No se pudieron leer las automatizaciones cifradas.").toString() }

    @JavascriptInterface
    fun removeBluetoothTrigger(id: String): String = runCatching {
        activity.bluetoothTriggers.remove(id.take(32)); "OK"
    }.getOrElse { "ERROR:${it.message ?: "No se pudo quitar."}" }

    // ---------- 2.9: proyectos del teléfono ----------
    @JavascriptInterface
    fun pickProjectFile() = activity.pickProjectFile()

    @JavascriptInterface
    fun pickProjectFolder() = activity.pickProjectFolder()

    @JavascriptInterface
    fun openProjectFile(uri: String, name: String) {
        val parsed = runCatching { android.net.Uri.parse(uri.take(2_000)) }.getOrNull()
        if (parsed == null || parsed.scheme != "content") {
            activity.callJs("onJarvisNativeProjectOpened", JSONObject().put("ok", false).put("error", "Ruta de archivo inválida.").toString())
            return
        }
        activity.openProjectUri(parsed, name.take(200).ifBlank { null })
    }

    @JavascriptInterface
    fun projectInfo(): String = runCatching { activity.projects.info().toString() }
        .getOrElse { JSONObject().put("open", false).put("error", it.message).toString() }

    @JavascriptInterface
    fun projectOutline(): String = runCatching { activity.projects.outline().put("ok", true).toString() }
        .getOrElse { JSONObject().put("ok", false).put("error", it.message ?: "No pude leer el proyecto.").toString() }

    @JavascriptInterface
    fun projectReadLines(from: Int, to: Int): String = runCatching {
        JSONObject().put("ok", true).put("text", activity.projects.readLines(from, to)).toString()
    }.getOrElse { JSONObject().put("ok", false).put("error", it.message ?: "No pude leer esas líneas.").toString() }

    @JavascriptInterface
    fun projectSearch(query: String): String = runCatching {
        JSONObject().put("ok", true).put("hits", activity.projects.search(query)).toString()
    }.getOrElse { JSONObject().put("ok", false).put("error", it.message ?: "No pude buscar.").toString() }

    @JavascriptInterface
    fun projectPreviewEdits(editsJson: String): String = runCatching { activity.projects.preview(editsJson).toString() }
        .getOrElse { JSONObject().put("ok", false).put("error", it.message ?: "Cambios inválidos.").toString() }

    /** Escritura asíncrona: Android muestra su propio diálogo antes de tocar el archivo. */
    @JavascriptInterface
    fun applyProjectEdits(requestId: String, editsJson: String) {
        val id = requestId.filter { it.isLetterOrDigit() || it == '-' || it == '_' }.take(64)
        if (id.isBlank()) return
        activity.confirmProjectWrite(id, editsJson.take(200_000), undo = false)
    }

    @JavascriptInterface
    fun undoProjectEdit(requestId: String) {
        val id = requestId.filter { it.isLetterOrDigit() || it == '-' || it == '_' }.take(64)
        if (id.isBlank()) return
        activity.confirmProjectWrite(id, "[]", undo = true)
    }

    @JavascriptInterface
    fun saveProjectCopy(name: String) = activity.saveProjectCopy(name.take(120))

    @JavascriptInterface
    fun closeProject(): String { activity.projects.close(); return "OK" }

    @JavascriptInterface
    fun platform(): String = "android-native"

    fun destroy() = Unit
}
