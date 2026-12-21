# Subir JARVIS Verde 2.7.1 desde el Motorola

Este ZIP contiene el **código fuente endurecido**, no un APK ya compilado. Para generar un APK de prueba, el proyecto debe quedar en la raíz de un repositorio GitHub.

1. Descargá `JARVIS_VERDE_2_7_1_SEGURIDAD_REFORZADA_FUENTE.zip` y extraelo en el teléfono.
2. Abrí el repositorio GitHub donde vas a guardar el proyecto.
3. Entrá a **Code → Add file → Upload files**.
4. Subí el contenido del proyecto directamente a la raíz de la rama `main` (o `master`), incluida la carpeta oculta `.github`. No subas el ZIP como un único archivo.
5. Confirmá el commit y abrí **Actions → JARVIS Verde 2.7.1 Seguridad reforzada**. También podés iniciarlo manualmente con **Run workflow**.
6. Esperá a que termine la ejecución. Solo si las pruebas y el build quedan correctos aparecerá el artifact `JARVIS-VERDE-2.7.1-SEGURIDAD-REFORZADA-DEBUG`.

**Seguridad:** no agregues la clave OpenRouter, archivos `.jks`, `.keystore`, `local.properties` ni contraseñas al repositorio. La clave se introduce en JARVIS una vez instalada la app.

La variante debug usa el sufijo de paquete `.rebuilddebug` para instalarse en paralelo a otra versión. No reemplaza automáticamente una versión instalada con otra firma.
