# JARVIS Verde 2.1 — mejoras y auditoría de pruebas

Fecha de preparación: 7 de diciembre de 2026.
Base: `JARVIS_VERDE_RECONSTRUIDO_1_5_FUENTE.zip`; reconstrucción editable, no extracción del proyecto Kotlin original.

## Cambios incorporados en la fuente

- **Memoria:** las entradas tienen etiquetas, prioridad por fijado y vínculos bidireccionales. Al borrar un recuerdo se limpian sus relaciones; la acción Deshacer recupera también los vínculos afectados. El almacenamiento Android continúa usando el almacén cifrado existente.
- **Agente:** nuevo modo de planificación con OpenRouter. El prompt de sistema prohíbe fingir acciones ejecutadas, pedir credenciales o realizar acciones externas/sensibles. Los pasos numerados se pueden convertir manualmente en tareas después de revisarlos.
- **Burbuja flotante:** nuevo `FloatingBubbleService` nativo, arrastrable y accesible. Requiere el permiso `SYSTEM_ALERT_WINDOW`, el salto a Ajustes se despacha desde el hilo de UI, no abre el micrófono y comunica estados activo/fallido/detenido a la interfaz. Se limita su movimiento a la pantalla.
- **Notificaciones:** nuevo `NotificationListenerService` bajo el permiso especial del sistema. Excluye los avisos de JARVIS y los persistentes/ongoing, limita los textos y almacena como máximo 40 elementos en un vault AES-GCM respaldado por AndroidKeyStore. Las actualizaciones del mismo aviso reemplazan la vista previa anterior para evitar duplicados. Nunca se envían a OpenRouter de forma automática. Hay botón para borrar la bandeja.
- **Visión:** se conserva el flujo MediaProjection existente: autorización Android por sesión, vista previa para el usuario y confirmación explícita antes del envío a OpenRouter. No es una lectura permanente de otras apps.
- **Rutinas:** perfiles Normal, Taller, Estudio, Noche, Conducción y Concentración; permite crear perfiles con esos comportamientos base. Se activan manualmente, no mediante disparadores de fondo.
- **Conducción:** pantalla simplificada con accesos de voz, palabra clave, mapas y lectura de la última respuesta. Incluye advertencia para no manipular el teléfono mientras se conduce. No controla el vehículo.
- **Seguridad:** panel unificado para estado de OpenRouter, almacenamiento, micrófono, burbuja, acceso a notificaciones, permiso de avisos y consentimiento de captura.
- **Versión/caché:** Gradle versionCode 21, versionName `2.1.0-openrouter` y service worker `jarvis-shell-v21-openrouter-2-1-0`.
- **CI:** el workflow de GitHub ahora instala Playwright/Chromium y ejecuta el recorrido de interfaz, además de las comprobaciones JS/Kotlin/manifest y el build Android.

## Pruebas ejecutadas en este entorno

Comando ejecutado: `bash tests/run-suite-once.sh`.

Resultado final: **APROBADO**.

| Prueba | Resultado |
|---|---:|
| Contrato JavaScript–Android | 26 llamadas nativas verificadas con `@JavascriptInterface` |
| Manifiesto, permisos y servicios Android | XML válido; permisos sin duplicar; servicios declarados y protegidos |
| Núcleo JavaScript | 16 pruebas aprobadas |
| Estructura web | 176 IDs únicos; recursos locales, CSP, manifest y caché comprobados |
| Service worker | Instalación, activación, borrado selectivo y subrutas aprobados |
| Sintaxis/formatos | `node --check`, Python bytecode, Android XML, webmanifest JSON y workflow YAML aprobados |
| Chromium móvil + puente Android simulado | Recorrido completo aprobado; cero errores de página y cero errores de consola |

El recorrido Chromium incluye bienvenida, memoria (editar, fijar, vincular, desvincular al borrar), tareas, temporizadores, matemáticas, historial, accesos, configuración, OpenRouter simulado, dictado, wake word, revisión/cancelación de captura, agente, rutinas, modo conducción, avisos, seguridad, importación/exportación y dos tamaños de pantalla móvil.

## Lo que no se pudo comprobar aquí

- **No se compiló el APK de esta iteración 2.1:** el APK 2.0 anterior sí se compiló en GitHub Actions; la fuente OpenRouter 2.1 requiere un nuevo build. En este entorno local no están instalados Gradle ni Android SDK.
- **No se ejecutó Kotlin en Android real:** las comprobaciones de nuevos servicios Kotlin y manifiesto son estáticas; la prueba Chromium simula el puente nativo. Se necesita revisar compilación y comportamiento en el Motorola G86 Power.
- **No se probó la burbuja superpuesta real, el permiso Notification Access, el ahorro de batería ni el reinicio del servicio tras matar el proceso.** Son puntos obligatorios de prueba física.
- **No se probó la respuesta real de OpenRouter con una clave válida.** El recorrido UI usa respuestas simuladas. El modelo configurado permanece `openrouter/auto`.
- La escucha por palabra clave sigue usando Android `SpeechRecognizer`; puede depender de red/energía y no equivale a un detector DSP siempre activo.
- No existe AccessibilityService, ejecución autónoma de acciones sensibles, disparadores de rutinas en segundo plano ni control del coche.

## Checklist para la siguiente etapa

- [x] Recuperar la fuente existente 1.5 y modificarla en vez de crear otra aplicación.
- [x] Integrar los ocho módulos 2.0 en interfaz y lógica disponible.
- [x] Añadir servicios Android de burbuja y notificaciones con permisos explícitos.
- [x] Actualizar versión, caché, tests y workflow de compilación.
- [x] Ejecutar el conjunto completo de pruebas local disponible.
- [ ] Ejecutar `:app:testDebugUnitTest` y `:app:assembleDebug` para esta fuente 2.1 OpenRouter en GitHub Actions.
- [ ] Probar instalación, permisos y servicios en el Motorola G86 Power.
- [ ] Corregir cualquier fallo nuevo de compilación o runtime que aparezca allí.

**No entregar ni instalar como APK hasta que el build de Android haya pasado.** La aplicación sigue siendo una reconstrucción; no debe presentarse como una actualización firmada del APK instalado originalmente.

## Estado de compilación y validación física

La fuente y sus pruebas web/estáticas fueron actualizadas, pero todavía no existe un APK 2.0 compilado a partir de estos cambios. En este entorno no están disponibles Android SDK ni Gradle, y no se dispone de un dispositivo Android conectado. El APK 2.0 anterior sí se compiló, pero no incluye esta integración OpenRouter 2.1. Hasta que finalice correctamente un nuevo workflow para esta fuente, la versión 2.1 no se considera compilada ni probada en ejecución.

La reconstrucción mantiene el identificador base `com.jarvisverde.app`, pero la variante debug añade `.rebuilddebug` para instalarla en paralelo. Una actualización directa de la APK instalada exige la clave privada de firma original, que no forma parte de este proyecto.


## Adaptación OpenRouter 2.1

- Se reemplazó el cliente Gemini por un cliente nativo OpenRouter Chat Completions (`POST /api/v1/chat/completions`) con modelo predeterminado `openrouter/auto` y selección manual de modelo desde Ajustes.
- La clave se guarda en un vault cifrado independiente (`jarvis_openrouter_credentials` + alias AndroidKeyStore `jarvis_openrouter_api_key_v1`), separada del almacén de memoria y preferencias. La clave no se incluye en el ZIP, recursos web, respaldo ni workflow.
- Se incorporó el envío de imágenes revisadas por el usuario mediante `image_url`; los modelos fijos elegidos deben admitir entrada visual.
- El modo agente sigue en planificación con aprobación humana; el uso de OpenRouter no agrega por sí solo ejecución de herramientas ni control autónomo del teléfono.
- La prueba simulada del puente JS/Android se actualizó a OpenRouter. No se usó una clave real ni se ejecutó una solicitud real.
