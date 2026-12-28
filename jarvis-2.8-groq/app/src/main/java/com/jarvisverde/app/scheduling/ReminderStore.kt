package com.jarvisverde.app.scheduling

import android.content.Context
import com.jarvisverde.app.security.EncryptedPreferenceStore
import org.json.JSONArray
import org.json.JSONObject

/** Recordatorios persistentes y cifrados (AES-GCM / Android Keystore). Máximo acotado, sin datos fuera del teléfono. */
class ReminderStore(context: Context) {
    private val store = EncryptedPreferenceStore(
        context = context.applicationContext,
        preferencesName = "jarvis_recordatorios_seguro",
        alias = "jarvis_recordatorios_key",
        entryName = "items"
    )

    data class Reminder(val id: String, val atMillis: Long, val text: String, val done: Boolean = false)

    @Synchronized
    fun all(): List<Reminder> {
        // Do not treat decryption or malformed JSON as an empty list: a later save could erase data.
        val arr = JSONArray(store.read("[]"))
        return (0 until arr.length()).mapNotNull { i ->
            val o = arr.optJSONObject(i) ?: return@mapNotNull null
            val id = o.optString("id")
            if (id.isBlank()) null else Reminder(id, o.optLong("at"), o.optString("text").take(MAX_TEXT), o.optBoolean("done"))
        }
    }

    @Synchronized
    fun get(id: String): Reminder? = all().firstOrNull { it.id == id }

    @Synchronized
    fun put(item: Reminder) {
        val next = all().filterNot { it.id == item.id }.toMutableList()
        next.add(item)
        // Conserva los pendientes y los últimos hechos; descarta lo viejo ya cumplido.
        val cutoff = System.currentTimeMillis() - KEEP_DONE_MS
        val pruned = next.filter { !it.done || it.atMillis > cutoff }.sortedBy { it.atMillis }.takeLast(MAX_ITEMS)
        save(pruned)
    }

    @Synchronized
    fun remove(id: String) = save(all().filterNot { it.id == id })

    @Synchronized
    fun markDone(id: String) {
        get(id)?.let { put(it.copy(done = true)) }
    }

    private fun save(list: List<Reminder>) {
        val arr = JSONArray()
        list.forEach { arr.put(JSONObject().put("id", it.id).put("at", it.atMillis).put("text", it.text).put("done", it.done)) }
        store.save(arr.toString())
    }

    companion object {
        const val MAX_ITEMS = 100
        const val MAX_TEXT = 200
        private const val KEEP_DONE_MS = 24L * 60 * 60 * 1000
    }
}
