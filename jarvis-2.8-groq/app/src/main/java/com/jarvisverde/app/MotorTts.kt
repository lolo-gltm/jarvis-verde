package com.jarvisverde.app

import android.content.Context
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.util.Locale
import java.util.UUID

/** Android TextToSpeech adapter used by the JavaScript voice UI. */
class MotorTts(
    context: Context,
    private val publishStatus: (status: String, message: String) -> Unit
) : TextToSpeech.OnInitListener {
    private val appContext = context.applicationContext
    private var engine: TextToSpeech? = null
    private var initialized = false
    private var destroyed = false
    private var pendingText: String? = null
    private var pendingRate = 1.0f

    init {
        engine = TextToSpeech(appContext, this)
    }

    override fun onInit(status: Int) {
        if (destroyed) return
        if (status != TextToSpeech.SUCCESS) {
            publishStatus("unavailable", "El motor de voz de Android no pudo inicializarse.")
            return
        }
        val tts = engine ?: return
        val preferred = tts.setLanguage(Locale.forLanguageTag("es-AR"))
        if (preferred == TextToSpeech.LANG_NOT_SUPPORTED || preferred == TextToSpeech.LANG_MISSING_DATA) {
            val fallback = tts.setLanguage(Locale("es", "ES"))
            if (fallback == TextToSpeech.LANG_NOT_SUPPORTED || fallback == TextToSpeech.LANG_MISSING_DATA) {
                publishStatus("unavailable", "No hay una voz española instalada en el motor TextToSpeech.")
                return
            }
        }
        initialized = true
        val saved = appContext.getSharedPreferences("jarvis_voice", Context.MODE_PRIVATE).getString("name", null)
        if (saved != null) runCatching { tts.voices?.firstOrNull { it.name == saved }?.let { tts.voice = it } }
        tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String?) = publishStatus("speaking", "")
            override fun onDone(utteranceId: String?) = publishStatus("done", "")
            @Deprecated("Deprecated by Android")
            override fun onError(utteranceId: String?) = publishStatus("error", "No se pudo reproducir la respuesta de voz.")
            override fun onError(utteranceId: String?, errorCode: Int) = publishStatus("error", "Error del motor de voz ($errorCode).")
        })
        val queued = pendingText
        pendingText = null
        if (!queued.isNullOrBlank()) speak(queued, pendingRate.toDouble())
        else publishStatus("ready", "")
    }

    private val prefs = appContext.getSharedPreferences("jarvis_voice", Context.MODE_PRIVATE)

    /** Pasa a la siguiente voz en español instalada (sin conexión) y la recuerda. */
    @Synchronized
    fun nextVoice(): String {
        val tts = engine?.takeIf { initialized } ?: return "La voz todavía no está lista."
        val voices = runCatching {
            tts.voices.orEmpty().filter { it.locale.language == "es" && !it.isNetworkConnectionRequired }.sortedBy { it.name }
        }.getOrDefault(emptyList())
        if (voices.isEmpty()) return "No hay otras voces en español instaladas."
        val index = (voices.indexOfFirst { it.name == tts.voice?.name } + 1) % voices.size
        tts.voice = voices[index]
        prefs.edit().putString("name", voices[index].name).apply()
        return "Voz ${index + 1} de ${voices.size} (${voices[index].locale.displayCountry})."
    }

    @Synchronized
    fun speak(text: String, rate: Double): String {
        if (destroyed) return "ERROR:El motor de voz está cerrado."
        val clean = text.trim().take(1200)
        if (clean.isBlank()) return "ERROR:No hay texto para leer."
        val clampedRate = rate.toFloat().coerceIn(0.75f, 1.25f)
        if (!initialized) {
            pendingText = clean
            pendingRate = clampedRate
            publishStatus("initializing", "Inicializando la voz de Android.")
            return "INITIALIZING"
        }
        val tts = engine ?: return "UNAVAILABLE"
        tts.stop()
        tts.setSpeechRate(clampedRate)
        val result = tts.speak(clean, TextToSpeech.QUEUE_FLUSH, null, "jarvis-${UUID.randomUUID()}")
        if (result == TextToSpeech.ERROR) return "ERROR:Android no pudo iniciar la reproducción de voz."
        publishStatus("started", "")
        return "SPEAKING"
    }

    @Synchronized
    fun stop() {
        pendingText = null
        engine?.stop()
        publishStatus("stopped", "")
    }

    @Synchronized
    fun destroy() {
        destroyed = true
        pendingText = null
        engine?.stop()
        engine?.shutdown()
        engine = null
        initialized = false
    }
}
