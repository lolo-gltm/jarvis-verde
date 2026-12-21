# Notas de compilación

> **Estado actual 2.7.1-openrouter-secure:** `versionCode = 28`, `versionName = 2.7.1-openrouter-secure`. La fuente incluye autorización nativa de acciones, privacidad OpenRouter reforzada y controles adicionales del WebView. El workflow de GitHub Actions ejecuta `tests/run-suite-once.sh` antes de compilar.

> Las notas anteriores se conservan como historial de versiones y pueden estar desactualizadas.

## Configuración de referencia 2.0.0 (histórica)

- Android Gradle Plugin: 8.9.2
- Kotlin Android plugin: 2.1.10
- Gradle CLI: 8.11.1 (configurado en GitHub Actions; no se incluye `gradlew`)
- JDK: 17
- compileSdk / targetSdk: 35
- minSdk: 26
- applicationId: `com.jarvisverde.app`
- versionCode / versionName: `20` / `2.0.0-reconstruido`
- Paquete debug: `com.jarvisverde.app.rebuilddebug`

## Registro histórico 1.5.0

## Configuración elegida

- Android Gradle Plugin: 8.9.2
- Kotlin Android plugin: 2.1.10
- Gradle CLI: 8.11.1 (instalado por el workflow de GitHub Actions; no se incluye `gradlew`)
- JDK: 17
- compileSdk / targetSdk: 35
- minSdk: 26
- applicationId: `com.jarvisverde.app`
- versionCode / versionName en 1.5.0: `15` / `1.5.0-reconstruido`

La variante `debug` usa `applicationIdSuffix = ".rebuilddebug"`, de modo que el paquete de prueba queda como `com.jarvisverde.app.rebuilddebug` y puede instalarse al lado de la app original sin reemplazarla. La variante `release` conserva `com.jarvisverde.app`. El APK debug se firma con la clave debug estándar; la release también necesitaría el certificado privado original para actualizar la APK antigua.

## Límite de compilación en este entorno

En el entorno que preparó estos archivos no están instalados Android SDK ni Gradle. La conexión de red no permitió descargarlos. Por esa razón no se ejecutó `assembleDebug` ni `testDebugUnitTest` localmente. El workflow de GitHub Actions instala las versiones declaradas, corre las pruebas de contrato/núcleo/estructura/service-worker y recién después intenta compilar y publicar el APK como artifact. No afirmar que el APK está compilado hasta que una ejecución de Actions termine verde.
