package com.jarvisverde.app.media

import android.content.ComponentName
import android.content.Context
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.provider.Settings
import com.jarvisverde.app.notifications.JarvisNotificationListenerService
import org.json.JSONObject

/** Reads and controls only the YouTube Music session after explicit Android notification-listener consent. */
object MediaSessionAccess {
    const val YOUTUBE_MUSIC_PACKAGE = "com.google.android.apps.youtube.music"
    private const val PROVIDER = "youtube_music"

    private fun listenerComponent(context: Context) =
        ComponentName(context, JarvisNotificationListenerService::class.java)

    fun hasNotificationAccess(context: Context): Boolean {
        val enabled = Settings.Secure.getString(
            context.contentResolver,
            "enabled_notification_listeners"
        ).orEmpty()
        val expected = listenerComponent(context).flattenToString()
        return enabled.split(':').any { it.equals(expected, ignoreCase = true) }
    }

    private fun activeYoutubeMusicController(context: Context): MediaController? {
        val manager = context.getSystemService(Context.MEDIA_SESSION_SERVICE) as MediaSessionManager
        return manager.getActiveSessions(listenerComponent(context))
            .firstOrNull { it.packageName == YOUTUBE_MUSIC_PACKAGE }
    }

    fun requireController(context: Context, provider: String): MediaController {
        require(provider == PROVIDER) { "Proveedor multimedia no permitido." }
        check(hasNotificationAccess(context)) {
            "Activá el acceso a notificaciones de JARVIS en Ajustes de Android para controlar YouTube Music."
        }
        return activeYoutubeMusicController(context)
            ?: error("No encuentro una sesión activa de YouTube Music. Abrí YouTube Music y empezá una canción.")
    }

    fun status(context: Context, provider: String): String {
        if (provider != PROVIDER) {
            return JSONObject().put("ok", false).put("error", "Proveedor multimedia no permitido.").toString()
        }
        if (!hasNotificationAccess(context)) {
            return JSONObject()
                .put("ok", false)
                .put("available", false)
                .put("needsAccess", true)
                .put("error", "Activá el acceso a notificaciones de JARVIS en Ajustes de Android.")
                .toString()
        }
        val controller = activeYoutubeMusicController(context)
            ?: return JSONObject()
                .put("ok", true)
                .put("available", false)
                .put("provider", "YouTube Music")
                .put("error", "No hay una sesión activa de YouTube Music.")
                .toString()

        val metadata = controller.metadata
        val state = controller.playbackState?.state ?: PlaybackState.STATE_NONE
        val stateLabel = when (state) {
            PlaybackState.STATE_PLAYING, PlaybackState.STATE_BUFFERING -> "reproduciendo"
            PlaybackState.STATE_PAUSED -> "en pausa"
            PlaybackState.STATE_STOPPED -> "detenida"
            else -> "estado desconocido"
        }
        return JSONObject()
            .put("ok", true)
            .put("available", true)
            .put("provider", "YouTube Music")
            .put("title", metadata?.getString(MediaMetadata.METADATA_KEY_TITLE).orEmpty())
            .put("artist", metadata?.getString(MediaMetadata.METADATA_KEY_ARTIST).orEmpty())
            .put("album", metadata?.getString(MediaMetadata.METADATA_KEY_ALBUM).orEmpty())
            .put("playing", state == PlaybackState.STATE_PLAYING)
            .put("state", stateLabel)
            .toString()
    }
}
