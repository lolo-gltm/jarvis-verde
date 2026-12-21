package com.jarvisverde.app.scheduling

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build

/** Programa alarmas con AlarmManager. Usa alarma exacta solo si Android concedió el acceso especial; si no, avisa que es aproximada. */
object ReminderScheduler {
    const val CHANNEL_ID = "jarvis_recordatorios"
    const val ACTION_FIRE = "com.jarvisverde.app.REMINDER_FIRE"
    const val ACTION_COMPLETE = "com.jarvisverde.app.REMINDER_COMPLETE"
    const val ACTION_SNOOZE = "com.jarvisverde.app.REMINDER_SNOOZE"
    const val EXTRA_ID = "reminder_id"
    const val SNOOZE_MS = 10L * 60 * 1000

    fun canScheduleExact(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        return am.canScheduleExactAlarms()
    }

    private fun pending(context: Context, id: String): PendingIntent {
        val intent = Intent(context, ReminderReceiver::class.java).setAction(ACTION_FIRE).putExtra(EXTRA_ID, id)
        return PendingIntent.getBroadcast(
            context, id.hashCode(), intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    /** Devuelve true si la alarma quedó exacta, false si quedó aproximada. Lanza si Android la rechaza. */
    fun schedule(context: Context, item: ReminderStore.Reminder): Boolean {
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val pi = pending(context, item.id)
        val exact = canScheduleExact(context)
        try {
            if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, item.atMillis, pi)
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, item.atMillis, pi)
        } catch (e: SecurityException) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, item.atMillis, pi)
            return false
        }
        return exact
    }

    fun cancel(context: Context, id: String) {
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        am.cancel(pending(context, id))
    }

    /** Tras reinicio o cambio de hora/zona: vuelve a programar lo pendiente sin duplicar (mismo PendingIntent). */
    fun rescheduleAll(context: Context) {
        val store = ReminderStore(context)
        val now = System.currentTimeMillis()
        store.all().filter { !it.done }.forEach { item ->
            if (item.atMillis > now) runCatching { schedule(context, item) }
            else if (now - item.atMillis < 24L * 60 * 60 * 1000) ReminderReceiver.notifyReminder(context, item, missed = true)
            else store.markDone(item.id)
        }
    }

    fun ensureChannel(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (nm.getNotificationChannel(CHANNEL_ID) == null) {
            nm.createNotificationChannel(
                NotificationChannel(CHANNEL_ID, "Recordatorios de JARVIS", NotificationManager.IMPORTANCE_HIGH)
                    .apply { description = "Avisos que pediste a JARVIS, aunque la app esté cerrada." }
            )
        }
    }
}
