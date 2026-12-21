# Informe de recuperación de las cinco APK

## Método de análisis

Se comprobaron CRC/estructura ZIP, nombres de entradas, recursos `assets/public`, `AndroidManifest.xml`, nombre/versión/paquete, permisos, declaraciones de servicios, cadenas y firmas de métodos en `classes*.dex`, y el contrato JavaScript con `JarvisNative`.

El entorno no tenía Android SDK, Gradle, JADX ni Apktool, y no pudo descargar herramientas externas. Por eso no se debe confundir este trabajo con una descompilación exacta del fuente Kotlin. Se extrajeron recursos web y se inspeccionaron metadatos y firmas DEX; los archivos Kotlin de este proyecto son nuevas implementaciones reconstruidas, no el texto original de las APK.

## Hallazgos por versión

### Verde 1.4.4

- `applicationId`: `com.jarvisverde.app`
- `versionName`: `1.4.4`; `versionCode`: `10`
- `minSdk`: 24; `targetSdk`: 34
- Recursos web: `index.html`, `app.js`, `core.js`, `ui-effects.js`, `sw.js`, manifest PWA e iconos.
- Clases visibles en DEX: `MainActivity`, `NativeBridge`, `Cifrado`, `OpenRouter`, `VozNativa`, `MotorTts`, `Captura`, `CapturaServicio`, `Diagnostico`.
- Servicio declarado en su manifest: `CapturaServicio` con tipo foreground `mediaProjection`.
- No declara un `WakeWordService` separado.
- Contrato JavaScript: `askOpenRouter`, `copyToClipboard`, `deleteOpenRouterApiKey`, `openRouterKeyStatus`, `getPlatform`, `loadAppState`, `openAppSettings`, `openNotificationSettings`, `saveAppState`, `saveOpenRouterApiKey`, `shareText`, `speakText`, `startScreenCapture`, `startVoiceCommand`, `startWakeWord`, `stopSpeaking`, `stopWakeWord`, `systemStatus`.

### Profesional v1.4

- `applicationId`: `com.lologamer.jarvisnext`
- `versionName`: `1.4.0-professional-lolo`; `versionCode`: `8`
- `minSdk`: 26; `targetSdk`: 35
- Declara `voice.WakeWordService` tipo `microphone` y `ScreenCaptureService` tipo `mediaProjection`.
- DEX muestra `MainActivity$NativeBridge`, `AppDataVault`, `OpenRouterApiKeyVault`, `ScreenCaptureService`, `voice.WakeWordService`.
- Su paquete Android es distinto al de Verde 1.4.4; sus preferencias/AndroidKeyStore no se comparten automáticamente.

### JARVIS-pro

- También contiene funciones nativas para OpenRouter/Keystore y un servicio `WakeWordService`.
- No muestra el mismo servicio independiente de captura de pantalla que Profesional v1.4.

### Interfaz verde y Production

- Compilaciones anteriores del mismo conjunto; no se eligieron como base porque Verde 1.4.4 aporta una interfaz y contrato nativo más completos.

## Decisiones de fusión

1. Se mantiene el paquete `com.jarvisverde.app` de Verde 1.4.4.
2. Se mantienen los recursos web originales como base; se modificó el `app.js` únicamente para que el botón de dictado use `stopVoiceCommand` y no detenga por error el servicio wake word.
3. Se cambió el identificador de caché del Service Worker para que una futura actualización no reutilice el shell web anterior.
4. Se implementó un `WakeWordService` separado inspirado en el módulo de Profesional v1.4.
5. Se implementó captura mediante `MediaProjection` con una imagen puntual; la UI conserva el paso de revisión antes de OpenRouter.
6. Se reconstruyó el cliente OpenRouter, TTS, dictado, diagnóstico y puente nativo para ajustarlos al contrato web de Verde.
7. El almacenamiento mantiene nombres y empaquetado observados en Verde: alias AndroidKeyStore `jarvis_verde`, SharedPreferences `jarvis_verde_seguro`, claves `openrouter` y `estado`, AES/GCM/NoPadding, IV de 12 bytes seguido de ciphertext en Base64.
8. El puente nativo incluye un método separado `stopVoiceCommand`; en la APK base el botón de dictado podía llamar al método que detenía la escucha por palabra clave. La reconstrucción corrige esa separación.
9. Se añadió `ACCESS_NETWORK_STATE`, necesario para que el panel nativo lea conectividad y estado de red sin fallar por permiso ausente.
10. La captura reduce progresivamente calidad y dimensiones JPEG si la imagen excede el límite de 600.000 caracteres base64, en vez de fallar en el primer intento.
11. La inicialización de la clave AndroidKeyStore se serializa entre el almacén de clave OpenRouter y el almacén del estado, que comparten alias.

## Compatibilidad de datos y firma

Aunque el paquete de la nueva base conserva `com.jarvisverde.app`, AndroidKeyStore pertenece al UID de la aplicación y la compatibilidad de actualización requiere el mismo certificado de firma. No se conoce ni se incluye la clave privada original de firma. Por tanto, la compatibilidad de datos cifrados queda condicionada a una actualización firmada por la misma identidad de firma y a no haber borrado el almacén anterior. No desinstalar versiones existentes ni borrar datos para probar sin hacer antes una copia/exportación disponible.
