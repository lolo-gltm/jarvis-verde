package com.jarvisverde.app.capture

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.Image
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.Looper
import android.util.Base64
import android.util.DisplayMetrics
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import com.jarvisverde.app.MainActivity
import com.jarvisverde.app.R
import java.io.ByteArrayOutputStream
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.max
import kotlin.math.roundToInt

/** One-shot MediaProjection capture. The result is returned to the UI for user review before Groq. */
class ScreenCaptureService : Service() {
    private var projection: MediaProjection? = null
    private var projectionCallback: MediaProjection.Callback? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var imageReader: ImageReader? = null
    private var worker: HandlerThread? = null
    private var handler: Handler? = null
    private val captured = AtomicBoolean(false)

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopCapture()
            return START_NOT_STICKY
        }
        val resultCode = intent?.getIntExtra(EXTRA_RESULT_CODE, 0) ?: 0
        val permissionData = intent?.getParcelableIntent(EXTRA_PERMISSION_DATA)
        if (resultCode == 0 || permissionData == null) {
            publishError("Android no entregó el permiso de captura de pantalla.")
            stopSelf()
            return START_NOT_STICKY
        }

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIFICATION_ID, buildNotification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
            } else {
                startForeground(NOTIFICATION_ID, buildNotification())
            }
            startOneFrameCapture(resultCode, permissionData)
        } catch (error: Exception) {
            publishError("No se pudo iniciar la captura: ${error.message ?: "error de Android"}")
            stopSelf()
        }
        return START_NOT_STICKY
    }

    private fun startOneFrameCapture(resultCode: Int, data: Intent) {
        val manager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        projection = manager.getMediaProjection(resultCode, data)
            ?: throw IllegalStateException("Android no creó la sesión de captura.")

        projectionCallback = object : MediaProjection.Callback() {
            override fun onStop() {
                if (!captured.get()) publishError("Android detuvo la sesión de captura de pantalla.")
                stopSelf()
            }
        }.also { callback -> projection!!.registerCallback(callback, Handler(Looper.getMainLooper())) }

        val metrics = currentDisplayMetrics()
        val width = metrics.widthPixels.coerceIn(320, 2560)
        val height = metrics.heightPixels.coerceIn(320, 2560)
        val density = metrics.densityDpi.coerceAtLeast(120)

        worker = HandlerThread("JarvisScreenCapture").apply { start() }
        handler = Handler(worker!!.looper)
        imageReader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2).also { reader ->
            reader.setOnImageAvailableListener({ source ->
                if (!captured.compareAndSet(false, true)) return@setOnImageAvailableListener
                val image = source.acquireLatestImage()
                if (image == null) {
                    publishError("Android no entregó una imagen de pantalla.")
                    stopSelf()
                    return@setOnImageAvailableListener
                }
                try {
                    val encoded = imageToJpegBase64(image)
                    if (encoded.length > MAX_BASE64_CHARS) {
                        throw IllegalStateException("La captura superó el tamaño máximo permitido.")
                    }
                    publishCapture(encoded)
                } catch (error: Exception) {
                    publishError(error.message ?: "No se pudo preparar la captura.")
                } finally {
                    image.close()
                    handler?.post { stopSelf() }
                }
            }, handler)
        }

        virtualDisplay = projection!!.createVirtualDisplay(
            "JARVIS-OneShot-Capture",
            width,
            height,
            density,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
            imageReader!!.surface,
            null,
            handler
        ) ?: throw IllegalStateException("No se pudo crear la pantalla virtual.")
    }

    private fun currentDisplayMetrics(): DisplayMetrics {
        val metrics = DisplayMetrics()
        @Suppress("DEPRECATION")
        (getSystemService(Context.WINDOW_SERVICE) as WindowManager).defaultDisplay.getRealMetrics(metrics)
        return metrics
    }

    private fun imageToJpegBase64(image: Image): String {
        val plane = image.planes.firstOrNull() ?: throw IllegalStateException("La captura no contiene píxeles.")
        val buffer = plane.buffer
        val pixelStride = plane.pixelStride
        val rowStride = plane.rowStride
        val rowPadding = rowStride - pixelStride * image.width
        val paddedWidth = image.width + max(0, rowPadding / pixelStride)
        val fullBitmap = Bitmap.createBitmap(paddedWidth, image.height, Bitmap.Config.ARGB_8888)
        buffer.rewind()
        fullBitmap.copyPixelsFromBuffer(buffer)
        val cropped = Bitmap.createBitmap(fullBitmap, 0, 0, image.width, image.height)
        if (cropped !== fullBitmap) fullBitmap.recycle()

        val scale = minOf(1.0f, MAX_DIMENSION.toFloat() / max(cropped.width, cropped.height).toFloat())
        val scaled = if (scale < 1.0f) {
            Bitmap.createScaledBitmap(
                cropped,
                (cropped.width * scale).roundToInt().coerceAtLeast(1),
                (cropped.height * scale).roundToInt().coerceAtLeast(1),
                true
            ).also { if (it !== cropped) cropped.recycle() }
        } else cropped

        var working = scaled
        try {
            var quality = 66
            while (true) {
                val bytes = ByteArrayOutputStream().use { output ->
                    if (!working.compress(Bitmap.CompressFormat.JPEG, quality, output)) {
                        throw IllegalStateException("No se pudo comprimir la captura de pantalla.")
                    }
                    output.toByteArray()
                }
                val encoded = Base64.encodeToString(bytes, Base64.NO_WRAP)
                if (encoded.length <= MAX_BASE64_CHARS) return encoded

                if (quality > 42) {
                    quality -= 12
                    continue
                }

                val nextWidth = (working.width * 0.82f).roundToInt().coerceAtLeast(1)
                val nextHeight = (working.height * 0.82f).roundToInt().coerceAtLeast(1)
                if (max(nextWidth, nextHeight) < 480 || (nextWidth == working.width && nextHeight == working.height)) {
                    throw IllegalStateException("La captura es demasiado grande para enviarla de forma segura.")
                }
                val smaller = Bitmap.createScaledBitmap(working, nextWidth, nextHeight, true)
                if (smaller !== working) working.recycle()
                working = smaller
                quality = 54
            }
        } finally {
            working.recycle()
        }
    }

    private fun publishCapture(base64: String) {
        sendBroadcast(
            Intent(ACTION_EVENT).setPackage(packageName)
                .putExtra(EXTRA_EVENT, EVENT_CAPTURED)
                .putExtra(EXTRA_IMAGE_BASE64, base64)
        )
    }

    private fun publishError(message: String) {
        sendBroadcast(
            Intent(ACTION_EVENT).setPackage(packageName)
                .putExtra(EXTRA_EVENT, EVENT_FAILED)
                .putExtra(EXTRA_ERROR, message.take(500))
        )
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(
                NotificationChannel(CHANNEL_ID, "Captura de pantalla JARVIS", NotificationManager.IMPORTANCE_LOW).apply {
                    description = "Se muestra mientras JARVIS captura una imagen autorizada de la pantalla."
                }
            )
        }
    }

    private fun buildNotification(): Notification = NotificationCompat.Builder(this, CHANNEL_ID)
        .setSmallIcon(R.drawable.ic_jarvis)
        .setContentTitle("JARVIS está capturando la pantalla")
        .setContentText("La imagen se mostrará para que la revises antes de enviarla.")
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .build()

    private fun stopCapture() {
        runCatching { virtualDisplay?.release() }
        virtualDisplay = null
        runCatching { imageReader?.close() }
        imageReader = null
        runCatching { projectionCallback?.let { projection?.unregisterCallback(it) } }
        projectionCallback = null
        runCatching { projection?.stop() }
        projection = null
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        stopCaptureResources()
        super.onDestroy()
    }

    private fun stopCaptureResources() {
        runCatching { virtualDisplay?.release() }
        virtualDisplay = null
        runCatching { imageReader?.close() }
        imageReader = null
        runCatching { projectionCallback?.let { projection?.unregisterCallback(it) } }
        projectionCallback = null
        runCatching { projection?.stop() }
        projection = null
        worker?.quitSafely()
        worker = null
        handler = null
        runCatching { stopForeground(STOP_FOREGROUND_REMOVE) }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun Intent.getParcelableIntent(key: String): Intent? {
        return if (Build.VERSION.SDK_INT >= 33) getParcelableExtra(key, Intent::class.java) else {
            @Suppress("DEPRECATION")
            getParcelableExtra<Intent>(key)
        }
    }

    companion object {
        const val ACTION_EVENT = "com.jarvisverde.app.SCREEN_CAPTURE_EVENT"
        const val ACTION_START = "com.jarvisverde.app.SCREEN_CAPTURE_START"
        const val ACTION_STOP = "com.jarvisverde.app.SCREEN_CAPTURE_STOP"
        const val EXTRA_EVENT = "event"
        const val EXTRA_RESULT_CODE = "resultCode"
        const val EXTRA_PERMISSION_DATA = "permissionData"
        const val EXTRA_IMAGE_BASE64 = "imageBase64"
        const val EXTRA_ERROR = "error"
        const val EVENT_CAPTURED = "captured"
        const val EVENT_FAILED = "failed"
        private const val CHANNEL_ID = "jarvis_screen_capture"
        private const val NOTIFICATION_ID = 4702
        private const val MAX_DIMENSION = 1280
        private const val MAX_BASE64_CHARS = 600_000

        fun start(context: Context, resultCode: Int, data: Intent) {
            val intent = Intent(context, ScreenCaptureService::class.java)
                .setAction(ACTION_START)
                .putExtra(EXTRA_RESULT_CODE, resultCode)
                .putExtra(EXTRA_PERMISSION_DATA, data)
            androidx.core.content.ContextCompat.startForegroundService(context, intent)
        }

        fun stop(context: Context) {
            context.startService(Intent(context, ScreenCaptureService::class.java).setAction(ACTION_STOP))
        }
    }
}
