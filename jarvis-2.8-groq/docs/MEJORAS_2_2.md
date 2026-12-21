# JARVIS Verde 2.2 — mejoras sobre la base 2.1 OpenRouter

## Funciones añadidas

1. **Tareas priorizadas**: prioridad alta, normal o baja, con fecha límite local opcional, filtros Todas/Pendientes/Para hoy/Hechas y búsqueda.
2. **Resumen diario privado**: cuenta pendientes, completadas, vencidas, tareas para hoy, prioridad alta, próximos vencimientos, temporizadores y recuerdos fijados. Se construye en JavaScript en el dispositivo y no se envía a OpenRouter.
3. **Pomodoro**: 25 minutos de concentración, 5 minutos de pausa y 15 minutos de descanso largo; el contador de sesiones se reinicia por fecha local. Usa temporizadores de la aplicación y requiere que JARVIS siga ejecutándose.
4. **Control de tokens**: modo breve (768), equilibrado (2048) y detallado (4096). El cliente nativo limita cualquier solicitud al rango 256–4096.

## Compatibilidad y migración

- Los registros de tareas antiguos conservan el texto, el estado y las fechas; reciben `priority: normal` y `dueDate: ""`.
- Los temporizadores antiguos reciben `kind: general`.
- La configuración nueva tiene valores predeterminados seguros; no requiere borrar los datos anteriores.
- No se añadió ningún permiso Android nuevo.
- No se modificó ni se exportó la clave API OpenRouter.

## Límites

- La fecha límite se muestra en JARVIS, pero no crea una alarma Android cuando la aplicación está cerrada.
- Pomodoro usa el temporizador ya existente de la app. Android puede suspender la ejecución si JARVIS queda detenido o restringido en segundo plano.
- El resumen diario es local y no utiliza IA; no puede conocer eventos externos ni la agenda del usuario.
- El límite de tokens afecta solo la cantidad máxima de salida pedida a la API. No fija el precio, ni garantiza un costo exacto.

## Validación

Se actualizaron las pruebas estáticas para verificar controles, funciones, versión, caché y límite nativo de tokens. Las pruebas automáticas del navegador no sustituyen la compilación de Gradle ni las pruebas en un teléfono Android físico.
