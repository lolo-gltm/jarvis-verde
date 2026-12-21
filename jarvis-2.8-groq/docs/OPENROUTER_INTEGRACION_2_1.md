# Integración OpenRouter — JARVIS Verde 2.1

## Conexión

- Endpoint: `POST https://openrouter.ai/api/v1/chat/completions`.
- Autenticación: `Authorization: Bearer <clave>`.
- Formato: mensajes compatibles con Chat Completions (`system`, `user`, `assistant`).
- Respuesta: `choices[0].message.content`.
- Modelo inicial: `openrouter/auto` (Auto Router). Se puede sustituir desde Ajustes por un identificador `proveedor/modelo`.
- El coste de Auto Router no es fijo: depende del modelo que atienda cada petición. Revisar los límites de presupuesto de la clave en OpenRouter.

## Seguridad

La clave se guarda en un namespace de preferencias dedicado (`jarvis_openrouter_credentials`), cifrada con AES-GCM y una clave AES independiente alojada en AndroidKeyStore (`jarvis_openrouter_api_key_v1`). No se almacena en `localStorage`, memoria de chat, exportaciones, HTML/JS, `BuildConfig` ni GitHub Actions. El código no registra cabeceras ni claves.

La app realiza la petición desde el propio dispositivo. Por ello, el token se descifra en memoria mientras se ejecuta la llamada y una app/dispositivo comprometido podría acceder a él. Mantener un límite de gasto en OpenRouter y revocar la clave ante cualquier sospecha de exposición.

## Historial, agente y visión

El cliente antepone un mensaje `system` con las reglas de JARVIS, agrega hasta 8 recuerdos relevantes solo cuando el usuario habilitó compartir memoria y envía hasta los últimos 12 mensajes válidos. El modo agente actual sigue siendo **planificación con revisión humana**; esta primera integración todavía no envía funciones/herramientas (`tools`) al modelo ni ejecuta acciones sensibles por sí sola. Esa ampliación se deja para una etapa posterior con lista de herramientas permitidas, confirmación por acción y registro de resultados.

La visión adjunta la captura revisada como `image_url` con una data URL base64. La solicitud se hace solo después del consentimiento de captura de Android y de la confirmación del usuario en la previsualización. Un modelo fijo configurado manualmente debe admitir entrada de imagen; de lo contrario OpenRouter puede devolver que no hay una ruta de visión disponible.

## Errores manejados

El cliente entrega mensajes diferenciados para 400 (solicitud/modelo), 401 (clave), 402 (crédito o presupuesto), 403 (restricción), 404 (modelo/ruta), 408 (timeout), 413 (tamaño), 429 (límite) y errores 5xx del servicio/proveedor.

## Verificaciones hechas a la fuente

- Contratos JavaScript–Android, tests del núcleo, estructura estática, service worker y recorrido Chromium con el puente Android simulado.
- Se verifica que no haya claves OpenRouter reales en los recursos web.
- No se probó una petición real contra OpenRouter con una clave del usuario ni se compiló el APK de esta iteración. Eso queda deliberadamente pendiente para la siguiente etapa.
