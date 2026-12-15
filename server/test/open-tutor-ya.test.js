/* 15.12: открытая РК3 (RK3_OPEN=on) — наставник отвечает моделью Яндекса всем без доступа (вошедшим и гостям), не шаблоном из разбора;
   ProxyAPI (за границей) для них не зовётся. Звезда (/api/mm/ask): «не понял» / «а пример?» с прошлым обменом — та же тема, без общего кэша. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RK3=require('../lib/rk3'), T=require('../lib/rk3/tutor'), MM=require('../lib/mm');
const YAU='https://llm.api.cloud.yandex.net/v1/chat/completions', PX='https://api.proxyapi.ru/v1/chat/completions';
function fake(answer){ const calls={ya:[],px:[]};
  return {calls,net:async(url,o)=>{ const b=JSON.parse(o.body||'{}');
    if(url===YAU){ calls.ya.push(b); return {status:200,json:{choices:[{message:{content:typeof answer==='function'?answer(b):answer}}],usage:{prompt_tokens:900,completion_tokens:60}}}; }
    if(url===PX){ calls.px.push(b); return {status:200,json:{choices:[{message:{content:'не должно'}}],usage:{prompt_tokens:1,completion_tokens:1}}}; }
    return null; }}; }
const ENV={AGENT_FOLDER:'b1g',MM_YA:'on',PROXYAPI_KEY:'k',FOREIGN_AI:'on'};

test('RK3_OPEN: наставник — модель Яндекса и вошедшему без доступа, и гостю; ProxyAPI не зовётся',async()=>{
  assert.ok(T.fromEnv(ENV).ya,'ya в настройках наставника'); assert.equal(T.fromEnv({AGENT_FOLDER:'b1g'}).ya,null,'без MM_YA — нет');
  const f=fake('Проведи через точку A горизонталь плоскости: её фронтальная проекция параллельна оси x.');
  const c=club({cfg:{openSignup:true,rk3:RK3.fromEnv({RK3_OPEN:'on'}),rk3tutor:T.fromEnv(ENV)},net:f.net,iam:'t1.iam'});
  await c.owner(); await c.yandex({id:'5',first_name:'Студент'},{who:'s'});
  for(const who of ['s','anon']){
    const r=await c.call('POST','/api/rk3/ask',{q:'как найти горизонталь через точку A на этом шаге, объясни подробно',consent:true,id:'lsurf',seed:7,k:1,mode:'watch'},{as:who});
    assert.equal(r.status,200,who+': '+JSON.stringify(r.data)); assert.ok(r.data.src==='model'||who==='anon'&&r.data.src==='cache',who+': ответ модели (или её проверенный кэш), не шаблон ('+r.data.src+')');
    assert.match(r.data.answer,/горизонтал/i); }
  assert.equal(f.calls.ya.length,1); assert.equal(f.calls.px.length,0,'за границу текст студента не уходит');
});

test('RK3_OPEN выкл.: без доступа — по-прежнему ответ из разбора, модель не зовётся',async()=>{
  const f=fake('x'), c=club({cfg:{openSignup:true,rk3:RK3.fromEnv({}),rk3tutor:T.fromEnv(ENV)},net:f.net,iam:'t1.iam'});
  await c.owner(); await c.yandex({id:'6',first_name:'С'},{who:'s'});
  const r=await c.call('POST','/api/rk3/ask',{q:'как найти горизонталь через точку A на этом шаге, объясни подробно',consent:true,id:'perp',seed:7,k:0,mode:'watch'},{as:'s'});
  assert.equal(r.status,200,JSON.stringify(r.data)); assert.notEqual(r.data.src,'model'); assert.equal(f.calls.ya.length+f.calls.px.length,0);
});

test('Звезда: «а пример?» с прошлым обменом — тема прошлого вопроса в запросе модели, ответ не кэшируется как «а пример?»',async()=>{
  const f=fake(b=>JSON.stringify({answer:'Например, горизонталь h: её фронтальная проекция параллельна оси x.',topic:null,demo:null,actions:[]}));
  const c=club({cfg:{mm:MM.fromEnv({AGENT_FOLDER:'b1g',MM_YA:'on'})},net:f.net,iam:'t1.iam'});
  const prev={q:'чем горизонталь отличается от фронтали?',a:'Горизонталь параллельна П1, фронталь — П2.'};
  const r=await c.call('POST','/api/mm/ask',{q:'а пример?',consent:true,prev});
  assert.equal(r.status,200,JSON.stringify(r.data)); assert.ok(r.data.fu,'продолжение распознано');
  const u=f.calls.ya[0].messages.map(m=>m.content).join('\n');
  assert.match(u,/ПРЕДЫДУЩИЙ ОБМЕН/); assert.match(u,/горизонталь отличается/); assert.match(u,/пример/i);
  const r2=await c.call('POST','/api/mm/ask',{q:'а пример?',consent:true}); assert.notEqual(r2.data.cached,true,'«а пример?» без контекста не берёт чужой ответ из кэша');
});
