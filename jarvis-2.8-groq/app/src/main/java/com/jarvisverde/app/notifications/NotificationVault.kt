package com.jarvisverde.app.notifications

import android.content.Context
import com.jarvisverde.app.security.EncryptedPreferenceStore
import org.json.JSONArray
import org.json.JSONObject

/** Encrypted, bounded cache for notification previews; never forwarded to Groq automatically. */
class NotificationVault(context: Context) {
    private val store = EncryptedPreferenceStore(
        context = context.applicationContext,
        preferencesName = "jarvis_notificaciones_seguro",
        alias = "jarvis_notificaciones_key",
        entryName = "recientes"
    )

    @Synchronized
    fun add(item: JSONObject) {
        val current = readArray()
        val incomingId = item.optString("id")
        val next = JSONArray().put(item)
        for (index in 0 until current.length()) {
            val previous = current.optJSONObject(index) ?: continue
            // NotificationListenerService can emit several updates for the same notification key.
            // Replace the previous preview instead of filling the inbox with duplicate rows.
            if (incomingId.isNotBlank() && previous.optString("id") == incomingId) continue
            if (next.length() >= MAX_ITEMS) break
            next.put(previous)
        }
        store.save(next.toString())
    }

    @Synchronized
    fun readJson(): String = readArray().toString()

    @Synchronized
    fun clear() = store.save("[]")

    private fun readArray(): JSONArray {
        // A failed decrypt must never look like an empty inbox; add() relies on this read before saving.
        val raw = store.read("[]")
        val source = JSONArray(raw)
        val result = JSONArray()
        for (index in 0 until source.length()) {
            source.optJSONObject(index)?.let { result.put(it) }
            if (result.length() >= MAX_ITEMS) break
        }
        return result
    }

    companion object {
        private const val MAX_ITEMS = 40
    }
}
