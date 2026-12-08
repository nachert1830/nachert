/* Поправка 08.12 (решение владельца): поведенческие главные метрики m2 у e1–e9 — lk/lib/ab.js (TRIGGER2, METRICS b_*), tools/analyze-ab.js.
   node --test tests/m2.test.js */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), crypto=require('crypto');
const AB=require('../lk/lib/ab.js'), LAB=require('../lk/lib/lab.js'), LOCK=require('../server/lib/lab/prereg.lock.json');
const M=AB.METRICS, T=AB.TRIGGER2, MIN=60e3, HOUR=3600e3, t0=Date.parse('2026-12-09T09:00:00Z');
const st=(ts,k,o)=>Object.assign({e:'stp',t:'perp',sd:'a',k,n:5,m:'try',ts},o||{});
test('m2 — незамороженное поле у e1–e9 (кроме отложенного e7): отпечатки предрегистрации прежние', ()=>{
  for(const id of ['e1-nudge','e2-socratic','e3-plan','e4-predict','e5-stuck','e6-gap','e8-back','e9-bank']){ const x=LAB.byId(id);
    assert.ok(x.m2&&M[x.m2.primary],id); assert.ok(LAB.FROZEN.indexOf('m2')<0);
    assert.equal(crypto.createHash('sha256').update(LAB.frozen(x)).digest('hex'),LOCK[id].sha,id+': замок не сломан'); }
  for(const id of ['e2-socratic','e3-plan','e8-back','e9-bank']) assert.equal(LAB.byId(id).m2.few,true,id+': мало данных');
});
test('e1: момент — шаг «Решу сам», где простоял ≥ 150 с; b_adv30 — перешёл дальше за 30 мин после момента', ()=>{
  let L=[st(t0,0),st(t0+60e3,1),st(t0+60e3+200e3,2)]; let F=T['e1-nudge'](L,0,Infinity);
  assert.equal(F.k,1); assert.equal(F.at,t0+60e3+150e3); assert.equal(M.b_adv30.f(L,F,t0+HOUR),1);
  L=[st(t0,0),st(t0+100e3,1)]; F=T['e1-nudge'](L,0,Infinity); assert.equal(F.k,1,'шаг 0 — 100 с, не момент; шаг 1 — без следующего'); assert.equal(M.b_adv30.f(L,F,t0+HOUR),0,'бросил');
  assert.equal(M.b_adv30.f(L,F,t0+10*MIN),null,'окно не закрылось');
});
test('e5: откат K → K−1 → K дважды за 60 с; e4: досмотрел «Смотрю»; возврат на следующий день ≥ 2 шагов', ()=>{
  const L=[st(t0,1),st(t0+5e3,2),st(t0+10e3,1),st(t0+15e3,2),st(t0+20e3,1),st(t0+25e3,2),st(t0+9*MIN,3)];
  const F=T['e5-stuck'](L,0,Infinity); assert.equal(F.K,2); assert.equal(F.ts,t0+25e3); assert.equal(M.b_adv30.f(L,F,t0+HOUR),1);
  assert.equal(T['e5-stuck']([st(t0,2),st(t0+5e3,1),st(t0+10e3,2),st(t0+15e3,1),st(t0+90e3,2)],0,Infinity),null,'второй возврат позже 60 с');
  const W=[st(t0,0,{m:'watch'}),st(t0+MIN,4,{m:'watch'}),{e:'fin',t:'perp',sd:'a',n:5,m:'watch',ts:t0+MIN}];
  const G=T['e4-predict'](W,0,Infinity); assert.equal(M.b_watchfin.f(W,G,t0+2*HOUR),1); assert.equal(M.b_next48.f(W,G,t0+49*HOUR),0);
  const next=t0+20*HOUR;   /* 09.12 12:00 МСК → 10.12 */
  assert.equal(M.b_ret2.f(W.concat([st(next,0,{t:'ng2:x4',m:'dz'}),st(next+MIN,1,{t:'ng2:x4',m:'dz'})]),G,t0+3*86400e3),1);
  assert.equal(M.b_ret2.f(W.concat([st(next,0,{m:'dz',t:'ng2:x4'})]),G,t0+3*86400e3),0,'один шаг — мало');
  assert.equal(M.b_ret2.f(W.concat([{e:'stp',t:'perp',sd:'q',k:1,h:0,ts:next},{e:'stp',t:'perp',sd:'q',k:2,h:0,ts:next+1}]),G,t0+3*86400e3),0,'stp V5 без m — не шаг');
});
test('разбор: --blind — только объёмы m2; окно — с первого stp с m; без --blind — таблица и Холм M2', ()=>{
  const lids=Array.from({length:40},(_,i)=>crypto.createHash('sha256').update('m2'+i).digest('hex').replace(/[^a-z0-9]/g,'').slice(0,16));
  const rows=[]; lids.forEach((lid,i)=>{ const arms=LAB.arms(lid,t0); const ts=t0+i*MIN;
    rows.push({lid,e:'stp',t:'perp',sd:'w'+i,k:0,n:3,m:'watch',ts,arms}); if(i%2) rows.push({lid,e:'fin',t:'perp',sd:'w'+i,n:3,m:'watch',ts:ts+MIN,arms});
    rows.push({lid,e:'stp',t:'perp',sd:'w'+i,k:2,n:3,m:'watch',ts:ts+MIN,arms}); });
  const asof=Date.parse('2026-12-15T00:00:00Z');
  const B=AB.analyzeAll(rows,{blind:true,asof}); const e4=B.m2.find(r=>r.id==='e4-predict');
  assert.equal(e4.metrics.length,0); assert.equal(e4.triggered.next+e4.triggered.predict,40); assert.equal(e4.from,new Date(t0).toISOString());
  assert.match(AB.markdown(B),/Слепой срез: исходы скрыты/);
  const R=AB.analyzeAll(rows,{asof}), r=R.m2.find(x=>x.id==='e4-predict'), m=r.metrics[0];
  assert.equal(m.metric,'b_watchfin'); assert.equal(m.arms.next.k+m.arms.predict.k,20); assert.ok(m.pHolm!=null);
  assert.match(AB.markdown(R),/мало данных/); assert.equal(AB.analyzeAll(rows,{guard:true,asof}).m2,null,'--guard — без m2');
});
