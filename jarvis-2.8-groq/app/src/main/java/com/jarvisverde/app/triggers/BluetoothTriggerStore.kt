package com.jarvisverde.app.triggers

import android.content.Context
import com.jarvisverde.app.security.EncryptedPreferenceStore
import org.json.JSONArray
import org.json.JSONObject
import java.text.Normalizer

/** Disparadores "al conectar el dispositivo Bluetooth X, ofrecer la rutina Y". Cifrado y acotado a 10. */
class BluetoothTriggerStore(context: Context) {
    private val store = EncryptedPreferenceStore(
        context = context.applicationContext,
        preferencesName = "jarvis_disparadores_seguro",
        alias = "jarvis_disparadores_key",
        entryName = "bluetooth"
    )

    data class Trigger(val id: String, val device: String, val routine: String)

    @Synchronized
    fun all(): List<Trigger> {
        // Preserve encrypted automation data when the keystore or ciphertext cannot be read.
        val arr = JSONArray(store.read("[]"))
        return (0 until arr.length()).mapNotNull { i ->
            val o = arr.optJSONObject(i) ?: return@mapNotNull null
            val d = o.optString("device").take(MAX_NAME)
            val r = o.optString("routine").take(MAX_NAME)
            if (d.isBlank() || r.isBlank()) null else Trigger(o.optString("id"), d, r)
        }
    }

    @Synchronized
    fun add(device: String, routine: String): Trigger {
        val d = clean(device)
        val r = clean(routine)
        require(d.length >= 2) { "Indicá el nombre del dispositivo Bluetooth." }
        require(r.isNotBlank()) { "Indicá la rutina." }
        val current = all().filterNot { normalize(it.device) == normalize(d) }
        require(current.size < MAX_ITEMS) { "Máximo $MAX_ITEMS disparadores." }
        val item = Trigger(java.util.UUID.randomUUID().toString().take(8), d, r)
        save(current + item)
        return item
    }

    @Synchronized
    fun remove(id: String) = save(all().filterNot { it.id == id })

    fun match(deviceName: String): Trigger? {
        val n = normalize(deviceName)
        if (n.isBlank()) return null
        return all().firstOrNull { normalize(it.device).let { t -> n == t || n.contains(t) } }
    }

    private fun save(list: List<Trigger>) {
        val arr = JSONArray()
        list.forEach { arr.put(JSONObject().put("id", it.id).put("device", it.device).put("routine", it.routine)) }
        store.save(arr.toString())
    }

    companion object {
        const val MAX_ITEMS = 10
        const val MAX_NAME = 60
        fun clean(s: String) = s.replace(Regex("[\\u0000-\\u001f]"), " ").trim().take(MAX_NAME)
        fun normalize(s: String): String =
            Normalizer.normalize(s, Normalizer.Form.NFD).replace(Regex("\\p{Mn}+"), "").lowercase().trim()
    }
}
