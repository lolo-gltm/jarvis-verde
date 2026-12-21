# JARVIS Astra 2.5 — nueva interfaz

## Diseño
- Referencia visual: JARVIS ASTRA Launcher y Sci-Fi Themes compartidos por el usuario.
- Fondo espacial negro/azul, brillos cian, paneles HUD translúcidos, semana y fecha local.
- Núcleo JARVIS central con halo animado y accesos orbitales alrededor.
- Accesos a módulos reales: Tareas, Memoria, Acciones, Panel, Agente, Rutinas, Seguridad y Ajustes.
- El botón central delega en el micrófono actual; no crea un segundo motor de voz.
- Respeta `prefers-reduced-motion` y el ajuste local de movimiento reducido.

## Datos
- La fecha y semana salen del reloj local del teléfono.
- La batería se lee mediante `JarvisNative.systemStatus()` cuando está disponible, con fallback al Battery Status API del navegador. Si no hay permiso/API, se muestra `--%`.
- No se agrega geolocalización ni una consulta de clima inventada.

## Alcance conservado
Se mantiene el flujo existente de OpenRouter, memoria, agente, tareas, rutinas, acciones, burbuja, notificaciones, captura autorizada, conducción, seguridad y ajustes.
