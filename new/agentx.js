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
const SVG=d=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC=[SVG('<circle cx="12" cy="12" r="3"/><path d="M3 3l18 18"/>'),SVG('<rect x="4" y="11" width="16" height="9" rx="2"/><path d="M8 7h8"/>'),SVG('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>')];
const LB=['Скрыть','Подсказки','Весь экран'];
/* щелчок кулисы: вибрация «тук-ТУК» и звук — короткий шум через полосовой фильтр, два удара */
function click(){ try{ navigator.vibrate&&navigator.vibrate([7,28,16]); }catch(e){}
  try{ AC=AC||new (window.AudioContext||window.webkitAudioContext)(); const t=AC.currentTime;
    [[0,1800,.18],[.035,900,.32]].forEach(([d,f,g])=>{ const n=AC.sampleRate*.03, b=AC.createBuffer(1,n,AC.sampleRate), x=b.getChannelData(0);
      for(let i=0;i<n;i++) x[i]=(Math.random()*2-1)*Math.pow(1-i/n,6);
      const s=AC.createBufferSource(), bp=AC.createBiquadFilter(), v=AC.createGain(); s.buffer=b; bp.type='bandpass'; bp.frequency.value=f; bp.Q.value=4; v.gain.value=g;
      s.connect(bp).connect(v).connect(AC.destination); s.start(t+d); }); }catch(e){}
  try{ if(!flash){ flash=document.createElement('div'); flash.className='ax-flash'; document.body.appendChild(flash); }
    flash.classList.add('on'); setTimeout(()=>flash.classList.remove('on'),60); }catch(e){}
  H.classList.remove('ax-kick'); void H.offsetWidth; H.classList.add('ax-kick'); setTimeout(()=>H.classList.remove('ax-kick'),340); }
const cur=()=>!W||!W.classList.contains('on')?0:W.classList.contains('full')?2:1;
function paint(){ S=cur(); H.dataset.ax=S; if(!W) return; W.querySelectorAll('.ax-gear button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===S))); }
function set(s,quiet){ s=Math.max(0,Math.min(2,s|0)); const R=T(); if(!R) return; const was=cur(); if(s===was){ paint(); return; }
  if(s===0) R.close(); else R.open({full:s===2}); paint(); if(!quiet&&cur()!==was) click(); }
function dress(w){ if(W===w) return; W=w;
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
  paint(); }
function scan(){ const w=document.querySelector('section.rk3t'); if(w) dress(w); }
new MutationObserver(scan).observe(document.documentElement,{childList:true,subtree:true});
/* клавиши: Alt+↑ / Alt+↓ — положения окна */
addEventListener('keydown',e=>{ if(!e.altKey||!T()) return; if(e.key==='ArrowUp'){ e.preventDefault(); set(S+1); } else if(e.key==='ArrowDown'){ e.preventDefault(); set(S-1); } });
H.dataset.ax=0; scan();
window.AX={set,get:()=>S,click};
})();
