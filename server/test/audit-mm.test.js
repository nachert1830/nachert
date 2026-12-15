/* Аудит п.6–7 (Мармелад): квота дня и потолок ₽ не обходятся параллельными запросами; ошибка/таймаут модели списывает оценку по входным токенам. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const MM=require('../lib/mm');
const PX='https://api.proxyapi.ru/v1/chat/completions', DAY=864e5;
const Q=i=>['что такое эпюр','как найти натуральную величину отрезка','что такое след плоскости','как строить проекцию точки','что такое перпендикуляр к плоскости','что такое ось проекций','как найти точку пересечения прямой с плоскостью','что такое горизонталь плоскости'][i];
function stub(opt){ opt=opt||{}; const calls=[]; return {calls,net:async(url,o)=>{ if(url!==PX) return null; calls.push(JSON.parse(o.body)); await new Promise(r=>setTimeout(r,10));
  if(opt.fail) return {status:500,json:{error:{message:'boom'}}};
  return {status:200,json:{choices:[{message:{content:JSON.stringify({answer:'Эпюр — чертёж из проекций.'})}}],usage:{prompt_tokens:1500,completion_tokens:120}}}; }}; }
const kopToday=async c=>{ const all=await c.store.scan('ratelimit',x=>/^mmkop:all:/.test(x.id)); return all.reduce((s,x)=>s+(x.n||0),0); };

test('п.6: параллельные вопросы не превышают бесплатную квоту дня (MM_FREE_DAY)',async()=>{
  const s=stub(), c=club({cfg:{mm:MM.fromEnv({PROXYAPI_KEY:'k',FOREIGN_AI:'on',MM_FREE_DAY:'2'})},net:s.net});
  const rs=await Promise.all([0,1,2,3,4,5,6,7].map(i=>c.call('POST','/api/mm/ask',{q:Q(i),consent:true},{ip:'10.9.9.9'})));
  assert.equal(s.calls.length,2,'к модели ушло ровно по квоте, было '+s.calls.length); assert.equal(rs.filter(r=>r.status===402).length,6); });

test('п.6: параллельные вопросы не пробивают потолок ₽ в сутки',async()=>{
  const s=stub(), c=club({cfg:{mm:MM.fromEnv({PROXYAPI_KEY:'k',FOREIGN_AI:'on',MM_FREE_DAY:'50',MM_DAY_RUB:'0.12'})},net:s.net});   /* 12 копеек, резерв запроса ≈ 5 */
  await Promise.all([0,1,2,3,4,5,6,7].map(i=>c.call('POST','/api/mm/ask',{q:Q(i),consent:true},{ip:'10.9.9.'+i})));
  assert.ok(s.calls.length<=3,'к модели ушло '+s.calls.length+' запросов при потолке 12 коп'); });

test('п.7: ошибка модели списывает оценку по входным токенам, а не 0',async()=>{
  const s=stub({fail:true}), c=club({cfg:{mm:MM.fromEnv({PROXYAPI_KEY:'k',FOREIGN_AI:'on'})},net:s.net});
  const r=await c.call('POST','/api/mm/ask',{q:Q(1),consent:true}); assert.ok(r.status>=500);
  assert.ok(await kopToday(c)>0,'после ошибки модели в счётчике дня — оценка входа'); });
