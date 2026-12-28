from playwright.sync_api import sync_playwright
import base64
from pathlib import Path
import re, json, sys, time
from urllib.parse import unquote
ROOT=Path(__file__).resolve().parents[1] / 'app' / 'src' / 'main' / 'assets' / 'public'
ARTIFACTS=Path(__file__).resolve().parent / 'artifacts'
ARTIFACTS.mkdir(parents=True, exist_ok=True)
html=(ROOT/'index.html').read_text()
html=re.sub(r'<meta http-equiv=["\']Content-Security-Policy["\'][^>]*>', '', html, flags=re.I)
bridge=r'''<script>
(function(){
 const mem={}; let keyOn=false; const calls={ask:0,saveKey:0,startVoice:0,stopWake:0,stopVoice:0,startWake:0,screen:0,saveState:0,copy:0,share:0,tts:0,stopTts:0,assistantSettings:0,mediaActions:[]};
 window.__nativeCalls=calls; window.__failAskNext=false; window.__failSaveState=false; window.__lastAskPayload=null; window.__lastSavedState=''; window.__xssPwned=false; window.__nextVoiceResult=null; window.__nextWakeResult=null; window.__throwVoice=false; let bubbleActive=true; let projectOpen=false; let notificationItems=[{id:'n1',app:'Mensajes',title:'Aviso de prueba',text:'Contenido local cifrado',postedAt:Date.now()}];
 window.JarvisNative={
  loadAppState:()=>JSON.stringify({}),
  saveAppState:(s)=>{calls.saveState++;try{JSON.parse(s);if(window.__failSaveState)return 'ERROR:Fallo simulado de almacenamiento seguro';window.__lastSavedState=s;return 'OK'}catch{return 'ERROR:JSON'}} ,
  groqKeyStatus:()=>JSON.stringify({configured:keyOn}),
  saveGroqApiKey:(k)=>{calls.saveKey++;if(typeof k!=='string'||k.length<20)return 'ERROR:KEY';keyOn=true;return 'OK'},
  deleteGroqApiKey:()=>{keyOn=false;return 'OK'},
  askGroq:(payload)=>{calls.ask++;const p=JSON.parse(payload);window.__lastAskPayload=p;const fail=window.__failAskNext;window.__failAskNext=false;const answer=p.agentMode?'1. Revisar el objetivo y sus restricciones.\n2. Preparar el primer paso verificable.\n3. Revisar el resultado antes de continuar.':'Respuesta simulada de Groq.';setTimeout(()=>window.onJarvisNativeAIResult(p.requestId,JSON.stringify(fail?{ok:false,error:'Fallo simulado'}:{ok:true,text:answer})),25);return 'OK'},
  systemStatus:()=>JSON.stringify({platform:'android-native',sdk:35,versionName:'simulado',versionCode:14,battery:89,charging:true,online:true,metered:false,micGranted:true,notificationsGranted:true,groqConfigured:keyOn,secureData:true,screenCaptureSupported:true,wakeSupported:true}),
  startVoiceCommand:()=>{calls.startVoice++;if(window.__throwVoice){window.__throwVoice=false;throw new Error('fallo nativo simulado');}const r=window.__nextVoiceResult||'STARTED';window.__nextVoiceResult=null;return r},
  stopWakeWord:()=>{calls.stopWake++;return 'STOPPED'},
  stopVoiceCommand:()=>{calls.stopVoice++;return 'STOPPED'},
  startWakeWord:(phrase)=>{calls.startWake++;const r=window.__nextWakeResult||'STARTED';window.__nextWakeResult=null;return r},
  startScreenCapture:()=>{calls.screen++;return 'REQUESTING_PERMISSION'},
  copyToClipboard:()=>{calls.copy++;return 'OK'}, shareText:()=>{calls.share++;return 'OK'},
  openAppSettings:()=> 'OK', openNotificationSettings:()=> 'OK', openAssistantSettings:()=>{calls.assistantSettings++;return 'OPENING'},
  floatingBubbleStatus:()=>JSON.stringify({permission:true,active:bubbleActive}),
  setFloatingBubble:(on)=>{if(!on)calls.stopBubble=(calls.stopBubble||0)+1;bubbleActive=!!on;return bubbleActive?'STARTED':'STOPPED'},
  requestOverlayPermission:()=> 'OK',
  notificationAccessStatus:()=>JSON.stringify({enabled:true}),
  recentNotifications:()=>JSON.stringify(notificationItems),
  clearRecentNotifications:()=>{notificationItems=[];return 'OK'},
  securityStatus:()=>JSON.stringify({platform:'android-native',overlayPermission:true,floatingBubbleActive:bubbleActive,notificationAccess:true,microphonePermission:true,postNotificationsPermission:true,groqConfigured:keyOn,encryptedStorage:true,screenCaptureRequiresConsent:true}),
  projectInfo:()=>JSON.stringify(projectOpen?{open:true,name:'demo.js',lines:2,chars:32,hasBackup:false}:{open:false}),
  pickProjectFile:()=>{calls.pickProjectFile=(calls.pickProjectFile||0)+1;projectOpen=true;setTimeout(()=>window.onJarvisNativeProjectOpened(JSON.stringify({ok:true,uri:'content://demo.js',name:'demo.js',lines:2,chars:32})),20);return 'REQUESTED'},
  pickProjectFolder:()=>{calls.pickProjectFolder=(calls.pickProjectFolder||0)+1;return 'REQUESTED'},
  projectOutline:()=>JSON.stringify(projectOpen?{ok:true,name:'demo.js',lines:2,chars:32,items:[{line:1,text:'const total = 1;'}]}:{ok:false,error:'No hay proyecto'}),
  projectReadLines:()=>JSON.stringify({ok:true,text:'const total = 1;\\nconsole.log(total);'}),
  projectSearch:()=>JSON.stringify({ok:true,hits:[]}),
  projectPreviewEdits:()=>JSON.stringify({ok:false,results:[]}),
  applyProjectEdits:()=>{calls.applyProjectEdits=(calls.applyProjectEdits||0)+1;return 'REQUESTED'},
  undoProjectEdit:()=>{calls.undoProjectEdit=(calls.undoProjectEdit||0)+1;return 'REQUESTED'},
  saveProjectCopy:()=>{calls.saveProjectCopy=(calls.saveProjectCopy||0)+1;return 'REQUESTED'},
  openNotificationAccessSettings:()=> 'OK',
  mediaPlaybackStatus:()=>JSON.stringify(window.__mediaStatus||{ok:true,available:false,provider:'YouTube Music'}),
  executeActionAsync:(id,request)=>{const action=JSON.parse(request);calls.mediaActions.push(action);setTimeout(()=>window.onJarvisNativeActionResult(id,JSON.stringify({ok:true,status:'UNKNOWN',verified:false,detail:'Envié el comando a la sesión multimedia.'})),20);return 'PENDING_CONFIRMATION'}
 };
 window.confirm=()=>true;
})();
</script>'''
prelude=r'''<script>(function(){const mk=()=>{const d={};return {getItem:k=>Object.prototype.hasOwnProperty.call(d,k)?d[k]:null,setItem:(k,v)=>{d[k]=String(v)},removeItem:k=>{delete d[k]},clear:()=>{Object.keys(d).forEach(k=>delete d[k])}};};Object.defineProperty(window,'localStorage',{value:mk()});Object.defineProperty(window,'sessionStorage',{value:mk()});})();</script>'''
min_css=(ROOT/'min.css').read_text()
html=html.replace('</head>', prelude+bridge+'<style id="jarvis-min-test-style">\n'+min_css+'\n</style></head>')
for name in ['core.js','actioncore.js','app.js','agent.js','projects.js','library.js','ui-effects.js','pro.js','min.js']:
 code=(ROOT/name).read_text()
 html=re.sub(r'<script src=["\']'+re.escape(name)+r'["\'] defer></script>', lambda _m: '<script>\n'+code+'\n</script>', html)

with sync_playwright() as p:
 browser=p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox','--disable-dev-shm-usage'])
 ctx=browser.new_context(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True,locale='es-AR')
 page=ctx.new_page(); page.set_default_timeout(5000); errors=[]; console=[]
 page.on('pageerror',lambda e: errors.append(str(e)))
 page.on('console',lambda m: console.append(m.text) if m.type=='error' else None)
 page.set_content(html,wait_until='load'); page.wait_for_timeout(2100)
 captured_screens=[]
 def capture_screen(name):
  filename=f'JARVIS_VERDE_2_9_7_{name}.png'
  page.wait_for_timeout(80)
  page.screenshot(path=str(ARTIFACTS/filename))
  captured_screens.append(filename)
 def go_view(name):
  page.evaluate("(value) => window.JarvisHost.goView(value)", name)
  page.wait_for_timeout(25)
  page.evaluate("() => { window.scrollTo(0,0); const view=document.querySelector('.view.active'); if(view)view.scrollTop=0; }")
 assert page.title()=='JARVIS'
 assert page.locator('#setupOverlay').is_visible()
 capture_screen('CONFIGURACION_INICIAL')
 print('START ONBOARD', flush=True)
 # onboarding step zero validation then identity
 page.locator('#setupNext').click(); assert page.locator('#toast').inner_text().startswith('Escribí el nombre')
 page.locator('#guestNameInput').fill('Lolo'); page.locator('#setupNext').click()
 # step 1 API key validation and save in mocked Android Keystore
 page.locator('#setupNext').click(); assert 'clave API válida' in page.locator('#toast').inner_text()
 dummy='gsk_fake-test-key-not-valid-1234567890'
 page.locator('#setupGroqKey').fill(dummy); page.locator('#setupNext').click()
 assert page.evaluate('window.__nativeCalls.saveKey')==1
 page.locator('#wakePhraseInput').fill('Jarvis'); page.locator('#setupNext').click(); page.locator('#setupNext').click()
 assert not page.locator('#setupOverlay').is_visible()
 assert 'Lolo' in page.locator('#helloTitle').evaluate('(el)=>el.textContent')
 page.screenshot(path=str(ARTIFACTS/'JARVIS_VERDE_2_9_7_BROWSER_PREVIEW.png'),full_page=True)
 capture_screen('INICIO_PRINCIPAL')
 # Una sola pantalla: historial, ajustes, escribir, micrófono y agregar.
 assert page.locator('#minHome').is_visible()
 theme=page.evaluate("""() => { const s=getComputedStyle(document.body); return {background:s.getPropertyValue('--m-bg').trim().toLowerCase(),accent:s.getPropertyValue('--m-acc').trim().toLowerCase()}; }""")
 assert theme=={'background':'#0b1511','accent':'#268e70'}, f'Tema principal incorrecto: {theme}'
 assert page.locator('#minHome button:visible').count()==4
 assert page.locator('#minHome input:visible').count()==0
 assert not page.locator('.shell').is_visible()
 page.locator('#mSet').click(); assert page.locator('#mPanel button').count()==6; capture_screen('AJUSTES')
 page.locator('#mSet').click(); page.locator('#mPlus').click(); assert page.locator('#mPanel button').count()==3; capture_screen('AGREGAR')
 page.locator('#mPlus').click(); page.locator('#mWrite').click(); assert page.locator('#mInput').is_visible(); capture_screen('ESCRIBIR'); page.locator('#mWrite').click()
 page.evaluate("window.JarvisNative.fetchWeather=(c)=>setTimeout(()=>window.onJarvisNativeWeather('Clima en '+c+': 22 grados ahora, máxima 27, mínima 15, probabilidad de lluvia 10 por ciento.'),20);0")
 page.evaluate("window.JarvisHost.sendMessage('clima en Mendoza')"); page.wait_for_timeout(150)
 assert '22°C' in page.locator('#mLog .m-card').inner_text()
 capture_screen('CLIMA')
 capture_screen('PANTALLA_UNICA')
 # La entrada por voz funciona desde el botón principal y refleja la transcripción.
 page.evaluate("document.getElementById('micBtn').click()")
 assert page.evaluate('window.__nativeCalls.startVoice')==1
 capture_screen('MICROFONO_LISTO')
 page.evaluate("window.onJarvisNativeDictationResult('qué hora es')")
 page.wait_for_timeout(100)
 assert 'Son las' in page.locator('#mLog').inner_text()
 capture_screen('RESPUESTA_POR_VOZ')
 # Navegar por una vista interna no saca al usuario de la interfaz principal.
 page.evaluate("window.JarvisHost.goView('tasks')")
 page.wait_for_timeout(50)
 assert page.locator('#minHome').is_visible()
 assert page.locator('#mMic').count()==0
 page.evaluate("window.JarvisHost.goView('chat')")
 # Las acciones externas se confirman desde la misma pantalla principal.
 page.evaluate("window.JarvisHost.sendMessage('abrí WhatsApp')")
 page.wait_for_timeout(70)
 assert page.locator('#mPending').is_visible()
 assert 'Abrir WhatsApp' in page.locator('#mPending').inner_text()
 assert page.locator('#mPending button:visible').count()==2
 page.locator('#mPending .m-cancel').click()
 assert not page.locator('#mPending').is_visible()
 assert page.evaluate('window.__nativeCalls.stopBubble')==1, 'JARVIS debe apagar la burbuja Android antigua al iniciar.'
 # La pantalla principal también activa rutinas por voz.
 page.evaluate("window.JarvisHost.sendMessage('activá la rutina noche')")
 page.wait_for_timeout(80)
 assert page.evaluate("window.JarvisHost.state().activeRoutine")=='routine-night'
 assert page.locator('#minHome').is_visible()
 page.evaluate("window.JarvisHost.sendMessage('activá la rutina normal')")
 page.wait_for_timeout(80)
 assert page.evaluate("window.JarvisHost.state().activeRoutine")=='routine-normal'
 capture_screen('RUTINA_POR_VOZ')
 # El pedido de plan se enruta automáticamente al modo agente de Groq.
 page.evaluate("window.JarvisHost.sendMessage('planifica mi semana')")
 page.wait_for_function("window.__lastAskPayload && window.__lastAskPayload.agentMode === true")
 capture_screen('AGENTE_POR_VOZ')
 # Abrir el proyecto inicia el selector Android sin abandonar la pantalla principal.
 page.evaluate("window.JarvisHost.sendMessage('abrí proyecto')")
 page.wait_for_timeout(120)
 assert page.evaluate("window.__nativeCalls.pickProjectFile") == 1
 assert page.locator('#minHome').is_visible()
 capture_screen('SELECTOR_PROYECTO')
 # La respuesta del módulo de proyectos también aparece en el chat principal.
 page.evaluate("window.JarvisHost.sendMessage('explicá mi proyecto')")
 page.wait_for_timeout(180)
 assert 'Respuesta simulada de Groq.' in page.locator('#mLog').inner_text()
 capture_screen('PROYECTO_EN_CHAT')
 # Una propuesta se refleja como una confirmación contextual en la misma pantalla.
 page.evaluate("""() => {
   window.__projectApplyCalls = 0;
   const btn = document.getElementById('projectApplyBtn');
   btn.disabled = false;
   btn.addEventListener('click', () => window.__projectApplyCalls++);
   document.getElementById('projectEditsCount').textContent = '2';
   document.getElementById('projectEdits').hidden = false;
 }""")
 page.wait_for_timeout(100)
 assert page.locator('#mPending').is_visible()
 assert 'Cambios propuestos' in page.locator('#mPending').inner_text()
 page.locator('#mPending .m-confirm').click()
 assert page.evaluate("window.__projectApplyCalls") == 1
 capture_screen('APROBACION_PROYECTO')
 page.evaluate("document.getElementById('projectEdits').hidden = true")
 page.wait_for_timeout(50)
 # Permite inspeccionar módulos internos en esta prueba automatizada únicamente.
 page.evaluate("window.__JARVIS_TEST_MODULES__=true;document.body.classList.remove('min-home-on','ui-min')")
 page.wait_for_timeout(50)
 print('START HOME', flush=True)
 # Home/main UI structure
 assert page.locator('#micBtn').count()==1
 assert not page.locator('#minHome').is_visible()
 page.evaluate("window.JarvisHost.goView('tasks')"); assert page.locator('#view-tasks').is_visible(); capture_screen('TAREAS'); page.evaluate("window.JarvisHost.goView('chat')"); capture_screen('CONVERSACION')
 assert page.locator('.dock button').count()==1
 print('START MEMORY', flush=True)
 # Automatic memory is inferred from the conversation; no manual memory form exists.
 go_view('chat')
 page.evaluate("window.JarvisHost.sendMessage('Prefiero interfaz verde y botones iguales en todas las pantallas')")
 page.wait_for_timeout(50)
 assert page.locator('#memoryForm').count()==0
 go_view('memory'); assert page.locator('#view-memory').is_visible(); capture_screen('MEMORIA')
 assert page.locator('.memory-row').count()==1
 assert 'interfaz verde' in page.locator('#memoryList').inner_text()
 page.locator('.memory-delete').last.click(); assert page.locator('.memory-row').count()==0
 page.locator('.toast-action').click(); assert page.locator('.memory-row').count()==1
 page.locator('#memorySearch').fill('verde'); assert page.locator('.memory-row').count()==1
 page.locator('#memorySearch').fill('')
 print('START TASKS', flush=True)
 # Go back home; command tests
 go_view('chat')
 def cmd(text):
  page.evaluate("(value) => window.JarvisHost.sendMessage(value)", text)
  page.wait_for_timeout(80)
 cmd('mi auto es un BMW E36'); assert page.locator('#memoryList .memory-row').count()==2
 cmd('olvidá el recuerdo de BMW E36'); assert page.locator('#memoryList .memory-row').count()==1; assert 'BMW E36' not in page.locator('#memoryList').inner_text()
 cmd('qué recordás sobre interfaz verde'); assert 'interfaz verde' in page.locator('#chatLog').inner_text()
 cmd('agregá tarea revisar aceite'); assert 'revisar aceite' in page.locator('#chatLog').inner_text()
 cmd('mis tareas'); assert page.locator('#view-tasks').is_visible()
 task_diag=page.evaluate("({tasks:window.JarvisHost.state().tasks.map(t=>t.text),list:document.getElementById('taskList').innerText,chat:document.getElementById('chatLog').innerText})")
 print('TASK_DIAGNOSTIC', task_diag, flush=True)
 assert any('revisar aceite' in task.lower() for task in task_diag['tasks']), 'La tarea no se guardó en el estado local.'
 assert 'revisar aceite' in task_diag['chat'].lower(), 'La respuesta de voz no devolvió la lista de tareas en el chat.'
 # add task by form, complete, remove
 page.locator('#taskInput').fill('Cambiar filtro'); page.locator('#taskForm button').click()
 assert page.locator('.task-item').count()==2
 # New 2.2 task metadata: priority, due date, search and date filter.
 page.locator('#taskInput').fill('Preparar informe urgente')
 page.locator('#taskPriority').select_option('high')
 today=page.evaluate("(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`})()")
 page.locator('#taskDueDate').fill(today)
 page.locator('#taskForm button').click()
 assert page.locator('.task-item').count()==3
 assert 'PRIORIDAD ALTA' in page.locator('#taskList').inner_text()
 assert 'Vence hoy' in page.locator('#taskList').inner_text()
 page.locator('#taskFilters [data-task-filter="today"]').click(); assert page.locator('.task-item').count()==1
 page.locator('#taskFilters [data-task-filter="all"]').click()
 page.locator('#taskSearch').fill('informe'); assert page.locator('.task-item').count()==1
 page.locator('#taskSearch').fill('')
 page.locator('button[aria-label="Eliminar tarea 3"]').click(); assert page.locator('.task-item').count()==2
 page.locator('button[aria-label="Completar tarea 1"]').click(); assert '1 pendientes · 1 completadas' in page.locator('#taskCounter').inner_text()
 cmd('borra las tareas completadas')
 cleanup_diag=page.evaluate("({tasks:window.JarvisHost.state().tasks.map(t=>({text:t.text,done:t.done})),list:document.getElementById('taskList').innerText,count:document.querySelectorAll('.task-item').length,chat:document.getElementById('chatLog').innerText})")
 print('TASK_VOICE_CLEANUP', cleanup_diag, flush=True)
 assert cleanup_diag['count']==1, 'La orden de voz no limpió las tareas completadas.'
 assert not any(task['done'] for task in cleanup_diag['tasks']), 'Quedó alguna tarea completada después de limpiarlas.'
 assert 'Quité 1 tarea' in cleanup_diag['chat'], 'JARVIS no confirmó la limpieza por voz.'
 page.locator('button[aria-label="Eliminar tarea 1"]').click(); assert page.locator('.task-item').count()==0; page.locator('.toast-action').click(); assert page.locator('.task-item').count()==1; page.locator('button[aria-label="Eliminar tarea 1"]').click(); assert page.locator('.task-item').count()==0
 print('START TIMERS', flush=True)
 # timers
 go_view('chat')
 cmd('temporizador de cinco minutos'); assert page.locator('.timer').count()==1
 assert 'Mantené JARVIS abierto' in page.locator('#chatLog').inner_text(), 'El aviso debe aclarar la limitación de segundo plano.'
 cmd('temporizador de diez minutos'); assert page.locator('.timer').count()==2
 cmd('mis temporizadores'); assert 'temporizador(es) activo(s)' in page.locator('#chatLog').inner_text()
 timer_reply=page.locator('#chatLog .message').last.inner_text()
 assert '\\n' not in timer_reply, 'La lista no debe mostrar barra-n literal.'
 assert timer_reply.count('•')==2, 'La lista debe incluir los dos temporizadores.'
 cmd('cancelá todos los temporizadores'); assert page.locator('.timer').count()==0
 print('START MATH', flush=True)
 # math / coin / dice
 cmd('calculá 20% de 850'); assert '170' in page.locator('#chatLog').inner_text()
 cmd('tirar moneda'); assert re.search(r'Salió (cara|ceca)',page.locator('#chatLog').inner_text())
 cmd('tirar dado'); assert re.search(r'Salió [1-6]\.',page.locator('#chatLog').inner_text())
 cmd('qué hora es'); assert 'Son las' in page.locator('#chatLog').inner_text()
 cmd('qué día es'); assert 'Hoy es' in page.locator('#chatLog').inner_text()
 print('START SEARCH', flush=True)
 # history search
 page.locator('#chatSearch').fill('aceite'); assert 'revisar aceite' in page.locator('#chatLog').inner_text()
 page.locator('#chatSearch').fill('no-existe-x'); assert page.locator('#chatLog .message').count()==0
 page.locator('#chatSearch').fill('')
 print('START ACTIONS', flush=True)
 # Habilitar módulos ocultos solo en el banco de pruebas; la app pública conserva su interfaz única.
 page.evaluate("window.__JARVIS_TEST_MODULES__=true;document.body.classList.remove('ui-min','min-home-on')")
 page.wait_for_timeout(60)
 go_view('actions'); capture_screen('ACCIONES_HERRAMIENTAS'); page.locator('#view-actions [data-action="youtube"]').click()
 link=page.locator('#actionResult a'); assert link.count()==1; assert link.get_attribute('href').startswith('https://www.youtube.com/'); capture_screen('ACCION_CON_CONFIRMACION')
 # Restaurar la única pantalla pública antes de las pruebas de voz.
 page.evaluate("window.__JARVIS_TEST_MODULES__=false;document.body.classList.add('ui-min','min-home-on')")
 page.wait_for_timeout(60)
 assert page.locator('#minHome').is_visible()
 go_view('chat')
 # Every direct app shortcut must be parsed locally, including accented Spanish commands.
 for phrase, expected in [('abrí Google','https://www.google.com/'),('abrí YouTube','https://www.youtube.com/'),('abrí Google Maps','https://www.google.com/maps/'),('abrí WhatsApp','https://web.whatsapp.com/'),('abrí Gmail','https://mail.google.com/'),('abrí Spotify','https://open.spotify.com/'),('abrí YouTube Music','https://music.youtube.com/'),('abrí Calendario','https://calendar.google.com/')]:
  print('VOICE_SHORTCUT', phrase, flush=True)
  cmd(phrase)
  page.wait_for_selector('#mPending .m-confirm',timeout=4000)
  href=page.locator('#pendingAction a').get_attribute('href'); assert href.startswith(expected), f'{phrase} no abrió el destino esperado: {href}'
  assert page.locator('#mPending').is_visible(), f'{phrase} no apareció en la pantalla principal.'
  page.locator('#mPending .m-cancel').click(); page.wait_for_timeout(100)
 cmd('busca Believer de Imagine Dragons en YouTube Music')
 page.wait_for_selector('#mPending .m-confirm',timeout=4000)
 music_url=page.locator('#pendingAction a').get_attribute('href')
 assert music_url.startswith('https://music.youtube.com/search?q='), f'No preparó YouTube Music: {music_url}'
 assert 'Believer' in unquote(music_url) and 'Imagine' in unquote(music_url)
 page.locator('#mPending .m-cancel').click(); page.wait_for_timeout(35)
 page.evaluate("window.__mediaStatus={ok:true,available:true,title:'Believer',artist:'Imagine Dragons',playing:true,state:'reproduciendo'}")
 cmd('qué canción está sonando en YouTube Music')
 assert 'Believer' in page.locator('#chatLog').inner_text() and 'Imagine Dragons' in page.locator('#chatLog').inner_text()
 cmd('pausá YouTube Music'); page.wait_for_timeout(120)
 assert page.evaluate("window.__nativeCalls.mediaActions.length") == 1
 assert page.evaluate("window.__nativeCalls.mediaActions[0].tool") == 'media'
 assert page.evaluate("window.__nativeCalls.mediaActions[0].args.provider") == 'youtube_music'
 cmd('pasá a la siguiente canción en YouTube Music'); page.wait_for_timeout(120)
 assert page.evaluate("window.__nativeCalls.mediaActions.length") == 2
 cmd('volvé a la canción anterior en YouTube Music'); page.wait_for_timeout(120)
 assert page.evaluate("window.__nativeCalls.mediaActions.length") == 3
 cmd('busca Blinding Lights en Spotify')
 page.wait_for_selector('#mPending .m-confirm',timeout=4000)
 spotify_url=page.locator('#pendingAction a').get_attribute('href')
 assert spotify_url.startswith('https://open.spotify.com/search/'), f'No preparó Spotify: {spotify_url}'
 assert 'Blinding' in spotify_url
 page.locator('#mPending .m-cancel').click(); page.wait_for_timeout(35)
 page.evaluate("window.__mediaStatus={ok:true,available:true,title:'Blinding Lights',artist:'The Weeknd',playing:true,state:'reproduciendo'}")
 cmd('qué canción está sonando en Spotify')
 assert 'Blinding Lights' in page.locator('#chatLog').inner_text() and 'The Weeknd' in page.locator('#chatLog').inner_text()
 cmd('pausá Spotify'); page.wait_for_timeout(120)
 assert page.evaluate("window.__nativeCalls.mediaActions.length") == 4
 assert page.evaluate("window.__nativeCalls.mediaActions[3].args.provider") == 'spotify'
 page.evaluate("window.__mediaStatus={ok:false,available:false,needsAccess:true,error:'Permiso requerido'}")
 cmd('qué canción está sonando')
 assert 'activá el acceso a notificaciones' in page.locator('#chatLog').inner_text().lower()
 cmd('abrí acceso a notificaciones'); assert 'ajustes de acceso a notificaciones' in page.locator('#chatLog').inner_text().lower()
 cmd('llamá +5492611234567'); assert page.locator('#pendingAction a').get_attribute('href').startswith('tel:+5492611234567'); assert page.locator('#mPending').is_visible(); page.locator('#mPending .m-cancel').click()
 cmd('mandá sms a +5492611234567 hola'); assert page.locator('#pendingAction a').get_attribute('href').startswith('sms:+5492611234567?body='); assert page.locator('#mPending').is_visible()
 print('START SETTINGS', flush=True)
 # Vistas internas solo en el modo privado del banco de pruebas.
 page.evaluate("window.__JARVIS_TEST_MODULES__=true;document.body.classList.remove('min-home-on','ui-min')")
 # Settings save
 go_view('settings')
 page.locator('#settingsName').fill('Lolo J'); page.locator('#settingsWakePhrase').fill('Atlas'); page.locator('#settingsLargeText').check(); assert 'large-text' in page.locator('html').get_attribute('class'); page.locator('#settingsReduceMotion').check(); assert 'reduce-motion' in page.locator('body').get_attribute('class'); page.locator('#saveProfileBtn').click(); assert 'Lolo J' in page.locator('#helloTitle').inner_text(); capture_screen('CONFIGURACION')
 page.locator('#assistantSettingsBtn').click(); assert page.evaluate('window.__nativeCalls.assistantSettings')==1
 page.locator('#groqModel').fill('openai/gpt-oss-120b'); page.locator('#saveGroqModel').click(); assert 'openai/gpt-oss-120b' in page.locator('#groqModel').input_value()
 print('START GROQ', flush=True)
 # Groq model list ships inside the app (the Groq models API needs the key).
 page.locator('#loadGroqModels').click(); page.wait_for_timeout(100)
 assert '5 modelos de Groq' in page.locator('#groqCatalogStatus').inner_text()
 page.locator('#groqModelCatalog').select_option('qwen/qwen3.8-27b')
 assert page.locator('#groqModel').input_value()=='qwen/qwen3.8-27b'
 assert 'texto + imagen' in page.locator('#groqCatalogStatus').inner_text()
 page.locator('#saveGroqModel').click(); assert page.evaluate('JSON.parse(window.__lastSavedState).groqModel')=='qwen/qwen3.8-27b'
 page.locator('#groqModel').fill('openai/gpt-oss-120b'); page.locator('#saveGroqModel').click()
 # Native dashboard and Groq chat call
 go_view('dashboard'); assert page.locator('#dashBatteryValue').inner_text()=='89%'; assert 'ACTIVO' in page.locator('#dashGroqValue').inner_text(); capture_screen('PANEL')
 page.locator('#dashCopyLast').click(); assert page.evaluate('window.__nativeCalls.copy')==1
 page.locator('#dashShareLast').click(); assert page.evaluate('window.__nativeCalls.share')==1
 go_view('chat'); page.evaluate('window.__failAskNext=true'); cmd('Explicame brevemente qué es una red neuronal');
 assert 'Fallo simulado' in page.locator('#chatLog').inner_text()
 assert page.locator('button[aria-label="Reintentar respuesta de Groq"]').count()==1
 page.locator('button[aria-label="Reintentar respuesta de Groq"]').evaluate('(el)=>el.click()'); page.wait_for_timeout(100)
 assert 'Respuesta simulada de Groq.' in page.locator('#chatLog').inner_text()
 assert page.evaluate('window.__nativeCalls.ask')>=2
 assert page.evaluate('window.__lastAskPayload.model')=='openai/gpt-oss-120b'
 print('START NATIVE', flush=True)
 # Native bridge tests use the internal legacy settings/views in test mode; production remains single-screen.
 page.evaluate("window.__JARVIS_TEST_MODULES__=true;document.body.classList.remove('ui-min','min-home-on')")
 page.wait_for_timeout(60)
 # Voice bridge callbacks, wake word, screen capture approval/cancel
 go_view('chat')
 voice_baseline=page.evaluate('window.__nativeCalls.startVoice')
 page.locator('#micBtn').evaluate('(el)=>el.click()'); assert page.evaluate('window.__nativeCalls.startVoice')==voice_baseline+1
 page.locator('#micBtn').evaluate('(el)=>el.click()'); assert page.evaluate('window.__nativeCalls.stopVoice')==1
 page.locator('#micBtn').evaluate('(el)=>el.click()'); assert page.evaluate('window.__nativeCalls.startVoice')==voice_baseline+2
 page.evaluate("window.onJarvisNativeDictationResult('Hola JARVIS')")
 # Permission/error responses must not leave the visualizer falsely showing an active microphone.
 page.evaluate("window.__nextVoiceResult='PERMISSION_REQUIRED'"); page.locator('#micBtn').evaluate('(el)=>el.click()')
 assert 'Falta permiso de micrófono' in page.locator('#toast').inner_text()
 assert 'listening' not in (page.locator('body').get_attribute('class') or '')
 page.evaluate("window.__nextVoiceResult='ERROR: micrófono ocupado'"); page.locator('#micBtn').evaluate('(el)=>el.click()')
 assert 'micrófono ocupado' in page.locator('#toast').inner_text()
 assert 'listening' not in (page.locator('body').get_attribute('class') or '')
 # A thrown native exception also must not leave the mic indicator active.
 page.evaluate('window.__throwVoice=true'); page.locator('#micBtn').evaluate('(el)=>el.click()')
 assert 'fallo nativo simulado' in page.locator('#toast').inner_text()
 assert 'listening' not in (page.locator('body').get_attribute('class') or '')
 # A valid start is active again and returns to ready after the native callback.
 page.locator('#micBtn').evaluate('(el)=>el.click()'); assert 'listening' in (page.locator('body').get_attribute('class') or '')
 page.evaluate("window.onJarvisNativeDictationResult('Probando estado de voz')")
 # Simulate Android WebView without SpeechSynthesis: it must report the missing native TTS clearly.
 page.evaluate("Object.defineProperty(window,'speechSynthesis',{configurable:true,value:undefined}); window.SpeechSynthesisUtterance=undefined; document.getElementById('testVoice').click();")
 assert 'TextToSpeech nativo de Android' in page.locator('#toast').inner_text()
 # Re-enter settings so its diagnostic status is refreshed with WebView capabilities.
 go_view('settings')
 assert 'SALIDA TTS NO DISPONIBLE' in page.locator('#voiceSettingsStatus').inner_text()
 # Optional native TTS bridge is exercised separately; this method is not in the current v1.4 APK.
 page.evaluate("window.JarvisNative.speakText=(text,rate)=>{window.__nativeCalls.tts++;window.__lastTts={text,rate};setTimeout(()=>window.onJarvisNativeTtsStatus('done'),15);return 'STARTED'};window.JarvisNative.stopSpeaking=()=>{window.__nativeCalls.stopTts++;return 'OK'};document.getElementById('testVoice').click();")
 assert page.evaluate('window.__nativeCalls.tts')==1
 assert page.evaluate('window.__lastTts.rate')==1
 # Stop command routes to the optional native TTS stop method.
 cmd('silencio'); page.wait_for_timeout(30)
 assert page.evaluate('window.__nativeCalls.stopTts')==1
 # Continue with wake-word and screen-capture tests.
 go_view('settings'); page.evaluate("window.__nextWakeResult='PERMISSION_REQUIRED'"); page.locator('#wakeToggleBtn').evaluate('(el)=>el.click()')
 assert 'Falta permiso de micrófono' in page.locator('#toast').inner_text()
 assert 'active' not in (page.locator('#wakeToggleBtn').get_attribute('class') or '')
 page.locator('#wakeToggleBtn').evaluate('(el)=>el.click()'); assert page.evaluate('window.__nativeCalls.startWake')==3
 page.evaluate("window.onJarvisNativeWakeResult('Atlas, abrí YouTube')")
 assert 'youtube.com' in (page.locator('#pendingAction a').get_attribute('href') or '')
 before_assistant_voice=page.evaluate('window.__nativeCalls.startVoice')
 before_assistant_stop=page.evaluate('window.__nativeCalls.stopWake')
 page.evaluate('window.onJarvisNativeAssistantLaunch()'); page.wait_for_timeout(650)
 assert page.locator('#view-chat').is_visible()
 assert page.evaluate('window.__nativeCalls.stopWake')==before_assistant_stop+1, 'La activación por botón debe pausar la palabra clave antes del dictado manual.'
 assert page.evaluate('window.__nativeCalls.startVoice')==before_assistant_voice+1, 'La activación por botón debe iniciar el dictado nativo.'
 go_view('dashboard'); page.locator('#screenViewBtn').evaluate('(el)=>el.click()'); assert page.evaluate('window.__nativeCalls.screen')==1
 # Provide a minimal valid JPG payload; preview is private until user confirms
 page.evaluate("window.onJarvisNativeScreenCapture('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABBQJ//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPwF//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPwF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAGPwJ//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPyF//9k=')")
 assert page.locator('#screenReviewOverlay').is_visible()
 page.locator('#screenReviewCancel').click(); assert not page.locator('#screenReviewOverlay').is_visible()
 # Capture can be sent only after explicit review and confirmation
 page.locator('#screenViewBtn').evaluate('(el)=>el.click()'); page.evaluate("window.onJarvisNativeScreenCapture('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABBQJ//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPwF//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPwF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAGPwJ//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPyF//9k=')")
 page.locator('#screenReviewSend').click(); page.wait_for_timeout(100); assert not page.locator('#screenReviewOverlay').is_visible()
 # A native permission dialog that never returns must time out and permit another attempt.
 page.evaluate('''
  window.__realSetTimeout=window.setTimeout.bind(window);
  window.__realClearTimeout=window.clearTimeout.bind(window);
  window.__jarvisCaptureTimeoutCallback=null;
  window.setTimeout=function(fn,ms,...args){
    if(ms===90000){window.__jarvisCaptureTimeoutCallback=()=>fn(...args);return 987654321;}
    return window.__realSetTimeout(fn,ms,...args);
  };
  window.clearTimeout=function(id){if(id!==987654321)window.__realClearTimeout(id);};
 ''')
 page.locator('#screenViewBtn').evaluate('(el)=>el.click()'); assert page.evaluate('window.__nativeCalls.screen')==3
 page.evaluate('window.__jarvisCaptureTimeoutCallback()')
 assert 'Android no respondió' in page.locator('#toast').inner_text()
 page.locator('#screenViewBtn').evaluate('(el)=>el.click()'); assert page.evaluate('window.__nativeCalls.screen')==4
 page.evaluate("window.onJarvisNativeScreenCaptureError('Cancelación simulada de prueba.')")
 page.evaluate('window.setTimeout=window.__realSetTimeout;window.clearTimeout=window.__realClearTimeout;')
 print('START JARVIS 2.0 MODULES', flush=True)
 def open_view(name):
  go_view(name)
  assert page.locator(f'#view-{name}').is_visible()
  capture_screen(name.upper())
 # Proyectos is the existing code workspace. No separate vehicle encyclopedia view exists in this app.
 open_view('projects')
 # Rutinas are saved locally; driving profile activates the simplified screen.
 open_view('routines')
 assert page.locator('#routineList .routine-row').count()==6
 page.locator('#routineName').fill('Rutina de prueba'); page.locator('#routineProfile').select_option('workshop'); page.locator('#routineForm button[type=submit]').click()
 assert 'Rutina de prueba' in page.locator('#routineList').inner_text()
 page.locator('#routineName').fill('Modo de manejo'); page.locator('#routineProfile').select_option('driving'); page.locator('#routineForm button[type=submit]').click()
 page.locator('#routineList .routine-row').filter(has_text='Modo de manejo').locator('button').first.click()
 assert page.locator('#view-driving').is_visible() and 'driving-mode' in (page.locator('body').get_attribute('class') or ''); capture_screen('CONDUCCION')
 page.locator('#drivingExitBtn').click(); assert page.locator('#view-chat').is_visible(); assert 'Normal' in page.locator('#activeRoutineLabel').inner_text()
 # Agent requests a structured Groq plan and converts numbered steps into tasks.
 open_view('agent')
 page.locator('#agentGoal').fill('Organizar una rutina semanal de estudio y trabajo con prioridades claras.')
 page.locator('#agentPlanBtn').click(); page.wait_for_timeout(80)
 assert page.evaluate('window.__lastAskPayload.agentMode') is True
 assert page.locator('#agentPlanOutput').inner_text().startswith('1.'); capture_screen('AGENTE')
 page.locator('#agentConvertTasks').click(); assert page.locator('#taskList .task-item').count() >= 3
 # Notifications shown only from the explicit Android listener permission.
 open_view('notifications')
 assert 'Acceso activado' in page.locator('#notificationAccessLabel').inner_text(); capture_screen('NOTIFICACIONES')
 assert 'Aviso de prueba' in page.locator('#notificationList').inner_text()
 page.locator('#notificationClearBtn').click(); assert 'Aviso de prueba' not in page.locator('#notificationList').inner_text()
 # Security panel reads the native status and toggles the actual bridge operation.
 open_view('security')
 assert 'Cifrado local' in page.locator('#securityStatusGrid').inner_text(); capture_screen('SEGURIDAD')
 assert 'AVISOS DEL SISTEMA' in page.locator('#securityStatusGrid').inner_text()
 page.locator('#securityBubbleBtn').click(); page.wait_for_timeout(30)
 assert page.evaluate("JSON.parse(window.JarvisNative.floatingBubbleStatus()).active") is True
 print('PASS: agent, routines, driving, notifications and security panels', flush=True)
 # 2.2: local daily briefing and Pomodoro controls.
 go_view('dashboard')
 page.locator('#buildDailyBriefing').click(); assert 'no se envió a Groq' in page.locator('#dailyBriefingOutput').inner_text()
 page.locator('#startFocusBtn').click(); assert 'Concentración · 25 minutos' in page.locator('#timerList').inner_text()
 page.locator('#startFocusBtn').click(); assert 'sesión Focus activa' in page.locator('#toast').inner_text()
 go_view('settings')
 page.locator('#responseBudget').select_option('detailed')
 go_view('chat'); cmd('Comprobá el límite detallado de respuesta')
 assert page.evaluate('window.__lastAskPayload.maxTokens')==4096
 print('START BACKUP', flush=True)
 go_view('dashboard')
 # The real Android WebView lacks JS Notification support; diagnostics must disclose that.
 page.evaluate("Object.defineProperty(window,'Notification',{configurable:true,value:undefined}); document.getElementById('dashRefreshStatus').click();")
 assert 'Requiere servicio nativo Android' in page.locator('#statusDetails').inner_text(), 'Debe advertir que los avisos requieren integración nativa.'
 # Backup export/import APIs tested via function handles? Test UI click and download event
 with page.expect_download() as dl:
  page.locator('#exportBackupBtn').click()
 assert dl.value.suggested_filename.startswith('jarvis-respaldo-')
 exported=json.load(open(dl.value.path(),encoding='utf-8')); assert 'apiKey' not in json.dumps(exported) and dummy not in json.dumps(exported)
 assert exported['version']==2
 assert all(key in exported['state'] for key in ('routines','activeRoutine','actionLog','focusSessions','responseBudget','groqModel'))
 assert set(('Clave API de Groq','Recordatorios Android','Automatizaciones Bluetooth','Avisos guardados por el acceso a notificaciones')) <= set(exported['nativeDataExcluded'])
 # Import validates and sanitizes content (HTML is rendered as text, no API key field accepted)
 import json, tempfile, os
 backup={'app':'JARVIS','kind':'professional-backup','version':1,'state':{'messages':[{'id':'duplicado','role':'assistant','text':'<img src=x onerror=alert(1)> texto importado','at':'2026-12-06T10:00:00Z'},{'id':'duplicado','role':'user','text':'Segundo mensaje','at':'2026-12-06T10:01:00Z'}],'memories':[{'id':'duplicado','text':'Memoria importada segura','category':'General'},{'id':'duplicado','text':'<svg onload=window.__xssPwned=true>recuerdo</svg>','category':'General'}],'tasks':[{'id':'duplicado','text':'Tarea importada','done':False},{'id':'duplicado','text':'<img src=x onerror=window.__xssPwned=true> tarea','done':False}],'timers':[{'id':'duplicado','label':'Temporizador válido','endAt':int(time.time()*1000)+300000},{'id':'lejano','label':'Temporizador fuera de rango','endAt':int(time.time()*1000)+2*86400000}],'apiKey':'AIzaSHOULDNOTIMPORT'}}
 file_path=str(Path(__file__).parent/'jarvis-good-backup.json'); open(file_path,'w').write(json.dumps(backup,ensure_ascii=False))
 page.locator('#importBackupInput').set_input_files(file_path); page.wait_for_timeout(100)
 assert 'texto importado' in page.locator('#chatLog').inner_text(); assert page.locator('#chatLog img').count()==0; assert 'Memoria importada segura' in page.locator('#memoryList').inner_text()
 assert page.locator('#memoryList svg').count()==0 and page.locator('#taskList img').count()==0
 assert page.evaluate('window.__xssPwned') is False, 'El texto importado no debe ejecutar HTML ni atributos de evento.'
 saved=page.evaluate('window.__lastSavedState||null'); assert saved and 'AIza' not in saved and 'apiKey' not in saved
 imported=json.loads(saved)
 all_ids=[item['id'] for group in ('messages','memories','tasks','timers') for item in imported.get(group,[])]
 assert len(all_ids)==len(set(all_ids)), 'Los IDs importados deben ser únicos entre todas las colecciones.'
 assert len(imported.get('timers',[]))==1, 'Los temporizadores importados deben respetar el límite de 24 horas.'
 # A failed encrypted save must roll back import and keep the previous in-memory state.
 rollback={'app':'JARVIS','kind':'professional-backup','version':2,'state':{'memories':[{'id':'nuevo','text':'No debe reemplazar los datos','category':'General'}]}}
 rollback_path=str(Path(__file__).parent/'jarvis-rollback-backup.json'); open(rollback_path,'w').write(json.dumps(rollback,ensure_ascii=False))
 page.evaluate("window.__failSaveState=true")
 page.locator('#importBackupInput').set_input_files(rollback_path); page.wait_for_timeout(120)
 assert 'Memoria importada segura' in page.locator('#memoryList').inner_text()
 assert 'No debe reemplazar los datos' not in page.locator('#memoryList').inner_text()
 assert 'Conservé los datos anteriores' in page.locator('#toast').inner_text()
 page.evaluate("window.__failSaveState=false")
 # Reject malformed and oversized backup files without corrupting imported state
 bad=str(Path(__file__).parent/'jarvis-bad-backup.json'); open(bad,'w').write('{not json')
 page.locator('#importBackupInput').set_input_files(bad); page.wait_for_timeout(120); assert 'No pude importar' in page.locator('#toast').inner_text(); assert 'Memoria importada segura' in page.locator('#memoryList').inner_text()
 big=str(Path(__file__).parent/'jarvis-big-backup.json'); open(big,'wb').write(b'0'*(2*1024*1024+1))
 page.locator('#importBackupInput').set_input_files(big); page.wait_for_timeout(120); assert 'supera el límite' in page.locator('#toast').inner_text(); assert 'Memoria importada segura' in page.locator('#memoryList').inner_text()
 # Reset local data keeps the API key in the native vault
 page.locator('#clearDataBtn').click(); assert page.locator('#setupOverlay').is_visible(); assert 'clave Groq sigue guardada' in page.locator('#setupGroqStatus').inner_text(); assert page.evaluate('window.__nativeCalls.saveKey')==1
 # Responsive smoke tests on narrow and tall Android-like viewports
 for width,height in [(360,800),(432,932)]:
  page.set_viewport_size({'width':width,'height':height}); page.wait_for_timeout(100)
  assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), f'Desbordamiento horizontal a {width}px'
 # Final diagnostics and inventory of views that really exist in this app.
 missing_views=['ENCICLOPEDIA (no existe vista independiente en esta app)','RECORDATORIOS (servicio integrado por comandos/agente, sin vista propia)','AUTOMATIZACIONES (integradas en rutinas/agente, sin vista propia)']
 inventory=['Evidencia visual JARVIS 2.9.6','Capturas tomadas desde Chromium móvil con puente Android simulado; no son capturas de un Motorola físico.','Vistas capturadas:']+['- '+name for name in captured_screens]+['Vistas/funciones sin pantalla independiente:']+['- '+name for name in missing_views]
 (ARTIFACTS/'CAPTURAS_Y_VISTAS.txt').write_text('\n'.join(inventory),encoding='utf-8')
 assert not errors, f'Errores de página: {errors}'
 assert not console, f'Errores de consola: {console}'
 print(json.dumps({'result':'PASS','pageErrors':errors,'consoleErrors':console,'nativeCalls':page.evaluate('window.__nativeCalls'),'taskCount':page.locator('.task-item').count(),'memoryCount':page.locator('.memory-row').count()},ensure_ascii=False))
 
 browser.close()
