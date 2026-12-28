package com.jarvisverde.app.voice

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.jarvisverde.app.MainActivity
import com.jarvisverde.app.R
import kotlin.math.min

/**
 * Explicit, visible foreground microphone service. It is not a DSP hotword engine:
 * Android SpeechRecognizer may use a network service, consume battery and stop at any time.
 * This is transcript-based phrase matching, NOT an on-device low-power hotword detector.
 */
class WakeWordService : Service() {
    private val handler = Handler(Looper.getMainLooper())
    private var recognizer: SpeechRecognizer? = null
    private var wakePhrase = "jarvis"
    private var retryCount = 0
    private var stopping = false

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopListeningAndService("La escucha por palabra clave se detuvo.")
                return START_NOT_STICKY
            }
            ACTION_START -> {
                wakePhrase = intent.getStringExtra(EXTRA_PHRASE)?.trim()?.ifBlank { "jarvis" } ?: "jarvis"
                stopping = false
                if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                    publishStatus(false, "Falta permiso de micrófono.")
                    stopSelf()
                    return START_NOT_STICKY
                }
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        startForeground(NOTIFICATION_ID, buildNotification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
                    } else {
                        startForeground(NOTIFICATION_ID, buildNotification())
                    }
                } catch (error: Exception) {
                    publishStatus(false, "Android no permitió iniciar la escucha: ${error.message ?: "servicio no disponible"}")
                    stopSelf()
                    return START_NOT_STICKY
                }
                publishStatus(true, "Reconocimiento continuo activo. La frase se compara en la transcripción; no hay detector hotword local.")
                startRecognition()
            }
        }
        return START_NOT_STICKY
    }

    private fun startRecognition() {
        if (stopping) return
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            publishStatus(false, "El sistema no ofrece reconocimiento de voz.")
            stopListeningAndService("Reconocimiento de voz no disponible.")
            return
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            stopListeningAndService("Se revocó el permiso de micrófono.")
            return
        }
        runCatching {
            destroyRecognizer()
            recognizer = SpeechRecognizer.createSpeechRecognizer(this).also { speech ->
                speech.setRecognitionListener(listener())
                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-AR")
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "es-AR")
                    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
                    putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
                    putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, packageName)
                }
                speech.startListening(intent)
            }
        }.onSuccess {
            updateNotification("Reconocimiento Android activo · frase: $wakePhrase · tocá Detener para apagar")
        }.onFailure {
            publishStatus(false, "No se pudo iniciar el reconocimiento: ${it.message ?: "error desconocido"}")
            scheduleRestart()
        }
    }

    private fun listener() = object : RecognitionListener {
        override fun onReadyForSpeech(params: Bundle?) = Unit
        override fun onBeginningOfSpeech() = Unit
        override fun onRmsChanged(rmsdB: Float) = Unit
        override fun onBufferReceived(buffer: ByteArray?) = Unit
        override fun onEndOfSpeech() = Unit
        override fun onError(error: Int) {
            if (stopping) return
            if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                stopListeningAndService("Android retiró el permiso del micrófono.")
            } else {
                scheduleRestart()
            }
        }
        override fun onResults(results: Bundle?) {
            if (stopping) return
            retryCount = 0
            val words = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty().trim()
            if (words.isNotBlank()) publishTranscript(words)
            scheduleRestart(650L)
        }
        override fun onPartialResults(partialResults: Bundle?) = Unit
        override fun onEvent(eventType: Int, params: Bundle?) = Unit
    }

    private fun scheduleRestart(customDelay: Long? = null) {
        if (stopping) return
        destroyRecognizer()
        retryCount += 1
        val delay = customDelay ?: min(6_000L, 700L * retryCount.coerceAtMost(9))
        handler.removeCallbacksAndMessages(null)
        handler.postDelayed({ startRecognition() }, delay)
    }

    private fun publishTranscript(text: String) {
        sendBroadcast(Intent(ACTION_EVENT).setPackage(packageName).putExtra(EXTRA_EVENT, EVENT_TRANSCRIPT).putExtra(EXTRA_TEXT, text))
    }

    private fun publishStatus(active: Boolean, message: String) {
        sendBroadcast(
            Intent(ACTION_EVENT).setPackage(packageName)
                .putExtra(EXTRA_EVENT, EVENT_STATUS)
                .putExtra(EXTRA_ACTIVE, active)
                .putExtra(EXTRA_TEXT, message)
        )
    }

    private fun stopListeningAndService(message: String) {
        if (stopping) return
        stopping = true
        handler.removeCallbacksAndMessages(null)
        destroyRecognizer()
        publishStatus(false, message)
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun destroyRecognizer() {
        val current = recognizer
        recognizer = null
        runCatching { current?.cancel() }
        runCatching { current?.destroy() }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(
                NotificationChannel(CHANNEL_ID, "Escucha de JARVIS", NotificationManager.IMPORTANCE_LOW).apply {
                    description = "Muestra cuándo JARVIS mantiene activo el micrófono por solicitud del usuario."
                }
            )
        }
    }

    private fun buildNotification(): Notification {
        val stopIntent = PendingIntent.getService(
            this, 202, Intent(this, WakeWordService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val openIntent = PendingIntent.getActivity(
            this, 203, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_jarvis)
            .setContentTitle("JARVIS · escucha continua")
            .setContentText("Reconocimiento Android · frase: $wakePhrase")
            .setContentIntent(openIntent)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .addAction(0, "Detener micrófono", stopIntent)
            .build()
    }

    private fun updateNotification(text: String) {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val stopIntent = PendingIntent.getService(
            this, 202, Intent(this, WakeWordService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val openIntent = PendingIntent.getActivity(
            this, 203, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val updated = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_jarvis)
            .setContentTitle("JARVIS · escucha continua")
            .setContentText(text)
            .setContentIntent(openIntent)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .addAction(0, "Detener micrófono", stopIntent)
            .build()
        manager.notify(NOTIFICATION_ID, updated)
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        // Service intentionally remains visible in the notification until the user stops it.
        super.onTaskRemoved(rootIntent)
    }

    override fun onDestroy() {
        stopping = true
        handler.removeCallbacksAndMessages(null)
        destroyRecognizer()
        publishStatus(false, "La escucha por palabra clave está detenida.")
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val ACTION_EVENT = "com.jarvisverde.app.WAKE_EVENT"
        const val ACTION_START = "com.jarvisverde.app.WAKE_START"
        const val ACTION_STOP = "com.jarvisverde.app.WAKE_STOP"
        const val EXTRA_EVENT = "event"
        const val EXTRA_ACTIVE = "active"
        const val EXTRA_TEXT = "text"
        const val EXTRA_PHRASE = "phrase"
        const val EVENT_TRANSCRIPT = "transcript"
        const val EVENT_STATUS = "status"
        private const val CHANNEL_ID = "jarvis_wake_word"
        private const val NOTIFICATION_ID = 4701

        fun start(context: Context, phrase: String) {
            val intent = Intent(context, WakeWordService::class.java).setAction(ACTION_START).putExtra(EXTRA_PHRASE, phrase)
            ContextCompat.startForegroundService(context, intent)
        }

        fun stop(context: Context) {
            context.startService(Intent(context, WakeWordService::class.java).setAction(ACTION_STOP))
        }
    }
}
