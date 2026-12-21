# Notas Android y seguridad

## Estado de JARVIS Verde 2.2.0-openrouter

- La burbuja flotante usa `SYSTEM_ALERT_WINDOW` y `TYPE_APPLICATION_OVERLAY`. Es opcional, requiere que la persona habilite «Mostrar sobre otras apps» desde Ajustes de Android y solo sirve como acceso rápido para volver a JARVIS. No inicia el micrófono ni captura la pantalla.
- El lector de notificaciones es un `NotificationListenerService` separado, protegido por `BIND_NOTIFICATION_LISTENER_SERVICE`; el usuario debe habilitar manualmente el acceso especial en Ajustes. Los avisos se guardan cifrados localmente (máximo 40), no se envían a OpenRouter automáticamente y se pueden borrar desde la app.
- El servicio de burbuja se inicia con la app visible a partir de una acción explícita. No se promete reinicio autónomo ni persistencia garantizada si Android detiene el proceso; debe verificarse en un dispositivo real.
- No se implementó `AccessibilityService`: la app no lee de forma general el contenido de otras apps ni navega por ellas.


- La clave OpenRouter nunca se escribe en HTML, JavaScript, BuildConfig ni GitHub Actions. El código la lee del almacén AES-GCM protegido por AndroidKeyStore.
- El secreto de AndroidKeyStore no es una API Key de OpenRouter. El usuario debe configurar su propia clave al abrir la aplicación.
- El servicio de escucha se inicia por acción explícita del usuario, con permiso `RECORD_AUDIO`, tipo foreground `microphone`, notificación persistente y botón de detener. Devuelve transcripciones al WebView. No se configura reinicio tras BOOT_COMPLETED.
- Android SpeechRecognizer no es un detector de palabra clave local dedicado; el servicio puede usar reconocimiento en red, tener consumo de batería y detenerse.
- La captura se solicita mediante `MediaProjectionManager.createScreenCaptureIntent()`. La autorización del sistema es necesaria; se crea una captura puntual, se comprime y se entrega a la UI para revisión antes del envío a OpenRouter.
- No existe `AccessibilityService`. El permiso `SYSTEM_ALERT_WINDOW` sí está declarado para la burbuja opcional, pero no concede lectura del contenido de otras apps.
- Las llamadas, mensajes y enlaces externos deben seguir siendo confirmados por la interfaz; el host abre URIs explícitas con esquema permitido.
- Las acciones de red usan HTTPS y tiempos límite; no hay clave API fija en el proyecto.
- `allowBackup=false` impide que Android copie este almacén cifrado a un respaldo automático no controlado.

## Riesgo de actualización y persistencia

La nueva build usa `com.jarvisverde.app` y conserva el namespace/formato de almacenamiento de Verde 1.4.4. Sin embargo, las claves de AndroidKeyStore están ligadas a la identidad de la app. Si la nueva APK se firma con otra clave, Android rechazará la actualización sobre la anterior; al instalar como app nueva con la misma package id pero tras desinstalar la anterior, se borran las preferencias y claves antiguas. La firma original de la APK no equivale a poseer la clave privada de firma.
