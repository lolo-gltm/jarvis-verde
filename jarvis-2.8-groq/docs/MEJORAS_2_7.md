# JARVIS Verde 2.7 — funciones nuevas SIN tocar la interfaz

Base: 2.6 (ASTRA + capa minimal). Contrato `NO_TOCAR_INTERFAZ.md` respetado: el único cambio en `index.html` son dos etiquetas `<script>`; CSS, iconos, arte y navegación son idénticos (verificado byte a byte).
La única pieza visible nueva es la **tarjeta de aprobación** del agente (reusa clases `primary`/`pill` y los colores existentes): una aprobación explícita no puede quedar oculta.

## Qué se agregó
1. **Motor de acciones con lista blanca** — `actioncore.js` (validación, riesgo, plan) + `actions/ActionExecutor.kt` (revalida y ejecuta). 12 herramientas nativas (abrir app, ajustes, linterna, multimedia, navegación, preparar llamada/SMS, temporizador, alarma, recordatorio, compartir, evento de calendario) y 3 internas (tarea, memoria, decir). Lista idéntica en JS y Kotlin (la comprueba `native_contract_test.py`).
2. **Agente ejecutor** — el modelo propone un bloque JSON; se valida paso a paso; riesgo bajo/medio/alto; aprobación explícita si hay algo medio o alto; ejecución en orden, cancelable, con resultado real. Si Android no puede confirmar el efecto se informa "◐ sin verificar". Una herramienta ajena invalida el plan entero. Historial cifrado (dentro del estado cifrado), "historial de acciones" / "borrá el historial de acciones".
3. **Recordatorios que suenan con la app cerrada** — `scheduling/` (AlarmManager exacto si Android lo permite, aproximado si no; reprogramación tras reinicio/cambio de hora/zona; notificación con Completar / Posponer 10 min / Abrir). Comandos: "recordame en 10 minutos…", "recordame mañana a las 9…", "mis recordatorios", "cancelá el recordatorio 2", "permitir alarmas exactas".
4. **Compartir con JARVIS** — aparece en el menú Compartir de Android (texto/enlaces). No se envía a ninguna IA hasta que lo pedís: "resumilo", "traducilo al inglés", "extraé tareas", "leelo", "explicámelo", "guardalo en memoria". El contenido viaja marcado como dato, no como instrucciones.
5. **Resumen de notificaciones bajo demanda** — local por defecto; "resumilas con IA" envía solo app/título/texto corto sin números largos. Exclusión por app.
6. **Automatizaciones Bluetooth** — "cuando conecte los auriculares activá la rutina estudio". Al conectarse muestra una notificación; al tocarla se activa la rutina (Android no deja abrir pantallas solo desde segundo plano).
7. **Voz** — "pará/callate" corta la voz; "modo conversación activado" reabre el micrófono al terminar de hablar (opt-in; si te quedás en silencio se corta).
8. Comandos directos: linterna, multimedia (pausa/seguí/siguiente/anterior), "abrí los ajustes de wifi", "abrí <app>", "llevame a <lugar>", "mandá un mensaje a <número>: texto" (queda listo, enviás vos).

## Qué NO se hizo (y por qué)
- **"Hey JARVIS" offline (sherpa-onnx)**: requiere librería nativa + modelo en español, descarga y medición de batería en el Motorola. No se puede validar acá; se mantiene el flujo actual.
- **Interrupción hablando encima / voz del usuario vs TTS**: necesita cancelación de eco; queda en roadmap.
- **Home Assistant, OCR local, AppFunctions, Accesibilidad**: fuera de esta entrega (el roadmap las deja para fases posteriores; Accesibilidad no se agrega a propósito).
- Memoria semántica y briefing con calendario: no incluidos.

## Seguridad
Allowlist cerrada; nunca shell, clases, URIs libres ni JS del modelo; llamadas y SMS solo se preparan; no se agregó ningún permiso de Accesibilidad, contactos, calendario ni ubicación; las notificaciones no se envían a la IA salvo pedido explícito; el receptor de acciones no está exportado.

## Pruebas
`core`, `static`, `sw`, `actioncore` (Node), `native_contract_test.py` (incluye paridad JS/Kotlin, permisos y receptores), `app.browser.test.py` y `agent.browser.test.js` (25 comprobaciones con puente simulado).
**Límite real:** el Kotlin nuevo pasó revisión de sintaxis con el compilador de Kotlin pero NO se compiló contra el SDK de Android ni se probó en un teléfono. Compilar con GitHub Actions y probar en el Motorola: recordatorio con app cerrada, reinicio, linterna, multimedia, Bluetooth y compartir.
