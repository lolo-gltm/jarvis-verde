package com.jarvisverde.app.overlay

import android.app.Service
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.IBinder
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.TextView
import com.jarvisverde.app.MainActivity

/** Small, user-enabled overlay shortcut. It never captures audio or screen content. */
class FloatingBubbleService : Service() {
    private var windowManager: WindowManager? = null
    private var bubble: TextView? = null
    private var layoutParams: WindowManager.LayoutParams? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (!Settings.canDrawOverlays(this)) {
            publishStatus(STATUS_FAILED, "Android no concedió el permiso para mostrar la burbuja.")
            stopSelf()
            return START_NOT_STICKY
        }
        showBubble()
        return START_STICKY
    }

    private fun showBubble() {
        if (bubble != null) return
        val manager = getSystemService(WINDOW_SERVICE) as WindowManager
        val view = TextView(this).apply {
            text = "J"
            textSize = 21f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            setTextColor(Color.rgb(170, 255, 210))
            gravity = Gravity.CENTER
            contentDescription = "Abrir JARVIS"
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.rgb(3, 36, 28))
                setStroke(dp(2), Color.rgb(40, 235, 150))
            }
            elevation = dp(8).toFloat()
        }
        view.setOnClickListener {
            val launch = Intent(this, MainActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            }
            runCatching { startActivity(launch) }
        }
        val params = WindowManager.LayoutParams(
            dp(58), dp(58),
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.END
            x = dp(14)
            y = dp(230)
        }

        var downX = 0f
        var downY = 0f
        var startX = 0
        var startY = 0
        var moved = false
        view.setOnTouchListener { target, event ->
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    downX = event.rawX
                    downY = event.rawY
                    startX = params.x
                    startY = params.y
                    moved = false
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (event.rawX - downX).toInt()
                    val dy = (event.rawY - downY).toInt()
                    if (kotlin.math.abs(dx) + kotlin.math.abs(dy) > dp(6)) moved = true
                    if (moved) {
                        val maxX = (resources.displayMetrics.widthPixels - params.width - dp(6)).coerceAtLeast(0)
                        val maxY = (resources.displayMetrics.heightPixels - params.height - dp(24)).coerceAtLeast(0)
                        params.x = (startX - dx).coerceIn(0, maxX)
                        params.y = (startY + dy).coerceIn(0, maxY)
                        runCatching { manager.updateViewLayout(target, params) }
                    }
                    true
                }
                MotionEvent.ACTION_UP -> {
                    if (!moved) target.performClick()
                    true
                }
                MotionEvent.ACTION_CANCEL -> true
                else -> false
            }
        }
        runCatching {
            manager.addView(view, params)
            windowManager = manager
            bubble = view
            layoutParams = params
            isVisible = true
            publishStatus(STATUS_ACTIVE, "La burbuja de JARVIS está disponible sobre otras apps.")
        }.onFailure { error ->
            bubble = null
            layoutParams = null
            isVisible = false
            publishStatus(STATUS_FAILED, error.message ?: "Android no permitió dibujar la burbuja.")
            stopSelf()
        }
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt().coerceAtLeast(1)

    override fun onDestroy() {
        val wasVisible = bubble != null || isVisible
        bubble?.let { view -> runCatching { windowManager?.removeViewImmediate(view) } }
        bubble = null
        layoutParams = null
        windowManager = null
        isVisible = false
        if (wasVisible) publishStatus(STATUS_STOPPED, "La burbuja flotante está desactivada.")
        super.onDestroy()
    }

    private fun publishStatus(status: String, message: String) {
        runCatching {
            sendBroadcast(Intent(ACTION_EVENT).setPackage(packageName)
                .putExtra(EXTRA_STATUS, status)
                .putExtra(EXTRA_MESSAGE, message))
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val ACTION_EVENT = "com.jarvisverde.app.BUBBLE_EVENT"
        const val EXTRA_STATUS = "status"
        const val EXTRA_MESSAGE = "message"
        const val STATUS_ACTIVE = "active"
        const val STATUS_STOPPED = "stopped"
        const val STATUS_FAILED = "failed"

        @Volatile var isVisible: Boolean = false
            private set

        fun start(context: Context) {
            val intent = Intent(context, FloatingBubbleService::class.java)
            // The service is started from an explicit foreground user action and does no background work.
            context.startService(intent)
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, FloatingBubbleService::class.java))
        }
    }
}
