# LOLO JARVIS VERDE 2.9.2 — Groq, firma persistente y continuidad

**Versión Android:** `versionCode = 32`, `versionName = 2.9.2-groq`.

Esta evolución conserva las pantallas, módulos y documentación funcional de la fuente existente. La versión 2.9.2 prepara firmas persistentes Debug/Release desde GitHub Secrets, añade una prueba JVM de identidad de compilación y corrige el workflow de raíz para que compile esta carpeta del repositorio en lugar de descargar una fuente antigua externa.

- Rama de trabajo: `jarvis-verde-2.9.2`; la rama `main` no se modifica.
- Debug: `com.jarvisverde.app.rebuilddebug`.
- Release: `com.jarvisverde.app`.
- Pruebas: `tests/run-suite-once.sh`, `:app:testDebugUnitTest` y `:app:testReleaseUnitTest`.
- Firma y migración: `docs/FIRMA_Y_MIGRACION_2_9_2.md`.

**Actualización segura:** las nuevas claves hacen persistentes las builds futuras, pero no pueden recuperar la clave privada de APK anteriores. No desinstales ni actualices sobre una instalación existente hasta comparar certificados y revisar exportación/restauración de datos. La app actual declara `allowBackup=false`; los datos Android Keystore pueden no ser transferibles.

**Respaldo manual 2.9.2:** el JSON versión 2 exporta el estado completo de la app web/local (chat, memoria, tareas, temporizadores, rutinas, preferencias y auditoría) y nunca incluye la clave Groq. No incluye recordatorios Android, automatizaciones Bluetooth, previsualizaciones del lector de notificaciones, permisos especiales ni claves de Android Keystore; esos almacenes siguen separados. La importación solo se considera correcta cuando el guardado cifrado confirma `OK`; si falla, revierte el estado en pantalla y conserva los datos anteriores.

---

# JARVIS Verde 2.9.1 — Proyectos e interfaz unificada

**Versión Android:** `versionCode = 31`, `versionName = 2.9.1-interfaz-unificada`.

Botones unificados con la identidad visual del inicio: fondo oscuro, acentos verde esmeralda, estados de foco/selección consistentes y controles táctiles simplificados.\n\nNueva pantalla **Proyectos** (menú ⌥ PROYECTOS, o decile "abrí mis proyectos"):

- **Abrir archivo** o **Abrir carpeta** con el selector de Android. JARVIS solo ve lo que elegís; el permiso queda guardado y los últimos proyectos aparecen en *Recientes*.
- El archivo completo (hasta 64 MB) queda en memoria nativa. A Groq solo viaja un mapa del archivo y las líneas que el modelo pide con `LEER 120-260` o `BUSCAR_TEXTO: algo`. Los bloques en base64 (imágenes, sonidos, juegos incrustados) y las líneas gigantes se omiten.
- Botones rápidos: *Explicar todo*, *Mejorar interfaz*, *Buscar errores*, *Ideas de mejora*, o un pedido libre.
- Los cambios llegan como bloques `BUSCAR / REEMPLAZAR`. Android verifica que cada bloque exista una sola vez, la app los muestra en rojo y verde, y **escribir requiere un diálogo nativo de Android**. Antes de escribir se guarda una copia en el almacenamiento privado de JARVIS (*Deshacer último cambio*). *Guardar como copia* escribe la versión actual en otro archivo.
- Código: `projects/ProjectWorkspace.kt`, `NativeBridge.kt` (métodos `project*`), `MainActivity.kt` (selectores y diálogo), `ai/GroqClient.kt` (`projectMode`), `assets/public/projects.js`, prueba `tests/projects.test.cjs`.

# JARVIS Verde 2.7.1 — Seguridad reforzada

Esta es la versión actual de la fuente. Conserva los módulos de JARVIS 2.7 y endurece la aprobación de acciones, el micrófono, la privacidad de Groq y la superficie WebView. El diseño ASTRA Red Reactor incorporado en 2.6 también se conserva.

**Versión Android:** `versionCode = 29`, `versionName = 2.8.0-groq-secure`.

## Historial de interfaz 2.6 — ASTRA Red Reactor

La pantalla de inicio replica el diseño de reactor rojo/cian. El arte se incluye en formato WebP local; cada icono mantiene una zona táctil independiente y enlaza a módulos internos o accesos externos con confirmación. El reloj, la fecha, los días y la batería se actualizan desde datos locales/Android; no se muestran valores ficticios del arte base. El núcleo conserva el disparo del dictado de voz existente.

Esta iteración conserva las funciones de JARVIS 2.7 y agrega confirmación nativa de Android para cada acción privilegiada, aprobación individual por paso del agente, escucha bajo consentimiento visible, filtros de privacidad de Groq y bloqueo de contenido remoto dentro del WebView.

- **Fuente endurecida:** ver `docs/SEGURIDAD_2_7_1.md`.
- **Versión Android:** `versionCode = 29`, `versionName = 2.8.0-groq-secure`.
- **Pruebas locales:** `bash tests/run-suite-once.sh`. La prueba E2E de agente requiere Playwright.
- **Estado del APK:** esta entrega es fuente; se debe compilar y probar en Android. El entorno de edición no tiene Gradle ni Android SDK, por lo que no se afirma que exista un APK nuevo compilado.

# JARVIS Verde — ASTRA Launcher 2.5.0 (Groq)

Este proyecto es una reconstrucción editable a partir de las cinco APK proporcionadas. **No es el proyecto Kotlin original extraído**: se recuperaron directamente los recursos web de JARVIS Verde 1.4.4 y se reescribieron módulos Android nuevos guiados por el manifiesto, las firmas/métodos DEX y el contrato JavaScript de las APK.

## Qué contiene

- `app/src/main/assets/public/`: interfaz web recuperada de Verde 1.4.4; `app.js` y `sw.js` incluyen correcciones puntuales documentadas.
- `app/src/main/java/com/jarvisverde/app/`: host Android nuevo para WebView y puente `JarvisNative`.
- `security/`: almacén AES-GCM respaldado por AndroidKeyStore. El estado local conserva el alias/formato histórico (`jarvis_verde`, `jarvis_verde_seguro`); la clave Groq usa un almacén separado (`jarvis_groq_credentials`, alias `jarvis_groq_api_key_v1`); al iniciar se borra la clave OpenRouter vieja.
- `ai/`: cliente nativo Groq Chat Completions, sin clave incrustada en el código.
- `voice/`: dictado de una sola orden y servicio visible de escucha continua mediante el SpeechRecognizer predeterminado de Android; la frase se compara en la transcripción, no hay detector hotword DSP local.
- `capture/`: servicio MediaProjection de una captura puntual, con revisión en la interfaz antes de enviar imagen a Groq.
- `overlay/`: burbuja flotante Android arrastrable, con permiso de superposición solicitado al usuario y estados confirmados por el servicio.
- `notifications/`: lector opcional de avisos; guarda hasta 40 previsualizaciones con AES-GCM/AndroidKeyStore y nunca las envía a Groq automáticamente.
- `assistant/`: integración `VoiceInteractionService` restaurada desde la fuente 1.6 para elegir JARVIS como asistente digital y abrir el chat manteniendo presionado el botón de encendido.
- `.github/workflows/android.yml`: compilación reproducible en GitHub Actions, sin filtro `paths`; permite ejecución manual desde Actions.
- `tests/`: pruebas del núcleo web, estructura, service worker, contrato JS/Android y recorrido en Chromium simulado.



## Voz Android 2.9.2 — lectura por partes

Las respuestas se dividen en fragmentos de hasta 3.200 caracteres y se encolan con `QUEUE_FLUSH`/`QUEUE_ADD` para respetar los límites por utterance de los motores Android. Cada fragmento conserva el orden; detener o sustituir una respuesta invalida la sesión anterior. La lectura tiene un máximo de 12.000 caracteres y la interfaz avisa cuando una respuesta más larga se recorta. Preferencia de voz `es-AR`, fallback `es-ES`, tasa limitada de 0,75 a 1,25.

Esto es reproducción TTS por partes, no streaming de tokens desde Groq. El cliente Groq actual sigue usando `stream=false`; no se declara streaming SSE ni latencia de primer token.

## Endurecimiento Android 2.9.2

Se eliminó del manifiesto el stub exportado `JarvisRecognitionService`, que no implementaba reconocimiento y respondía siempre con error. La integración de asistente conserva `VoiceInteractionService` y `VoiceInteractionSessionService`; el dictado usa `SpeechRecognizer.createSpeechRecognizer(context)` y el proveedor predeterminado de Android. Se mantiene la consulta de `android.speech.RecognitionService` requerida para la visibilidad de servicios en Android 11+.

La frase configurada no es detección local de bajo consumo: se compara contra el texto reconocido. JARVIS muestra ese límite en Ajustes y al activar la escucha continua.

## Versiones examinadas

| APK | SHA-256 | Uso en la reconstrucción |
|---|---|---|
| `JARVIS-VERDE-1.4.4(1).apk` | `f01a00a0359dd6dea7bc36122a63c6ab1a6c84c6f36c9cc2c01f5992da7db545` | Base de la interfaz, package ID y formato de almacenamiento. |
| `JARVIS-pro(3).apk` | `8b9c7feaaa87108ef65322535c26f4e4dd063fdb13c1b7cf30df59192591af8c` | Referencia de Groq, Keystore y servicio wake word. |
| `JARVIS-Profesional-Lolo-v1.4(3).apk` | `47f03b29a717865d63382b2323286e11fb1f217b8165732c9f210a6a56efff66` | Referencia de `WakeWordService`, `ScreenCaptureService`, `AppDataVault` y `GroqApiKeyVault`. |
| `JARVIS-by-lolo-interfaz-verde(3).apk` | `2583442107ecd296cdec582f596eeb32c5762f10ee4e528d6a8eb75393063944` | Variante de interfaz anterior. |
| `JARVIS-by-lolo-production(3).apk` | `6c12ae172ffd7ab38be6414108504069fb6c126cd325edea2652029451f323c6` | Variante de producción anterior. |

Las cinco subidas nuevas eran idénticas byte por byte a los archivos equivalentes compartidos antes.

## Funciones reconstruidas

- Groq Chat Completions con clave cifrada en AndroidKeyStore; modelo predeterminado `openai/gpt-oss-120b`; las capturas usan `qwen/qwen3.8-27b` si el modelo elegido no admite imágenes. El ID del modelo se puede cambiar desde Ajustes.
- Persistencia cifrada de estado de la aplicación y clave Groq.
- TextToSpeech nativo en español (preferencia es-AR, fallback es-ES).
- Dictado iniciado por botón y servicio de escucha visible por notificación.
- Captura MediaProjection de una imagen, comprimida y devuelta a la interfaz para aprobación.
- Burbuja flotante Android opt-in, movible, accesible y sin activación autónoma del micrófono.
- Acceso opcional a notificaciones Android, con almacenamiento cifrado local, límite de 40 elementos y acción para borrarlas.
- Memoria con etiquetas, fijado, vínculos bidireccionales y limpieza de vínculos al borrar recuerdos.
- Agente Groq en modo planificación, con lista blanca de herramientas y aprobación individual para cada paso antes de ejecutarlo.
- Rutinas manuales Normal/Taller/Estudio/Noche/Conducción/Concentración y perfiles personalizados basados en esos modos.
- Interfaz simplificada de conducción que no controla el vehículo y muestra advertencias de seguridad.
- Centro de seguridad con estado de permisos, burbuja, clave Groq, almacenamiento y captura.
- Estado de batería, conectividad, permisos, versión y disponibilidad de voz.
- Portapapeles, compartir texto, ajustes de aplicación y notificaciones.

## Límites conocidos

1. La escucha continua compara la frase de activación dentro de transcripciones de `SpeechRecognizer`; no es un detector hotword DSP local. El proveedor predeterminado del sistema puede usar red, consumir batería y detenerse. No garantiza escucha permanente con pantalla apagada.
2. Android 14/15 requiere iniciar los servicios de micrófono desde una situación permitida y el usuario debe conceder permisos. El servicio tiene notificación visible y acción para detenerlo; no se reinicia desde el arranque.
3. La captura exige consentimiento explícito de Android en cada sesión; la imagen vuelve a la app para que el usuario la revise.
4. La burbuja y el lector de notificaciones están incorporados en la fuente, pero todavía requieren compilación y validación en un Android real. La burbuja depende del permiso «Mostrar sobre otras apps»; el lector depende del acceso especial a notificaciones. Ambos son opt-in y no se conceden en silencio.
5. El lector conserva texto de previsualización de hasta 40 avisos en un almacén cifrado independiente. No se reenvía a Groq ni se sincroniza. El usuario puede borrar los avisos desde la pantalla Notificaciones.
6. No se implementó `AccessibilityService`, lectura continua de pantallas de otras apps ni ejecución autónoma de acciones sensibles. El agente propone planes; el usuario revisa y agrega pasos manualmente a Tareas.
7. Las rutinas se activan manualmente. Todavía no hay disparadores automáticos por hora, ubicación, Bluetooth o calendario. El modo conducción simplifica la interfaz, pero no reemplaza Android Auto ni controla el vehículo.
8. No se probó en un Motorola real. Las pruebas web usan Chromium con un puente Android simulado; los contratos Kotlin/manifest se inspeccionan estáticamente. La selección de asistente digital depende de los ajustes del fabricante y debe validarse en el dispositivo.
9. No se pudo ejecutar Gradle en el entorno de preparación porque no hay Android SDK/Gradle instalado. El workflow prepara Java 17, Gradle 8.11.1 y Android SDK 35 en GitHub Actions e incluye las pruebas de interfaz en Chromium.
10. La APK de depuración usa el sufijo de paquete `.rebuilddebug` para instalarla en paralelo a la app existente. La versión release tiene firma distinta salvo que el propietario aporte la clave original; Android no permite actualizar una instalación con firma distinta. El acceso a datos cifrados antiguos también depende de conservar el UID/paquete y la clave AndroidKeyStore original.

## Paridad con JARVIS Verde 2.0

La fuente se comparó con los recursos extraídos de `JARVIS_VERDE_2_0.apk`: se conservaron las 11 vistas, las 81 funciones de `app.js` (con renombre de las tres funciones Gemini), las 26 funciones de `core.js` (con el constructor de payload renombrado), y las 26 llamadas del puente Android (solo cambian las cuatro llamadas de IA/credenciales). La auditoría detallada está en `docs/PARIDAD_BASE_2_0_GROQ.md`.

## Integración Groq 2.8

La app consulta `POST https://api.groq.com/openai/v1/chat/completions` con `Authorization: Bearer`. El modelo predeterminado es `openai/gpt-oss-120b`; se puede cambiar en Ajustes usando cualquier ID publicado por Groq. El plan gratuito de Groq tiene límites por minuto y por día; si se superan, JARVIS muestra el error 429.

La clave se guarda cifrada en Android Keystore/ AES-GCM en el teléfono. No se debe incluir en el ZIP, repositorio ni capturas. Como el cliente se conecta directamente desde el teléfono, la clave se descifra en memoria para realizar la petición; establecé un límite de gasto en el panel de Groq y revocala si sospechás que se expuso.

Las capturas enviadas a visión usan una parte `image_url` con data URL base64. El modelo elegido debe admitir entrada de imagen; si el modelo elegido no admite imágenes, JARVIS usa `qwen/qwen3.8-27b` para esa consulta. Las imágenes solo salen del teléfono tras la revisión y confirmación que ya muestra JARVIS.

## Cómo compilar más adelante

Subir el **contenido completo de esta carpeta** a la raíz de un repositorio GitHub en la rama `main` o `master`, incluida la carpeta oculta `.github`. El workflow se inicia al hacer push o manualmente desde **Actions → JARVIS Verde 2.7.1 Seguridad reforzada → Run workflow**. Solo si las pruebas y la compilación terminan correctamente, aparece el artifact `JARVIS-VERDE-2.7.1-SEGURIDAD-REFORZADA-DEBUG`.

No guardar una API Key real en el repositorio. La clave debe introducirse desde la propia aplicación una vez que esté instalada.

## Mejoras 2.2

- Tareas con prioridad alta/normal/baja y fecha límite opcional; filtros por todas, pendientes, para hoy y completadas. Los vencimientos se muestran localmente, sin afirmar que exista una alarma cuando la app está cerrada.
- Resumen diario local con tareas pendientes/vencidas, prioridades, temporizadores y recuerdos fijados. El contenido se genera en el teléfono y no se manda a Groq.
- Temporizador Pomodoro con concentración de 25 minutos, pausa corta de 5 minutos y descanso largo de 15 minutos. Depende de que JARVIS siga activo; no sustituye una alarma Android de segundo plano.
- Ajuste del máximo de tokens de respuesta (768, 2048 o 4096). Kotlin limita cualquier valor solicitado a 256–4096 para evitar solicitudes desmedidas.

## Estado de validación de 2.2

La fuente 2.2 conserva las funciones anteriores y añade organización avanzada, resumen local, Pomodoro y control de longitud de respuesta. Las pruebas locales disponibles verifican la estructura, JavaScript, contratos y recorrido de navegador simulado. La compilación Android y la prueba con un Motorola real siguen pendientes.

## Estado de validación de 2.1

La adaptación Groq ya pasó las pruebas locales de contrato JavaScript–Android, JavaScript, estructura, service worker y recorrido de navegador con puente nativo simulado. Todavía falta compilar la fuente 2.1 y realizar una consulta real con la clave del usuario desde Android. No hay clave real incluida en este proyecto.

## Pruebas locales del proyecto

Con Node.js, Python 3, Chromium y Playwright instalados:

```bash
./tests/run-suite-once.sh
```

El workflow de GitHub ejecuta el contrato nativo, núcleo web, estructura estática y service worker antes de compilar.


## Mejoras 2.3

- Catálogo público de modelos Groq dentro de Ajustes.
- Búsqueda del catálogo desde la API pública `/api/v1/models`; no se transmite ni necesita la clave API para consultar el listado.
- Selector de modelos con etiquetas para modelos gratuitos según los precios publicados, soporte de imágenes según modalidad y ventana de contexto.
- Al seleccionar un modelo se muestra su modalidad, contexto y precios de entrada/salida reportados por Groq.
- El ID seleccionado se guarda solo al pulsar Guardar modelo. Se conserva la opción de escribir un ID manualmente.
- El catálogo es informativo: disponibilidad, límites y precios pueden cambiar y no garantizan que el modelo responda en todas las cuentas.

## Estado de validación de 2.3

La sintaxis JavaScript, las 16 pruebas del núcleo, las pruebas estáticas, Service Worker y los 26 contratos JavaScript–Android pasan localmente. El recorrido de navegador se está revisando; una limitación del entorno de pruebas al crear archivos temporales se corrigió en el test. La compilación Gradle y la prueba física en Android siguen pendientes.


## Mejoras 2.4 — integración del asistente digital

- Se recuperó de la fuente entregada 1.6 la integración `VoiceInteractionService` y `VoiceInteractionSessionService`. El dictado y el reconocimiento usan `SpeechRecognizer` del sistema; JARVIS no implementa un proveedor `RecognitionService` propio.
- El manifest vuelve a exponer JARVIS en el selector de asistente digital de Android y añade el intent `ASSIST` a la actividad.
- Cuando Android invoca JARVIS, la app espera a que WebView termine de cargar, abre el chat y solicita dictado nativo; si la palabra clave estaba activa, la pausa antes de abrir el micrófono manual para evitar dos escuchas simultáneas.
- Se añadió un acceso en Ajustes para abrir la pantalla de voz/asistente de Android. El usuario debe elegir JARVIS manualmente y conceder el permiso de micrófono.
- Se mantienen Groq, catálogo de modelos, memoria, agente, burbuja, notificaciones, visión, rutinas, conducción, tareas y Pomodoro de 2.3. No se recupera Gemini como IA activa.

**Activación:** Ajustes → Apps → Apps predeterminadas → App de asistente digital → JARVIS. En los Motorola, la ruta o el gesto del botón de encendido puede variar según versión de Android.

**Validación:** código y contratos inspeccionados; falta compilar con Gradle y verificar el gesto/selección en el Motorola real. La declaración de asistente no garantiza que todos los fabricantes permitan asignar el gesto de encendido a una app de terceros.


## Mejoras 2.5 — ASTRA Launcher azul

- Nueva pantalla principal inspirada en las referencias SCI-FI / ASTRA: fondo espacial azul, HUD de fecha y semana, lectura de batería Android cuando el puente nativo la informa y núcleo central luminoso.
- Lanzador circular con accesos funcionales a Tareas, Memoria, Aplicaciones, Panel, Agente, Rutinas, Seguridad y Ajustes.
- El núcleo central activa el mismo control de voz existente; no duplica ni reemplaza el motor de conversación.
- Paleta azul/cian aplicada también a paneles secundarios para mantener coherencia visual.
- Se conservan Groq, catálogo de modelos y funciones anteriores. La batería muestra `--%` cuando el sistema no permite consultarla; no se inventa un valor.


## Estado de validación 2.5

- JavaScript sintáctico y las 16 pruebas del núcleo: aprobados.
- Estructura HTML, 199 IDs únicos, CSP, service worker, manifest y accesos orbitales: aprobados.
- 27 contratos JavaScript–Android: aprobados.
- Recorrido completo en Chromium con puente Android simulado: aprobado; sin errores de página ni consola. Se verifican accesos del lanzador, fecha, batería simulada, Groq y módulos existentes.
- No se ejecutó Gradle ni se compiló un APK 2.5 en esta preparación; tampoco se probó en un Motorola físico. El workflow GitHub incluido genera un APK debug solo si termina correctamente.
