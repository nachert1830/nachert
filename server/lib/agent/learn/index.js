/* Петля обучения Мармелада-2: ночной проход по поведению студентов (таблица lab) и сводка владельцу.
   nightly({store, now, rows?, memory?, qmatrix?, env?}) → только числа:
     tune  — подбор параметров модели ученика (tune.js; ворота приёма, версии, откат);
     style — бандит стиля ответа (style.js): награды → апостериоры;
     mine  — кандидаты правил памяти в карантин (mine.js);
     stats — сводка агрегатов (stats.js) → ag_cfg 'learn|last' (для /api/admin/insights).
   Флаг AGENT_LEARN=off — выключает весь проход и чтение подобранных параметров ученика. */
'use strict';
const AS=require('../store'), TUNE=require('./tune'), STY=require('./style'), MINE=require('./mine'), ST=require('./stats'), V=require('./vocab');
const DAY=864e5, KEEP=120*DAY, LAST='learn|last';
const EV=['res','gs','retry','visit','stp','fin','start','bhs','agq','agfb','agint','agsug'];
const enabled=env=>!/^(0|off|false|no)$/i.test(String((env||{}).AGENT_LEARN||''));

const loadRows=(store,now,days)=>store.scan('lab',x=>x&&x.ts>now-(days||90)*DAY&&EV.indexOf(x.e)>=0);
/* rid → стиль по журналу выбора за последние сутки-недели (для разбивки 👍/👎 по стилям) */
async function styleMap(store,now,days){ const m=new Map(); for(const d of AS.days(now-(days||14)*DAY,now)) for(const x of await store.query(AS.IX,'sty|'+d)) if(x.st) m.set(String(x.r),x.st); return m; }

async function nightly(o){ o=o||{}; const store=o.store, now=o.now||Date.now(), env=o.env||process.env;
  if(!enabled(env)) return {skipped:'flag'};
  const rows=o.rows||await loadRows(store,now,o.days), out={rows:rows.length};
  try{ out.tune=await TUNE.nightly({store, now, rows, opt:o.tuneOpt}); }catch(e){ out.tune={error:String(e.message).slice(0,100)}; }
  try{ const fb=new Map(); rows.forEach(r=>{ if(r.e==='agfb'&&r.rid) fb.set(String(r.rid),r.v); });
    out.style=await STY.create({store, now:()=>now}).learn(fb); }catch(e){ out.style={error:String(e.message).slice(0,100)}; }
  try{ if(o.memory&&o.qmatrix) out.mine=await MINE.propose(o.memory,rows,o.qmatrix,o.mineOpt); }catch(e){ out.mine={error:String(e.message).slice(0,100)}; }
  try{ const a=ST.aggregate(rows,{since:now-30*DAY, styleOf:id=>null}); out.stats={students:a.students, funnel:a.funnel, fb:a.fb, ask:a.ask}; }catch(e){}
  try{ await store.put('ag_cfg',{id:LAST, at:now, tune:out.tune, style:out.style, mine:out.mine, stats:out.stats}); }catch(e){}
  return out; }

/* строка для журнала: только сводные числа */
function text(r){ if(!r||r.skipped) return 'Петля обучения: выключена (AGENT_LEARN).'; const t=r.tune||{}, s=r.style||{}, m=r.mine||{}, a=r.stats||{};
  return 'Петля обучения: событий '+r.rows+', студентов '+(a.students||0)+'; модель ученика — '+(t.accepted?'приняты новые параметры v'+t.version+' (log-loss '+t.base.ll+' → '+t.cand.ll+', ECE '+t.base.ece+' → '+t.cand.ece+')':'параметры не меняли ('+(t.why||t.error||'—')+')')
   +'; стиль: наград '+(s.rewarded||0)+' (бандит '+((s.bandit||{}).n||0)+', контроль '+((s.hold||{}).n||0)+'); правил в карантин '+(m.proposed||0)+'.'; }

/* сводка владельцу: агрегаты за days суток + принятые параметры + бандит + последняя ночь */
async function insights(o){ const store=o.store, now=o.now||Date.now(), days=o.days||30;
  const rows=o.rows||await loadRows(store,now,days), smap=await styleMap(store,now,days), a=ST.aggregate(rows,{since:now-days*DAY, styleOf:id=>smap.get(String(id))||null});
  let last=null; try{ last=await store.get('ag_cfg',LAST); }catch(e){}
  const bandit=await STY.create({store, now:()=>now}).report(), tune=await TUNE.state(store);
  return Object.assign({days, at:now}, a, {learner:{cur:tune.cur, versions:tune.versions.map(v=>({v:v.v, at:v.at, m:v.m}))}, bandit, night:last?{at:last.at, tune:last.tune, style:last.style, mine:last.mine}:null}); }

module.exports={nightly, insights, text, enabled, loadRows, tune:TUNE, style:STY, mine:MINE, stats:ST, vocab:V};
