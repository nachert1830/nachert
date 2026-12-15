/* Аудит п.13: бутстрап OPE переобучает q̂ на каждой выборке (доверительный интервал честный); breaker.observe — без потери параллельных наблюдений. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {evaluate, fitQ}=require('../lib/agent/ope');
const T=require('../lib/agent/policy/ts');
const {memoryStore}=require('../lib/store/memory');
const BK=require('../lib/agent/safety/breaker');

test('бутстрап: se модели награды (DM) учитывает ошибку обучения q̂ — больше, чем при q̂, обученном один раз',()=>{
  const R=T.rng(11), acts=['a','b','c'], logs=[];
  for(let i=0;i<150;i++){ const a=acts[Math.floor(R()*3)]; logs.push({ctx:{u:i}, action:a, propensity:1/3, reward:(R()<0.5?1:0), cands:acts.map(x=>({action:x,p:1/3}))}); }
  const pi=a=>a==='a'?1:0, key=c=>String(c.u%30);
  const fixed=evaluate(logs,pi,{B:300,seed:3,key,qhat:fitQ(logs,key)}), refit=evaluate(logs,pi,{B:300,seed:3,key});
  assert.ok(refit.dm.se>fixed.dm.se*1.05,'se(refit)='+refit.dm.se.toFixed(4)+' должна быть больше se(fixed)='+fixed.dm.se.toFixed(4));
  assert.ok(Math.abs(refit.dm.v-fixed.dm.v)<1e-9,'точечная оценка та же'); });

test('breaker.observe: параллельные наблюдения не теряются (ifEq)',async()=>{
  const st=memoryStore(null), o=Object.assign({},st), tick=()=>new Promise(r=>setImmediate(r));
  for(const k of ['get','put','update']) o[k]=async(...a)=>{ await tick(); const r=await st[k](...a); await tick(); return r; };
  const K=BK.create({store:o}); await K.on('x');
  await Promise.all(Array.from({length:40},(_,i)=>K.observe('x',i%2?'on':'hold',i%3?1:0)));
  const x=await st.get('ag_ix',{h:'brk|x',r:'0'}); assert.equal(x.on.n+x.hold.n,40,'сохранено '+(x.on.n+x.hold.n)); });
