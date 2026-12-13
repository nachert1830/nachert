/* Мармелад-2, слой 5: честная (задержанная) награда политики. К живым маршрутам и расписанию не подключено.
   Награда «здесь и сейчас» поощряет выдачу ответа (Bastani 2025, PNAS: −17 % на экзамене без ИИ), поэтому r считается только по
   ПОЗДНЕЙ самостоятельной попытке, которую проверило ядро:
     r = 1 — ученик не раньше чем через minDelay (1 сутки) и не позже window (7 суток) после решения верно, без подсказок (assist 0,
             без hint на этом шаге за hintGap до попытки), решил шаг, KC которого (qmatrix(ref)) покрывают KC решения;
     r = 0 — первая самостоятельная попытка тех же KC в окне неверна (по умолчанию outcome 'first', assisted 'ignore');
     попытка с помощью — лечение, не измерение (как в модели ученика), и в окне не считается ни успехом, ни провалом;
     «любой успех из N попыток» не годится: больше попыток — больше шансов, награда завышается у политик, которые меньше помогают
     (цифровой двойник класса: при 'fail'/'any' знак Δнаграды расходился со знаком Δэкзамена, при 'ignore'/'first' совпал 6 из 6);
     пропуск — измеренного исхода в окне нет (это не 0: отсутствие данных — не провал). После window + grace пропуск окончательный.
   Награда — только по исходу, проверенному ядром НА СЕРВЕРЕ (prov kernel: ответ студента сверяет сервер, route.js → verify).
   Исход из браузера (prov browser-kernel: флаг «верно» шлёт клиент, подделать можно; так приходят задачи РК3 без числового ответа —
   касательные плоскости, построения) в награду не идёт: если в окне только такие исходы — пропуск why 'unverified' (не 0 и не 1).
   browserW > 0 — прежний режим (вес браузерного исхода в апостериорах и воротах ρ), только для двойника и старых прогонов.
   Связь решения с учеником — интерфейс со слоем 4 (рантайм пишет её рядом с журналом хода, decision_id берёт из policy.decide):
     link(store, {decision_id, sid, ref, kc?, t?, rules?}) → таблица ag_dlink (ключ — decision_id).
       sid — ученик (как в ag_ev), ref — шаг по контракту графа ('rk3:<тема>:<шаг>'), kc — KC фокуса (иначе ctx.kc решения, иначе qmatrix(ref)),
       rules — id правил памяти опыта, выданных рантайму в этом ходе (retrieve) — для отката вредных правил.
   Идемпотентность: заявка ag_rw (put ifNotExists) до policy.reward; повторный запуск видит заявку и не начисляет второй раз;
   если прошлый запуск упал между заявкой и наградой — доначисляет ту же r из заявки (policy.reward сам отказывает, если r уже есть). */
'use strict';
const EV=require('../learner/events'), {ix}=require('../store');
const DAY=864e5, HOUR=36e5;
const DEF=Object.freeze({minDelay:DAY, window:7*DAY, grace:2*DAY, lookback:14*DAY, browserW:0, hintGap:12*HOUR, mode:'superset', assisted:'ignore', missing:'skip', credit:'all', outcome:'first', perSid:30});
const LINK='ag_dlink', CLAIM='ag_rw';
const ID=/^[A-Za-z0-9_.:\/#@|-]{1,160}$/;

async function link(store,x){ x=x||{};
  for(const f of ['decision_id','sid','ref']) if(!ID.test(String(x[f]==null?'':x[f]))) throw new Error('link: '+f);
  const kc=Array.isArray(x.kc)?[...new Set(x.kc.map(String))].filter(k=>ID.test(k)):null;
  const rules=Array.isArray(x.rules)?x.rules.map(String).filter(r=>ID.test(r)).slice(0,20):[];
  const item={id:String(x.decision_id), sid:String(x.sid), ref:String(x.ref), kc, t:Number.isFinite(x.t)?x.t:null, rules};
  const ok=await store.put(LINK,item,{ifNotExists:true});
  if(ok){ const dd=await store.get('ag_dec',item.id); await ix.sid(store,{id:item.id, sid:item.sid, kc:item.kc||[]},dd?dd.ts:item.t!=null?item.t:Date.now()); }   /* решения ученика — для credit 'last' без скана */
  return ok; }

/* KC события: по графу (qmatrix), иначе — что записано в событии */
const kcOf=(e,qm)=>{ const q=qm?qm(e.ref)||[]:[]; return q.length?q:(e.kc||[]); };
function covers(have,need,mode){ const H=new Set(have); return mode==='overlap'?need.some(k=>H.has(k)):need.every(k=>H.has(k)); }

/* чистая функция: исход решения по событиям ученика → {r} | {skip, why}. d — запись ag_dec, l — ag_dlink.
   Варианты (o): assisted 'fail' — попытка с помощью в окне считается неудачей | 'ignore' — она не измерение (лечение, как в модели ученика);
   missing 'skip' — нет измерения в окне → пропуск | 'zero' — r = 0 (MNAR: приём, после которого не пробуют сами, не прячется в пропуск);
   credit 'all' — исход засчитывается каждому решению с этим окном | 'last' — только последнему решению по этим KC до исхода
   (o.others(sid) → [{id, ts, kc}] — решения ученика; более позднее решение, само имеющее право на этот исход (≥ minDelay до него), «забирает» кредит);
   outcome 'any' | 'first' — см. ниже. */
function judge(d,l,events,o){ o=Object.assign({},DEF,o||{}); const t0=d.ts, qm=o.qmatrix;
  const need=l.kc&&l.kc.length?l.kc:d.ctx&&d.ctx.kc?[d.ctx.kc]:qm?qm(l.ref)||[]:[];
  if(!need.length) return {skip:true, why:'no_kc'};
  const evs=events.filter(e=>e.sid===l.sid);
  /* без подсказок: assist 0 и не было hint/показа решения на этом шаге незадолго до попытки */
  const hinted=e=>evs.some(h=>h.ref===e.ref&&h.t<=e.t&&h.t>=e.t-o.hintGap&&(h.kind==='hint'||h.assist>0));
  const free=e=>(e.assist|0)===0&&!hinted(e);
  /* исходы: серверное ядро; браузерное (prov browser-kernel) — только если серверных в окне нет и browserW > 0, тогда награда идёт с весом browserW */
  const inW=f=>evs.filter(e=>f(e)&&e.t>=t0+o.minDelay&&e.t<=t0+o.window&&covers(kcOf(e,qm),need,o.mode));
  let inWin=inW(EV.measuredServer), w=1;
  if(!inWin.length&&o.browserW>0){ inWin=inW(e=>EV.measured(e)&&!e.rc&&e.prov!=='challenge'); w=o.browserW; }   /* ответ «По памяти» (rc) и экстернат (challenge) — не исход награды */
  if(o.assisted==='ignore') inWin=inWin.filter(free);
  /* ноль за отсутствие — только после окна + grace (поздно записанные исходы успевают прийти); раньше — временный пропуск */
  if(!inWin.length&&!(o.browserW>0)&&inW(e=>EV.measured(e)&&!e.rc&&e.prov==='browser-kernel').length) return {skip:true, why:'unverified'};
  if(!inWin.length) return o.missing==='zero'&&o.at!=null&&o.at>t0+o.window+o.grace?{r:0, ev:[], n:0, missing:true}:{skip:true, why:'no_outcome'};
  /* outcome 'any' — успех хоть одной самостоятельной попытки в окне (больше попыток — больше шансов) | 'first' — исход первой самостоятельной */
  const firstFree=inWin.find(free), win=o.outcome==='first'?(firstFree&&firstFree.ok===1?firstFree:null):inWin.find(e=>e.ok===1&&free(e)), first=win||firstFree||inWin[0];
  if(o.credit==='last'&&o.others){ const later=(o.others(l.sid)||[]).some(x=>x.id!==d.id&&x.ts>t0&&x.ts<=first.t-o.minDelay&&(x.kc||[]).some(k=>need.indexOf(k)>=0));
    if(later) return {skip:true, why:'superseded'}; }
  return {r:win?1:0, w, ev:(win?[win]:inWin).slice(0,5).map(e=>e.id||e.check_id), n:inWin.length}; }

/* run({store, policy, now, qmatrix, events?(sid)→[события], ...DEF}) — один проход задачи по расписанию */
async function run(o){ o=Object.assign({},DEF,o||{}); const store=o.store, pol=o.policy, now=(o.now||Date.now)();
  if(!store||!pol) throw new Error('store, policy');
  const J=EV.journal(store,()=>now), cache=new Map();
  /* журнал — только окно, которое может понадобиться решениям-кандидатам (не все годы): от самого раннего кандидата − hintGap − сутки */
  const since=now-o.window-o.grace-o.lookback-o.hintGap-DAY;
  const eventsOf=async sid=>{ if(!cache.has(sid)){ const all=o.events?await o.events(sid):await J.list(sid,{after:require('../learner/snap').afterOf(Math.floor(since))}); cache.set(sid,EV.knownAt(all,now,now)); } return cache.get(sid); };
  const prefix=o.name?o.name+'-':null;
  /* для credit 'last': решения ученика — из индекса 'sid|ученик' (время — из записи индекса) */
  const othersBy=new Map(); const othersOf=async sid=>{ if(!othersBy.has(sid)) othersBy.set(sid,(await ix.bySid(store,sid)).map(x=>({id:x.id, ts:x.ts, kc:x.kc||[]}))); const v=othersBy.get(sid); return ()=>v; };
  /* кандидаты — индекс «ждёт награды» за окно дней [now − window − grace − lookback; now − window], не вся ag_dec */
  const rows=(await ix.pending(store,now-o.window-o.grace-o.lookback,now-o.window)).filter(x=>x.ts+o.window<=now&&(!prefix||String(x.id).startsWith(prefix)));
  const decs=[]; for(const x of rows){ const d=await store.get('ag_dec',x.id); if(d&&d.r==null) decs.push(d); else await ix.unpend(store,x); }
  const out={scanned:decs.length, rewarded:0, r1:0, r0:0, skipped:{}, resumed:0, dup:0, final_skip:0, unverified:0};
  /* perSid — сколько наград один ученик даёт политике за проход (остальные решения ждут следующего прохода): один аккаунт не перевешивает класс */
  const per=new Map(), capped=sid=>o.perSid>0&&(per.get(sid)|0)>=o.perSid;
  const sk=w=>{ out.skipped[w]=(out.skipped[w]||0)+1; };
  /* ученик и правила — в журнал OPE (индекс 'rew|день'), чтобы память опыта не читала связь по каждому решению */
  const withSid=async(res,l)=>{ if(res&&res.ix&&l) try{ await store.update('ag_ix',res.ix,{sid:l.sid, rules:l.rules||[]}); }catch(e){} };
  for(const d of decs.sort((a,b)=>a.ts-b.ts)){
    const prev=await store.get(CLAIM,d.id);
    if(prev&&prev.state==='skipped'){ sk('final'); await ix.unpend(store,d); continue; }
    if(prev&&prev.state==='claimed'){ const res=await pol.reward(d.id,prev.r,{w:prev.w==null?1:prev.w}); if(res.ok){ out.resumed++; await withSid(res,await store.get(LINK,d.id)); await store.update(CLAIM,d.id,{state:'done',done:now}); } else out.dup++; continue; }
    const l=await store.get(LINK,d.id); if(!l){ sk('no_link'); if(now>d.ts+o.window+o.grace){ await store.put(CLAIM,{id:d.id, state:'skipped', why:'no_link', at:now},{ifNotExists:true}); await ix.unpend(store,d); out.final_skip++; } continue; }
    if(capped(l.sid)){ sk('per_sid'); continue; }
    const j=judge(d,l,await eventsOf(l.sid),Object.assign({},o,{at:now, others:o.credit==='last'?await othersOf(l.sid):null}));
    if(j.skip){ sk(j.why); if(j.why==='unverified') out.unverified++; if(now>d.ts+o.window+o.grace){ await store.put(CLAIM,{id:d.id, state:'skipped', why:j.why, at:now},{ifNotExists:true}); await ix.unpend(store,d); out.final_skip++; } continue; }
    /* заявка: кто первым записал — тот и начисляет */
    if(!(await store.put(CLAIM,{id:d.id, state:'claimed', r:j.r, w:j.w, ev:j.ev, n:j.n, at:now},{ifNotExists:true}))){ out.dup++; continue; }
    const res=await pol.reward(d.id,j.r,{w:j.w}); if(j.w<1) out.browser=(out.browser||0)+1;
    if(!res.ok){ out.dup++; await store.update(CLAIM,d.id,{state:'done', note:res.why}); continue; }
    per.set(l.sid,(per.get(l.sid)|0)+1);
    await withSid(res,l); await store.update(CLAIM,d.id,{state:'done', done:now}); out.rewarded++; out[j.r?'r1':'r0']++; }
  return out; }

module.exports={DEF, LINK, CLAIM, link, judge, run, covers, kcOf};
