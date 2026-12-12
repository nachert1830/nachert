/* Мармелад-2: признаки поведения (server/lib/agent/features) по выгрузке лаборатории — распределения и пороги. Только чтение.
   Выгрузку (lab*.json) в git не класть: путь — аргументом.
     node tools/agent/features-offline.js lab.json [--json] [--per=200]
   Строки lab → события модели ученика (learner/migrate.fromLab, trust kernel) и события шторки (как ui/contract), по смыслу:
     stp {t, sd, k, m, s} — ag_vis leave (s сек на шаге) и ag_step (переход; назад, если k меньше прошлого шага того же варианта);
     gs {ms} — ag_vis try (мс до ответа) рядом с исходом; stuck/dzstk sig idle → ag_idle 150 с, sig back → ag_step назад; dzout → ag_vis hide;
     показы и нажатия приёмов (a = show | go | no у stuck, gap, back, fade, dzstk, dzq, dzpl, bank, aar, expl, conf) → ag_act (отклик на приём).
   Признаки считаются в точках «студент на шаге» (stp m=try|dz|sol и gs; не больше --per на студента) той же функцией compute, что у сервера.
   Темп шага — гистограмма у всех: медиана и 10-й перцентиль ln(сек) по шагу (t:k), по первому времени студента на шаге. */
'use strict';
const path=require('path');
const FE=require(path.join(__dirname,'..','..','server','lib','agent','features'));
const MG=require(path.join(__dirname,'..','..','server','lib','agent','learner','migrate'));
const {readRows}=require(path.join(__dirname,'..','lab','cluster.js'));
const SEC=1e3, ASKS=['stuck','gap','back','fade','dzstk','dzq','dzpl','bank','aar','expl','conf'];

/* строки одного студента → {ev, ui, points} */
function convert(rows){ const ev=[], ui=[], points=[], lastK=new Map();
  rows.forEach((x,i)=>{ const at=+x.ts, sd=x.sd||x.id||'0', pos=(x.t||x.sec||'-')+':'+sd+':'+(x.k==null?0:x.k), ref='lab:'+(x.t||x.sec||'-')+':'+(x.k==null?'ans':x.k);
    const e=MG.fromLab(x,{trust:'kernel'}); if(e) ev.push(Object.assign({kc:[]},e));
    const u=(v)=>ui.push(Object.assign({at, pos, ref:e?e.ref:ref},v));
    if(x.e==='stp'&&x.m){ const key=x.t+'|'+sd, pk=lastK.get(key); if(pk!=null&&x.k!==pk) u({e:'ag_step', k:x.k, from:pk}); lastK.set(key,x.k);
      if(x.s!=null) u({e:'ag_vis', why:'leave', ms:x.s*SEC}); points.push({at, pos, ref:e?e.ref:ref}); }
    if(x.e==='gs'){ if(x.ms!=null) u({e:'ag_vis', why:'try', ms:x.ms}); points.push({at, pos, ref:e?e.ref:ref}); }
    if((x.e==='stuck'||x.e==='dzstk')&&(x.a==null||x.a==='sig'||x.a==='show')){ if(x.sig==='idle') u({e:'ag_idle', ms:150*SEC}); if(x.sig==='back') u({e:'ag_step', k:Math.max(0,(x.k|0)-1), from:x.k|0}); }
    if(x.e==='dzout') u({e:'ag_vis', why:'hide', ms:0});
    if(ASKS.indexOf(x.e)>=0&&(x.a==='go'||x.a==='no')) u({e:'ag_act', act:x.e, a:x.a}); });
  return {ev, ui, points}; }

const q=(a,p)=>{ if(!a.length) return null; const s=a.slice().sort((x,y)=>x-y); return s[Math.min(s.length-1,Math.floor(p*(s.length-1)+0.5))]; };
const r3=x=>x==null?null:Math.round(x*1000)/1000;
const share=(a,f)=>a.length?r3(a.filter(f).length/a.length):null;

function run(rows,o){ o=o||{}; const per=o.per||200, by=new Map();
  rows.forEach(r=>{ if(!r||!r.lid||!Number.isFinite(+r.ts)) return; let L=by.get(r.lid); if(!L) by.set(r.lid,L=[]); L.push(Object.assign({},r,{ts:+r.ts})); });
  /* темп: первое время студента на шаге (stp s, gs ms), ln сек */
  const pace=new Map(); for(const L of by.values()){ const seen=new Set(); L.sort((a,b)=>a.ts-b.ts);
    for(const x of L){ const sec=x.e==='stp'&&x.m&&x.s!=null?x.s:x.e==='gs'&&x.ms!=null?x.ms/SEC:null; if(!(sec>0)) continue;
      const k=(x.t||x.sec)+':'+x.k; if(seen.has(k)) continue; seen.add(k); let a=pace.get(k); if(!a) pace.set(k,a=[]); a.push(Math.log(Math.max(1,sec))); } }
  const P=FE.params(), steps={}; for(const [k,a] of pace) if(a.length>=P.pace.n) steps[k]={n:a.length, med_s:r3(Math.exp(q(a,0.5))), p10_s:r3(Math.exp(q(a,0.1)))};
  const F=[], OF={}; let students=0;
  for(const [lid,L] of by){ const {ev,ui,points}=convert(L); if(!points.length) continue; students++;
    const pick=points.length>per?points.filter((_,i)=>i%Math.ceil(points.length/per)===0):points;
    for(const pt of pick){ const key=pt.pos.split(':')[0]+':'+pt.pos.split(':')[2], pa=pace.get(key);
      const f=FE.compute({ev, ui, now:pt.at, cur:{pos:pt.pos, ref:pt.ref, kcs:[]}, pace:pa&&pa.length>=P.pace.n?{med:q(pa,0.5), p10:q(pa,0.1)}:null});
      F.push(f); const of=FE.offer(f,{sid:lid, pos:pt.pos, ui:ui.filter(u=>u.at<=pt.at), now:pt.at}); const m=of.mo||'silent'; OF[m]=(OF[m]||0)+1; } }
  const z=F.map(f=>f.pace&&f.pace.z).filter(v=>v!=null), cal=F.filter(f=>f.calib.n>=P.calib.n), rsp=F.filter(f=>f.response.n>0);
  return {students, points:F.length,
    struggle:{progress:share(F,f=>f.struggle==='progress'), stuck:share(F,f=>f.struggle==='stuck'), leaving:share(F,f=>f.struggle==='leaving')},
    stuck:{same3:share(F,f=>f.stuck.same>=P.stuck.same), opp10:share(F,f=>f.stuck.opp>=P.stuck.opp), opp_q:[0.5,0.9,0.99].map(p=>q(F.map(f=>f.stuck.opp),p))},
    leaving:{idle:share(F,f=>f.leaving.idle_ms>0), back2:share(F,f=>f.leaving.back>=P.leave.back), hide2:share(F,f=>f.leaving.hide>=P.leave.hide)},
    pace_z:{n:z.length, q10:r3(q(z,0.1)), q50:r3(q(z,0.5)), q90:r3(q(z,0.9))},
    gaming:{on:share(F,f=>f.gaming.on), fast:share(F,f=>f.gaming.fast>0), burst:share(F,f=>f.gaming.burst>0)},
    persist:{q50:r3(q(F.map(f=>f.persist.rate).filter(v=>v!=null),0.5))},
    calib:{points:cal.length, over_q50:r3(q(cal.map(f=>f.calib.over),0.5)), over_ge_015:share(cal,f=>f.calib.over>=0.15), brier_q50:r3(q(cal.map(f=>f.calib.brier),0.5))},
    response:{points:rsp.length, rate_q50:r3(q(rsp.map(f=>f.response.rate),0.5)), low:share(rsp,f=>f.response.n>=P.offer.lowN&&f.response.rate<P.offer.lowRate)},
    fatigue:{on:share(F,f=>f.fatigue.on), min_q90:r3(q(F.map(f=>f.fatigue.min),0.9))},
    offers:OF, steps}; }

function print(R){ const L=[];
  L.push('Признаки поведения по выгрузке: студентов '+R.students+', точек «на шаге» '+R.points);
  L.push('борьба: продвигается '+R.struggle.progress+' · буксует '+R.struggle.stuck+' · уходит '+R.struggle.leaving);
  L.push('буксует: ≥3 одинаковые ошибки '+R.stuck.same3+' · ≥10 возможностей '+R.stuck.opp10+' · возможностей без 3 подряд (медиана/90/99 %) '+R.stuck.opp_q.join(' / '));
  L.push('уходит: простой '+R.leaving.idle+' · ≥2 назад '+R.leaving.back2+' · ≥2 скрытия '+R.leaving.hide2);
  L.push('темп z (10/50/90 %): '+[R.pace_z.q10,R.pace_z.q50,R.pace_z.q90].join(' / ')+' (n '+R.pace_z.n+')');
  L.push('прокликивание: '+R.gaming.on+' (быстрые ошибки '+R.gaming.fast+', подсказки подряд '+R.gaming.burst+') · упорство (медиана) '+R.persist.q50);
  L.push('калибровка: точек '+R.calib.points+', самоуверенность (медиана) '+R.calib.over_q50+', доля ≥ 0,15 — '+R.calib.over_ge_015+', Brier '+R.calib.brier_q50);
  L.push('отклик на приём: точек '+R.response.points+', доля go (медиана) '+R.response.rate_q50+', низкий отклик '+R.response.low);
  L.push('усталость: '+R.fatigue.on+' · минут в сессии (90 %) '+R.fatigue.min_q90);
  L.push('агент вышел бы сам: '+Object.entries(R.offers).map(([k,v])=>k+' '+v).join(' · '));
  L.push('темп по шагам (n ≥ 20): '+Object.keys(R.steps).length+' шагов'); Object.entries(R.steps).slice(0,30).forEach(([k,v])=>L.push('  '+k+': медиана '+v.med_s+' с, 10 % — '+v.p10_s+' с (n '+v.n+')'));
  return L.join('\n'); }

if(require.main===module){ const A=process.argv.slice(2), file=A.find(a=>!a.startsWith('--'));
  if(!file){ console.error('node tools/agent/features-offline.js lab.json [--json] [--per=200]'); process.exit(2); }
  const per=+((A.find(a=>a.startsWith('--per='))||'').slice(6))||200, R=run(readRows(file),{per});
  console.log(A.includes('--json')?JSON.stringify(R,null,1):print(R)); }

module.exports={convert,run,print};
