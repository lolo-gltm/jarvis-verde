(() => {
  'use strict';
  const CORE = window.JarvisCore;
  if (!CORE) throw new Error('No se cargó el núcleo de JARVIS.');
  const STORE_KEY = 'lolo-jarvis-next-v2';
  const LEGACY_STORE_KEY = 'lolo-jarvis-next-v1';
  const ONBOARDING_KEY = 'lolo-jarvis-onboarding-v2';
  const $ = (id) => document.getElementById(id);
  const brandSplash = $('brandSplash');
  if (brandSplash) {
    window.setTimeout(() => {
      brandSplash.classList.add('hide');
      window.setTimeout(() => brandSplash.remove(), 650);
    }, 1750);
  }
  function restoreReadyStatus(){
    if(document.body.classList.contains('thinking')||document.body.classList.contains('speaking')||document.body.classList.contains('listening'))return;
    const status=$('statusPill'); if(!status)return;
    if(wakeEnabled)status.textContent=`● ESPERANDO “${String(state.wakePhrase||'JARVIS').toUpperCase()}”`;
    else if(nativeGroqConfigured)status.textContent='● GROQ ACTIVO';
    else if(window.JarvisNative&&typeof window.JarvisNative.askGroq==='function')status.textContent='● CONFIGURAR GROQ';
    else status.textContent='● SISTEMA LISTO';
  }
  function setListening(on){
    const active=!!on;
    const b=$('micBtn'); if(b) b.classList.toggle('listening', active);
    document.body.classList.toggle('listening', active);
    if(active)document.body.classList.remove('thinking','speaking');
    const lab=$('listenLabel'); if(lab) lab.textContent = active ? 'ESCUCHANDO TU VOZ…' : 'SISTEMA EN ESPERA';
    const readout=$('orbReadout'); if(readout && active) readout.textContent='TE ESTOY ESCUCHANDO';
    if(active){const status=$('statusPill');if(status)status.textContent='● ESCUCHANDO';}
    else restoreReadyStatus();
  }
  function clockLeft(sec){sec=Math.max(0,Math.ceil(sec));return `${String(Math.floor(sec/60)).padStart(2,'0')}:${String(sec%60).padStart(2,'0')}`;}
  const WORD_NUM={un:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12,quince:15,veinte:20,treinta:30,cuarenta:40,cincuenta:50};
  function amountOf(token){if(Object.prototype.hasOwnProperty.call(WORD_NUM,token))return WORD_NUM[token];const v=Number(token);return Number.isFinite(v)?v:NaN;}
  function tryTimer(n){const parsed=CORE.parseTimer(n);if(!parsed)return false;addTimer(parsed.seconds,parsed.label);return true;}
  const nowISO = () => new Date().toISOString();
  function localDayKey(date=new Date()){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;}
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
  const escapeHTML = (s) => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ROUTINE_PROFILES = {
    normal:{label:'Normal',voice:true,style:'Profesional',reduceMotion:false,driving:false},
    workshop:{label:'Taller',voice:true,style:'Directo',reduceMotion:true,driving:false},
    study:{label:'Estudio',voice:false,style:'Directo',reduceMotion:true,driving:false},
    night:{label:'Noche',voice:false,style:'Cercano',reduceMotion:true,driving:false},
    driving:{label:'Conducción',voice:true,style:'Directo',reduceMotion:true,driving:true},
    focus:{label:'Concentración',voice:false,style:'Profesional',reduceMotion:true,driving:false}
  };
  const defaultRoutines = () => [
    {id:'routine-normal',name:'Normal',profile:'normal',custom:false},
    {id:'routine-workshop',name:'Taller',profile:'workshop',custom:false},
    {id:'routine-study',name:'Estudio',profile:'study',custom:false},
    {id:'routine-night',name:'Noche',profile:'night',custom:false},
    {id:'routine-driving',name:'Conducción',profile:'driving',custom:false},
    {id:'routine-focus',name:'Concentración',profile:'focus',custom:false}
  ];
  function memoryTagsFor(text,category){
    const tags=[String(category||'General').toLowerCase()];
    const terms=normalize(text).split(/[^a-z0-9áéíóúñ]+/).filter(w=>w.length>=5&&!['sobre','porque','cuando','tengo','quiero','para','desde','hasta','seria','serian','hacer','tambien','estoy','estaba'].includes(w));
    for(const term of terms){if(!tags.includes(term))tags.push(term);if(tags.length>=5)break;}
    return tags;
  }
  const initial = () => ({
    messages:[{id:uid(),role:'assistant',text:'Soy JARVIS. Estoy listo para ayudarte. Decime tu orden usando el micrófono.',at:nowISO()}],
    groqModel:'openai/gpt-oss-120b',
    memories:[], timers:[], tasks:[], routines:defaultRoutines(), activeRoutine:'routine-normal', previousRoutine:'', drivingMode:false, agentLastPlan:'', actionLog:[], focusDay:localDayKey(), focusSessions:0, responseBudget:'normal',
    voice:true, aiEnabled:false, guestName:'Huésped', assistantStyle:'Profesional', voiceRate:1, wakePhrase:'jarvis', wakeOnStart:false, largeText:false, reduceMotion:false, onboardingComplete:false
  });
  let needsSecureMigration=false, secureStateError='';
  function loadInitialState(){
    const nativeStorage=!!(window.JarvisNative&&typeof window.JarvisNative.loadAppState==='function');
    if(nativeStorage){
      try{
        const secured=window.JarvisNative.loadAppState();
        if(secured&& !String(secured).startsWith('ERROR:')){
          const parsed=JSON.parse(secured);
          if(parsed&&typeof parsed==='object'){
            if(typeof parsed.onboardingComplete!=='boolean')parsed.onboardingComplete=localStorage.getItem(ONBOARDING_KEY)==='complete';
            localStorage.removeItem(STORE_KEY);localStorage.removeItem(LEGACY_STORE_KEY);localStorage.removeItem(ONBOARDING_KEY);
            return parsed;
          }
        }else if(String(secured).startsWith('ERROR:'))secureStateError=String(secured).slice(6,220);
      }catch(e){secureStateError='No pude abrir la memoria cifrada. Voy a intentar recuperar los datos anteriores.';}
    }
    try{
      const raw=localStorage.getItem(STORE_KEY)||localStorage.getItem(LEGACY_STORE_KEY);
      const parsed=JSON.parse(raw||'null');
      if(parsed&&typeof parsed==='object'){
        if(typeof parsed.onboardingComplete!=='boolean')parsed.onboardingComplete=localStorage.getItem(ONBOARDING_KEY)==='complete';
        if(nativeStorage)needsSecureMigration=true;
        return parsed;
      }
    }catch{}
    return initial();
  }
  function sanitizeState(input){
    const raw=input&&typeof input==='object'&&!Array.isArray(input)?input:{};
    const base=initial();
    const seenIds=new Set();
    const safeId=value=>{
      let id=typeof value==='string'&&/^[A-Za-z0-9._:-]{1,80}$/.test(value)?value:uid();
      while(seenIds.has(id))id=uid();
      seenIds.add(id);return id;
    };
    const validDate=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))?value:nowISO();
    const now=Date.now();
    return {
      messages:(Array.isArray(raw.messages)?raw.messages:base.messages).filter(m=>m&&typeof m==='object'&&(m.role==='user'||m.role==='assistant')&&typeof m.text==='string'&&m.text.trim()).map(m=>({id:safeId(m.id),role:m.role,text:m.text.slice(0,CORE.MAX_INPUT||2000),at:validDate(m.at),...(m.error?{error:true}:{}),...(m.retryable?{retryable:true}:{})})).slice(-100),
      memories:(Array.isArray(raw.memories)?raw.memories:[]).filter(m=>m&&typeof m==='object'&&typeof m.text==='string'&&m.text.trim().length>=3).map(m=>({id:safeId(m.id),text:m.text.trim().slice(0,CORE.MAX_MEMORY_TEXT||300),category:typeof m.category==='string'?m.category.slice(0,32):CORE.classifyMemory(m.text),createdAt:validDate(m.createdAt),updatedAt:validDate(m.updatedAt||m.createdAt),tags:(Array.isArray(m.tags)?m.tags:memoryTagsFor(m.text,m.category)).filter(t=>typeof t==='string'&&t.trim()).slice(0,8).map(t=>t.slice(0,32)),linkedIds:(Array.isArray(m.linkedIds)?m.linkedIds:[]).filter(id=>typeof id==='string').slice(0,20),pinned:!!m.pinned})).slice(0,80),
      timers:(Array.isArray(raw.timers)?raw.timers:[]).filter(t=>t&&typeof t==='object'&&Number.isFinite(Number(t.endAt))&&Number(t.endAt)>0&&Number(t.endAt)<=now+86400000&&typeof t.label==='string'&&t.label.trim()).map(t=>({id:safeId(t.id),label:t.label.trim().slice(0,60),endAt:Number(t.endAt),createdAt:Number.isFinite(Number(t.createdAt))?Number(t.createdAt):now,kind:['focus','break'].includes(t.kind)?t.kind:'general',done:!!t.done,cancelled:!!t.cancelled})).filter(t=>!t.cancelled).slice(-30),
      tasks:(Array.isArray(raw.tasks)?raw.tasks:[]).filter(t=>t&&typeof t==='object'&&typeof t.text==='string'&&t.text.trim()).map(t=>({id:safeId(t.id),text:t.text.trim().slice(0,CORE.MAX_TASK_TEXT||160),done:!!t.done,createdAt:validDate(t.createdAt),doneAt:t.doneAt?validDate(t.doneAt):null,priority:['high','normal','low'].includes(t.priority)?t.priority:'normal',dueDate:typeof t.dueDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(t.dueDate)&&Number.isFinite(Date.parse(t.dueDate+'T12:00:00'))&&localDayKey(new Date(t.dueDate+'T12:00:00'))===t.dueDate?t.dueDate:''})).slice(0,CORE.MAX_TASKS||100),
      voice:typeof raw.voice==='boolean'?raw.voice:true,
      aiEnabled:!!raw.aiEnabled,
      groqModel:typeof raw.groqModel==='string'&&raw.groqModel.trim().length>=3&&raw.groqModel.trim().length<=120&&/^[A-Za-z0-9][A-Za-z0-9._:/@+\-]+$/.test(raw.groqModel.trim())?raw.groqModel.trim():'openai/gpt-oss-120b',
      guestName:typeof raw.guestName==='string'?raw.guestName.trim().slice(0,28)||'Huésped':'Huésped',
      assistantStyle:['Profesional','Cercano','Directo'].includes(raw.assistantStyle)?raw.assistantStyle:'Profesional',
      voiceRate:Number.isFinite(Number(raw.voiceRate))?Math.min(1.25,Math.max(.75,Number(raw.voiceRate))):1,
      wakePhrase:typeof raw.wakePhrase==='string'&&raw.wakePhrase.trim().length>=2&&raw.wakePhrase.trim().length<=24&&/^[a-zA-ZáéíóúÁÉÍÓÚñÑ ]+$/.test(raw.wakePhrase.trim())?normalize(raw.wakePhrase.trim()):'jarvis',
      wakeOnStart:!!raw.wakeOnStart,
      largeText:!!raw.largeText,
      reduceMotion:!!raw.reduceMotion,
      routines:(Array.isArray(raw.routines)?raw.routines:defaultRoutines()).filter(r=>r&&typeof r==='object'&&typeof r.name==='string'&&r.name.trim()&&Object.prototype.hasOwnProperty.call(ROUTINE_PROFILES,r.profile)).slice(0,12).map((r,i)=>({id:safeId(r.id||`routine-${i}`),name:r.name.trim().slice(0,24),profile:r.profile,custom:!!r.custom})),
      activeRoutine:typeof raw.activeRoutine==='string'?raw.activeRoutine.slice(0,80):'routine-normal',
      previousRoutine:typeof raw.previousRoutine==='string'?raw.previousRoutine.slice(0,80):'',
      drivingMode:!!raw.drivingMode,
      agentLastPlan:typeof raw.agentLastPlan==='string'?raw.agentLastPlan.slice(0,12000):'',
      actionLog:Array.isArray(raw.actionLog)?raw.actionLog.slice(-100).filter(e=>e&&typeof e==='object').map(e=>({at:String(e.at||'').slice(0,40),tool:String(e.tool||'').slice(0,32),risk:String(e.risk||'').slice(0,8),status:String(e.status||'').slice(0,16),detail:String(e.detail||'').slice(0,160)})):[],
      focusDay:typeof raw.focusDay==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(raw.focusDay)?raw.focusDay:localDayKey(),
      focusSessions:Number.isInteger(raw.focusSessions)?Math.max(0,Math.min(1000,raw.focusSessions)):0,
      responseBudget:['concise','normal','detailed'].includes(raw.responseBudget)?raw.responseBudget:'normal',
      onboardingComplete:typeof raw.onboardingComplete==='boolean'?raw.onboardingComplete:localStorage.getItem(ONBOARDING_KEY)==='complete'
    };
  }
  let state=sanitizeState(loadInitialState());
  if(!state.routines.length)state.routines=defaultRoutines();
  if(!state.routines.some(r=>r.id===state.activeRoutine))state.activeRoutine='';
  if(!state.routines.some(r=>r.id===state.previousRoutine))state.previousRoutine='';
  let pendingInstall=null, recognition=null, listening=false, pendingAction=null, manualTries=0, pendingMicRetry=false;
  let memoryFilter='Todas';
  let taskFilter='all';
  let recognitionMode='manual', wakeEnabled=false, nativeWake=false, nativeWakePending=false, nativeDictationActive=false, nativeDictationPending=false, wakeAwaitingCommand=false, wakeRestartTimer=null, wakeRestartDelay=900, lastSpeechAt=0, nativeAISequence=0;
  const nativeAIPending = new Map();

  function persist(){
    state.messages=state.messages.slice(-100);
    state.memories=state.memories.slice(-80);
    state.timers=state.timers.filter(t=>!t.cancelled).slice(-30);
    state.tasks=state.tasks.slice(0, CORE.MAX_TASKS || 100);
    const serialized=JSON.stringify(state);
    if(window.JarvisNative&&typeof window.JarvisNative.saveAppState==='function'){
      try{
        const result=window.JarvisNative.saveAppState(serialized);
        if(result==='OK'){
          localStorage.removeItem(STORE_KEY);localStorage.removeItem(LEGACY_STORE_KEY);localStorage.removeItem(ONBOARDING_KEY);
          needsSecureMigration=false;secureStateError='';return true;
        }
        showToast(String(result).replace(/^ERROR:/,'')||'No se pudieron cifrar los datos de JARVIS.');
        return false;
      }catch(error){
        showToast('No se pudieron guardar los datos cifrados de JARVIS: '+String(error?.message||'error nativo'));
        return false;
      }
    }
    try { localStorage.setItem(STORE_KEY, serialized); return true; }
    catch { showToast('No hay espacio disponible para guardar los datos. Exportá o borrá elementos.'); return false; }
  }
  function addMessage(role,text,options={}){state.messages.push({id:uid(),role,text:String(text),at:nowISO(),...(options.error?{error:true}:{}),...(options.retryable?{retryable:true}:{})});persist();renderChat();}
  function showToast(msg,action=null){const old=$('toast');if(old)old.remove();const d=document.createElement('div');d.id='toast';d.className='toast'+(/no (se )?(pudo|puede)|error|falta/i.test(String(msg))?' m-bad':'');d.setAttribute('role','status');d.setAttribute('aria-live','polite');const label=document.createElement('span');label.textContent=msg;d.append(label);if(action&&typeof action.run==='function'){d.classList.add('actionable');const button=document.createElement('button');button.type='button';button.className='toast-action';button.textContent=String(action.label||'Deshacer');button.addEventListener('click',()=>{d.remove();action.run();});d.append(button);}document.body.append(d);setTimeout(()=>d.remove(),5000);}
  function formatTime(iso){return new Date(iso).toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit'});}
  function renderChat(){
    const box=$('chatLog');if(!box)return;box.textContent='';
    const q=normalize($('chatSearch')?.value||'');
    const visible=state.messages.filter(m=>!q||normalize(`${m.role} ${m.text}`).includes(q));
    for(const m of visible){
      const row=document.createElement('div');row.className=`message ${m.role==='user'?'user':''}`;
      const avatar=document.createElement('div');avatar.className='avatar';avatar.textContent=m.role==='user'?'L':'J';
      const content=document.createElement('div');content.className='bubble';content.textContent=m.text;
      if(m.error)row.classList.add('error');
      const time=document.createElement('span');time.className='msg-time';time.textContent=formatTime(m.at);
      content.append(time);
      const tools=document.createElement('div');tools.className='message-tools';
      const copy=document.createElement('button');copy.type='button';copy.textContent='Copiar';copy.setAttribute('aria-label','Copiar mensaje');copy.addEventListener('click',()=>copyTextToClipboard(m.text));tools.append(copy);
      if(m.role==='assistant'&&!m.error){const read=document.createElement('button');read.type='button';read.textContent='Leer';read.setAttribute('aria-label','Leer mensaje en voz alta');read.addEventListener('click',()=>speak(m.text));tools.append(read);}
      if(m.error&&m.retryable){const retry=document.createElement('button');retry.type='button';retry.textContent='Reintentar';retry.setAttribute('aria-label','Reintentar respuesta de Groq');retry.addEventListener('click',()=>retryAI(m.id));tools.append(retry);}
      row.append(avatar,content,tools);box.append(row);
    }
    box.scrollTop=box.scrollHeight;$('chatCount').textContent=q?`${visible.length} / ${state.messages.length} mensajes`:`${state.messages.length} mensajes`;
    const readout=$('orbReadout');if(readout&&!document.body.classList.contains('listening')&&!document.body.classList.contains('thinking')){const last=state.messages[state.messages.length-1];if(last&&last.role==='assistant'){const snippet=String(last.text).replace(/\s+/g,' ').trim();readout.textContent=snippet.length>150?snippet.slice(0,147)+'…':snippet;}}
  }
  const tokens=CORE.tokens;
  const memoryCategory=CORE.classifyMemory;
  function addMemory(text){
    const result=CORE.upsertMemory(state.memories,text,uid,nowISO());if(!result.ok)return false;
    const previous=state.memories;
    state.memories=result.items.map(m=>({...m,tags:Array.isArray(m.tags)&&m.tags.length?m.tags:memoryTagsFor(m.text,m.category),linkedIds:Array.isArray(m.linkedIds)?m.linkedIds:[],pinned:!!m.pinned}));
    if(!persist()){state.memories=previous;renderMemory($('memorySearch')?.value||'');return false;}
    renderMemory($('memorySearch')?.value||'');return true;
  }
  function rememberAutomatically(text){
    const candidate=CORE.extractAutomaticMemory(text);
    if(!candidate)return false;
    const key=normalize(candidate);
    if(state.memories.some(m=>normalize(m.text)===key))return false;
    return addMemory(candidate);
  }
  function rankMemories(query,limit=6){return CORE.rankMemories(state.memories,query,limit);}
  function renderMemory(filter=''){
    const box=$('memoryList');if(!box)return;box.textContent='';
    $('memoryCount').textContent=state.memories.length;
    const subcount=$('memorySubcount');if(subcount)subcount.textContent=`${state.memories.length} recuerdos`;
    const f=normalize(filter);
    const items=state.memories
      .filter(m=>(memoryFilter==='Todas'||(m.category||memoryCategory(m.text))===memoryFilter)&&(!f||normalize(`${m.text} ${m.category||''} ${(m.tags||[]).join(' ')}`).includes(f)))
      .sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')));
    document.querySelectorAll('#memoryFilters [data-filter]').forEach(b=>{
      const active=b.dataset.filter===memoryFilter;
      b.classList.toggle('active',active);
      b.setAttribute('aria-pressed',String(active));
    });
    if(!items.length){
      const e=document.createElement('div');e.className='empty';
      e.textContent=state.memories.length
        ?'No encontré recuerdos con esa búsqueda.'
        :'Todavía no detecté datos duraderos. Seguí conversando normalmente; JARVIS guardará preferencias y detalles útiles cuando aparezcan.';
      box.append(e);return;
    }
    items.forEach(m=>{
      const row=document.createElement('div');row.className='memory-row';
      const wrap=document.createElement('div');wrap.style.minWidth='0';wrap.style.flex='1';
      const value=document.createElement('span');value.textContent=m.text;
      const meta=document.createElement('small');meta.className='memory-meta';
      meta.textContent=`${m.category||memoryCategory(m.text)} · ${new Date(m.updatedAt||m.createdAt||Date.now()).toLocaleDateString('es-AR')}`;
      const flags=document.createElement('div');flags.className='memory-flags';
      (m.tags||memoryTagsFor(m.text,m.category)).slice(0,4).forEach(tag=>{
        const chip=document.createElement('span');chip.textContent=tag;flags.append(chip);
      });
      wrap.append(value,meta,flags);
      const del=document.createElement('button');del.type='button';del.className='memory-delete';
      del.setAttribute('aria-label','Eliminar recuerdo');del.textContent='×';
      del.onclick=()=>{
        const previous=state.memories.map(item=>({...item,linkedIds:[...(item.linkedIds||[])]}));
        const index=state.memories.findIndex(item=>item.id===m.id);if(index<0)return;
        const removed=state.memories.splice(index,1)[0];
        const linked=state.memories.map(item=>({id:item.id,linkedIds:[...(item.linkedIds||[])]}))
          .filter(item=>item.linkedIds.includes(m.id));
        state.memories.forEach(item=>{item.linkedIds=(item.linkedIds||[]).filter(id=>id!==m.id);});
        if(!persist()){state.memories=previous;renderMemory($('memorySearch')?.value||'');return;}
        renderMemory($('memorySearch')?.value||'');
        showToast('Recuerdo eliminado.',{label:'Deshacer',run:()=>{
          const beforeUndo=state.memories.map(item=>({...item,linkedIds:[...(item.linkedIds||[])]}));
          state.memories.splice(Math.min(index,state.memories.length),0,removed);
          linked.forEach(saved=>{
            const item=state.memories.find(x=>x.id===saved.id);
            if(item)item.linkedIds=saved.linkedIds;
          });
          if(!persist()){state.memories=beforeUndo;renderMemory($('memorySearch')?.value||'');return;}
          renderMemory($('memorySearch')?.value||'');
        }});
      };
      row.append(wrap,del);box.append(row);
    });
  }

  // ---------- tareas: integración de JARVIS-pro en el motor nativo v1.4 ----------
  function validDateOnly(value){
    const text=String(value||'');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(text))return '';
    const date=new Date(`${text}T12:00:00`);
    return Number.isFinite(date.getTime())&&localDayKey(date)===text?text:'';
  }
  function addTask(text,options={}){
    const clean=String(text||'').trim().slice(0,CORE.MAX_TASK_TEXT||160);
    if(!clean)return false;
    if(state.tasks.length >= (CORE.MAX_TASKS||100)){showToast('Llegaste al límite de tareas. Eliminá algunas para agregar otras.');return false;}
    const priority=['high','normal','low'].includes(options.priority)?options.priority:'normal';
    const dueDate=validDateOnly(options.dueDate);
    const task={id:uid(),text:clean,done:false,createdAt:nowISO(),doneAt:null,priority,dueDate};
    state.tasks.push(task);
    if(!persist()){state.tasks=state.tasks.filter(item=>item.id!==task.id);renderTasks();return false;}
    renderTasks();return true;
  }
  function removeTask(index){
    if(!Number.isInteger(index)||index<0||index>=state.tasks.length)return false;
    const removed=state.tasks.splice(index,1)[0];persist();renderTasks();
    showToast('Tarea eliminada.',{label:'Deshacer',run:()=>{state.tasks.splice(Math.min(index,state.tasks.length),0,removed);persist();renderTasks();}});
    return true;
  }
  function localDateKey(date=new Date()){return localDayKey(date);}
  function taskDueLabel(task){
    if(!task.dueDate)return 'Sin fecha límite';
    const today=localDateKey();
    if(task.dueDate<today)return `Vencida · ${new Date(`${task.dueDate}T12:00:00`).toLocaleDateString('es-AR')}`;
    if(task.dueDate===today)return 'Vence hoy';
    return `Vence ${new Date(`${task.dueDate}T12:00:00`).toLocaleDateString('es-AR',{day:'2-digit',month:'short'})}`;
  }
  function renderTasks(){
    const list=$('taskList');if(!list)return;
    const pending=state.tasks.filter(t=>!t.done).length,done=state.tasks.length-pending;
    const overdue=state.tasks.filter(t=>!t.done&&t.dueDate&&t.dueDate<localDateKey()).length;
    const counter=$('taskCounter');if(counter)counter.textContent=`${pending} pendientes · ${done} completadas${overdue?` · ${overdue} vencidas`:''}`;
    list.textContent='';
    const query=normalize($('taskSearch')?.value||'');
    const shown=state.tasks.map((task,index)=>({task,index})).filter(({task})=>{
      if(taskFilter==='pending'&&task.done)return false;
      if(taskFilter==='done'&&!task.done)return false;
      if(taskFilter==='today'&&(task.done||task.dueDate!==localDateKey()))return false;
      return !query||normalize(`${task.text} ${task.priority} ${taskDueLabel(task)}`).includes(query);
    });
    document.querySelectorAll('#taskFilters [data-task-filter]').forEach(button=>{
      const active=button.dataset.taskFilter===taskFilter;
      button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));
    });
    if(!shown.length){const empty=document.createElement('div');empty.className='empty';empty.textContent=state.tasks.length?'No hay tareas para este filtro.':'Todavía no hay tareas. Agregá una o decí “agregá tarea…”.';list.append(empty);return;}
    shown.forEach(({task,index})=>{
      const row=document.createElement('div');row.className=`task-item${task.done?' done':''}${!task.done&&task.dueDate&&task.dueDate<localDateKey()?' overdue':''}`;
      const check=document.createElement('button');check.type='button';check.className='task-check';check.setAttribute('role','checkbox');check.setAttribute('aria-checked',String(!!task.done));check.setAttribute('aria-label',`${task.done?'Reabrir':'Completar'} tarea ${index+1}`);check.textContent=task.done?'✓':'';
      check.addEventListener('click',()=>{task.done=!task.done;task.doneAt=task.done?nowISO():null;persist();renderTasks();renderDashboard();});
      const content=document.createElement('div');content.className='task-content';
      const text=document.createElement('div');text.className='task-text';text.textContent=`${index+1}. ${task.text}`;
      const meta=document.createElement('div');meta.className='task-meta';
      const priority=document.createElement('span');priority.className=`task-priority ${task.priority||'normal'}`;priority.textContent=task.priority==='high'?'PRIORIDAD ALTA':task.priority==='low'?'PRIORIDAD BAJA':'NORMAL';
      const due=document.createElement('span');due.className='task-due';due.textContent=taskDueLabel(task);
      meta.append(priority,due);content.append(text,meta);
      const del=document.createElement('button');del.type='button';del.className='task-delete';del.setAttribute('aria-label',`Eliminar tarea ${index+1}`);del.textContent='×';
      del.addEventListener('click',()=>removeTask(index));
      row.append(check,content,del);list.append(row);
    });
  }
  function applyTaskCommand(command){
    if(!command)return false;
    if(command.type==='add'){
      if(addTask(command.text))addMessage('assistant',`Listo. Agregué la tarea: “${command.text}”.`);
      else addMessage('assistant','No pude agregar la tarea. Revisá que no esté vacía o quitá algunas completadas.');
      return true;
    }
    if(command.type==='list'){
      const pending=state.tasks.map((t,i)=>({t,i})).filter(x=>!x.t.done);
      const summary=pending.length?`Tus tareas pendientes:\n${pending.map(x=>`${x.i+1}. ${x.t.text}`).join('\n')}`:(state.tasks.length?'No tenés tareas pendientes. ¡Buen trabajo!':'No tenés tareas todavía.');
      addMessage('assistant',summary);goView('tasks');return true;
    }
    if(command.type==='done'||command.type==='delete'){
      const index=Number(command.index)-1;const task=state.tasks[index];
      if(!Number.isInteger(index)||index<0||!task){addMessage('assistant',`No existe la tarea ${command.index}. Decí “mis tareas” para ver la lista.`);return true;}
      if(command.type==='done'){
        task.done=!task.done;task.doneAt=task.done?nowISO():null;persist();renderTasks();
        addMessage('assistant',`Tarea ${command.index} marcada como ${task.done?'hecha':'pendiente'}: “${task.text}”.`);
      }else{
        removeTask(index);addMessage('assistant',`Eliminé la tarea: “${task.text}”.`);
      }
      return true;
    }
    if(command.type==='clearDone'){
      const count=state.tasks.filter(t=>t.done).length;
      if(!count){addMessage('assistant','No hay tareas completadas.');return true;}
      if(!confirm(`¿Quitar ${count} tarea(s) completada(s)?`)){addMessage('assistant','No eliminé las tareas.');return true;}
      state.tasks=state.tasks.filter(t=>!t.done);persist();renderTasks();addMessage('assistant',`Quité ${count} tarea(s) completada(s).`);return true;
    }
    return false;
  }
  function renderTimers(){const box=$('timerList');box.textContent='';const panel=$('timerPanel');const active=state.timers.filter(t=>!t.done&&!t.cancelled);if(!active.length){if(panel)panel.style.display='none';return;}if(panel)panel.style.display='block';active.forEach(t=>{const row=document.createElement('div');row.className='timer';const left=document.createElement('div');const b=document.createElement('b');b.textContent=t.label;const sm=document.createElement('small');sm.textContent='Aviso con JARVIS abierto';left.append(b,sm);const right=document.createElement('div');right.style.display='flex';right.style.alignItems='center';const tm=document.createElement('time');tm.id=`timer-${t.id}`;tm.textContent=clockLeft(remaining(t));const x=document.createElement('button');x.className='mini-btn';x.textContent='×';x.setAttribute('aria-label','Cancelar temporizador');x.onclick=()=>{t.cancelled=true;persist();renderTimers();};right.append(tm,x);row.append(left,right);box.append(row);});}
  function remaining(t){return Math.max(0,Math.ceil((t.endAt-Date.now())/1000));}
  function checkTimers(){let changed=false;for(const t of state.timers){if(!t.done&&!t.cancelled&&t.endAt<=Date.now()){t.done=true;changed=true;fireTimer(t);}}if(changed){persist();renderTimers();}else{for(const t of state.timers){if(!t.done&&!t.cancelled){const el=$(`timer-${t.id}`);if(el){const r=remaining(t);el.textContent=clockLeft(r);}}}}}
  function fireTimer(t){
    if(t.kind==='focus'){
      const today=localDateKey();
      if(state.focusDay!==today){state.focusDay=today;state.focusSessions=0;}
      state.focusSessions=Math.min(1000,(Number(state.focusSessions)||0)+1);
      renderDashboard();
    }
    addMessage('assistant',`Terminó el temporizador: ${t.label}.`);
    try{const Ctx=window.AudioContext||window.webkitAudioContext;if(Ctx){const ctx=new Ctx();const osc=ctx.createOscillator(),gain=ctx.createGain();osc.connect(gain);gain.connect(ctx.destination);osc.frequency.value=880;gain.gain.value=.06;osc.start();osc.stop(ctx.currentTime+.6);}}catch{}
    if('Notification' in window && Notification.permission==='granted'){try{new Notification('JARVIS',{body:`Terminó: ${t.label}`,icon:'icons/jarvis-192.png'});}catch{}}
    speak(`Terminó el temporizador: ${t.label}`);
  }
  async function askNotification(){if(!('Notification' in window)||Notification.permission!=='default')return;try{await Notification.requestPermission();}catch{}}
  function addTimer(seconds,label,kind='general'){if(!Number.isFinite(seconds)||seconds<1||seconds>86400){addMessage('assistant','Puedo crear temporizadores entre 1 segundo y 24 horas.');return;}if(state.timers.filter(t=>!t.done&&!t.cancelled).length>=30){addMessage('assistant','Ya hay 30 temporizadores activos. Cancelá alguno antes de crear otro.');return;}const t={id:uid(),label,endAt:Date.now()+seconds*1000,createdAt:Date.now(),kind:['focus','break'].includes(kind)?kind:'general',done:false,cancelled:false};state.timers.push(t);persist();renderTimers();askNotification();addMessage('assistant',`Listo. Inicié un temporizador de ${label}. Mantené JARVIS abierto: todavía falta integrar una alarma Android confiable para cuando la app se cierre o quede suspendida.`);}
  function setPendingAction(label,url,description){
    let safe;try{safe=new URL(url,location.href);}catch{showToast('Destino inválido.');return;}
    if(!CORE.isAllowedActionUrl(safe.href)){showToast('Destino no permitido.');return;}
    pendingAction={label,url:safe.href,description};renderPending();
  }
  function renderPending(){const box=$('pendingAction');box.textContent='';if(!pendingAction){box.hidden=true;return;}box.hidden=false;const card=document.createElement('div');card.className='action-card';const text=document.createElement('div');const b=document.createElement('b');b.textContent=pendingAction.label;const p=document.createElement('p');p.textContent=pendingAction.description;text.append(b,p);const open=document.createElement('a');open.href=pendingAction.url;open.target=pendingAction.url.startsWith('https:')?'_blank':'_self';open.rel='noopener noreferrer';open.textContent=pendingAction.url.startsWith('tel:')?'Abrir teléfono':pendingAction.url.startsWith('sms:')?'Abrir mensajes':'Abrir';const cancel=document.createElement('button');cancel.textContent='Cancelar';cancel.onclick=()=>{pendingAction=null;renderPending();};const actions=document.createElement('div');actions.style.display='flex';actions.style.gap='6px';actions.append(open,cancel);card.append(text,actions);box.append(card);}
  const actionMap={
    youtube:q=>setPendingAction('Buscar en YouTube',`https://www.youtube.com/results?search_query=${encodeURIComponent(q||'')}`,'Se abrirá YouTube en una pestaña nueva.'),
    google:q=>setPendingAction(q?'Buscar en Google':'Abrir Google',q?`https://www.google.com/search?q=${encodeURIComponent(q)}`:'https://www.google.com/','Se abrirá Google en una pestaña nueva.'),
    maps:q=>setPendingAction('Abrir Google Maps',`https://www.google.com/maps/search/${encodeURIComponent(q||'')}`,'Se abrirá Google Maps.'),
    whatsapp:()=>setPendingAction('Abrir WhatsApp','https://web.whatsapp.com/','Se abrirá WhatsApp Web o la aplicación si Android reconoce el enlace.'),
    gmail:()=>setPendingAction('Abrir Gmail','https://mail.google.com/','Se abrirá Gmail.'),
    spotify:q=>setPendingAction(q?'Buscar en Spotify':'Abrir Spotify',q?'https://open.spotify.com/search/'+encodeURIComponent(q):'https://open.spotify.com/','Se abrirá Spotify. Para iniciar una canción, elegí un resultado.'),
    youtubeMusic:q=>setPendingAction(q?'Buscar en YouTube Music':'Abrir YouTube Music',q?'https://music.youtube.com/search?q='+encodeURIComponent(q):'https://music.youtube.com/','Se abrirá YouTube Music. Para empezar una canción, elegí un resultado.'),
    calendar:()=>setPendingAction('Abrir Google Calendar','https://calendar.google.com/calendar/u/0/r','Se abrirá tu calendario.'),
    call:number=>{const digits=CORE.sanitizePhone(number);if(!digits){addMessage('assistant','Decime un número de teléfono válido, incluyendo el código de país.');return;}setPendingAction('Llamar a este número',`tel:${digits}`,'No se realizará la llamada hasta que confirmes y toques Abrir teléfono.');},
    sms:(number,body)=>{const digits=CORE.sanitizePhone(number);if(!digits){addMessage('assistant','Necesito un número válido con código de país para preparar el mensaje.');return;}setPendingAction('Preparar mensaje de texto',`sms:${digits}?body=${encodeURIComponent(String(body||''))}`,'Se abrirá la aplicación de mensajes con el texto preparado. No se enviará automáticamente.');}
  };
  function normalize(s){return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();}
  function runMusicProviderAction(provider, player, command, label) {
    const agent=window.JarvisAgent;
    if(!agent||typeof agent.runDirectAction!=='function'){
      addMessage('assistant','El control multimedia necesita la versión Android actualizada de JARVIS.');
      return;
    }
    agent.runDirectAction('media',{command:command,provider:provider},label).catch(()=>{
      addMessage('assistant','No pude enviar el control a '+player+'.');
    });
  }
  function readMusicProviderStatus(provider, player) {
    if(!window.JarvisNative||typeof window.JarvisNative.mediaPlaybackStatus!=='function'){
      addMessage('assistant','La lectura de la canción actual requiere la app Android de JARVIS.');
      return;
    }
    let info;
    try{info=JSON.parse(window.JarvisNative.mediaPlaybackStatus(provider));}catch{
      addMessage('assistant','No pude consultar la sesión multimedia de Android.');return;
    }
    if(info.needsAccess){
      addMessage('assistant','Para identificar la canción, activá el acceso a notificaciones de JARVIS en Ajustes de Android. Después volvé y repetí el comando.');
      return;
    }
    if(!info.available){
      addMessage('assistant','No encuentro una reproducción activa de '+player+'. Abrí esa app y empezá una canción.');
      return;
    }
    const track=[info.title,info.artist].filter(Boolean).join(' — ');
    addMessage('assistant',track?'En '+player+' está '+track+'. Estado: '+(info.state||'desconocido')+'.':player+' tiene una sesión activa, pero Android no informó el título ni el artista.');
  }
  function runYoutubeMusicAction(command, label) {
    runMusicProviderAction('youtube_music','YouTube Music',command,label);
  }
  function runSpotifyAction(command, label) {
    runMusicProviderAction('spotify','Spotify',command,label);
  }
  function readYoutubeMusicStatus() {
    readMusicProviderStatus('youtube_music','YouTube Music');
  }
  function readSpotifyStatus() {
    readMusicProviderStatus('spotify','Spotify');
  }
  function parseLocal(text){
    const raw=text.trim(),n=normalize(raw);let m;
    if(/^(?:abrir|abre|abri) (?:el )?acceso a notificaciones(?: de jarvis)?$/.test(n)){
      if(window.JarvisNative?.openNotificationAccessSettings)window.JarvisNative.openNotificationAccessSettings();
      addMessage('assistant','Abrí los ajustes de acceso a notificaciones. Activá JARVIS y después volvé a la app.');
      return true;
    }
    if(/^(?:que (?:cancion )?(?:esta )?(?:sonando|suena)|cual es la cancion|que reproduce)(?: en youtube music| en spotify)?\??$/.test(n)){
      if(n.includes('spotify'))readSpotifyStatus();else readYoutubeMusicStatus();
      return true;
    }
    // Match a folded copy of the original phrase: comparisons are accent-insensitive,
    // but the captured song query retains the user's original capitalization.
    const foldedRaw=raw.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    let ytmSearch=foldedRaw.match(/^(?:busca|buscame|buscar|pone|pon|poneme|reproduce|reproduci|reproducime|reproducir|quiero escuchar) (.+?) en youtube music$/i)
      || foldedRaw.match(/^(?:busca|buscame|buscar) en youtube music (.+)$/i);
    if(ytmSearch){
      const q=(ytmSearch[1]||ytmSearch[2]||'').trim();
      if(q){actionMap.youtubeMusic(q);addMessage('assistant','Preparé la búsqueda de “'+q+'” en YouTube Music. Abrí el resultado y tocá la canción que quieras reproducir.');}
      else{actionMap.youtubeMusic('');addMessage('assistant','Puedo abrir YouTube Music.');}
      return true;
    }
    if(/^(?:abrir|abre|abri) youtube music$/.test(n)){
      actionMap.youtubeMusic('');addMessage('assistant','Puedo abrir YouTube Music. Confirmá con Abrir.');return true;
    }
    if(n.includes('youtube music')){
      if(/\b(pausa|pausar|detene|detener|para|parar)\b/.test(n)){runYoutubeMusicAction('pause','Voy a pausar YouTube Music. Android te pedirá confirmación.');return true;}
      if(/\b(siguiente|proxima|proximo|next)\b/.test(n)){runYoutubeMusicAction('next','Voy a pasar a la siguiente canción de YouTube Music. Android te pedirá confirmación.');return true;}
      if(/\b(anterior|previa|previous)\b/.test(n)){runYoutubeMusicAction('previous','Voy a volver a la canción anterior de YouTube Music. Android te pedirá confirmación.');return true;}
      if(/\b(reanuda|reanudar|continua|continuar|reproduci|reproducir|play)\b/.test(n)){runYoutubeMusicAction('play','Voy a reanudar YouTube Music. Android te pedirá confirmación.');return true;}
    }
    let spotifySearch=foldedRaw.match(/^(?:busca|buscame|buscar|pone|pon|poneme|reproduce|reproduci|reproducime|reproducir|quiero escuchar) (.+?) en spotify$/i)
      || foldedRaw.match(/^(?:busca|buscame|buscar) en spotify (.+)$/i);
    if(spotifySearch){
      const q=(spotifySearch[1]||spotifySearch[2]||'').trim();
      if(q){actionMap.spotify(q);addMessage('assistant','Preparé la búsqueda de “'+q+'” en Spotify. Abrí el resultado y elegí la canción.');}
      else{actionMap.spotify('');addMessage('assistant','Puedo abrir Spotify.');}
      return true;
    }
    if(n.includes('spotify')){
      if(/\b(pausa|pausar|detene|detener|para|parar)\b/.test(n)){runSpotifyAction('pause','Voy a pausar Spotify. Android te pedirá confirmación.');return true;}
      if(/\b(siguiente|proxima|proximo|next)\b/.test(n)){runSpotifyAction('next','Voy a pasar a la siguiente canción de Spotify. Android te pedirá confirmación.');return true;}
      if(/\b(anterior|previa|previous)\b/.test(n)){runSpotifyAction('previous','Voy a volver a la canción anterior de Spotify. Android te pedirá confirmación.');return true;}
      if(/\b(reanuda|reanudar|continua|continuar|reproduci|reproducir|play)\b/.test(n)){runSpotifyAction('play','Voy a reanudar Spotify. Android te pedirá confirmación.');return true;}
    }
    const memoryFact=CORE.parseMemorySaveCommand(raw);if(memoryFact){
      const fact=memoryFact;
      if(fact.length>2&&addMemory(fact))addMessage('assistant',`Guardé este recuerdo en tu dispositivo: “${fact}”. Lo voy a recuperar cuando sea relevante. Podés verlo o borrarlo en Memoria.`);
      else addMessage('assistant','No pude guardar ese recuerdo en el almacenamiento local seguro. No voy a decir que quedó guardado.');
      return true;
    }
    const taskCommand=CORE.parseTask(raw);if(taskCommand&&applyTaskCommand(taskCommand))return true;
    if(n.includes('olvida todos los recuerdos')||n.includes('borra toda la memoria')){if(!confirm('¿Eliminar todos los recuerdos guardados en este teléfono?')){addMessage('assistant','No eliminé tus recuerdos.');return true;}state.memories=[];persist();renderMemory();addMessage('assistant','Listo: eliminé todos los recuerdos locales.');return true;}
    if((m=n.match(/^(?:olvida|borra|elimina) (?:el recuerdo de |el recuerdo |que )?(.+)$/))){const q=m[1].trim();const hits=rankMemories(q,10);if(hits.length===1){const removedId=hits[0].id;state.memories=state.memories.filter(x=>x.id!==removedId);state.memories.forEach(x=>x.linkedIds=(x.linkedIds||[]).filter(id=>id!==removedId));persist();renderMemory();addMessage('assistant',`Eliminé el recuerdo: “${hits[0].text}”.`);}else if(hits.length>1){addMessage('assistant','Encontré varios recuerdos parecidos. Abrí Memoria y buscá cuál querés eliminar.');}else addMessage('assistant','No encontré un recuerdo que coincida con eso.');return true;}
    if(n.includes('que recordas')||n.includes('que recuerdas')||n.includes('mostrame mi memoria')||n.includes('que sabes de mi')){const query=raw.replace(/qué|que|recordás|recuerdas|mostrame|mi|memoria|sabes|de|mí/gi,' ').trim();const hits=rankMemories(query,6);if(!hits.length){addMessage('assistant','Todavía no tengo recuerdos guardados que coincidan. Podés decir “recordá que…” para guardar uno.');}else{addMessage('assistant','Esto es lo que recuerdo'+(query?' sobre ese tema':'')+':\n'+hits.map(x=>'• '+x.text).join('\n'));}return true;}
    if(/^(?:borra|borrar|limpia|limpiar) (?:la )?(?:conversacion|chat)$/.test(n)){
      if(!confirm('¿Borrar los mensajes de esta conversación? Tus recuerdos y tareas no se modificarán.')){addMessage('assistant','No borré la conversación.');return true;}state.messages=[];persist();renderChat();addMessage('assistant','Conversación limpia. Seguimos desde cero.');showToast('Historial de conversación limpiado.');return true;
    }
    if((m=raw.match(/^(?:jarvis[, ]+)?(?:estacion[eé]|dej[eé] el auto) (?:en|a) (.+)$/i))){try{localStorage.setItem('jarvis-park',m[1].trim());}catch{}addMessage('assistant',`Anotado: tu auto está en ${m[1].trim()}.`);return true;}
    if(/^(?:donde|adonde) (?:estacione|deje el auto|esta (?:mi |el )?auto)\??$/.test(n.replace(/^¿/,''))){let spot='';try{spot=localStorage.getItem('jarvis-park')||'';}catch{}addMessage('assistant',spot?`Dejaste el auto en ${spot}.`:'Todavía no me dijiste dónde lo dejaste. Decí: “estacioné en…”.');return true;}
    const timerCommand=CORE.parseTimerCommand(raw);
    if(timerCommand?.type==='list'){
      const active=state.timers.filter(t=>!t.done&&!t.cancelled);
      addMessage('assistant',active.length?`Tenés ${active.length} temporizador(es) activo(s):\n${active.map(t=>`• ${t.label} · ${clockLeft(remaining(t))}`).join('\n')}`:'No tenés temporizadores activos.');
      return true;
    }
    if(timerCommand?.type==='cancel'){
      let count=0;state.timers.forEach(t=>{if(!t.done&&!t.cancelled){t.cancelled=true;count++;}});persist();renderTimers();
      addMessage('assistant',count?`Cancelé ${count} temporizador(es).`:'No había temporizadores activos.');return true;
    }
    if(tryTimer(n)) return true;
    const routineMatch=n.match(/^(?:(?:activa|activar|pone|pon|poneme|inicia|iniciar)\s+)?(?:la\s+)?(?:rutina|modo)\s+(.+)$/);
    if(routineMatch){
      const wanted=routineMatch[1].trim();
      const hits=state.routines.filter(r=>normalize(r.name)===wanted||normalize(r.name).includes(wanted)||wanted.includes(normalize(r.name)));
      if(hits.length===1){
        activateRoutine(hits[0].id);
        addMessage('assistant','Listo. Activé la rutina '+hits[0].name+'.');
      }else if(hits.length>1){
        addMessage('assistant','Encontré más de una rutina parecida. Decime el nombre exacto.');
      }else{
        addMessage('assistant','No encontré esa rutina. Las disponibles son: '+state.routines.map(r=>r.name).join(', ')+'.');
      }
      return true;
    }
    if(/^(?:inicia|iniciar|empeza|empezar|activa|activar)?\s*(?:pomodoro|concentracion|enfoque)$/.test(n)){startFocusTimer('focus');return true;}
    if(/^(?:pausa corta|descanso corto|descansar 5 minutos)$/.test(n)){startFocusTimer('short');return true;}
    if(/^(?:descanso largo|pausa larga|descansar 15 minutos)$/.test(n)){startFocusTimer('long');return true;}
    if(/^(?:resumen diario|resumen del dia|como viene mi dia)$/.test(n)){const summary=buildDailyBriefing();addMessage('assistant',summary);goView('dashboard');return true;}
    const calculation=CORE.parseCalculation(raw);
    if(calculation){addMessage('assistant',`El resultado es ${Number(calculation.value).toLocaleString('es-AR',{maximumFractionDigits:10})}.`);return true;}
    if(/^(?:silencio|callate|calla|basta|para de hablar|deja de hablar|no hables|detene la voz)$/.test(n)){stopSpeechOutput();addMessage('assistant','De acuerdo. Silencié la voz.');return true;}
    if(/^(?:repite|repeti|repetí|repetir|decilo de nuevo|volvelo a decir)(?: eso| la respuesta| lo ultimo)?$/.test(n)){const last=[...state.messages].reverse().find(m=>m.role==='assistant'&&!m.error);if(last){speak(last.text);}else addMessage('assistant','Todavía no tengo una respuesta para repetir.');return true;}
    if(/\btira(r)?\b.*\bmoneda\b|cara o ceca/.test(n)){const result=Math.random()<.5?'cara':'ceca';addMessage('assistant',`Salió ${result}.`);return true;}
    if(/\btira(r)?\b.*\bdado\b/.test(n)){addMessage('assistant',`Salió ${1+Math.floor(Math.random()*6)}.`);return true;}
    if(n.includes('que hora es')||n.includes('decime la hora')||n==='hora'){addMessage('assistant',`Son las ${new Date().toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit'})}.`);return true;}
    if(n.includes('que dia es')||n.includes('fecha de hoy')){addMessage('assistant',`Hoy es ${new Date().toLocaleDateString('es-AR',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}.`);return true;}
    if((m=n.match(/(?:abrir|abre|abri|poneme|pone|pon)\s+youtube(?:\s+y)?\s+(?:busca|buscar|buscame)\s+(.+)$/))||(m=n.match(/(?:busca|buscame|buscar)\s+(.+?)\s+(?:en )?youtube$/))||(m=n.match(/(?:busca|buscame|buscar)\s+en youtube\s+(.+)$/))||(m=n.match(/youtube\s+(?:sobre|de)\s+(.+)/))){const q=m[1].trim();actionMap.youtube(q);addMessage('assistant',`Preparé YouTube: “${q}”. Tocá Abrir.`);return true;}
    if((m=n.match(/(?:busca|buscame|buscar)\s+(.+?)(?:\s+en google)?$/)) && !n.includes('youtube')){const q=m[1].replace(/\s+en google$/,'');actionMap.google(q);addMessage('assistant',`Preparé una búsqueda web de “${q}”. Confirmá con el botón Abrir.`);return true;}
    if((m=n.match(/^(?:llama|llamar|llama por telefono)\s+(?:(?:a|al) )?([+0-9][0-9 +()-]{5,20})$/))){actionMap.call(m[1]);return true;}
    if((m=n.match(/^(?:manda|mandá|enviar|envia|enviá) (?:un )?(?:sms|mensaje) (?:a )?([+0-9][0-9 +()-]{5,20})\s+(.+)$/))){actionMap.sms(m[1],m[2]);return true;}
    if(/^(?:abrir|abre|abri|abrí|anda a|andá a) youtube$/.test(n)||n==='youtube'){actionMap.youtube('');addMessage('assistant','Puedo abrir YouTube. Confirmá con el botón Abrir.');return true;}
    if(/^(?:abrir|abre|abri) google$/.test(n)){actionMap.google('');addMessage('assistant','Puedo abrir Google. Confirmá con el botón Abrir.');return true;}
    if(/^(?:abrir|abre|abri|abrí) (?:google maps|maps|mapas)$/.test(n)||n==='mapas'){actionMap.maps('');addMessage('assistant','Puedo abrir Google Maps. Confirmá con el botón Abrir.');return true;}
    if(/^(?:abrir|abre|abri|abrí) whatsapp$/.test(n)){actionMap.whatsapp();addMessage('assistant','Puedo abrir WhatsApp. Confirmá con el botón Abrir.');return true;}
    if(/^(?:abrir|abre|abri|abrí) gmail$/.test(n)){actionMap.gmail();addMessage('assistant','Puedo abrir Gmail. Confirmá con el botón Abrir.');return true;}
    if(/^(?:abrir|abre|abri|abrí) spotify$/.test(n)){actionMap.spotify();addMessage('assistant','Puedo abrir Spotify. Confirmá con el botón Abrir.');return true;}
    if(/^(?:abrir|abre|abri|abrí) calendario$/.test(n)){actionMap.calendar();addMessage('assistant','Puedo abrir tu calendario. Confirmá con el botón Abrir.');return true;}
    if(n.includes('que podes hacer')||n.includes('ayuda')||n.includes('comandos')){addMessage('assistant','Puedo guardar, editar y recuperar recuerdos (“recordá que…”, “qué recordás sobre…”), crear y cancelar temporizadores, gestionar tareas (“agregá tarea…”, “mis tareas”, “completá la tarea 2”), hacer cálculos, repetir o silenciar respuestas, limpiar la conversación, tirar una moneda o un dado, escribir órdenes de texto y abrir el Panel profesional, decir la hora, buscar en Google o YouTube, abrir y controlar YouTube Music y Spotify, abrir Maps, WhatsApp, Gmail, Spotify y Calendar, preparar llamadas o SMS con confirmación, copiar o compartir la última respuesta, y revisar el estado del sistema. También puedo escuchar “Hola JARVIS” mientras la app permanece visible, iniciar sesiones Pomodoro de 25 minutos con pausas de 5 o 15 minutos y preparar un resumen diario privado de tus tareas y temporizadores. En Tareas podés asignar prioridad y fecha límite.');return true;}
    if(n.includes('panel profesional')||n==='panel'||n.includes('centro de control')){addMessage('assistant','Abrí el Panel profesional. Ahí podés ver estado, usar herramientas rápidas, exportar o importar un respaldo y abrir ajustes.');goView('dashboard');return true;}
    if(n.includes('estado del sistema')||n.includes('diagnostico')||n.includes('como esta el sistema')){const summary=describeSystemStatus();addMessage('assistant',summary);goView('dashboard');return true;}
    if(n.includes('copia la ultima')||n.includes('copiar la ultima')||n.includes('copia la respuesta')||n.includes('copiar la respuesta')){copyLastAssistantMessage();return true;}
    if(n.includes('comparti la ultima')||n.includes('compartir la ultima')||n.includes('comparti la respuesta')||n.includes('compartir la respuesta')){shareLastAssistantMessage();return true;}
    if(n.includes('exporta el respaldo')||n.includes('exportar respaldo')||n.includes('guarda un respaldo')){exportProfessionalBackup();addMessage('assistant','Exporté un respaldo local. No incluye tu clave Groq.');return true;}
    if(n.includes('abrir ajustes')||n.includes('abre los ajustes')||n.includes('abrir notificaciones')){openNativeSettings(n.includes('notificacion')?'notification':'app');addMessage('assistant','Te llevé a la pantalla correspondiente de Android para revisar permisos.');return true;}
    return false;
  }
  function nativeAsk(payload){
    return new Promise((resolve,reject)=>{
      if(!window.JarvisNative||typeof window.JarvisNative.askGroq!=='function'){reject(new Error('La conexión nativa con Groq no está disponible en esta versión.'));return;}
      const id=`jarvis-${Date.now()}-${++nativeAISequence}`;const timeout=setTimeout(()=>{nativeAIPending.delete(id);reject(new Error('Groq está tardando demasiado en responder. Revisá Internet y probá de nuevo.'));},180000);
      nativeAIPending.set(id,{resolve,reject,timeout});
      try{window.JarvisNative.askGroq(JSON.stringify({requestId:id,...payload}));}catch(e){clearTimeout(timeout);nativeAIPending.delete(id);reject(e);}
    });
  }
  window.onJarvisNativeAIResult=(id,resultJson)=>{
    const p=nativeAIPending.get(String(id));if(!p)return;clearTimeout(p.timeout);nativeAIPending.delete(String(id));
    try{const result=JSON.parse(resultJson);if(result.ok&&typeof result.text==='string')p.resolve({text:result.text});else p.reject(new Error(result.error||'Error en la IA Android.'));}catch{p.reject(new Error('Respuesta nativa inválida.'));}
  };
  async function askAI(screenImageBase64=null, mode='chat'){
    const msgs=state.messages.filter(m=>(m.role==='user'||m.role==='assistant')&&!m.error).slice(-12).map(m=>({role:m.role,content:m.text}));
    const lastUser=msgs.filter(m=>m.role==='user').slice(-1)[0]?.content||'';
    const relevantMemory=rankMemories(lastUser,8).filter(m=>!CORE.isSensitiveMemory(m.text)&&normalize(m.text)!==normalize(lastUser)).map(m=>m.text).slice(0,8);
    const latestUser=msgs.map((m,i)=>m.role==='user'?i:-1).filter(i=>i>=0).pop();
    if(latestUser!==undefined){const style=state.assistantStyle||'Profesional';const tone=style==='Cercano'?'Usá un tono cálido, natural y amigable.':style==='Directo'?'Respondé de forma breve, clara y directa.':'Usá un tono profesional, preciso y ordenado.';msgs[latestUser].content+=`\n\n[Preferencia de estilo: ${tone} Respondé en español argentino.]`;}
    const maxTokens=state.responseBudget==='concise'?768:state.responseBudget==='detailed'?4096:2048;
    const payload={messages:msgs,memory:relevantMemory,agentMode:mode==='agent',model:state.groqModel||'openai/gpt-oss-120b',maxTokens};
    if(screenImageBase64)payload.screenImage={mimeType:'image/jpeg',data:screenImageBase64};
    try{
      let data;
      if(window.JarvisNative&&typeof window.JarvisNative.askGroq==='function'){
        data=await nativeAsk(payload);
      }else{
        const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json','x-jarvis-access-code':sessionStorage.getItem('jarvis-access-code')||''},body:JSON.stringify(payload)});
        data=await response.json().catch(()=>({}));
        if(!response.ok){if(response.status===503)throw new Error(data.error||'La IA web todavía no está configurada en el servidor.');throw new Error(data.error||`Error del servidor (${response.status}).`);}
      }
      if(typeof data.text!=='string'||!data.text.trim())throw new Error('La IA devolvió una respuesta vacía.');
      const fullText=data.text.trim(),shownText=(mode==='agent'&&window.JarvisAgent)?window.JarvisAgent.prepare(fullText):fullText;addMessage('assistant',shownText);if(mode==='agent'){state.agentLastPlan=shownText;persist();renderAgentPlan();if(window.JarvisAgent)window.JarvisAgent.onPlan(fullText);}if(state.voice)speak(shownText);
    }catch(err){addMessage('assistant',`${err.message||'No pude conectar con la IA.'}\n\nLos comandos locales y la memoria siguen disponibles. Revisá la conexión a Internet, la clave y los límites gratuitos de Groq en Ajustes.`,{error:true,retryable:!screenImageBase64});if(mode==='agent')showToast('No se pudo generar el plan. Revisá Groq e intentá otra vez.');}
  }
  let busy=false;
  let nativeGroqConfigured=false;
  let pendingScreenImageBase64='';
  let screenCaptureInProgress=false;
  let screenCaptureRequestTimeout=null;
  let screenPreviewTimeout=null;

  function readSystemStatus(){
    let d={platform:window.JarvisNative?'android-native':'web',sdk:'--',versionName:'local',versionCode:'--',battery:null,charging:false,online:navigator.onLine,metered:false,micGranted:null,notificationsGranted:null,webNotifications:typeof window.Notification==='function',groqConfigured:!!nativeGroqConfigured,secureData:!!(window.JarvisNative&&typeof window.JarvisNative.saveAppState==='function'&&typeof window.JarvisNative.loadAppState==='function'),screenCaptureSupported:!!(window.JarvisNative&&typeof window.JarvisNative.startScreenCapture==='function'),wakeSupported:!!(window.JarvisNative&&typeof window.JarvisNative.startWakeWord==='function')};
    if(window.JarvisNative&&typeof window.JarvisNative.systemStatus==='function'){
      try{
        const nativeStatus=JSON.parse(window.JarvisNative.systemStatus()||'{}');
        d={...d,...nativeStatus};
      }catch{}
    }
    try{
      const keyStatus=JSON.parse(window.JarvisNative?.groqKeyStatus?.()||'{}');
      if(typeof keyStatus.configured==='boolean')nativeGroqConfigured=keyStatus.configured;
      d.groqConfigured=nativeGroqConfigured;
    }catch{}
    return d;
  }
  function refreshFocusDay(){
    const today=localDateKey();
    if(state.focusDay!==today){state.focusDay=today;state.focusSessions=0;persist();}
  }
  function updateFocusStats(){
    refreshFocusDay();
    const label=$('focusSessionStats');
    if(label)label.textContent=`${Number(state.focusSessions)||0} ${Number(state.focusSessions)===1?'sesión':'sesiones'} hoy`;
  }
  function startFocusTimer(kind){
    const config=kind==='focus'?{seconds:1500,label:'Concentración · 25 minutos',type:'focus'}:kind==='long'?{seconds:900,label:'Descanso largo · 15 minutos',type:'break'}:{seconds:300,label:'Pausa corta · 5 minutos',type:'break'};
    const active=state.timers.find(t=>!t.done&&!t.cancelled&&['focus','break'].includes(t.kind));
    if(active){showToast(`Ya hay una sesión Focus activa: ${active.label}. Terminá o cancelá ese temporizador antes de iniciar otro.`);return;}
    addTimer(config.seconds,config.label,config.type);
  }
  function dailyBriefingText(){
    refreshFocusDay();
    const today=localDateKey();
    const pending=state.tasks.filter(t=>!t.done);
    const overdue=pending.filter(t=>t.dueDate&&t.dueDate<today);
    const dueToday=pending.filter(t=>t.dueDate===today);
    const high=pending.filter(t=>t.priority==='high');
    const activeTimers=state.timers.filter(t=>!t.done&&!t.cancelled);
    const next=pending.filter(t=>t.dueDate&&t.dueDate>today).sort((a,b)=>a.dueDate.localeCompare(b.dueDate)).slice(0,3);
    const lines=[`RESUMEN DEL ${new Date().toLocaleDateString('es-AR',{weekday:'long',day:'2-digit',month:'long'})}`,`Pendientes: ${pending.length} · Completadas: ${state.tasks.length-pending.length}.`];
    lines.push(overdue.length?`Vencidas: ${overdue.length}. Prioridad de revisión: ${overdue.slice(0,3).map(t=>t.text).join('; ')}.`:'No tenés tareas vencidas.');
    lines.push(dueToday.length?`Para hoy: ${dueToday.length}. ${dueToday.slice(0,4).map(t=>t.text).join('; ')}.`:'No hay tareas con fecha límite para hoy.');
    lines.push(high.length?`Prioridad alta: ${high.length}. ${high.slice(0,3).map(t=>t.text).join('; ')}.`:'No hay tareas marcadas con prioridad alta.');
    if(next.length)lines.push(`Próximos vencimientos: ${next.map(t=>`${t.dueDate} — ${t.text}`).join('; ')}.`);
    lines.push(`Temporizadores activos: ${activeTimers.length}. Sesiones de concentración completadas hoy: ${state.focusDay===today?state.focusSessions:0}.`);
    const pinned=state.memories.filter(m=>m.pinned).slice(0,3);
    if(pinned.length)lines.push(`Recuerdos fijados: ${pinned.map(m=>m.text).join('; ')}.`);
    lines.push('Este resumen se creó localmente y no se envió a Groq.');
    return lines.join('\n');
  }
  let lastDailyBriefing='';
  function buildDailyBriefing(){
    lastDailyBriefing=dailyBriefingText();
    const out=$('dailyBriefingOutput');if(out)out.textContent=lastDailyBriefing;
    showToast('Resumen diario preparado localmente.');
    return lastDailyBriefing;
  }
  $('buildDailyBriefing')?.addEventListener('click',buildDailyBriefing);
  $('copyDailyBriefing')?.addEventListener('click',()=>{
    const text=lastDailyBriefing||buildDailyBriefing();
    copyTextToClipboard(text);
  });
  $('startFocusBtn')?.addEventListener('click',()=>startFocusTimer('focus'));
  $('startShortBreakBtn')?.addEventListener('click',()=>startFocusTimer('short'));
  $('startLongBreakBtn')?.addEventListener('click',()=>startFocusTimer('long'));
  $('taskFilters')?.addEventListener('click',event=>{
    const button=event.target.closest('[data-task-filter]');if(!button)return;
    taskFilter=button.dataset.taskFilter||'all';renderTasks();
  });
  $('taskSearch')?.addEventListener('input',renderTasks);

  function metric(cardId,valueId,subId,value,sub,kind='good'){
    const card=$(cardId),valueEl=$(valueId),subEl=$(subId);
    if(valueEl)valueEl.textContent=value;
    if(subEl)subEl.textContent=sub;
    if(card)card.className=`metric-card ${kind}`;
  }
  function renderDashboard(){
    updateFocusStats();
    const d=readSystemStatus();
    metric('dashGroqCard','dashGroqValue','dashGroqSub',d.groqConfigured?'ACTIVO':'FALTA CLAVE',d.groqConfigured?'Clave cifrada lista en este teléfono':'Configurá Groq en la bienvenida',d.groqConfigured?'good':'bad');
    metric('dashMicCard','dashMicValue','dashMicSub',d.micGranted===true?'PERMITIDO':d.micGranted===false?'SIN PERMISO':'N/D',d.wakeSupported?'Micrófono nativo y dictado disponibles':'Voz web sujeta al navegador',d.micGranted===true?'good':d.micGranted===false?'bad':'warn');
    metric('dashNetworkCard','dashNetworkValue','dashNetworkSub',d.online?'EN LÍNEA':'OFFLINE',d.metered?'Red de datos móviles activa':(d.online?'Internet disponible':'Sin conexión en este momento'),d.online?'good':'bad');
    metric('dashBatteryCard','dashBatteryValue','dashBatterySub',d.battery===null||d.battery===undefined?'--':`${d.battery}%`,d.charging?'El teléfono está cargando':'Nivel reportado por Android',d.battery===null||d.battery===undefined?'warn':d.battery<=10?'bad':d.battery<=25?'warn':'good');
    metric('dashStorageCard','dashStorageValue','dashStorageSub',d.secureData?'CIFRADO':'LOCAL','Datos guardados en este dispositivo',d.secureData?'good':'warn');
    metric('dashScreenCard','dashScreenValue','dashScreenSub',d.screenCaptureSupported?'DISPONIBLE':'NO NATIVA',d.screenCaptureSupported?'Revisás la imagen antes de enviarla a Groq':'Módulo Android no disponible en este entorno',d.screenCaptureSupported?'good':'warn');
    const summary=$('dashDataSummary');if(summary)summary.textContent=`${state.memories.length} recuerdos · ${state.tasks.length} tareas · ${state.messages.length} mensajes · ${state.timers.filter(t=>!t.done&&!t.cancelled).length} temporizadores`;
    const details=$('statusDetails');
    if(details){
      details.textContent='';
      const rows=[['Versión',`${d.versionName||'--'} (${d.versionCode||'--'})`],['Android SDK',d.sdk||'--'],['Red',d.online?'Conectado':'Sin conexión'],['Batería',d.battery===null||d.battery===undefined?'No disponible':`${d.battery}%${d.charging?' · cargando':''}`],['Notificaciones Android',d.notificationsGranted===true?'Permiso concedido':d.notificationsGranted===false?'Revisar':'N/D'],['Avisos de temporizador',d.webNotifications?'API del navegador; no garantiza segundo plano':'Requiere servicio nativo Android'],['Captura',d.screenCaptureSupported?'Confirmación previa':'No disponible'],['Privacidad',d.secureData?'Cifrado nativo / almacenamiento local':'Almacenamiento local del navegador']];
      for(const [label,value] of rows){const row=document.createElement('div');row.className='status-line';const left=document.createElement('span');left.textContent=label;const right=document.createElement('b');right.textContent=String(value);row.append(left,right);details.append(row);}
    }
  }
  function describeSystemStatus(){
    const d=readSystemStatus();
    const lines=[`Estado profesional: ${d.groqConfigured?'Groq configurado':'falta configurar Groq'}.`,d.online?'Red: conectado.':'Red: sin conexión.',d.battery===null||d.battery===undefined?'Batería: no disponible.':`Batería: ${d.battery}%${d.charging?' y cargando.':'.'}`,d.micGranted===true?'Micrófono: permitido.':d.micGranted===false?'Micrófono: falta permiso.':'Micrófono: estado no disponible.',`Memoria local: ${state.memories.length} recuerdos.`,`Temporizadores activos: ${state.timers.filter(t=>!t.done&&!t.cancelled).length}.`];
    return lines.join('\n');
  }
  function lastAssistantText(){const found=[...state.messages].reverse().find(m=>m.role==='assistant'&&String(m.text||'').trim());return found?String(found.text).trim():'';}
  async function copyTextToClipboard(text){
    if(!text){showToast('Todavía no hay texto para copiar.');return false;}
    if(window.JarvisNative&&typeof window.JarvisNative.copyToClipboard==='function'){
      try{const result=window.JarvisNative.copyToClipboard(text);if(String(result).startsWith('ERROR:')){showToast(String(result).replace(/^ERROR:/,''));return false;}showToast('Texto copiado al portapapeles.');return true;}catch(e){showToast(e.message||'No se pudo copiar.');return false;}
    }
    try{await navigator.clipboard.writeText(text);showToast('Texto copiado al portapapeles.');return true;}catch{showToast('No se pudo copiar automáticamente. Seleccioná el texto del historial.');return false;}
  }
  async function shareTextToSystem(text){
    if(!text){showToast('Todavía no hay texto para compartir.');return;}
    if(window.JarvisNative&&typeof window.JarvisNative.shareText==='function'){
      try{const result=window.JarvisNative.shareText(text);if(String(result).startsWith('ERROR:'))showToast(String(result).replace(/^ERROR:/,''));else showToast('Elegí dónde compartir la respuesta.');return;}catch(e){showToast(e.message||'No se pudo compartir.');return;}
    }
    if(navigator.share){try{await navigator.share({title:'JARVIS',text});return;}catch{}}
    await copyTextToClipboard(text);
  }
  function copyLastAssistantMessage(){const text=lastAssistantText();if(!text){addMessage('assistant','Todavía no tengo una respuesta para copiar.');return;}copyTextToClipboard(text);}
  function shareLastAssistantMessage(){const text=lastAssistantText();if(!text){addMessage('assistant','Todavía no tengo una respuesta para compartir.');return;}shareTextToSystem(text);}
  function exportProfessionalBackup(){
    const stamp=new Date().toISOString().slice(0,19).replace(/[:T]/g,'-');
    const backup={
      app:'JARVIS',kind:'professional-backup',version:2,exportedAt:new Date().toISOString(),
      state:sanitizeState(state),
      nativeDataExcluded:['Clave API de Groq','Recordatorios Android','Automatizaciones Bluetooth','Avisos guardados por el acceso a notificaciones','Permisos especiales de Android','Claves de Android Keystore']
    };
    downloadJSON(`jarvis-respaldo-${stamp}.json`,backup);
    showToast('Respaldo del estado de la app generado. No incluye claves ni datos de servicios Android separados.');
  }
  function importProfessionalBackup(file){
    if(!file)return;
    if(file.size>2*1024*1024){showToast('El respaldo supera el límite de 2 MB.');return;}
    if(!confirm('Importar este respaldo reemplazará el estado local de JARVIS: chat, memoria, tareas, temporizadores, rutinas y preferencias. La clave Groq, recordatorios Android, automatizaciones Bluetooth, avisos y permisos especiales quedan fuera y no se modifican. ¿Continuar?'))return;
    const reader=new FileReader();
    reader.onload=()=>{
      try{
        const parsed=JSON.parse(String(reader.result||'{}'));
        const incoming=parsed&&typeof parsed==='object'?(parsed.state||parsed):null;
        if(!incoming||typeof incoming!=='object'||Array.isArray(incoming)||(!Array.isArray(incoming.messages)&&!Array.isArray(incoming.memories)&&!Array.isArray(incoming.timers)&&!Array.isArray(incoming.tasks)))throw new Error('Archivo inválido');
        const previousState=state;
        state=sanitizeState(incoming);
        if(!persist()){
          state=previousState;renderAll();renderDashboard();
          showToast('No pude guardar el respaldo en el almacenamiento seguro. Conservé los datos anteriores.');
          return;
        }
        renderAll();renderDashboard();showToast('Respaldo importado correctamente. Los almacenes nativos separados no se modificaron.');
        addMessage('assistant','Importé el estado local de la app. Recordatorios Android, automatizaciones Bluetooth, avisos y clave Groq no forman parte de este archivo.');
      }catch(e){showToast('No pude importar ese respaldo. Usá un JSON exportado por JARVIS y verificá que no supere 2 MB.');}
    };
    reader.onerror=()=>showToast('No pude leer el archivo seleccionado.');
    reader.readAsText(file);
  }
  function resetLocalDataAndSetup(){
    stopWakeWord();
    if(pendingScreenImageBase64||screenCaptureInProgress)discardScreenPreview(false);
    pendingAction=null;renderPending();
    state=initial();persist();renderAll();renderSettings();
    const overlay=$('setupOverlay');if(overlay)overlay.classList.add('show');
    setSetupStep(0);
    $('guestNameInput').value='';$('setupGroqKey').value='';
    if(getGroqConfigured())$('setupGroqStatus').textContent='La clave Groq sigue guardada de forma segura. Podés continuar sin volver a ingresarla.';
    showToast('Datos locales restablecidos. La clave Groq no se eliminó.');
  }

  function openNativeSettings(kind='app'){
    if(window.JarvisNative&&typeof window.JarvisNative.openAppSettings==='function'){
      try{const result=kind==='notification'&&typeof window.JarvisNative.openNotificationSettings==='function'?window.JarvisNative.openNotificationSettings():window.JarvisNative.openAppSettings();if(String(result).startsWith('ERROR:'))showToast(String(result).replace(/^ERROR:/,''));}catch(e){showToast(e.message||'No se pudieron abrir los ajustes.');}
      return;
    }
    showToast('Los ajustes directos de Android están disponibles en la APK.');
  }

  function clearScreenPreview(){
    if(screenPreviewTimeout){clearTimeout(screenPreviewTimeout);screenPreviewTimeout=null;}
    if(screenCaptureRequestTimeout){clearTimeout(screenCaptureRequestTimeout);screenCaptureRequestTimeout=null;}
    pendingScreenImageBase64='';
    const preview=$('screenReviewImage');if(preview)preview.removeAttribute('src');
    const overlay=$('screenReviewOverlay');if(overlay){overlay.classList.remove('show');overlay.hidden=true;}
  }

  function discardScreenPreview(notify=true){
    clearScreenPreview();
    if(notify){
      addMessage('assistant','Cancelé el envío. La captura temporal se borró y no se envió a Groq.');
      showToast('Captura descartada. No se envió a Groq.');
    }
    const lab=$('listenLabel');if(lab)lab.textContent='SISTEMA EN ESPERA';
    const readout=$('orbReadout');if(readout)readout.textContent='CAPTURA DESCARTADA';
  }

  function requestScreenAnalysis(question, addUserMessage=true){
    const prompt=String(question||'Analizá lo que aparece en mi pantalla y explicámelo.').trim().slice(0,1200);
    if(!window.JarvisNative||typeof window.JarvisNative.startScreenCapture!=='function'){
      if(addUserMessage)addMessage('user',prompt);
      addMessage('assistant','Esta versión todavía no tiene el módulo nativo de captura de pantalla.');
      return;
    }
    if(screenCaptureInProgress||pendingScreenImageBase64||busy){showToast('Terminá o descartá la captura anterior antes de iniciar otra solicitud.');return;}
    if(addUserMessage)addMessage('user',prompt);
    screenCaptureInProgress=true;
    if(screenCaptureRequestTimeout)clearTimeout(screenCaptureRequestTimeout);
    screenCaptureRequestTimeout=setTimeout(()=>{if(!screenCaptureInProgress)return;screenCaptureInProgress=false;screenCaptureRequestTimeout=null;window.onJarvisNativeScreenCaptureError?.('Android no respondió a la solicitud de captura. Volvé a intentarlo y aceptá el permiso de pantalla.');},90000);
    const lab=$('listenLabel');if(lab)lab.textContent='ESPERANDO PERMISO DE PANTALLA';
    const readout=$('orbReadout');if(readout)readout.textContent='AUTORIZÁ LA CAPTURA EN ANDROID';
    showToast('Android te va a pedir permiso. Después podrás revisar la imagen antes de enviarla a Groq.');
    try{
      const result=window.JarvisNative.startScreenCapture();
      if(result!=='REQUESTING_PERMISSION'){
        screenCaptureInProgress=false;
        if(screenCaptureRequestTimeout){clearTimeout(screenCaptureRequestTimeout);screenCaptureRequestTimeout=null;}
        window.onJarvisNativeScreenCaptureError?.('No se pudo abrir el permiso de captura de pantalla.');
      }
    }catch(e){screenCaptureInProgress=false;if(screenCaptureRequestTimeout){clearTimeout(screenCaptureRequestTimeout);screenCaptureRequestTimeout=null;}window.onJarvisNativeScreenCaptureError?.(e.message||'No se pudo solicitar el permiso.');}
  }

  window.onJarvisNativeScreenCapture=(imageBase64)=>{
    if(!screenCaptureInProgress)return;
    if(screenCaptureRequestTimeout){clearTimeout(screenCaptureRequestTimeout);screenCaptureRequestTimeout=null;}
    if(typeof imageBase64!=='string'||!imageBase64.length||imageBase64.length>600000){window.onJarvisNativeScreenCaptureError?.('Android no entregó una imagen válida o superó el tamaño permitido.');return;}
    screenCaptureInProgress=false;
    pendingScreenImageBase64=imageBase64;
    const preview=$('screenReviewImage');
    const overlay=$('screenReviewOverlay');
    if(!preview||!overlay){discardScreenPreview(false);window.onJarvisNativeScreenCaptureError?.('No se pudo mostrar la vista previa privada.');return;}
    preview.src=`data:image/jpeg;base64,${pendingScreenImageBase64}`;
    overlay.hidden=false;overlay.classList.add('show');
    const lab=$('listenLabel');if(lab)lab.textContent='CAPTURA LISTA PARA REVISAR';
    const readout=$('orbReadout');if(readout)readout.textContent='REVISÁ LA IMAGEN ANTES DE ENVIAR';
    showToast('La captura es temporal. Todavía no se envió a Groq.');
    if(screenPreviewTimeout)clearTimeout(screenPreviewTimeout);
    screenPreviewTimeout=setTimeout(()=>discardScreenPreview(true),60000);
  };

  function sendReviewedScreenCapture(){
    if(!pendingScreenImageBase64||busy)return;
    const image=pendingScreenImageBase64;
    clearScreenPreview();
    busy=true;
    document.body.classList.add('thinking');
    document.body.classList.remove('listening');
    const lab=$('listenLabel');if(lab)lab.textContent='JARVIS ESTÁ ANALIZANDO TU PANTALLA';
    const readout=$('orbReadout');if(readout)readout.textContent='IMAGEN AUTORIZADA · ANALIZANDO';
    const status=$('statusPill');if(status)status.textContent='◌ ANALIZANDO PANTALLA';
    askAI(image).finally(()=>{
      busy=false;
      document.body.classList.remove('thinking');
      if(lab)lab.textContent='SISTEMA EN ESPERA';
      if(readout)readout.textContent='ANÁLISIS FINALIZADO';
      restoreReadyStatus();
    });
  }

  $('screenReviewSend')?.addEventListener('click',sendReviewedScreenCapture);
  $('screenReviewCancel')?.addEventListener('click',()=>discardScreenPreview(true));

  window.onJarvisNativeScreenCaptureError=(message)=>{
    screenCaptureInProgress=false;
    if(screenCaptureRequestTimeout){clearTimeout(screenCaptureRequestTimeout);screenCaptureRequestTimeout=null;}
    clearScreenPreview();
    const text=String(message||'No se pudo capturar la pantalla.');
    addMessage('assistant',text);showToast(text);
    const lab=$('listenLabel');if(lab)lab.textContent='SISTEMA EN ESPERA';
    const readout=$('orbReadout');if(readout)readout.textContent='CAPTURA CANCELADA';
  };

  async function retryAI(messageId){
    if(busy)return;
    const index=state.messages.findIndex(m=>m.id===messageId&&m.error&&m.retryable);
    if(index<0)return;
    state.messages.splice(index,1);persist();renderChat();
    busy=true;document.body.classList.add('thinking');document.body.classList.remove('listening');
    const lab=$('listenLabel');if(lab)lab.textContent='JARVIS ESTÁ REINTENTANDO';
    const status=$('statusPill');if(status)status.textContent='◌ REINTENTANDO';
    try{await askAI();}
    finally{busy=false;document.body.classList.remove('thinking');if(lab)lab.textContent='SISTEMA EN ESPERA';restoreReadyStatus();}
  }
  async function sendMessage(text,options={}){const value=String(text||'').trim().slice(0,CORE.MAX_INPUT||2000);if(!value||busy)return;const box=$('messageInput');if(box){box.value='';box.style.height='auto';}if(!options.alreadyRecorded){addMessage('user',value);rememberAutomatically(value);}if(!options.agentMode&&normalize(value)==='hola jarvis'||!options.agentMode&&normalize(value)==='hey jarvis'){addMessage('assistant','Te escucho. ¿Qué necesitás?');if(state.voice)speak('Te escucho. ¿Qué necesitás?');return;}if(/pantalla|pantallazo|lo que estoy viendo/.test(normalize(value))&&/(mira|mirar|ve|ves|ver|lee|leer|analiza|analizar|describe|describi|que hay|que aparece|que muestra|ayuda)/.test(normalize(value))){requestScreenAnalysis(value,false);return;}const before=state.messages.length;if(!options.agentMode&&window.JarvisAgent&&window.JarvisAgent.preCommand(value)){return;}if(!options.agentMode&&window.JarvisWeather&&window.JarvisWeather(value))return;if(!options.agentMode&&parseLocal(value)){if(state.voice&&state.messages.length>before)speak(state.messages[state.messages.length-1].text);return;}if(!options.agentMode&&window.JarvisAgent&&window.JarvisAgent.handleCommand(value)){if(state.voice&&state.messages.length>before)speak(state.messages[state.messages.length-1].text);return;}if(!state.aiEnabled && !(window.JarvisNative&&typeof window.JarvisNative.askGroq==='function')){const msg='La conexión inteligente todavía no está configurada. Revisá la configuración inicial de Groq.';addMessage('assistant',msg);if(state.voice)speak(msg);return;}busy=true;document.body.classList.add('thinking');document.body.classList.remove('listening');const lab=$('listenLabel');if(lab)lab.textContent=options.agentMode?'EL AGENTE ESTÁ PLANIFICANDO':'JARVIS ESTÁ PENSANDO';const readout=$('orbReadout');if(readout)readout.textContent=options.agentMode?'PREPARANDO PLAN':'PROCESANDO SOLICITUD';const status=$('statusPill');status.textContent='◌ PROCESANDO';try{await askAI(null,options.agentMode?'agent':'chat');}finally{busy=false;document.body.classList.remove('thinking');if(lab)lab.textContent='SISTEMA EN ESPERA';restoreReadyStatus();}}
  let voiceList=[], speechUnsupportedNotified=false;
  function chooseVoice(){voiceList=window.speechSynthesis?.getVoices?.()||[];return voiceList.find(v=>/^es-AR/i.test(v.lang))||voiceList.find(v=>/^es/i.test(v.lang))||null;}
  function setSpeakingUI(active){document.body.classList.toggle('speaking',!!active);const lab=$('listenLabel'),status=$('statusPill');if(active){if(lab)lab.textContent='JARVIS ESTÁ RESPONDIENDO';if(status)status.textContent='◖ RESPONDIENDO';}else{if(lab)lab.textContent='SISTEMA EN ESPERA';restoreReadyStatus();}}
  function stopSpeechOutput(){try{if(window.JarvisNative&&typeof window.JarvisNative.stopSpeaking==='function')window.JarvisNative.stopSpeaking();}catch{}try{window.speechSynthesis?.cancel?.();}catch{}setSpeakingUI(false);}
  function speak(text){
    if(!state.voice)return;
    const clean=String(text).replace(/https?:\/\/\S+/g,'enlace').slice(0,12001);
    // Prioriza TTS nativo cuando el proyecto Android implemente el método opcional.
    if(window.JarvisNative&&typeof window.JarvisNative.speakText==='function'){
      try{const result=window.JarvisNative.speakText(clean,Math.max(.75,Math.min(1.25,Number(state.voiceRate)||1)));if(typeof result==='string'&&result.startsWith('ERROR:')){setSpeakingUI(false);showToast(result.slice(6)||'No se pudo iniciar la voz Android.');return;}if(result==='UNAVAILABLE'){setSpeakingUI(false);showToast('El motor TextToSpeech de Android no está disponible.');return;}setSpeakingUI(result!=='INITIALIZING');return;}catch(error){setSpeakingUI(false);showToast(error?.message||'No se pudo iniciar la voz Android.');return;}
    }
    const synth=window.speechSynthesis;
    const Utterance=window.SpeechSynthesisUtterance;
    // Android System WebView no expone SpeechSynthesis en varias versiones. No simular voz activa.
    if(!synth||typeof Utterance!=='function'){
      const voiceStatus=$('voiceSettingsStatus');
      if(voiceStatus)voiceStatus.textContent='SALIDA TTS NO DISPONIBLE EN ESTE WEBVIEW';
      if(!speechUnsupportedNotified){speechUnsupportedNotified=true;showToast('Este WebView no incluye síntesis de voz. Para que JARVIS hable en la APK falta integrar TextToSpeech nativo de Android.');}
      return;
    }
    try{synth.cancel();const u=new Utterance(clean.slice(0,1200));u.lang='es-AR';u.rate=Math.max(.75,Math.min(1.25,Number(state.voiceRate)||1));u.pitch=.96;const v=chooseVoice();if(v)u.voice=v;u.onstart=()=>setSpeakingUI(true);u.onend=()=>setSpeakingUI(false);u.onerror=()=>{setSpeakingUI(false);showToast('No se pudo reproducir la respuesta de voz. Podés seguir usando el chat.');};synth.speak(u);}catch{setSpeakingUI(false);showToast('La salida de voz no está disponible en este momento.');}
  }
  window.onJarvisNativeTtsStatus=(status,message)=>{const s=String(status||'').toLowerCase();if(s==='speaking'||s==='started'){setSpeakingUI(true);if(message)showToast(message);}else if(['done','stopped','error','unavailable'].includes(s)){setSpeakingUI(false);if(message)showToast(message);}else if(message)showToast(message);};
  function updateWakeUI(){const s=$('wakeStatus'),b=$('toggleWake'),chip=$('wakeToggleBtn');if(s){s.classList.toggle('active',wakeEnabled);s.textContent=wakeEnabled?'Escucha continua activa · busca la frase en la transcripción':'Escucha continua desactivada';}if(b)b.textContent=wakeEnabled?'Detener escucha continua':'Activar escucha continua';if(chip){chip.classList.toggle('active',wakeEnabled);chip.textContent=wakeEnabled?'ESCUCHA CONTINUA · TRANSCRIPCIÓN ACTIVA':'ESCUCHA CONTINUA · DESACTIVADA';}const vc=$('voiceChip');if(vc)vc.textContent=wakeEnabled?'ESCUCHA CONTINUA':'MICRÓFONO LISTO';restoreReadyStatus();}
  function stopWakeWord(reason=''){wakeEnabled=false;wakeAwaitingCommand=false;if(wakeRestartTimer)clearTimeout(wakeRestartTimer);wakeRestartTimer=null;if(recognition){try{recognition.stop();}catch{}}if(nativeWake&&window.JarvisNative&&typeof window.JarvisNative.stopWakeWord==='function'){try{window.JarvisNative.stopWakeWord();}catch{}}nativeWake=false;updateWakeUI();if(reason)showToast(reason);}
  function scheduleWakeRestart(delay){if(!wakeEnabled||document.hidden)return;if(wakeRestartTimer)clearTimeout(wakeRestartTimer);wakeRestartTimer=setTimeout(()=>{wakeRestartTimer=null;startRecognition('wake');},delay);}
  function splitConfiguredWakeCommand(value){
    const raw=String(value||'').trim();if(!raw)return{triggered:false,command:''};
    const phrase=normalize(state.wakePhrase||'jarvis');const spoken=normalize(raw);if(!phrase)return CORE.splitWakeCommand(raw);
    const prefixes=[`hola ${phrase}`,`hey ${phrase}`,`ok ${phrase}`,`oye ${phrase}`,phrase];
    for(const candidate of prefixes){if(spoken===candidate||spoken.startsWith(candidate+' ')||spoken.startsWith(candidate+',')){const idx=spoken.indexOf(candidate)+candidate.length;return{triggered:true,command:raw.slice(Math.min(raw.length,idx)).replace(/^[\s,.;:¡!¿?]+/,'').trim()};}}
    return{triggered:false,command:''};
  }
  function processWakeTranscript(text){
    const raw=String(text||'').trim();if(!raw)return;
    if(wakeAwaitingCommand){wakeAwaitingCommand=false;const followUp=splitConfiguredWakeCommand(raw);sendMessage(followUp.triggered&&followUp.command?followUp.command:raw);return;}
    const wake=splitConfiguredWakeCommand(raw);if(!wake.triggered)return;
    if(wake.command){sendMessage(wake.command);}else{wakeAwaitingCommand=true;showToast('Te escucho. Decime tu orden.');speak('Te escucho.');}
  }
  function startRecognition(mode='manual'){
    const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SR){showToast('Este teléfono no puede reconocer la voz.');stopWakeWord();return;}
    if(listening&&recognition){try{recognition.stop();}catch{}}
    try{
      recognition=new SR();recognitionMode=mode;recognition.lang='es-AR';recognition.continuous=mode==='wake';recognition.interimResults=true;recognition.maxAlternatives=3;
      recognition.onstart=()=>{listening=true;setListening(true);$('statusPill').textContent=mode==='wake'?'● ESCUCHA CONTINUA':'● ESCUCHANDO';if(mode==='manual')showToast('Te escucho. Hablá ahora.');};
      recognition.onresult=e=>{let transcript='',interim='';for(let i=e.resultIndex||0;i<e.results.length;i++){const r=e.results[i];const said=r[0]?r[0].transcript:'';if(r.isFinal&&said&&(!Number.isFinite(r[0].confidence)||r[0].confidence>=.2))transcript+=` ${said}`;else if(!r.isFinal&&said)interim+=` ${said}`;}const lab=$('listenLabel');if(lab&&interim.trim())lab.textContent=interim.trim();if(!transcript.trim()){for(let i=0;i<e.results.length;i++){const r=e.results[i];if(r.isFinal&&r[0]&&r[0].transcript){transcript=r[0].transcript;break;}}}transcript=transcript.trim();if(!transcript)return;manualTries=0;pendingMicRetry=false;lastSpeechAt=Date.now();if(mode==='wake')processWakeTranscript(transcript);else sendMessage(transcript);};
      recognition.onerror=e=>{const fatal=['not-allowed','service-not-allowed','audio-capture'].includes(e.error);const retryable=mode==='manual'&&(e.error==='no-speech'||e.error==='network'||e.error==='network-timeout')&&manualTries<2;if(retryable){manualTries++;pendingMicRetry=true;showToast(e.error==='no-speech'?'No te escuché. Probá otra vez.':'Se cortó la voz. Reintento…');return;}pendingMicRetry=false;if(e.error!=='no-speech'&&e.error!=='aborted')showToast(fatal?'Revisá el permiso del micrófono.':'No pude escuchar. Tocá el micrófono y probá de nuevo.');if(fatal&&mode==='wake')stopWakeWord();};
      recognition.onend=()=>{listening=false;setListening(false);restoreReadyStatus();if(pendingMicRetry){pendingMicRetry=false;setTimeout(()=>{if(!listening)startRecognition('manual');},450);return;}if(mode==='wake'&&wakeEnabled){wakeRestartDelay=Math.min(6500,Math.max(1000,wakeRestartDelay*1.35));scheduleWakeRestart(wakeRestartDelay);}else if(mode==='manual'&&wakeEnabled){scheduleWakeRestart(1200);}else manualTries=0;};
      wakeRestartDelay=900;recognition.start();
    }catch(err){listening=false;if(mode==='wake'){wakeRestartDelay=Math.min(8000,wakeRestartDelay*2);scheduleWakeRestart(wakeRestartDelay);}else showToast('No pude iniciar el micrófono. Revisá el permiso de Chrome.');}
  }
  function setupSpeech(){const SR=window.SpeechRecognition||window.webkitSpeechRecognition;const native=!!(window.JarvisNative&&typeof window.JarvisNative.startVoiceCommand==='function');if(!SR&&!native){$('voiceChip').textContent='SIN VOZ';$('speechSupport').textContent='Este teléfono no ofrece reconocimiento de voz.';$('micBtn').disabled=true;$('toggleWake').disabled=true;}else if(native&&!SR){$('speechSupport').textContent='Micrófono de Android listo. Tocá el botón verde para hablar.';$('voiceChip').textContent='VOZ ANDROID';}else{$('speechSupport').textContent='Reconocimiento en español listo. Tocá el botón verde para hablar.';$('voiceChip').textContent='VOZ LISTA';}if('speechSynthesis' in window){chooseVoice();speechSynthesis.onvoiceschanged=chooseVoice;}}
  $('micBtn').addEventListener('click',()=>{if(window.JarvisNative&&typeof window.JarvisNative.startVoiceCommand==='function'){if(nativeDictationPending){showToast('Confirmá o cancelá el permiso de micrófono que está abierto.');return;}if(nativeDictationActive){try{window.JarvisNative.stopVoiceCommand?.();}catch{}nativeDictationActive=false;setListening(false);showToast('Dejé de escuchar.');}else{let result='';try{result=window.JarvisNative.startVoiceCommand();}catch(error){result=`ERROR:${error?.message||'No se pudo iniciar el micrófono.'}`;}if(result==='PERMISSION_REQUIRED'){nativeDictationActive=false;nativeDictationPending=false;setListening(false);showToast('Falta permiso de micrófono. Concedelo en Android y volvé a tocar el micrófono.');}else if(result==='PENDING_CONFIRMATION'){nativeDictationPending=true;nativeDictationActive=false;setListening(false);showToast('Android te pedirá confirmar una escucha puntual.');}else if(typeof result==='string'&&result.startsWith('ERROR:')){nativeDictationActive=false;nativeDictationPending=false;setListening(false);showToast(result.slice(6)||'No se pudo iniciar el micrófono.');}else{nativeDictationActive=true;setListening(true);showToast('Hablá ahora.');}}return;}if(!recognition||!listening){startRecognition('manual');}else{try{recognition.stop();}catch{}}});
  $('toggleWake').addEventListener('click',()=>{
    if(nativeWakePending){showToast('Confirmá o cancelá la autorización de escucha continua que está abierta.');return;}
    if(wakeEnabled){stopWakeWord('Desactivé la escucha continua.');return;}
    wakeAwaitingCommand=false;wakeRestartDelay=900;
    if(window.JarvisNative&&typeof window.JarvisNative.startWakeWord==='function'){try{const result=window.JarvisNative.startWakeWord(String(state.wakePhrase||'jarvis'));if(result==='STARTED'){nativeWake=true;wakeEnabled=true;updateWakeUI();showToast('Reconocimiento continuo activado. Android muestra el indicador del micrófono y una notificación para detenerlo. La frase se compara en la transcripción; no hay detector hotword local.');}else if(result==='PENDING_CONFIRMATION'){nativeWake=false;wakeEnabled=false;nativeWakePending=true;updateWakeUI();showToast('Android te pedirá autorizar el reconocimiento de voz continuo y comparar la frase en las transcripciones.');}else if(result==='PERMISSION_REQUIRED'){nativeWake=false;wakeEnabled=false;updateWakeUI();showToast('Falta permiso de micrófono. Concedelo en Android y volvé a activar la escucha continua.');}else{nativeWake=false;wakeEnabled=false;updateWakeUI();showToast(result==='INVALID_WAKE_PHRASE'?'La frase de activación no es válida. Usá de 2 a 24 letras.':(result||'No se pudo iniciar la escucha nativa.'));}}catch{nativeWake=false;wakeEnabled=false;nativeWakePending=false;updateWakeUI();showToast('No se pudo iniciar la escucha nativa.');}return;}
    wakeEnabled=true;updateWakeUI();
    const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){wakeEnabled=false;updateWakeUI();showToast('Este navegador no admite reconocimiento de voz.');return;}
    showToast('Reconocimiento continuo activado. La frase se busca en la transcripción; el navegador puede detener la escucha y gastar batería.');startRecognition('wake');
  });
  window.addEventListener('pagehide',()=>{if(wakeEnabled&&!nativeWake)stopWakeWord();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&wakeEnabled&&!nativeWake){if(recognition){try{recognition.stop();}catch{}}}else if(!document.hidden&&wakeEnabled&&!nativeWake&&!listening){scheduleWakeRestart(1200);}});
  window.onJarvisNativeWakeResult=(transcript)=>{if(!transcript)return;if(document.body.classList.contains('speaking')&&!/\b(para|basta|silencio|espera|deja de hablar)\b/.test(normalize(transcript)))return;if(/^te escucho\W*$/.test(normalize(transcript)))return;transcript=String(transcript).replace(/^\s*(?:hey|ey|ei|hei|hay)[\s,]+(?:yarvis|yarbis|jarbis|harvis|charvis|llarvis)\b/i,'hey jarvis');const wake=splitConfiguredWakeCommand(transcript);if(wakeEnabled&&(wake.triggered||wakeAwaitingCommand))processWakeTranscript(transcript);};
  window.onJarvisNativeWakeStatus=(active,message)=>{nativeWakePending=false;nativeWake=!!active;wakeEnabled=!!active;updateWakeUI();if(message)showToast(message);};
  window.onJarvisNativeVoiceStatus=(active,message)=>{nativeDictationPending=false;nativeDictationActive=!!active;setListening(nativeDictationActive);if(message)showToast(message);};
  window.onJarvisNativeDictationResult=(transcript)=>{nativeDictationActive=false;setListening(false);if(transcript&&transcript.trim())sendMessage(transcript.trim());};
  window.onJarvisNativeAssistantLaunch=()=>{
    goView('chat');
    if(wakeEnabled||nativeWake)stopWakeWord('Pausé la escucha continua para escuchar tu orden.');
    if(nativeDictationActive)return;
    showToast('JARVIS se abrió desde el asistente de Android. Te escucho.');
    setTimeout(()=>{if(!nativeDictationActive)$('micBtn')?.click();},500);
  };
  $('assistantSettingsBtn')?.addEventListener('click',()=>{
    if(window.JarvisNative&&typeof window.JarvisNative.openAssistantSettings==='function'){
      try{window.JarvisNative.openAssistantSettings();showToast('En Ajustes, elegí JARVIS como app de asistente digital.');}
      catch(error){showToast(error?.message||'No se pudieron abrir los ajustes del asistente.');}
    }else showToast('La selección del asistente digital requiere la APK Android.');
  });
  $('testMic').addEventListener('click',()=>{goView('chat');if(window.JarvisNative&&typeof window.JarvisNative.startVoiceCommand==='function'){$('micBtn').click();}else startRecognition('manual');});

  // Burbuja real de Android: requiere permiso de superposición concedido por el usuario.
  const floatingBtn=$('floatingBtn'),miniBubble=$('miniFloatingBubble'),miniMic=$('miniFloatingMic');
  function toggleFloatingBubble(){
    if(window.JarvisNative&&typeof window.JarvisNative.setFloatingBubble==='function'){
      try{const status=JSON.parse(window.JarvisNative.floatingBubbleStatus()||'{}');if(!status.permission){window.JarvisNative.requestOverlayPermission();showToast('Android abrirá el permiso para mostrar la burbuja sobre otras apps. Activá JARVIS y volvé a tocar el icono.');return;}const result=window.JarvisNative.setFloatingBubble(!status.active);if(result==='STARTING')showToast('Solicité iniciar la burbuja. Android confirmará cuando esté visible.');else if(result==='STARTED')showToast('Burbuja flotante activada. Tocala para volver a JARVIS.');else if(result==='STOPPED')showToast('Burbuja flotante desactivada.');else showToast(result==='PERMISSION_REQUIRED'?'Concedé el permiso de superposición en Android.':String(result).replace(/^ERROR:/,''));return;}catch{showToast('No pude consultar el permiso de la burbuja. Revisá Seguridad.');return;}
    }
    if(miniBubble){miniBubble.hidden=!miniBubble.hidden;showToast(miniBubble.hidden?'Oculté el mini icono.':'Mini JARVIS está disponible dentro de la página. La burbuja sobre otras apps solo existe en Android nativo.');}
  }
  if(floatingBtn)floatingBtn.addEventListener('click',toggleFloatingBubble);
  if(miniMic)miniMic.addEventListener('click',()=>{if(miniBubble)miniBubble.hidden=true;$('micBtn').click();});
  if(miniBubble){let drag=null;miniBubble.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;drag={x:e.clientX,y:e.clientY,left:miniBubble.offsetLeft,top:miniBubble.offsetTop};miniBubble.setPointerCapture?.(e.pointerId);});miniBubble.addEventListener('pointermove',e=>{if(!drag)return;miniBubble.style.left=(drag.left+e.clientX-drag.x)+'px';miniBubble.style.top=(drag.top+e.clientY-drag.y)+'px';miniBubble.style.right='auto';miniBubble.style.bottom='auto';});miniBubble.addEventListener('pointerup',()=>drag=null);miniBubble.addEventListener('pointercancel',()=>drag=null);}
  const wakeChip=$('wakeToggleBtn');if(wakeChip)wakeChip.addEventListener('click',()=>$('toggleWake').click());
  const screenViewBtn=$('screenViewBtn');if(screenViewBtn)screenViewBtn.addEventListener('click',()=>requestScreenAnalysis('Analizá lo que aparece en mi pantalla. Describime lo importante y respondé en español.',true));

  $('addTimerBtn').addEventListener('click',()=>{showToast('Decí: temporizador de cinco minutos.');$('micBtn').click();});
  $('textCommandForm')?.addEventListener('submit',e=>{e.preventDefault();const input=$('messageInput');const value=input?input.value:'';if(!String(value||'').trim()){showToast('Escribí una orden o tocá el micrófono.');return;}sendMessage(value);});
  $('dashCopyLast')?.addEventListener('click',()=>copyLastAssistantMessage());
  $('dashShareLast')?.addEventListener('click',()=>shareLastAssistantMessage());
  $('dashTestAI')?.addEventListener('click',()=>{goView('chat');setTimeout(()=>$('testAI')?.click(),80);});
  $('dashScreenView')?.addEventListener('click',()=>requestScreenAnalysis('Analizá lo que aparece en mi pantalla. Describime lo importante y respondé en español.',true));
  $('dashVoiceSettings')?.addEventListener('click',()=>goView('settings'));
  $('dashRefreshStatus')?.addEventListener('click',()=>{renderDashboard();showToast('Estado actualizado.');});
  $('exportBackupBtn')?.addEventListener('click',()=>exportProfessionalBackup());
  $('importBackupBtn')?.addEventListener('click',()=>$('importBackupInput')?.click());
  $('importBackupInput')?.addEventListener('change',e=>{const file=e.target.files&&e.target.files[0];if(file)importProfessionalBackup(file);e.target.value='';});
  $('dashOpenSettings')?.addEventListener('click',()=>openNativeSettings('app'));
  $('dashNotificationSettings')?.addEventListener('click',()=>openNativeSettings('notification'));
  $('clearDataBtn')?.addEventListener('click',()=>{if(!confirm('¿Restablecer JARVIS? Se borrarán el chat, los recuerdos, las tareas, los temporizadores y las preferencias locales. La clave Groq se conservará.'))return;resetLocalDataAndSetup();});
  $('memorySearch').addEventListener('input',e=>renderMemory(e.target.value));
  document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>goView(b.dataset.view)));
  document.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>goView(b.dataset.go)));
  function goView(v){const sheet=$('sheet'),backdrop=$('sheetBackdrop');if(sheet){sheet.classList.remove('show');sheet.setAttribute('aria-hidden','true');}if(backdrop)backdrop.classList.remove('show');document.querySelectorAll('.view').forEach(x=>x.classList.toggle('active',x.id===`view-${v}`));document.querySelectorAll('[data-view]').forEach(x=>x.classList.toggle('active',x.dataset.view===v));if(v==='memory')renderMemory($('memorySearch')?.value||'');if(v==='tasks')renderTasks();if(v==='dashboard')renderDashboard();if(v==='settings')renderSettings();if(v==='agent')renderAgentPlan();if(v==='routines')renderRoutines();if(v==='notifications')renderNotifications();if(v==='security')renderSecurity();if(v==='driving')renderDriving();}
  // ASTRA RED REACTOR: widgets are live and every illustrated app icon is an accessible button.
  function renderReplicaWidgets(){
    const now=new Date();
    const clock=$('replicaClock');if(clock)clock.textContent=now.toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit',hour12:false});
    const meridiem=$('replicaMeridiem');if(meridiem)meridiem.textContent='HORA LOCAL';
    const date=$('replicaDate');if(date)date.textContent=now.toLocaleDateString('es-AR',{day:'2-digit',month:'short'}).replace('.','').toUpperCase();
    const week=$('replicaWeek');
    if(week&&!week.dataset.ready){
      const names=['SUN','MON','TUE','WED','THU','FRI','SAT'];
      const today=now.getDay();
      week.textContent='';
      names.forEach((name,index)=>{const b=document.createElement('button');b.type='button';b.textContent=name;b.className=index===today?'today':'';b.setAttribute('aria-label',name+(index===today?' · hoy':''));b.tabIndex=-1;week.append(b);});
      week.dataset.ready='true';
    }
    const d=readSystemStatus();
    const battery=$('replicaBattery');if(battery)battery.textContent=d.battery===null||d.battery===undefined?'--':`${d.battery}%`;
    const charging=$('replicaCharging');if(charging)charging.textContent=d.charging?'CARGANDO':'BATERÍA';
    const online=$('replicaSystemState');if(online)online.textContent=d.online?'ONLINE':'OFFLINE';
  }
  renderReplicaWidgets();
  window.setInterval(renderReplicaWidgets,15000);
  const launcherActions={
    whatsapp:()=>actionMap.whatsapp(),gmail:()=>actionMap.gmail(),maps:()=>actionMap.maps(''),youtube:()=>actionMap.youtube(''),search:()=>actionMap.google(''),
    instagram:()=>setPendingAction('Abrir Instagram','https://www.instagram.com/','Se abrirá Instagram o su aplicación si Android reconoce el enlace.'),
    facebook:()=>setPendingAction('Abrir Facebook','https://www.facebook.com/','Se abrirá Facebook o su aplicación si Android reconoce el enlace.'),
    browser:()=>setPendingAction('Abrir navegador','https://www.google.com/','Se abrirá el navegador predeterminado.')
  };
  document.querySelectorAll('[data-launcher-action]').forEach(button=>button.addEventListener('click',()=>{
    const action=launcherActions[button.dataset.launcherAction];if(!action)return;action();renderPending();
  }));
  $('replicaSheetTrigger')?.addEventListener('click',()=> $('sheetBtn')?.click());

  document.querySelectorAll('[data-action]').forEach(b=>b.addEventListener('click',()=>{const a=b.dataset.action;if(!actionMap[a])return;actionMap[a]('');renderPending();const box=$('actionResult');if(!box)return;box.textContent='';if(!pendingAction||!b.closest('#view-actions'))return;const p=document.createElement('div');p.className='action-card';const d=document.createElement('div');const strong=document.createElement('b');strong.textContent=pendingAction.label;const desc=document.createElement('p');desc.textContent=pendingAction.description;d.append(strong,desc);const link=document.createElement('a');link.href=pendingAction.url;link.target=pendingAction.url.startsWith('https:')?'_blank':'_self';link.rel='noopener noreferrer';link.textContent='Abrir';p.append(d,link);box.append(p);}));
  $('toggleVoice').addEventListener('click',()=>{state.voice=!state.voice;persist();$('toggleVoice').textContent=state.voice?'Desactivar voz':'Activar voz';if(!state.voice)stopSpeechOutput();showToast(state.voice?'Respuestas habladas activadas.':'Respuestas habladas desactivadas.');});$('toggleVoice').textContent=state.voice?'Desactivar voz':'Activar voz';$('testVoice').addEventListener('click',()=>speak('Hola. Soy JARVIS. La salida de voz está lista en español argentino.'));
  
  const nativeGroqAI=!!(window.JarvisNative&&typeof window.JarvisNative.askGroq==='function');
  const groqKeyPanel=$('groqKeyPanel');
  const cloudAISetting=$('cloudAISetting');
  const webAccessPanel=$('webAccessPanel');
  if(nativeGroqAI){
    if(groqKeyPanel)groqKeyPanel.hidden=false;
    if(cloudAISetting)cloudAISetting.hidden=true;
    if(webAccessPanel)webAccessPanel.hidden=true;
    const memoryNote=$('memoryAiNote');
    if(memoryNote)memoryNote.textContent='Los recuerdos seleccionados se agregan al mensaje y se envían a Groq. Desactivá esta opción para no incluirlos.';
    state.aiEnabled=true;persist();
    refreshGroqKeyStatus();
  }else{
    if(groqKeyPanel)groqKeyPanel.hidden=true;
  }
  function renderGroqKeyStatus(raw){
    let d={};try{d=typeof raw==='string'?JSON.parse(raw):raw||{};}catch{}
    const status=$('groqKeyStatus'),badge=$('groqStatus');
    const configured=!!d.configured;
    nativeGroqConfigured=configured;
    const statusPill=$('statusPill');if(statusPill)statusPill.textContent=configured?'● GROQ ACTIVO':'● CONFIGURAR GROQ';
    if(status)status.textContent=configured?'Hay una clave cifrada y guardada en este teléfono.':'Todavía no guardaste una clave Groq.';
    if(badge)badge.textContent=configured?'Groq configurado':'Groq sin configurar';
    const save=$('saveGroqKey'),remove=$('deleteGroqKey');
    if(save)save.disabled=false;
    if(remove)remove.disabled=!configured;
  }
  function refreshGroqKeyStatus(){
    if(!nativeGroqAI)return;
    try{renderGroqKeyStatus(window.JarvisNative.groqKeyStatus());}
    catch{renderGroqKeyStatus({configured:false});}
  }
  if(nativeGroqAI){
    $('saveGroqKey').addEventListener('click',()=>{
      const input=$('groqApiKey');const key=input.value.trim();
      if(key.length<20||key.length>256||!key.startsWith('gsk_')){showToast('Pegá la clave completa de Groq (comienza con gsk_).');return;}
      try{
        const result=window.JarvisNative.saveGroqApiKey(key);
        if(result==='OK'){input.value='';refreshGroqKeyStatus();showToast('Clave Groq guardada de forma cifrada en este teléfono.');}
        else showToast(String(result).replace(/^ERROR:/,''));
      }catch(e){showToast(e.message||'No se pudo guardar la clave.');}
    });
    $('deleteGroqKey').addEventListener('click',()=>{
      if(!confirm('¿Eliminar la clave Groq guardada en este teléfono?'))return;
      try{const result=window.JarvisNative.deleteGroqApiKey();if(result==='OK'){refreshGroqKeyStatus();showToast('Clave Groq eliminada.');}else showToast(String(result).replace(/^ERROR:/,''));}
      catch(e){showToast(e.message||'No se pudo eliminar la clave.');}
    });
  }
  if($('saveGroqModel'))$('saveGroqModel').addEventListener('click',()=>{
    const model=String($('groqModel')?.value||'').trim();
    if(!/^[A-Za-z0-9][A-Za-z0-9._:/@+\-]{1,119}$/.test(model)){showToast('El modelo debe ser un identificador válido, por ejemplo openai/gpt-oss-120b.');return;}
    state.groqModel=model;persist();
    if($('setupGroqModel'))$('setupGroqModel').value=model;
    showToast(`Modelo guardado: ${model}`);
  });
  // Catálogo de modelos de Groq incluido en la app. La API de modelos de Groq exige la clave,
  // y la clave nunca sale del almacenamiento nativo, así que la lista viaja con la app.
  const GROQ_MODELS=[
    {id:'openai/gpt-oss-120b',name:'GPT-OSS 120B',modality:'texto',context_length:131072,note:'Recomendado · el más capaz'},
    {id:'openai/gpt-oss-20b',name:'GPT-OSS 20B',modality:'texto',context_length:131072,note:'Más rápido y económico'},
    {id:'qwen/qwen3.8-27b',name:'Qwen 3.8 27B',modality:'texto + imagen',context_length:131072,note:'Visión: analiza capturas'},
    {id:'llama-3.3-70b-versatile',name:'Llama 3.3 70B',modality:'texto',context_length:131072,note:'Solo planes Enterprise'},
    {id:'llama-3.1-8b-instant',name:'Llama 3.1 8B',modality:'texto',context_length:131072,note:'Solo planes Enterprise'}
  ];
  let groqCatalog=[];
  function groqModelLabel(model){
    const vision=model.modality.includes('imagen');
    return `${model.name}${vision?' · VISIÓN':''} · ${model.note}`;
  }
  async function loadGroqModelCatalog(){
    const button=$('loadGroqModels'),select=$('groqModelCatalog'),status=$('groqCatalogStatus');
    if(!button||!select||!status)return;
    groqCatalog=GROQ_MODELS.slice();
    const suggestions=$('groqModelSuggestions');
    if(suggestions)suggestions.textContent='';
    select.textContent='';const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='Elegí un modelo de Groq';select.append(placeholder);
    const frag=document.createDocumentFragment();
    groqCatalog.forEach(model=>{
      const option=document.createElement('option');option.value=model.id;option.textContent=groqModelLabel(model);frag.append(option);
      if(suggestions){const suggestion=document.createElement('option');suggestion.value=model.id;suggestions.append(suggestion);}
    });
    select.append(frag);
    const visionCount=groqCatalog.filter(m=>m.modality.includes('imagen')).length;
    status.textContent=`${groqCatalog.length} modelos de Groq · ${visionCount} compatible con imágenes. También podés escribir otro ID publicado en console.groq.com/docs/models.`;
    showToast('Lista de modelos de Groq lista.');
  }
  $('loadGroqModels')?.addEventListener('click',loadGroqModelCatalog);
  $('groqModelCatalog')?.addEventListener('change',event=>{
    const model=String(event.target.value||'');if(!model)return;
    $('groqModel').value=model;
    const selected=groqCatalog.find(item=>item.id===model);
    if(selected){
      $('groqCatalogStatus').textContent=`${selected.name} · ${selected.modality} · contexto ${selected.context_length.toLocaleString('es-AR')} · ${selected.note}.`;
    }
  });
  $('testAI').addEventListener('click',async()=>{
    const b=$('testAI'),s=nativeGroqAI?$('groqStatus'):$('cloudAiStatus');
    b.disabled=true;b.textContent='Comprobando…';
    try{
      if(nativeGroqAI){
        const test=await nativeAsk({messages:[{role:'user',content:'Respondé solamente: conexión con Groq correcta.'}],memory:[],model:state.groqModel||'openai/gpt-oss-120b'});
        s.textContent='Groq conectado';showToast(test.text||'Groq respondió correctamente.');
      }else{
        const r=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json','x-jarvis-access-code':sessionStorage.getItem('jarvis-access-code')||''},body:JSON.stringify({messages:[{role:'user',content:'Respondé solamente: conexión correcta.'}],memory:[]})});
        const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||`Error ${r.status}`);
        s.textContent='Servidor IA activo';showToast('El servidor de IA respondió correctamente.');
      }
    }catch(e){s.textContent=nativeGroqAI?'Groq no conectado':'Servidor no disponible';showToast(e.message||'No se pudo comprobar la IA.');}
    finally{b.disabled=false;b.textContent=nativeGroqAI?'Probar conexión con Groq':'Comprobar conexión';}
  });
  $('toggleAI').addEventListener('click',()=>{state.aiEnabled=!state.aiEnabled;persist();$('toggleAI').textContent=state.aiEnabled?'Desactivar IA web':'Activar IA web';$('cloudAiStatus').textContent=state.aiEnabled?'IA web habilitada':'IA web desactivada';showToast(state.aiEnabled?'La app web intentará usar el servidor configurado.':'La app volvió al modo local.');});
  $('toggleAI').textContent=state.aiEnabled?'Desactivar IA web':'Activar IA web';$('cloudAiStatus').textContent=state.aiEnabled?'IA web habilitada':'IA web desactivada';

  const webAccessInput=$('serverAccessCode');
  const webAccessStatus=$('serverAccessStatus');
  if(webAccessInput&&webAccessStatus){const current=sessionStorage.getItem('jarvis-access-code')||'';if(current){webAccessStatus.textContent='Hay un código privado cargado solo durante esta sesión.';}}
  $('saveServerAccessCode').addEventListener('click',()=>{const value=webAccessInput.value.trim();if(value.length<20||value.length>256){showToast('El código debe tener entre 20 y 256 caracteres.');return;}sessionStorage.setItem('jarvis-access-code',value);webAccessInput.value='';webAccessStatus.textContent='Código guardado solo en esta sesión del navegador.';showToast('Código privado guardado para esta sesión.');});
  $('clearServerAccessCode').addEventListener('click',()=>{sessionStorage.removeItem('jarvis-access-code');webAccessInput.value='';webAccessStatus.textContent='No se guardó un código de acceso en esta sesión.';showToast('Código de acceso eliminado.');});
  function downloadText(name,text){const blob=new Blob([String(text||'')],{type:'text/plain;charset=utf-8'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
  function downloadJSON(name,obj){const blob=new Blob([JSON.stringify(obj,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
  $('exportMemory').addEventListener('click',()=>downloadJSON('jarvis-memoria.json',state.memories));
  $('exportChat').addEventListener('click',()=>downloadJSON('jarvis-conversacion.json',state.messages));
  $('exportTranscript')?.addEventListener('click',()=>{const text=CORE.transcript(state.messages,{name:state.guestName,assistantName:'JARVIS'});downloadText('jarvis-conversacion.txt',text);});
  $('clearChatData')?.addEventListener('click',()=>{if(!confirm('¿Borrar solo los mensajes? Tus recuerdos, tareas y temporizadores se conservarán.'))return;state.messages=[];persist();renderChat();addMessage('assistant','Chat limpio. Tus recuerdos y tareas siguen guardados.');});
  $('clearData').addEventListener('click',()=>{if(!confirm('¿Borrar el chat, recuerdos, tareas, temporizadores y preferencias locales? La clave Groq se conservará. Esta acción no se puede deshacer.'))return;resetLocalDataAndSetup();});
  function renderAll(){renderChat();renderMemory();renderTimers();renderTasks();renderDashboard();renderSettings();}
  function renderSettings(){
    const name=$('settingsName');if(name)name.value=state.guestName||'Huésped';
    const model=$('groqModel');if(model)model.value=state.groqModel||'openai/gpt-oss-120b';
    const budget=$('responseBudget');if(budget)budget.value=state.responseBudget||'normal';
    const setupModel=$('setupGroqModel');if(setupModel)setupModel.value=state.groqModel||'openai/gpt-oss-120b';
    const style=$('settingsStyle');if(style)style.value=state.assistantStyle||'Profesional';
    const rate=$('settingsRate');if(rate)rate.value=String(state.voiceRate||1);
    const phrase=$('settingsWakePhrase');if(phrase)phrase.value=state.wakePhrase||'jarvis';
    const wake=$('settingsWakeOnStart');if(wake)wake.checked=!!state.wakeOnStart;
    const large=$('settingsLargeText');if(large)large.checked=!!state.largeText;
    const reduce=$('settingsReduceMotion');if(reduce)reduce.checked=!!state.reduceMotion;
    const voice=$('toggleVoice');if(voice)voice.textContent=state.voice?'RESPUESTAS DE VOZ · ACTIVADAS':'RESPUESTAS DE VOZ · DESACTIVADAS';
    const voiceStatus=$('voiceSettingsStatus');if(voiceStatus){const hasNativeTts=!!(window.JarvisNative&&typeof window.JarvisNative.speakText==='function');const hasSpeechOutput=hasNativeTts||(!!window.speechSynthesis&&typeof window.SpeechSynthesisUtterance==='function');voiceStatus.textContent=!hasSpeechOutput?'SALIDA TTS NO DISPONIBLE EN ESTE WEBVIEW':(hasNativeTts?'TEXTTOSPEECH NATIVO DISPONIBLE':(wakeEnabled?'ESCUCHA CONTINUA':(state.voice?'VOZ ACTIVADA':'VOZ DESACTIVADA')));}
  }
  $('responseBudget')?.addEventListener('change',event=>{
    const value=event.target.value;
    state.responseBudget=['concise','normal','detailed'].includes(value)?value:'normal';
    persist();showToast(`Límite de respuesta actualizado: ${state.responseBudget==='concise'?'breve':state.responseBudget==='detailed'?'detallada':'equilibrada'}.`);
  });
  $('saveProfileBtn')?.addEventListener('click',()=>{
    const phrase=String($('settingsWakePhrase')?.value||'jarvis').trim();
    if(phrase.length<2||phrase.length>24||!/^[a-zA-ZáéíóúÁÉÍÓÚñÑ ]+$/.test(phrase)){showToast('La frase de activación debe tener entre 2 y 24 letras.');return;}
    const wasWake=wakeEnabled;if(wasWake)stopWakeWord();
    state.guestName=String($('settingsName')?.value||'Huésped').trim().slice(0,28)||'Huésped';
    state.assistantStyle=$('settingsStyle')?.value||'Profesional';
    state.voiceRate=Number($('settingsRate')?.value)||1;
    state.wakePhrase=normalize(phrase)||'jarvis';
    state.wakeOnStart=!!$('settingsWakeOnStart')?.checked;
    persist();$('helloTitle').textContent=`Hola, ${state.guestName}.`;renderSettings();updateWakeUI();
    showToast('Preferencias actualizadas.');
    if(wasWake&&state.wakeOnStart)setTimeout(()=>$('toggleWake')?.click(),400);
  });
  $('chatSearch')?.addEventListener('input',renderChat);
  $('memoryFilters')?.addEventListener('click',e=>{const b=e.target.closest('[data-filter]');if(!b)return;memoryFilter=b.dataset.filter||'Todas';renderMemory($('memorySearch')?.value||'');});
  $('settingsLargeText')?.addEventListener('change',e=>{state.largeText=!!e.target.checked;document.documentElement.classList.toggle('large-text',state.largeText);persist();});
  $('settingsReduceMotion')?.addEventListener('change',e=>{state.reduceMotion=!!e.target.checked;document.body.classList.toggle('reduce-motion',state.reduceMotion);persist();});
  $('taskForm')?.addEventListener('submit',e=>{e.preventDefault();const input=$('taskInput');const value=input?.value||'';const priority=$('taskPriority')?.value||'normal';const dueDate=$('taskDueDate')?.value||'';if(dueDate&&!validDateOnly(dueDate)){showToast('La fecha límite no es válida.');return;}if(addTask(value,{priority,dueDate})){input.value='';if($('taskPriority'))$('taskPriority').value='normal';if($('taskDueDate'))$('taskDueDate').value='';showToast('Tarea agregada.');renderDashboard();}});
  $('clearDoneBtn')?.addEventListener('click',()=>{const count=state.tasks.filter(t=>t.done).length;if(!count){showToast('No hay tareas completadas.');return;}if(!confirm(`¿Eliminar ${count} tarea(s) completada(s)?`))return;state.tasks=state.tasks.filter(t=>!t.done);persist();renderTasks();showToast('Tareas completadas eliminadas.');});

  function getGroqConfigured(){
    if(!nativeGroqAI)return false;
    try{const raw=window.JarvisNative.groqKeyStatus();const d=typeof raw==='string'?JSON.parse(raw):raw||{};nativeGroqConfigured=!!d.configured;return nativeGroqConfigured;}catch{return false;}
  }
  let setupStep=0;
  function setSetupStep(next){
    setupStep=Math.max(0,Math.min(3,next));
    document.querySelectorAll('[data-setup-step]').forEach(el=>el.classList.toggle('active',Number(el.dataset.setupStep)===setupStep));
    document.querySelectorAll('#setupProgress span').forEach((el,i)=>el.classList.toggle('on',i<=setupStep));
    $('setupBack').hidden=setupStep===0;
    $('setupNext').textContent=setupStep===3?'INICIAR JARVIS':'CONTINUAR';
    if(setupStep===3){
      const n=($('guestNameInput').value||state.guestName||'Huésped').trim();
      $('setupSummary').innerHTML=`<b>Huésped:</b> ${escapeHTML(n)}<br><b>IA:</b> Groq · ${escapeHTML(state.groqModel||'openai/gpt-oss-120b')}<br><b>Estilo:</b> ${escapeHTML($('setupStyle').value)}<br><b>Voz:</b> ${$('setupVoice').checked?'Activada':'Desactivada'}<br><b>Memoria:</b> Gestión automática local<br><b>Frase de activación:</b> ${escapeHTML(($('wakePhraseInput').value||'Jarvis').trim())}<br><b>Escucha automática:</b> ${$('wakeOnStart').checked?'Activada':'Desactivada'}<br><b>Interfaz:</b> Red neuronal holográfica`;
    }
  }
  function finishSetup(){
    state.guestName=($('guestNameInput').value||'Huésped').trim().slice(0,28)||'Huésped';
    state.assistantStyle=$('setupStyle').value||'Profesional';
    state.voice=!!$('setupVoice').checked;
    state.voiceRate=Number($('setupVoiceRate').value)||1;
    state.wakePhrase=normalize($('wakePhraseInput').value||'jarvis')||'jarvis';
    state.wakeOnStart=!!$('wakeOnStart').checked;
    state.aiEnabled=true;
    state.onboardingComplete=true;
    persist();
    $('helloTitle').textContent=`Hola, ${state.guestName}.`;
    $('helloLead').textContent='Estoy conectado y listo. Decime tu orden usando el micrófono.';
    $('setupOverlay').classList.remove('show');
    renderAll();
    showToast(`Sistema iniciado. Bienvenido, ${state.guestName}.`);
    if(state.voice)setTimeout(()=>speak(`Hola, ${state.guestName}. Soy JARVIS. Sistema listo.`),500);
    if(state.wakeOnStart)setTimeout(()=>{if(!wakeEnabled)$('toggleWake').click();},900);
  }
  $('setupBack').addEventListener('click',()=>setSetupStep(setupStep-1));
  $('setupNext').addEventListener('click',()=>{
    if(setupStep===0){const n=$('guestNameInput').value.trim();if(!n){showToast('Escribí el nombre del huésped para continuar.');$('guestNameInput').focus();return;}setSetupStep(1);return;}
    if(setupStep===1){
      const existing=getGroqConfigured();const key=$('setupGroqKey').value.trim();
      if(!existing){
        if(key.length<20||key.length>256||!key.startsWith('gsk_')){showToast('Pegá una clave API válida de Groq (comienza con gsk_).');$('setupGroqKey').focus();return;}
        if(!nativeGroqAI||typeof window.JarvisNative.saveGroqApiKey!=='function'){showToast('Esta versión no tiene el almacenamiento seguro de Android disponible.');return;}
        try{const result=window.JarvisNative.saveGroqApiKey(key);if(result!=='OK'){showToast(String(result).replace(/^ERROR:/,'')||'No se pudo guardar la clave.');return;}refreshGroqKeyStatus();$('setupGroqKey').value='';$('setupGroqStatus').textContent='Groq quedó configurado y la clave se guardó cifrada en el teléfono.';}
        catch(e){showToast(e.message||'No se pudo guardar la clave de Groq.');return;}
      }else{$('setupGroqKey').value='';$('setupGroqStatus').textContent='Se detectó una clave Groq guardada de forma segura.';}
      const setupModel=String($('setupGroqModel')?.value||state.groqModel||'openai/gpt-oss-120b').trim();
      if(!/^[A-Za-z0-9][A-Za-z0-9._:/@+\-]{1,119}$/.test(setupModel)){showToast('El identificador del modelo no es válido.');$('setupGroqModel')?.focus();return;}
      state.groqModel=setupModel;persist();
      setSetupStep(2);return;
    }
    if(setupStep===2){const phrase=($('wakePhraseInput').value||'').trim();if(phrase.length<2||phrase.length>24||!/^[a-zA-ZáéíóúÁÉÍÓÚñÑ ]+$/.test(phrase)){showToast('Elegí una frase de activación de 2 a 24 letras.');$('wakePhraseInput').focus();return;}setSetupStep(3);return;}
    if(setupStep===3){if(!getGroqConfigured()){setSetupStep(1);showToast('Falta configurar la clave de Groq.');return;}finishSetup();}
  });
  const rememberedName=String(state.guestName||'Huésped').trim()||'Huésped';
  $('guestNameInput').value=rememberedName==='Huésped'?'':rememberedName;
  $('helloTitle').textContent=`Hola, ${rememberedName}.`;
  $('setupVoice').checked=state.voice!==false;
  $('setupStyle').value=state.assistantStyle||'Profesional';
  $('setupVoiceRate').value=String(state.voiceRate||1);
  $('wakePhraseInput').value=state.wakePhrase||'Jarvis';
  if($('setupGroqModel'))$('setupGroqModel').value=state.groqModel||'openai/gpt-oss-120b';
  if($('groqModel'))$('groqModel').value=state.groqModel||'openai/gpt-oss-120b';
  $('wakeOnStart').checked=!!state.wakeOnStart;
  if(!state.onboardingComplete){
    $('setupOverlay').classList.add('show');
    if(getGroqConfigured())$('setupGroqStatus').textContent='Detecté una clave Groq ya guardada. No necesitás ingresarla otra vez.';
  }
  function updateClock(){const now=new Date();$('clock').textContent=now.toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit'});const date=$('clockDate');if(date)date.textContent=now.toLocaleDateString('es-AR',{weekday:'short',day:'2-digit',month:'short'}).toUpperCase();}
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();pendingInstall=e;$('installBtn').hidden=false;});
  $('installBtn').addEventListener('click',async()=>{if(!pendingInstall){showToast('Usá el menú de Chrome y elegí “Instalar aplicación” o “Agregar a pantalla principal”.');return;}pendingInstall.prompt();await pendingInstall.userChoice;pendingInstall=null;$('installBtn').hidden=true;});
  if('serviceWorker' in navigator && location.protocol.startsWith('http') && !window.JarvisNative)navigator.serviceWorker.register('./sw.js').catch(()=>{});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkTimers();});
  window.addEventListener('focus',checkTimers);
  document.documentElement.classList.toggle('large-text',!!state.largeText);document.body.classList.toggle('reduce-motion',!!state.reduceMotion);
  setupSpeech();updateWakeUI();renderAll();updateClock();setInterval(updateClock,10000);setInterval(checkTimers,1000);
  if(needsSecureMigration)persist();
  if(secureStateError)showToast('Aviso de almacenamiento: '+secureStateError);
  if(localStorage.getItem(ONBOARDING_KEY)){$('helloTitle').textContent=`Hola, ${rememberedName}.`;}
  if(getGroqConfigured()){$('statusPill').textContent='● GROQ ACTIVO';}
  if(state.wakeOnStart&&state.onboardingComplete){setTimeout(()=>{if(!wakeEnabled)$('toggleWake').click();},1100);}
  // ---------- módulos JARVIS 2.0: agente, rutinas, conducción, avisos y seguridad ----------
  function renderAgentPlan(){
    const out=$('agentPlanOutput');if(out)out.textContent=state.agentLastPlan||'';
    const convert=$('agentConvertTasks');if(convert)convert.disabled=!state.agentLastPlan;
  }
  $('agentPlanBtn')?.addEventListener('click',()=>{
    const goal=String($('agentGoal')?.value||'').trim();if(goal.length<8){showToast('Describí un objetivo un poco más completo.');return;}
    const request=`Necesito que trabajes en MODO AGENTE DE PLANIFICACIÓN. Objetivo: ${goal}. Prepará un plan práctico en español argentino con entre 3 y 10 pasos numerados. Para cada paso indicá qué hacer, qué resultado espero y si requiere confirmación humana. No afirmes que ejecutaste nada. No inventes acceso a apps, archivos, notificaciones ni funciones del teléfono. No incluyas acciones peligrosas o irreversibles como automáticas. Terminá con una lista breve de decisiones que debo confirmar.`;
    sendMessage(window.JarvisAgent?window.JarvisAgent.prompt(goal):request,{agentMode:true});
  });
  $('agentClearBtn')?.addEventListener('click',()=>{state.agentLastPlan='';persist();renderAgentPlan();if($('agentGoal'))$('agentGoal').value='';});
  $('agentConvertTasks')?.addEventListener('click',()=>{
    const lines=String(state.agentLastPlan||'').split(/\r?\n/).map(line=>line.trim()).filter(line=>/^(?:\d{1,2}[.)]|[-•*])\s+/.test(line)).map(line=>line.replace(/^(?:\d{1,2}[.)]|[-•*])\s+/,'').replace(/\s+/g,' ').trim()).filter(Boolean).slice(0,20);
    if(!lines.length){showToast('No encontré pasos numerados para convertir.');return;}
    let added=0;for(const line of lines){if(addTask(line))added++;}
    showToast(added?`Agregué ${added} pasos a Tareas para que los revises.`:'No se pudieron agregar más tareas.');goView('tasks');
  });

  function renderRoutines(){
    const list=$('routineList');if(!list)return;list.textContent='';
    if($('activeRoutineLabel'))$('activeRoutineLabel').textContent=state.routines.find(r=>r.id===state.activeRoutine)?.name||'Ninguna';
    state.routines.forEach(r=>{
      const profile=ROUTINE_PROFILES[r.profile]||ROUTINE_PROFILES.normal;
      const row=document.createElement('div');row.className='routine-row';
      const copy=document.createElement('div');copy.className='routine-copy';
      const title=document.createElement('strong');title.textContent=r.name+(r.id===state.activeRoutine?' · ACTIVA':'');
      const desc=document.createElement('small');desc.textContent=`${profile.label} · voz ${profile.voice?'activada':'silenciada'} · estilo ${profile.style}${profile.driving?' · interfaz de conducción':''} · inicio manual`;
      copy.append(title,desc);row.append(copy);
      const run=document.createElement('button');run.type='button';run.className=r.id===state.activeRoutine?'pill active':'pill';run.textContent=r.id===state.activeRoutine?'Activa':'Activar';run.disabled=r.id===state.activeRoutine;run.addEventListener('click',()=>activateRoutine(r.id));row.append(run);
      if(r.custom){const del=document.createElement('button');del.type='button';del.className='pill danger';del.textContent='×';del.setAttribute('aria-label','Eliminar rutina personalizada');del.addEventListener('click',()=>{if(!confirm(`¿Eliminar la rutina ${r.name}?`))return;const wasActive=state.activeRoutine===r.id;state.routines=state.routines.filter(x=>x.id!==r.id);if(state.previousRoutine===r.id)state.previousRoutine='';if(wasActive){const fallback=state.routines.find(x=>x.id==='routine-normal')||state.routines.find(x=>!ROUTINE_PROFILES[x.profile]?.driving);if(fallback)activateRoutine(fallback.id);else{state.activeRoutine='';state.drivingMode=false;persist();renderRoutines();}}else{persist();renderRoutines();}});row.append(del);}
      list.append(row);
    });
  }
  function activateRoutine(id){
    const routine=state.routines.find(r=>r.id===id);if(!routine)return;
    const profile=ROUTINE_PROFILES[routine.profile]||ROUTINE_PROFILES.normal;
    if(profile.driving&&!state.drivingMode)state.previousRoutine=state.activeRoutine||'routine-normal';
    if(!profile.driving)state.previousRoutine='';
    state.activeRoutine=routine.id;state.voice=profile.voice;state.assistantStyle=profile.style;state.reduceMotion=profile.reduceMotion;state.drivingMode=profile.driving;
    document.documentElement.classList.toggle('large-text',!!state.largeText);document.body.classList.toggle('reduce-motion',state.reduceMotion);document.body.classList.toggle('driving-mode',state.drivingMode);
    persist();renderRoutines();if(state.drivingMode)goView('driving');else{showToast(`Rutina ${routine.name} activada.`);renderSettings();}
    if(state.voice)speak(`Rutina ${routine.name} activada.`);else stopSpeechOutput();
  }
  $('routineForm')?.addEventListener('submit',e=>{
    e.preventDefault();const name=String($('routineName')?.value||'').trim().slice(0,24);const profile=$('routineProfile')?.value||'normal';
    if(name.length<2){showToast('El nombre de la rutina debe tener al menos 2 caracteres.');return;}
    if(state.routines.length>=12){showToast('Llegaste al máximo de 12 rutinas. Eliminá una personalizada.');return;}
    if(state.routines.some(r=>normalize(r.name)===normalize(name))){showToast('Ya existe una rutina con ese nombre.');return;}
    state.routines.push({id:uid(),name,profile,custom:true});persist();$('routineName').value='';renderRoutines();showToast('Rutina guardada. Se activa manualmente desde esta pantalla.');
  });

  function renderDriving(){
    document.body.classList.toggle('driving-mode',!!state.drivingMode);
    if($('drivingStatusText'))$('drivingStatusText').textContent=state.drivingMode?'Modo conducción activo. Mantené la atención en la ruta y usá la voz solo con configuración previa.':'Interfaz simplificada para reducir distracciones. Usá los controles solo cuando el vehículo esté detenido.';
    if($('drivingWakeBtn'))$('drivingWakeBtn').textContent=wakeEnabled?'DETENER ESCUCHA CONTINUA':'ACTIVAR ESCUCHA CONTINUA';
  }
  $('drivingMicBtn')?.addEventListener('click',()=>{$('micBtn')?.click();});
  $('drivingWakeBtn')?.addEventListener('click',()=>{$('toggleWake')?.click();setTimeout(renderDriving,250);});
  $('drivingMapsBtn')?.addEventListener('click',()=>{actionMap.maps('');renderPending();showToast('Revisá el destino preparado y tocá Abrir.');});
  $('drivingReadBtn')?.addEventListener('click',()=>{const text=lastAssistantText();if(text)speak(text);else showToast('Todavía no hay una respuesta para leer.');});
  $('drivingExitBtn')?.addEventListener('click',()=>{
    const fallback=state.routines.find(r=>r.id===state.previousRoutine)||state.routines.find(r=>r.id==='routine-normal')||state.routines.find(r=>!ROUTINE_PROFILES[r.profile]?.driving);
    state.drivingMode=false;state.previousRoutine='';
    if(fallback){const profile=ROUTINE_PROFILES[fallback.profile]||ROUTINE_PROFILES.normal;state.activeRoutine=fallback.id;state.voice=profile.voice;state.assistantStyle=profile.style;state.reduceMotion=profile.reduceMotion;}else{state.activeRoutine='';state.voice=true;state.assistantStyle='Profesional';state.reduceMotion=false;}
    document.body.classList.toggle('reduce-motion',!!state.reduceMotion);document.body.classList.remove('driving-mode');persist();renderRoutines();goView('chat');showToast(`Saliste del modo conducción${fallback?` y volviste a ${fallback.name}`:''}.`);
  });

  function parseNativeJson(value,fallback){try{return typeof value==='string'?JSON.parse(value):value||fallback;}catch{return fallback;}}
  function renderSecurity(){
    const grid=$('securityStatusGrid');if(!grid)return;grid.textContent='';
    let d={platform:window.JarvisNative?'Android':'Web',groqConfigured:!!nativeGroqConfigured,encryptedStorage:!!(window.JarvisNative&&typeof window.JarvisNative.saveAppState==='function'),screenCaptureRequiresConsent:true};
    if(window.JarvisNative&&typeof window.JarvisNative.securityStatus==='function')d={...d,...parseNativeJson(window.JarvisNative.securityStatus(),{})};
    const rows=[['IA GROQ',d.groqConfigured?'Configurada':'Sin configurar'],['ALMACENAMIENTO',d.encryptedStorage?'Cifrado local':'No verificado'],['MICRÓFONO',d.microphonePermission?'Permiso concedido':'Sin permiso / no nativo'],['BURBUJA',d.floatingBubbleActive?'Activa':(d.overlayPermission?'Permiso concedido':'Permiso pendiente')],['NOTIFICACIONES',d.notificationAccess?'Acceso activado':'Acceso no activado'],['AVISOS DEL SISTEMA',d.postNotificationsPermission?'Permiso concedido':'Permiso pendiente'],['CAPTURA',d.screenCaptureRequiresConsent?'Consentimiento por sesión':'No verificado']];
    rows.forEach(([label,value])=>{const item=document.createElement('div');item.className='security-item';const a=document.createElement('span');a.textContent=label;const b=document.createElement('strong');b.textContent=value;item.append(a,b);grid.append(item);});
    const bubble=$('securityBubbleBtn');if(bubble)bubble.textContent=d.floatingBubbleActive?'Desactivar burbuja flotante':'Activar burbuja flotante';
  }
  $('securityOverlayBtn')?.addEventListener('click',()=>{if(window.JarvisNative?.requestOverlayPermission)window.JarvisNative.requestOverlayPermission();else showToast('El permiso de superposición requiere la versión Android nativa.');});
  $('securityBubbleBtn')?.addEventListener('click',()=>{toggleFloatingBubble();setTimeout(renderSecurity,500);});
  $('securityNotificationBtn')?.addEventListener('click',()=>{if(window.JarvisNative?.openNotificationAccessSettings)window.JarvisNative.openNotificationAccessSettings();else showToast('El acceso a notificaciones requiere Android nativo.');});
  $('securityAppSettingsBtn')?.addEventListener('click',()=>openNativeSettings('app'));
  window.onJarvisNativeSecurityChanged=(value)=>{if($('view-security')?.classList.contains('active'))renderSecurity();};
  window.onJarvisNativeBubbleStatus=(status,message)=>{if($('view-security')?.classList.contains('active'))renderSecurity();if(status==='active')showToast('Burbuja flotante activada. Tocala para volver a JARVIS.');else if(status==='failed')showToast(message||'No se pudo iniciar la burbuja. Revisá el permiso de superposición.');else if(status==='stopped'&&message)showToast(message);};

  function renderNotifications(){
    const list=$('notificationList');if(!list)return;list.textContent='';
    const clearButton=$('notificationClearBtn');if(clearButton)clearButton.disabled=false;
    let status={enabled:false};let items=[];
    if(window.JarvisNative&&typeof window.JarvisNative.notificationAccessStatus==='function')status=parseNativeJson(window.JarvisNative.notificationAccessStatus(),status);
    if(window.JarvisNative&&typeof window.JarvisNative.recentNotifications==='function')items=parseNativeJson(window.JarvisNative.recentNotifications(),[]);
    if($('notificationAccessLabel'))$('notificationAccessLabel').textContent=status.enabled?'Acceso activado':'Acceso desactivado';
    if(!Array.isArray(items)){
      if($('notificationCount'))$('notificationCount').textContent='—';if(clearButton)clearButton.disabled=true;
      const error=document.createElement('div');error.className='empty';
      error.textContent='No pude leer los avisos cifrados. No borré ni reemplacé esos datos. '+String(items&&items.error||'Revisá el estado del almacenamiento seguro.');
      list.append(error);return;
    }
    if($('notificationCount'))$('notificationCount').textContent=String(items.length);
    if(!items.length){const empty=document.createElement('div');empty.className='empty';empty.textContent=status.enabled?'Todavía no llegaron avisos compatibles.':'Activá el acceso especial de Android para empezar a ver avisos recientes.';list.append(empty);return;}
    items.forEach(item=>{const row=document.createElement('article');row.className='notification-row';const app=document.createElement('span');app.className='notification-app';app.textContent=String(item.app||'Aplicación');const title=document.createElement('strong');title.textContent=String(item.title||'Notificación');const body=document.createElement('small');body.textContent=String(item.text||'');const date=document.createElement('small');date.textContent=item.postedAt?new Date(Number(item.postedAt)).toLocaleString('es-AR'):'Fecha no disponible';row.append(app,title,body,date);list.append(row);});
  }
  $('notificationAccessBtn')?.addEventListener('click',()=>{if(window.JarvisNative?.openNotificationAccessSettings)window.JarvisNative.openNotificationAccessSettings();else showToast('El acceso a notificaciones requiere la aplicación Android.');});
  $('notificationRefreshBtn')?.addEventListener('click',renderNotifications);
  $('notificationClearBtn')?.addEventListener('click',()=>{if(!confirm('¿Borrar todos los avisos recientes guardados por JARVIS?'))return;const result=window.JarvisNative?.clearRecentNotifications?.();if(result==='OK'){renderNotifications();showToast('Avisos eliminados.');}else showToast('No se pudieron borrar los avisos en esta versión.');});
  window.onJarvisNativeNotificationsUpdated=()=>{if($('view-notifications')?.classList.contains('active'))renderNotifications();};

  // Notification access and Android overlay are opt-in; opening the system panel never grants permission silently.
  const notificationQuickButton=$('screenViewBtn');
  if(notificationQuickButton){/* screen capture remains a separate, session-based consent flow */}
  document.body.classList.toggle('driving-mode',!!state.drivingMode);
  renderAgentPlan();
  window.JarvisHost={state:()=>state,persist,showToast,addMessage,speak,stopSpeechOutput,addTask,addMemory,addTimer,normalize,sendMessage,activateRoutine,goView};

  // La PWA solo puede vigilar temporizadores mientras se ejecuta; la app nativa agrega voz/Keystore, pero alarmas exactas requieren pruebas del dispositivo.
})();