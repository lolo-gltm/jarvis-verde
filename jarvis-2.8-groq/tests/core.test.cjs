'use strict';
const assert = require('node:assert/strict');
const C = require('../app/src/main/assets/public/core.js');
let passed = 0;
function test(name, fn) { fn(); passed++; console.log(`✓ ${name}`); }

test('normaliza tildes y mayúsculas sin perder texto', () => {
  assert.equal(C.normalize('¿QUÉ Recordás?'), '¿que recordas?');
});
test('extrae un recuerdo conservando tildes del texto original', () => {
  assert.equal(C.parseMemorySaveCommand('Recordá que mañana voy al mecánico'), 'mañana voy al mecánico');
});
test('detecta preferencias duraderas sin pedir el comando recordar', () => {
  assert.equal(C.extractAutomaticMemory('Prefiero interfaz verde y botones unificados'), 'Prefiero interfaz verde y botones unificados');
  assert.equal(C.extractAutomaticMemory('De ahora en adelante respondé directo y sin relleno'), 'De ahora en adelante respondé directo y sin relleno');
});
test('detecta datos de proyecto y dispositivo estables', () => {
  assert.equal(C.extractAutomaticMemory('Mi proyecto es JARVIS Verde'), 'Mi proyecto es JARVIS Verde');
  assert.equal(C.extractAutomaticMemory('Mi auto es un BMW E36'), 'Mi auto es un BMW E36');
});
test('no guarda órdenes puntuales ni frases ambiguas', () => {
  assert.equal(C.extractAutomaticMemory('Quiero que abras YouTube ahora'), null);
  assert.equal(C.extractAutomaticMemory('Tengo un problema hoy'), null);
  assert.equal(C.extractAutomaticMemory('¿Qué modelo me recomendás?'), null);
});
test('no almacena claves, contraseñas ni datos sensibles', () => {
  assert.equal(C.isSensitiveMemory('Mi contraseña es abc123'), true);
  assert.equal(C.extractAutomaticMemory('Prefiero guardar mi contraseña y usarla después'), null);
  assert.equal(C.extractAutomaticMemory('Mi diagnóstico médico es confidencial'), null);
  assert.equal(C.extractAutomaticMemory('Mi correo es lolo@example.com y prefiero usarlo'), null);
});
test('guarda y actualiza recuerdos duplicados', () => {
  const a = C.upsertMemory([], 'Me gusta BMW', () => 'id-1', '2026-12-06T10:00:00.000Z');
  const b = C.upsertMemory(a.items, 'Me gusta BMW', () => 'id-2', '2026-12-06T11:00:00.000Z');
  assert.equal(a.items.length, 1); assert.equal(b.items.length, 1); assert.equal(b.updated, true);
});
test('busca recuerdos por términos relevantes', () => {
  const list = [{text:'Tengo un BMW E36',updatedAt:'2026-01-01'}, {text:'Me gusta el color verde',updatedAt:'2026-01-02'}];
  assert.equal(C.rankMemories(list, 'BMW').length, 1);
  assert.equal(C.rankMemories(list, 'BMW')[0].text, 'Tengo un BMW E36');
});
test('la búsqueda de memoria tolera una errata y prioriza recuerdos fijados', () => {
  const list = [
    { id: 'older', text: 'Tengo un Volkswagen Golf', category: 'Autos', updatedAt: '2026-01-01' },
    { id: 'pinned', text: 'Mi Volkswagen tiene motor TSI', category: 'Autos', pinned: true, updatedAt: '2026-01-02' },
    { id: 'other', text: 'Me gusta el color verde', category: 'Preferencias', updatedAt: '2026-01-03' }
  ];
  const typo = C.rankMemories(list, 'Volkswgen');
  assert.equal(typo.length, 2);
  assert.equal(typo[0].id, 'pinned');
  assert.equal(C.rankMemories(list, 'Autos').length, 2);
});
test('reconoce palabra clave configurable y extrae orden', () => {
  assert.deepEqual(C.splitConfiguredWakeCommand('Hola Jarvis abrí YouTube', 'Jarvis'), {triggered:true, command:'abrí YouTube'});
  assert.equal(C.splitConfiguredWakeCommand('Hola Atlas abrí YouTube', 'Jarvis').triggered, false);
});
test('valida números de teléfono y bloquea destinos inseguros', () => {
  assert.equal(C.sanitizePhone('+54 9 261 555-1234'), '+5492615551234');
  assert.equal(C.sanitizePhone('abc123'), null);
  assert.equal(C.isAllowedActionUrl('https://www.youtube.com/'), true);
  assert.equal(C.isAllowedActionUrl('https://evil.example/'), false);
  assert.equal(C.isAllowedActionUrl('javascript:alert(1)'), false);
});
test('calcula operaciones con precedencia, paréntesis, decimales y porcentaje', () => {
  assert.equal(C.evaluateExpression('(5 + 3) * 2'), 16);
  assert.equal(C.evaluateExpression('2.5 * 4'), 10);
  assert.equal(C.parseCalculation('calculá 20% de 850').value, 170);
  assert.equal(C.parseCalculation('cuánto es 1.000 + 2.500').value, 3500);
});
test('rechaza división por cero, expresiones largas y código dinámico', () => {
  assert.equal(C.evaluateExpression('5/0'), null);
  assert.equal(C.evaluateExpression('1+alert(1)'), null);
  assert.equal(C.evaluateExpression('1'.repeat(81)), null);
});
test('parsea temporizadores numéricos, escritos y de media hora', () => {
  assert.deepEqual(C.parseTimer('temporizador de cinco minutos'), {seconds:300,label:'5 minutos'});
  assert.deepEqual(C.parseTimer('poneme una alarma en 30 segundos'), {seconds:30,label:'30 segundos'});
  assert.deepEqual(C.parseTimer('media hora, recordame'), {seconds:1800,label:'30 minutos'});
});
test('temporizadores compuestos, singular/plural y límites', () => {
  assert.deepEqual(C.parseTimer('temporizador de 1 minuto'), {seconds:60,label:'1 minuto'});
  assert.deepEqual(C.parseTimer('temporizador de 1 hora 30 minutos'), {seconds:5400,label:'1 hora y 30 minutos'});
  assert.deepEqual(C.parseTimer('poneme una alarma en una hora y media'), {seconds:5400,label:'1 hora y 30 minutos'});
  assert.deepEqual(C.parseTimer('recordame en 25 minutos y 10 segundos'), {seconds:1510,label:'25 minutos y 10 segundos'});
  assert.equal(C.parseTimer('en 5 minutos'), null, 'No debe crear un temporizador sin una orden de temporizador.');
});
test('reconoce variantes de alarma y normaliza duraciones compuestas', () => {
  assert.deepEqual(C.parseTimer('pon una alarma en 5 minutos'), {seconds:300,label:'5 minutos'});
  assert.deepEqual(C.parseTimer('temporizador de 1 minuto y 90 segundos'), {seconds:150,label:'2 minutos y 30 segundos'});
});
test('rechaza temporizadores negativos o superiores a 24 horas', () => {
  assert.equal(C.parseTimer('temporizador de 25 horas'), null);
  assert.equal(C.parseTimer('temporizador de -5 minutos'), null);
});
test('lista y cancela temporizadores por comando', () => {
  assert.deepEqual(C.parseTimerCommand('mis temporizadores'), {type:'list'});
  assert.deepEqual(C.parseTimerCommand('cancelá todos los temporizadores'), {type:'cancel'});
});
test('parsea altas, listas, completar, eliminar y limpieza de tareas', () => {
  assert.deepEqual(C.parseTask('agregá tarea comprar pan'), {type:'add',text:'comprar pan'});
  assert.deepEqual(C.parseTask('tarea: llamar al taller'), {type:'add',text:'llamar al taller'});
  assert.deepEqual(C.parseTask('mis tareas'), {type:'list'});
  assert.deepEqual(C.parseTask('completá la tarea 2'), {type:'done',index:2});
  assert.deepEqual(C.parseTask('eliminá la tarea 1'), {type:'delete',index:1});
  assert.deepEqual(C.parseTask('borra todas las tareas completadas'), {type:'clearDone'});
});
test('construye payload sin errores ni mensajes fuera de los últimos 12', () => {
  const messages = Array.from({length:15}, (_,i)=>({role:i%2?'assistant':'user',text:`m${i}`}));
  messages.push({role:'assistant',text:'falló',error:true});
  const payload = C.buildGroqPayload(messages, {style:'Directo',maxMessages:12});
  assert.equal(payload.messages.length,12);
  assert.match(payload.messages.at(-1).content, /español argentino/);
});

test('adjunta recuerdos pertinentes automáticamente y filtra datos sensibles', () => {
  const payload = C.buildGroqPayload(
    [{role:'user', text:'Quiero seguir con JARVIS'}],
    {memories:[
      {text:'Mi proyecto es JARVIS Verde', category:'Proyectos'},
      {text:'Mi contraseña es abc123', category:'General'}
    ]}
  );
  assert.ok(payload.memory.includes('Mi proyecto es JARVIS Verde'));
  assert.equal(payload.memory.includes('Mi contraseña es abc123'), false);
});
test('permite desactivar el contexto de memoria explícitamente en el payload', () => {
  const payload = C.buildGroqPayload(
    [{role:'user', text:'JARVIS'}],
    {memories:[{text:'Mi proyecto es JARVIS Verde'}], shareMemory:false}
  );
  assert.deepEqual(payload.memory, []);
});
test('genera una transcripción de chat con nombres', () => {
  const txt=C.transcript([{role:'user',text:'Hola',at:'2026-12-06T10:00:00Z'}],{name:'Lolo',assistantName:'JARVIS',exportedAt:'2026-12-06T10:00:00Z'});
  assert.match(txt,/Lolo:|Lolo/); assert.match(txt,/Hola/);
});

console.log(`\n${passed} pruebas de núcleo aprobadas.`);
