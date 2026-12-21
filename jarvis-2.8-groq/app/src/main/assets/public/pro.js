/* JARVIS Astra 2.6 PRO — ripple y háptica en botones. */
(function(){
  'use strict';
  var sel = '.pill,.primary,.back-btn,.launch-tile,.replica-hit';
  function vib(){ try{ if(navigator.vibrate) navigator.vibrate(12); }catch(e){} }
  document.addEventListener('pointerdown', function(ev){
    var b = ev.target && ev.target.closest ? ev.target.closest(sel) : null;
    if(!b || b.disabled) return;
    vib();
    if(b.classList.contains('replica-hit')) return;
    if(matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2;
    var s = document.createElement('span');
    s.className = 'pro-ripple';
    s.style.cssText = 'width:'+d+'px;height:'+d+'px;left:'+(ev.clientX-r.left-d/2)+'px;top:'+(ev.clientY-r.top-d/2)+'px';
    b.appendChild(s);
    setTimeout(function(){ s.remove(); }, 600);
  }, {passive:true});
})();

/* ===== Barra de navegación HUD + tarjeta "Hoy" ===== */
(function(){
  'use strict';
  var I = {
    home:'<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>',
    tasks:'<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1.3 1.3L7 5M3.5 12l1.3 1.3L7 11M3.5 18l1.3 1.3L7 17"/>',
    mic:'<rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5"/>',
    memory:'<path d="M12 3a6 6 0 0 0-6 6c0 2 1 3.2 1.8 4.4.5.8.7 1.5.7 2.6h7c0-1.1.2-1.8.7-2.6C17 12.2 18 11 18 9a6 6 0 0 0-6-6z"/><path d="M9.5 19h5M10.5 21.5h3"/>',
    settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M18.5 5.5l-1.8 1.8M7.3 16.7l-1.8 1.8"/>'
  };
  function svg(k){ return '<svg viewBox="0 0 24 24" aria-hidden="true">'+I[k]+'</svg>'; }
  function go(v){
    var els = document.querySelectorAll('[data-view="'+v+'"]');
    for(var i=0;i<els.length;i++){ if(!els[i].closest('#proTabs')){ els[i].click(); return; } }
  }
  function build(){
    if(document.getElementById('proTabs')) return;
    var n = document.createElement('nav');
    n.id = 'proTabs'; n.className = 'pro-tabs'; n.setAttribute('aria-label','Navegación principal');
    n.innerHTML =
      '<button type="button" data-go="chat"><i>'+svg('home')+'</i><span>Inicio</span></button>'+
      '<button type="button" data-go="tasks"><i>'+svg('tasks')+'</i><span>Hoy</span></button>'+
      '<button type="button" class="pro-mic" data-mic="1" aria-label="Hablar con JARVIS"><i>'+svg('mic')+'</i></button>'+
      '<button type="button" data-go="memory"><i>'+svg('memory')+'</i><span>Memoria</span></button>'+
      '<button type="button" data-go="settings"><i>'+svg('settings')+'</i><span>Ajustes</span></button>';
    n.addEventListener('click', function(e){
      var b = e.target.closest('button'); if(!b) return;
      if(b.dataset.mic){ var m = document.getElementById('micBtn'); if(m) m.click(); return; }
      go(b.dataset.go);
    });
    document.body.appendChild(n);
  }
  function sync(){
    var a = document.querySelector('.view.active'), id = a ? a.id.replace('view-','') : 'chat';
    var n = document.getElementById('proTabs'); if(!n) return;
    document.body.classList.toggle('pro-has-tabs', id !== 'chat');
    var btns = n.querySelectorAll('[data-go]');
    for(var i=0;i<btns.length;i++){
      var on = btns[i].dataset.go === id;
      btns[i].classList.toggle('on', on);
      if(on) btns[i].setAttribute('aria-current','page'); else btns[i].removeAttribute('aria-current');
    }
    if(id === 'tasks') hoyCard();
  }
  function hoyCard(){
    var v = document.getElementById('view-tasks'); if(!v) return;
    var c = document.getElementById('proHoy');
    if(!c){
      c = document.createElement('div'); c.id = 'proHoy'; c.className = 'pro-hoy';
      c.innerHTML = '<div><small>RESUMEN DE HOY</small><b id="proHoyTitle">Buen día.</b><span id="proHoyLine"></span></div><button type="button" class="primary" id="proHoyBtn">Pedir resumen</button>';
      var after = v.querySelector('.back-row'); if(after) after.after(c); else v.prepend(c);
      c.querySelector('#proHoyBtn').addEventListener('click', function(){
        go('dashboard');
        setTimeout(function(){ var b = document.getElementById('buildDailyBriefing'); if(b) b.click(); }, 250);
      });
    }
    var h = new Date().getHours();
    document.getElementById('proHoyTitle').textContent = h < 6 ? 'Buenas noches.' : h < 13 ? 'Buenos días.' : h < 20 ? 'Buenas tardes.' : 'Buenas noches.';
    var t = document.getElementById('taskCounter');
    document.getElementById('proHoyLine').textContent = t ? t.textContent : '';
  }
  function init(){
    build(); sync();
    new MutationObserver(sync).observe(document.body, {subtree:true, attributes:true, attributeFilter:['class'], childList:false});
    var t = document.getElementById('taskCounter');
    if(t) new MutationObserver(function(){ hoyCard(); }).observe(t, {childList:true, characterData:true, subtree:true});
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
