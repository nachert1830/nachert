/* Метрики эффекта, живые крючки (route.js) и чтение для ночного прохода. Хранение — ag_ix (h, r), новых таблиц нет; право на забвение —
   privacy BY_SID ('efw', 'xfr', 'efk'):
     'efw|ученик' r НЕДЕЛЯ (пн, UTC)  — {n вопросов Мармеладу, give — из них просьб готового ответа, dm/dd — запросов с телефона / ПК}
     'xfr|ученик' r НЕДЕЛЯ             — проба «реши сам» (AGENT_TRANSFER): {kind xfer|r14|r28, t тема, seed, at, ok 0|1|null, sp — была подсказка, done}
     'efk|ученик' r время.i            — исход на РК (режим РК преподавателя; только при AGENT_TASK_RCT): {tp тип задачи, ok, a подсказок, t}
   Проба раз в неделю: удержание (r28 → r14: тема, последняя практика которой 24–35 / 11–18 суток назад, ≥ 2 подходов) или перенос (тема,
   решённая ≥ 2 раз за 14 суток, не сегодня) — новый вариант той же темы (seed по хэшу). Предлагается ОДИНАКОВО обоим плечам (GET /api/agent/cfg:
   слепота сравнения не нарушается), исход — первая сверка ядром этого варианта (/ev или /out); подсказка до неё — проба испорчена (sp). */
'use strict';
const E=require('./index');
const DAY=864e5, IX='ag_ix';
const weekKey=t=>{ const d=new Date(t), wd=(d.getUTCDay()+6)%7; return new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()-wd)).toISOString().slice(0,10); };
const devOf=ua=>{ const s=String(ua||''); return !s?null:/Mobi|Android|iPhone|iPad|iPod|Opera Mini|IEMobile|Tablet/i.test(s)?'m':'d'; };
const TEXT='Новая задача того же типа, что ты уже решал. Без подсказок — так видно, чему ты научился.';   /* заголовок «Реши сам» — у карточки (new/probe.js) */

/* недельный счётчик вопросов и устройства. x: {ask?: bool, give?: bool, ua?} */
const DVS=new Set();   /* устройство недели уже записано (в процессе): /ev и /out без лишнего чтения базы */
async function mark(store,sid,now,x){ x=x||{}; const k={h:'efw|'+sid, r:weekKey(now)}, dv=devOf(x.ua), dk=sid+'|'+k.r+'|'+dv;
  if(!x.ask&&(!dv||DVS.has(dk))) return; if(DVS.size>20000) DVS.clear(); DVS.add(dk); let cur=null; try{ cur=await store.get(IX,k); }catch(e){}
  if(!x.ask&&cur&&(dv==='m'?cur.dm:cur.dd)) return;   /* устройство за неделю уже известно — без записи */
  const o=Object.assign({},k,cur||{n:0, give:0, dm:0, dd:0});
  if(x.ask){ o.n=(o.n|0)+1; if(x.give) o.give=(o.give|0)+1; }
  if(dv==='m') o.dm=(o.dm|0)+1; else if(dv==='d') o.dd=(o.dd|0)+1;
  try{ await store.put(IX,o); }catch(e){} }

/* сверить ядром можно только тему с числом ответа (rk3/tutor: q.ans; на странице РК3 проба спрашивает число с листа) */
const NUM=new Map(); function numeric(t){ if(!NUM.has(t)){ let ok=false; try{ ok=Number.isFinite(+require('../../rk3/tutor').taskOf({id:t, seed:1001, k:0, mode:'try'}).q.ans); }catch(e){} NUM.set(t,ok); } return NUM.get(t); }
/* какую пробу предложить по журналу → {kind, t, seed} | null */
function pick(events,now,sid){ const O=E.opps(events||[]).filter(x=>/^rk3:[a-z0-9]{1,12}:ans$/.test(x.st)&&numeric(x.st.split(':')[1])), by=new Map();
  for(const x of O){ const t=x.st.split(':')[1], c=by.get(t)||{n:0, last:0, recent:0}; c.n++; c.last=Math.max(c.last,x.tl); if(now-x.t<=14*DAY) c.recent++; by.set(t,c); }
  const age=c=>(now-c.last)/DAY, P=E.PLAN.ret, seed=t=>1+Math.floor(require('../safety/breaker').u01('xfr|'+sid+'|'+t+'|'+weekKey(now))*99999);
  for(const kind of ['r28','r14']){ const [a,b]=P[kind]; const c=[...by.entries()].filter(([,c])=>c.n>=2&&age(c)>=a&&age(c)<=b).sort((x,y)=>y[1].n-x[1].n||(x[0]<y[0]?-1:1))[0];
    if(c) return {kind, t:c[0], seed:seed(c[0])}; }
  const c=[...by.entries()].filter(([,c])=>c.recent>=2&&age(c)>=1).sort((x,y)=>y[1].recent-x[1].recent||(x[0]<y[0]?-1:1))[0];
  return c?{kind:'xfer', t:c[0], seed:seed(c[0])}:null; }

/* проба этой недели: есть — она же (решена — null); нет — выбрать и записать. o: {events, now} */
async function offer(store,sid,o){ const now=o.now, k={h:'xfr|'+sid, r:weekKey(now)}; let cur=null; try{ cur=await store.get(IX,k); }catch(e){}
  if(cur) return cur.ok==null&&!cur.sp?cur:null;
  const ev=typeof o.events==='function'?await o.events():o.events, p=pick(ev,now,sid); if(!p) return null;
  const row=Object.assign(k,p,{at:now, ok:null}); try{ if(!await store.put(IX,row,{ifNotExists:true})) return null; }catch(e){ return null; } return row; }

/* исходы /ev и /out: pairs — [{x (строка браузера: t, seed), e (событие журнала)}] → закрыть открытую пробу (текущая и прошлая неделя) */
async function outcome(store,sid,pairs,now){ const open=[]; for(const w of [weekKey(now),weekKey(now-7*DAY)]){ try{ const r=await store.get(IX,{h:'xfr|'+sid, r:w}); if(r&&r.ok==null&&!r.sp) open.push(r); }catch(e){} }
  let n=0; for(const r of open){ const hit=pairs.find(({x,e})=>x&&e&&String(x.t)===r.t&&x.seed===r.seed&&E.kernelAttempt(e)&&e.prov==='kernel');
    if(!hit) continue; const sp=(hit.e.assist|0)>0;
    try{ await store.update(IX,{h:r.h, r:r.r},sp?{sp:1, done:now}:{ok:hit.e.ok?1:0, done:now}); n++; }catch(e){} }
  return n; }

/* исходы в режиме РК (ученик в окне контрольной своей группы) */
async function rk(store,sid,evs,now){ let i=0; for(const e of evs){ if(!E.kernelAttempt(e)) continue;
    try{ await store.put(IX,{h:'efk|'+sid, r:now.toString(36)+'.'+(i++), tp:E.taskType(e.ref), ok:e.ok?1:0, a:e.assist|0, t:e.t}); }catch(err){} } return i; }

const rows=async(store,h)=>{ try{ return await store.query(IX,h); }catch(e){ return []; } };
const load=async(store,sid)=>({probes:await rows(store,'xfr|'+sid), weeks:await rows(store,'efw|'+sid), rk:await rows(store,'efk|'+sid)});

/* флаги: AGENT_TRANSFER (1 — пробы), AGENT_TASK_RCT (1 — доля PLAN.rctP; число 0 < p ≤ 0,5 — своя доля) */
const ON=/^(1|on|true|yes)$/i;
function fromEnv(env){ env=env||{}; const v=String(env.AGENT_TASK_RCT==null?'':env.AGENT_TASK_RCT).trim();
  const p=ON.test(v)?E.PLAN.rctP:(+v>0&&+v<=0.5?+v:0); return {transfer:ON.test(String(env.AGENT_TRANSFER||'').trim()), taskRct:p}; }
const REST='В этой задаче Мармелад отдыхает — реши сам. Так мы честно проверяем, чему ты уже научился; в следующих задачах он снова рядом.';

module.exports={weekKey, devOf, mark, pick, numeric, offer, outcome, rk, load, fromEnv, TEXT, REST};
