/* Петля обучения, п. 4: майнинг — частые намерения/темы с 👎 или «не знаю» (agint i=confused) → кандидаты правил памяти опыта (карантин; ворота — как есть).
   Только агрегаты: тема берётся из ссылки шага 'rk3:<тема>:<шаг>', правило — структура {when:{kc}, do:{action}}, текста нет.
   Кандидат — от minLids разных студентов и доли 👎 ≥ share среди оценок темы. */
'use strict';
const ACT={unclear:'worked_example', wrong:'find_error', long:'hint_short', simpler:'hint_idea', confused:'hint_idea'};
const RK=/^rk3:([a-z0-9_]{1,24}):(\d{1,2})$/;
function candidates(rows,qmatrix,opt){ opt=Object.assign({minLids:5, minRated:8, share:0.3, max:10},opt||{});
  const G=new Map(); /* kc|причина → {lids, down} ; оценки по kc → {lids, up, down} */ const RT=new Map();
  for(const r of rows||[]){ if(!r||!r.lid||!r.t) continue; const m=RK.exec(r.t); if(!m) continue;
    const kcs=(qmatrix('rk3:'+m[1]+':'+m[2])||[]).filter(k=>/^concept:/.test(k)); if(!kcs.length) continue; const kc=kcs[0];
    if(r.e==='agfb'){ const a=RT.get(kc)||{lids:new Set(), up:0, down:0}; RT.set(kc,a); a.lids.add(r.lid); if(r.v===1) a.up++; else { a.down++; const why=r.r&&ACT[r.r]?r.r:'unclear'; const g=G.get(kc+'|'+why)||{kc,why,lids:new Set()}; g.lids.add(r.lid); G.set(kc+'|'+why,g); } }
    else if(r.e==='agint'&&r.i==='confused'){ const g=G.get(kc+'|confused')||{kc,why:'confused',lids:new Set()}; g.lids.add(r.lid); G.set(kc+'|confused',g); } }
  const out=[]; for(const g of G.values()){ const a=RT.get(g.kc), rated=a?a.up+a.down:0;
    if(g.lids.size<opt.minLids) continue; if(g.why!=='confused'&&(rated<opt.minRated||a.down/rated<opt.share)) continue;
    out.push({when:{kc:g.kc}, do:{action:ACT[g.why]}, students:g.lids.size, why:g.why}); }
  return out.sort((a,b)=>b.students-a.students).slice(0,opt.max); }
/* → в карантин памяти (ворота: ядро → поддержка → причинность — как есть). mem — createMemory; → {proposed, states:{состояние:число}} */
async function propose(mem,rows,qmatrix,opt){ const c=candidates(rows,qmatrix,opt), st={};
  for(const x of c){ try{ const r=await mem.propose({when:x.when, do:x.do},{src:'offline', origin:'mine:'+x.why}); st[r.state]=(st[r.state]||0)+1; }catch(e){ st.error=(st.error||0)+1; } }
  return {proposed:c.length, states:st}; }
module.exports={candidates, propose, ACT};
