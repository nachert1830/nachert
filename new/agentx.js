/* ═══ Наставник · новая оболочка окна (стили — agentx.css) ═══
   Окно наставника (rk3tutor.js, RK3T) в трёх положениях — html[data-ax]:
     0 — не видно (только звезда), 1 — подсказки (окно над страницей: страница и подсказки читаются вместе), 2 — весь экран.
   Переключатель в шапке (три положения, как кулиса), ручка сверху — потянул вверх/вниз → следующее положение.
   Каждое переключение — «щелчок коробки передач»: короткая двойная вибрация и тихий механический щелчок (WebAudio),
   вспышка и толчок окна. Пока наставник думает — свечение вокруг поля вопроса крутится быстрее (html.ax-think).
   AX.set(0|1|2) · AX.get() */
(function(){
'use strict';
const H=document.documentElement, T=()=>window.RK3T;
let W=null, AC=null, S=0, flash=null;
let click, dress;
const SVG=d=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC=[SVG('<circle cx="12" cy="12" r="3"/><path d="M3 3l18 18"/>'),SVG('<rect x="4" y="11" width="16" height="9" rx="2"/><path d="M8 7h8"/>'),SVG('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>')];
const LB=['Скрыть','Подсказки','Весь экран'];
/* щелчок кулисы: вибрация «тук-ТУК» и звук — короткий шум через полосовой фильтр, два удара */
click=function(){ try{ navigator.vibrate&&navigator.vibrate([7,28,16]); }catch(e){}
  try{ AC=AC||new (window.AudioContext||window.webkitAudioContext)(); const t=AC.currentTime;
    [[0,1800,.18],[.035,900,.32]].forEach(([d,f,g])=>{ const n=AC.sampleRate*.03, b=AC.createBuffer(1,n,AC.sampleRate), x=b.getChannelData(0);
      for(let i=0;i<n;i++) x[i]=(Math.random()*2-1)*Math.pow(1-i/n,6);
      const s=AC.createBufferSource(), bp=AC.createBiquadFilter(), v=AC.createGain(); s.buffer=b; bp.type='bandpass'; bp.frequency.value=f; bp.Q.value=4; v.gain.value=g;
      s.connect(bp).connect(v).connect(AC.destination); s.start(t+d); }); }catch(e){}
  try{ if(!flash){ flash=document.createElement('div'); flash.className='ax-flash'; document.body.appendChild(flash); }
    flash.classList.add('on'); setTimeout(()=>flash.classList.remove('on'),60); }catch(e){}
  H.classList.remove('ax-kick'); void H.offsetWidth; H.classList.add('ax-kick'); setTimeout(()=>H.classList.remove('ax-kick'),340); };
const cur=()=>!W||!W.classList.contains('on')?0:W.classList.contains('full')?2:1;
function paint(){ S=cur(); H.dataset.ax=S; if(!W) return; W.querySelectorAll('.ax-gear button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===S))); }
function set(s,quiet){ s=Math.max(0,Math.min(2,s|0)); const R=T(); if(!R) return; const was=cur(); if(s===was){ paint(); return; }
  if(s===0) R.close(); else R.open({full:s===2}); paint(); if(!quiet&&cur()!==was) click(); }
dress=function(w){ if(W===w) return; W=w;
  const g=document.createElement('div'); g.className='ax-grip'; g.innerHTML='<i></i>'; g.title='Потяни: выше — весь экран, ниже — скрыть'; w.insertBefore(g,w.firstChild);
  const gear=document.createElement('div'); gear.className='ax-gear'; gear.setAttribute('role','group'); gear.setAttribute('aria-label','Положение окна');
  gear.innerHTML='<span class="ax-knob"></span>'+IC.map((ic,i)=>`<button type="button" data-ax-s="${i}" title="${LB[i]}" aria-label="${LB[i]}">${ic}</button>`).join('');
  const h=w.querySelector('.rk3t-h'), nb=h&&h.querySelector('[data-new]'); if(h) h.insertBefore(gear,nb||null);
  /* старые «свернуть» и «закрыть» — теперь положения 1 и 0 */
  const mn=h&&h.querySelector('[data-min]'); if(mn) mn.hidden=true;
  gear.addEventListener('click',e=>{ const b=e.target.closest('[data-ax-s]'); if(!b) return; e.preventDefault(); e.stopPropagation(); set(+b.dataset.axS); });
  /* ручка: тянешь — окно идёт за пальцем, отпустил — щелчок в ближайшее положение */
  let y0=null, dy=0;
  g.addEventListener('pointerdown',e=>{ y0=e.clientY; dy=0; w.classList.add('ax-drag'); try{ g.setPointerCapture(e.pointerId); }catch(_){} w.style.transition='none'; });
  g.addEventListener('pointermove',e=>{ if(y0==null) return; dy=e.clientY-y0; w.style.transform=`translateY(${Math.max(-60,dy)*.6}px)`; });
  const up=()=>{ if(y0==null) return; y0=null; w.classList.remove('ax-drag'); w.style.transition=''; w.style.transform='';
    if(dy<-50) set(S+1); else if(dy>50) set(S-1); };
  g.addEventListener('pointerup',up); g.addEventListener('pointercancel',up);
  g.addEventListener('dblclick',()=>set(S===2?1:2));
  new MutationObserver(paint).observe(w,{attributes:true,attributeFilter:['class']});
  /* думает: в разговоре есть недописанный ответ */
  const log=w.querySelector('[data-log]'); if(log) new MutationObserver(()=>H.classList.toggle('ax-think',!!log.querySelector('.pend'))).observe(log,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
  paint(); };

/* ═══ тяжёлые эффекты ═══
   1) поле частиц (canvas): ≈ 140 светящихся частиц текут по вихревому полю за окном; думает — поток быстрее и ярче,
      переключение положения — ударная волна от ручки; полный экран — частиц больше.
   2) ответ проявляется по словам: каждое новое слово всплывает из размытия (только новые — поток не перерисовывается).
   3) волна от нажатия по любой кнопке окна.
   4) шар голоса: пока 🎤 слушает, кольцо вокруг поля дышит в такт громкости микрофона (AnalyserNode). */
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
let CV=null, CX=null, PS=[], WAVE=0, t0=performance.now();
const COL=['#4f8cff','#9b6bff','#ff6bb5','#ffb547','#3ddc97'];
function field(x,y,t){ /* псевдо-вихрь: сумма синусов, дёшево и плавно */
  return Math.sin(x*.004+t*.0003)*Math.cos(y*.005-t*.0002)*2.4+Math.sin((x+y)*.002+t*.0004); }
function fx(){ if(RM||!W||CV) return; CV=document.createElement('canvas'); CV.className='ax-cv'; W.insertBefore(CV,W.firstChild); CX=CV.getContext('2d');
  const seed=n=>{ PS=[]; for(let i=0;i<n;i++) PS.push({x:Math.random(),y:Math.random(),v:.3+Math.random()*.7,c:COL[i%5],r:.6+Math.random()*1.8,l:Math.random()}); };
  seed(140); let last=0;
  (function loop(now){ requestAnimationFrame(loop); if(!W.classList.contains('on')||document.hidden) return; if(now-last<30) return; last=now;
    const dpr=Math.min(2,devicePixelRatio||1), w=W.clientWidth, h=W.clientHeight; if(CV.width!==w*dpr||CV.height!==h*dpr){ CV.width=w*dpr; CV.height=h*dpr; CX.setTransform(dpr,0,0,dpr,0,0); }
    const need=S===2?260:140; if(PS.length!==need) seed(need);
    const think=H.classList.contains('ax-think'), sp=think?3.2:1, t=now-t0;
    CX.globalCompositeOperation='destination-out'; CX.fillStyle='rgba(0,0,0,'+(think?.12:.08)+')'; CX.fillRect(0,0,w,h); CX.globalCompositeOperation='lighter';
    WAVE*=.92;
    for(const p of PS){ const X=p.x*w, Y=p.y*h, a=field(X,Y,t*sp);
      let vx=Math.cos(a)*p.v*sp*.0012, vy=Math.sin(a)*p.v*sp*.0012;
      if(WAVE>.02){ const dx=p.x-.5, dy=p.y-0, d=Math.hypot(dx,dy)+.05; vx+=dx/d*WAVE*.02; vy+=dy/d*WAVE*.02; }
      p.x+=vx; p.y+=vy; p.l+=.004*sp; if(p.x<0||p.x>1||p.y<0||p.y>1||p.l>1){ p.x=Math.random(); p.y=Math.random(); p.l=0; }
      const al=Math.sin(p.l*Math.PI)*(think?.9:.5); CX.globalAlpha=al; CX.fillStyle=p.c; CX.beginPath(); CX.arc(X,Y,p.r*(think?1.5:1),0,6.283); CX.fill(); }
    CX.globalAlpha=1; })(0); }
/* проявление по словам: новые текстовые узлы ответа режутся на слова-спаны */
function words(root){ if(RM) return; root.querySelectorAll('.rk3t-m.ai .rk3t-txt').forEach(el=>{ const n=el.textContent.length; if((el.__axn||0)>=n) return;
  const tw=document.createTreeWalker(el,NodeFilter.SHOW_TEXT,{acceptNode:x=>x.parentNode.classList&&x.parentNode.classList.contains('ax-w')?2:1}); const L=[]; let x; while((x=tw.nextNode())) if(x.nodeValue.trim()) L.push(x);
  let k=0; L.forEach(tn=>{ const f=document.createDocumentFragment(); tn.nodeValue.split(/(\s+)/).forEach(wd=>{ if(!wd) return; if(/^\s+$/.test(wd)){ f.appendChild(document.createTextNode(wd)); return; }
      const s=document.createElement('span'); s.className='ax-w'; s.style.animationDelay=Math.min(k++*22,600)+'ms'; s.textContent=wd; f.appendChild(s); }); tn.parentNode.replaceChild(f,tn); });
  el.__axn=el.textContent.length; }); }
/* волна от нажатия */
function ripple(e){ const b=e.target.closest('button,.rk3t-a'); if(!b||RM) return; const r=b.getBoundingClientRect(), s=document.createElement('i'); s.className='ax-rp';
  const d=Math.max(r.width,r.height)*2.2; s.style.cssText=`width:${d}px;height:${d}px;left:${e.clientX-r.left-d/2}px;top:${e.clientY-r.top-d/2}px`;
  if(getComputedStyle(b).position==='static') b.style.position='relative'; b.style.overflow='hidden'; b.appendChild(s); setTimeout(()=>s.remove(),650); }
/* шар голоса: громкость микрофона → --ax-vol */
let MIC=null;
function voiceOrb(on){ if(!on){ if(MIC){ MIC.s.getTracks().forEach(t=>t.stop()); MIC=null; } H.style.removeProperty('--ax-vol'); return; }
  if(MIC||!navigator.mediaDevices) return;
  navigator.mediaDevices.getUserMedia({audio:true}).then(s=>{ AC=AC||new (window.AudioContext||window.webkitAudioContext)(); const an=AC.createAnalyser(); an.fftSize=256; AC.createMediaStreamSource(s).connect(an);
    const buf=new Uint8Array(an.frequencyBinCount); MIC={s}; (function tick(){ if(!MIC) return; an.getByteFrequencyData(buf); let m=0; for(const v of buf) m+=v; H.style.setProperty('--ax-vol',(m/buf.length/90).toFixed(3)); requestAnimationFrame(tick); })(); }).catch(()=>{}); }
const _click=click; click=function(){ WAVE=1; _click(); };
const _dress=dress; dress=function(w){ const first=W!==w; _dress(w); if(!first) return; fx();
  w.addEventListener('pointerdown',ripple);
  const log=w.querySelector('[data-log]'); if(log){ let q=0; new MutationObserver(()=>{ if(q) return; q=setTimeout(()=>{ q=0; thinkFx(log); words(log); },16); }).observe(log,{childList:true,subtree:true,characterData:true}); }
  new MutationObserver(()=>{ const m=w.querySelector('.mm-mic'); voiceOrb(!!(m&&m.classList.contains('on'))); }).observe(w,{attributes:true,subtree:true,attributeFilter:['class']}); };

/* «думает» как у Gemini: вместо трёх точек — вращающаяся переливающаяся звезда и три мерцающие градиентные строки-заготовки */
const THINK='<div class="ax-tk" aria-hidden="true"><span class="ax-star"><svg viewBox="0 0 24 24"><defs><linearGradient id="axg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4f8cff"/><stop offset=".5" stop-color="#9b6bff"/><stop offset="1" stop-color="#ff6bb5"/></linearGradient></defs><path fill="url(#axg)" d="M12 1.5c.6 5.6 4.9 9.9 10.5 10.5-5.6.6-9.9 4.9-10.5 10.5C11.4 16.9 7.1 12.6 1.5 12 7.1 11.4 11.4 7.1 12 1.5z"/></svg></span><div class="ax-bars"><i></i><i></i><i></i></div></div>';
function thinkFx(root){ root.querySelectorAll('.rk3t-dots:not([data-ax])').forEach(d=>{ d.setAttribute('data-ax','1'); d.insertAdjacentHTML('beforebegin',THINK); }); }
function scan(){ const w=document.querySelector('section.rk3t'); if(w){ dress(w); const l=w.querySelector('[data-log]'); if(l&&l.querySelector('.rk3t-dots:not([data-ax])')) thinkFx(l); } }
new MutationObserver(scan).observe(document.documentElement,{childList:true,subtree:true});
/* клавиши: Alt+↑ / Alt+↓ — положения окна */
addEventListener('keydown',e=>{ if(!e.altKey||!T()) return; if(e.key==='ArrowUp'){ e.preventDefault(); set(S+1); } else if(e.key==='ArrowDown'){ e.preventDefault(); set(S-1); } });
H.dataset.ax=0; scan();
window.AX={set,get:()=>S,click,_:{thinkFx,words,W:()=>W}};
})();
