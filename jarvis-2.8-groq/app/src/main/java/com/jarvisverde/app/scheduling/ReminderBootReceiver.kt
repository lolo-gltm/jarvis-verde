package com.jarvisverde.app.scheduling

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Exportado solo para recibir difusiones del sistema; ignora extras y solo acepta estas tres acciones. */
class ReminderBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED -> {
                val pending = goAsync()
                Thread {
                    try {
                        ReminderScheduler.rescheduleAll(context.applicationContext)
                    } catch (error: Exception) {
                        android.util.Log.e("JarvisReminder", "No se pudieron recuperar recordatorios cifrados tras un cambio de sistema.", error)
                    } finally {
                        pending.finish()
                    }
                }.start()
            }
        }
    }
}
