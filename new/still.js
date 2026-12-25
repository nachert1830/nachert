/* ═══ Покой (25.12): страница не нагружает устройство, когда студент ничего не делает ═══
   Бесконечные украшения (огоньки, снег, радужный ободок, пульсы кнопок) замирают на текущем кадре через IDLE мс без действий,
   сразу — когда элемент вне экрана или вкладка скрыта, и продолжаются с того же кадра при первом движении, касании или прокрутке.
   Индикаторы загрузки и ожидания (WAIT) не трогаем: замерший кружок выглядел бы как зависание.
   Циклы на canvas (новости главной, карточки разделов) спрашивают STILL.hold — тот же покой. */
(function(){
'use strict';
if(!document.getAnimations) return;
const IDLE=4000, WAIT=/^(blSpin|igxSpin|igSpinG|ldrSpin|rk3spin|ldr|ldSheet|viewSk|rlBar|prnSp|aifSh|lkDot|mmMic|micPulse|rk3tCur|rk3tDot|ppBlink|tuP|prDot|ddlRun|dzpShim|igShim|ns-shim)/;
const held=new Set(); let last=performance.now(), tm=0, q=0;
/* hold(f) — для цикла на canvas: если сейчас покой, вернёт true и вызовет f(сколько длился покой, мс), когда он кончится */
const S=window.STILL={on:false,hold(f){ if(!S.on) return false; const t=performance.now(); window.addEventListener('nch-wake',()=>f(performance.now()-t),{once:true}); return true; }};
const deco=()=>document.getAnimations().filter(a=>a.animationName&&!WAIT.test(a.animationName)&&a.effect&&a.effect.getTiming().iterations===Infinity);
const seen=a=>{ const el=a.effect.target; if(!el||!el.isConnected) return false; const r=el.getBoundingClientRect(); return r.width>0&&r.bottom>-80&&r.top<innerHeight+80&&r.right>-80&&r.left<innerWidth+80; };
/* замереть: всё, что ещё идёт (S.on), или только то, чего не видно */
function sync(){ q=0; try{
  for(const a of held) if(a.playState!=='paused'||!a.effect||!a.effect.target||!a.effect.target.isConnected) held.delete(a);
  const run=deco(), stop=run.filter(a=>a.playState==='running'&&(S.on||!seen(a))), go=S.on?[]:[...held].filter(seen);
  stop.forEach(a=>{ a.pause(); held.add(a); }); go.forEach(a=>{ held.delete(a); a.play(); }); }catch(e){} }
const later=()=>{ if(!q) q=setTimeout(sync,150); };
function check(){ tm=0; const left=IDLE-(performance.now()-last);
  if(left>0&&!document.hidden){ tm=setTimeout(check,left); return; }
  S.on=true; sync(); }
function wake(){ last=performance.now(); if(document.hidden) return;
  if(S.on){ S.on=false; sync(); try{ window.dispatchEvent(new Event('nch-wake')); }catch(e){} } else later();
  if(!tm) tm=setTimeout(check,IDLE); }
['pointermove','pointerdown','touchstart','touchmove','wheel','keydown','scroll','input'].forEach(t=>window.addEventListener(t,wake,{capture:true,passive:true}));
['hashchange','focus','resize'].forEach(t=>window.addEventListener(t,wake));
document.addEventListener('visibilitychange',()=>{ if(document.hidden){ S.on=true; sync(); } else wake(); });
wake();
})();
