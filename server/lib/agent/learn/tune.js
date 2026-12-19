/* Петля обучения, п. 2: ночной подбор параметров модели ученика (learner/model.js) на таблице lab.
   Те же 11 параметров, что у tools/agent/kt (Powell на log-loss): b, k, K, Ks, c, alpha, q.clean, q.fail, W[1..3].
   19.12: проверка — k-кратная перекрёстная по студентам (mode 'cv', k=5, фолды по хешу lid — стабильно от ночи к ночи): каждый студент один раз
   отложен, прогноз для него — от параметров, подобранных на остальных фолдах. Прежние ворота «20 % отложенных и ≥ 300 наблюдений» на живых данных
   недостижимы (153 наблюдения на 107 студентах), а CV даёт все ~5× больше отложенных наблюдений при тех же требованиях.
   Принимаем новые параметры ТОЛЬКО если на отложенных log-loss лучше с запасом (абсолютно ≥ minGain и ≥ relGain от прежнего), ECE не хуже
   и нижняя граница 95 % бутстрэп-ДИ выигрыша по студентам > ciLo (0); принятые параметры — подбор на всех студентах (тем же способом).
   mode 'holdout' — прежняя проверка 80/20 (minVal — порог отложенных наблюдений в обоих режимах);
   «прежний» — действующие принятые параметры (чемпион), а без них — параметры по умолчанию. Версии — ag_cfg 'learner|params' с откатом.
   Данные студентов наружу не идут: на выходе — числа параметров и метрики. */
'use strict';
const M=require('../learner/model'), LAB=require('../../../../lk/lib/lab.js');
const CFG_ID='learner|params', KEEP_VERS=12;
const NAMES=['b','k','K','Ks','c','alpha','q.clean','q.fail','W1','W2','W3'];
const X0=[0.9,1.5,0.25,0.35,0.25,0.3,1.0,0.1,0.6,0.35,0.1];
const LO=[-2,0.05,0,0,0.02,0.02,0.1,0,0,0,0], HI=[3,4,1.5,1.5,1,1,3,1,1,1,1];
const DEF=Object.freeze({mode:'cv', folds:5, boot:1000, ciLo:0, holdPct:20, minStudents:40, minVal:150, minGain:0.003, relGain:0.01, eceSlack:0, budget:220, maxStudents:800, maxSeq:400, seed:'learner-v1'});
const clip=x=>x.map((v,i)=>Math.min(HI[i],Math.max(LO[i],v)));
const toParams=x=>{ x=clip(x); return {b:x[0],k:x[1],K:x[2],Ks:x[3],c:x[4],alpha:x[5],q:{clean:x[6],fail:x[7]},W:[1,x[8],x[9],x[10]]}; };
const fromParams=P=>{ P=M.params(P||null); return [P.b,P.k,P.K,P.Ks,P.c,P.alpha,P.q.clean,P.q.fail,P.W[1],P.W[2],P.W[3]]; };

/* строки lab → последовательности {lid: [{ref, kc, ok, assist, t}]} (res, gs, retry с ok 0/1; как tools/agent/kt/data.py) */
function sequences(rows){ const S=new Map();
  for(const r of rows||[]){ if(!r||!r.lid||!Number.isFinite(r.ts)||(r.ok!==0&&r.ok!==1)) continue; let kc, h=0;
    if(r.e==='gs'){ kc=r.sk||(r.sec+':'+(r.tid!=null?r.tid:r.id)+':'+r.k); }
    else if(r.e==='res'||r.e==='retry'){ kc=r.t; h=r.e==='res'?(r.h|0):0; } else continue;
    if(!kc) continue; kc=String(kc);
    if(!S.has(r.lid)) S.set(r.lid,[]); S.get(r.lid).push({ref:r.e+':'+kc, kc:[kc], ok:r.ok, assist:Math.min(3,h), t:r.ts}); }
  for(const v of S.values()) v.sort((a,b)=>a.t-b.t); return S; }

/* прогноз p до события, только по прошлому (как tools/agent/kt/bridge.js) */
function predict(params,seqs){ const P=M.params(params||null), G={};
  return seqs.map(seq=>{ const S=M.blank(P), out=[];
    for(const x of seq){ const e={sid:'s',ref:x.ref,kc:x.kc,kind:'attempt',ok:x.ok,assist:x.assist|0,t:x.t,prov:'kernel',check_id:'c'};
      const p=M.pStep(S,e.ref,e.kc,e.t/M.DAY,P,G,0); out.push(Number.isFinite(p)?Math.min(1-1e-6,Math.max(1e-6,p)):0.5); M.step(S,e,P,G); }
    return out; }); }

/* log-loss и ECE (10 корзин) на плоских массивах */
function metrics(seqs,pr){ let ll=0,n=0; const B=Array.from({length:10},()=>({n:0,p:0,y:0}));
  seqs.forEach((s,i)=>s.forEach((x,j)=>{ const p=pr[i][j]; ll-=x.ok?Math.log(p):Math.log(1-p); n++; const b=B[Math.min(9,Math.floor(p*10))]; b.n++; b.p+=p; b.y+=x.ok; }));
  let ece=0; B.forEach(b=>{ if(b.n) ece+=b.n/Math.max(1,n)*Math.abs(b.p/b.n-b.y/b.n); });
  return {n, ll:n?ll/n:null, ece:n?ece:null}; }
const evalOn=(params,seqs)=>metrics(seqs,predict(params,seqs));

/* поиск по шаблону (координатный спуск с дроблением шага) на log-loss обучающих; бюджет — число прогонов */
function fit(train,x0,budget){ let x=clip(x0), fx=metrics(train,predict(toParams(x),train)).ll, ev=1, step=x.map((v,i)=>(HI[i]-LO[i])*0.1);
  for(let round=0;round<8&&ev<budget;round++){ let moved=false;
    for(let i=0;i<x.length&&ev<budget;i++) for(const sg of [1,-1]){ if(ev>=budget) break;
      const y=x.slice(); y[i]=Math.min(HI[i],Math.max(LO[i],y[i]+sg*step[i])); if(y[i]===x[i]) continue;
      const fy=metrics(train,predict(toParams(y),train)).ll; ev++; if(fy<fx-1e-9){ x=y; fx=fy; moved=true; break; } }
    if(!moved) step=step.map(s=>s/2); }
  return {x, ll:fx, nfev:ev}; }

/* разбиение: 20 % студентов по хешу lid и соли — отложенные (стабильно) */
function split(lids,o){ const tr=[], va=[]; for(const l of lids) (LAB.hash(o.seed+'|'+l)%100<o.holdPct?va:tr).push(l); return {tr, va}; }

/* фолды CV: k групп студентов по хешу lid и соли (стабильно) */
function folds(lids,o){ const F=Array.from({length:o.folds},()=>[]); for(const l of lids) F[LAB.hash(o.seed+'|cv|'+l)%o.folds].push(l); return F; }
/* потери по студентам: [{s: сумма −log p, n}] (для бутстрэпа) */
const lossBy=(seqs,pr)=>seqs.map((s,i)=>{ let a=0; s.forEach((x,j)=>{ const p=pr[i][j]; a-=x.ok?Math.log(p):Math.log(1-p); }); return {s:a, n:s.length}; });
/* 95 % бутстрэп-ДИ выигрыша log-loss (база − кандидат) с повторной выборкой студентов */
function bootGain(lb,lc,B,seed){ const G=lb.length; if(G<5||!B) return null; let a=LAB.hash(String(seed||'boot'))|0; const R=()=>{ a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
  const d=[]; for(let b=0;b<B;b++){ let sb=0, sc=0, n=0; for(let g=0;g<G;g++){ const i=Math.floor(R()*G); sb+=lb[i].s; sc+=lc[i].s; n+=lb[i].n; } d.push(n?(sb-sc)/n:0); }
  d.sort((x,y)=>x-y); return [d[Math.floor(0.025*B)], d[Math.min(B-1,Math.floor(0.975*B))]]; }

/* решение о приёме: чистая функция (тесты). ci — [lo, hi] ДИ выигрыша (CV); без него — прежние ворота */
function decide(base,cand,o,ci){ o=Object.assign({},DEF,o||{});
  if(base.ll==null||cand.ll==null) return {ok:false, why:'нет метрик'};
  const gain=base.ll-cand.ll;
  if(gain<o.minGain) return {ok:false, why:'выигрыш log-loss мал', gain};
  if(gain<o.relGain*base.ll) return {ok:false, why:'выигрыш log-loss меньше доли от прежнего', gain};
  if(cand.ece>base.ece+o.eceSlack) return {ok:false, why:'ECE хуже', gain};
  if(ci&&!(ci[0]>o.ciLo)) return {ok:false, why:'ДИ выигрыша задевает '+o.ciLo, gain};
  return {ok:true, gain}; }

const r4=v=>v==null?null:Math.round(v*1e4)/1e4;
/* ночной проход: rows — строки lab; хранилище — только версии параметров. → итог (числа) */
async function nightly(o){ o=o||{}; const store=o.store, now=o.now||Date.now(), cfg=Object.assign({},DEF,o.opt||{});
  const S=sequences(o.rows), lids=[...S.keys()].filter(l=>S.get(l).length>=2).sort();
  const out={students:lids.length, interactions:lids.reduce((a,l)=>a+S.get(l).length,0)};
  if(lids.length<cfg.minStudents) return Object.assign(out,{accepted:false, why:'мало студентов (<'+cfg.minStudents+')'});
  const cap=l=>S.get(l).slice(-cfg.maxSeq);
  if(cfg.mode!=='holdout') return cvNight(o,cfg,S,lids,cap,out);
  const sp=split(lids,cfg); if(sp.tr.length>cfg.maxStudents) sp.tr.length=cfg.maxStudents;
  const tr=sp.tr.map(l=>cap(l)), va=sp.va.map(l=>cap(l));
  const vn=va.reduce((a,s)=>a+s.length,0); Object.assign(out,{train:tr.length, val:va.length, val_n:vn});
  if(vn<cfg.minVal) return Object.assign(out,{accepted:false, why:'мало отложенных наблюдений (<'+cfg.minVal+')'});
  const st=await getState(store), champ=st.cur?(st.vers.find(v=>v.v===st.cur)||{}).params||null:null;
  const base=evalOn(champ,va), x0=fromParams(champ), r=fit(tr,x0,cfg.budget), P=toParams(r.x), cand=evalOn(P,va);
  const dec=decide(base,cand,cfg);
  Object.assign(out,{accepted:dec.ok, why:dec.ok?'принято':dec.why, base:{ll:r4(base.ll), ece:r4(base.ece)}, cand:{ll:r4(cand.ll), ece:r4(cand.ece)}, gain:r4(dec.gain), nfev:r.nfev, from:st.cur|0});
  if(dec.ok&&store&&!o.dry){ const v=(st.vers.reduce((a,x)=>Math.max(a,x.v),0))+1;
    st.vers.push({v, at:now, params:P, m:{ll:r4(cand.ll), ece:r4(cand.ece), base_ll:r4(base.ll), base_ece:r4(base.ece), val_n:vn, train:tr.length, val:va.length}});
    while(st.vers.length>KEEP_VERS) st.vers.shift(); st.cur=v; await putState(store,st,now); out.version=v; }
  return out; }

/* CV-проход: прогноз вне фолда для каждого студента; база — действующие параметры (чемпион) на тех же студентах */
async function cvNight(o,cfg,S,lids,cap,out){ const store=o.store, now=o.now||Date.now();
  let L=lids; if(L.length>Math.round(cfg.maxStudents*cfg.folds/(cfg.folds-1))) L=L.slice().sort((a,b)=>LAB.hash(cfg.seed+'|cap|'+a)-LAB.hash(cfg.seed+'|cap|'+b)).slice(0,Math.round(cfg.maxStudents*cfg.folds/(cfg.folds-1))).sort();
  const F=folds(L,cfg), seqs=[], prC=[], fl=[]; F.forEach((f,k)=>f.forEach(l=>{ seqs.push(cap(l)); fl.push(k); }));
  const vn=seqs.reduce((a,s)=>a+s.length,0); Object.assign(out,{mode:'cv', folds:cfg.folds, val:seqs.length, val_n:vn, train:L.length});
  if(vn<cfg.minVal) return Object.assign(out,{accepted:false, why:'мало наблюдений (<'+cfg.minVal+')'});
  const st=await getState(store), champ=st.cur?(st.vers.find(v=>v.v===st.cur)||{}).params||null:null, x0=fromParams(champ);
  const prB=predict(champ,seqs); let nfev=0;
  for(let k=0;k<cfg.folds;k++){ const tr=seqs.filter((_,i)=>fl[i]!==k), te=seqs.map((s,i)=>fl[i]===k?i:-1).filter(i=>i>=0); if(!te.length) continue;
    const r=fit(tr,x0,cfg.budget), pk=predict(toParams(r.x),te.map(i=>seqs[i])); nfev+=r.nfev; te.forEach((i,j)=>{ prC[i]=pk[j]; }); }
  for(let i=0;i<seqs.length;i++) if(!prC[i]) prC[i]=prB[i];
  const base=metrics(seqs,prB), cand=metrics(seqs,prC), ci=bootGain(lossBy(seqs,prB),lossBy(seqs,prC),cfg.boot,cfg.seed+'|'+vn), dec=decide(base,cand,cfg,ci);
  Object.assign(out,{accepted:dec.ok, why:dec.ok?'принято':dec.why, base:{ll:r4(base.ll), ece:r4(base.ece)}, cand:{ll:r4(cand.ll), ece:r4(cand.ece)}, gain:r4(dec.gain), ci:ci?[r4(ci[0]),r4(ci[1])]:null, nfev, from:st.cur|0});
  if(dec.ok){ const r=fit(seqs,x0,cfg.budget), P=toParams(r.x), full=metrics(seqs,predict(P,seqs)); out.nfev+=r.nfev; out.fit_all={ll:r4(full.ll), ece:r4(full.ece)};
    if(store&&!o.dry){ const v=(st.vers.reduce((a,x)=>Math.max(a,x.v),0))+1;
      st.vers.push({v, at:now, params:P, m:{ll:r4(cand.ll), ece:r4(cand.ece), base_ll:r4(base.ll), base_ece:r4(base.ece), val_n:vn, students:seqs.length, mode:'cv', folds:cfg.folds, ci:out.ci}});
      while(st.vers.length>KEEP_VERS) st.vers.shift(); st.cur=v; await putState(store,st,now); out.version=v; } }
  return out; }

/* состояние: {cur: версия | 0 (по умолчанию), vers:[{v, at, params, m}]} — одна строка ag_cfg */
async function getState(store){ let c=null; if(store){ try{ c=await store.get('ag_cfg',CFG_ID); }catch(e){} }
  return {cur:c&&c.cur|0||0, vers:c&&Array.isArray(c.vers)?c.vers:[], off:!!(c&&c.off)}; }
const putState=(store,st,now)=>store.put('ag_cfg',{id:CFG_ID, cur:st.cur|0, vers:st.vers, off:!!st.off, at:now});
/* принятые параметры для ученика; null — по умолчанию (нет версии, откат до 0 или выключено) */
async function load(store){ const st=await getState(store); if(st.off||!st.cur) return null; const v=st.vers.find(x=>x.v===st.cur); return v?{v:v.v, params:v.params}:null; }
/* откат: на предыдущую версию (или на умолчание); to — номер версии либо 0 */
async function rollback(store,now,to){ const st=await getState(store); if(!st.vers.length&&!st.cur) return {cur:0};
  if(to==null){ const before=st.vers.filter(x=>x.v<st.cur).map(x=>x.v); to=before.length?Math.max(...before):0; }
  if(to&&!st.vers.some(x=>x.v===to)) throw new Error('нет версии '+to);
  st.cur=to|0; await putState(store,st,now||Date.now()); return {cur:st.cur}; }
const state=async store=>{ const s=await getState(store); return {cur:s.cur, versions:s.vers.map(v=>({v:v.v, at:v.at, m:v.m, params:v.params}))}; };

module.exports={DEF, NAMES, sequences, predict, metrics, evalOn, fit, split, folds, bootGain, lossBy, decide, nightly, load, rollback, state, toParams, fromParams, CFG_ID};
