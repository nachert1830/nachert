/* Аудит п.2: награда принимается один раз; счётчики ячеек и ρ — без потерянных обновлений при параллельных наградах. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {memoryStore}=require('../lib/store/memory');
const {createPolicy}=require('../lib/agent/policy');
const tick=()=>new Promise(r=>setImmediate(r));
/* хранилище с переключением задач между чтением и записью — как сеть до YDB */
function slow(){ const s=memoryStore(), o=Object.assign({},s);
  for(const k of ['get','put','update','incr']) o[k]=async(...a)=>{ await tick(); const r=await s[k](...a); await tick(); return r; };
  o.raw=s; return o; }
const ctx={kc:'k1', step_type:'proj', mode:'coach', attempted:true, allowed_depth:3, level:'mid', hints_used:0, bits_used:0, oracle_used:0};

test('параллельные награды одному решению: принята ровно одна, ячейка не удвоена',async()=>{
  const st=slow(), pol=createPolicy({store:st, seed:3, mc:4}), d=await pol.decide(ctx);
  const rs=await Promise.all([1,2,3,4,5].map(()=>pol.reward(d.decision_id,1)));
  assert.equal(rs.filter(r=>r.ok).length,1,JSON.stringify(rs));
  const cells=(await st.raw.scan('ag_cell')); assert.ok(cells.length>0);
  for(const c of cells) assert.equal(c.s,1,'вклад решения — один раз'); });

test('параллельные награды разным решениям той же ячейки: ни одно обновление не потеряно',async()=>{
  const st=slow(), pol=createPolicy({store:st, seed:4, mc:4, eps:0.2}), ds=[];
  for(let i=0;i<40;i++) ds.push(await pol.decide(ctx));
  const by={}; ds.forEach(d=>{ (by[d.action]||(by[d.action]=[])).push(d); }); const same=Object.values(by).sort((x,y)=>y.length-x.length)[0]; assert.ok(same.length>=3);
  await Promise.all(same.map(d=>pol.reward(d.decision_id,1)));
  const top=(await st.raw.scan('ag_cell')).filter(c=>c.id.includes(same[0].action));
  assert.ok(top.some(c=>c.s===same.length),'s = числу наград: '+JSON.stringify(top.map(c=>c.s)));
  const cons=await pol.state(); assert.equal(cons.n,same.length); });
