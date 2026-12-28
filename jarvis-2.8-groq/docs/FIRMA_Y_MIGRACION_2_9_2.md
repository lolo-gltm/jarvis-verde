# Firma persistente — JARVIS VERDE 2.9.2

## Archivos de firma

El paquete privado JARVIS_VERDE_SIGNING_BUNDLE.zip contiene dos keystores JKS diferentes:

- Debug: alias jarvis-debug, paquete Android com.jarvisverde.app.rebuilddebug.
- Release: alias jarvis-release, paquete Android com.jarvisverde.app.

Los dos keystores tienen una contraseña aleatoria fuerte compartida. Los certificados siguen siendo independientes y solo hacen falta tres GitHub Actions Secrets.

## Configurar GitHub (una sola vez)

1. Abrí Settings > Secrets and variables > Actions en el repositorio.
2. Abrí GITHUB_SECRETS.txt dentro del paquete privado.
3. Creá estos tres Repository secrets con los nombres y valores completos:

| Secreto | Contenido |
|---|---|
| JARVIS_DEBUG_KEYSTORE_BASE64 | Valor Base64 del keystore Debug |
| JARVIS_RELEASE_KEYSTORE_BASE64 | Valor Base64 del keystore Release |
| JARVIS_SIGNING_STORE_PASSWORD | Contraseña compartida de ambos keystores |

Los alias se configuran automáticamente en el workflow. No pegues los valores en el chat, issues, commits, capturas ni archivos públicos.

## Ejecutar la compilación

Cuando estén cargados los tres secretos:
1. Abrí Actions > LOLO JARVIS VERDE 2.9.2 - GROQ.
2. Elegí Run workflow y la rama jarvis-verde-2.9.2.
3. El proceso ejecuta primero las pruebas y luego compila Debug y Release.
4. Descargá JARVIS-VERDE-2.9.2-GROQ-DEBUG y JARVIS-VERDE-2.9.2-GROQ-RELEASE.

Cada artefacto contiene la APK, su SHA-256 y el informe de apksigner con la huella pública del certificado. El workflow nunca crea ni sube una APK sin firma persistente.

## Certificados anteriores y compatibilidad

Comprobé las APK que estaban adjuntas:

| APK | SHA-256 del certificado |
|---|---|
| 2.8 APK independiente | e0a7f4adfe2422b4e90af17fc8d5163ac22755d94b2ad722a9542ae6b80c0549 |
| 2.8 APK dentro del ZIP | 813dc1556946910f751020718f632d30e4101998116f2a3ca8746686940c51d8 |
| 2.9.1 APK dentro del ZIP | e86e5bbeeab65a95702011f9db450f2ac44cdfca556c6355f9e3b533b0d48a70 |

Son tres certificados diferentes. No se encontró una clave privada correspondiente en los APK ni en el ZIP fuente 2.7.1. No es posible reconstruir la clave privada desde el certificado público.

Por esa razón, los nuevos certificados no pueden actualizar directamente instalaciones firmadas con cualquiera de las claves antiguas. Android rechazará una actualización con firma distinta. No desinstales la app anterior sin exportar y comprobar antes los datos que necesites conservar. El manifiesto actual usa allowBackup=false y datos protegidos por Android Keystore pueden no ser portables.

## Copias de seguridad de las claves

- Guardá dos copias privadas del bundle completo en ubicaciones seguras.
- No borres ni regeneres la clave Release para futuras versiones.
- No guardes keystores ni contraseñas en Git, GitHub Issues, capturas o chats.
- Si se pierde la clave Release, no se podrán firmar actualizaciones compatibles con instalaciones firmadas con ella.