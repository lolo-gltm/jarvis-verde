package com.jarvisverde.app.voice

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.core.content.ContextCompat
import java.util.Locale

/** One-shot dictation controller. It is started only by the user's microphone button. */
class VoiceCommandController(
    private val activity: Activity,
    private val publishStatus: (active: Boolean, message: String) -> Unit,
    private val publishResult: (transcript: String) -> Unit,
    private val publishLevel: (level: Float) -> Unit = {}
) {
    private var recognizer: SpeechRecognizer? = null

    fun start(): String {
        if (ContextCompat.checkSelfPermission(activity, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            return "PERMISSION_REQUIRED"
        }
        if (!SpeechRecognizer.isRecognitionAvailable(activity)) {
            publishStatus(false, "Este dispositivo no ofrece un servicio de reconocimiento de voz.")
            return "ERROR:Reconocimiento de voz no disponible."
        }
        activity.runOnUiThread {
            runCatching { startOnMainThread() }
                .onFailure {
                    stopInternal()
                    publishStatus(false, it.message ?: "No se pudo iniciar el micrófono.")
                }
        }
        return "STARTED"
    }

    private fun startOnMainThread() {
        stopInternal()
        val speech = SpeechRecognizer.createSpeechRecognizer(activity)
        recognizer = speech
        speech.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) = publishStatus(true, "Hablá ahora.")
            override fun onBeginningOfSpeech() = publishStatus(true, "Te estoy escuchando.")
            override fun onRmsChanged(rmsdB: Float) = publishLevel(((rmsdB + 2f) / 12f).coerceIn(0f, 1f))
            override fun onBufferReceived(buffer: ByteArray?) = Unit
            override fun onEndOfSpeech() = publishStatus(true, "Procesando lo que dijiste.")
            override fun onError(error: Int) {
                stopInternal()
                publishStatus(false, messageForError(error))
            }
            override fun onResults(results: Bundle?) {
                val transcript = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
                stopInternal()
                publishStatus(false, if (transcript.isBlank()) "No reconocí palabras. Volvé a intentarlo." else "")
                if (transcript.isNotBlank()) publishResult(transcript)
            }
            override fun onPartialResults(partialResults: Bundle?) = Unit
            override fun onEvent(eventType: Int, params: Bundle?) = Unit
        })
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-AR")
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "es-AR")
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
            putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, activity.packageName)
        }
        speech.startListening(intent)
        publishStatus(true, "Micrófono activo.")
    }

    fun stop() = activity.runOnUiThread { stopInternal() }

    private fun stopInternal() {
        val old = recognizer
        recognizer = null
        runCatching { old?.cancel() }
        runCatching { old?.destroy() }
    }

    private fun messageForError(error: Int): String = when (error) {
        SpeechRecognizer.ERROR_AUDIO -> "El micrófono devolvió un error de audio."
        SpeechRecognizer.ERROR_CLIENT -> "El reconocimiento se interrumpió."
        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Falta permiso para utilizar el micrófono."
        SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "No se pudo conectar al servicio de reconocimiento de voz."
        SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "No reconocí palabras. Volvé a intentarlo."
        SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "El micrófono está ocupado por otro reconocimiento."
        SpeechRecognizer.ERROR_SERVER -> "El servicio de voz devolvió un error."
        else -> "No se pudo completar el reconocimiento de voz ($error)."
    }
}
