# JARVIS Verde 2.7.1 — endurecimiento de seguridad

Esta revisión conserva los módulos y herramientas de la versión 2.7. El objetivo es reducir la posibilidad de que una respuesta de la IA se transforme en una acción del teléfono sin una decisión visible del usuario.

## Cambios aplicados

- Cada paso propuesto por el agente vuelve a validarse inmediatamente antes de ejecutarse y pide una aprobación nueva. Una aprobación no autoriza pasos siguientes.
- Las acciones Android sensibles se muestran en un diálogo nativo de Android, con el detalle de la operación y botones **Permitir una vez** y **Cancelar**. La antigua entrada síncrona `executeAction` queda denegada.
- Solo puede existir una autorización nativa pendiente a la vez. Si JARVIS no está visible/activo, la acción se rechaza; si la app pasa a segundo plano con un diálogo de autorización abierto, ese diálogo se cierra y la acción se cancela. Los controles de autorización descartan toques cuando la ventana está cubierta por otra superposición.
- Los argumentos se validan de nuevo en Kotlin y la lista de herramientas permitidas sigue siendo cerrada. No se incorpora shell, ejecución de código arbitrario, `ProcessBuilder` ni `DexClassLoader`.
- El micrófono puntual y la escucha continua tienen confirmaciones nativas separadas. La escucha continua mantiene su notificación persistente con acción para detenerla. La palabra clave al iniciar está apagada por defecto.
- La captura de pantalla sigue siendo de una sola imagen: Android pide autorización del sistema, JARVIS muestra la imagen para revisión y solo se envía si el usuario toca **Enviar a OpenRouter**. Descartarla borra la imagen temporal.
- Las notificaciones permanecen en el almacén local cifrado. El resumen con IA solo se hace cuando el usuario lo solicita explícitamente; se limitan y se filtran patrones comunes de correo, enlaces, teléfonos, números largos y etiquetas de contraseñas/códigos antes de enviarlos.
- El envío de recuerdos a la IA sigue desactivado por defecto y es opcional.
- Las llamadas y mensajes se preparan para abrir el marcador o la app de mensajes; JARVIS no toca el botón final de llamada/envío.
- WebView bloquea contenido de red no permitido; solo carga los recursos empaquetados de la app y deja pasar la consulta GET pública del catálogo de modelos de OpenRouter. Se mantienen CSP, Safe Browsing, HTTPS obligatorio y acceso a archivos desactivado.
- La clave OpenRouter permanece en Android Keystore y no se incorpora al HTML/JavaScript.
- Cada consulta a OpenRouter solicita `provider.data_collection = "deny"` y `provider.zdr = true`. Si no existe una ruta compatible, la solicitud falla sin rebajar silenciosamente los filtros.

## Funciones conservadas

Chat, OpenRouter, memoria, tareas, historial, agente, rutinas, temporizadores, alarmas, recordatorios, modo conducción, notificaciones, captura de pantalla, burbuja flotante, integración de asistente Android, voz y acciones permitidas continúan en el proyecto. Algunas operaciones muestran una confirmación adicional, que es intencional y no elimina su capacidad.

## Privacidad de OpenRouter

El filtro por solicitud `zdr: true` restringe la inferencia a endpoints ZDR, pero OpenRouter documenta que los endpoints de *Safety Retention* también pueden ser elegibles si la cuenta no está configurada como **ZDR only**. Para el nivel más estricto, el usuario debe activar **ZDR only** en los controles de privacidad de su cuenta. Esa opción puede reducir los modelos disponibles. `data_collection: "deny"` excluye proveedores que pueden recopilar datos según la clasificación de OpenRouter.

La política del proveedor/modelo sigue siendo relevante: la consulta, el historial seleccionado, recuerdos optativos o una captura aprobada salen del teléfono para generar la respuesta. No se deben enviar contraseñas, códigos de acceso, claves, datos bancarios o información privada de terceros. La protección ZDR no significa que ningún sistema procese la solicitud; significa que el endpoint seleccionado aplica su política de no retención correspondiente.

## Lo que esta revisión no puede garantizar

- No existe una garantía de seguridad absoluta ni una auditoría formal de penetración.
- El puente `addJavascriptInterface` sigue siendo una superficie sensible de WebView. Por eso el contenido externo no se carga dentro del WebView y los recursos de la app quedan sujetos a CSP; aun así, una vulnerabilidad XSS en el propio contenido empaquetado podría intentar invocar métodos expuestos.
- El reconocimiento de voz de Android puede usar un proveedor de voz independiente de OpenRouter. La aplicación informa esto antes de iniciar la escucha, pero su tratamiento de audio depende de ese proveedor y de los ajustes del dispositivo.
- La autorización de una acción significa que el usuario la aprobó en ese momento; no puede garantizar que otra app, sistema operativo o proveedor externo ejecute exactamente el efecto esperado.
- El APK no fue recompilado ni instalado en un dispositivo durante esta tarea. El entorno disponible no tiene Gradle, Android SDK ni Android build-tools. Esta entrega es el **código fuente endurecido**; hace falta compilarlo y probarlo en Android antes de sustituir el APK instalado.

## Verificación realizada

- Suite de pruebas JavaScript, estáticas y de contrato Android ejecutada; incluye comprobaciones de cancelación al pasar a segundo plano y mitigación de toques superpuestos.
- Prueba de navegador general ejecutada por el proyecto sin errores de página ni consola.
- Prueba E2E de agente con Playwright: no ejecutada porque Playwright no está instalado en el entorno.
- Compilación Android y prueba en dispositivo: pendientes por falta de Gradle/Android SDK en el entorno.

## Referencias oficiales

- OpenRouter, filtros de proveedor y ZDR: https://github.com/OpenRouterTeam/docs/blob/main/guides/routing/provider-selection.mdx
- OpenRouter, Zero Data Retention: https://github.com/OpenRouterTeam/docs/blob/main/guides/features/zdr.mdx
- Android, riesgos de puentes nativos WebView: https://developer.android.com/privacy-and-security/risks/insecure-webview-native-bridges
