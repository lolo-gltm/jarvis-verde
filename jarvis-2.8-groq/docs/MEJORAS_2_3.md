# JARVIS Verde 2.3 — Catálogo OpenRouter

## Función nueva

En Ajustes se agregó un catálogo que consulta `https://openrouter.ai/api/v1/models` para mostrar modelos disponibles y permitir seleccionarlos sin escribir el identificador manualmente.

- No requiere enviar la clave API para leer el catálogo público.
- Distingue los modelos con precio de entrada y salida en cero según el catálogo (etiqueta GRATIS).
- Señala modalidades cuyo campo publicado contiene `image`.
- Muestra contexto y precios publicados de entrada/salida.
- La selección se copia al campo de modelo, pero solo se guarda cuando se pulsa **Guardar modelo**.
- Se conserva el ingreso manual de identificadores y `openrouter/auto`.
- Si no hay conexión o cambia el formato del catálogo, la función informa el error y no bloquea el resto de JARVIS.

## Seguridad y límites

El catálogo no prueba que el modelo sea utilizable por una cuenta concreta, no garantiza disponibilidad futura y no calcula el costo final de una conversación. Los precios y las capacidades pueden cambiar en OpenRouter. Antes de elegir un modelo, revisá la información de tu cuenta y configurá un límite de gasto.

La clave API continúa en el almacenamiento cifrado nativo separado. No se agrega a los respaldos, al catálogo ni al código web.

## Pruebas realizadas

- `node --check` sobre `app.js`.
- 16 pruebas del núcleo JavaScript.
- Pruebas estáticas: 192 IDs HTML únicos.
- Pruebas de Service Worker.
- 26 contratos JavaScript–Android.
- Recorrido Chromium simulado: incluye respuesta mock del catálogo, selección de modelo gratuito con visión, guardado del ID, y termina sin errores de página ni consola.

## Pendiente

No se ejecutó una compilación Gradle de esta versión ni una prueba física en Android. La consulta real al catálogo depende de conectividad y de que OpenRouter permita la solicitud desde el WebView del dispositivo; si falla, se puede seguir ingresando el ID manualmente.
