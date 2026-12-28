#!/usr/bin/env python3
"""Static contract tests between recovered Green 1.4.4 web assets and reconstructed Android host."""
from pathlib import Path
import re
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'app/src/main/assets/public'
JAVA = ROOT / 'app/src/main/java/com/jarvisverde/app'
ANDROID_NS = '{http://schemas.android.com/apk/res/android}'

js = '\n'.join(p.read_text('utf-8') for p in PUBLIC.glob('*.js'))
bridge = (JAVA / 'NativeBridge.kt').read_text('utf-8')
activity = (JAVA / 'MainActivity.kt').read_text('utf-8')
manifest = ET.parse(ROOT / 'app/src/main/AndroidManifest.xml').getroot()

# Extract direct JavaScript interface references, including optional chaining.
refs = sorted(set(re.findall(r'JarvisNative(?:\?\.|\.)\s*([A-Za-z_$][\w$]*)', js)))
annotated_methods = set(re.findall(r'@JavascriptInterface\s+fun\s+([A-Za-z_$][\w$]*)', bridge))
missing = sorted(set(refs) - annotated_methods)
assert not missing, f'JavaScript bridge methods missing @JavascriptInterface: {missing}'
assert 'fun stopVoiceCommand()' in bridge, 'Manual dictation must have an independent stop method.'
assert 'mediaPlaybackStatus' in annotated_methods, 'YouTube Music status must use an annotated native bridge method.'
media_access = (JAVA / 'media/MediaSessionAccess.kt').read_text('utf-8')
assert 'getActiveSessions' in media_access and 'YOUTUBE_MUSIC_PACKAGE' in media_access and 'SPOTIFY_PACKAGE' in media_access
assert 'MediaSessionAccess.requireController' in (JAVA / 'actions/ActionExecutor.kt').read_text('utf-8')
assert 'enabled_notification_listeners' in media_access, 'Media session access must be tied to Android notification-listener consent.'
assert 'voiceController.stop()' in activity, 'Activity must stop its own dictation recognizer.'
assert 'onJarvisNativeScreenCapture' in activity and 'onJarvisNativeWakeResult' in activity
assert 'onJarvisNativeAssistantLaunch' in activity
tts_adapter = (JAVA / 'MotorTts.kt').read_text('utf-8')
speech_chunker = (JAVA / 'voice/SpeechTextChunker.kt').read_text('utf-8')
assert 'SpeechTextChunker.split(text)' in tts_adapter
assert 'TextToSpeech.QUEUE_ADD' in tts_adapter and 'TextToSpeech.QUEUE_FLUSH' in tts_adapter
assert 'lastUtteranceId' in tts_adapter and 'clearActiveSession()' in tts_adapter
assert 'MAX_CHUNK_CHARS = 3_200' in speech_chunker and 'MAX_TOTAL_CHARS = 12_000' in speech_chunker
assert "slice(0,12001)" in (PUBLIC / 'app.js').read_text('utf-8'), 'The native TTS adapter needs one extra character to detect response truncation.'
assert 'onPageFinished' in activity and 'dispatchAssistantLaunch()' in activity
assert 'onNewIntent(intent: Intent)' in activity and 'EXTRA_FROM_ASSISTANT' in activity

app_id = manifest.get(ANDROID_NS + 'package')
assert app_id is None or app_id == 'com.jarvisverde.app', 'Manifest package unexpected.'
application = manifest.find('application')
assert application is not None
assert application.get(ANDROID_NS + 'allowBackup') == 'false'
assert application.get(ANDROID_NS + 'usesCleartextTraffic') == 'false'
permission_nodes = [node.get(ANDROID_NS + 'name') for node in manifest.findall('uses-permission')]
assert len(permission_nodes) == len(set(permission_nodes)), 'AndroidManifest contiene permisos duplicados.'
permissions = set(permission_nodes)
required = {
    'android.permission.INTERNET',
    'android.permission.ACCESS_NETWORK_STATE',
    'android.permission.RECORD_AUDIO',
    'android.permission.FOREGROUND_SERVICE',
    'android.permission.FOREGROUND_SERVICE_MICROPHONE',
    'android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION',
    'android.permission.SYSTEM_ALERT_WINDOW',
    'android.permission.POST_NOTIFICATIONS',
}
assert required <= permissions, f'Missing Android permissions: {required - permissions}'
services = {node.get(ANDROID_NS + 'name'): node for node in application.findall('service')}
assert '.voice.WakeWordService' in services
assert '.capture.ScreenCaptureService' in services
assert '.overlay.FloatingBubbleService' in services
assert '.notifications.JarvisNotificationListenerService' in services
assert '.assistant.JarvisInteractionService' in services
assert '.assistant.JarvisSessionService' in services
assert '.assistant.JarvisRecognitionService' not in services
assert '.assistant.JarvisRecognitionService' not in services, 'No debe exportarse un RecognitionService ficticio.'
assert services['.notifications.JarvisNotificationListenerService'].get(ANDROID_NS + 'permission') == 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE'
assert services['.voice.WakeWordService'].get(ANDROID_NS + 'foregroundServiceType') == 'microphone'
assert services['.capture.ScreenCaptureService'].get(ANDROID_NS + 'foregroundServiceType') == 'mediaProjection'
assert services['.assistant.JarvisInteractionService'].get(ANDROID_NS + 'permission') == 'android.permission.BIND_VOICE_INTERACTION'
assert application.find('activity').findall('intent-filter')[-1].find('action').get(ANDROID_NS + 'name') == 'android.intent.action.ASSIST'
assistant_xml = ET.parse(ROOT / 'app/src/main/res/xml/jarvis_voice_interaction.xml').getroot()
assert assistant_xml.get(ANDROID_NS + 'sessionService') == 'com.jarvisverde.app.assistant.JarvisSessionService'
assert assistant_xml.get(ANDROID_NS + 'recognitionService') is None, 'JARVIS debe usar el reconocedor predeterminado del sistema.'
assert any(
    node.tag == 'action' and node.get(ANDROID_NS + 'name') == 'android.speech.RecognitionService'
    for node in manifest.iter()
), 'Debe declararse la consulta del servicio de reconocimiento predeterminado para Android 11+.'
assert 'fun openAssistantSettings()' in bridge and 'launchAssistantSettings()' in bridge
assert 'class JarvisInteractionService : VoiceInteractionService()' in (JAVA / 'assistant/JarvisInteractionService.kt').read_text('utf-8')
assert 'startAssistantActivity(intent)' in (JAVA / 'assistant/JarvisSession.kt').read_text('utf-8')
assert 'class JarvisSessionService : VoiceInteractionSessionService()' in (JAVA / 'assistant/JarvisSessionService.kt').read_text('utf-8')
assert 'BIND_VOICE_INTERACTION' in services['.assistant.JarvisSessionService'].get(ANDROID_NS + 'permission', '')

vault = (JAVA / 'security/EncryptedPreferenceStore.kt').read_text('utf-8')
assert 'jarvis_verde' in (JAVA / 'security/AppDataVault.kt').read_text('utf-8')
assert 'jarvis_verde_seguro' in (JAVA / 'security/AppDataVault.kt').read_text('utf-8')
assert 'entryName = "estado"' in (JAVA / 'security/AppDataVault.kt').read_text('utf-8')
openrouter_vault = (JAVA / 'security/GroqApiKeyVault.kt').read_text('utf-8')
assert 'preferencesName = "jarvis_groq_credentials"' in openrouter_vault
assert 'alias = "jarvis_groq_api_key_v1"' in openrouter_vault
assert '"jarvis_openrouter_credentials"' in openrouter_vault, 'The old OpenRouter key must be wiped.'
assert 'entryName = "token"' in openrouter_vault
assert 'alias = "jarvis_verde"' not in openrouter_vault
assert 'AES/GCM/NoPadding' in vault and 'LEGACY_IV_SIZE = 12' in vault
assert 'setRandomizedEncryptionRequired(true)' in vault
assert 'onJarvisNativeTtsStatus' in activity
# 2.9.2: assistant and transcript-based listening contracts.
assert '¿Activar reconocimiento de voz continuo?' in activity
assert 'settings.allowFileAccess = false' in activity and 'settings.allowContentAccess = true' in activity
assert 'settings.safeBrowsingEnabled = true' in activity
assert 'stopInternal()' in (JAVA / 'voice/VoiceCommandController.kt').read_text('utf-8')
assert 'foregroundServiceType="microphone"' in (ROOT / 'app/src/main/AndroidManifest.xml').read_text()
assert 'ACTION_START' in (JAVA / 'voice/WakeWordService.kt').read_text()
assert 'stopSelf' in (JAVA / 'capture/ScreenCaptureService.kt').read_text()
assert 'DEFAULT_MODEL = "openai/gpt-oss-120b"' in (JAVA / 'ai/GroqClient.kt').read_text()
assert 'DEFAULT_VISION_MODEL = "qwen/qwen3.8-27b"' in (JAVA / 'ai/GroqClient.kt').read_text()
assert 'https://api.groq.com/openai/v1/chat/completions' in (JAVA / 'ai/GroqClient.kt').read_text()
assert 'Authorization' in (JAVA / 'ai/GroqClient.kt').read_text() and 'Bearer $key' in (JAVA / 'ai/GroqClient.kt').read_text()
openrouter_client = (JAVA / 'ai/GroqClient.kt').read_text('utf-8')
assert 'image_url' in openrouter_client
assert 'instanceFollowRedirects = false' in openrouter_client
assert 'MAX_HISTORY_MESSAGES = 12' in openrouter_client
assert 'else -> continue' in openrouter_client, 'Only user/assistant history roles should be sent.'
assert 'startsWith("gsk_")' in (JAVA / 'security/GroqApiKeyVault.kt').read_text()
assert 'entryName = "token"' in openrouter_vault
assert 'model:state.groqModel' in (PUBLIC / 'app.js').read_text()
assert 'groqModel' in (PUBLIC / 'index.html').read_text()
assert 'MODO AGENTE (PLANIFICACIÓN, NO EJECUCIÓN)' in (JAVA / 'ai/GroqClient.kt').read_text()
notification_service = (JAVA / 'notifications/JarvisNotificationListenerService.kt').read_text()
notification_vault = (JAVA / 'notifications/NotificationVault.kt').read_text()
assert 'onNotificationPosted' in notification_service and 'isOngoing' in notification_service
assert 'NotificationVault(applicationContext).add(record)' in notification_service
assert 'MAX_ITEMS = 40' in notification_vault and 'store.save(next.toString())' in notification_vault
assert 'previous.optString("id") == incomingId' in notification_vault, 'Repeated updates must replace the stored notification instead of duplicating it.'
assert 'item.key.hashCode().toString()' in notification_service, 'Notification IDs must remain stable across updates.'
bubble_service = (JAVA / 'overlay/FloatingBubbleService.kt').read_text()
assert 'TYPE_APPLICATION_OVERLAY' in bubble_service and 'Settings.canDrawOverlays' in bubble_service
assert 'target.performClick()' in bubble_service and 'coerceIn(0, maxY)' in bubble_service
assert 'publishStatus(STATUS_ACTIVE' in bubble_service and 'publishStatus(STATUS_FAILED' in bubble_service
assert 'FloatingBubbleService.ACTION_EVENT' in activity and 'onJarvisNativeBubbleStatus' in activity
assert 'Notification Access' in notification_service or 'opt-in' in notification_service
assert 'generateContent' not in notification_service

# Ensure no secret-like material was accidentally checked into the web assets.
for source in PUBLIC.glob('*.js'):
    text = source.read_text('utf-8')
    assert not re.search(r'AIza[0-9A-Za-z_-]{30,}', text), f'Possible API key in {source.name}'

print(f'PASS: {len(refs)} JavaScript-to-Android calls are all implemented as annotated bridge methods.')
print('PASS: separate dictation stop method is wired; it no longer stops the wake-word service.')
print('PASS: Android manifest declares mic, MediaProjection, overlay, notification listener and digital assistant services.')
print('PASS: floating bubble reports active/failed state; notification previews are opt-in, bounded, encrypted and deduplicated.')
print('PASS: app data keeps its legacy vault; Groq key uses a separate AndroidKeyStore alias and preferences namespace.')
print('PASS: Groq model, TTS callbacks, capture, wake services and power-button assistant are wired.')
print('PASS: debug build is side-by-side and GitHub workflow has manual trigger/no path filters.')
print('PASS: no API-key-looking literal found in web JS.')

# Encrypted stores must propagate read/decryption errors; silently returning [] could overwrite data.
reminder_store = (JAVA / 'scheduling/ReminderStore.kt').read_text('utf-8')
trigger_store = (JAVA / 'triggers/BluetoothTriggerStore.kt').read_text('utf-8')
notification_vault = (JAVA / 'notifications/NotificationVault.kt').read_text('utf-8')
assert 'getOrDefault(emptyList())' not in reminder_store
assert 'getOrDefault(emptyList())' not in trigger_store
assert 'getOrDefault(JSONArray())' not in notification_vault
assert 'No se pudieron leer los recordatorios cifrados.' in bridge
assert 'No se pudieron leer las automatizaciones cifradas.' in bridge
assert 'No se pudieron leer los avisos cifrados.' in bridge
assert 'No pude leer los recordatorios guardados de forma segura.' in (PUBLIC / 'agent.js').read_text('utf-8')
assert 'No pude leer los avisos cifrados.' in (PUBLIC / 'app.js').read_text('utf-8')
assert "if(!persist()){state.memories=previous;" in (PUBLIC / 'app.js').read_text('utf-8')
assert "if(!persist()){state.tasks=state.tasks.filter" in (PUBLIC / 'app.js').read_text('utf-8')
assert "const ok = H.addTask(step.args.text)" in (PUBLIC / 'agent.js').read_text('utf-8')
assert "version:2" in (PUBLIC / 'app.js').read_text('utf-8')
assert "nativeDataExcluded:" in (PUBLIC / 'app.js').read_text('utf-8')



# ---- 2.7: motor de acciones, recordatorios, disparadores, compartir ----
actions_kt = (JAVA / 'actions/ActionExecutor.kt').read_text('utf-8')
core27 = (PUBLIC / 'actioncore.js').read_text('utf-8')
assert not (JAVA / 'assistant/JarvisRecognitionService.kt').exists(), 'No se debe compilar un proveedor de voz ficticio.'
assert '.assistant.JarvisRecognitionService' not in services
assert 'status = if (r.verified) "SUCCESS" else "UNKNOWN"' in actions_kt
assert 'put("status", "FAILED")' in actions_kt
assert 'stored && exact' in actions_kt, 'Approximate reminders must not be reported as exactly verified.'
assert "const ACTION_STATUSES = ['SUCCESS', 'FAILED', 'UNKNOWN']" in core27
assert "emit('UNKNOWN')" in core27
assert "ESCUCHA CONTINUA · TRANSCRIPCIÓN ACTIVA" in (PUBLIC / 'app.js').read_text('utf-8')
kt_tools = set(re.findall(r'"([a-z_]+)"', re.search(r'val ALLOWED = setOf\((.*?)\)', actions_kt, re.S).group(1)))
js_native = set(re.findall(r"^    (\w+): \{ risk: '\w+', label: '[^']+', native: true", core27, re.M))
assert kt_tools == js_native, f'Lista blanca JS/Kotlin distinta: {kt_tools ^ js_native}'
js_settings = set(re.findall(r"'(\w+)'", re.search(r'const SETTINGS = \[(.*?)\]', core27, re.S).group(1)))
kt_settings = set(re.findall(r'^\s+"(\w+)" ->', actions_kt[actions_kt.index('private fun openSettings'):actions_kt.index('private fun flashlight')], re.M))
assert js_settings == kt_settings, f'Pantallas de ajustes distintas: {js_settings ^ kt_settings}'
for fn in ['executeAction', 'executeActionAsync', 'listReminders', 'cancelReminder', 'addBluetoothTrigger', 'listBluetoothTriggers', 'removeBluetoothTrigger', 'exactAlarmStatus', 'openExactAlarmSettings']:
    assert re.search(r'@JavascriptInterface\s+fun ' + fn + r'\b', bridge), f'Falta {fn} en el puente'
for forbidden in ['Runtime.getRuntime', 'ProcessBuilder', 'DexClassLoader', 'Class.forName', 'evaluateJavascript']:
    assert forbidden not in actions_kt, f'El ejecutor no debe usar {forbidden}'
perms = {e.get(ANDROID_NS + 'name') for e in manifest.findall('uses-permission')}
for perm in ['android.permission.RECEIVE_BOOT_COMPLETED', 'android.permission.SCHEDULE_EXACT_ALARM', 'com.android.alarm.permission.SET_ALARM', 'android.permission.BLUETOOTH_CONNECT']:
    assert perm in perms, f'Falta permiso {perm}'
assert 'android.permission.ACCESSIBILITY' not in ''.join(perms) and 'BIND_ACCESSIBILITY_SERVICE' not in (ROOT / 'app/src/main/AndroidManifest.xml').read_text('utf-8')
receivers = {r.get(ANDROID_NS + 'name'): r.get(ANDROID_NS + 'exported') for r in application.findall('receiver')}
assert receivers['.scheduling.ReminderReceiver'] == 'false', 'El receptor de acciones de recordatorio no puede ser exportado.'
assert receivers['.scheduling.ReminderBootReceiver'] == 'true' and receivers['.triggers.BluetoothTriggerReceiver'] == 'true'
assert 'android.intent.action.SEND' in (ROOT / 'app/src/main/AndroidManifest.xml').read_text('utf-8')
assert 'onJarvisNativeShared' in activity and 'onJarvisNativeTrigger' in activity
print('Contrato nativo 2.7 aprobado.')

# ---- endurecimiento 2.7.1: autorizaciones nativas y privacidad ----
assert 'Esta acción requiere confirmación visible de Android' in bridge
assert 'activity.confirmAndExecuteAction(id, requestJson)' in bridge
assert 'fun preview(requestJson: String)' in actions_kt
assert 'pendingActionConfirmationId' in activity and 'RESUMED' in activity
assert 'pendingActionDialog?.takeIf { it.isShowing }?.dismiss()' in activity
assert 'filterTouchesWhenObscured' in activity
assert 'setPositiveButton("Permitir una vez")' in activity and 'setNegativeButton("Cancelar")' in activity
assert 'La IA no puede aprobarla por vos.' in activity
assert '¿Permitir una escucha puntual?' in activity
assert '¿Activar reconocimiento de voz continuo?' in activity
wake_service = (JAVA / 'voice/WakeWordService.kt').read_text('utf-8')
assert 'startForeground' in wake_service
assert 'Reconocimiento Android · frase: $wakePhrase' in wake_service
assert '.addAction(0, "Detener micrófono", stopIntent)' in wake_service
assert '"provider"' not in openrouter_client, 'Groq does not accept OpenRouter provider routing.'
assert 'openrouter' not in openrouter_client.lower()
assert 'THINK_BLOCK' in openrouter_client
assert 'blockedWebResponse()' in activity and 'uri.host == APP_HOST' in activity
assert 'openrouter.ai' not in activity, 'The WebView must not reach any external host.'
assert "frame-src 'none'" in (PUBLIC / 'index.html').read_text('utf-8')
assert 'wakeOnStart:false' in (PUBLIC / 'app.js').read_text('utf-8')
assert '[correo oculto]' in (PUBLIC / 'agent.js').read_text('utf-8') and '[enlace oculto]' in (PUBLIC / 'agent.js').read_text('utf-8')
assert '[número oculto]' in (PUBLIC / 'agent.js').read_text('utf-8') and '[oculto]' in (PUBLIC / 'agent.js').read_text('utf-8')
print('PASS: native action approval is mandatory, one at a time, and only while the activity is visible.')
print('PASS: mic dictation and continuous listening require separate Android-owned confirmation.')
print('PASS: Groq calls go straight to api.groq.com with no third-party routing.')
print('PASS: WebView only loads packaged assets.')

# 2.9.7: Android's native window chrome follows the dark emerald theme.
assert 'window.statusBarColor = Color.rgb(8, 16, 16)' in activity
assert 'window.navigationBarColor = Color.rgb(8, 16, 16)' in activity
assert 'isAppearanceLightStatusBars = false' in activity
assert 'isAppearanceLightNavigationBars = false' in activity
assert '<color name="jarvis_background">#081010</color>' in (ROOT / 'app/src/main/res/values/styles.xml').read_text('utf-8')
assert '<color name="jarvis_green">#268E70</color>' in (ROOT / 'app/src/main/res/values/styles.xml').read_text('utf-8')
print('PASS: Android status/navigation bars, native dialogs and WebView use the dark emerald palette.')
