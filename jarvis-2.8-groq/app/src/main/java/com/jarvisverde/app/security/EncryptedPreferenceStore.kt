package com.jarvisverde.app.security

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** AES-256-GCM storage backed by an AndroidKeyStore key. Plaintext is never stored in preferences. */
internal class EncryptedPreferenceStore(
    context: Context,
    private val preferencesName: String,
    private val alias: String,
    private val entryName: String
) {
    private val preferences = context.applicationContext.getSharedPreferences(preferencesName, Context.MODE_PRIVATE)

    private fun getOrCreateKey(): SecretKey = synchronized(KEYSTORE_LOCK) {
        val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        val existing = keyStore.getKey(alias, null) as? SecretKey
        if (existing != null) return@synchronized existing

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        val spec = KeyGenParameterSpec.Builder(
            alias,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setRandomizedEncryptionRequired(true)
            .build()
        generator.init(spec)
        generator.generateKey()
    }

    @Synchronized
    fun save(value: String) {
        require(value.length <= MAX_PLAINTEXT_CHARS) { "El contenido supera el límite de almacenamiento seguro." }
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
        val ciphertext = cipher.doFinal(value.toByteArray(Charsets.UTF_8))
        val iv = cipher.iv
        require(iv.size in 12..16) { "El vector de inicialización AES-GCM no es válido." }
        // JARVIS Verde 1.4.4 stored exactly IV(12 bytes) + ciphertext, Base64 encoded.
        // Keep this layout and the legacy preferences namespace for migration compatibility.
        require(iv.size == 12) { "AndroidKeyStore generó un IV AES-GCM inesperado." }
        val packed = iv + ciphertext
        val encoded = Base64.encodeToString(packed, Base64.NO_WRAP)
        check(preferences.edit().putString(entryName, encoded).commit()) { "No se pudo guardar el contenido cifrado." }
    }

    @Synchronized
    fun read(defaultValue: String = ""): String {
        val encoded = preferences.getString(entryName, null) ?: return defaultValue
        return try {
            val packed = Base64.decode(encoded, Base64.NO_WRAP)
            require(packed.isNotEmpty())
            require(packed.size > LEGACY_IV_SIZE)
            val iv = packed.copyOfRange(0, LEGACY_IV_SIZE)
            val ciphertext = packed.copyOfRange(LEGACY_IV_SIZE, packed.size)
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(128, iv))
            cipher.doFinal(ciphertext).toString(Charsets.UTF_8)
        } catch (error: Exception) {
            // A missing/replaced key or corrupted ciphertext must not silently return corrupted data.
            throw IllegalStateException("No se pudo descifrar el almacenamiento local. Puede haberse perdido la clave segura del dispositivo.", error)
        }
    }

    @Synchronized
    fun clear() {
        // Removing an entry must not delete its AndroidKeyStore key. Other vaults may use separate aliases.
        preferences.edit().remove(entryName).commit()
    }

    fun exists(): Boolean = preferences.contains(entryName)

    companion object {
        private val KEYSTORE_LOCK = Any()
        private const val TRANSFORMATION = "AES/GCM/NoPadding"
        private const val MAX_PLAINTEXT_CHARS = 3_000_000
        private const val LEGACY_IV_SIZE = 12
    }
}
