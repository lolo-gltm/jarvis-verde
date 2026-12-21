package com.jarvisverde.app.security

import android.content.Context

/** Encrypted store for chat, memories, tasks and preferences. Groq credentials use a separate vault. */
class AppDataVault(context: Context) {
    private val store = EncryptedPreferenceStore(
        context = context,
        preferencesName = "jarvis_verde_seguro",
        alias = "jarvis_verde",
        entryName = "estado"
    )

    fun save(json: String) = store.save(json)
    fun read(): String = store.read("{}")
    fun clear() = store.clear()
}
