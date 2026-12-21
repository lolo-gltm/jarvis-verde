# Auditoría de paridad — JARVIS Verde 2.0 + OpenRouter

Fecha: 7 de diciembre de 2026.

## Objetivo

Mantener la base funcional de `JARVIS_VERDE_2_0.apk` y sustituir únicamente la integración de IA Gemini por OpenRouter. No se generó un APK nuevo en esta etapa.

## Base usada para la comparación

- APK analizada: `JARVIS_VERDE_2_0.apk`.
- SHA-256 de la APK base: `bf60e63dd2980c67da4872814a0b24e5e6a6a95b5b9fcb4f31202e99c6d36c5d`.
- Se extrajeron los recursos web del APK y se compararon con `app/src/main/assets/public/` de esta fuente OpenRouter.
- La APK base y la descargada anteriormente desde el artefacto de GitHub coincidían byte por byte.

## Resultado de la comparación de interfaz y lógica

| Componente | Base 2.0 | Fuente OpenRouter | Resultado |
|---|---:|---:|---|
| Vistas principales | 11 | 11 | Todas conservadas |
| Funciones de `app.js` | 81 | 81 | Solo 3 funciones de estado/configuración Gemini se renombran a OpenRouter |
| Funciones de `core.js` | 26 | 26 | El constructor de payload Gemini pasa a OpenRouter |
| Llamadas al puente Android | 26 | 26 | 22 permanecen iguales y 4 son sustituidas por su equivalente OpenRouter |
| IDs de interfaz | 173 | 176 | 162 IDs no relacionados con IA permanecen; los controles Gemini se sustituyen por OpenRouter y se agregan 3 controles de modelo |
| `ui-effects.js` | idéntico | idéntico | Sin cambios |

Las 11 vistas que permanecen son: Chat, Memoria, Tareas, Acciones, Ajustes, Panel, Agente, Rutinas, Conducción, Notificaciones y Seguridad.

Las cuatro llamadas nativas cambiadas son exclusivamente las relacionadas con IA y credenciales:

- `askGemini` → `askOpenRouter`
- `saveGeminiApiKey` → `saveOpenRouterApiKey`
- `deleteGeminiApiKey` → `deleteOpenRouterApiKey`
- `geminiKeyStatus` → `openRouterKeyStatus`

El resto del contrato nativo (estado local, permisos, burbuja, notificaciones, captura de pantalla, voz, palabra de activación, TTS, portapapeles y compartir) se mantiene.

## Módulos mantenidos

- Chat y conversación, voz hablada y dictado.
- Memoria local, recuerdos, etiquetas, fijado y vínculos.
- Tareas y temporizadores.
- Acciones locales con confirmación.
- Agente de planificación con revisión humana.
- Rutinas y modo conducción.
- Burbuja flotante con permiso explícito.
- Captura puntual de pantalla mediante MediaProjection, con revisión antes del envío.
- Lector opcional de notificaciones y almacenamiento local cifrado.
- Panel de seguridad, estado del sistema y almacenamiento protegido.

## Pruebas ejecutadas sobre esta fuente

- Contrato JavaScript–Android: aprobado; 26 llamadas del JS están implementadas como métodos `@JavascriptInterface`.
- Núcleo JavaScript: 16 pruebas aprobadas.
- Pruebas estáticas: aprobadas; 176 IDs únicos y estructura consistente.
- Service Worker: pruebas aprobadas.
- Recorrido Chromium con puente Android simulado: aprobado; paneles de agente, rutinas, conducción, notificaciones y seguridad presentes, sin errores de consola ni de página.
- Revisión estática de la clave: no se encontró una clave API incrustada en los recursos JavaScript.

## Diferencias intencionales porque cambia el proveedor de IA

- Gemini se reemplaza por OpenRouter Chat Completions.
- La clave OpenRouter se almacena en un espacio cifrado independiente con Android Keystore.
- Se incorpora el selector de modelo, con `openrouter/auto` como valor inicial.
- Los mensajes, recordatorios de privacidad, panel de estado y pantalla inicial ahora nombran OpenRouter.
- Se actualizan la versión y el identificador de caché del Service Worker para evitar reutilizar recursos antiguos.

## Límites importantes

La APK entregada no incluye el proyecto Kotlin original como fuente legible. Por eso el host Android de esta carpeta es una reconstrucción compatible guiada por el manifiesto, firmas DEX y el contrato nativo de las APK; no es una copia textual del código Kotlin original. Las funciones se verificaron por correspondencia de vistas, lógica web, servicios declarados, puente y pruebas estáticas/simuladas.

No se probó una llamada real a OpenRouter porque la clave privada pertenece al usuario y no se debe compartir en este chat. Tampoco se generó un APK nuevo en esta etapa, conforme al pedido de seguir mejorando antes de compilar.
