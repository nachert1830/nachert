/* Петля обучения: агрегаты поведения студентов по строкам lab (воронки, где застревают, намерения, 👍/👎). Только числа:
   группы меньше minK разных студентов в вывод не попадают (без lid, без текста). Используют insights.js, mine.js и ночная сводка. */
'use strict';
const DAY=864e5, MINK=5;
const med=a=>{ if(!a.length) return null; a=a.slice().sort((x,y)=>x-y); const m=a.length>>1; return a.length%2?a[m]:Math.round((a[m-1]+a[m])/2); };
const pct=(a,b)=>b>0?Math.round(1000*a/b)/10:null;
function bump(M,k,lid,f){ let g=M.get(k); if(!g){ g={lids:new Set(), n:0}; M.set(k,g); } g.lids.add(lid); g.n++; if(f) f(g); return g; }

/* rows — строки lab; opt.styleOf(rid) → стиль ответа или null; opt.since — мс (по умолчанию всё) */
function aggregate(rows,opt){ opt=opt||{}; const minK=opt.minK||MINK, since=opt.since||0, styleOf=opt.styleOf||(()=>null);
  const L={visit:new Set(), step:new Set(), self:new Set(), solved:new Set(), solvedClean:new Set(), fin:new Set(), all:new Set()};
  const steps=new Map(), intents=new Map(), styles=new Map(), reasons=new Map(), faq=new Map(); let agq=0, agqChip=0, agqLen=[], fbUp=0, fbDown=0, sug=0, rated=new Set();
  const rep=[];
  for(const r of rows||[]){ if(!r||!r.lid||!(r.ts>=since)) continue; const lid=r.lid; L.all.add(lid);
    switch(r.e){
      case 'visit': if(r.pg==='rk3') L.visit.add(lid); break;
      case 'stp': case 'fin': if(r.m==='watch'||r.m==='try'||r.m===undefined){ L.step.add(lid); if(r.e==='fin') L.fin.add(lid); } break;
      case 'start': L.self.add(lid); break;
      case 'res': if(r.ok===1){ L.solved.add(lid); if(!(r.h>0)) L.solvedClean.add(lid); } break;
      case 'bhs': { if(r.m!=='watch'&&r.m!=='try') break; L.step.add(lid); const key=r.t+'#'+(r.k+1), g=bump(steps,key,lid);
        g.t=r.t; g.k=r.k+1; g.n=g.n; g.leave=(g.leave||0)+(r.o==='leave'?1:0); g.give=(g.give||0)+(r.o==='give'?1:0); g.adv=(g.adv||0)+(r.o==='adv'||r.o==='done'||r.o==='self'?1:0);
        g.hints=(g.hints||0)+(r.hq?r.hq.length:0); g.rp=(g.rp||0)+(r.rp||0); (g.s=g.s||[]).push(r.s||0); (g.tf=g.tf||[]).push(r.tf||0); break; }
      case 'agq': agq++; if(r.ch) agqChip++; agqLen.push(r.n||0); if(r.t) bump(faq,r.t+'|'+(r.i||''),lid); break;
      case 'agint': bump(intents,r.i||'other',lid,g=>{ g.q=(g.q||0)+1; }); break;
      case 'agsug': sug++; break;
      case 'agfb': { const i=r.i||'other', g=bump(intents,i,lid), st=r.rid?styleOf(r.rid):null; rated.add(lid);
        if(r.v===1){ fbUp++; g.up=(g.up||0)+1; } else { fbDown++; g.down=(g.down||0)+1; if(r.r) { const q=bump(reasons,r.r,lid); } }
        if(st){ const s=bump(styles,i+'|'+st,lid); s.i=i; s.st=st; if(r.v===1) s.up=(s.up||0)+1; else s.down=(s.down||0)+1; } break; } } }
  const ok=g=>g.lids.size>=minK;
  const funnel={open:L.visit.size||L.step.size, step:L.step.size, self:L.self.size, solved:L.solved.size, solved_clean:L.solvedClean.size, fin:L.fin.size};
  const top=[...steps.values()].filter(ok).map(g=>({t:g.t, k:g.k, students:g.lids.size, n:g.n, leave:g.leave||0, give:g.give||0, hints:g.hints||0, repeats:g.rp||0, leave_pct:pct(g.leave||0,g.n), med_s:med(g.s), med_first:med(g.tf)}))
    .sort((a,b)=>(b.leave*3+b.give*2+b.hints)-(a.leave*3+a.give*2+a.hints)).slice(0,12);
  const ints=[...intents.entries()].filter(([k,g])=>ok(g)).map(([i,g])=>({i, students:g.lids.size, n:g.n, up:g.up||0, down:g.down||0, up_pct:pct(g.up||0,(g.up||0)+(g.down||0))})).sort((a,b)=>b.n-a.n);
  const sty=[...styles.values()].filter(ok).map(g=>({i:g.i, style:g.st, up:g.up||0, down:g.down||0, up_pct:pct(g.up||0,(g.up||0)+(g.down||0))})).sort((a,b)=>a.i<b.i?-1:1);
  const why=[...reasons.entries()].filter(([k,g])=>ok(g)).map(([r,g])=>({r, n:g.n}));
  const q=[...faq.entries()].filter(([k,g])=>ok(g)).map(([k,g])=>{ const [t,i]=k.split('|'); return {t, i, students:g.lids.size, n:g.n}; }).sort((a,b)=>b.n-a.n).slice(0,20);
  return {students:L.all.size, funnel, stuck:top, intents:ints, styles:sty, reasons:why, faq:q,
    ask:{n:agq, chip_pct:pct(agqChip,agq), med_len:med(agqLen), suggest_clicks:sug}, fb:{up:fbUp, down:fbDown, up_pct:pct(fbUp,fbUp+fbDown), raters:rated.size}}; }
module.exports={aggregate, MINK, DAY};
