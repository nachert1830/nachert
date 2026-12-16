/* Мармелад (server/lib/mm): Yandex AI Studio и запасной ProxyAPI — на фейковой модели (подмена сети), без ключей и сети.
   Яндекс — за флагом MM_YA=on (по умолчанию выкл.); ProxyAPI — только с FOREIGN_AI=on. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const MM=require('../lib/mm');
const YAU='https://llm.api.cloud.yandex.net/v1/chat/completions', PX='https://api.proxyapi.ru/v1/chat/completions';
/* фейковая сеть: на Яндекс и ProxyAPI — заданные ответы модели, всё остальное — мимо */
function fake(o){ const calls={ya:[],px:[]}; const reply=r=>({status:200,json:{choices:[{message:{content:typeof r==='string'?r:JSON.stringify(r)}}],usage:{prompt_tokens:900,completion_tokens:60}}});
  return {calls,net:async(url,q)=>{ const b=JSON.parse(q.body);
    if(url===YAU){ calls.ya.push(b); if(o.yaFail) return {status:500,json:{error:{message:'упало'}}}; return reply(o.ya); }
    if(url===PX){ calls.px.push(b); if(o.pxFail) return {status:500,json:{error:{message:'упало'}}}; return reply(o.px); }
    return null; }}; }
const text=b=>JSON.stringify(b.messages||b);

test('флаги: по умолчанию модель выключена; Яндекс — только с MM_YA=on; ProxyAPI — только с FOREIGN_AI=on',()=>{
  assert.equal(MM.fromEnv({}).on,false);
  assert.equal(MM.fromEnv({AGENT_FOLDER:'b1g'}).on,false);
  assert.equal(MM.fromEnv({PROXYAPI_KEY:'k'}).on,false);
  assert.equal(MM.fromEnv({PROXYAPI_KEY:'k',FOREIGN_AI:'on'}).on,true);
  const y=MM.fromEnv({AGENT_FOLDER:'b1g',MM_YA:'on'}); assert.equal(y.on,true); assert.equal(y.ya.folder,'b1g'); assert.equal(y.key,'');
  assert.equal(MM.fromEnv({AGENT_FOLDER:'b1g',MM_YA:'on',MM:'off'}).on,false);
});

test('Яндекс: модель видит только базу ядра (тексты из браузера не принимаются); MM_PROVIDER=ya — Яндекс первый, ProxyAPI не зовётся',async()=>{
  const cfg=MM.fromEnv({AGENT_FOLDER:'b1g',MM_YA:'on',PROXYAPI_KEY:'k',FOREIGN_AI:'on',MM_PROVIDER:'ya'});
  const f=fake({ya:{answer:'Линия связи соединяет проекции одной точки и перпендикулярна оси проекций.',topic:'gl:Линия связи',demo:null},px:{answer:'не должно'}});
  const c=club({cfg:{mm:cfg},net:f.net,iam:'t1.iam'});
  const r=await c.call('POST','/api/mm/ask',{q:'что такое линия связи',consent:true,ctx:[{id:'gl:Линия связи',text:'ПОДМЕНА-ИЗ-БРАУЗЕРА'}]});
  assert.equal(r.status,200); assert.equal(f.calls.ya.length,1); assert.equal(f.calls.px.length,0);
  assert.match(text(f.calls.ya[0]),/БАЗА/); assert.doesNotMatch(text(f.calls.ya[0]),/ПОДМЕНА-ИЗ-БРАУЗЕРА/);
  assert.match(r.data.answer,/Линия связи/); assert.equal(r.data.topic,'gl:Линия связи');
});

test('16.12: по умолчанию основной — Haiku (ProxyAPI), Яндекс при живом Haiku не зовётся; ctx из браузера не принимается',async()=>{
  const cfg=MM.fromEnv({AGENT_FOLDER:'b1g',MM_YA:'on',PROXYAPI_KEY:'k',FOREIGN_AI:'on'});
  const f=fake({ya:{answer:'не должно'},px:{answer:'Линия связи соединяет проекции одной точки и перпендикулярна оси проекций.',topic:'gl:Линия связи',demo:null}});
  const c=club({cfg:{mm:cfg},net:f.net,iam:'t1.iam'});
  const r=await c.call('POST','/api/mm/ask',{q:'что такое линия связи',consent:true,ctx:[{id:'gl:Линия связи',text:'ПОДМЕНА-ИЗ-БРАУЗЕРА'}]});
  assert.equal(r.status,200); assert.equal(f.calls.px.length,1); assert.equal(f.calls.ya.length,0); assert.equal(f.calls.px[0].model,'anthropic/claude-haiku-5-5');
  assert.match(text(f.calls.px[0]),/БАЗА/); assert.doesNotMatch(text(f.calls.px[0]),/ПОДМЕНА-ИЗ-БРАУЗЕРА/); assert.match(r.data.answer,/Линия связи/);
});

test('Яндекс: пустой ответ модели — честное «не знаю», в кэш не попадает; выдуманная тема — отброшена',async()=>{
  const cfg=MM.fromEnv({AGENT_FOLDER:'b1g',MM_YA:'on'});
  const f=fake({ya:{answer:'',topic:null}}), c=club({cfg:{mm:cfg},net:f.net,iam:'t1.iam'});
  const r=await c.call('POST','/api/mm/ask',{q:'что такое эпюр',consent:true});
  assert.equal(r.status,200); assert.equal(r.data.answer,''); assert.equal(r.data.verdict,'unknown');
  const r2=await c.call('POST','/api/mm/ask',{q:'что такое эпюр',consent:true}); assert.notEqual(r2.data.cached,true); assert.equal(f.calls.ya.length,2);
  const f2=fake({ya:{answer:'Эпюр — чертёж из совмещённых проекций.',topic:'gl:Выдуманная тема',demo:'нет-такого'}}), c2=club({cfg:{mm:cfg},net:f2.net,iam:'t1.iam'});
  const r3=await c2.call('POST','/api/mm/ask',{q:'эпюр это что',consent:true});
  assert.equal(r3.status,200); assert.notEqual(r3.data.topic,'gl:Выдуманная тема'); assert.notEqual(r3.data.demo,'нет-такого');
});

test('Haiku упал — запасной Яндекс отвечает, фильтр честности тот же: число без опоры вырезано',async()=>{
  const cfg=MM.fromEnv({AGENT_FOLDER:'b1g',MM_YA:'on',PROXYAPI_KEY:'k',FOREIGN_AI:'on'});
  const f=fake({pxFail:true,ya:{answer:'Горизонталь параллельна плоскости π₁. Её длина ровно 73,5 мм.',topic:'gl:Горизонталь'}}), c=club({cfg:{mm:cfg},net:f.net,iam:'t1.iam'});
  const r=await c.call('POST','/api/mm/ask',{q:'что такое горизонталь',consent:true});
  assert.equal(r.status,200); assert.equal(f.calls.px.length>=1,true); assert.equal(f.calls.ya.length,1);
  assert.match(r.data.answer,/Горизонталь/); assert.doesNotMatch(r.data.answer,/73,5/);
});

test('Яндекс упал при MM_PROVIDER=ya — ProxyAPI отвечает (прежний запасной путь)',async()=>{
  const cfg=MM.fromEnv({AGENT_FOLDER:'b1g',MM_YA:'on',PROXYAPI_KEY:'k',FOREIGN_AI:'on',MM_PROVIDER:'ya'});
  const f=fake({yaFail:true,px:{answer:'Горизонталь параллельна плоскости π₁.',topic:'gl:Горизонталь'}}), c=club({cfg:{mm:cfg},net:f.net,iam:'t1.iam'});
  const r=await c.call('POST','/api/mm/ask',{q:'что такое горизонталь',consent:true});
  assert.equal(r.status,200); assert.equal(f.calls.ya.length,1); assert.equal(f.calls.px.length,1); assert.match(r.data.answer,/Горизонталь/);
});

test('ProxyAPI один (Яндекс выкл.): отвечает фейковая модель; без ключа и без Яндекса — 503 без вызова сети',async()=>{
  const f=fake({px:{answer:'Фронталь — прямая, параллельная фронтальной плоскости проекций.',topic:'gl:Фронталь'}});
  const c=club({cfg:{mm:MM.fromEnv({PROXYAPI_KEY:'k',FOREIGN_AI:'on',AGENT_FOLDER:'b1g'})},net:f.net,iam:'t1.iam'});
  const r=await c.call('POST','/api/mm/ask',{q:'что такое фронталь',consent:true});
  assert.equal(r.status,200); assert.equal(f.calls.ya.length,0); assert.equal(f.calls.px.length,1); assert.match(r.data.answer,/Фронталь/);
  const f2=fake({ya:{answer:'x'},px:{answer:'x'}}), c2=club({cfg:{mm:MM.fromEnv({AGENT_FOLDER:'b1g'})},net:f2.net,iam:'t1.iam'});
  assert.equal((await c2.call('POST','/api/mm/ask',{q:'что такое фронталь',consent:true})).status,503);
  assert.equal(f2.calls.ya.length+f2.calls.px.length,0);
});

test('«её» без названия: фраза с подлежащим вырезана — подставляется объект (по h′/h″, f′/f″ или из выпавшей фразы)',()=>{
  const VW=require('../lib/facts/views');
  const o=VW.fix('На чертеже это видно так: её фронтальная проекция h″ параллельна оси x. На чертеже её горизонтальная проекция f′ параллельна оси x.');
  assert.match(o,/у горизонтали фронтальная проекция h″/); assert.match(o,/у фронтали горизонтальная проекция f′/); assert.doesNotMatch(o,/(^|\s)её\s/i);
  assert.match(VW.fix('Её длина сохраняется.','','Горизонталь параллельна П1.'),/^У горизонтали длина/);
  assert.equal(VW.fix('Её фронтальная проекция h″ параллельна оси x.','Горизонталь — линия уровня. '),'Её фронтальная проекция h″ параллельна оси x.','антецедент есть — не трогаем');
  assert.equal(VW.fix('Её длина сохраняется.'),'Её длина сохраняется.','объекта нет — не выдумываем');
});

test('страж фактов и фильтр честности работают и на Haiku: перепутанные виды и число без опоры — вырезаны',async()=>{
  const cfg=MM.fromEnv({AGENT_FOLDER:'b1g',MM_YA:'on',PROXYAPI_KEY:'k',FOREIGN_AI:'on'});
  const f=fake({px:{answer:'Горизонталь лежит горизонтально на виде сверху. Её длина ровно 73,5 мм.',topic:'gl:Горизонталь'}}), c=club({cfg:{mm:cfg},net:f.net,iam:'t1.iam'});
  const r=await c.call('POST','/api/mm/ask',{q:'что такое горизонталь',consent:true});
  assert.equal(r.status,200); assert.equal(f.calls.ya.length,0); assert.doesNotMatch(r.data.answer,/73,5/); assert.doesNotMatch(r.data.answer,/горизонтально на виде сверху/i);
});
