/* ВХОД сэндвича 'hybrid' (AGENT_ASK_SW=hybrid): правила первыми; неуверенные правила — понимальщик-модель; её провал — правила.
   Тень (AGENT_ASK_SHADOW): модель разбирает вопрос параллельно, ответ не меняется, наружу — только структура без текста. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const SW=require('../lib/agent/ask/sw'), RU=require('../lib/agent/ask/sw/rules'), ROUTE=require('../lib/agent/route');
const T=require('../lib/rk3/tutor');
const C=T.taskOf({id:'perp', seed:1, k:0, mode:'try'}), ctx={C, k:0};
const SURE='как построить горизонталь h', VAGUE='ну и что тут вообще';
/* фейковый понимальщик: отдаёт анкету правил с пометкой «модель» (схема та же) */
function fake(calls,fail){ return {reader:async msgs=>{ calls.push(1); if(fail){ const e=new Error('сбой'); e.code='http5xx'; throw e; }
  const q=String(msgs[msgs.length-1].content), f=RU.understand(q.includes('горизонт')?SURE:VAGUE,ctx);
  return {content:JSON.stringify(Object.assign({},f,{intent:'build', parts:['how'], conf:0.9, src:'model'})), usage:{prompt_tokens:100,completion_tokens:20}, ms:1, rub:0.05}; }}; }

test('правила уверены — модель не зовём, анкета правил', async()=>{
  assert.ok(RU.understand(SURE,ctx).conf>=0.6, 'фраза уверенная для правил'); const calls=[];
  const sw=SW.create({mode:'hybrid', models:fake(calls)}); const u=await sw.understand(SURE,ctx);
  assert.equal(u.by,'rules'); assert.equal(calls.length,0); assert.equal(sw.mode,'hybrid');
});

test('правила не уверены — понимальщик-модель; модель упала — правила', async()=>{
  const r=RU.understand(VAGUE,ctx); assert.ok(r.intent==='other'||r.conf<0.6,'фраза неуверенная для правил');
  let calls=[]; let u=await SW.create({mode:'hybrid', models:fake(calls)}).understand(VAGUE,ctx);
  assert.equal(calls.length,1); assert.equal(u.by,'yandex'); assert.equal(u.src,'model'); assert.ok(u.rub>0);
  calls=[]; u=await SW.create({mode:'hybrid', models:fake(calls,true)}).understand(VAGUE,ctx);
  assert.equal(calls.length,1); assert.equal(u.by,'rules'); assert.deepEqual(u.f,['y:http5xx']);
});

test('тень: доля ходов, ответ — правила, наружу только структура (без текста)', async()=>{
  const calls=[], got=[]; let i=0; const rnd=()=>[0.1,0.5,0.1,0.9][i++%4];   /* доля 0.2: тень у 1-го и 3-го */
  const sw=SW.create({mode:'hybrid', models:fake(calls), und:{shadow:0.2, rnd, onShadow:z=>got.push(z)}});
  for(let j=0;j<4;j++){ const u=await sw.understand(SURE,ctx); assert.equal(u.by,'rules'); assert.equal(u.rub,0); }
  await new Promise(ok=>setTimeout(ok,20));
  assert.equal(calls.length,2); assert.equal(got.length,2);
  for(const z of got){ assert.deepEqual(Object.keys(z).sort(),['err','m','r','rub']); assert.deepEqual(Object.keys(z.r).sort(),['conf','intent','parts','step']);
    assert.ok(!JSON.stringify(z).includes('горизонт'),'без текста'); assert.ok(z.rub>0); }
  /* тень 0 — модель не зовётся */
  const c2=[]; const s0=SW.create({mode:'hybrid', models:fake(c2), und:{shadow:0, onShadow:()=>{}}}); await s0.understand(SURE,ctx); assert.equal(c2.length,0);
});

test('настройки: AGENT_ASK_SW=hybrid, тень по умолчанию 0.2, модель qwen3.6', ()=>{
  const c=ROUTE.fromEnv({AGENT_V2:'1', AGENT_ASK:'1', AGENT_ASK_SW:'hybrid'});
  assert.equal(c.askSw,'hybrid'); assert.equal(c.askShadow,0.2); assert.equal(c.undModel,'qwen3.6-35b-a3b'); assert.equal(c.undConf,0.6);
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_ASK_SW:'hybrid', AGENT_ASK_SHADOW:'0'}).askShadow,0);
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_ASK_SW:'1'}).askShadow,undefined);
});
