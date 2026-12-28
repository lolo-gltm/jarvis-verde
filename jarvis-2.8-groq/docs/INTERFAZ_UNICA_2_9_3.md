# JARVIS Verde 2.9.3 — interfaz única

## Objetivo
Concentrar la interacción cotidiana en una sola pantalla principal. No se muestran accesos rápidos, pestañas, menús, botones de ajustes ni campo de texto.

## Interacción
- Un único control visible inicia/detiene la captura puntual de voz.
- El asistente devuelve respuestas habladas y mantiene una conversación en la misma pantalla.
- Los comandos locales (memoria automática, tareas, temporizadores, cálculos y rutinas) siguen usando el motor existente.
- Las acciones externas se representan en la pantalla principal con una confirmación contextual.
- Los errores de Groq pueden ofrecer un reintento desde la conversación.

## Comandos por voz conectados
- Rutinas: “activá la rutina Noche”, “activá la rutina Estudio”, “activá la rutina Normal”.
- Agente: “planificá mi semana”, “organizá mis tareas”. Los pasos locales solicitan aprobación; las acciones Android pasan por sus propias confirmaciones.
- Proyectos: “abrí proyecto” o “abrí carpeta de proyecto”; luego “explicá mi proyecto”, “revisá el código”, “mejorá la interfaz”, “aplicá los cambios”, “descartá los cambios”, “deshacé el último cambio” o “guardá una copia”.
- Los resultados del módulo de proyectos se muestran y, cuando la voz está activada, se leen en la conversación principal.

## Módulos internos
Las vistas de memoria, tareas, proyectos, agente, rutinas, conducción, notificaciones, seguridad y configuración permanecen en el código para que las funciones existentes no se pierdan. No se muestran como accesos ni cambian la pantalla principal cuando el asistente las consulta.

## Límites intencionales
- El micrófono se inicia con el único botón principal. No se activa escucha continua automáticamente ni se oculta el indicador de Android.
- Abrir un archivo o carpeta invoca el selector de documentos de Android: el usuario elige qué recurso comparte con JARVIS.
- Aplicar cambios de código invoca la confirmación nativa de Android. La orden de voz prepara la acción, pero no omite el permiso ni el diálogo del sistema.
- El permiso inicial de micrófono y permisos especiales de Android siguen perteneciendo al sistema operativo.
- No se activa el micrófono de forma oculta ni se fuerza escucha continua al iniciar.
- Llamadas, SMS, enlaces externos, captura de pantalla y operaciones sensibles siguen necesitando la autorización o confirmación correspondiente.
- La clave personal de Groq no se puede crear automáticamente desde la aplicación; en instalaciones nuevas se necesita una clave propia. Una actualización sobre 2.9.2 conserva los datos únicamente cuando Android acepta el mismo certificado de firma y paquete.
- La escucha continua actual depende del servicio de reconocimiento del sistema y no equivale a un detector local de palabra de activación de bajo consumo.

## Pruebas
Se añade una prueba visual/funcional de la interfaz única, la entrada por voz, la persistencia de pantalla durante la navegación interna y las confirmaciones. El resto de los módulos se mantiene cubierto por las pruebas existentes.
