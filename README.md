# JARVIS Verde — compilación automática de APK

Este repositorio genera un APK de prueba mediante GitHub Actions cuando se sube la fuente ZIP.

## Cómo usarlo desde el teléfono

1. En la pestaña **Code**, pulsa **Add file → Upload files**.
2. Sube el archivo `JARVIS_VERDE_2_0_FUENTE_MEJORADA.zip` sin cambiarle el nombre.
3. Pulsa **Commit changes**.
4. Abre **Actions** y entra en **JARVIS Verde APK**.
5. Cuando la ejecución termine correctamente, abre esa ejecución y descarga el artefacto **JARVIS-VERDE-APK**. Dentro estará el APK.

Cada vez que reemplaces el ZIP por una versión nueva y hagas commit, se volverá a compilar.

## Importante

- El APK solo existe cuando la ejecución termina correctamente y aparece el artefacto.
- Este flujo genera un APK **debug** para instalar y probar; no es una versión firmada de distribución.
- La fuente 2.0 es una reconstrucción del proyecto y necesita pruebas en un Motorola real. Una compilación exitosa no demuestra por sí sola que todos los permisos o funciones funcionen en el teléfono.
- No guardes claves de Gemini ni otros secretos dentro del ZIP o del repositorio.
