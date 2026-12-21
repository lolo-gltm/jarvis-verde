# JARVIS Verde 2.4 — integración del asistente digital

## Insumos contrastados

- Fuente 1.6 (`JARVIS_VERDE_1_6_ASISTENTE_FUENTE.zip`): contiene los cuatro componentes Kotlin de VoiceInteraction y el callback web `onJarvisNativeAssistantLaunch`. La función se encontró ausente del manifest y MainActivity de 2.3.
- Fuente 2.0 y OpenRouter 2.2: se usaron como referencia de la evolución de la base nativa, seguridad y servicios añadidos.
- Fuente 2.3: se tomó como base efectiva para no perder catálogo de modelos, tests, cliente OpenRouter, agente, memoria, rutinas, bubble, notificaciones, visión y herramientas de productividad.
- APKs independientes inspeccionados: `JARVIS-Profesional-Lolo-v1.4(4).apk`, `JARVIS-by-lolo-interfaz-verde(4).apk`, `JARVIS-by-lolo-production(4).apk`, `JARVIS-pro(4).apk`, `LOLO-JARVIS(2).apk`, `lolo-jarvis (1)(3).apk` y `JARVIS_VERDE_2_0_APK_DEBUG.apk`.
- APKs dentro de ZIP inspeccionados: `JARVIS-VERDE-2.2-OPENROUTER-APK.zip`, `JARVIS-VERDE-APK-artifact.zip` y `LOLO-JARVIS-GEMINI-APK(2).zip`. El APK del ZIP artifact coincide byte a byte con `JARVIS_VERDE_2_0_APK_DEBUG.apk`; el APK del ZIP Gemini coincide byte a byte con `LOLO-JARVIS(2).apk`.
- Fuentes ZIP contrastadas: `JARVIS_VERDE_1_6_ASISTENTE_FUENTE.zip`, `JARVIS_VERDE_2_0_FUENTE_MEJORADA(2).zip`, `JARVIS_VERDE_2_2_OPENROUTER_MEJORADO(1).zip` y `JARVIS_VERDE_2_3_OPENROUTER_MEJORADO.zip`. También se revisó `JARVIS_VERDE_2_0_PARA_MINIMAX(1).zip` como documentación de instrucciones, no como código ejecutable.

## Diferencia recuperada

La función específica recuperada desde 1.6 es elegir JARVIS como asistente digital de Android y lanzarlo mediante `VoiceInteractionService`. La actividad recibe el intent `ASSIST` o el extra de sesión, espera `onPageFinished` en WebView y luego comunica a la interfaz `onJarvisNativeAssistantLaunch`. La interfaz navega al chat y activa dictado Android. Si la palabra clave ya estaba escuchando, se detiene primero para evitar competir por el micrófono.

Se agregó un botón de Ajustes que intenta abrir `Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS` y usa `ACTION_VOICE_INPUT_SETTINGS` como alternativa. La selección sigue siendo manual por el usuario.

## Qué se mantiene

Toda la base 2.3 OpenRouter se conserva. No se vuelve a Gemini ni se altera el almacén independiente de la clave OpenRouter. Los servicios de bubble, notificaciones, captura, WakeWord, TTS, rutinas, memoria, agente, conducción, tareas y Pomodoro siguen incluidos.

## Inventario de los binarios

Los APK se inspeccionaron como ZIP/APK: entradas, número de DEX, recursos `assets/`, SHA-256 e indicadores de clases/servicios. No se contó con JADX/Apktool/Android SDK en este entorno para una descompilación fuente completa. Los APK no permiten recuperar fielmente el código Kotlin original ni sus claves de firma. La fuente 1.6 es el único insumo editable de la función de asistente digital.

## Archivos nuevos/cambiados

- `app/src/main/java/com/jarvisverde/app/assistant/`: cuatro clases de asistente restauradas desde 1.6.
- `app/src/main/res/xml/jarvis_voice_interaction.xml`.
- `AndroidManifest.xml`, `MainActivity.kt`, `NativeBridge.kt`.
- `assets/public/index.html`, `app.js`, `manifest.webmanifest`, `sw.js`.
- `app/build.gradle.kts`: `versionCode=24`, `versionName=2.4.0-openrouter`.
- Contratos de pruebas y README actualizados.

## Riesgos y validación pendiente

- No se ha compilado esta revisión con Gradle ni instalado en un Motorola.
- La disponibilidad del selector de asistente y el vínculo con el gesto de encendido varían por fabricante/versión Android.
- Android puede pedir permiso de micrófono al abrir desde el asistente; si se rechaza, el usuario debe concederlo y volver a tocar el micrófono.
- `JarvisRecognitionService` es el servicio declarativo mínimo heredado de la 1.6; el dictado práctico de JARVIS sigue usando `SpeechRecognizer` del sistema a través del host nativo.
- No se incluye ninguna clave API.
