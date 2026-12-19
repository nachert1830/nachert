/* Петля обучения Мармелада-2: ночной проход по поведению студентов (таблица lab) и сводка владельцу.
   nightly({store, now, rows?, memory?, qmatrix?, env?}) → только числа:
     tune  — подбор параметров модели ученика (tune.js; ворота приёма, версии, откат);
     style — бандит стиля ответа (style.js): награды → апостериоры;
     mine  — кандидаты правил памяти в карантин (mine.js);
     stats — сводка агрегатов (stats.js) → ag_cfg 'learn|last' (для /api/admin/insights).
   Флаг AGENT_LEARN=off — выключает весь проход и чтение подобранных параметров ученика. */
'use strict';
const AS=require('../store'), TUNE=require('./tune'), STY=require('./style'), MINE=require('./mine'), ST=require('./stats'), V=require('./vocab');
const DAY=864e5, KEEP=120*DAY, LAST='learn|last', HIST='lrn';
const EV=['res','gs','retry','visit','stp','fin','start','bhs','agq','agfb','agint','agsug'];
const enabled=env=>!/^(0|off|false|no)$/i.test(String((env||{}).AGENT_LEARN||''));

const loadRows=(store,now,days)=>store.scan('lab',x=>x&&x.ts>now-(days||90)*DAY&&EV.indexOf(x.e)>=0);
/* rid → стиль по журналу выбора за последние сутки-недели (для разбивки 👍/👎 по стилям) */
async function styleMap(store,now,days){ const m=new Map(); for(const d of AS.days(now-(days||14)*DAY,now)) for(const x of await store.query(AS.IX,'sty|'+d)) if(x.st) m.set(String(x.r),x.st); return m; }

/* исход показа для бандита стиля: agint {lid, rid, ts} → первая сверка шага тем же студентом за 30 мин (res/gs/retry с ok; bhs с исходом).
   Верно без подсказки (или bhs self/done) — 1; неверно (или bhs give) — 0; с подсказкой и прочее — без исхода. → Map rid → 0|1 (только числа, внутри прохода) */
const OUT_MS=30*6e4;
function outcomes(rows){ const by=new Map(), out=new Map();
  for(const r of rows||[]){ if(!r||!r.lid||!Number.isFinite(r.ts)) continue; if(!by.has(r.lid)) by.set(r.lid,[]); by.get(r.lid).push(r); }
  for(const xs of by.values()){ xs.sort((a,b)=>a.ts-b.ts);
    for(let i=0;i<xs.length;i++){ const a=xs[i]; if(a.e!=='agint'||!a.rid||out.has(String(a.rid))) continue;
      for(let j=i+1;j<xs.length&&xs[j].ts-a.ts<=OUT_MS;j++){ const y=xs[j]; let v=null;
        if((y.e==='res'||y.e==='gs'||y.e==='retry')&&(y.ok===0||y.ok===1)) v=y.ok===0?0:(y.h|0)>0?null:1;
        else if(y.e==='bhs') v=y.o==='self'||y.o==='done'?1:y.o==='give'?0:null;
        else if(y.e==='agint') break;   /* следующий показ раньше сверки — исход не этого ответа */
        else continue;
        if(v!=null) out.set(String(a.rid),v); break; } } }
  return out; }

async function nightly(o){ o=o||{}; const store=o.store, now=o.now||Date.now(), env=o.env||process.env;
  if(!enabled(env)) return {skipped:'flag'};
  const rows=o.rows||await loadRows(store,now,o.days), out={rows:rows.length};
  try{ out.tune=await TUNE.nightly({store, now, rows, opt:o.tuneOpt}); }catch(e){ out.tune={error:String(e.message).slice(0,100)}; }
  try{ const fb=new Map(); rows.forEach(r=>{ if(r.e==='agfb'&&r.rid) fb.set(String(r.rid),r.v); });
    out.style=await STY.create({store, now:()=>now}).learn(fb,outcomes(rows)); }catch(e){ out.style={error:String(e.message).slice(0,100)}; }
  try{ if(o.memory&&o.qmatrix) out.mine=await MINE.propose(o.memory,rows,o.qmatrix,o.mineOpt); }catch(e){ out.mine={error:String(e.message).slice(0,100)}; }
  try{ const a=ST.aggregate(rows,{since:now-30*DAY, styleOf:id=>null}); out.stats={students:a.students, funnel:a.funnel, fb:a.fb, ask:a.ask}; }catch(e){}
  try{ await store.put('ag_cfg',{id:LAST, at:now, tune:out.tune, style:out.style, mine:out.mine, stats:out.stats}); }catch(e){}
  /* история ночей: 'learn|last' перезаписывается, а в журнале Actions цифры скрыты — без неё нельзя проверить, учится ли агент со временем.
     ag_ix 'lrn|ДЕНЬ' — одна строка на ночь, только числа (без студентов); читает history() и /api/admin/insights */
  try{ const t=out.tune||{}, s=out.style||{}, m=out.mine||{};
    await store.put(AS.IX,{h:HIST+'|'+AS.day(now), r:String(now), t:now, rows:out.rows, tune:{students:t.students, val_n:t.val_n, accepted:!!t.accepted, why:t.why||t.error||null, base:t.base||null, cand:t.cand||null, gain:t.gain==null?null:t.gain, ci:t.ci||null, mode:t.mode||null, from:t.from|0, version:t.version||null},
      style:{rewarded:s.rewarded|0, bandit:s.bandit||null, hold:s.hold||null, expired:s.expired|0}, mine:{proposed:m.proposed|0, states:m.states||{}}}); }catch(e){}
  return out; }
/* история ночей за days суток (по умолчанию 90): [{day, at, rows, tune, style, mine}] по возрастанию */
async function history(store,now,days){ const out=[]; for(const d of AS.days(now-(days||90)*DAY,now)){ let xs=[]; try{ xs=await store.query(AS.IX,HIST+'|'+d); }catch(e){}
  xs.forEach(x=>out.push({day:d, at:x.t, rows:x.rows, tune:x.tune, style:x.style, mine:x.mine})); } return out; }

/* строка для журнала: только сводные числа */
function text(r){ if(!r||r.skipped) return 'Петля обучения: выключена (AGENT_LEARN).'; const t=r.tune||{}, s=r.style||{}, m=r.mine||{}, a=r.stats||{};
  return 'Петля обучения: событий '+r.rows+', студентов '+(a.students||0)+'; модель ученика — '+(t.accepted?'приняты новые параметры v'+t.version+' (log-loss '+t.base.ll+' → '+t.cand.ll+', ECE '+t.base.ece+' → '+t.cand.ece+')':'параметры не меняли ('+(t.why||t.error||'—')+')')
   +'; стиль: наград '+(s.rewarded||0)+' (бандит '+((s.bandit||{}).n||0)+', контроль '+((s.hold||{}).n||0)+'); правил в карантин '+(m.proposed||0)+'.'; }

/* сводка владельцу: агрегаты за days суток + принятые параметры + бандит + последняя ночь */
async function insights(o){ const store=o.store, now=o.now||Date.now(), days=o.days||30;
  const rows=o.rows||await loadRows(store,now,days), smap=await styleMap(store,now,days), a=ST.aggregate(rows,{since:now-days*DAY, styleOf:id=>smap.get(String(id))||null});
  let last=null; try{ last=await store.get('ag_cfg',LAST); }catch(e){}
  const bandit=await STY.create({store, now:()=>now}).report(), tune=await TUNE.state(store);
  return Object.assign({days, at:now}, a, {learner:{cur:tune.cur, versions:tune.versions.map(v=>({v:v.v, at:v.at, m:v.m}))}, bandit, night:last?{at:last.at, tune:last.tune, style:last.style, mine:last.mine}:null, nights:await history(store,now,days)}); }

module.exports={nightly, insights, history, text, enabled, loadRows, outcomes, tune:TUNE, style:STY, mine:MINE, stats:ST, vocab:V};
