/* Аудит п.16–17: модели вопросов (ask/*) подчиняются правилам лестницы (бюджет на студента AGENT_RUB_USER и на всех); сутки сброса — МСК и у rubcap, и у лестницы. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const E=require('./agent-e2e-harness'), CH=require('../lib/agent/runtime/chain'), CAP=require('../lib/agent/runtime/rubcap');
const {memoryStore}=require('../lib/store/memory');

test('п.17: сутки лестницы и потолка ₽ — оба по Москве (22:00 UTC 14.12 — уже 15.12)',async()=>{
  const st=memoryStore(null), t=Date.UTC(2026,11,14,22,0);
  const L=CH.create({env:{AGENT_CHAIN:'1',AGENT_PLANNER_CHAIN:'qwen3.6-35b-a3b',AGENT_PLANNER_MS:'50'}, mk:()=>async()=>({content:'Построй горизонталь через точку.',usage:{prompt_tokens:10,completion_tokens:5},ms:1,model:'m',rub:0.3}), store:st, now:()=>t, wait:async()=>{}});
  await (await L.turn('s1')).planner([{role:'user',content:'привет'}]);
  const ids=(await st.scan('ratelimit',x=>/^agrub/.test(x.id))).map(x=>x.id); assert.ok(ids.length>=2);
  for(const id of ids) assert.ok(id.endsWith(CAP.dayMsk(t)),id+' должен кончаться на день по МСК '+CAP.dayMsk(t)); });

test('п.16: студент, исчерпавший AGENT_RUB_USER лестницы, получает вопрос уровня off (без моделей) — как и в ходах',async()=>{
  const AG={on:true, ask:true, askModel:true, askTimeout:500, bridge:true, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6, chain:{AGENT_CHAIN:'1',AGENT_RUB_USER:'5'}};
  const H=await E.serve({cfg:{agent:AG}, mk:()=>async()=>({content:'Построй горизонталь.',usage:{prompt_tokens:1,completion_tokens:1},ms:1,model:'m',rub:0})}); try{
    const [s]=await H.enroll(1), st=H.c.store;
    await st.incr('ratelimit','agrubu|'+s.uid+'|'+CAP.dayMsk(H.c.clock.t),'n',6*1e4,{exp:H.c.clock.t+2*864e5});   /* 6 ₽ > 5 ₽ в сутки на студента */
    const r=await H.http(s,'POST','/api/agent/turn',{task:{id:'perp',seed:1001}, k:0, text:'Как построить перпендикуляр к плоскости?'}); assert.equal(r.status,200,r.raw);
    const td=await st.query('ag_ix','tday|'+new Date(H.c.clock.t).toISOString().slice(0,10).replace(/-/g,''));
    assert.ok(td.some(x=>x.ask===1&&x.cap==='off'),'вопрос ушёл на уровне off: '+JSON.stringify(td)); }finally{ await H.close(); } });
