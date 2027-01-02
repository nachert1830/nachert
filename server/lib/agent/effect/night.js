/* Метрики эффекта, ночной проход (tools/agent-nightly.js → live → effect.night): ученики, активные за окно плана (индекс 'lact|ДЕНЬ'),
   журнал ученика → наблюдения (effect.student) → агрегаты по плечам и подгруппам (effect.aggregate) → решение по плану (effect.decide).
   Пишется только агрегат: ag_cfg 'eff|last' (админ), ag_ix 'eff|ДЕНЬ' (история), блоки групп ag_cfg 'eff|g|ГРУППА|НЕДЕЛЯ'.
   План: хэш docs/agent/EFFECT-PLAN.md сверяется с зафиксированным PLAN_SHA и с хэшем первой ночи ('eff|plan'); расхождение — пометка в отчёте.
     night({store, now, cfg (route.fromEnv), plan?: {file?, sha?}}) → отчёт; text(r) — строка для журнала Actions. */
'use strict';
const fs=require('fs'), path=require('path'), crypto=require('crypto');
const E=require('./index'), PR=require('./probe'), AS=require('../store');
const DAY=864e5;
/* зафиксированный хэш плана (sha256 файла). Менять план — только вместе с этой строкой и отметкой в отчёте («план менялся») */
const PLAN_FILE=path.resolve(__dirname,'../../../../docs/agent/EFFECT-PLAN.md');
const PLAN_SHA='cb63e11ce8e514b75094aecb14e4d652dae7551ebcff2e8ce1b8a2ea8a99cb2a';

function planSha(file){ try{ return crypto.createHash('sha256').update(fs.readFileSync(file||PLAN_FILE)).digest('hex'); }catch(e){ return null; } }

/* сверка плана: frozen — с хэшем в коде; first — с хэшем первой ночи (хранится; не перезаписывается) */
async function planCheck(store,now,o){ o=o||{}; const sha=o.sha!==undefined?o.sha:planSha(o.file), frozen=o.frozen||PLAN_SHA;
  let first=null; try{ first=await store.get('ag_cfg','eff|plan'); }catch(e){}
  if(!first&&sha){ first={id:'eff|plan', sha, first:now}; try{ await store.put('ag_cfg',first,{ifNotExists:true}); }catch(e){} }
  const ok=!!sha&&sha===frozen&&(!first||first.sha===sha);
  const note=!sha?'файла плана нет — сверка невозможна':sha!==frozen?'план изменён относительно зафиксированного (PLAN_SHA) — выводы помечены':first&&first.sha!==sha?'план менялся после начала сбора — выводы помечены':'план не менялся';
  return {sha, frozen, first:first&&first.first||now, firstSha:first&&first.sha||sha, ok, note}; }

async function activeSids(store,now,days){ const sids=new Set(); for(const d of AS.days(now-days*DAY,now,days+1)) for(const x of await store.query(AS.IX,'lact|'+d)) sids.add(String(x.r)); return sids; }

/* ученик → {id, arm, lv, dv, obs} */
async function studentOf(o,sid,from,to){ const {store,L,cfg,R}=o, arm=R.armPure(sid,cfg)==='on'?'on':'ctl';
  const ev=await L.events(sid,null,null,{since:from-60*DAY}), x=await PR.load(store,sid);
  const s=E.student(ev,Object.assign({now:to, from, sid, p:(cfg.effect||{}).taskRct||0},x)); return Object.assign({id:sid, arm},s); }

/* блок группы преподавателя: завершённая неделя, когорта — вступившие до её конца, события — после вступления; ячейка видна,
   если ≥ K студентов и среди них ≥ K без поимённого согласия (или таких нет) — как lib/teacher.aggregate */
async function groupBlocks(o,sids){ const {store,now}=o, T=require('../../teacher'), K=T.K, week=T.doneWeeks(now,1)[0], wEnd=T.weekStart(week)+7*DAY, gids=new Set(), out=[];
  for(const sid of sids){ try{ const m=await store.get(AS.IX,{h:'tmu|'+sid, r:'0'}); if(m&&m.gid) gids.add(String(m.gid)); }catch(e){} }
  for(const gid of gids){ const key='eff|g|'+gid+'|'+week; try{ if(await store.get('ag_cfg',key)) continue; }catch(e){}
    const ms=(await store.query(AS.IX,'tgm|'+gid)).filter(m=>m&&m.cv===T.CONSENT_VER&&m.at&&T.joinT(m)<wEnd), NM=new Set(ms.filter(T.named).map(m=>String(m.uid)));
    const enough=set=>{ if(set.size<K) return false; let un=0; for(const u of set) if(!NM.has(u)) un++; return un===0||un>=K; };
    const studs=[]; for(const m of ms){ const st=await studentOf(o,String(m.uid),T.joinT(m),wEnd-1); if(st.obs.length) studs.push(st); }
    const A=E.aggregate(studs,{enough, metrics:['lc','hint','fade','xfer','r14','r28','give','giveTrend'], minFam:1e9});
    const body={week, n:ms.length, at:now, all:A.groups.all, curves:{err:A.curves.err, hint:A.curves.hint}, k:K};
    try{ await store.put('ag_cfg',{id:key, body},{ifNotExists:true}); out.push(gid); }catch(e){} }
  return {week, groups:out.length}; }

async function night(o){ o=o||{}; const store=o.store, now=o.now||Date.now(), cfg=o.cfg||{}, P=E.PLAN;
  const R=require('../route'), KG=require('../kg'), LR=require('../learner');
  const L=o.learner||LR.create({store, now:()=>now, qmatrix:KG.qmatrix, prerequisites:KG.kcPrerequisites, kcs:KG.kcs(), errorsOf:KG.errorsOf, activity:false});
  const plan=await planCheck(store,now,o.plan), from=Math.max(plan.first-60*DAY,now-P.window*DAY), ctx={store, now, cfg, L, R};
  const sids=o.sids||await activeSids(store,now,P.window), studs=[];
  for(const sid of sids){ try{ const s=await studentOf(ctx,sid,from,now); if(s.obs.length) studs.push(s); }catch(e){} }
  const A=E.aggregate(studs), k=P.primary.length, adj=E.aggregate(studs,{alpha:P.alpha/k, metrics:P.primary, noCurves:true}).groups.all;
  const weeks=Math.floor((now-plan.first)/(7*DAY)), decision=E.decide(A,{weeks, stats:adj});
  const body={at:now, plan, n:A.n, groups:A.groups, curves:A.curves, cuts:A.cuts, decision, flagged:!plan.ok,
    cfg:{hold:cfg.hold==null?10:cfg.hold, share:cfg.share==null?100:cfg.share, transfer:!!(cfg.effect||{}).transfer, taskRct:(cfg.effect||{}).taskRct||0}};
  let teach=null; if(o.groups!==false){ try{ teach=await groupBlocks(ctx,sids); }catch(e){ teach={error:String(e&&e.message||e).slice(0,100)}; } }
  /* «Проверь свой лист»: у кого экран уже открыт против тех, кто ждёт (fp/wave.js) */
  try{ body.fp=require('../fp/wave').compare(studs,now); }catch(e){ body.fp=null; }
  try{ await store.put('ag_cfg',{id:'eff|last', body}); await store.put(AS.IX,{h:'eff|'+AS.day(now), r:'0', t:now, n:A.n, decision, plan:{ok:plan.ok, sha:plan.sha}}); }catch(e){}
  return Object.assign(body,{teach}); }

/* строка для открытого журнала: числа там всё равно маскирует live (#) — здесь только состояние */
function text(r){ if(!r) return 'Эффект: нет данных.'; const d=r.decision||{}, ms=Object.entries(d.metrics||{}).map(([m,x])=>m+': '+x.status).join('; ');
  return 'Эффект (учит ли): учеников агент '+r.n.on+' / контроль '+r.n.ctl+'; '+(d.final?'итоговый анализ':'набор (промежуточно, без решений)')+'; '+ms+'; '+(r.plan.ok?'план не менялся':'ПЛАН: '+r.plan.note)+'.'; }

/* блок группы для панели: последняя готовая неделя ≤ want; когорта уменьшилась после расчёта — скрыт */
async function groupBlock(store,gid,members,weeks){ const T=require('../../teacher');
  for(const w of weeks){ let x=null; try{ x=await store.get('ag_cfg','eff|g|'+gid+'|'+w); }catch(e){} if(!x||!x.body) continue;
    if(T.cohortOf(members,w)<x.body.n) return {week:w, hidden:true, why:'состав группы изменился'};
    return x.body; }
  return null; }

module.exports={night, text, planCheck, planSha, groupBlock, PLAN_FILE, PLAN_SHA};
