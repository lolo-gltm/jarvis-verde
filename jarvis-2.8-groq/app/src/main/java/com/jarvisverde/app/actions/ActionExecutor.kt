package com.jarvisverde.app.actions

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.AlarmClock
import android.provider.CalendarContract
import android.provider.Settings
import android.view.KeyEvent
import com.jarvisverde.app.MainActivity
import com.jarvisverde.app.media.MediaSessionAccess
import com.jarvisverde.app.scheduling.ReminderScheduler
import com.jarvisverde.app.scheduling.ReminderStore
import org.json.JSONObject
import java.text.Normalizer
import java.time.Instant
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

/**
 * Ejecuta SOLO herramientas de la lista blanca. Revalida cada argumento (defensa en profundidad:
 * el JS ya validó). Nada de shell, clases arbitrarias, URIs libres ni código del modelo.
 * Resultado: {ok, verified, detail|error}. "verified" es true solo cuando Android permite comprobar el efecto.
 */
class ActionExecutor(private val activity: MainActivity) {
    private val context: Context get() = activity.applicationContext

    fun execute(requestJson: String): String {
        val out = JSONObject()
        return try {
            require(requestJson.length <= 20_000) { "Solicitud demasiado grande." }
            val req = JSONObject(requestJson)
            val tool = req.optString("tool").take(32)
            require(tool in ALLOWED) { "Herramienta no permitida: $tool" }
            val args = req.optJSONObject("args") ?: JSONObject()
            val r: ActionResult = when (tool) {
                "open_app" -> openApp(args)
                "open_settings" -> openSettings(args)
                "flashlight" -> flashlight(args)
                "media" -> media(args)
                "navigate" -> navigate(args)
                "prepare_call" -> prepareCall(args)
                "prepare_sms" -> prepareSms(args)
                "set_timer" -> setTimer(args)
                "set_alarm" -> setAlarm(args)
                "remind" -> remind(args)
                "share_text" -> shareText(args)
                "create_event" -> createEvent(args)
                else -> throw IllegalArgumentException("Herramienta no ejecutable en Android: $tool")
            }
            val status = if (r.verified) "SUCCESS" else "UNKNOWN"
            out.put("ok", true).put("status", status).put("verified", r.verified).put("detail", r.detail)
            r.extra?.let { out.put("extra", it) }
            out.toString()
        } catch (e: Exception) {
            out.put("ok", false).put("status", "FAILED").put("error", e.message ?: "No se pudo ejecutar la acción.").toString()
        }
    }

    /** Human-readable preview used by the Android-owned confirmation dialog. It never executes. */
    fun preview(requestJson: String): String {
        require(requestJson.length <= 20_000) { "Solicitud demasiado grande." }
        val req = JSONObject(requestJson)
        val tool = req.optString("tool").take(32)
        require(tool in ALLOWED) { "Herramienta no permitida: $tool" }
        val args = req.optJSONObject("args") ?: JSONObject()
        return when (tool) {
            "open_app" -> {
                val pkg = text(args, "package", 120)
                val name = text(args, "name", 60)
                require((pkg.isNotEmpty() && PKG.matches(pkg)) || (pkg.isEmpty() && name.length >= 2)) { "App inválida." }
                "Abrir la aplicación ${if (pkg.isNotEmpty()) pkg else name}."
            }
            "open_settings" -> {
                val screen = text(args, "screen", 24).lowercase()
                require(screen in SETTINGS) { "Pantalla de ajustes no permitida." }
                "Abrir los ajustes de Android: $screen."
            }
            "flashlight" -> {
                require(args.has("on")) { "Falta indicar si se enciende o apaga." }
                "${if (args.getBoolean("on")) "Encender" else "Apagar"} la linterna."
            }
            "media" -> {
                val command = text(args, "command", 12).lowercase()
                val provider = text(args, "provider", 24).lowercase()
                require(command in setOf("play", "pause", "toggle", "next", "previous")) { "Comando multimedia inválido." }
                require(provider.isEmpty() || provider in setOf("youtube_music", "spotify")) { "Proveedor multimedia no permitido." }
                val player = when (provider) {
                    "youtube_music" -> "YouTube Music"
                    "spotify" -> "Spotify"
                    else -> "la reproducción multimedia activa"
                }
                "Controlar $player: $command."
            }
            "navigate" -> {
                val query = text(args, "query", 160)
                require(query.length >= 2) { "Destino vacío." }
                "Abrir navegación hacia: $query."
            }
            "prepare_call" -> {
                val number = text(args, "number", 24)
                require(PHONE.matches(number)) { "Número de teléfono inválido." }
                "Abrir el marcador con el número $number. No se realizará la llamada."
            }
            "prepare_sms" -> {
                val number = text(args, "number", 24)
                val body = text(args, "text", 480)
                require(PHONE.matches(number) && body.isNotBlank()) { "Mensaje o número inválido." }
                """Abrir un mensaje para $number con este texto:
${body.take(320)}
No se enviará automáticamente.""".trimIndent()
            }
            "set_timer" -> {
                val seconds = args.optInt("seconds", 0)
                require(seconds in 1..86400) { "Temporizador fuera de rango." }
                "Solicitar un temporizador de $seconds segundos a la app Reloj."
            }
            "set_alarm" -> {
                val hour = args.optInt("hour", -1); val minute = args.optInt("minute", -1)
                require(hour in 0..23 && minute in 0..59) { "Hora de alarma inválida." }
                "Solicitar una alarma a las %02d:%02d a la app Reloj.".format(hour, minute)
            }
            "remind" -> {
                val at = Instant.parse(text(args, "at", 40)).toEpochMilli()
                val msg = text(args, "text", ReminderStore.MAX_TEXT)
                require(msg.isNotBlank() && at > System.currentTimeMillis() - 60_000) { "Recordatorio inválido o vencido." }
                "Guardar un recordatorio para ${java.text.DateFormat.getDateTimeInstance().format(java.util.Date(at))}: $msg"
            }
            "share_text" -> {
                val value = text(args, "text", 4000)
                require(value.isNotBlank()) { "Texto vacío." }
                """Abrir el menú Android para compartir este texto:
${value.take(320)}""".trimIndent()
            }
            "create_event" -> {
                val title = text(args, "title", 120)
                val begin = Instant.parse(text(args, "begin", 40))
                require(title.isNotBlank()) { "Evento sin título." }
                "Abrir el calendario para preparar el evento '${title}' el ${java.text.DateFormat.getDateTimeInstance().format(java.util.Date(begin.toEpochMilli()))}. Tendrás que confirmarlo en el calendario."
            }
            else -> throw IllegalArgumentException("Herramienta no ejecutable en Android.")
        }.take(900)
    }

    private class ActionResult(val detail: String, val verified: Boolean = false, val extra: JSONObject? = null)

    // ---------- utilidades ----------
    private fun <T> onMain(block: () -> T): T {
        if (Looper.myLooper() == Looper.getMainLooper()) return block()
        val box = AtomicReference<Result2<T>>()
        val latch = CountDownLatch(1)
        activity.runOnUiThread {
            box.set(runCatching(block).fold({ Result2<T>(it, null) }, { Result2<T>(null, it) }))
            latch.countDown()
        }
        check(latch.await(3, TimeUnit.SECONDS)) { "Android no respondió a tiempo." }
        val r = box.get()
        r.error?.let { throw it }
        @Suppress("UNCHECKED_CAST")
        return r.value as T
    }

    private class Result2<T>(val value: T?, val error: Throwable?)

    private fun launch(intent: Intent): Boolean = onMain {
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try {
            activity.startActivity(intent)
            true
        } catch (e: ActivityNotFoundException) {
            false
        }
    }

    private fun norm(s: String): String =
        Normalizer.normalize(s, Normalizer.Form.NFD).replace(Regex("\\p{Mn}+"), "").lowercase().trim()

    private fun text(args: JSONObject, key: String, max: Int): String =
        args.optString(key).replace(Regex("[\\u0000-\\u001f\\u007f]"), " ").trim().take(max)

    // ---------- herramientas ----------
    private fun openApp(args: JSONObject): ActionResult {
        val pm = context.packageManager
        val pkg = text(args, "package", 120)
        if (pkg.isNotEmpty()) {
            require(PKG.matches(pkg)) { "Paquete inválido." }
            val i = pm.getLaunchIntentForPackage(pkg) ?: error("No tengo esa app instalada ($pkg).")
            check(launch(i)) { "Android no pudo abrir $pkg." }
            return ActionResult("Pedí abrir $pkg.")
        }
        val name = norm(text(args, "name", 60))
        require(name.length >= 2) { "Indicá qué app abrir." }
        val main = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val apps = pm.queryIntentActivities(main, 0).filter { it.activityInfo.packageName != context.packageName }
            .map { Triple(norm(it.loadLabel(pm).toString()), it.loadLabel(pm).toString(), it.activityInfo.packageName) }
            .distinctBy { it.third }
        val exact = apps.filter { it.first == name }
        val loose = apps.filter { it.first.contains(name) || (it.first.length >= 3 && name.contains(it.first)) }
        val pick = if (exact.size == 1) exact else if (exact.isEmpty()) loose else exact
        if (pick.isEmpty()) error("No encontré una app llamada \"${text(args, "name", 60)}\".")
        if (pick.size > 1) error("Hay varias coincidencias: ${pick.take(5).joinToString(", ") { it.second }}. Decime cuál.")
        val i = pm.getLaunchIntentForPackage(pick[0].third) ?: error("No pude abrir ${pick[0].second}.")
        check(launch(i)) { "Android no pudo abrir ${pick[0].second}." }
        return ActionResult("Pedí abrir ${pick[0].second}.")
    }

    private fun openSettings(args: JSONObject): ActionResult {
        val screen = text(args, "screen", 24).lowercase()
        val action = when (screen) {
            "wifi" -> Settings.ACTION_WIFI_SETTINGS
            "bluetooth" -> Settings.ACTION_BLUETOOTH_SETTINGS
            "display" -> Settings.ACTION_DISPLAY_SETTINGS
            "sound" -> Settings.ACTION_SOUND_SETTINGS
            "battery" -> Settings.ACTION_BATTERY_SAVER_SETTINGS
            "notifications" -> "android.settings.ALL_APPS_NOTIFICATION_SETTINGS"
            "apps" -> Settings.ACTION_APPLICATION_SETTINGS
            "location" -> Settings.ACTION_LOCATION_SOURCE_SETTINGS
            "date" -> Settings.ACTION_DATE_SETTINGS
            "nfc" -> if (Build.VERSION.SDK_INT >= 29) Settings.ACTION_NFC_SETTINGS else Settings.ACTION_WIRELESS_SETTINGS
            "airplane" -> Settings.ACTION_AIRPLANE_MODE_SETTINGS
            "storage" -> Settings.ACTION_INTERNAL_STORAGE_SETTINGS
            "dnd" -> Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS
            "general" -> Settings.ACTION_SETTINGS
            else -> throw IllegalArgumentException("Pantalla de ajustes no permitida.")
        }
        check(launch(Intent(action))) { "Este teléfono no tiene esa pantalla de ajustes." }
        return ActionResult("Abrí los ajustes de $screen.")
    }

    private fun flashlight(args: JSONObject): ActionResult {
        require(args.has("on")) { "Indicá on true/false." }
        val on = args.getBoolean("on")
        val cm = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
        val id = cm.cameraIdList.firstOrNull {
            val c = cm.getCameraCharacteristics(it)
            c.get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true &&
                c.get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_BACK
        } ?: error("Este teléfono no tiene linterna disponible.")
        val state = AtomicReference<Boolean?>(null)
        val cb = object : CameraManager.TorchCallback() {
            override fun onTorchModeChanged(cameraId: String, enabled: Boolean) { if (cameraId == id) state.set(enabled) }
        }
        cm.registerTorchCallback(cb, Handler(Looper.getMainLooper()))
        try {
            cm.setTorchMode(id, on)
            repeat(12) { if (state.get() == on) return@repeat else Thread.sleep(100) }
            val ok = state.get() == on
            return ActionResult(if (ok) "Linterna ${if (on) "encendida" else "apagada"}." else "Pedí ${if (on) "encender" else "apagar"} la linterna, pero Android no lo confirmó.", ok)
        } finally {
            cm.unregisterTorchCallback(cb)
        }
    }

    private fun media(args: JSONObject): ActionResult {
        val command = text(args, "command", 12).lowercase()
        val provider = text(args, "provider", 24).lowercase()
        if (provider.isNotEmpty()) {
            require(provider in setOf("youtube_music", "spotify")) { "Proveedor multimedia no permitido." }
            val controller = MediaSessionAccess.requireController(context, provider)
            val currentState = controller.playbackState?.state
            when (command) {
                "play" -> controller.transportControls.play()
                "pause" -> controller.transportControls.pause()
                "toggle" -> if (currentState == android.media.session.PlaybackState.STATE_PLAYING) {
                    controller.transportControls.pause()
                } else {
                    controller.transportControls.play()
                }
                "next" -> controller.transportControls.skipToNext()
                "previous" -> controller.transportControls.skipToPrevious()
                else -> throw IllegalArgumentException("Comando multimedia inválido.")
            }
            // MediaSession callbacks are asynchronous; never claim the track changed before Android reports it.
            return ActionResult("Envié el comando a la sesión de ${if (provider == "spotify") "Spotify" else "YouTube Music"}.", false)
        }
        val code = when (command) {
            "play" -> KeyEvent.KEYCODE_MEDIA_PLAY
            "pause" -> KeyEvent.KEYCODE_MEDIA_PAUSE
            "toggle" -> KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
            "next" -> KeyEvent.KEYCODE_MEDIA_NEXT
            "previous" -> KeyEvent.KEYCODE_MEDIA_PREVIOUS
            else -> throw IllegalArgumentException("Comando multimedia inválido.")
        }
        val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val before = am.isMusicActive
        am.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, code))
        am.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_UP, code))
        if (code == KeyEvent.KEYCODE_MEDIA_NEXT || code == KeyEvent.KEYCODE_MEDIA_PREVIOUS) {
            return ActionResult(if (before) "Envié el comando a la reproducción activa." else "No había reproducción activa; envié el comando igual.", false)
        }
        Thread.sleep(600)
        val after = am.isMusicActive
        val expected = when (code) {
            KeyEvent.KEYCODE_MEDIA_PLAY -> true
            KeyEvent.KEYCODE_MEDIA_PAUSE -> false
            else -> !before
        }
        return ActionResult(if (after == expected) "Listo: la reproducción ${if (after) "está sonando" else "está en pausa"}." else "Envié el comando, pero la reproducción no cambió.", after == expected)
    }

    private fun navigate(args: JSONObject): ActionResult {
        val q = text(args, "query", 160)
        require(q.length >= 2) { "Destino vacío." }
        val nav = Intent(Intent.ACTION_VIEW, Uri.parse("google.navigation:q=" + Uri.encode(q)))
        if (launch(nav)) return ActionResult("Abrí la navegación hacia $q.")
        check(launch(Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=" + Uri.encode(q))))) { "No hay app de mapas instalada." }
        return ActionResult("Abrí el mapa en $q.")
    }

    private fun prepareCall(args: JSONObject): ActionResult {
        val n = text(args, "number", 24)
        require(PHONE.matches(n)) { "Número de teléfono inválido." }
        check(launch(Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", n, null)))) { "No hay app de teléfono." }
        return ActionResult("Dejé el número $n en el teléfono. Tocá llamar vos.")
    }

    private fun prepareSms(args: JSONObject): ActionResult {
        val n = text(args, "number", 24)
        val body = text(args, "text", 480)
        require(PHONE.matches(n)) { "Número de teléfono inválido." }
        require(body.isNotEmpty()) { "Mensaje vacío." }
        val i = Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + Uri.encode(n))).putExtra("sms_body", body)
        check(launch(i)) { "No hay app de mensajes." }
        return ActionResult("Dejé el mensaje listo para $n. Tocá enviar vos.")
    }

    private fun setTimer(args: JSONObject): ActionResult {
        val s = args.optInt("seconds", 0)
        require(s in 1..86400) { "El temporizador va de 1 s a 24 h." }
        val i = Intent(AlarmClock.ACTION_SET_TIMER).putExtra(AlarmClock.EXTRA_LENGTH, s)
            .putExtra(AlarmClock.EXTRA_MESSAGE, text(args, "label", 60)).putExtra(AlarmClock.EXTRA_SKIP_UI, false)
        check(launch(i)) { "No hay app de reloj compatible." }
        return ActionResult("Pedí un temporizador de $s s a la app de reloj; revisá que quedó activo.")
    }

    private fun setAlarm(args: JSONObject): ActionResult {
        val h = args.optInt("hour", -1)
        val m = args.optInt("minute", -1)
        require(h in 0..23 && m in 0..59) { "Hora de alarma inválida." }
        val i = Intent(AlarmClock.ACTION_SET_ALARM).putExtra(AlarmClock.EXTRA_HOUR, h).putExtra(AlarmClock.EXTRA_MINUTES, m)
            .putExtra(AlarmClock.EXTRA_MESSAGE, text(args, "label", 60)).putExtra(AlarmClock.EXTRA_SKIP_UI, false)
        check(launch(i)) { "No hay app de reloj compatible." }
        return ActionResult("Pedí una alarma a las %02d:%02d a la app de reloj; revisá que quedó activa.".format(h, m))
    }

    private fun remind(args: JSONObject): ActionResult {
        val at = Instant.parse(text(args, "at", 40)).toEpochMilli()
        val msg = text(args, "text", ReminderStore.MAX_TEXT)
        val now = System.currentTimeMillis()
        require(msg.isNotEmpty()) { "Texto de recordatorio vacío." }
        require(at > now - 60_000) { "El recordatorio ya pasó." }
        require(at < now + 366L * 86_400_000) { "Máximo un año hacia adelante." }
        val store = ReminderStore(context)
        val item = ReminderStore.Reminder(UUID.randomUUID().toString().take(12), maxOf(at, now + 2_000), msg)
        store.put(item)
        val exact = ReminderScheduler.schedule(context, item)
        val stored = store.get(item.id) != null
        activity.requestNotificationPermissionIfNeeded()
        val extra = JSONObject().put("id", item.id).put("exact", exact).put("at", item.atMillis)
        val note = if (exact) "" else " Es aproximado: falta el permiso de alarmas exactas (decí \"permitir alarmas exactas\")."
        // If Android only accepted an inexact alarm, storage is confirmed but delivery time is not.
        return ActionResult("Recordatorio guardado y programado.$note", stored && exact, extra)
    }

    private fun shareText(args: JSONObject): ActionResult {
        val t = text(args, "text", 4000)
        require(t.isNotEmpty()) { "Texto vacío." }
        activity.shareText(t)
        return ActionResult("Abrí el menú de compartir.")
    }

    private fun createEvent(args: JSONObject): ActionResult {
        val title = text(args, "title", 120)
        require(title.isNotEmpty()) { "Evento sin título." }
        val begin = Instant.parse(text(args, "begin", 40)).toEpochMilli()
        val end = runCatching { Instant.parse(text(args, "end", 40)).toEpochMilli() }.getOrDefault(begin + 3_600_000).let { if (it > begin) it else begin + 3_600_000 }
        val i = Intent(Intent.ACTION_INSERT, CalendarContract.Events.CONTENT_URI)
            .putExtra(CalendarContract.Events.TITLE, title)
            .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, begin)
            .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, end)
        check(launch(i)) { "No hay app de calendario." }
        return ActionResult("Abrí el calendario con el evento listo. Confirmalo vos.")
    }

    companion object {
        val ALLOWED = setOf(
            "open_app", "open_settings", "flashlight", "media", "navigate", "prepare_call",
            "prepare_sms", "set_timer", "set_alarm", "remind", "share_text", "create_event"
        )
        private val PKG = Regex("^[a-zA-Z][a-zA-Z0-9_]*(\\.[a-zA-Z0-9_]+){1,8}$")
        private val SETTINGS = setOf("wifi", "bluetooth", "display", "sound", "battery", "notifications", "apps", "location", "date", "nfc", "airplane", "storage", "dnd", "general")
        private val PHONE = Regex("^\\+?[0-9][0-9 \\-()]{4,18}[0-9]$")
    }
}
