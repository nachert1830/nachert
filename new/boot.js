/* ═══ Звук входа в подготовку (02.12.2026, вечер) ═══
   При входе в подготовку к ДЗ (#/prep/…) или к РК (#/ng/rk1…3, #/ig/rk…) — короткий «звук запуска» в духе игровой приставки:
   низкий тёплый аккорд нарастает, сверху мерцание и мягкий звон. Звук свой — синтез Web Audio, без записанных сэмплов.
   Играет один раз при входе в раздел: листание шагов, вкладки ДЗ 1…5 и РК1…РК3 внутри подготовки его не повторяют.
   Только после нажатия (браузеры не дают звук без жеста), на беззвучном iPhone молчит. Выключить: localStorage nch_snd = '0'. */
(function(){
'use strict';
const fam=h=>{ h=String(h||''); if(/^#\/prep(\/|$)/.test(h)) return 'prep'; if(/^#\/(ng|ig)\/rk\d?(\/|$)/.test(h)) return 'rk'; return ''; };
let ctx=null, prev=location.hash, lastT=0, gesture=0;
const off=()=>{ try{ return localStorage.getItem('nch_snd')==='0'; }catch(e){ return false; } };
['pointerdown','keydown','touchstart'].forEach(t=>addEventListener(t,()=>{ gesture=performance.now(); },{capture:true,passive:true}));

function chime(){
  if(off()||window.SND?.off()) return;
  const AC=window.AudioContext||window.webkitAudioContext; if(!AC) return;
  if(!ctx){ try{ ctx=new AC(); }catch(e){ return; } }
  if(ctx.state==='suspended') ctx.resume().catch(()=>{});
  const t0=ctx.currentTime+0.03, out=ctx.createGain(), lp=ctx.createBiquadFilter(), dl=ctx.createDelay(1), fb=ctx.createGain(), wet=ctx.createGain();
  lp.type='lowpass'; lp.frequency.setValueAtTime(900,t0); lp.frequency.exponentialRampToValueAtTime(5200,t0+1.1); lp.Q.value=0.6;
  out.gain.setValueAtTime(0.0001,t0); out.gain.exponentialRampToValueAtTime(0.2,t0+0.55); out.gain.setValueAtTime(0.2,t0+1.05); out.gain.exponentialRampToValueAtTime(0.0001,t0+2.6);
  /* «зал»: короткое эхо с затуханием */
  dl.delayTime.value=0.19; fb.gain.value=0.32; wet.gain.value=0.28;
  lp.connect(out); out.connect(ctx.destination); out.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(ctx.destination);
  const tone=(f,type,a,at,len,det)=>{ const o=ctx.createOscillator(), g=ctx.createGain(); o.type=type; o.frequency.setValueAtTime(f,t0+at); if(det) o.detune.setValueAtTime(det,t0+at);
    g.gain.setValueAtTime(0.0001,t0+at); g.gain.exponentialRampToValueAtTime(a,t0+at+Math.min(0.5,len*0.35)); g.gain.exponentialRampToValueAtTime(0.0001,t0+at+len);
    o.connect(g); g.connect(lp); o.start(t0+at); o.stop(t0+at+len+0.05); };
  /* тёплый аккорд (ре-мажор с ноной) — нарастает снизу */
  [[73.42,'sine',0.5],[110,'sine',0.32],[146.83,'triangle',0.22],[185,'triangle',0.16],[220,'sine',0.14],[329.63,'sine',0.08]].forEach(([f,ty,a],i)=>{ tone(f,ty,a,0,2.4,i%2?6:-6); tone(f,ty,a*0.5,0,2.4,i%2?-9:9); });
  /* мерцание сверху — быстрые тихие ноты, поднимаются вверх */
  [587.33,739.99,880,1108.73,1318.51,1760].forEach((f,i)=>tone(f,'sine',0.05,0.18+i*0.07,0.9));
  /* мягкий звон в конце */
  tone(1174.66,'sine',0.11,0.62,1.7); tone(1760,'sine',0.05,0.64,1.4); tone(2349.32,'sine',0.025,0.66,1.1);
}

window.addEventListener('hashchange',()=>{ const a=fam(prev), b=fam(location.hash); prev=location.hash;
  if(!b||a===b||off()) return;
  const now=performance.now(); if(now-gesture>4000||now-lastT<1500) return; lastT=now;
  try{ chime(); }catch(e){} });
window.BOOTSND={play:chime,fam,stop(){
  const old=ctx; ctx=null; if(old) old.close().catch(()=>{});
}};
})();
