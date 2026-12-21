/* JARVIS — interfaz MINIMAL: capa que espeja el chat real y delega en los controles existentes. */
(function(){
  'use strict';
  var KEY='jarvis-ui-theme';
  function pref(){ try{ return localStorage.getItem(KEY)||'min'; }catch(e){ return 'min'; } }
  function setPref(v){ try{ localStorage.setItem(KEY,v); }catch(e){} }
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
      '<div class="m-menu" id="mMenu"><button data-a="new">Nueva conversación</button><button data-a="sum">Resumen del día</button><button data-a="tasks">Tareas</button><button data-a="memory">Memoria</button><button data-a="agent">Modo agente</button><button data-a="theme">Cambiar a interfaz ASTRA</button></div>'+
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
    $('minOrb').onclick=function(){ click('#micBtn'); };
    $('mMic').onclick=function(){ click('#micBtn'); };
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
      else if(a==='theme'){ setTheme('astra'); }
      else goto(a);
    };
    root.addEventListener('click',tabClick); $('mTabsG').addEventListener('click',tabClick);
    $('mLog').addEventListener('click',function(e){ var c=e.target.closest('.m-chip'); if(c) send(c.dataset.q); });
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
      var W=cv.width, R=W*.40*(1+Math.sin(t/260)*.03*energy);
      cx.clearRect(0,0,W,W);
      var ca=Math.cos(ang), sa=Math.sin(ang);
      for(var i=0;i<N;i++){
        var p=pts[i], x=p[0]*ca+p[2]*sa, z=-p[0]*sa+p[2]*ca, y=p[1];
        var wob=1+energy*.07*Math.sin(t/180+p[3]*12);
        var sx=W/2+x*R*wob, sy=W/2+y*R*wob, d=(z+1)/2;
        cx.globalAlpha=.25+.75*d; cx.fillStyle='#f4f4fb';
        cx.beginPath(); cx.arc(sx,sy,(.9+d*1.9)*(W/480)*1.1,0,6.283); cx.fill();
      }
      cx.globalAlpha=1;
      var st=$('mState'); if(st){ var tx=stateText(); if(st.textContent!==tx) st.textContent=tx; }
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
    var th=$('mMenu')&&$('mMenu').querySelector('[data-a=theme]'); if(th) th.textContent='Cambiar a interfaz ASTRA';
    if(on) render();
  }
  function setTheme(v){
    setPref(v); document.body.classList.toggle('ui-min',v==='min'); sync();
    var b=document.querySelectorAll('[data-ui]'); for(var i=0;i<b.length;i++) b[i].setAttribute('aria-pressed',b[i].dataset.ui===v?'true':'false');
  }
  function settingsSwitch(){
    var host=document.getElementById('saveProfileBtn'); if(!host||document.getElementById('uiSwitch')) return;
    var d=document.createElement('div'); d.id='uiSwitch'; d.innerHTML='<label class="setup-label">INTERFAZ</label><div class="ui-switch"><button type="button" class="pill" data-ui="min">Minimal</button><button type="button" class="pill" data-ui="astra">ASTRA</button></div>';
    host.parentNode.insertBefore(d,host);
    d.addEventListener('click',function(e){ var b=e.target.closest('[data-ui]'); if(b) setTheme(b.dataset.ui); });
    setTheme(pref());
  }
  function init(){
    build(); initOrb(); settingsSwitch();
    document.body.classList.toggle('ui-min',pref()==='min');
    var mo=new MutationObserver(function(){ sync(); });
    mo.observe(document.body,{subtree:true,attributes:true,attributeFilter:['class','hidden']});
    var cl=$('chatLog'); if(cl) new MutationObserver(render).observe(cl,{childList:true,subtree:true,characterData:true});
    var ht=$('helloTitle'); if(ht) new MutationObserver(render).observe(ht,{childList:true,characterData:true,subtree:true});
    setInterval(sync,1500); sync();
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init); else init();
})();
