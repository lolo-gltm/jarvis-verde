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

/** Reads and controls only allowlisted player sessions, after explicit Android notification-listener consent. */
object MediaSessionAccess {
    const val YOUTUBE_MUSIC_PACKAGE = "com.google.android.apps.youtube.music"
    const val SPOTIFY_PACKAGE = "com.spotify.music"
    private const val YOUTUBE_MUSIC = "youtube_music"
    private const val SPOTIFY = "spotify"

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

    private fun packageFor(provider: String): String = when (provider) {
        YOUTUBE_MUSIC -> YOUTUBE_MUSIC_PACKAGE
        SPOTIFY -> SPOTIFY_PACKAGE
        else -> throw IllegalArgumentException("Proveedor multimedia no permitido.")
    }

    private fun labelFor(provider: String): String = when (provider) {
        YOUTUBE_MUSIC -> "YouTube Music"
        SPOTIFY -> "Spotify"
        else -> "reproductor"
    }

    private fun activeController(context: Context, provider: String): MediaController? {
        val targetPackage = packageFor(provider)
        val manager = context.getSystemService(Context.MEDIA_SESSION_SERVICE) as MediaSessionManager
        return manager.getActiveSessions(listenerComponent(context))
            .firstOrNull { it.packageName == targetPackage }
    }

    fun requireController(context: Context, provider: String): MediaController {
        packageFor(provider)
        check(hasNotificationAccess(context)) {
            "Activá el acceso a notificaciones de JARVIS en Ajustes de Android para controlar la música."
        }
        return activeController(context, provider)
            ?: error("No encuentro una sesión activa de ${labelFor(provider)}. Abrí esa app y empezá una canción.")
    }

    fun status(context: Context, provider: String): String {
        val label = runCatching { labelFor(provider) }.getOrElse {
            return JSONObject().put("ok", false).put("error", it.message ?: "Proveedor multimedia no permitido.").toString()
        }
        if (!hasNotificationAccess(context)) {
            return JSONObject()
                .put("ok", false)
                .put("available", false)
                .put("needsAccess", true)
                .put("error", "Activá el acceso a notificaciones de JARVIS en Ajustes de Android.")
                .toString()
        }
        val controller = activeController(context, provider)
            ?: return JSONObject()
                .put("ok", true)
                .put("available", false)
                .put("provider", label)
                .put("error", "No hay una sesión activa de ${label}.")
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
            .put("provider", label)
            .put("title", metadata?.getString(MediaMetadata.METADATA_KEY_TITLE).orEmpty())
            .put("artist", metadata?.getString(MediaMetadata.METADATA_KEY_ARTIST).orEmpty())
            .put("album", metadata?.getString(MediaMetadata.METADATA_KEY_ALBUM).orEmpty())
            .put("playing", state == PlaybackState.STATE_PLAYING)
            .put("state", stateLabel)
            .toString()
    }
}
