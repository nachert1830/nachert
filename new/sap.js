/* ═══ SAP — исполнитель «Покажи на чертеже» в браузере (валидатор и формат — ../lk/lib/sap.js, docs/RESEARCH-AGENT-2026-12-07.md, раздел 4) ═══
   SAP.run(seq, host) — выполняет уже проверенную последовательность по очереди. Камера — window.CAM
   {focus(bboxOrIds,{zoom,ms}), reset(ms), highlight(ids,ms), drawIn(ids,ms)} (её делает плеер шагов); нет камеры — только подсветка
   подписей на чертеже (host.show или мигание <text> с той же подписью). host: {go(k) — открыть шаг, show(labels), root() — узел чертежа}.
   Любое касание / колесо / клавиша студента прерывает показ; prefers-reduced-motion — без анимации. Не дольше 8 с в сумме. */
(function(){ 'use strict';
const S=self.SAP=self.SAP||{};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const still=()=>{ try{ return matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){ return false; } };
function blink(root,labels){ if(!root) return; const set=new Set(labels);
  root.querySelectorAll('text').forEach(t=>{ if(!set.has(t.textContent.trim())) return; t.classList.remove('or-hl','rk3t-hl'); void t.getBoundingClientRect(); t.classList.add('rk3t-hl'); setTimeout(()=>t.classList.remove('rk3t-hl'),3200); }); }
let RUN=0;
async function run(seq,host){ host=host||{}; const id=++RUN, cam=self.CAM&&typeof self.CAM.highlight==='function'?self.CAM:null, rm=still(), t0=Date.now();
  let stop=false; const halt=()=>{ stop=true; }; ['pointerdown','wheel','keydown'].forEach(e=>addEventListener(e,halt,{once:true,capture:true,passive:true}));
  const alive=()=>!stop&&id===RUN&&Date.now()-t0<8000, root=()=>host.root?host.root():null;
  const hl=(L,ms)=>{ if(cam) try{ cam.highlight(L,ms); return; }catch(e){} if(host.show) host.show(L); else blink(root(),L); };
  for(const a of seq||[]){ if(!alive()) break;
    try{
      if(a.do==='step'){ if(host.go) host.go(a.k); await sleep(rm?0:350); }
      else if(a.do==='focus'){ if(cam&&cam.focus){ cam.focus(a.targets,{zoom:a.zoom,ms:rm?0:500}); await sleep(rm?0:550); } }
      else if(a.do==='zoom'){ if(cam&&cam.focus){ cam.focus(null,{zoom:a.s,ms:rm?0:400}); await sleep(rm?0:450); } }
      else if(a.do==='highlight'){ hl(a.targets,1600); await sleep(rm?0:700); }
      else if(a.do==='draw'){ if(cam&&cam.drawIn){ cam.drawIn(a.targets,rm?0:a.ms); await sleep(rm?0:a.ms+100); } else { hl(a.targets,1600); await sleep(rm?0:600); } }
      else if(a.do==='reset'){ if(cam&&cam.reset) cam.reset(rm?0:400); await sleep(rm?0:400); }
    }catch(e){ /* камера другой сессии изменилась — показ просто обрывается */ break; } }
  return !stop; }
S.run=run; S._blink=blink;
})();
