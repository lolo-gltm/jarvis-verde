package com.jarvisverde.app.scheduling

import android.Manifest
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.jarvisverde.app.MainActivity
import com.jarvisverde.app.R

/** Recibe solo intents explícitos de JARVIS (no exportado): disparo, completar y posponer. */
class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getStringExtra(ReminderScheduler.EXTRA_ID).orEmpty()
        if (id.isBlank() || id.length > 64) return
        val store = ReminderStore(context)
        val item = runCatching { store.get(id) }.getOrElse { error ->
            android.util.Log.e("JarvisReminder", "No se pudo leer un recordatorio cifrado al recibir su alarma.", error)
            return
        } ?: return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        runCatching {
            when (intent.action) {
                ReminderScheduler.ACTION_FIRE -> if (!item.done) notifyReminder(context, item, missed = false)
                ReminderScheduler.ACTION_COMPLETE -> {
                    store.markDone(id)
                    nm.cancel(id.hashCode())
                }
                ReminderScheduler.ACTION_SNOOZE -> {
                    nm.cancel(id.hashCode())
                    val next = item.copy(atMillis = System.currentTimeMillis() + ReminderScheduler.SNOOZE_MS, done = false)
                    store.put(next)
                    ReminderScheduler.schedule(context, next)
                }
            }
        }.onFailure { android.util.Log.e("JarvisReminder", "No se pudo completar la acción del recordatorio.", it) }
    }

    companion object {
        fun notifyReminder(context: Context, item: ReminderStore.Reminder, missed: Boolean) {
            if (android.os.Build.VERSION.SDK_INT >= 33 &&
                ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
            ) return
            ReminderScheduler.ensureChannel(context)
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            fun action(act: String, code: Int): PendingIntent = PendingIntent.getBroadcast(
                context, item.id.hashCode() + code,
                Intent(context, ReminderReceiver::class.java).setAction(act).putExtra(ReminderScheduler.EXTRA_ID, item.id), flags
            )
            val open = PendingIntent.getActivity(
                context, item.id.hashCode(),
                Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP), flags
            )
            val notification = NotificationCompat.Builder(context, ReminderScheduler.CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_jarvis)
                .setContentTitle(if (missed) "Recordatorio perdido" else "Recordatorio")
                .setContentText(item.text)
                .setStyle(NotificationCompat.BigTextStyle().bigText(item.text))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_REMINDER)
                .setAutoCancel(true)
                .setContentIntent(open)
                .addAction(0, "Completar", action(ReminderScheduler.ACTION_COMPLETE, 1))
                .addAction(0, "Posponer 10 min", action(ReminderScheduler.ACTION_SNOOZE, 2))
                .addAction(0, "Abrir JARVIS", open)
                .build()
            (context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).notify(item.id.hashCode(), notification)
        }
    }
}
