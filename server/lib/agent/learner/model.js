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
/* ACT-R: следы [{d, q}] → A(T); сама формула — rk3engine.memory */
const actr=(tr,T,P)=>ENG.memory(tr,P)(T);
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
function blank(){ return {kc:{},err:{},kerr:{},theta:0,theta_spatial:0,log:[],last:{}}; }
const kcOf=(S,id)=>S.kc[id]||(S.kc[id]={tr:[],psi:0,n:0,s:0,f:0,last:null,fs:null});
/* сила памяти KC в день T: ACT-R — активация, FSRS — kf·logit(R)/k (в той же шкале, что A) */
function strength(S,id,T,P){ const c=S.kc[id];
  if(P.mem==='fsrs') return (P.kf*logit(c&&c.fs?fsrsR(c.fs,T):0))/P.k;
  return actr(c?c.tr:[],T,P); }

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

/* одно событие → новое состояние (S меняется на месте; чистая обёртка — update) */
function step(S,e,P,G){
  const T=days(e.t), kcs=e.kc||[], w=P.W[e.assist|0]*(e.prov==='browser-kernel'?(P.BK==null?0.5:P.BK):1);
  if(!EV.measured(e)){
    /* разбор, подсказка, досмотр — след памяти без исхода (как «досмотр» в rk3engine) */
    /* не чаще раза в день на KC: просмотрами память не накрутить */
    if(e.kind==='view'||e.kind==='hint') kcs.forEach(id=>{ const c=kcOf(S,id), L=c.tr[c.tr.length-1];
      if(!(L&&L.see&&Math.floor(L.d)===Math.floor(T))) c.tr.push({d:T,q:P.q.see,see:1}); c.last=e.t; });
    kcs.forEach(id=>{ S.last[id]=e.t; });
    return S; }
  const kw=P.KW[e.kind]||1, y=e.ok?1:0;
  const p=pStep(S,e.ref,kcs,T,P,G,e.sp);
  if(e.kind==='attempt'&&!e.assist) S.log.push({p,y,t:e.t,ref:e.ref});   /* для калибровки: только измерения без помощи */
  const g=w*kw*(y-p);
  S.theta=clamp(S.theta+P.K*g,-P.limT,P.limT);
  if(e.sp) S.theta_spatial=clamp(S.theta_spatial+P.Ksp*g,-P.limSp,P.limSp);
  const q=y?Math.max(P.q.fail,P.q.clean*w):P.q.fail;
  kcs.forEach(id=>{ const c=kcOf(S,id);
    c.psi=clamp(c.psi+P.Ks*g,-P.lim,P.lim); c.n++; if(y) c.s+=w*kw; else c.f+=w*kw;
    c.tr.push({d:T,q:q*kw}); c.last=e.t; S.last[id]=e.t;
    c.fs=fsrsAdd(c.fs,T,y?(e.assist?2:3):1,P.fw); });
  /* успех без помощи — след и опорам (как rk3engine: фигура тренирует перпендикуляр) */
  if(y&&!e.assist&&G.prerequisites) kcs.forEach(id=>(G.prerequisites(id)||[]).forEach(pid=>{ kcOf(S,pid).tr.push({d:T,q:q*kw*P.q.pre}); }));
  /* заблуждения */
  if(e.kind!=='finderr'){ const pos=possible(S,e.ref,kcs,G); if(e.err) pos.add(e.err);
    pos.forEach(id=>{ const r=S.err[id]||(S.err[id]={a:0,b:0,kc:[]}); if(e.err===id) r.a+=w; else r.b+=w;
      kcs.forEach(k=>{ if(r.kc.indexOf(k)<0) r.kc.push(k); const L=S.kerr[k]||(S.kerr[k]=[]); if(L.indexOf(id)<0) L.push(id); }); }); }
  return S; }

const order=(a,b)=>a.t-b.t||(a.recorded_at||0)-(b.recorded_at||0);
/* весь журнал → состояние (чистая) */
function fold(events,opt){ opt=opt||{}; const P=params(opt.params), G=opt.graph||{}, S=blank();
  events.slice().sort(order).forEach(e=>step(S,e,P,G)); return S; }
/* одно событие поверх состояния (чистая: S не меняется) */
function update(S,e,opt){ opt=opt||{}; return step(JSON.parse(JSON.stringify(S)),e,params(opt.params),opt.graph||{}); }

/* читаемый срез на момент tMs */
function view(S,tMs,opt){ opt=opt||{}; const P=params(opt.params), T=days(tMs), kc={};
  Object.keys(S.kc).forEach(id=>{ const c=S.kc[id];
    kc[id]={p:pKC(S,id,T,P),act:actr(c.tr,T,P),stab:c.fs?c.fs.s:0,n:c.n,last:c.last,psi:c.psi}; });
  const err={}; Object.keys(S.err).forEach(id=>{ const r=S.err[id]; err[id]={a:r.a,b:r.b}; });
  return {kc,err,theta:S.theta,theta_spatial:S.theta_spatial}; }

/* KC студента и графа: из kcs(), иначе — встречавшиеся и их опоры (транзитивно) */
function universe(S,G){ const s=new Set(G.kcs?G.kcs():Object.keys(S.kc));
  if(!G.kcs&&G.prerequisites){ const st=[...s]; while(st.length){ const id=st.pop(); (G.prerequisites(id)||[]).forEach(p=>{ if(!s.has(p)){ s.add(p); st.push(p); } }); } }
  return [...s]; }
/* «внешняя граница» ALEKS: сам KC не освоен, все опоры освоены */
function frontierOf(S,tMs,opt){ opt=opt||{}; const P=params(opt.params), G=opt.graph||{}, T=days(tMs);
  const ok=id=>pKC(S,id,T,P)>=P.thr;
  return universe(S,G).filter(id=>!ok(id)&&(G.prerequisites?G.prerequisites(id)||[]:[]).every(ok))
    .map(id=>({kc:id,p:pKC(S,id,T,P)})).sort((a,b)=>b.p-a.p); }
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
function create(o){ o=o||{};
  if(typeof o.qmatrix!=='function') throw new Error('нужен qmatrix(ref) → [kc]');
  const now=o.now||Date.now, J=EV.journal(o.store,now);
  const G={qmatrix:o.qmatrix,prerequisites:o.prerequisites||(()=>[]),kcs:o.kcs,errorsOf:o.errorsOf,difficulty:o.difficulty};
  const opt={params:o.params,graph:G};
  const live=async(sid,tV,tR)=>{ const all=await J.list(sid), t=now(); return EV.knownAt(all,tV==null?t:tV,tR==null?t:tR); };
  /* свёртка журнала с кэшем по ученику: если новый журнал (в порядке fold) продолжает прежний — шагаем только по новым событиям.
     Результат тот же, что fold(всё): step детерминирован и идёт по тому же порядку. Кэш — последние CACHE учеников; состояние S не менять. */
  const CACHE=o.cache==null?500:o.cache, memo=new Map(), P0=params(o.params);
  const at=async(sid,tV,tR)=>{ const L=(await live(sid,tV,tR)).slice().sort(order);
    if(!CACHE) return fold(L,opt);
    const c=memo.get(sid); let S, from=0;
    if(c&&c.ids.length<=L.length&&c.ids.every((id,i)=>id!=null&&L[i].id===id)){ if(c.ids.length===L.length) return c.S; S=JSON.parse(JSON.stringify(c.S)); from=c.ids.length; }
    else S=blank();
    for(let i=from;i<L.length;i++) step(S,L[i],P0,G);
    memo.delete(sid); memo.set(sid,{ids:L.map(e=>e.id), S}); if(memo.size>CACHE) memo.delete(memo.keys().next().value);
    return S; };
  return {
    params:params(o.params),
    record:(x,ro)=>J.record(x,Object.assign({qmatrix:G.qmatrix},ro||{})),
    invalidate:J.invalidate,
    events:live,
    async state(sid){ return view(await at(sid),now(),opt); },
    /* p(верно) до попытки на шаге ref; o2.sp — шаг пространственный, o2.t — когда (по умолчанию сейчас) */
    async predict(sid,ref,o2){ o2=o2||{}; const t=o2.t==null?now():o2.t, S=await at(sid,t);
      return pStep(S,ref,G.qmatrix(ref)||[],days(t),opt.params?params(opt.params):DEF,G,o2.sp); },
    async frontier(sid){ return frontierOf(await at(sid),now(),opt); },
    async diagnose(sid,top){ return diagnoseOf(await at(sid),Object.assign({},opt,{top})); },
    async retention(sid,kc){ return retentionOf(await live(sid),kc); },
    async episodes(sid,key){ return episodesOf(await live(sid),key); },
    /* сырое состояние для планировщика (coach): {S, P, G, t} — S не менять */
    async snapshot(sid,t){ const tt=t==null?now():t; return {S:await at(sid,tt),P:params(o.params),G,t:tt}; },
    /* что мы знали о студенте: о событиях до tValid, известных к tRecorded; срез — на момент tValid */
    async as_of(sid,tValid,tRecorded){ return view(await at(sid,tValid,tRecorded),tValid,opt); }
  }; }

module.exports={DEF,params,create,fold,update,view,step,pStep,pKC,frontierOf,diagnoseOf,retentionOf,episodesOf,actr,fsrsAdd,fsrsR,DAY};
