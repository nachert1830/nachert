/* Модель ученика «Мармелада-2»: четыре читаемых слоя поверх журнала событий (events.js).
   1. Память по KC — активация ACT-R (lk/lib/rk3engine.js → memory, те же c, alpha, eps); рядом FSRS-4 с тем же интерфейсом
      (stab — устойчивость в днях; mem:'fsrs' подаёт её в прогноз вместо ACT-R — для сравнения на отложенной выборке).
   2. Умение по KC — Эло (как в rk3engine: θ студента, ψ по KC): p = σ(b + β(ref) + θ + [θ_spatial] + среднее по KC шага (ψ + k·A)).
   3. Заблуждения — бета-счётчики по узлам error: a — ошибка проявилась, b — была возможность и не проявилась.
   4. θ_spatial — отдельная способность пространственного мышления, обновляется на шагах с флагом sp.
   Честная награда: попытка с подсказкой — лечение, не измерение: сдвиг Эло, бета-счётчиков и сила следа × W[assist].
   Учится только на исходах ядра (events.measured); самоотчёт и текст не двигают освоение.
   Граф внедряется: create({qmatrix, prerequisites, store, now, kcs?, errorsOf?, difficulty?, params?}). */
'use strict';
const ENG=require('../../../../lk/lib/rk3engine.js');
const EV=require('./events');
const SN=require('./snap');
const DAY=864e5;

/* ── параметры — в одном месте ── */
const DEF=Object.freeze({
  /* из rk3engine.DEF (стартовые, подобраны по «историям» в server/test/rk3engine.test.js) */
  b:ENG.DEF.b, k:ENG.DEF.k, eps:ENG.DEF.eps, c:ENG.DEF.c, alpha:ENG.DEF.alpha,
  K:ENG.DEF.K, Ks:ENG.DEF.Ks, lim:ENG.DEF.lim, limT:ENG.DEF.limT,
  q:Object.freeze({clean:ENG.DEF.q.clean, fail:ENG.DEF.q.fail, see:ENG.DEF.q.see, pre:ENG.DEF.q.pre}),
  /* вес вида попытки по глубине помощи до неё: без помощи / idea / short / full */
  W:Object.freeze([1,0.6,0.35,0.1]),
  /* вес вида события-измерения */
  KW:Object.freeze({attempt:1,predict:0.5,explain:0.5,finderr:0.7}),
  BK:0.5,                      /* вес исхода, проверенного ядром в браузере (prov browser-kernel): клиент может подделать */
  Ksp:0.25, limSp:1,           /* Эло θ_spatial */
  thr:0.8,                     /* KC освоен: p ≥ thr */
  e0:Object.freeze({a:0.5,b:2}),   /* априор заблуждения Beta(a0, b0): редкое */
  mem:'actr', kf:0.6,          /* память в прогнозе; kf — вес logit(R) у FSRS */
  /* долгая память: у KC больше trLim следов — следы старше trRaw дней сливаются по неделям, старше trWeek — по 30 дней
     (q суммируется, d и распад — средние с весом q; как гибридное приближение Petrov 2006: свежие точно, давние — сводкой).
     Короткие истории (≤ trLim следов) — без изменений, бит-в-бит как rk3engine.memory */
  trLim:64, trHot:2, trRaw:30, trWeek:180,
  /* потолок распада следа: при десятках следов за день d = c·e^m + α растёт сверхэкспоненциально (возраст < 0,5 сут даёт (age+0,5)^−d > 1)
     и уходит в Infinity → NaN. Обычные истории (d ≲ 1,5) потолка не касаются — бит-в-бит как rk3engine.memory */
  decMax:4,
  epMax:5,
  semGap:60,                   /* перерыв ≥ semGap суток без событий — новый семестр (S.sem — начало текущего, S.ta — последнее событие) */                     /* эпизодов на id ошибки в состоянии (S.ep) — последние */
  /* FSRS v4, веса по умолчанию (open-spaced-repetition, 2023) */
  fw:Object.freeze([0.4,0.6,2.4,5.8,4.93,0.94,0.86,0.01,1.49,0.14,0.94,2.18,0.05,0.34,1.26,0.29,2.61])
});
function params(P){ if(!P) return DEF; const o=Object.assign({},DEF,P);
  ['q','KW','e0'].forEach(k=>{ o[k]=Object.assign({},DEF[k],P[k]||{}); }); return o; }

const sig=z=>1/(1+Math.exp(-z));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const logit=p=>{ p=clamp(p,1e-3,1-1e-3); return Math.log(p/(1-p)); };
const days=t=>t/DAY;

/* ── 1. память ── */
/* ACT-R: следы [{d, q}] → A(T); сама формула — rk3engine.memory (O(n²) на вызов: распад каждого следа пересчитывается) */
const actr=(tr,T,P)=>ENG.memory(tr,P)(T);
/* те же числа за O(n): распад следа (dec) считается один раз — когда след ложится (как в rk3engine.memory: по следам раньше в массиве,
   в том же порядке сложения — результат бит-в-бит). Годится, только если dec считали с теми же c, alpha, eps (S.pc) */
function pushTr(S,c,x,P){ let s=P.eps; for(const u of c.tr){ const age=x.d-u.d; if(age<0) continue; s+=u.q*Math.pow(age+0.5,-u.dec); }
  x.dec=Math.min(P.decMax||Infinity,P.c*Math.exp(Math.log(s))+P.alpha); c.tr.push(x); if(c.tr.length>(P.trLim||Infinity)) mergeTr(c,x.d,P); }
/* слить давние следы KC (T — день последнего следа): моложе trHot суток — как есть, до trRaw — по дням, до trWeek — по неделям,
   старше — по 30 суток; порядок массива — по времени, как и был. Следов на KC не больше ~trHot·(в день) + 28 + 22 + (лет·12) */
function mergeTr(c,T,P){ const out=[], B=new Map(), hot=P.trHot==null?2:P.trHot;
  for(const u of c.tr){ const age=T-u.d; if(age<=hot){ out.push(u); continue; }
    const key=age<=P.trRaw?'d'+Math.floor(u.d):age<=P.trWeek?'w'+Math.floor(u.d/7):'m'+Math.floor(u.d/30); let b=B.get(key);
    if(!b){ b={d:0,q:0,dec:0,m:1}; B.set(key,b); b.i=B.size; }
    b.d+=u.q*u.d; b.dec+=u.q*u.dec; b.q+=u.q; }
  const old=[...B.values()].map(b=>({d:b.q>0?b.d/b.q:0,q:b.q,dec:b.q>0?b.dec/b.q:P.alpha,m:1})).sort((x,y)=>x.d-y.d);
  c.tr=old.concat(out); }
/* ACT-R по следам, где у части уже есть распад (dec — из состояния), а у части нет (следы плана coach): недостающий считается
   по следам раньше в массиве, как в pushTr. Для коротких историй — бит-в-бит rk3engine.memory */
function actrEx(tr,T,P){ const L=[]; for(const u of tr){ let dec=u.dec;
    if(dec==null){ let s=P.eps; for(const v of L){ const age=u.d-v.d; if(age<0) continue; s+=v.q*Math.pow(age+0.5,-v.dec); } dec=Math.min(P.decMax||Infinity,P.c*Math.exp(Math.log(s))+P.alpha); }
    L.push({d:u.d,q:u.q,dec}); }
  let s=P.eps; for(const u of L){ const age=T-u.d; if(age<0) continue; s+=u.q*Math.pow(age+0.5,-u.dec); } return Math.log(s); }
const samePc=(S,P)=>S.pc&&S.pc[0]===P.c&&S.pc[1]===P.alpha&&S.pc[2]===P.eps;
function actrS(S,tr,T,P){ if(!samePc(S,P)) return actr(tr,T,P);
  let s=P.eps; for(const u of tr){ const age=T-u.d; if(age<0) continue; s+=u.q*Math.pow(age+0.5,-u.dec); } return Math.log(s); }
/* FSRS-4: состояние {s, d, last} по повторениям; оценка g: 1 не вышло, 2 с помощью, 3 чисто */
function fsrsR(m,T){ if(!m) return 0; const t=Math.max(0,T-m.last); return Math.pow(1+t/(9*m.s),-1); }
function fsrsAdd(m,T,g,w){
  const D0=g=>clamp(w[4]-(g-3)*w[5],1,10);
  if(!m) return {s:w[g-1],d:D0(g),last:T};
  const R=fsrsR(m,T), D=clamp(w[7]*D0(3)+(1-w[7])*(m.d-w[6]*(g-3)),1,10);
  if(T-m.last<0.5) return Object.assign({},m,{d:D});   /* повтор в тот же день — краткосрочная память, FSRS его не считает */
  const s=g===1?w[11]*Math.pow(m.d,-w[12])*(Math.pow(m.s+1,w[13])-1)*Math.exp(w[14]*(1-R))
    :m.s*(Math.exp(w[8])*(11-m.d)*Math.pow(m.s,-w[9])*(Math.exp(w[10]*(1-R))-1)*(g===2?w[15]:1)+1);
  return {s:Math.max(0.1,g===1?Math.min(s,m.s):s),d:D,last:T}; }

/* ── состояние ── */
/* ep — эпизоды ошибок ядра [{err, t, ref, kc}] (для coach без чтения журнала); lm — последний исход ядра по шагу; pc — c, alpha, eps кэша распада */
function blank(P){ P=P||DEF; return {kc:{},err:{},kerr:{},theta:0,theta_spatial:0,log:[],last:{},ep:[],lm:{},pc:[P.c,P.alpha,P.eps],ta:null,sem:null}; }
const kcOf=(S,id)=>S.kc[id]||(S.kc[id]={tr:[],psi:0,n:0,s:0,f:0,last:null,fs:null});
/* сила памяти KC в день T: ACT-R — активация, FSRS — kf·logit(R)/k (в той же шкале, что A) */
function strength(S,id,T,P){ const c=S.kc[id];
  if(P.mem==='fsrs') return (P.kf*logit(c&&c.fs?fsrsR(c.fs,T):0))/P.k;
  return actrS(S,c?c.tr:[],T,P); }

/* логит верного ответа на шаге ref до попытки; G — граф и подсказки */
function zOf(S,ref,kcs,T,P,G,sp){
  let z=P.b+(G.difficulty?(+G.difficulty(ref)||0):0)+S.theta+(sp?S.theta_spatial:0);
  if(kcs.length){ let m=0; kcs.forEach(id=>{ const c=S.kc[id]; m+=(c?c.psi:0)+P.k*strength(S,id,T,P); }); z+=m/kcs.length; }
  else z+=P.k*Math.log(P.eps);
  return z; }
const pStep=(S,ref,kcs,T,P,G,sp)=>sig(zOf(S,ref,kcs,T,P,G,sp));
/* освоение KC: p верно на типичном шаге KC без помощи (β = 0, без пространственной поправки) */
const pKC=(S,id,T,P)=>{ const c=S.kc[id]; return sig(P.b+S.theta+(c?c.psi:0)+P.k*strength(S,id,T,P)); };

/* заблуждения, возможные на шаге: подсказка графа ∪ уже виденные на KC шага */
function possible(S,ref,kcs,G){ const s=new Set(G.errorsOf?G.errorsOf(ref)||[]:[]);
  kcs.forEach(id=>(S.kerr[id]||[]).forEach(e=>s.add(e))); return s; }
/* индекс процесса для массивов S.err[id].kc и S.kerr[k] (indexOf по ним — O(ошибок × KC) на событие; на годах журнала это минуты).
   Ключ — сам объект S (WeakMap): после клонирования строится заново по массивам; массивы и их порядок — прежние */
const IDX=new WeakMap();
function idxOf(S){ let I=IDX.get(S); if(I) return I; I={ek:new Map(), ke:new Map()};
  Object.keys(S.err).forEach(id=>I.ek.set(id,new Set(S.err[id].kc))); Object.keys(S.kerr).forEach(k=>I.ke.set(k,new Set(S.kerr[k]))); IDX.set(S,I); return I; }

/* одно событие → новое состояние (S меняется на месте; чистая обёртка — update) */
function step(S,e,P,G){
  const T=days(e.t), kcs=e.kc||[], w=P.W[e.assist|0]*(e.prov==='browser-kernel'?(P.BK==null?0.5:P.BK):1);
  if(S.ta!=null&&e.t-S.ta>=(P.semGap||Infinity)*DAY) S.sem=e.t;
  if(S.ta==null||e.t>S.ta) S.ta=e.t;
  if(!EV.measured(e)){
    /* разбор, подсказка, досмотр — след памяти без исхода (как «досмотр» в rk3engine) */
    /* не чаще раза в день на KC: просмотрами память не накрутить */
    if(e.kind==='view'||e.kind==='hint') kcs.forEach(id=>{ const c=kcOf(S,id), L=c.tr[c.tr.length-1];
      if(!(L&&L.see&&Math.floor(L.d)===Math.floor(T))) pushTr(S,c,{d:T,q:P.q.see,see:1},P); c.last=e.t; });
    kcs.forEach(id=>{ S.last[id]=e.t; });
    return S; }
  const kw=P.KW[e.kind]||1, y=e.ok?1:0;
  const p=pStep(S,e.ref,kcs,T,P,G,e.sp);
  if(e.kind==='attempt'&&!e.assist) S.log.push({p,y,t:e.t,ref:e.ref});   /* для калибровки: только измерения без помощи */
  /* последний исход ядра по шагу и эпизоды ошибок — только measured (самоотчёт сюда не попадает) */
  if(S.lm){ const m={t:e.t,kind:e.kind,ok:y,prov:e.prov,assist:e.assist|0}; if(e.err) m.err=e.err; if(e.conf!=null) m.conf=e.conf; if(e.check_id) m.check_id=e.check_id; S.lm[e.ref]=m; }
  if(S.ep&&!y&&e.err){ S.ep.push({err:e.err,t:e.t,ref:e.ref,kc:kcs.slice()});
    let n=0; for(const x of S.ep) if(x.err===e.err) n++;
    if(n>(P.epMax||Infinity)) S.ep.splice(S.ep.findIndex(x=>x.err===e.err),1); }
  const g=w*kw*(y-p);
  S.theta=clamp(S.theta+P.K*g,-P.limT,P.limT);
  if(e.sp) S.theta_spatial=clamp(S.theta_spatial+P.Ksp*g,-P.limSp,P.limSp);
  const q=y?Math.max(P.q.fail,P.q.clean*w):P.q.fail;
  kcs.forEach(id=>{ const c=kcOf(S,id);
    c.psi=clamp(c.psi+P.Ks*g,-P.lim,P.lim); c.n++; if(y) c.s+=w*kw; else c.f+=w*kw;
    pushTr(S,c,{d:T,q:q*kw},P); c.last=e.t; S.last[id]=e.t;
    c.fs=fsrsAdd(c.fs,T,y?(e.assist?2:3):1,P.fw); });
  /* успех без помощи — след и опорам (как rk3engine: фигура тренирует перпендикуляр) */
  if(y&&!e.assist&&G.prerequisites) kcs.forEach(id=>(G.prerequisites(id)||[]).forEach(pid=>{ pushTr(S,kcOf(S,pid),{d:T,q:q*kw*P.q.pre},P); }));
  /* заблуждения */
  /* к KC шага привязываются только ошибки, наблюдённые на нём (e.err) или подсказанные графом для шага: «уже виденные» не
     расползаются транзитивно по всем KC (иначе за год каждая ошибка «возможна» везде — состояние и свёртка растут как ошибки × KC) */
  if(e.kind!=='finderr'){ const pos=possible(S,e.ref,kcs,G); if(e.err) pos.add(e.err);
    const I=idxOf(S), own=new Set(G.errorsOf?G.errorsOf(e.ref)||[]:[]); if(e.err) own.add(e.err);
    pos.forEach(id=>{ const r=S.err[id]||(S.err[id]={a:0,b:0,kc:[]}); if(e.err===id) r.a+=w; else r.b+=w;
      if(!own.has(id)) return;
      let ek=I.ek.get(id); if(!ek) I.ek.set(id,ek=new Set(r.kc));
      kcs.forEach(k=>{ if(!ek.has(k)){ ek.add(k); r.kc.push(k); } let ke=I.ke.get(k); const L=S.kerr[k]||(S.kerr[k]=[]); if(!ke) I.ke.set(k,ke=new Set(L));
        if(!ke.has(id)){ ke.add(id); L.push(id); } }); }); }
  return S; }

const order=(a,b)=>a.t-b.t||(a.recorded_at||0)-(b.recorded_at||0);
/* весь журнал → состояние (чистая) */
function fold(events,opt){ opt=opt||{}; const P=params(opt.params), G=opt.graph||{}, S=blank(P);
  events.slice().sort(order).forEach(e=>step(S,e,P,G)); return S; }
/* продолжить свёртку: S (из снимка) + события позже снимка; S меняется на месте */
function foldOn(S,events,opt){ opt=opt||{}; const P=params(opt.params), G=opt.graph||{};
  events.slice().sort(order).forEach(e=>step(S,e,P,G)); return S; }
/* одно событие поверх состояния (чистая: S не меняется) */
function update(S,e,opt){ opt=opt||{}; return step(JSON.parse(JSON.stringify(S)),e,params(opt.params),opt.graph||{}); }

/* читаемый срез на момент tMs */
function view(S,tMs,opt){ opt=opt||{}; const P=params(opt.params), T=days(tMs), kc={};
  Object.keys(S.kc).forEach(id=>{ const c=S.kc[id];
    kc[id]={p:pKC(S,id,T,P),act:actrS(S,c.tr,T,P),stab:c.fs?c.fs.s:0,n:c.n,last:c.last,psi:c.psi}; });
  const err={}; Object.keys(S.err).forEach(id=>{ const r=S.err[id]; err[id]={a:r.a,b:r.b}; });
  return {kc,err,theta:S.theta,theta_spatial:S.theta_spatial}; }

/* KC студента и графа: из kcs(), иначе — встречавшиеся и их опоры (транзитивно) */
function universe(S,G){ const s=new Set(G.kcs?G.kcs():Object.keys(S.kc));
  if(!G.kcs&&G.prerequisites){ const st=[...s]; while(st.length){ const id=st.pop(); (G.prerequisites(id)||[]).forEach(p=>{ if(!s.has(p)){ s.add(p); st.push(p); } }); } }
  return [...s]; }
/* «внешняя граница» ALEKS: сам KC не освоен, все опоры освоены */
function frontierOf(S,tMs,opt){ opt=opt||{}; const P=params(opt.params), G=opt.graph||{}, T=days(tMs);
  const pm=new Map(), pk=id=>{ let v=pm.get(id); if(v==null){ v=pKC(S,id,T,P); pm.set(id,v); } return v; }, ok=id=>pk(id)>=P.thr;
  return universe(S,G).filter(id=>!ok(id)&&(G.prerequisites?G.prerequisites(id)||[]:[]).every(ok))
    .map(id=>({kc:id,p:pk(id),review:!!(S.kc[id]&&S.kc[id].n>0)})).sort((a,b)=>b.p-a.p); }   /* review — KC уже встречался (после перерыва граница откатывается к повторению) */
/* топ заблуждений по апостериору Beta(a0 + a, b0 + b) */
function diagnoseOf(S,opt){ opt=opt||{}; const P=params(opt.params), n=opt.top||5;
  return Object.keys(S.err).map(id=>{ const r=S.err[id], A=P.e0.a+r.a, B=P.e0.b+r.b;
    return {err:id,post:A/(A+B),a:r.a,b:r.b,kc:r.kc.slice()}; })
    .filter(x=>x.a>0).sort((x,y)=>y.post-x.post).slice(0,n); }
/* удержание KC — будущая награда политики: доля верных неассистированных попыток ядра через ≥ 1 сутки после прошлой встречи с KC */
function retentionOf(events,kc){ let last=null, n=0, ok=0;
  events.slice().sort(order).forEach(e=>{ if((e.kc||[]).indexOf(kc)<0) return;
    if(EV.measured(e)&&e.kind==='attempt'&&!e.assist&&last!=null&&e.t-last>=DAY){ n++; ok+=e.ok?1:0; }
    last=e.t; });
  return {kc,n,ok,rate:n?ok/n:null}; }

/* эпизоды ошибок: только исходы, проверенные ядром (measured) с узнанной ошибкой; key — {kc} | {err} | строка (id ошибки или KC).
   Текста студента здесь нет — только id ошибки, время и шаг. */
function episodesOf(events,key){ const k=key&&typeof key==='object'?key:{any:String(key==null?'':key)};
  return events.slice().sort(order).filter(e=>EV.measured(e)&&e.ok===0&&e.err&&(
    k.err!=null?e.err===k.err:k.kc!=null?(e.kc||[]).indexOf(k.kc)>=0:(e.err===k.any||(e.kc||[]).indexOf(k.any)>=0)))
    .map(e=>({err:e.err,t:e.t,ref:e.ref})); }

/* ── модель поверх журнала ── */
/* ответы функций графа — общие на процесс (ключ — сама функция: граф неизменен, пока функция та же) */
const GMEMO=new WeakMap();
/* o.snap — снимки свёртки (learner/snap.js): {on? true, every? 200 — хвост, после которого чтение пишет новый снимок, lag? 5 мин, cache? 64};
   o.graphId — версия графа для отпечатка снимка; o.isErr(id) — id ошибки известен графу (иначе исход с такой err не пишется: память не
   принимает выдуманные «ошибки»); o.activity — false: не вести индекс активности 'lact|ДЕНЬ' (ночная свёртка, срок хранения). */
function create(o){ o=o||{};
  if(typeof o.qmatrix!=='function') throw new Error('нужен qmatrix(ref) → [kc]');
  const now=o.now||Date.now, J=EV.journal(o.store,now), store=o.store;
  const kcsF=Array.isArray(o.kcs)?(()=>o.kcs):o.kcs;   /* маршрут отдаёт массив KG.kcs() — universe ждёт функцию */
  /* граф неизменен в процессе: ответы qmatrix / errorsOf / prerequisites запоминаются (у KG они стоят миллисекунды — на 20 тыс. событий это минуты) */
  const memo=f=>{ if(typeof f!=='function') return f; let m=GMEMO.get(f); if(!m) GMEMO.set(f,m=new Map()); return k=>{ if(m.has(k)) return m.get(k); const v=f(k); if(m.size<20000) m.set(k,v); return v; }; };
  const G={qmatrix:memo(o.qmatrix),prerequisites:memo(o.prerequisites||(()=>[])),kcs:kcsF,errorsOf:memo(o.errorsOf),difficulty:memo(o.difficulty)};
  const opt={params:o.params,graph:G}, P=params(o.params);
  const SK=Object.assign({on:true,every:200,lag:5*6e4,cache:64},o.snap||{}), FP=SN.fingerprint(P,o.graphId), C=SN.cache(SK.cache);
  const seen=new Set();   /* индекс активности: одна запись на ученика в день (put идемпотентен; Set — чтобы не писать каждый ход) */
  async function activity(sid,at){ if(o.activity===false||!store) return; const d=new Date(at).toISOString().slice(0,10).replace(/-/g,''), k=d+'|'+sid;
    if(seen.has(k)) return; try{ await store.put('ag_ix',{h:'lact|'+d,r:String(sid),t:at}); await store.put('ag_cfg',{id:'seen|'+sid,sid:String(sid),t:at}); seen.add(k); if(seen.size>5000) seen.clear(); }catch(e){} }
  /* кэш процесса поверх снимка: sid → {base (поколение снимка | 'full'), late, ids — хвост по порядку свёртки, S}. Ход того же ученика
     в том же экземпляре шагает только по новым событиям хвоста (как прежний кэш свёртки двойника); ответ тот же, что fold(всё) */
  const MEMO=new Map(), MEMN=o.cache==null?500:o.cache;
  async function record(x,ro){ ro=Object.assign({qmatrix:G.qmatrix},ro||{});
    if(o.isErr&&x&&x.err!=null&&!o.isErr(String(x.err))){ const e=new Error('err: неизвестная графу ошибка'); e.code='err_unknown'; throw e; }
    const it=await J.record(x,ro), put=now();
    /* позднее событие (t в прошлом) — свёрнутый снимок мог его не видеть: счётчик «поздних» (после записи самого события).
       Сравнение — с моментом записи (put), а не с recorded_at: перенос истории ставит recorded_at в прошлое, а снимок его всё равно не видел */
    if(SK.on&&(it.valid_from<=put-SK.lag||it.recorded_at<=put-SK.lag)) await SN.bump(store,it.sid);
    await activity(it.sid,it.recorded_at); return it; }
  async function invalidate(id,why){ const u=await J.invalidate(id,why); if(u&&SK.on) await SN.bump(store,u.h||String(id).slice(0,String(id).lastIndexOf('|'))); return u; }
  const live=async(sid,tV,tR,lo)=>{ const all=await J.list(sid,lo&&lo.since!=null?{after:SN.afterOf(Math.floor(lo.since))}:null), t=now();
    return EV.knownAt(all,tV==null?t:tV,tR==null?t:tR); };
  /* состояние: снимок + хвост (O(хвост)); снимок не годится — полная свёртка; на «сейчас» с длинным хвостом — новый снимок.
     force — записать снимок при любом хвосте (ночная свёртка). Возвращает {S, from:'snap'|'full', tail, wrote} */
  async function cur(sid,tV,tR,force){ sid=String(sid); const t=now(), isNow=tV==null&&tR==null; tV=tV==null?t:tV; tR=tR==null?t:tR;
    if(!SK.on||!store) return {S:fold(await live(sid,tV,tR),opt),from:'full',tail:-1,wrote:false};
    const lt=await SN.late(store,sid);   /* до чтения журнала */
    const M=await SN.meta(store,sid), ok=!!(M&&M.fp===FP&&(M.late|0)===lt&&tV>=M.cut&&tR>=M.at);
    const evs=EV.knownAt(await J.list(sid,ok?{after:SN.afterOf(M.cut)}:null),tV,tR), L=evs.slice().sort(order);
    const want=isNow&&(force||L.length>=SK.every);
    /* кэш процесса: тот же снимок и счётчик поздних, хвост продолжает прежний — шагаем только по новым событиям */
    const base=ok?M.gen:'full', c=isNow&&MEMN?MEMO.get(sid):null;
    if(!want&&c&&c.base===base&&c.late===lt&&c.ids.length<=L.length&&c.ids.every((id,i)=>L[i].id===id)){
      /* состояние кэша дополняется на месте (без клона: на годах журнала клон — десятки мс); снимки, отданные раньше, — «только читать» */
      const S=c.S; if(c.ids.length<L.length){ for(let i=c.ids.length;i<L.length;i++) step(S,L[i],P,G); c.ids=L.map(e=>e.id); }
      return {S,from:ok?'snap':'full',tail:L.length,wrote:false,memo:true}; }
    let S=ok?await SN.read(store,sid,M,C):null, from='snap', E=L;
    if(!S){ from='full'; S=blank(P); E=ok?EV.knownAt(await J.list(sid),tV,tR).sort(order):L; }   /* снимок битый — весь журнал */
    let wrote=false;
    if(isNow&&(force||E.length>=SK.every)){
      const cut=Math.floor(t-2*SK.lag), A=E.filter(e=>e.t<cut), B=E.filter(e=>!(e.t<cut));
      for(const e of A) step(S,e,P,G);
      const n=(from==='snap'?M.n|0:0)+A.length, last=A.reduce((m,e)=>Math.max(m,e.t),from==='snap'?M.last||0:0);
      try{ const W=await SN.write(store,sid,SN.encode(S),{cut,at:t,late:lt,fp:FP,n,last},C); wrote=true;
        for(const e of B) step(S,e,P,G); remember(sid,W.gen,lt,B,S); }
      catch(e){ /* не записали — в следующий раз */ for(const e of B) step(S,e,P,G); } }
    else { for(const e of E) step(S,e,P,G); if(isNow) remember(sid,from==='snap'?M.gen:'full',lt,E,S); }
    return {S,from,tail:E.length,wrote}; }
  function remember(sid,base,late,L,S){ if(!MEMN) return; MEMO.delete(sid); MEMO.set(sid,{base,late,ids:L.map(e=>e.id),S}); if(MEMO.size>MEMN) MEMO.delete(MEMO.keys().next().value); }
  const at=async(sid,tV,tR)=>(await cur(sid,tV,tR)).S;
  const epMatch=(k,e)=>k.err!=null?e.err===k.err:k.kc!=null?(e.kc||[]).indexOf(k.kc)>=0:(e.err===k.any||(e.kc||[]).indexOf(k.any)>=0);
  return {
    params:P, fp:FP,
    record, invalidate,
    /* события; lo.since — только с t ≥ since (чтение хвоста по ключу, без всего журнала) */
    events:live,
    async state(sid){ return view(await at(sid),now(),opt); },
    /* p(верно) до попытки на шаге ref; o2.sp — шаг пространственный, o2.t — когда (по умолчанию сейчас) */
    async predict(sid,ref,o2){ o2=o2||{}; const t=o2.t==null?now():o2.t, S=await at(sid,t);
      return pStep(S,ref,G.qmatrix(ref)||[],days(t),P,G,o2.sp); },
    async frontier(sid){ return frontierOf(await at(sid),now(),opt); },
    async diagnose(sid,top){ return diagnoseOf(await at(sid),Object.assign({},opt,{top})); },
    async retention(sid,kc){ return retentionOf(await live(sid),kc); },
    /* эпизоды ошибок ядра — из состояния (снимок + хвост), без чтения журнала */
    async episodes(sid,key){ const k=key&&typeof key==='object'?key:{any:String(key==null?'':key)};
      return ((await at(sid)).ep||[]).filter(e=>epMatch(k,e)).map(e=>({err:e.err,t:e.t,ref:e.ref})); },
    /* последний исход ядра на шаге ref: {t, kind, ok, prov, assist, err?, conf?, check_id?} | null */
    async last(sid,ref){ const m=(await at(sid)).lm; return m&&m[ref]?Object.assign({ref},m[ref]):null; },
    /* сырое состояние для планировщика (coach): {S, P, G, t} — S не менять */
    async snapshot(sid,t){ const tt=t==null?now():t; return {S:await at(sid,t==null?null:tt),P,G,t:tt}; },
    /* что мы знали о студенте: о событиях до tValid, известных к tRecorded; срез — на момент tValid */
    async as_of(sid,tValid,tRecorded){ return view(await at(sid,tValid,tRecorded),tValid,opt); },
    /* записать снимок сейчас (ночная свёртка); {from, tail, wrote} */
    async compact(sid){ const r=await cur(sid,null,null,true); return {from:r.from,tail:r.tail,wrote:r.wrote}; },
    /* забыть ученика в кэшах процесса (privacy/forget стирает хранилище) */
    drop(sid){ sid=String(sid); MEMO.delete(sid); C.drop(sid); },
    /* служебное: снимок + хвост с отчётом (тесты, нагрузка) */
    _cur:cur, _cache:C
  }; }

module.exports={DEF,params,create,fold,foldOn,blank,update,view,step,pStep,pKC,frontierOf,diagnoseOf,retentionOf,episodesOf,actr,actrEx,fsrsAdd,fsrsR,DAY};
