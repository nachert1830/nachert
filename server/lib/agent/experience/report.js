/* Мармелад-2, слой 5: ночной отчёт (только чтение). report({store, now, labRows?, since?, B?}) →
     {at, policy:{n, current, baseline, ess, warnings, actions}, lab:[{exp, unit, n, arms:{arm:{v, lo, hi}}, ess, warnings}], memory:{states, changes}}
   policy: «текущая» — распределение, по которому действительно тянули (cands из ag_dec, on-policy), «базовая» — правила слоя 3 (policy.baseline)
   на тех же допустимых действиях; оценщики — ope.evaluate (DR, SNIPS, ESS, предупреждения поддержки и весов).
   lab: журнал A/B-лаборатории через ope/lab.js; каждая ветвь — детерминированная политика; эксперименты по аккаунту пропускаются. */
'use strict';
const OPE=require('../ope'), LABOPE=require('../ope/lab'), POL=require('../policy');
const LAB=require('../../../../lk/lib/lab.js');
const M=require('./memory'), AS=require('../store'), RW=require('./reward');
const DAY=864e5;
const pick=e=>e&&{v:+e.v.toFixed(4), lo:+e.lo.toFixed(4), hi:+e.hi.toFixed(4)};

async function report(o){ o=o||{}; const store=o.store, now=o.now||Date.now(), since=o.since==null?now-DAY:o.since, B=o.B||300;
  const out={at:new Date(now).toISOString()};
  /* политика */
  const logs=await M.loadLogs(store,{now, horizon:o.horizon}), acts={};
  logs.forEach(l=>{ acts[l.action]=acts[l.action]||{n:0, r:0}; acts[l.action].n++; acts[l.action].r+=l.reward; });
  if(logs.length){ const L=logs.map(l=>Object.assign({},l,{ok:(l.cands||[]).map(c=>c.action)}));
    const byCtx=new Map(L.map(l=>[l.ctx,l]));
    const cur=(a,ctx)=>{ const l=byCtx.get(ctx), c=l&&(l.cands||[]).find(x=>x.action===a); return c?c.p:0; };
    const base=(a,ctx)=>{ const l=byCtx.get(ctx); return a===POL.baseline(ctx,l?l.ok:[])?1:0; };
    const ec=OPE.evaluate(L,cur,{B}), eb=OPE.evaluate(L,base,{B});
    out.policy={n:logs.length, current:{dr:pick(ec.dr), snips:pick(ec.snips)}, baseline:{dr:pick(eb.dr), snips:pick(eb.snips), ess:+eb.ess.toFixed(1)},
      diff_dr:+(ec.dr.v-eb.dr.v).toFixed(4), ess:+eb.ess.toFixed(1), warnings:[...new Set(ec.warnings.concat(eb.warnings).map(w=>w.code))],
      actions:Object.fromEntries(Object.entries(acts).map(([a,x])=>[a,{n:x.n, mean:+(x.r/x.n).toFixed(3)}]))};
  }
  else out.policy={n:0, warnings:['empty']};
  /* ждут награды — индекс за окно window + grace + lookback (старше — уже окончательный пропуск) */
  out.policy.pending=(await AS.ix.pending(store,now-RW.DEF.window-RW.DEF.grace-RW.DEF.lookback,now)).length;
  /* лаборатория */
  out.lab=[]; const rows=o.labRows||[];
  if(rows.length) for(const x of LAB.EXPS){ if(x.unit==='account') continue;
    let r; try{ r=LABOPE.labToOPE(rows,{exp:x.id, now}); }catch(e){ continue; }
    if(!r.logs.length) continue;
    const e={exp:x.id, unit:x.unit||'student', n:r.logs.length, skipped:r.skipped, arms:{}, warnings:r.warnings.map(w=>w.code)};
    for(const a of x.arms){ const ev=OPE.evaluate(r.logs,(b)=>b===a?1:0,{B}); e.arms[a]=Object.assign(pick(ev.snips)||{}, {ess:+(ev.ess||0).toFixed(1)});
      (ev.warnings||[]).forEach(w=>{ if(e.warnings.indexOf(w.code)<0) e.warnings.push(w.code); }); }
    out.lab.push(e); }
  /* память */
  const states={}; for(const st of ['quarantine','checked','supported','admitted','rejected','expired','rolled_back']){ const n=(await AS.ix.memIds(store,st)).length; if(n) states[st]=n; }
  const lg=[]; for(const d of AS.days(since,now)) (await store.query(M.LOG,'d|'+d)).forEach(x=>lg.push(x));
  const changes=lg.filter(x=>x.at>=since&&x.from!==x.to).sort((a,b)=>a.id<b.id?-1:1).map(x=>({rule:x.rule, from:x.from, to:x.to, at:new Date(x.at).toISOString(), gate:x.ev&&x.ev.gate||null}));
  out.memory={states, changes};
  return out; }

/* короткий текст для человека */
function text(r){ const L=[], p=r.policy;
  L.push('Ночной отчёт агента — '+r.at);
  if(p.n){ L.push('Политика: n='+p.n+', ожидает награды '+p.pending+'. Текущая DR '+p.current.dr.v+' ['+p.current.dr.lo+'; '+p.current.dr.hi+'], базовая DR '+p.baseline.dr.v+' ['+p.baseline.dr.lo+'; '+p.baseline.dr.hi+'], разность '+p.diff_dr+', ESS базовой '+p.ess+'.');
    if(p.warnings.length) L.push('  предупреждения: '+p.warnings.join(', ')); }
  else L.push('Политика: решений с наградой нет (ожидает '+p.pending+').');
  r.lab.forEach(e=>L.push('Лаборатория '+e.exp+' ('+e.unit+', n='+e.n+'): '+Object.entries(e.arms).map(([a,x])=>a+' '+x.v+' ['+x.lo+'; '+x.hi+'] ESS '+x.ess).join('; ')+(e.warnings.length?' — '+e.warnings.join(', '):'')));
  L.push('Память: '+(Object.entries(r.memory.states).map(([s,n])=>s+' '+n).join(', ')||'пусто')+'; изменений за сутки: '+r.memory.changes.length);
  r.memory.changes.forEach(c=>L.push('  '+c.rule+': '+(c.from||'∅')+' → '+c.to+(c.gate?' ('+c.gate+')':'')));
  return L.join('\n'); }

module.exports={report, text};
