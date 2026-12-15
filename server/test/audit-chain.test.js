/* Аудит п.7 (лестница): таймаут и ошибка ступени списывают оценку по входным токенам — траты вне счётчика недопустимы. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const CH=require('../lib/agent/runtime/chain'), LLM=require('../lib/tutor/llm');
const {memoryStore}=require('../lib/store/memory');
const hang=()=>new Promise(()=>{});
function mk(f){ const store=memoryStore(null), clock={t:Date.UTC(2026,11,14,10)};
  const L=CH.create({env:{AGENT_CHAIN:'1',AGENT_PLANNER_CHAIN:'qwen3.6-35b-a3b',AGENT_PLANNER_MS:'30',AGENT_RETRY_MS:'1'}, mk:()=>f, store, now:()=>clock.t, wait:async()=>{}}); return {L,store,clock}; }
const day=async s=>(await s.scan('ratelimit',x=>/^agrub\|/.test(x.id))).reduce((a,x)=>a+(x.n||0),0);
const msgs=[{role:'user',content:'x'.repeat(6000)}];

test('таймаут ступени — списание по оценке входа',async()=>{
  const {L,store}=mk(hang); const T=await L.turn('s1'); await assert.rejects(T.planner(msgs),/не ответили/);
  assert.ok(await day(store)>0,'потрачено, но в счётчике 0'); });
test('ошибка 5xx — списание по оценке входа; 429 и 4xx (запрос не принят) — нет',async()=>{
  let m=mk(async()=>{ throw new LLM.ModelError('сбой',502,503); }); await assert.rejects((await m.L.turn('s1')).planner(msgs)); assert.ok(await day(m.store)>0);
  m=mk(async()=>{ throw new LLM.ModelError('лимит',502,429); }); await assert.rejects((await m.L.turn('s1')).planner(msgs)); assert.equal(await day(m.store),0); });
