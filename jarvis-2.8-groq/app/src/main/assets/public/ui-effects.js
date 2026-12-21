/* ===== Panel deslizable + toque en el orbe ===== */
(()=>{
  const sheet=document.getElementById('sheet'),bd=document.getElementById('sheetBackdrop'),btn=document.getElementById('sheetBtn');
  function open(v){sheet.classList.toggle('show',v);bd.classList.toggle('show',v);sheet.setAttribute('aria-hidden',v?'false':'true')}
  btn.addEventListener('click',()=>open(!sheet.classList.contains('show')));
  bd.addEventListener('click',()=>open(false));
  // cerrar al elegir una acción o una vista
  sheet.addEventListener('click',e=>{if(e.target.closest('[data-action],[data-view],#addTimerBtn'))setTimeout(()=>open(false),60)});
  // deslizar hacia abajo para cerrar
  let y0=null;sheet.addEventListener('touchstart',e=>{if(sheet.scrollTop<=0)y0=e.touches[0].clientY},{passive:true});
  sheet.addEventListener('touchmove',e=>{if(y0!==null&&e.touches[0].clientY-y0>70){y0=null;open(false)}},{passive:true});
  sheet.addEventListener('touchend',()=>{y0=null});
  // Tocar el núcleo central = hablar / terminar.
  const core=document.getElementById("coreAssistantBtn");if(core)core.addEventListener("click",()=>{if(mic&&!mic.disabled)mic.click()});
  // tocar el fondo del orbe = hablar / terminar (igual que "TAP TO END")
  const orb=document.getElementById('orbCanvas'),mic=document.getElementById('micBtn');
  if(orb)orb.addEventListener('click',()=>{if(!mic.disabled)mic.click()});
})();

/* Script de interfaz extraído del HTML para permitir CSP sin unsafe-inline. */

/* ===== ASTRA · fecha, semana y telemetría de batería ===== */
(()=>{
 const week=document.getElementById('astroWeek'),dateEl=document.getElementById('heroDate'),dayEl=document.getElementById('heroWeekday'),batteryEl=document.getElementById('heroBattery'),systemEl=document.getElementById('heroSystem');
 const short=['LUN','MAR','MIÉ','JUE','VIE','SÁB','DOM'];
 function updateCalendar(){
  const now=new Date();
  if(dateEl)dateEl.textContent=new Intl.DateTimeFormat('es-AR',{day:'2-digit',month:'short'}).format(now).replace('.','').toUpperCase();
  if(dayEl)dayEl.textContent=new Intl.DateTimeFormat('es-AR',{weekday:'long'}).format(now).toUpperCase();
  if(week){week.textContent='';const monday=new Date(now);monday.setDate(now.getDate()-((now.getDay()+6)%7));for(let i=0;i<7;i++){const d=new Date(monday);d.setDate(monday.getDate()+i);const el=document.createElement('span');el.className='week-day'+(d.toDateString()===now.toDateString()?' active':'');el.textContent=short[i];el.setAttribute('aria-label',new Intl.DateTimeFormat('es-AR',{weekday:'long',day:'numeric'}).format(d));week.append(el);}}
 }
 function updateTelemetry(){
  let status=null;try{if(window.JarvisNative&&typeof window.JarvisNative.systemStatus==='function')status=JSON.parse(window.JarvisNative.systemStatus()||'{}');}catch{}
  if(status&&Number.isFinite(Number(status.battery))){if(batteryEl)batteryEl.textContent=Math.max(0,Math.min(100,Math.round(Number(status.battery))))+'%';if(systemEl)systemEl.textContent=status.charging?'CARGANDO':(status.online?'ANDROID · EN LÍNEA':'ANDROID · LOCAL');}
  else if(batteryEl&&navigator.getBattery){navigator.getBattery().then(b=>{const paint=()=>{batteryEl.textContent=Math.round(b.level*100)+'%';if(systemEl)systemEl.textContent=b.charging?'CARGANDO':'ENERGÍA DEL DISPOSITIVO'};paint();b.addEventListener('levelchange',paint);b.addEventListener('chargingchange',paint);}).catch(()=>{batteryEl.textContent='--%';});}
  else {if(batteryEl)batteryEl.textContent='--%';if(systemEl)systemEl.textContent='ANDROID · LOCAL';}
 }
 updateCalendar();updateTelemetry();document.addEventListener('visibilitychange',()=>{if(!document.hidden){updateCalendar();updateTelemetry();}});
})();

/* ===== NÚCLEO VERDE · malla 3D de ondas + nodos de red neuronal =====
   Esfera de malla (lat/long) desplazada por ruido, nodos luminosos cian/violeta/menta,
   red de partículas alrededor y anillos HUD. Reacciona a: listening / thinking / speaking (clases en <body>). */
(()=>{
 const cv=document.getElementById('orbCanvas');if(!cv)return;const ctx=cv.getContext('2d');
 const TAU=Math.PI*2,reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
 let W=0,H=0,dpr=1,cx=0,cy=0,R=0,last=0,phase=0,env=0,hue=208,hidden=false;
 const LAT=22,LON=42,N=(LAT+1)*LON;
 const base=new Float32Array(N*3);
 for(let i=0,k=0;i<=LAT;i++){const th=Math.PI*i/LAT;for(let j=0;j<LON;j++){const ph=TAU*j/LON;base[k++]=Math.sin(th)*Math.cos(ph);base[k++]=Math.cos(th);base[k++]=Math.sin(th)*Math.sin(ph)}}
 const PX=new Float32Array(N),PY=new Float32Array(N),PZ=new Float32Array(N);
 // sprites de brillo
 function sprite(r,g,b){const s=64,c=document.createElement('canvas');c.width=c.height=s;const x=c.getContext('2d');const gr=x.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);gr.addColorStop(0,`rgba(255,255,255,1)`);gr.addColorStop(.16,`rgba(${r},${g},${b},.95)`);gr.addColorStop(.45,`rgba(${r},${g},${b},.28)`);gr.addColorStop(1,`rgba(${r},${g},${b},0)`);x.fillStyle=gr;x.fillRect(0,0,s,s);return c}
 const SPR=[sprite(58,177,255),sprite(66,218,255),sprite(126,155,255),sprite(190,232,255)];
 // nodos flotantes de la red (coordenadas normalizadas)
 let s=7;const rnd=()=>{s=(s*16807)%2147483647;return s/2147483647};
 const NET=[];for(let i=0;i<64;i++){const a=rnd()*TAU,d=Math.pow(rnd(),.7);NET.push({a,d,x:0,y:0,sp:.00005+rnd()*.00012,z:rnd(),sz:.5+rnd()*1.1,c:rnd()<.5?0:rnd()<.6?1:2,p:rnd()*TAU})}
 const DUST=[];for(let i=0;i<70;i++)DUST.push({x:rnd(),y:rnd(),v:.00001+rnd()*.00003,p:rnd()*TAU,s:.4+rnd()*.9});
 function resize(){const r=cv.getBoundingClientRect();dpr=Math.min(window.devicePixelRatio||1,2);W=Math.max(1,r.width);H=Math.max(1,r.height);cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);cx=W/2;cy=H*.43;R=Math.min(W*.40,H*.29)}
 const nz=(x,y,z,t)=>Math.sin(x*2.3+t*.9+Math.sin(y*1.7+t*.6))*.5+Math.sin(y*3.1-t*.7+z*1.3)*.3+Math.sin(z*2.7+t*.5+x*1.9)*.2;
 function frame(t){
  requestAnimationFrame(frame);if(hidden)return;if(!W)resize();
  const dt=Math.min(40,t-(last||t-16));last=t;
  const b=document.body.classList,L=b.contains('listening'),T=b.contains('thinking'),S=b.contains('speaking');
  const spd=(reduce||document.body.classList.contains('reduce-motion'))?.12:1;phase+=dt*.00022*spd*(T?2.6:L?1.4:1);
  // envolvente de "voz": escuchando=pulso suave, hablando=sílabas irregulares
  const tgt=L?.55+.45*Math.abs(Math.sin(t*.0052)*Math.sin(t*.0023+1)):S?.35+.65*Math.abs(Math.sin(t*.011)*Math.sin(t*.0067)):T?.5:.12;
  env+=(tgt-env)*Math.min(1,dt*.008);
  const th=T?194:L?205:S?214:208;hue+=(th-hue)*.04;
  const A=.07+env*.17;                                     // amplitud de la onda
  const rot=phase,tilt=.38+Math.sin(phase*.7)*.05,cr=Math.cos(rot),sr=Math.sin(rot),ct=Math.cos(tilt),st=Math.sin(tilt);
  const breath=1+Math.sin(t*.0014)*.012+env*.05,f=3.4;
  ctx.clearRect(0,0,W,H);
  // halo
  let g=ctx.createRadialGradient(cx,cy,R*.05,cx,cy,R*1.9);g.addColorStop(0,`hsla(${hue},100%,52%,${.20+env*.18})`);g.addColorStop(.45,`hsla(${hue},90%,35%,.10)`);g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  // polvo
  ctx.globalAlpha=1;for(const d of DUST){d.y-=d.v*dt;if(d.y<0){d.y=1;d.x=rnd()}const a=.15+.25*Math.sin(t*.001+d.p);ctx.fillStyle=`hsla(${hue},100%,80%,${Math.max(0,a)})`;ctx.fillRect(d.x*W,d.y*H,d.s,d.s)}
  // malla: proyectar
  for(let i=0,k=0,n=0;n<N;n++,k+=3){
    const x=base[k],y=base[k+1],z=base[k+2];
    const r=(1+A*nz(x,y,z,phase*3.2))*breath;
    let X=x*r,Y=y*r,Z=z*r;
    const x1=X*cr+Z*sr,z1=-X*sr+Z*cr;                    // giro Y
    const y2=Y*ct-z1*st,z2=Y*st+z1*ct;                   // inclinación X
    const p=f/(f-z2);PX[n]=cx+x1*R*p;PY[n]=cy+y2*R*p;PZ[n]=z2;
  }
  // líneas por buckets de profundidad
  const NB=5,buckets=[];for(let q=0;q<NB;q++)buckets.push([]);
  const seg=(a,c)=>{const d=((PZ[a]+PZ[c])*.5+1.4)/2.8;const q=Math.max(0,Math.min(NB-1,(d*NB)|0));buckets[q].push(a,c)};
  for(let i=0;i<=LAT;i++)for(let j=0;j<LON;j++){const a=i*LON+j;seg(a,i*LON+(j+1)%LON);if(i<LAT)seg(a,a+LON)}
  ctx.lineCap='round';
  for(let q=0;q<NB;q++){const arr=buckets[q];if(!arr.length)continue;const k=(q+1)/NB;ctx.beginPath();for(let m=0;m<arr.length;m+=2){ctx.moveTo(PX[arr[m]],PY[arr[m]]);ctx.lineTo(PX[arr[m+1]],PY[arr[m+1]])}
    ctx.strokeStyle=`hsla(${hue+ (q===NB-1?-4:0)},100%,${48+k*18}%,${(.05+k*k*.5)*(.8+env*.5)})`;ctx.lineWidth=.35+k*.85;ctx.stroke()}
  // nodos luminosos sobre la malla
  for(let n=0;n<N;n++){const i=(n/LON)|0,j=n%LON;if((i*5+j*3)%7)continue;const z=PZ[n];if(z<-.55)continue;const d=(z+1.4)/2.8;const kind=((i+j)%11===0)?2:((i*j)%5===0)?1:0;
    const sz=(5+d*11)*(1+env*.6);ctx.globalAlpha=Math.min(1,.25+d*.85);ctx.drawImage(SPR[kind],PX[n]-sz/2,PY[n]-sz/2,sz,sz)}
  ctx.globalAlpha=1;
  // anillos HUD
  for(let k=0;k<3;k++){ctx.save();ctx.translate(cx,cy);ctx.rotate(phase*(k%2?-1.1:.8)+k*1.1);ctx.scale(1,.34+k*.04);ctx.beginPath();ctx.arc(0,0,R*(1.12+k*.13),0,TAU);ctx.setLineDash(k===1?[2,7]:k===2?[18,10,2,10]:[]);ctx.strokeStyle=`hsla(${hue},100%,70%,${.22-k*.05})`;ctx.lineWidth=k===0?.8:1;ctx.stroke();ctx.restore()}
  ctx.setLineDash([]);
  // red neuronal flotante (parte baja / alrededor)
  const pts=[];
  for(const n of NET){n.a+=n.sp*dt*spd;const rx=W*.54*n.d+R*.2,ry=H*.36*n.d+R*.15;const x=cx+Math.cos(n.a)*rx,y=cy+R*.45+Math.sin(n.a)*ry*.95+Math.sin(t*.0007+n.p)*4;pts.push({x,y,n})}
  const md=Math.min(W,H)*.2;ctx.lineWidth=.6;
  for(let i=0;i<pts.length;i++){const a=pts[i];let c=0;for(let j=i+1;j<pts.length&&c<3;j++){const b=pts[j],dx=a.x-b.x,dy=a.y-b.y,d=Math.hypot(dx,dy);if(d<md){ctx.strokeStyle=`hsla(${a.n.c===2?262:hue+10},100%,72%,${(1-d/md)*.38})`;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();c++}}}
  for(const p of pts){const tw=.55+.45*Math.sin(t*.002+p.n.p);const sz=(6+p.n.sz*9)*(1+env*.4);ctx.globalAlpha=(.35+p.n.z*.55)*tw;ctx.drawImage(SPR[p.n.c],p.x-sz/2,p.y-sz/2,sz,sz)}
  ctx.globalAlpha=1;
  // núcleo: pulso central tenue (detrás del subtítulo)
  const cr2=R*(.18+env*.1);g=ctx.createRadialGradient(cx,cy,1,cx,cy,cr2*2.2);g.addColorStop(0,`hsla(${hue},100%,85%,${.35+env*.3})`);g.addColorStop(.35,`hsla(${hue},100%,55%,.14)`);g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(cx,cy,cr2*2.2,0,TAU);ctx.fill();
 }
 document.addEventListener('visibilitychange',()=>{hidden=document.hidden});
 window.addEventListener('resize',resize,{passive:true});
 if(window.ResizeObserver)new ResizeObserver(resize).observe(cv);
 resize();requestAnimationFrame(frame);
})();
