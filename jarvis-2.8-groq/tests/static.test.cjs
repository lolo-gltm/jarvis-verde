'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'public');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const min = fs.readFileSync(path.join(root, 'min.js'), 'utf8');
const minCss = fs.readFileSync(path.join(root, 'min.css'), 'utf8');
const agent = fs.readFileSync(path.join(root, 'agent.js'), 'utf8');
const projects = fs.readFileSync(path.join(root, 'projects.js'), 'utf8');
const core = fs.readFileSync(path.join(root, 'core.js'), 'utf8');
const actioncore = fs.readFileSync(path.join(root, 'actioncore.js'), 'utf8');
const effects = fs.readFileSync(path.join(root, 'ui-effects.js'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
const client = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'main', 'java', 'com', 'jarvisverde', 'app', 'ai', 'GroqClient.kt'), 'utf8');

const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map(m => m[1]);
assert.equal(ids.length, new Set(ids).size, 'No debe haber IDs HTML duplicados.');
for (const src of [...html.matchAll(/<script[^>]+src=["']([^"']+)["']/g)].map(m => m[1])) {
  assert.ok(fs.existsSync(path.join(root, src)), `Falta recurso JS ${src}`);
}
for (const id of [...manifest.icons.map(x => x.src), 'index.html', 'core.js', 'app.js', 'ui-effects.js', 'pro.css', 'pro.js', 'min.css', 'min.js', 'actioncore.js', 'agent.js', 'projects.js']) {
  assert.ok(fs.existsSync(path.join(root, id)), `Falta recurso local ${id}`);
}
for (const file of ['app.js', 'core.js', 'ui-effects.js', 'sw.js']) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  assert.ok(!/[\u0000\u0008\r]/.test(source), `${file} contiene un carácter de control inesperado.`);
}
assert.match(html, /script-src\s+'self'/, 'CSP debe restringir scripts al mismo origen.');
assert.doesNotMatch(html, /script-src[^;]*unsafe-eval/i, 'CSP no debe permitir unsafe-eval.');
assert.doesNotMatch(`${app}\n${core}\n${effects}`, /\beval\s*\(|new\s+Function\s*\(/, 'No debe haber ejecución dinámica de código.');
assert.equal(manifest.start_url, './');
assert.equal(manifest.scope, './');
assert.equal(manifest.icons.length, 2);
assert.match(manifest.name, /2\.9\.7/);
assert.equal(manifest.theme_color, '#081010');
assert.equal(manifest.background_color, '#081010');
assert.match(sw, /jarvis-shell-v37-2-9-7-groq/);
const gradle = fs.readFileSync(path.join(__dirname, '..', 'app', 'build.gradle.kts'), 'utf8');
assert.match(gradle, /versionCode = 37/);
assert.match(gradle, /versionName = "2\.9\.7-groq"/);
for (const id of ['view-agent','view-routines','view-driving','view-notifications','view-security','agentGoal','routineForm','drivingMicBtn','notificationList','securityStatusGrid','taskPriority','taskDueDate','taskFilters','taskSearch','dailyBriefingOutput','buildDailyBriefing','startFocusBtn','responseBudget','loadGroqModels','groqModelCatalog','groqCatalogStatus','assistantSettingsBtn']) {
  assert.ok(html.includes(`id=\"${id}\"`) || html.includes(`id='${id}'`), `Falta el módulo o control ${id}`);
}
for (const feature of ['renderAgentPlan','renderRoutines','renderDriving','renderNotifications','renderSecurity','agentMode','dailyBriefingText','startFocusTimer','responseBudget','validDateOnly','loadGroqModelCatalog','groqModelLabel','onJarvisNativeAssistantLaunch']) {
  assert.ok(app.includes(feature), `Falta la lógica de ${feature}`);
}
assert.match(app, /abri\|abrí/); // Acepta la forma sin tilde luego de normalizar el español.
assert.match(app, /90000/); // La solicitud de captura debe liberar el estado si Android no responde.
assert.match(app, /safeId/); // Los respaldos importados deben tener IDs únicos.
assert.match(app, /Falta permiso de micrófono/); // No debe fingir que el micrófono está activo sin permiso.
assert.match(app, /RESPONDIENDO/); // La interfaz distingue el estado de voz de salida.
assert.match(app, /speakText/); // TTS nativo opcional queda preparado en el contrato web.
assert.match(app, /onJarvisNativeTtsStatus/); // El estado TTS nativo llega mediante callback.
assert.match(app, /openAssistantSettings/);
assert.match(app, /Pausé la escucha continua para escuchar tu orden/);
console.log(`✓ ${ids.length} IDs únicos y estructura HTML consistente`);
console.log('✓ scripts e iconos locales presentes');
assert.match(app, /Prioridad alta/);
assert.match(app, /No se envió a Groq/);
assert.match(client, /coerceIn\(256, 4096\)/);
console.log('✓ CSP, ejecución dinámica, manifest y service worker revisados');
console.log('✓ comandos de abrir compatibles con normalización de tildes');
console.log('\nPruebas estáticas aprobadas.');

const unified = fs.readFileSync(path.join(root, 'min.css'), 'utf8');
assert.match(unified, /JARVIS 2\.9\.2/);
assert.match(unified, /body\.ui-min \.primary/);
assert.match(unified, /body\.ui-min \.dock \.mic-button/);
assert.match(unified, /rgba\(0,245,155/);
console.log('✓ botones, acciones, filtros y micrófonos comparten el tema verde de inicio');


// JARVIS Astra 2.6 exact red-reactor replica contracts
const home = html;
for (const id of ['replicaScreen','replicaWeek','replicaClock','replicaDate','replicaBattery','coreAssistantBtn','replicaSearch','replicaSheetTrigger']) assert.ok(home.includes(`id="${id}"`), `Falta ${id}`);
for (const view of ['tasks','memory','actions','dashboard','agent','routines','security','settings','driving','notifications']) assert.ok(home.includes(`data-view="${view}"`), `Falta acceso al módulo ${view}`);
for (const action of ['whatsapp','gmail','maps','instagram','facebook','browser','youtube','search']) assert.ok(home.includes(`data-launcher-action="${action}"`), `Falta acción ${action}`);
assert.ok(!home.includes('jarvis-aster-red-launcher'),'El fondo retirado no debe volver');
assert.match(effects, /coreAssistantBtn/);
assert.match(effects, /core\.addEventListener\(["']click["']/);
assert.match(sw, /jarvis-shell-v37-2-9-7-groq/);
assert.match(gradle, /versionCode = 37/);
assert.match(gradle, /versionName = "2\.9\.7-groq"/);
assert.match(app, /renderReplicaWidgets/);
assert.match(app, /data-launcher-action/);
assert.match(min, /una sola interfaz principal/i);
assert.match(min, /min-home-on/);
for (const id of ['mHist','mSet','mWrite','mPlus']) assert.ok(min.includes(`id="${id}"`), `Falta ${id}`);
assert.doesNotMatch(min, /mTabs/, 'No debe haber pestañas a otras pantallas.');
assert.match(min, /m-pending/);
assert.match(min, /Cambios propuestos para el proyecto/);
assert.match(minCss, /#agentApproval/);
assert.match(agent, /planMatch/);
assert.match(agent, /window\.JarvisAgentApproval/);
assert.match(projects, /selector seguro de Android/);
assert.match(projects, /aplicar cambios/);
assert.match(projects, /H\.addMessage\('assistant', message\.slice/);
assert.match(app, /routineMatch/);
const taskParserPosition = app.indexOf('CORE.parseTask(raw)');
const memoryDeletePosition = app.indexOf('const q=m[1].trim()');
assert.ok(taskParserPosition >= 0 && memoryDeletePosition >= 0 && taskParserPosition < memoryDeletePosition, 'Los comandos específicos de tareas deben procesarse antes del borrado genérico de recuerdos.');
console.log('✓ interfaz única: voz, agente, rutinas y proyectos conectados a la pantalla principal');
console.log('✓ ASTRA Red Reactor: arte empaquetado, widgets dinámicos y accesos conectados');

assert.match(app, /youtubeMusic/);
assert.match(core, /music\.youtube\.com/);
assert.match(app, /mediaPlaybackStatus/);
assert.match(agent, /runDirectAction/);
assert.match(actioncore, /Proveedor multimedia no permitido/);
console.log('✓ YouTube Music: búsqueda, sesión y controles validados con confirmación Android');

const androidStyles = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'main', 'res', 'values', 'styles.xml'), 'utf8');
const nativeActivity = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'main', 'java', 'com', 'jarvisverde', 'app', 'MainActivity.kt'), 'utf8');
assert.match(unified, /--m-acc:#268e70/);
assert.match(unified, /--m-bg:#0b1511/);
assert.match(unified, /#081010/);
assert.match(androidStyles, /jarvis_background">#081010/);
assert.match(androidStyles, /jarvis_green">#268E70/);
assert.match(nativeActivity, /window\.statusBarColor = Color\.rgb\(8, 16, 16\)/);
assert.match(nativeActivity, /window\.navigationBarColor = Color\.rgb\(8, 16, 16\)/);
console.log('✓ paleta Bosque Esmeralda aplicada a la interfaz y a las barras nativas de Android');
