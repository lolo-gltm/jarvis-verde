# JARVIS Verde 1.5.0 — auditoría final de reconstrucción

> **Documento histórico:** esta auditoría describe el estado de JARVIS Verde 1.5.0 al 6 de diciembre de 2026. No representa la versión actual. Para el estado vigente, cambios, pruebas y limitaciones de 2.0.0, consultar `MEJORAS_2_0_Y_PRUEBAS.md` y `README.md`.

Fecha: 2026-12-06

## Resultado

Se generó un proyecto Android Gradle editable reconstruido desde las cinco APK del usuario. No se produjo un APK y no se instaló nada.

## Insumos

Las cinco APK nuevas fueron comparadas con las versiones compartidas previamente mediante SHA-256. Todas resultaron idénticas byte a byte a sus pares anteriores; no hubo una compilación adicional escondida ni archivos distintos entre las subidas.

La interfaz web de Verde 1.4.4 se recuperó de la APK. Las clases Android solo se inspeccionaron por manifiesto, cadenas y firmas de métodos DEX con herramientas locales propias; no se pudo hacer una descompilación integral JADX/Apktool porque esas herramientas no están instaladas y no había acceso de red para instalarlas.

Los módulos Kotlin de este proyecto son una reimplementación nueva guiada por esas firmas, el manifiesto y el contrato JavaScript. No son la copia textual del código Kotlin original.

## Cambios y correcciones hechos durante la reconstrucción

1. Se conserva el `applicationId` de Verde 1.4.4 para la variante release (`com.jarvisverde.app`). La variante debug agrega `.rebuilddebug` para pruebas paralelas y así no pisa una instalación existente.
2. Se reconstruyó el puente Android con 18 llamadas JavaScript requeridas y anotaciones `@JavascriptInterface`.
3. Se agregó el método independiente `stopVoiceCommand`; el botón de dictado deja de llamar por error a `stopWakeWord`.
4. Se añadieron permisos de estado de red usados por el panel de diagnóstico.
5. Se mantuvo el formato de persistencia Verde observado en DEX: AES/GCM/NoPadding, IV de 12 bytes + ciphertext codificado Base64, SharedPreferences `jarvis_verde_seguro`, alias `jarvis_verde`, entradas `openrouter` y `estado`.
6. La creación/lectura de la clave AndroidKeyStore se serializa entre el vault de estado y el vault OpenRouter que comparten alias.
7. La captura de pantalla reduce calidad y tamaño JPEG automáticamente para respetar el límite de 600.000 caracteres Base64.
8. La notificación actualizada de escucha conserva las acciones para volver a la app y detener el micrófono.
9. Los archivos JSON elegidos por el usuario pueden pasar desde `content://` a WebView; el acceso a `file://` permanece deshabilitado y Safe Browsing está habilitado.
10. El identificador de caché del Service Worker se incrementó a la nueva base 1.5.
11. Se añadió un workflow GitHub Actions con `workflow_dispatch` y push a `main`/`master`, sin filtro `paths`.

## Dos rondas finales de pruebas

Cada ronda completó:

| Grupo | Resultado por ronda |
|---|---:|
| Contrato JS → métodos Android anotados | 18/18 presentes |
| Núcleo JavaScript | 16/16 |
| HTML/recursos/CSP/cache | 141 IDs únicos, estático PASS |
| Service Worker | PASS |
| Recorrido Chromium móvil simulado | PASS |
| Errores JavaScript de página | 0 |
| Errores de consola | 0 |

El recorrido simulado pasó por onboarding, inicio, memoria, tareas, temporizadores, matemática, búsqueda, acciones, configuración, OpenRouter simulado, callbacks de voz, palabra clave simulada, captura de pantalla simulada con aprobación y respaldo/importación. Se verificó que el botón de dictado detiene el dictado y no el servicio de palabra clave.

Se ejecutaron comprobaciones adicionales de sintaxis JavaScript, lectura de XML, referencias de recursos y ausencia de claves API codificadas.

## Lo que no se pudo probar

- No se ejecutó `gradle assembleDebug` ni `testDebugUnitTest`: no hay Android SDK ni Gradle instalado en el entorno, y no hubo acceso de red para descargarlos.
- El workflow de GitHub compilará en un runner externo, pero aún no se ejecutó.
- No se probó TTS, dictado, micrófono, notificaciones, MediaProjection, OpenRouter ni AndroidKeyStore en un Motorola real.
- La prueba de navegador sustituye el puente Android por un mock; no simula restricciones de permisos ni procesos Android.

## Limitaciones funcionales que permanecen

- La escucha por palabra clave usa `SpeechRecognizer`, no un motor DSP local dedicado. Puede depender de red y batería y no garantiza escucha permanente.
- El servicio no se reactiva silenciosamente tras reiniciar el dispositivo; Android 14/15 limita iniciar un servicio foreground de micrófono desde `BOOT_COMPLETED`.
- Captura MediaProjection exige consentimiento del sistema y la imagen se muestra a la UI para revisión antes de OpenRouter.
- No se implementó `AccessibilityService`, lectura continua de otras apps ni `SYSTEM_ALERT_WINDOW`/burbuja superpuesta.
- Temporizadores y tareas siguen siendo funciones web guardadas en el estado de JARVIS; no se añadió alarma nativa exacta que funcione con la app cerrada.

## Seguridad y actualización

No hay una API Key en los recursos o fuentes. La API Key se introduce dentro de la aplicación y se guarda usando AndroidKeyStore. No subir una clave real a GitHub.

El debug package tiene sufijo `.rebuilddebug` para poder probarse junto a la app original sin reemplazarla. La release conserva el package base, pero una actualización en el lugar requiere la clave privada original de firma. Esta no fue proporcionada. El acceso a las credenciales/datos cifrados existentes también depende de la identidad de firma y del AndroidKeyStore original. No desinstalar ni borrar datos de la aplicación vieja para experimentar.

## Decisión

El proyecto fuente reconstruido puede seguir desarrollándose y enviarse a GitHub para una compilación real. La siguiente puerta de calidad es conseguir un build verde en Actions; después se deberá probar el APK de debug en paralelo, en un Motorola, antes de preparar una release.
