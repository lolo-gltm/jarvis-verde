/* JARVIS Verde 2.9.4 — una sola interfaz principal, controlada por voz. */
(function(){
  'use strict';
  var $=function(id){return document.getElementById(id);};
  var root=null, canvas=null, ctx=null, points=[], angle=0, energy=0, reduced=false, lastSignature='';
  function userName(){
    var h=$('helloTitle'), m=h&&/Hola,\s*(.+?)\.?$/.exec(h.textContent||'');
    var name=m&&m[1];
    if(!name||/huésped/i.test(name)){var i=$('settingsName');name=(i&&i.value)||name||'';}
    return /^huésped$/i.test(name||'')?'':name;
  }
  function greeting(){
    var hour=new Date().getHours();
    var part=hour<6?'Buenas noches':hour<13?'Buenos días':hour<20?'Buenas tardes':'Buenas noches';
    var name=userName();
    return part+(name?', '+name:'')+'.';
  }
  function build(){
    if($('minHome')){root=$('minHome');return;}
    root=document.createElement('main');
    root.id='minHome';
    root.setAttribute('aria-label','Interfaz principal de JARVIS');
    root.innerHTML=
      '<header class="m-head"><div class="m-title">JARVIS</div><div class="m-subtitle">ASISTENTE PERSONAL</div></header>'+
      '<section class="m-orbwrap" aria-label="Estado del asistente"><canvas id="minOrb" width="480" height="480" aria-hidden="true"></canvas><div class="m-state" id="mState" role="status" aria-live="polite">Listo para escucharte.</div></section>'+
      '<section class="m-empty" id="mEmpty"><div class="m-greet" id="mGreet"></div><p class="m-hint">Tu asistente. Una sola pantalla. Todo por voz.</p></section>'+
      '<section class="m-chat" id="mChat" aria-label="Conversación"><div class="m-log" id="mLog" aria-live="polite"></div></section>'+
      '<section class="m-pending" id="mPending" hidden aria-live="polite"></section>'+
      '<footer class="m-actions"><button class="m-mic" id="mMic" type="button" aria-label="Hablar con JARVIS"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5M8.5 21.5h7"/></svg><span>HABLAR CON JARVIS</span></button><p class="m-privacy">El micrófono se activa cuando lo tocás.</p></footer>';
    document.body.appendChild(root);
    canvas=$('minOrb');
    ctx=canvas&&canvas.getContext?canvas.getContext('2d'):null;
  }
  function escapeText(value){
    return String(value).replace(/[&<>"']/g,function(ch){
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch];
    });
  }
  function readMessages(){
    var rows=document.querySelectorAll('#chatLog .message'), result=[];
    for(var i=0;i<rows.length;i++){
      var row=rows[i], bubble=row.querySelector('.bubble');
      if(!bubble)continue;
      var text='';
      for(var k=0;k<bubble.childNodes.length;k++){
        if(bubble.childNodes[k].nodeType===3)text+=bubble.childNodes[k].textContent;
      }
      if(!row.classList.contains('user')&&!result.length&&/^Soy JARVIS\. Estoy listo para ayudarte/i.test(text.trim()))continue;
      result.push({me:row.classList.contains('user'),error:row.classList.contains('error'),text:text.trim()});
    }
    return result.slice(-18);
  }
  function render(){
    if(!root)return;
    var all=readMessages();
    var signature=all.map(function(m){return (m.me?'u':'a')+(m.error?'!':'')+m.text;}).join('\u0001')+'|'+userName();
    $('mGreet').textContent=greeting();
    root.classList.toggle('has-chat',all.length>0);
    if(signature===lastSignature)return;
    lastSignature=signature;
    var html='';
    for(var i=0;i<all.length;i++){
      var item=all[i];
      html+='<div class="m-who'+(item.me?' me':'')+'">'+(item.me?escapeText(userName()||'Tú'):'JARVIS')+'</div>';
      html+='<div class="m-b '+(item.me?'me':'ai')+(item.error?' err':'')+'">'+escapeText(item.text)+'</div>';
    }
    var last=all[all.length-1];
    if(last&&last.error)html+='<button class="m-retry" id="mRetry" type="button">Reintentar respuesta</button>';
    $('mLog').innerHTML=html;
    $('mLog').scrollTop=$('mLog').scrollHeight;
    var retry=$('mRetry');
    if(retry)retry.addEventListener('click',function(){
      var legacy=document.querySelector('#chatLog button[aria-label="Reintentar respuesta de Groq"]');
      if(legacy)legacy.click();
    });
  }
  function stateText(){
    var classes=document.body.classList;
    if(classes.contains('listening'))return 'Escuchando…';
    if(classes.contains('thinking'))return 'Procesando tu pedido…';
    if(classes.contains('speaking'))return 'JARVIS está respondiendo…';
    if(!navigator.onLine)return 'Sin conexión. Las funciones locales siguen disponibles.';
    return 'Listo para escucharte.';
  }
  function updateState(){
    var state=$('mState');
    if(!state)return;
    var value=stateText();
    if(state.textContent!==value)state.textContent=value;
    var mic=$('mMic');
    if(mic){
      mic.classList.toggle('active',document.body.classList.contains('listening'));
      mic.setAttribute('aria-label',document.body.classList.contains('listening')?'Detener escucha':'Hablar con JARVIS');
    }
  }
  function renderPending(){
    var target=$('mPending'), source=$('pendingAction'), project=$('projectEdits');
    if(!target)return;
    var pendingCard=source&&source.querySelector('.action-card');
    var hasExternal=!!(source&&!source.hidden&&pendingCard);
    var hasProject=!!(project&&!project.hidden);
    if(!hasExternal&&!hasProject){target.hidden=true;target.textContent='';return;}
    target.textContent='';
    if(hasExternal){
      var title=pendingCard.querySelector('b'), description=pendingCard.querySelector('p');
      var link=pendingCard.querySelector('a'), cancel=pendingCard.querySelector('button');
      var heading=document.createElement('strong');
      heading.textContent=title?title.textContent:'Acción pendiente';
      var detail=document.createElement('p');
      detail.textContent=description?description.textContent:'Revisá esta acción antes de continuar.';
      var actions=document.createElement('div');
      actions.className='m-pending-actions';
      var open=document.createElement('button');
      open.type='button';open.className='m-confirm';
      open.textContent=link&&link.href.indexOf('tel:')===0?'Abrir teléfono':link&&link.href.indexOf('sms:')===0?'Abrir mensajes':'Abrir';
      open.addEventListener('click',function(){if(link)link.click();target.hidden=true;});
      var stop=document.createElement('button');
      stop.type='button';stop.className='m-cancel';stop.textContent='Cancelar';
      stop.addEventListener('click',function(){if(cancel)cancel.click();target.hidden=true;});
      actions.append(open,stop);
      target.append(heading,detail,actions);
      target.hidden=false;
      return;
    }
    var count=$('projectEditsCount');
    var heading=document.createElement('strong');
    heading.textContent='Cambios propuestos para el proyecto';
    var detail=document.createElement('p');
    detail.textContent='JARVIS preparó '+(count?count.textContent:'varios')+' cambio(s). Aplicar abre la confirmación de Android; no se escribe nada antes de tu aprobación.';
    var actions=document.createElement('div');
    actions.className='m-pending-actions';
    var apply=document.createElement('button');
    apply.type='button';apply.className='m-confirm';apply.textContent='Aplicar cambios';
    apply.addEventListener('click',function(){
      var button=$('projectApplyBtn');
      if(button&&!button.disabled){button.click();target.hidden=true;}
    });
    var discard=document.createElement('button');
    discard.type='button';discard.className='m-cancel';discard.textContent='Descartar';
    discard.addEventListener('click',function(){
      var button=$('projectDiscardBtn');
      if(button)button.click();
      target.hidden=true;
    });
    actions.append(apply,discard);
    target.append(heading,detail,actions);
    target.hidden=false;
  }
  function stopLegacyBubble(){
    try{
      var bridge=window.JarvisNative;
      if(!bridge||typeof bridge.setFloatingBubble!=='function')return;
      var active=false;
      if(typeof bridge.floatingBubbleStatus==='function'){
        try{var status=JSON.parse(bridge.floatingBubbleStatus());active=!!(status&&status.active);}catch(_){}
      }
      if(active)bridge.setFloatingBubble(false);
    }catch(_){}
  }
  function tapMicrophone(){
    if(document.body.classList.contains('speaking')){
      try{if(window.JarvisNative&&typeof window.JarvisNative.stopSpeaking==='function')window.JarvisNative.stopSpeaking();}catch(_){}
      try{if(window.speechSynthesis)window.speechSynthesis.cancel();}catch(_){}
      document.body.classList.remove('speaking');
    }
    var mic=$('micBtn');
    if(mic)mic.click();
  }
  function initOrb(){
    if(!canvas||!ctx)return;
    var count=480;
    for(var i=0;i<count;i++){
      var y=1-2*(i+.5)/count, radius=Math.sqrt(1-y*y), theta=Math.PI*(1+Math.sqrt(5))*i;
      points.push([Math.cos(theta)*radius,y,Math.sin(theta)*radius,Math.random()]);
    }
    try{reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;}catch(_){}
    window.requestAnimationFrame(drawOrb);
  }
  function drawOrb(time){
    if(root&&getComputedStyle(root).display!=='none'&&ctx){
      var classes=document.body.classList;
      var active=classes.contains('listening')?1:classes.contains('thinking')?.72:classes.contains('speaking')?.86:0;
      energy+=(active-energy)*.055;
      if(!reduced)angle+=.003+energy*.01;
      var w=canvas.width, radius=w*.39*(1+Math.sin(time/250)*.025*energy);
      ctx.clearRect(0,0,w,w);
      var ca=Math.cos(angle),sa=Math.sin(angle);
      for(var i=0;i<points.length;i++){
        var point=points[i], x=point[0]*ca+point[2]*sa, z=-point[0]*sa+point[2]*ca, y=point[1], depth=(z+1)/2;
        var wobble=1+energy*.06*Math.sin(time/190+point[3]*12);
        var px=w/2+x*radius*wobble, py=w/2+y*radius*wobble;
        ctx.globalAlpha=.2+.8*depth;
        ctx.fillStyle=classes.contains('listening')?'#b8ffe0':classes.contains('thinking')?'#72ffc2':classes.contains('speaking')?'#a5ffdc':'#00d98a';
        ctx.beginPath();ctx.arc(px,py,(.8+depth*2)*(w/480)*1.2,0,Math.PI*2);ctx.fill();
      }
      ctx.globalAlpha=1;
      if(energy>.04){
        ctx.strokeStyle='#00f59b';ctx.lineWidth=1.6;
        for(var ring=0;ring<3;ring++){
          var progress=(time/1700+ring/3)%1;
          ctx.globalAlpha=(1-progress)*.34*energy;
          ctx.beginPath();ctx.arc(w/2,w/2,w*(.4+progress*.1),0,Math.PI*2);ctx.stroke();
        }
        ctx.globalAlpha=1;
      }
    }
    updateState();
    window.requestAnimationFrame(drawOrb);
  }
  function setupOpen(){
    var overlay=$('setupOverlay');
    return !!overlay&&overlay.classList.contains('show');
  }
  function sync(){
    var enabled=document.body.classList.contains('ui-min');
    var home=enabled&&!setupOpen()&&window.__JARVIS_TEST_MODULES__!==true;
    document.body.classList.toggle('min-home-on',home);
    if(enabled)render();
  }
  function init(){
    stopLegacyBubble();
    build();initOrb();
    var mic=$('mMic');
    if(mic)mic.addEventListener('click',tapMicrophone);
    var chat=$('chatLog');
    if(chat)new MutationObserver(render).observe(chat,{childList:true,subtree:true,characterData:true});
    var hello=$('helloTitle');
    if(hello)new MutationObserver(render).observe(hello,{childList:true,subtree:true,characterData:true});
    var pending=$('pendingAction');
    if(pending)new MutationObserver(renderPending).observe(pending,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['hidden','href','class','style','aria-hidden']});
    var projectEdits=$('projectEdits');
    if(projectEdits)new MutationObserver(renderPending).observe(projectEdits,{childList:true,subtree:true,attributes:true,characterData:true,attributeFilter:['hidden','disabled']});
    document.body.classList.add('ui-min');
    var observer=new MutationObserver(sync);
    observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['class','hidden']});
    window.addEventListener('online',updateState);
    window.addEventListener('offline',updateState);
    window.setInterval(sync,1200);
    sync();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
  else init();
})();