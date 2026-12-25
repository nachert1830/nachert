/* Мармелад — один вход POST /api/marmelad (server/lib/marmelad.js): маршрутизатор по месту вопроса, прежние входы — обёртки над теми же ступенями,
   ступень «агент без модели» (lib/marmelad-rules.js) в лестнице РК3, режим РК (AI_ROUTES). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RK3=require('../lib/rk3'), T=require('../lib/rk3/tutor'), MMD=require('../lib/marmelad'), MR=require('../lib/marmelad-rules'), TEACH=require('../lib/teacher');

test('место вопроса: явное about или по полям прежних входов; одна память диалога раскладывается по ступеням',()=>{
  const a=MMD.aboutOf;
  assert.equal(a({about:'dz',q:'x'}),'dz'); assert.equal(a({about:'нет',q:'x'}),'free');
  assert.equal(a({id:'perp',seed:5,k:0,q:'x'}),'rk3'); assert.equal(a({ticket:{seed:1},q:'x'}),'rk3'); assert.equal(a({rk2:{id:'a'},q:'x'}),'rk2');
  assert.equal(a({dz:'ng4',n:13,text:'x'}),'dz'); assert.equal(a({dz:'ng4',n:13,photo:'data:'}),'sheet'); assert.equal(a({task:{id:'perp',seed:5},k:0,text:'x'}),'agent');
  assert.equal(a({q:'что такое горизонталь',ctx:[{id:'h'}]}),'free','ctx-массив свободного вопроса — не место');
  const h=[{q:'1',a:'a1'},{q:'2',a:'a2'}];
  assert.deepEqual(MMD.shape({about:'free',q:'а почему?',hist:h},'free').prev,{q:'2',a:'a2'},'свободный вопрос: prev — последний ход');
  assert.deepEqual(MMD.shape({about:'free',q:'x',hist:h},'free').hist,h,'свободный вопрос: история целиком — тема разговора бывает раньше последнего хода');
  assert.deepEqual(MMD.shape({about:'rk3',q:'x',hist:h.concat([{q:'3'}])},'rk3').hist,h,'РК3: hist без неполных ходов');
  assert.equal(MMD.shape({about:'dz',text:'x',hist:h},'dz').hist,undefined); assert.equal(MMD.shape({about:'dz'},'dz').about,undefined);
  assert.ok(TEACH.AI_ROUTES.includes('POST /api/marmelad'),'режим РК покрывает единый вход');
});

test('/api/marmelad: РК3 — тот же ответ, что у прежнего входа; без входа ДЗ — 401; без AGENT_V2 шторки нет (404); /rate — по месту',async()=>{
  const c=club({cfg:{openSignup:true,rk3:RK3.fromEnv({}),rk3tutor:T.fromEnv({})}}); await c.owner();
  const b={id:'perp',seed:5,k:0,mode:'try',q:'зачем h и f?'};
  const old=await c.call('POST','/api/rk3/ask',b,{as:'anon'}), one=await c.call('POST','/api/marmelad',Object.assign({about:'rk3'},b),{as:'anon'}), guess=await c.call('POST','/api/marmelad',b,{as:'anon'});
  assert.equal(old.status,200,JSON.stringify(old.data)); assert.equal(one.status,200); assert.equal(guess.status,200);
  assert.equal(one.data.answer,old.data.answer); assert.equal(guess.data.answer,old.data.answer); assert.equal(one.data.src,old.data.src);
  assert.equal((await c.call('POST','/api/marmelad',{about:'dz',dz:'ig4',n:7,text:'почему?'},{as:'anon'})).status,401,'ДЗ — только вошедшим');
  assert.equal((await c.call('POST','/api/tutor/chat',{dz:'ig4',n:7,text:'почему?'},{as:'anon'})).status,401,'прежний вход — тоже');
  assert.equal((await c.call('POST','/api/marmelad',{about:'agent',task:{id:'perp',seed:5},k:0,text:'что дальше?'},{as:'anon'})).status,404,'без AGENT_V2 — как раньше');
  assert.equal((await c.call('POST','/api/marmelad',{about:'rk3',id:'perp',seed:5,k:0,q:''},{as:'anon'})).status,400,'пустой вопрос');
  assert.equal((await c.call('POST','/api/marmelad/rate',{about:'rk3',lid:'плохой',good:true},{as:'anon'})).status,400,'оценка — в ступень РК3');
});

test('лестница РК3: агент без модели отвечает, когда разбор молчит; MARMELAD_AGENT=0 — выкл.; без шага/задачи — null',async()=>{
  const C=T.taskOf({id:'csph',seed:1013,k:4,mode:'try'});
  const a=await MR.answer({C,k:4,mode:'try',q:'Шаг 4 у меня готов. Какой следующий шаг?',who:'t'});
  assert.ok(a&&a.text.length>20,'ответ агента'); assert.equal(a.kind,'sw');
  assert.equal(await MR.answer({C,k:4,mode:'try',q:'Шаг 4 у меня готов. Какой следующий шаг?',env:{MARMELAD_AGENT:'0'}}),null);
  assert.equal(await MR.answer({C:null,k:0,q:'что дальше'}),null); assert.equal(await MR.answer({C,k:99,q:'что дальше'}),null);
  assert.equal(await MR.answer({C,k:4,mode:'try',q:'Дай определение: гиперболическая трасса Штайнера'}),null,'«не знаю» — дальше по лестнице');
  assert.equal(T.fromEnv({MARMELAD_AGENT:'0'}).agent,false); assert.equal(T.fromEnv({}).agent,true);
});
