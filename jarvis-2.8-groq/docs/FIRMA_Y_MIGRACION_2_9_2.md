# Firma persistente y migración — JARVIS VERDE 2.9.2

## Identificadores que se mantienen

- Debug: `com.jarvisverde.app.rebuilddebug`
- Release: `com.jarvisverde.app`

Se separan las claves Debug y Release. No subas `.jks`, `.keystore`, contraseñas ni archivos de propiedades con secretos al repositorio.

## 1. Generar las claves en un equipo propio

Usá una versión instalada de JDK que incluya `keytool`. Ejecutá los comandos en una carpeta privada que no esté dentro del repositorio. `keytool` pedirá las contraseñas: elegilas vos, no las pegues en el chat ni las guardes en el código.

Clave Debug:

```bash
keytool -genkeypair -v -keystore jarvis-debug.jks -storetype JKS -alias jarvis-debug -keyalg RSA -keysize 2048 -validity 10000
```

Clave Release:

```bash
keytool -genkeypair -v -keystore jarvis-release.jks -storetype JKS -alias jarvis-release -keyalg RSA -keysize 2048 -validity 10000
```

Guardá varias copias seguras y separadas de la clave Release. Si se pierde la clave Release, no se podrán firmar actualizaciones compatibles con las instalaciones firmadas con ella.

## 2. Obtener el contenido Base64 del keystore

En Linux:

```bash
base64 -w 0 jarvis-debug.jks
base64 -w 0 jarvis-release.jks
```

En macOS:

```bash
base64 < jarvis-debug.jks
base64 < jarvis-release.jks
```

En PowerShell:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("jarvis-debug.jks"))
[Convert]::ToBase64String([IO.File]::ReadAllBytes("jarvis-release.jks"))
```

Copiá cada resultado directamente al secreto correspondiente de GitHub. No lo publiques en un issue, commit, captura ni conversación.

## 3. Crear los GitHub Actions Secrets

En el repositorio, abrí **Settings → Secrets and variables → Actions → New repository secret**.

Creá estos ocho secretos con los valores del keystore y las contraseñas elegidas por vos:

| Secreto | Valor |
|---|---|
| `JARVIS_DEBUG_KEYSTORE_BASE64` | Keystore Debug completo en Base64 |
| `JARVIS_DEBUG_STORE_PASSWORD` | Contraseña del almacén Debug |
| `JARVIS_DEBUG_KEY_ALIAS` | `jarvis-debug` |
| `JARVIS_DEBUG_KEY_PASSWORD` | Contraseña de la clave Debug |
| `JARVIS_RELEASE_KEYSTORE_BASE64` | Keystore Release completo en Base64 |
| `JARVIS_RELEASE_STORE_PASSWORD` | Contraseña del almacén Release |
| `JARVIS_RELEASE_KEY_ALIAS` | `jarvis-release` |
| `JARVIS_RELEASE_KEY_PASSWORD` | Contraseña de la clave Release |

Los nombres de los secretos son públicos; sus valores no. El workflow no imprime ni guarda los valores en el repositorio.

## 4. Ejecutar el workflow

Desde la rama `jarvis-verde-2.9.2`, abrí **Actions → LOLO JARVIS VERDE 2.9.2 - GROQ → Run workflow**. El workflow valida fuentes y pruebas primero. Después crea APK solo para las variantes cuyas cuatro entradas de firma estén configuradas.

Para cada APK firmado adjunta:
- El APK.
- Su archivo SHA-256.
- Un informe de `apksigner` con el certificado público y su huella.

Si faltan secretos, el job no crea una APK sin firma persistente; informa qué variante quedó bloqueada.

## 5. Regla de actualización y migración desde 2.9.1

Android solo permite instalar una actualización sobre una app existente cuando coinciden el identificador de paquete y el certificado firmante (o existe una cadena válida de rotación de claves). El identificador por sí solo no basta.

Las builds Debug 2.9.1 del 25 y 27 de diciembre de 2026 fueron reportadas con certificados distintos. Si la clave privada exacta que firmó la instalación actual no se conserva fuera de la APK, la clave no se puede reconstruir a partir del certificado público. La nueva clave persistente no arregla retroactivamente esa incompatibilidad.

Por lo tanto:
1. No desinstales JARVIS 2.9.1 ni instales 2.9.2 encima hasta comprobar la huella firmante.
2. Si todavía está disponible la clave antigua exacta, usala en lugar de generar una nueva para esa misma variante.
3. Si no está disponible, Android rechazará la actualización en el mismo paquete. Antes de una reinstalación, comprobá si la app puede exportar sus recuerdos/datos y verificá una restauración real. El manifiesto actual declara `allowBackup=false` y los datos protegidos por Android Keystore pueden no ser portables.
4. No se incluye una migración automática ni se borra información de la instalación existente.

La clave Debug y Release deben mantenerse separadas. No reutilices la clave Debug para distribuir la variante Release.
