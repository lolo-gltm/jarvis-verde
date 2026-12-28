# LOLO JARVIS VERDE 2.9.2 — Proyectos, Groq y firma persistente

**Versión Android:** `versionCode = 32`, `versionName = 2.9.2-groq`.

Esta rama continúa la fuente existente de JARVIS Verde. Conserva la identidad visual, los módulos actuales y los identificadores de paquete. Los cambios de esta etapa estabilizan la firma de builds futuras y corrigen el workflow activo para compilar esta fuente del repositorio, no un ZIP antiguo descargado desde una URL externa.

## Identificadores y firma

- Debug: `com.jarvisverde.app.rebuilddebug`, firmado en CI con una clave persistente de GitHub Secrets.
- Release: `com.jarvisverde.app`, firmado con una clave Release persistente independiente.
- En compilaciones locales sin variables de firma, Gradle puede usar la clave Debug local de la máquina. Esa firma local no debe distribuirse ni usarse como artefacto de actualización entre máquinas.
- Las claves privadas nunca se guardan en el repositorio. Revisá `docs/FIRMA_Y_MIGRACION_2_9_2.md`.

## Pruebas de esta versión

El workflow ejecuta `bash tests/run-suite-once.sh`, `:app:testDebugUnitTest` y `:app:testReleaseUnitTest`. La nueva prueba JVM comprueba versión e identificadores de paquete de cada variante, por lo que `testDebugUnitTest` deja de ser `NO-SOURCE`.

La compilación de APK se publica únicamente cuando están configurados los cuatro secretos de la variante correspondiente. Si falta una clave, las pruebas siguen ejecutándose y el workflow informa que el APK de esa variante quedó bloqueado; no se publica un APK sin la firma persistente solicitada.

## Advertencia sobre la actualización desde 2.9.1

Las builds Debug de 2.9.1 reportadas con certificados distintos no pueden compartir una firma de actualización. Una clave nueva permite que 2.9.2 y posteriores sean coherentes entre sí, pero Android rechazará actualizar sobre una instalación firmada con otra clave. La clave privada de una APK no se puede recuperar del certificado público incluido en la APK.

Además, el manifiesto usa `android:allowBackup="false"` y los almacenes cifrados usan Android Keystore. No desinstales la instalación anterior sin revisar primero las opciones reales de exportación/restauración de datos de la app. Esta rama no ejecuta ninguna desinstalación ni migración destructiva.

## Funciones existentes

La documentación funcional y los límites de voz, visión, memoria, agente, notificaciones, captura y permisos siguen en las secciones históricas de este README. Esta etapa no declara esas funciones como verificadas en un Motorola físico.
