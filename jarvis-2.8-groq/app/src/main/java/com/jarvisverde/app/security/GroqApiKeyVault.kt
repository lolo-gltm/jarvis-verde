package com.jarvisverde.app.security

import android.content.Context

/** Stores the user's Groq API key encrypted at rest with AndroidKeyStore-backed AES-GCM. */
class GroqApiKeyVault(context: Context) {
    private val store = EncryptedPreferenceStore(
        context = context,
        preferencesName = "jarvis_groq_credentials",
        alias = "jarvis_groq_api_key_v1",
        entryName = "token"
    )

    init {
        // JARVIS 2.7.x kept an OpenRouter key here. Groq does not use it, so the old ciphertext is removed.
        runCatching {
            context.applicationContext
                .getSharedPreferences(LEGACY_OPENROUTER_PREFERENCES, Context.MODE_PRIVATE)
                .edit().clear().apply()
        }
    }

    fun save(key: String) {
        val normalized = key.trim()
        require(normalized.length in 20..256) { "La clave de Groq no tiene un formato válido." }
        require(normalized.startsWith("gsk_")) { "La clave no parece ser de Groq (debe comenzar con gsk_)." }
        require(!normalized.contains('\n') && !normalized.contains('\r') && !normalized.any { it.isWhitespace() }) {
            "La clave de Groq contiene espacios o saltos de línea."
        }
        store.save(normalized)
    }

    fun read(): String = if (store.exists()) store.read() else ""
    fun hasKey(): Boolean = store.exists() && runCatching { read().isNotBlank() }.getOrDefault(false)
    fun clear() = store.clear()

    private companion object {
        const val LEGACY_OPENROUTER_PREFERENCES = "jarvis_openrouter_credentials"
    }
}
