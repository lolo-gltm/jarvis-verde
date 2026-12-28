# LOLO JARVIS VERDE 2.9.2 — Groq

La fuente Android mantenida para esta evolución está en `jarvis-2.8-groq/`. La rama de trabajo es `jarvis-verde-2.9.2`; la rama estable `main` no se modifica.

## Compilación y pruebas

El workflow activo está en `.github/workflows/android.yml` y ejecuta la fuente de `jarvis-2.8-groq/`. Valida la suite JavaScript/Python/navegador/contratos, ejecuta pruebas Kotlin para Debug y Release y solo publica APK cuando puede firmarlo con una clave persistente.

La compilación no descarga un ZIP externo ni sustituye la fuente del repositorio por una versión anterior.

## Identificadores Android

- Debug: `com.jarvisverde.app.rebuilddebug` (se mantiene el sufijo existente).
- Release: `com.jarvisverde.app`.
- Versión: `versionCode 32`, `versionName 2.9.2-groq`.

Debug y Release usan claves distintas, ambas persistentes entre ejecuciones de GitHub Actions. No guardes archivos JKS ni contraseñas en el repositorio.

## Configurar firmas

Seguí `jarvis-2.8-groq/docs/FIRMA_Y_MIGRACION_2_9_2.md` para generar los keystores localmente y cargar sus valores como GitHub Actions Secrets. No compartas contraseñas ni archivos de claves en chats, issues o commits.

**Importante:** las claves persistentes nuevas estabilizan las versiones futuras. No pueden reproducir la firma de APK antiguas si la clave privada original no está disponible. No desinstales una versión instalada ni intentes actualizarla hasta verificar la huella del certificado y hacer una copia de los datos que JARVIS permita exportar.
