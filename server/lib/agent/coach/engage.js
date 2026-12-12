/* «Мармелад-2», механики вовлечения на пользу (coach): подборка недели, вызов, точки остановки, итоги, серии, социальная норма,
   холодный старт. Без модели, без сети. Подключается в coach/index.js; чистые части — здесь же, для тестов.
   ГЛАВНОЕ: награда — только честная (поздняя самостоятельная попытка, проверенная ядром) и экзамен. Время на сайте, возвраты, серии —
   ограничители и описательные метрики, НИКОГДА не награда. Без наказаний за пропуск, без ложной срочности, без бесконечной ленты.
   Каждая механика — за флагом (policy/engage.js → FLAGS; по умолчанию — по предрегистрированной проверке на двойнике,
   tools/agent/engage-power.js).

     await C.weekly(sid, {now, items?, n?}) → {week, items:[{ref, kc, title, why:'weak'|'fade'|'explore', p_now, p_week}], text} — «подборка недели»
       (Discover Weekly / BaRT: эксплуатация + разведка): слабые KC (p сейчас < thr, встречались) + скоро забываемые (сейчас ≥ thr, через 7 сут < thr)
       + одна «разведка» — новый KC у границы знаний (все опоры освоены). Выбор разведки детерминирован по (ученик, неделя).
     await C.boss(sid, {now, ctx?, closed?, items?, k?}) → {ref, kc, title, p, text, why} | {skip: причина} — неожиданный «вызов»
       (переменное подкрепление: ошибка предсказания награды Schultz 1997 — радует неожиданное): трудная задача на давно встреченное
       (большинство KC — ≥ 1 сут назад), без подсказок; расписание — случайное (ГСЧ по ученику и счётчику), вероятность выше в конце темы (closed).
       Маска (policy/engage.js → bossWhy): не новичку, не при буксовании, усталости, уходе, прокликивании, не во время подсказки.
     await C.stop(sid, {now, ref, fatigue?, struggle?, minutes?, n?}) → {stop:true, why:'mastered'|'tired'|'done', text} | {stop:false}
       — «хорошее место закончить» (анти-лента): только после честного успеха (уйти на подъёме); при освоении KC (p пересёк thr этой
       попыткой, не раньше 2-й задачи дня) или усталости, или когда дневная порция сделана (n ≥ day). После ошибки — никогда.
     await C.recap(sid, {from, to}) → {from, to, mastered:[{kc,title}], beaten:[{err,title,was}], solved, theta_sp:{from,to,d}, lines:[…]}
       — итоги (Wrapped): освоенные навыки, побеждённые ошибки (была ≥ 2 раз → после последней ≥ 2 честных успеха на том же KC), рост θ_spatial.
       Ни часов, ни заходов.
     await C.streak(sid, {now, tz?}) → {days, best, today, text|null} — серия дней с честно решённой задачей (сам, без подсказки, ядро);
       заход не считается. Пропуск — серия молча начинается заново: ни «потеряешь», ни штрафа (text только при days ≥ 2, без угроз).
     C.norm — общая статистика ошибок (createNorm): record(sid, {kc, err, ok}), line({kc, err}) → {pct, n, text} | null — «N % студентов
       путают это место» только при выборке ≥ minN учеников по KC и доле в [minPct, 95 %]; иначе молчим (никаких выдуманных чисел).
     await C.cold.start(sid, {now, items}) / answer(sid, {id, ref, ok, now}) / frontier — холодный старт (≈ 5 мин): адаптивная диагностика
       по Эло/IRT (Pelánek 2016): трудность задачи — глубина опор в графе; следующая — с трудностью ближе всего к оценке θ, из ещё не
       проверенных тем; стоп — n заданий или 5 мин. Итог — стартовая граница знаний (KC с P(верно) ≥ ½ по оценке). Исходы — обычные
       попытки ядра (пишет вызывающий), модель ученика учится на них как на любых других. */
'use strict';
const LR=require('../learner'), EV=LR.events;
const DAY=864e5, MIN=6e4;
const sig=z=>1/(1+Math.exp(-z));
const topicOf=ref=>{ const a=String(ref).split(':'); return a.length>1?a[1]:a[0]; };

const DEF=Object.freeze({
  weekly:Object.freeze({weak:3, fade:2, explore:1, horizon:7}),
  boss:Object.freeze({rate:0.2, closed:0.6, minSolved:8, minKcN:2, gap:4, age:1, lo:0.3, hi:0.9}),
  stop:Object.freeze({day:6, minN:2}),
  streak:Object.freeze({tz:3}),        /* часовой пояс дня серии, ч (МСК) */
  norm:Object.freeze({minN:30, minPct:10, maxPct:95, step:5}),
  cold:Object.freeze({n:5, ms:5*MIN, K0:1, Kd:0.5, b0:-0.8, bd:0.35})});

/* ── чистые части ── */
/* ГСЧ по строке (mulberry32 от FNV-1a) — расписание вызова воспроизводимо и не зависит от порядка вызовов */
function hash(s){ let h=2166136261; s=String(s); for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); } return h>>>0; }
function u01(s){ let a=hash(s)+0x6D2B79F5|0; a=Math.imul(a^a>>>15,a|1); a^=a+Math.imul(a^a>>>7,a|61); return ((a^a>>>14)>>>0)/4294967296; }
/* неделя ISO по UTC (подборка недели и итоги — по неделям) */
function isoWeek(t){ const d=new Date(t), day=(d.getUTCDay()+6)%7; d.setUTCDate(d.getUTCDate()-day+3);
  const y=d.getUTCFullYear(), j=new Date(Date.UTC(y,0,4)); return y+'-W'+String(1+Math.round(((d-j)/DAY-3+(j.getUTCDay()+6)%7)/7)).padStart(2,'0'); }
/* день серии: сутки в часовом поясе tz */
const dayOf=(t,tz)=>Math.floor((t+(tz==null?DEF.streak.tz:tz)*36e5)/DAY);
/* честно решённая задача: попытка без подсказки, верно, проверена серверным ядром (не «По памяти», не экстернат) */
const honest=e=>EV.measuredServer(e)&&e.kind==='attempt'&&e.ok===1&&!e.assist;

/* серия по списку событий: дни с хотя бы одной честной задачей; текущая — подряд до сегодня (или до вчера: сегодня ещё не поздно, без угроз) */
function streakOf(events,now,tz){ const D=new Set(events.filter(e=>honest(e)&&e.t<=now).map(e=>dayOf(e.t,tz))), d0=dayOf(now,tz);
  const days=[...D].sort((a,b)=>a-b); let best=0, run=0, prev=null;
  for(const d of days){ run=prev!=null&&d===prev+1?run+1:1; best=Math.max(best,run); prev=d; }
  let cur=0, d=D.has(d0)?d0:d0-1; while(D.has(d)){ cur++; d--; }
  return {days:cur, best, today:D.has(d0)}; }
const streakText=s=>s.days>=2?s.days+' дн. подряд ты решаешь сам — без подсказок.':null;

/* точка остановки: только после честного успеха; mastered — KC шага освоен этой попыткой; tired — усталость; done — дневная порция */
function stopPoint(x){ x=x||{}; if(!x.ok) return {stop:false};
  if(x.struggle==='leaving') return {stop:false};   /* уходит — и так уходит; предложение остановиться не нужно */
  /* освоение — не раньше minN-й задачи дня (не обрывать разминку); усталость — сразу после успеха; дневная порция — n ≥ day */
  const why=x.mastered&&(x.n==null||x.n>=DEF.stop.minN)?'mastered':x.fatigue?'tired':x.n>=(x.day||DEF.stop.day)?'done':null;
  if(!why) return {stop:false};
  return {stop:true, why, text:STOP_TEXT[why](x.title)}; }
const STOP_TEXT=Object.freeze({
  mastered:t=>'Навык '+(t?'«'+t+'» ':'')+'освоен — хорошее место закончить. Завтра проверим, держится ли.',
  tired:()=>'Последняя задача — сам и верно. Отличный момент остановиться: отдохнувшим вспомнишь лучше.',
  done:()=>'Порция на сегодня сделана. Можно закончить на хорошей ноте.'});

/* холодный старт: Эло/IRT-оценка θ по ответам и выбор следующего задания */
const bOf=(npre,C)=>C.b0+C.bd*npre;
function coldNext(st,items,C){ const probed=new Set(st.outs.map(o=>o.topic)), used=new Set(st.outs.map(o=>o.ref));
  let best=null, bd=Infinity;
  for(const it of items){ if(used.has(it.ref)) continue; const d=Math.abs(it.b-st.theta)+(probed.has(it.topic)?1:0);
    if(d<bd-1e-9||(Math.abs(d-bd)<1e-9&&best&&it.ref<best.ref)){ bd=d; best=it; } }
  return best; }
function coldUpdate(st,b,ok,C){ const K=C.K0/(1+C.Kd*st.outs.length); st.theta+=K*((ok?1:0)-sig(st.theta-b)); return st.theta; }

/* ── подключение к coach ── */
function attach(C0,ctx){ const {learner, kg, o, itemsOf}=ctx, store=o.store||null;
  const title=id=>{ const n=kg.node(id); return n&&n.title||id; };
  const pre=kc=>(kg.kcPrerequisites?kg.kcPrerequisites(kc)||[]:[]);
  const pKC=(S,P,kc,t)=>{ const c=S.kc[kc]; return sig(P.b+S.theta+(c?c.psi:0)+P.k*LR.actrEx(c?c.tr:[],t/DAY,P)); };
  const seen=(S,kc)=>!!(S.kc[kc]&&S.kc[kc].n>0);
  /* задача на KC: сначала шаги ровно с этим KC, потом — с ним среди прочих */
  const itemFor=(items,kc,used)=>items.filter(i=>i.kc.indexOf(kc)>=0&&!used.has(i.ref)).sort((a,b)=>a.kc.length-b.kc.length||(a.ref<b.ref?-1:1))[0]||null;

  async function weekly(sid,op){ op=op||{}; const now=op.now==null?Date.now():+op.now, W=Object.assign({},DEF.weekly,op.n||{});
    const {S,P}=await learner.snapshot(sid,now), thr=o.thr||P.thr, items=itemsOf(op.items), wk=isoWeek(now);
    const U=new Set(); items.forEach(i=>i.kc.forEach(k=>U.add(k)));
    const rows=[...U].map(kc=>({kc, p:pKC(S,P,kc,now), pw:pKC(S,P,kc,now+W.horizon*DAY), s:seen(S,kc)}));
    const weak=rows.filter(r=>r.s&&r.p<thr).sort((a,b)=>a.p-b.p||(a.kc<b.kc?-1:1)).slice(0,W.weak);
    const fade=rows.filter(r=>r.s&&r.p>=thr&&r.pw<thr).sort((a,b)=>a.pw-b.pw||(a.kc<b.kc?-1:1)).slice(0,W.fade);
    /* разведка: не встречался, все опоры из набора освоены — граница знаний; выбор детерминирован по (ученик, неделя) */
    const P0=new Map(rows.map(r=>[r.kc,r]));
    const edge=rows.filter(r=>!r.s&&pre(r.kc).every(k=>!P0.has(k)||P0.get(k).p>=thr)).sort((a,b)=>a.kc<b.kc?-1:1);
    const ex=edge.length&&W.explore?[edge[Math.floor(u01(sid+'|'+wk)*edge.length)]]:[];
    const used=new Set(), out=[];
    for(const [why,L] of [['weak',weak],['fade',fade],['explore',ex]]) for(const r of L){ const it=itemFor(items,r.kc,used); if(!it) continue; used.add(it.ref);
      out.push({ref:it.ref, kc:r.kc, title:title(r.kc), why, p_now:+r.p.toFixed(3), p_week:+r.pw.toFixed(3)}); }
    const nw=out.filter(x=>x.why==='weak').length, nf=out.filter(x=>x.why==='fade').length, ne=out.filter(x=>x.why==='explore').length;
    const text=out.length?'Подборка недели: '+[nw?nw+' — подтянуть':'', nf?nf+' — освежить, пока не забылось':'', ne?'1 — новое у границы того, что знаешь':''].filter(Boolean).join(', ')+'.':null;
    return {week:wk, items:out, text}; }

  /* вызов: состояние (счётчик возможностей и последний вызов) — ag_ix 'boss|sid' при store, иначе память процесса */
  const BS=new Map();
  const bGet=async sid=>store?(await store.get('ag_ix',{h:'boss|'+sid, r:'0'}))||{n:0, last:null}:BS.get(sid)||{n:0, last:null};
  const bPut=async(sid,x)=>{ if(store) return store.put('ag_ix',Object.assign({h:'boss|'+sid, r:'0'},x)); BS.set(sid,x); if(BS.size>5000) BS.delete(BS.keys().next().value); };
  async function boss(sid,op){ op=op||{}; const now=op.now==null?Date.now():+op.now, B=Object.assign({},DEF.boss,o.boss||{}), POLE=require('../policy/engage');
    const ev=(await learner.events(sid,null,null,{since:now-60*DAY})).filter(EV.measured);
    const solved=ev.filter(honest).length, why=POLE.bossWhy(Object.assign({solved},op.ctx||{}),B);
    if(why) return {skip:why};
    const st=await bGet(sid); st.n=(st.n|0)+1;
    /* переменное расписание: не чаще раза в gap возможностей; шанс rate (в конце темы — closed) по ГСЧ (ученик, номер возможности) */
    const since=st.last==null?Infinity:st.n-st.last;
    if(since<B.gap||u01('boss|'+sid+'|'+st.n)>=(op.closed?B.closed:B.rate)){ await bPut(sid,st); return {skip:'расписание'}; }
    const {S,P}=await learner.snapshot(sid,now), items=itemsOf(op.items);
    /* задача: все KC встречались, большинство — не позже чем age суток назад (вспомнить, а не повторить только что); прогноз в [lo, hi] —
       трудно, но посильно; выбирается самая трудная (ниже прогноз, больше KC) */
    const lastT=kc=>{ const c=S.kc[kc]; return c&&c.tr&&c.tr.length?c.tr.reduce((m,u)=>Math.max(m,u.d),-Infinity)*DAY:null; };
    let best=null;
    for(const it of items){ if(!it.kc.every(k=>seen(S,k)&&lastT(k)!=null)||2*it.kc.filter(k=>now-lastT(k)>=B.age*DAY).length<it.kc.length) continue;
      let z=0; it.kc.forEach(k=>{ const p=pKC(S,P,k,now); z+=Math.log(Math.max(1e-6,p)/Math.max(1e-6,1-p)); }); const p=sig(z/it.kc.length);
      if(p<B.lo||p>B.hi) continue; const sc=p-0.05*it.kc.length;
      if(!best||sc<best.sc-1e-12||(Math.abs(sc-best.sc)<1e-12&&it.ref<best.ref)) best={it, p, sc}; }
    if(!best){ await bPut(sid,st); return {skip:'нет задачи'}; }
    st.last=st.n; st.at=now; await bPut(sid,st);
    const kc=best.it.kc[0];
    return {ref:best.it.ref, kc, title:title(kc), p:+best.p.toFixed(3), why:op.closed?'closed':'random',
      text:(op.closed?'Тема закрыта — вызов: ':'Вызов: ')+'задача на «'+title(kc)+'» без подсказок. Можно отказаться — ничего не потеряешь.'}; }

  async function stop(sid,op){ op=op||{}; const now=op.now==null?Date.now():+op.now;
    const ev=(await learner.events(sid,null,null,{since:now-DAY})).filter(e=>EV.measured(e)&&e.t<=now);
    const last=op.ref?ev.filter(e=>e.ref===op.ref).pop():ev[ev.length-1];
    if(!last||!honest(last)) return {stop:false};
    /* освоение этой попыткой: p(KC) до неё < thr, после ≥ thr (модель ученика, as-of) */
    const {S,P}=await learner.snapshot(sid,now), thr=o.thr||P.thr, B=(await learner.snapshot(sid,last.t-1)).S;
    const kc=(last.kc||[]).find(k=>pKC(B,P,k,last.t)<thr&&pKC(S,P,k,now)>=thr)||null;
    const nDay=ev.filter(e=>honest(e)&&dayOf(e.t)===dayOf(now)).length;
    return stopPoint({ok:true, mastered:!!kc, title:kc?title(kc):null, fatigue:!!op.fatigue, struggle:op.struggle, n:op.n==null?nDay:op.n, day:op.day}); }

  async function recap(sid,op){ op=op||{}; const to=op.to==null?Date.now():+op.to, from=op.from==null?to-7*DAY:+op.from;
    const A=(await learner.snapshot(sid,from)).S, {S:Z,P}=await learner.snapshot(sid,to), thr=o.thr||P.thr;
    const ev=(await learner.events(sid,null,null,{since:from})).filter(e=>EV.measured(e)&&e.t>=from&&e.t<=to);
    const kcs=new Set(); ev.forEach(e=>(e.kc||[]).forEach(k=>kcs.add(k)));
    const mastered=[...kcs].filter(k=>pKC(A,P,k,from)<thr&&pKC(Z,P,k,to)>=thr).sort().map(kc=>({kc, title:title(kc)}));
    const errs={}; ev.forEach(e=>{ if(e.err) (errs[e.err]=errs[e.err]||[]).push(e); });
    const beaten=[];
    for(const [err,L] of Object.entries(errs)){ if(L.length<2) continue; const tl=L[L.length-1].t, K=new Set(L.flatMap(e=>e.kc||[]));
      const after=ev.filter(e=>e.t>tl&&(e.kc||[]).some(k=>K.has(k)));
      if(after.filter(honest).length>=2){ const n=kg.node(err); beaten.push({err, title:n&&n.title||err, was:L.length}); } }
    beaten.sort((a,b)=>b.was-a.was||(a.err<b.err?-1:1));
    const solved=ev.filter(honest).length, sp={from:+(A.theta_spatial||0).toFixed(3), to:+(Z.theta_spatial||0).toFixed(3)}; sp.d=+(sp.to-sp.from).toFixed(3);
    const lines=[];
    if(mastered.length) lines.push('Освоено: '+mastered.slice(0,5).map(x=>'«'+x.title+'»').join(', ')+(mastered.length>5?' и ещё '+(mastered.length-5):'')+'.');
    if(beaten.length) lines.push('Побеждено: '+beaten.slice(0,3).map(x=>'«'+String(x.title).replace(/[.\s]+$/,'')+'» (было '+x.was+' раз)').join(', ')+'.');
    if(sp.d>=0.05) lines.push('Пространственное мышление выросло: '+(sp.d>0?'+':'')+sp.d.toFixed(2)+'.');
    if(solved) lines.push('Решено самостоятельно: '+solved+'.');
    return {from, to, mastered, beaten, solved, theta_sp:sp, lines}; }

  async function streak(sid,op){ op=op||{}; const now=op.now==null?Date.now():+op.now;
    const ev=await learner.events(sid,null,null,{since:now-400*DAY}), s=streakOf(ev,now,op.tz);
    return Object.assign(s,{text:streakText(s)}); }

  /* холодный старт: состояние в памяти процесса или ag_ix 'cold|sid' */
  const CS=new Map();
  const cGet=async sid=>store?await store.get('ag_ix',{h:'cold|'+sid, r:'0'}):CS.get(sid)||null;
  const cPut=async(sid,x)=>{ if(store) return store.put('ag_ix',Object.assign({h:'cold|'+sid, r:'0'},x)); CS.set(sid,x); };
  const coldItems=items=>itemsOf(items).map(i=>{ let m=0; i.kc.forEach(k=>{ m=Math.max(m,pre(k).length); }); return Object.assign({},i,{b:bOf(m,DEF.cold)}); });
  const cold={
    async start(sid,op){ op=op||{}; const now=op.now==null?Date.now():+op.now, C=Object.assign({},DEF.cold,op.cold||{});
      const ev=(await learner.events(sid,null,null,{since:0})).filter(EV.measured);
      if(ev.length) return {error:'not_new'};   /* холодный старт — только у нового ученика */
      const st={id:'cold'+hash(sid+'|'+now).toString(36), at:now, theta:0, outs:[], n:C.n, ms:C.ms, done:false};
      const it=coldNext(st,coldItems(op.items),C); if(!it) return {error:'no_items'};
      st.cur={ref:it.ref, b:it.b, topic:it.topic}; await cPut(sid,st);
      return {id:st.id, item:{ref:it.ref, kc:it.kc}, n:0, max:C.n, hints:false}; },
    async answer(sid,op){ op=op||{}; const now=op.now==null?Date.now():+op.now, C=Object.assign({},DEF.cold,op.cold||{}), st=await cGet(sid);
      if(!st||st.done||st.id!==op.id) return {error:'no_session'};
      if(!st.cur||st.cur.ref!==op.ref) return {error:'ref'};
      coldUpdate(st,st.cur.b,!!op.ok,C); st.outs.push({ref:st.cur.ref, topic:st.cur.topic, b:st.cur.b, ok:op.ok?1:0});
      const items=coldItems(op.items);
      const it=st.outs.length<st.n&&now-st.at<st.ms?coldNext(st,items,C):null;
      if(!it){ st.done=true; st.cur=null; await cPut(sid,st);
        const edge=[...new Set(items.filter(i=>sig(st.theta-i.b)>=0.5).flatMap(i=>i.kc))].sort();
        return {state:'done', theta:+st.theta.toFixed(3), n:st.outs.length, frontier:edge}; }
      st.cur={ref:it.ref, b:it.b, topic:it.topic}; await cPut(sid,st);
      return {state:'active', item:{ref:it.ref, kc:it.kc}, n:st.outs.length, theta:+st.theta.toFixed(3)}; },
    async state(sid){ return cGet(sid); }};

  return {weekly, boss, stop, recap, streak, cold, norm:o.norm||null}; }

/* социальная норма: агрегаты по KC — число разных учеников с исходом ядра и число разных учеников, сделавших ошибку err.
   Ученик в агрегате — только хэш (dedupe), сами счётчики анонимны. Таблица ag_ix: h 'nrm|' + kc, r 'n' | 'e|' + err; dedupe — r 'u|' + хэш */
function createNorm(o){ o=o||{}; const store=o.store, N=Object.assign({},DEF.norm,o.norm||{}), mem=new Map(), salt=o.salt||'nrm';
  const get=async(h,r)=>store?await store.get('ag_ix',{h,r}):mem.get(h+'#'+r)||null;
  const put=async x=>store?store.put('ag_ix',x):mem.set(x.h+'#'+x.r,x);
  const uid=sid=>hash(salt+'|'+sid).toString(36);
  async function once(h,r){ if(await get(h,r)) return false; await put({h,r,v:1}); return true; }
  async function bump(h,r){ const c=(await get(h,r))||{h,r,n:0}; c.n++; await put(c); }
  async function record(sid,x){ x=x||{}; for(const kc of [].concat(x.kc||[])){ const h='nrm|'+kc, u=uid(sid);
      if(await once(h,'u|'+u)) await bump(h,'n');
      if(x.err&&await once(h,'u|'+u+'|'+x.err)) await bump(h,'e|'+x.err); } }
  async function line(x){ x=x||{}; if(!x.err) return null; let best=null;
    for(const kc of [].concat(x.kc||[])){ const h='nrm|'+kc, n=((await get(h,'n'))||{}).n|0, e=((await get(h,'e|'+x.err))||{}).n|0;
      if(n<N.minN) continue; const pct=100*e/n; if(pct<N.minPct||pct>N.maxPct) continue;
      if(!best||n>best.n) best={kc, n, e, pct}; }
    if(!best) return null;
    const r=Math.max(N.step,Math.round(best.pct/N.step)*N.step);
    return {kc:best.kc, n:best.n, pct:r, text:'Это место путают '+r+' % студентов — ты не один. Разберёмся.'}; }
  return {record, line, opts:N}; }

module.exports={DEF, attach, createNorm, streakOf, streakText, stopPoint, STOP_TEXT, isoWeek, dayOf, honest, coldNext, coldUpdate, bOf, u01, hash};
