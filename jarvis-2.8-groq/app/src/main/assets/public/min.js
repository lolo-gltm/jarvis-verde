/* JARVIS — interfaz MINIMAL: capa que espeja el chat real y delega en los controles existentes. */
(function(){
  'use strict';
  var $=function(id){ return document.getElementById(id); };
  var ic={
    clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    kb:'<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M6.5 14h11"/>',
    mic:'<rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',
    cube:'<path d="M12 3 20 7.5v9L12 21 4 16.5v-9z"/><path d="M12 12 4 7.5M12 12l8-4.5M12 12v9"/>',
    list:'<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1.3 1.3L7 5M3.5 12l1.3 1.3L7 11M3.5 18l1.3 1.3L7 17"/>',
    brain:'<path d="M12 3a6 6 0 0 0-6 6c0 2 1 3.2 1.8 4.4.5.8.7 1.5.7 2.6h7c0-1.1.2-1.8.7-2.6C17 12.2 18 11 18 9a6 6 0 0 0-6-6z"/><path d="M9.5 19h5M10.5 21.5h3"/>'
  };
  function s(k){ return '<svg viewBox="0 0 24 24" aria-hidden="true">'+ic[k]+'</svg>'; }
  function tabsHtml(){
    return '<button class="m-tab" data-t="chat">'+s('cube')+'<span>Jarvis</span></button>'+
           '<button class="m-tab" data-t="tasks">'+s('list')+'<span>Hoy</span></button>'+
           '<button class="m-tab" data-t="memory">'+s('brain')+'<span>Memoria</span></button>';
  }
  var root, msgs=[], typing=false;

  function userName(){
    var h=$('helloTitle'), m=h&&/Hola,\s*(.+?)\.?$/.exec(h.textContent||'');
    var n=m&&m[1]; if(!n||/huésped/i.test(n)){ var i=$('settingsName'); n=(i&&i.value)||n||''; }
    return /^huésped$/i.test(n||'')?'':(n||'');
  }
  function greet(){
    var h=new Date().getHours(), g=h<6?'Buenas noches':h<13?'Buenos días':h<20?'Buenas tardes':'Buenas noches', n=userName();
    return g+(n?', '+n:'')+'.';
  }
  function build(){
    root=document.createElement('div'); root.id='minHome';
    root.innerHTML=
      '<div class="m-head"><button id="mHist" aria-label="Historial">'+s('clock')+'</button><div class="m-title">Jarvis</div><button id="mSet" aria-label="Ajustes">'+s('gear')+'</button></div>'+
      '<div class="m-orbwrap"><canvas id="minOrb" width="480" height="480" aria-label="Tocá para hablar" role="button"></canvas><div class="m-state" id="mState"></div></div>'+
      '<div class="m-empty"><div class="m-greet" id="mGreet"></div><button class="m-sub" id="mSum">Pedí tu resumen del día</button></div>'+
      '<div class="m-chat"><div class="m-log" id="mLog" aria-live="polite"></div></div>'+
      '<form class="m-form" id="mForm"><input id="mIn" maxlength="600" placeholder="Escribí una orden o pregunta" aria-label="Escribir" autocomplete="off"><button type="submit" aria-label="Enviar">➤</button></form>'+
      '<button class="m-write" id="mWrite">'+s('kb')+'<span>Escribir</span></button>'+
      '<div class="m-actions"><button class="m-mic" id="mMic" aria-label="Hablar con JARVIS">'+s('mic')+'</button><button class="m-plus" id="mPlus" aria-label="Más opciones">'+s('plus')+'</button></div>'+
      '<div class="m-menu" id="mMenu"><button data-a="diag">Diagnóstico JARVIS</button><button data-a="photo">Analizar una foto</button><button data-a="voice">Cambiar voz</button><button data-a="new">Nueva conversación</button><button data-a="conv">Conversación continua</button><button data-a="morning">Buenos días (con clima)</button><button data-a="wa">WhatsApp</button><button data-a="maps">Maps</button><button data-a="music">Música</button><button data-a="sum">Resumen del día</button><button data-a="tasks">Tareas</button><button data-a="memory">Memoria</button><button data-a="agent">Modo agente</button></div>'+
      '<nav class="m-tabs" id="mTabs" aria-label="Navegación">'+tabsHtml()+'</nav>';
    document.body.appendChild(root);
    var g=document.createElement('nav'); g.className='m-tabs global'; g.id='mTabsG'; g.setAttribute('aria-label','Navegación'); g.innerHTML=tabsHtml(); document.body.appendChild(g);
    wire();
  }
  function click(sel){ var e=document.querySelector(sel); if(e) e.click(); }
  function goto(v){
    if(v==='chat'){ document.body.classList.remove('min-fresh'); }
    var els=document.querySelectorAll('[data-view="'+v+'"]');
    for(var i=0;i<els.length;i++){ if(!els[i].closest('.m-tabs')&&!els[i].closest('#proTabs')){ els[i].click(); return; } }
  }
  function send(text){
    text=String(text||'').trim(); if(!text) return;
    var f=$('textCommandForm'), i=$('messageInput'); if(!f||!i) return;
    i.value=text; if(f.requestSubmit) f.requestSubmit(); else f.dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));
  }
  function wire(){
    $('mHist').onclick=function(){ click('#sheetBtn'); };
    $('mSet').onclick=function(){ goto('settings'); };
    $('minOrb').onclick=interrupt;
    $('mMic').onclick=interrupt;
    $('mSum').onclick=function(){ goto('dashboard'); setTimeout(function(){ click('#buildDailyBriefing'); },250); };
    $('mWrite').onclick=function(){ typing=true; root.classList.add('typing'); setTimeout(function(){ $('mIn').focus(); },30); };
    $('mForm').onsubmit=function(e){ e.preventDefault(); var v=$('mIn').value; $('mIn').value=''; root.classList.remove('typing'); document.body.classList.remove('min-fresh'); send(v); };
    $('mIn').onblur=function(){ setTimeout(function(){ if(!$('mIn').value) root.classList.remove('typing'); },150); };
    $('mPlus').onclick=function(e){ e.stopPropagation(); $('mMenu').classList.toggle('open'); };
    document.addEventListener('click',function(){ var m=$('mMenu'); if(m) m.classList.remove('open'); });
    $('mMenu').onclick=function(e){
      var b=e.target.closest('button'); if(!b) return; var a=b.dataset.a;
      if(a==='new'){ document.body.classList.add('min-fresh'); render(); }
      else if(a==='sum') $('mSum').click();
      else if(a==='diag') diagnostics();
      else if(a==='photo') photo();
      else if(a==='voice'){ var v=window.JarvisNative.nextVoice(); note(v); window.JarvisNative.speakText('Así suena mi voz. '+v,1); }
      else if(a==='conv') conversation();
      else if(a==='morning') morning();
      else if(a==='wa') shortcut('whatsapp');
      else if(a==='maps') shortcut('maps');
      else if(a==='music'){ send('abrir spotify'); goto('actions'); }
      else goto(a);
    };
    root.addEventListener('click',tabClick); $('mTabsG').addEventListener('click',tabClick);
    $('mLog').addEventListener('click',function(e){ var c=e.target.closest('.m-chip'); if(c) send(c.dataset.q); });
  }
  var talking=false, level=0, wantCity='';
  function native(name){ return window.JarvisNative&&typeof window.JarvisNative[name]==='function'; }
  function note(t){ var st=$('mState'); if(st) st.textContent=t; }
  function shortcut(n){ click('[data-launcher-action="'+n+'"]'); goto('actions'); }
  function conversation(){
    if(!native('startConversation')){ alert('La conversación continua necesita la app recompilada.'); return; }
    if(talking) window.JarvisNative.stopConversation(); else window.JarvisNative.startConversation();
  }
  window.onJarvisNativeConversation=function(on){ talking=!!on; };
  window.onJarvisNativeRms=function(v){ level=Number(v)||0; };
  function morning(){
    send('resumen del dia');
    if(!native('fetchWeather')) return;
    try{ wantCity=localStorage.getItem('jarvis-city')||''; }catch(e){}
    if(!wantCity){ wantCity=(prompt('¿De qué ciudad querés el clima?')||'').trim(); try{ localStorage.setItem('jarvis-city',wantCity); }catch(e){} }
    if(wantCity) window.JarvisNative.fetchWeather(wantCity);
  }
  window.onJarvisNativeWeather=function(text){
    var bat=$('replicaBattery'), full=String(text)+(bat&&/\d/.test(bat.textContent)?' Batería al '+bat.textContent+'.':'');
    note(full);
    var day=readMsgs().filter(function(m){return !m.me;}).pop(); if(day) full=day.text+' '+full;
    if(native('speakText')) window.JarvisNative.speakText(full,1);
  };
  /* vuelve a escuchar cuando terminó la respuesta */
  var quiet=0;
  setInterval(function(){
    if(!talking){ quiet=0; return; }
    var c=document.body.classList;
    if(c.contains('listening')||c.contains('thinking')||c.contains('speaking')){ quiet=0; return; }
    if(++quiet>=4){ quiet=0; window.JarvisNative.startVoiceCommand(); }
  },600);
  window.addEventListener('offline',function(){ note('Sin internet: linterna, alarmas y temporizadores siguen disponibles.'); });
  window.addEventListener('online',function(){ note(''); });
  function interrupt(){
    if(document.body.classList.contains('speaking')){ try{ window.JarvisNative.stopSpeaking(); }catch(e){} document.body.classList.remove('speaking'); }
    click('#micBtn');
  }
  function store(k,d){ try{ return JSON.parse(localStorage.getItem(k))||d; }catch(e){ return d; } }
  function save(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} }
  function usage(){ var u=store('jarvis-usage',{}), day=new Date().toDateString(); return u.day===day?u:{day:day,ok:0,fail:0}; }
  var testing=null;
  function track(){
    var next=window.onJarvisNativeAIResult;
    window.onJarvisNativeAIResult=function(id,json){
      var r={}; try{ r=JSON.parse(json); }catch(e){}
      var u=usage(); u[r.ok?'ok':'fail']++; save('jarvis-usage',u);
      if(!r.ok){ var l=store('jarvis-errors',[]); l.unshift(new Date().toLocaleString('es-AR')+' · '+String(r.error||'Respuesta inválida').replace(/gsk_[\w-]+/g,'[clave oculta]').slice(0,160)); save('jarvis-errors',l.slice(0,5)); }
      if(testing&&String(id)===testing.id){ testing.done(r); testing=null; return; }
      if(next) next(id,json);
    };
  }
  function read(name){ try{ return JSON.parse(window.JarvisNative[name]()); }catch(e){ return null; } }
  function diagnostics(){
    var old=$('mDiag'); if(old) old.remove();
    var sys=read('systemStatus')||{}, key=read('groqKeyStatus')||{}, u=usage();
    function yes(v){ return v===true?'Sí':v===false?'No':'Sin dato'; }
    var mem=($('memoryCount')&&$('memoryCount').textContent)||'0';
    var rows=[['Versión',sys.versionName||'Sin dato'],['Clave de Groq',yes(key.configured)],['Modelo de texto',($('groqModel')&&$('groqModel').value)||'openai/gpt-oss-120b'],['Modelo de visión','qwen/qwen3.8-27b'],['Internet',yes(navigator.onLine)],['Reconocimiento de voz',native('startVoiceCommand')?'Disponible en la app':'No disponible'],['Voz hablada',native('speakText')?'Disponible en la app':'No disponible'],['Micrófono permitido',yes(sys.micGranted)],['Recuerdos guardados',String(mem)],['Agente',window.JarvisAgent?'Cargado':'No cargado'],['Consultas hoy',u.ok+' bien, '+u.fail+' con error']];
    var errs=store('jarvis-errors',[]);
    var d=document.createElement('div'); d.id='mDiag'; d.className='m-diag';
    d.innerHTML='<div class="m-diag-card"><h2>Diagnóstico JARVIS</h2>'+rows.map(function(r){return '<p><span>'+esc(r[0])+'</span><b>'+esc(r[1])+'</b></p>';}).join('')+'<h3>Últimos errores</h3>'+(errs.length?errs.map(function(e){return '<small>'+esc(e)+'</small>';}).join(''):'<small>Ninguno registrado.</small>')+'<small id="mTestOut"></small><div><button id="mTest">Probar Groq (usa 1 consulta)</button><button id="mClose">Cerrar</button></div></div>';
    document.body.appendChild(d);
    $('mClose').onclick=function(){ d.remove(); };
    $('mTest').onclick=function(){
      var out=$('mTestOut');
      if(!native('askGroq')){ out.textContent='Solo funciona en la app.'; return; }
      out.textContent='Probando…';
      testing={id:'diag-'+Date.now(),done:function(r){ out.textContent=r.ok?'Groq respondió correctamente.':'Falló: '+String(r.error||'').slice(0,160); }};
      window.JarvisNative.askGroq(JSON.stringify({requestId:testing.id,messages:[{role:'user',content:'Respondé solo: ok'}],maxTokens:256}));
    };
  }
  function card(title,text){
    var old=$('mCard'); if(old) old.remove();
    var d=document.createElement('div'); d.id='mCard'; d.className='m-diag';
    d.innerHTML='<div class="m-diag-card"><h2>'+esc(title)+'</h2><small>'+esc(text)+'</small><div><button>Cerrar</button></div></div>';
    d.querySelector('button').onclick=function(){ d.remove(); try{ window.JarvisNative.stopSpeaking(); }catch(e){} };
    document.body.appendChild(d);
  }
  function photo(){
    var f=document.createElement('input'); f.type='file'; f.accept='image/*';
    f.onchange=function(){
      var file=f.files&&f.files[0]; if(!file) return;
      var img=new Image(), rd=new FileReader();
      img.onerror=function(){ card('Foto','No pude abrir esa imagen.'); };
      img.onload=function(){
        var side=1280, data='';
        do{ var k=Math.min(1,side/Math.max(img.width,img.height)), c=document.createElement('canvas'); c.width=Math.round(img.width*k); c.height=Math.round(img.height*k);
            c.getContext('2d').drawImage(img,0,0,c.width,c.height); data=c.toDataURL('image/jpeg',.75).split(',')[1]; side=Math.round(side*.75); }while(data.length>590000&&side>200);
        var q=prompt('¿Qué querés saber de la foto? (se envía a Groq)','Describí lo que ves y leé el texto si hay.');
        if(q===null) return;
        card('Foto','Analizando…');
        testing={id:'diag-'+Date.now(),done:function(r){ card('Foto',r.ok?r.text:'Falló: '+String(r.error||'').slice(0,200)); if(r.ok&&native('speakText')) window.JarvisNative.speakText(String(r.text).slice(0,900),1); }};
        window.JarvisNative.askGroq(JSON.stringify({requestId:testing.id,messages:[{role:'user',content:q||'Describí la foto.'}],screenImage:{mimeType:'image/jpeg',data:data},maxTokens:1024}));
      };
      rd.onload=function(){ img.src=rd.result; };
      rd.readAsDataURL(file);
    };
    f.click();
  }
  function tabClick(e){ var b=e.target.closest('.m-tab'); if(b) goto(b.dataset.t); }

  function readMsgs(){
    var rows=document.querySelectorAll('#chatLog .message'), out=[];
    for(var i=0;i<rows.length;i++){
      var r=rows[i], b=r.querySelector('.bubble'); if(!b) continue;
      var t=''; for(var k=0;k<b.childNodes.length;k++){ if(b.childNodes[k].nodeType===3) t+=b.childNodes[k].textContent; }
      out.push({me:r.classList.contains('user'),text:t.trim(),err:r.classList.contains('error')});
    }
    return out;
  }
  function chipsFor(last){
    var t=last.text.slice(0,70);
    return [['Otra idea','dame otra idea distinta'],['Más detalle','explicámelo con más detalle'],['Crear tarea','agregá tarea '+t],['Guardar en memoria','recordá que '+t]];
  }
  var sig='';
  function render(){
    if(!root) return;
    var all=readMsgs(), fresh=document.body.classList.contains('min-fresh');
    msgs=fresh?[]:all.slice(-14);
    var key=msgs.map(function(m){return (m.me?'u':'a')+m.text;}).join('\u0001')+'|'+userName();
    $('mGreet').textContent=greet();
    root.classList.toggle('has-chat',msgs.length>1||(msgs.length===1&&msgs[0].me));
    if(key===sig) return; sig=key;
    var log=$('mLog'), name=userName()||'Tú', h='';
    for(var i=0;i<msgs.length;i++){
      var m=msgs[i];
      h+='<div class="m-who'+(m.me?' me':'')+'">'+(m.me?esc(name):'Jarvis')+'</div><div class="m-b '+(m.me?'me':'ai')+(m.err?' err':'')+'">'+esc(m.text)+'</div>';
    }
    var last=msgs[msgs.length-1];
    if(last&&!last.me&&!last.err){
      h+='<div class="m-chips">'+chipsFor(last).map(function(c){return '<button type="button" class="m-chip" data-q="'+esc(c[1])+'">'+esc(c[0])+'</button>';}).join('')+'</div>';
    }
    log.innerHTML=h; log.scrollTop=log.scrollHeight;
  }
  function esc(x){ return String(x).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }

  function stateText(){
    var c=document.body.classList;
    return c.contains('listening')?'Escuchando…':c.contains('thinking')?'Pensando…':c.contains('speaking')?'Hablando…':(msgs.length?'':'');
  }
  /* esfera de puntos (Fibonacci) */
  var cv, cx, pts=[], N=520, ang=0, energy=0, reduce=false;
  function initOrb(){
    cv=$('minOrb'); cx=cv.getContext('2d');
    for(var i=0;i<N;i++){ var y=1-2*(i+.5)/N, r=Math.sqrt(1-y*y), th=Math.PI*(1+Math.sqrt(5))*i; pts.push([Math.cos(th)*r,y,Math.sin(th)*r,Math.random()]); }
    try{ reduce=matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){}
    requestAnimationFrame(draw);
  }
  function draw(t){
    if(root&&getComputedStyle(root).display!=='none'){
      var c=document.body.classList, target=c.contains('listening')?1:c.contains('thinking')?.7:c.contains('speaking')?.85:0;
      energy+=(target-energy)*.06;
      ang+=reduce?0:(.004+energy*.012);
      level*=.92;
      var W=cv.width, R=W*.40*(1+Math.sin(t/260)*.03*energy+level*.12);
      cx.clearRect(0,0,W,W);
      var ca=Math.cos(ang), sa=Math.sin(ang);
      for(var i=0;i<N;i++){
        var p=pts[i], x=p[0]*ca+p[2]*sa, z=-p[0]*sa+p[2]*ca, y=p[1];
        var wob=1+energy*.07*Math.sin(t/180+p[3]*12);
        var sx=W/2+x*R*wob, sy=W/2+y*R*wob, d=(z+1)/2;
        cx.globalAlpha=.25+.75*d; cx.fillStyle=c.contains('listening')?'#00f59b':c.contains('thinking')?'#7ad9c0':c.contains('speaking')?'#9dffc4':'#f4f4fb';
        cx.beginPath(); cx.arc(sx,sy,(.9+d*1.9)*(W/480)*1.1,0,6.283); cx.fill();
      }
      if(energy>.05){ cx.strokeStyle='#00f59b'; cx.lineWidth=2; for(var w=0;w<3;w++){ var q=(t/1400+w/3)%1; cx.globalAlpha=(1-q)*.5*energy; cx.beginPath(); cx.arc(W/2,W/2,W*(.41+q*.085+level*.02),0,6.283); cx.stroke(); } }
      cx.globalAlpha=1;
      var st=$('mState'); if(st){ var tx=stateText(); if(tx!==st.dataset.tx){ st.dataset.tx=tx; st.textContent=tx; } }
    }
    requestAnimationFrame(draw);
  }
  function active(){ var a=document.querySelector('.view.active'); return a?a.id.replace('view-',''):'chat'; }
  function setupOpen(){ var o=document.querySelector('.setup-overlay'); return !!o&&getComputedStyle(o).display!=='none'&&getComputedStyle(o).visibility!=='hidden'; }
  function sync(){
    var on=document.body.classList.contains('ui-min'), v=active();
    var home=on&&v==='chat'&&!setupOpen();
    document.body.classList.toggle('min-home-on',home);
    var tabs=document.querySelectorAll('.m-tab');
    for(var i=0;i<tabs.length;i++){ tabs[i].classList.toggle('on',tabs[i].dataset.t===v); }
    if(on) render();
  }
  function init(){
    build(); initOrb(); 
    if(!native('startConversation')){ var cb=root.querySelector('[data-a=conv]'); if(cb) cb.remove(); }
    track();
    if(!native('nextVoice')) Array.prototype.forEach.call(root.querySelectorAll('[data-a=photo],[data-a=voice]'),function(b){ b.remove(); });
    var heard=window.onJarvisNativeDictationResult;
    window.onJarvisNativeDictationResult=function(t){
      if(talking&&/^\s*(listo|chau|basta)\b/i.test(String(t||''))){ talking=false; window.JarvisNative.stopConversation(); return; }
      if(heard) heard(t);
    };
    document.body.classList.add('ui-min');
    var mo=new MutationObserver(function(){ sync(); });
    mo.observe(document.body,{subtree:true,attributes:true,attributeFilter:['class','hidden']});
    var cl=$('chatLog'); if(cl) new MutationObserver(render).observe(cl,{childList:true,subtree:true,characterData:true});
    var ht=$('helloTitle'); if(ht) new MutationObserver(render).observe(ht,{childList:true,characterData:true,subtree:true});
    setInterval(sync,1500); sync();
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init); else init();
})();
