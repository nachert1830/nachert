/* 16.12: страж фактов о линиях уровня — перепутанные виды заменяются верной фразой; верные фразы не трогаются */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const V=require('../lib/facts/views'), MM=require('../lib/mm');
const {club}=require('./helpers');
const YAU='https://llm.api.cloud.yandex.net/v1/chat/completions';

test('ловит перепутанные виды; верное и неоднозначное не трогает',()=>{
  for(const s of ['Проще говоря: горизонталь «лежит» горизонтально на виде сверху, а фронталь — на виде спереди.','Фронталь на виде спереди параллельна оси x.','Горизонталь на виде спереди видна в натуральную величину.','Фронтальная проекция фронтали параллельна оси x.'])
    assert.ok(V.check(s),'ошибка: '+s);
  for(const s of ['Горизонталь на виде сверху видна в натуральную величину.','Горизонтальная проекция фронтали f′ параллельна оси x.','На фронтальной проекции горизонтали h″ ∥ оси x.','Горизонталь параллельна П1.',
    'Проведём горизонтальную прямую через A на П2.','На виде спереди проведи горизонталь h″ ∥ x, а на виде сверху она видна в натуральную величину.','Через точку A провели фронталь.'])
    assert.equal(V.check(s),null,'верно: '+s);
  const t=V.fix('Горизонталь на виде спереди параллельна оси x. Проще говоря: горизонталь «лежит» горизонтально на виде сверху, а фронталь — на виде спереди.');
  assert.match(t,/^Горизонталь на виде спереди параллельна оси x\. /); assert.doesNotMatch(t,/на виде сверху, а фронталь/); assert.match(t,/Горизонталь параллельна П1/);
});

test('звезда: ответ модели с перепутанными видами уходит студенту исправленным',async()=>{
  const ans='Горизонталь — прямая, параллельная π₁. Проще говоря: горизонталь «лежит» горизонтально на виде сверху, а фронталь — на виде спереди.';
  const net=async(url,o)=>url===YAU?{status:200,json:{choices:[{message:{content:JSON.stringify({answer:ans,topic:null,demo:null,actions:[]})}}],usage:{prompt_tokens:9,completion_tokens:9}}}:null;
  const c=club({cfg:{mm:MM.fromEnv({AGENT_FOLDER:'b1g',MM_YA:'on'})},net,iam:'t1.iam'});
  const r=await c.call('POST','/api/mm/ask',{q:'чем горизонталь отличается от фронтали',consent:true});
  assert.equal(r.status,200); assert.ok(r.data.answer,"ответ не пустой: "+JSON.stringify(r.data)); assert.doesNotMatch(r.data.answer,/горизонтально на виде сверху/);
});
