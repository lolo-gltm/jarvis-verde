package com.jarvisverde.app

import android.content.Context
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import com.jarvisverde.app.voice.SpeechTextChunker
import java.util.Locale
import java.util.UUID

/** Android TextToSpeech adapter with ordered, cancellable utterance chunks. */
class MotorTts(
    context: Context,
    private val publishStatus: (status: String, message: String) -> Unit
) : TextToSpeech.OnInitListener {
    private val appContext = context.applicationContext
    private var engine: TextToSpeech? = null
    private var initialized = false
    private var destroyed = false
    private var pendingSpeech: SpeechTextChunker.SplitResult? = null
    private var pendingRate = 1.0f
    private var activeSession: String? = null
    private var lastUtteranceId: String? = null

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
            override fun onStart(utteranceId: String?) {
                if (isCurrentUtterance(utteranceId)) publishStatus("speaking", "")
            }

            override fun onDone(utteranceId: String?) {
                if (isCurrentUtterance(utteranceId) && utteranceId == lastUtteranceId) {
                    clearActiveSession()
                    publishStatus("done", "")
                }
            }

            @Deprecated("Deprecated by Android")
            override fun onError(utteranceId: String?) {
                failCurrentUtterance(utteranceId, "No se pudo reproducir la respuesta de voz.")
            }

            override fun onError(utteranceId: String?, errorCode: Int) {
                failCurrentUtterance(utteranceId, "Error del motor de voz ($errorCode).")
            }
        })

        val queued = pendingSpeech
        pendingSpeech = null
        if (queued != null) {
            startSpeech(tts, queued, pendingRate)
        } else {
            publishStatus("ready", "")
        }
    }

    private val prefs = appContext.getSharedPreferences("jarvis_voice", Context.MODE_PRIVATE)

    /** Pasa a la siguiente voz española instalada sin conexión y la recuerda. */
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
        val chunks = SpeechTextChunker.split(text)
        if (chunks.chunks.isEmpty()) return "ERROR:No hay texto para leer."
        val clampedRate = rate.toFloat().coerceIn(0.75f, 1.25f)
        if (!initialized) {
            pendingSpeech = chunks
            pendingRate = clampedRate
            publishStatus("initializing", "Inicializando la voz de Android.")
            return "INITIALIZING"
        }
        val tts = engine ?: return "UNAVAILABLE"
        if (!startSpeech(tts, chunks, clampedRate)) {
            return "ERROR:Android no pudo iniciar la reproducción de voz."
        }
        return if (chunks.truncated) "SPEAKING_TRUNCATED" else "SPEAKING"
    }

    private fun startSpeech(
        tts: TextToSpeech,
        chunks: SpeechTextChunker.SplitResult,
        rate: Float
    ): Boolean {
        activeSession = null
        lastUtteranceId = null
        tts.stop()
        tts.setSpeechRate(rate)

        val session = "jarvis-${UUID.randomUUID()}"
        activeSession = session
        lastUtteranceId = "$session-${chunks.chunks.lastIndex}"

        chunks.chunks.forEachIndexed { index, chunk ->
            val queueMode = if (index == 0) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD
            val result = tts.speak(chunk, queueMode, null, "$session-$index")
            if (result == TextToSpeech.ERROR) {
                clearActiveSession()
                tts.stop()
                publishStatus("error", "Android no pudo iniciar un fragmento de voz.")
                return false
            }
        }

        val message = if (chunks.truncated) {
            "La respuesta era muy extensa; leí los primeros ${SpeechTextChunker.MAX_TOTAL_CHARS} caracteres."
        } else {
            ""
        }
        publishStatus("started", message)
        return true
    }

    @Synchronized
    private fun isCurrentUtterance(utteranceId: String?): Boolean {
        val session = activeSession ?: return false
        return utteranceId != null && utteranceId.startsWith("$session-")
    }

    @Synchronized
    private fun failCurrentUtterance(utteranceId: String?, message: String) {
        if (!isCurrentUtterance(utteranceId)) return
        clearActiveSession()
        engine?.stop()
        publishStatus("error", message)
    }

    @Synchronized
    private fun clearActiveSession() {
        activeSession = null
        lastUtteranceId = null
    }

    @Synchronized
    fun stop() {
        pendingSpeech = null
        clearActiveSession()
        engine?.stop()
        publishStatus("stopped", "")
    }

    @Synchronized
    fun destroy() {
        destroyed = true
        pendingSpeech = null
        clearActiveSession()
        engine?.stop()
        engine?.shutdown()
        engine = null
        initialized = false
    }
}
