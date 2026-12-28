package com.jarvisverde.app.notifications

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.content.Intent
import org.json.JSONObject

/** Captures notification previews only after the user grants Android's Notification Access permission. */
class JarvisNotificationListenerService : NotificationListenerService() {
    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        val item = sbn ?: return
        if (item.packageName == packageName) return
        // Avoid permanent foreground-service/media notifications; they are not useful in the inbox.
        if (item.isOngoing) return

        val extras = item.notification?.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val body = (
            extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.takeIf { it.isNotBlank() }
                ?: extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()
            )?.trim().orEmpty()
        if (title.isBlank() && body.isBlank()) return

        val label = runCatching {
            packageManager.getApplicationLabel(packageManager.getApplicationInfo(item.packageName, 0)).toString()
        }.getOrDefault(item.packageName)

        val record = JSONObject()
            .put("id", item.key.hashCode().toString())
            .put("app", label.take(64))
            .put("title", title.take(180))
            .put("text", body.take(500))
            .put("postedAt", item.postTime)
        runCatching { NotificationVault(applicationContext).add(record) }
            .onFailure { android.util.Log.e("JarvisNotifications", "No se pudo guardar el aviso en el almacén cifrado.", it) }
        sendBroadcast(
            Intent(ACTION_EVENT).setPackage(packageName)
                .putExtra(EXTRA_EVENT, EVENT_UPDATED)
        )
    }

    companion object {
        const val ACTION_EVENT = "com.jarvisverde.app.NOTIFICATIONS_EVENT"
        const val EXTRA_EVENT = "event"
        const val EVENT_UPDATED = "updated"
    }
}
