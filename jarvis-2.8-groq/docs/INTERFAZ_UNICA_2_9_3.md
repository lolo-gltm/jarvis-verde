# JARVIS Verde 2.9.3 — interfaz única

## Objetivo
Concentrar la interacción cotidiana en una sola pantalla principal. No se muestran accesos rápidos, pestañas, menús, botones de ajustes ni campo de texto.

## Interacción
- Un único control visible inicia/detiene la captura puntual de voz.
- El asistente devuelve respuestas habladas y mantiene una conversación en la misma pantalla.
- Los comandos locales (memoria automática, tareas, temporizadores, cálculos y rutinas) siguen usando el motor existente.
- Las acciones externas se representan en la pantalla principal con una confirmación contextual.
- Los errores de Groq pueden ofrecer un reintento desde la conversación.

## Módulos internos
Las vistas de memoria, tareas, proyectos, agente, rutinas, conducción, notificaciones, seguridad y configuración permanecen en el código para que las funciones existentes no se pierdan. No se muestran como accesos ni cambian la pantalla principal cuando el asistente las consulta.

## Límites intencionales
- El permiso inicial de micrófono y permisos especiales de Android siguen perteneciendo al sistema operativo.
- No se activa el micrófono de forma oculta ni se fuerza escucha continua al iniciar.
- Llamadas, SMS, enlaces externos, captura de pantalla y operaciones sensibles siguen necesitando la autorización o confirmación correspondiente.
- La clave personal de Groq no se puede crear automáticamente desde la aplicación; en instalaciones nuevas se necesita una clave propia. Una actualización sobre 2.9.2 conserva los datos únicamente cuando Android acepta el mismo certificado de firma y paquete.
- La escucha continua actual depende del servicio de reconocimiento del sistema y no equivale a un detector local de palabra de activación de bajo consumo.

## Pruebas
Se añade una prueba visual/funcional de la interfaz única, la entrada por voz, la persistencia de pantalla durante la navegación interna y las confirmaciones. El resto de los módulos se mantiene cubierto por las pruebas existentes.
