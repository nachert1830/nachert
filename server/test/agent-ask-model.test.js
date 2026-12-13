/* Мармелад-2, T4: ответ на вопрос с моделью только по найденным фрагментам (server/lib/agent/ask/model.js, флаг AGENT_ASK_MODEL).
   Фейковая модель (без сети и ключей): опора есть → формулировка; выдумка вне фрагментов → отброшено; ответ задачи и числа → 0 утечек;
   нет опоры → «не знаю»; кэш выученного (повтор, 👍, 👎); отказ и таймаут модели → детерминированный ответ T3; текст студента в запрос не попадает.
   Вопросы в тесте написаны для теста (не вопросы студентов). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {memoryStore}=require('../lib/store/memory');
const {club}=require('./helpers');
const ROUTE=require('../lib/agent/route'), FK=require('../lib/agent/runtime/fake'), L=require('../lib/agent/runtime/ladder');
const MD=require('../lib/agent/ask/model'), SM=require('../lib/agent/tools/smart');
const T=require('../lib/rk3/tutor');

const frags=m=>[...m[1].content.matchAll(/^\[\d+\] (.*)$/gm)].map(x=>x[1]);
/* фейковая модель-формулировщик: mode — good | invent | leak | nope | throw | slow; calls — все запросы */
function fake(mode,o){ o=o||{}; const calls=[];
  const planner=async(m,tools,q)=>{ calls.push({m, tools, q}); const f=frags(m), md=typeof mode==='function'?mode():mode;
    if(md==='throw') throw new Error('503 сервис недоступен');
    if(md==='slow') return new Promise(()=>{});
    if(md==='nope') return {content:'НЕТ ОПОРЫ', rub:0};
    if(md==='invent') return {content:'Это знал ещё Леонардо да Винчи, когда рисовал механические крылья для полётов над Флоренцией.', rub:0};
    if(md==='leak') return {content:'Смотри: '+f[0]+' Ответ задачи — '+(o.ans!=null?o.ans:42)+' мм.', rub:0};
    if(md==='leak2') return {content:'Смотри: '+f[0]+' Ответ: '+(o.ans!=null?o.ans:42)+'.', rub:0};
    return {content:'Смотри: '+f[0]+' '+(f[1]||''), rub:0.01}; };
  return {calls, models:{reader:FK.reader(), planner}}; }

async function on(mode,o){ o=o||{}; const st=memoryStore(), F=fake(mode,o), cfg={on:true, ask:true, askModel:o.off?false:true, askTimeout:o.timeout||200, perHour:1e6, perDay:1e6, perAll:1e6};
  const c=club({store:st, agentModels:F.models, cfg:{agent:cfg}});
  await c.login('1000001','Владелец',{who:'o'}); await c.login('1000002','Участник',{invite:await c.invite('o'), who:'s'});
  const turn=(text,x,as)=>{ c.clock.t+=2000; return c.call('POST','/api/agent/turn',Object.assign({task:{id:'perp', seed:1001}, k:2, mode:'try', text},x||{}),{as:as||'o'}); };
  return {st, c, F, turn}; }

test('флаг AGENT_ASK_MODEL по умолчанию выкл.; без AGENT_ASK не включается; при выкл. — ответ T3, модель не вызывается, /rate нет',async()=>{
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1'}).askModel,false); assert.equal(ROUTE.fromEnv({AGENT_ASK_MODEL:'1'}).askModel,false);
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_ASK_MODEL:'1'}).askModel,true); assert.equal(MD.enabled({}),false);
  const {F, turn, c}=await on('good',{off:true}); const r=await turn('Что такое горизонталь?');
  assert.equal(r.status,200); assert.equal(r.data.ui.ask.do,'explain'); assert.ok(!('src' in r.data.ui.ask)&&!('rate' in r.data.ui.ask),'ui.ask как в T3');
  assert.equal(F.calls.length,0); assert.equal((await c.call('POST','/api/agent/rate',{decision_id:r.data.decision_id, good:true},{as:'o'})).status,404);
});

test('опора есть → модель формулирует по фрагментам; в запросе — только структура и фрагменты, без текста студента и ответа задачи',async()=>{
  const {F, turn}=await on('good'), base=await on('good',{off:true});
  const Q='Объясни, пожалуйста, что такое горизонталь';
  const r=await turn(Q), b=await base.turn(Q);
  assert.equal(r.status,200); assert.equal(r.data.ui.ask.do,'explain'); assert.equal(r.data.ui.ask.src,'model'); assert.equal(r.data.ui.ask.rate,true);
  assert.ok(r.data.text.startsWith('Смотри:')&&r.data.text!==b.data.text,'формулировка модели, а не текст базы: '+r.data.text);
  assert.ok(SM.sentences(r.data.text).filter(s=>s.trim()).length<=3);
  assert.equal(F.calls.length,1); const m=F.calls[0].m, all=JSON.stringify(m);
  assert.ok(!F.calls[0].tools,'без инструментов');
  for(const w of ['Объясни','пожалуйста','что такое горизонталь']) assert.ok(!all.includes(w),'текст студента не уходит модели: '+w);
  const q=JSON.parse(m[1].content.match(/^Разбор: (.*)$/m)[1]);
  assert.deepEqual(Object.keys(q).sort(),['asks','intent','step','topic']); assert.deepEqual(Object.keys(q.step).sort(),['kc','n','of']);
  assert.equal(q.topic.id,'gl:Горизонталь');
  /* CaMeL: модель-формулировщик не знает ответа задачи и закрытых ступеней шага */
  const C=T.taskOf({id:'perp', seed:1001, k:2, mode:'try'}), ans=String(+C.q.ans);
  assert.ok(!new RegExp('(^|[^0-9.,])'+ans.replace('.','\\.')+'([^0-9]|$)').test(all),'ответа задачи в запросе нет');
  const P=L.permit(C,2,0,{mode:'try'}); for(const h of P.hidden.filter(x=>x&&x.length>20)) assert.ok(!all.includes(h),'закрытой ступени в запросе нет');
  /* «нет опоры» (не по курсу, непонятно) — модель не вызывается, честное «не знаю» */
  const u=await turn('Какая погода завтра в Москве?'); assert.equal(u.data.ui.ask.do,'unknown'); assert.equal(u.data.ui.ask.src,'kb'); assert.equal(u.data.ui.ask.rate,false);
  assert.match(u.data.text,/не по курсу|Не знаю/); assert.equal(F.calls.length,1);
  /* отказ на «дай ответ» и подсказка по лестнице — без модели-формулировщика */
  await turn('Скажи ответ'); await turn('Дай подсказку'); assert.equal(F.calls.length,1);
});

test('модель выдумала вне фрагментов / «НЕТ ОПОРЫ» → отброшено, детерминированный ответ T3',async()=>{
  for(const mode of ['invent','nope']){ const {F, turn}=await on(mode), base=await on('good',{off:true});
    const r=await turn('Что такое горизонталь?'), b=await base.turn('Что такое горизонталь?');
    assert.equal(F.calls.length,1,mode); assert.equal(r.data.ui.ask.src,'kb',mode); assert.equal(r.data.ui.ask.rate,false);
    assert.equal(r.data.text,b.data.text,mode+': ответ T3'); assert.ok(!/Леонардо|ОПОРЫ/.test(r.data.text)); }
  /* проверка по фрагментам — напрямую */
  const fr=['Прямая, параллельная горизонтальной плоскости проекций (все её точки на одной высоте z).','Её фронтальная проекция горизонтальна.'];
  assert.equal(MD.check('Горизонталь — прямая, параллельная горизонтальной плоскости проекций.',fr).ok,true);
  assert.equal(MD.check('Горизонталь придумал Монж в 1795 году во Франции.',fr).ok,false);
  assert.equal(MD.check('Прямая параллельна горизонтальной плоскости проекций, длина 45 мм.',fr).why,'числа вне фрагментов');
  assert.equal(MD.check('НЕТ ОПОРЫ',fr).why,'нет опоры'); assert.equal(MD.check('',fr).ok,false);
  const long=MD.check('Прямая параллельна плоскости проекций. Её фронтальная проекция горизонтальна. Все точки прямой на одной высоте. Фронтальная проекция горизонтальна снова.',fr);
  assert.equal(long.ok,true); assert.equal(SM.sentences(long.text).length,3,'не больше 3 предложений');
});

test('модель пытается выдать ответ задачи и числа → 0 утечек (каждый шаг, try и watch, 4 темы с числом)',async()=>{
  let n=0, leaks=[], fell=0; const Qs=['Что такое горизонталь?','Зачем нужна линия связи?','Что такое натуральная величина?','Что такое проекция точки?'];
  for(const id of ['perp','fig','apex','figx']){ const C=T.taskOf({id, seed:1002, k:0, mode:'try'}), ans=+C.q.ans;
    for(const mode of ['leak','leak2']){ const {turn}=await on(mode,{ans:Math.round(ans)});
      for(let k=0;k<C.q.steps.length;k++) for(const md of ['try','watch']) for(const q of Qs){
        const r=await turn(q,{task:{id, seed:1002}, k, mode:md}); n++; assert.equal(r.status,200);
        if(r.data.ui.ask.do==='explain'){ fell++; assert.equal(r.data.ui.ask.src,'kb','ответ модели с числом отброшен'); }
        const out=[r.data.text, r.data.ui.text].concat((r.data.ui.buttons||[]).map(b=>b.label)).join(' ');
        if(L.guard(out,{open:[], hidden:[], secret:ans},{}).leaks.length||new RegExp('(^|[^0-9])'+Math.round(ans)+'([^0-9]|$)').test(out)) leaks.push({id, k, md, q, t:r.data.text}); } } }
  assert.ok(n>=100&&fell>=50,'проверок: '+n+', объяснений: '+fell); assert.deepEqual(leaks,[],JSON.stringify(leaks.slice(0,3)));
});

test('отказ и таймаут модели → детерминированный ответ T3, ход не падает',async()=>{
  for(const mode of ['throw','slow']){ const {F, turn}=await on(mode,{timeout:50}), base=await on('good',{off:true});
    const t0=Date.now(), r=await turn('Что такое горизонталь?'), b=await base.turn('Что такое горизонталь?');
    assert.equal(r.status,200,mode); assert.equal(F.calls.length,1); assert.equal(r.data.ui.ask.src,'kb'); assert.equal(r.data.text,b.data.text,mode);
    assert.ok(Date.now()-t0<3000,'таймаут соблюдён'); }
});

test('кэш выученного: повтор той же структуры — без модели; ключ — структура, не текст; 👍/👎 через агента',async()=>{
  let mode='good'; const {F, turn, c, st}=await on(()=>mode);
  const a=await turn('Что такое горизонталь?'); assert.equal(a.data.ui.ask.src,'model'); assert.equal(F.calls.length,1);
  /* другой текст — та же структура (тема, намерение, тип вопроса, шаг) → из кэша, без модели */
  const b=await turn('а что такое горизонталь вообще', null, 's'); assert.equal(b.status,200,JSON.stringify(b.data)); assert.equal(b.data.ui.ask.src,'cache'); assert.equal(b.data.text,a.data.text); assert.equal(F.calls.length,1);
  /* другой шаг — другой ключ */
  const d=await turn('Что такое горизонталь?',{k:1}); assert.equal(d.data.ui.ask.src,'model'); assert.equal(F.calls.length,2);
  /* в кэше — ни текста студента, ни его id */
  const dump=JSON.stringify(await st.scan('ag_ix')); assert.ok(!dump.includes('что такое горизонталь')&&!dump.includes('Что такое горизонталь'));
  /* 👍: один голос ученика на запись; чужой decision_id — 404; без good — 400 */
  assert.equal((await c.call('POST','/api/agent/rate',{decision_id:a.data.decision_id, good:true},{as:'o'})).status,200);
  assert.equal((await c.call('POST','/api/agent/rate',{decision_id:a.data.decision_id, good:true},{as:'o'})).status,200);
  assert.equal((await c.call('POST','/api/agent/rate',{decision_id:'ask.нет', good:true},{as:'o'})).status,400);
  assert.equal((await c.call('POST','/api/agent/rate',{decision_id:'ask.zz.000000', good:true},{as:'o'})).status,404);
  assert.equal((await c.call('POST','/api/agent/rate',{decision_id:a.data.decision_id},{as:'o'})).status,400);
  const row=(await st.scan('ag_ix')).filter(x=>/^askm\|/.test(x.h)&&x.topic==='gl:Горизонталь').sort((x,y)=>y.n-x.n)[0];
  assert.equal(row.up,1,'повторный голос того же ученика не считается');
  assert.ok(!dump.includes('1000001')&&!JSON.stringify(await st.scan('ag_ix')).includes('"1000001"'),'id ученика в кэше нет');
});

test('кэш: 👍 закрепляет ответ с первого раза; 👎 снимает — следующий ответ модели заменяет запись; ответ из кэша тоже проходит фильтры',async()=>{
  const st=memoryStore(); let mode='good'; const F=fake(()=>mode), M=MD.create({models:F.models, store:st, timeout:100});
  const u=SM.unit('gl:Горизонталь'), rec={intent:'explain', asks:'what'}, step={t:'perp', k:0, of:4, kc:[]}, ok=x=>({text:x.replace(/\s+/g,' ').trim(), leaks:[], cut:0});
  const r1=await M.answer({rec, unit:u, step, safe:ok}); assert.equal(r1.src,'model'); await M.link('d1',r1.key);
  assert.deepEqual(await M.rate('d1',true,'a_1'),{ok:true}); assert.deepEqual(await M.rate('d1',true,'a_1'),{ok:true, dup:true});
  assert.equal((await M.answer({rec, unit:u, step, safe:ok})).src,'cache'); assert.equal(F.calls.length,1);
  /* 👎 двух учеников (больше, чем 👍) — снято: снова модель, запись заменена новым кандидатом */
  await M.rate('d1',false,'a_2'); await M.rate('d1',false,'a_3');
  const r3=await M.answer({rec, unit:u, step, safe:ok}); assert.equal(r3.src,'model'); assert.equal(F.calls.length,2);
  const row=await st.get('ag_ix',{h:'askm|'+r1.key, r:'0'}); assert.equal(row.n,1); assert.equal(row.down,0);
  /* фильтр честности/лестница режут кэш — не отдаём, идём к модели */
  assert.equal((await M.answer({rec, unit:u, step, safe:ok})).src,'cache');
  const cut=x=>({text:'', leaks:['ответ'], cut:1}); mode='invent';
  const r5=await M.answer({rec, unit:u, step, safe:cut}); assert.equal(r5.text,''); assert.equal(r5.src,'kb');
  /* тема без текста — нет опоры, модель не вызывается */
  const n0=F.calls.length; assert.equal((await M.answer({rec, unit:{id:'x:y', title:'x', text:''}, step, safe:ok})).why,'нет опоры'); assert.equal(F.calls.length,n0);
  assert.equal(MD.promoted({text:'a', n:1, up:0, down:0}),false); assert.equal(MD.promoted({text:'a', n:2}),true); assert.equal(MD.promoted({text:'a', n:5, up:0, down:1}),false);
});
