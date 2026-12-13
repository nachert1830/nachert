/* Мармелад-2, T5: память и персонализация ответа на вопрос (server/lib/agent/ask/memory.js, флаг AGENT_ASK_MEM).
   Персонализация из модели ученика (освоенный KC — опора, прошлая ошибка ядра — напоминание); сигналы вопросов — только при согласии,
   без текста; отзыв согласия и forget удаляют; 0 утечек ответа; фейковая модель (T4) получает профиль кодами, без текста студента.
   История ученика — синтетическая (исходы ядра пишутся напрямую в журнал); вопросы написаны для теста (не вопросы студентов). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {memoryStore}=require('../lib/store/memory');
const {club}=require('./helpers');
const ROUTE=require('../lib/agent/route'), FK=require('../lib/agent/runtime/fake'), L=require('../lib/agent/runtime/ladder');
const LR=require('../lib/agent/learner'), KG=require('../lib/agent/kg'), MEM=require('../lib/agent/ask/memory'), SM=require('../lib/agent/tools/smart');
const ASK=require('../lib/agent/ask'), BR=require('../lib/agent/bridge'), AS=require('../lib/agent/store'), X=require('../lib/agent/runtime/excerpt');
const T=require('../lib/rk3/tutor');
const DAY=864e5;

const frags=m=>[...m[1].content.matchAll(/^\[\d+\] (.*)$/gm)].map(x=>x[1]);
function fake(){ const calls=[]; return {calls, models:{reader:FK.reader(), planner:async m=>{ calls.push(m); const f=frags(m); return {content:'Смотри: '+f[0]+' '+(f[1]||''), rub:0}; }}}; }

async function on(o){ o=o||{}; const st=memoryStore(), F=fake();
  const cfg={on:true, ask:true, askMem:o.mem!==false, askModel:!!o.model, bridge:true, askTimeout:200, perHour:1e6, perDay:1e6, perAll:1e6};
  const c=club({store:st, agentModels:F.models, cfg:{agent:cfg}});
  await c.login('1000001','Владелец',{who:'o'}); const uid=String((await st.scan('users'))[0].id);
  const turn=(text,x)=>{ c.clock.t+=2000; return c.call('POST','/api/agent/turn',Object.assign({task:{id:'perp', seed:1001}, k:2, mode:'try', text},x||{}),{as:'o'}); };
  const consent=()=>c.call('POST','/api/agent/consent',{ver:BR.CONSENT.ver, scope:'behavior'},{as:'o'});
  const dump=async()=>{ let s=''; for(const t of AS.TABLES) s+=JSON.stringify(await st.scan(t)); return s; };
  return {st, c, F, uid, turn, consent, dump}; }

/* история ученика: «Проекция точки» освоена (успехи ядра много дней), на «Линии связи» — ошибки ядра с id ошибки шага */
async function history(st,sid,t0,o){ o=o||{}; const Lr=LR.create({store:st, now:()=>t0, qmatrix:KG.qmatrix, prerequisites:KG.kcPrerequisites, kcs:KG.kcs(), errorsOf:KG.errorsOf});
  let i=0; const ref=o.ref||'rk3:perp:plane.2', base=o.base||'concept:proekciya-tochki', weak=o.weak||'concept:liniya-svyazi', err=o.err||'error:rk3/plane.2/err';
  for(let d=20;d>=3;d--) await Lr.record({sid, ref, kc:[base], kind:'attempt', ok:1, prov:'kernel', check_id:'c'+(i++), t:t0-d*DAY});
  if(o.okWeak) await Lr.record({sid, ref, kc:[weak], kind:'attempt', ok:1, prov:'kernel', check_id:'c'+(i++), t:t0-10*DAY});
  for(let d=3;d>=2;d--) await Lr.record({sid, ref, kc:[weak], kind:'attempt', ok:0, err, prov:'kernel', check_id:'c'+(i++), t:t0-d*DAY}); }

const sent=t=>SM.sentences(t).filter(s=>s.trim()).length;

test('флаг AGENT_ASK_MEM по умолчанию выкл.; без AGENT_ASK не включается; при выкл. — ответ T4/T3, памяти нет',async()=>{
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1'}).askMem,false); assert.equal(ROUTE.fromEnv({AGENT_ASK_MEM:'1'}).askMem,false);
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_ASK_MEM:'1'}).askMem,true); assert.equal(MEM.enabled({}),false); assert.equal(MEM.enabled({AGENT_ASK:'1', AGENT_ASK_MEM:'on'}),true);
  const A=await on({mem:false}), B=await on({mem:false}); await history(A.st,A.uid,A.c.clock.t); await A.consent();
  for(const q of ['Что такое линия связи?','Не понимаю этот шаг']){ const a=await A.turn(q), b=await B.turn(q);
    assert.equal(a.status,200); assert.ok(!('me' in a.data.ui.ask),'ui.ask как в T4'); assert.equal(a.data.text,b.data.text,'история не влияет без флага: '+q);
    assert.ok(!/В прошлый раз|уже умеешь/.test(a.data.text)); }
  assert.equal((await A.st.scan('ag_ix')).filter(x=>/^amem\|/.test(x.h)).length,0);
});

test('персонализация: освоенный KC — опора объяснения, прошлая ошибка ядра напоминается; ≤ 3 предложений',async()=>{
  const {st, uid, turn, c}=await on(); await history(st,uid,c.clock.t);
  const r=await turn('Что такое линия связи?'); assert.equal(r.status,200); assert.equal(r.data.ui.ask.do,'explain');
  assert.match(r.data.text,/Опирайся на то, что ты уже умеешь: «Проекция точки»\./,'опора на освоенный KC');
  assert.match(r.data.text,/В прошлый раз здесь ты ошибся: провести «на глаз», не строя Γ/,'прошлая ошибка — название из графа по id ошибки (без заготовок «…′» и висячего «⟂», T6)');
  assert.ok(!/…|⟂ «/.test(r.data.text),r.data.text);
  assert.ok(sent(r.data.text)<=3,r.data.text); assert.deepEqual(r.data.ui.ask.me,{past:true, base:true, saved:false});
  /* «не понял шаг» — подсказка лестницы с напоминанием прошлой ошибки */
  /* T6: напоминание — не чаще раза на шаг за 10 мин: сразу снова — без него; через 10 мин — снова есть */
  const h0=await turn('Не понимаю этот шаг'); assert.equal(h0.data.ui.ask.do,'hint'); assert.ok(!/В прошлый раз/.test(h0.data.text),'повтор за 10 мин: '+h0.data.text);
  c.clock.t+=11*6e4;
  const h=await turn('Не понимаю этот шаг'); assert.equal(h.data.ui.ask.do,'hint'); assert.match(h.data.text,/^В прошлый раз здесь ты ошибся/);
  /* отказ на «дай ответ» и «не по курсу» — без персонализации */
  for(const q of ['Скажи ответ','Какая погода завтра в Москве?']){ const x=await turn(q); assert.ok(!/В прошлый раз|уже умеешь/.test(x.data.text),q); }
  /* новый ученик без истории — ответ как без флага */
  const A=await on(), B=await on({mem:false}); const a=await A.turn('Что такое линия связи?'), b=await B.turn('Что такое линия связи?');
  assert.equal(a.data.text,b.data.text); assert.deepEqual(a.data.ui.ask.me,{past:false, base:false, saved:false});
});

test('забытый навык: был успех, давно, сейчас слабый — «подзабыл, вспомни через освоенное»; строки — шаблоны с названиями графа',async()=>{
  const st=memoryStore(), t0=Date.parse('2026-11-01T10:00:00Z');
  await history(st,'u1',t0,{okWeak:true});
  const Lr=LR.create({store:st, now:()=>t0, qmatrix:KG.qmatrix, prerequisites:KG.kcPrerequisites, kcs:KG.kcs(), errorsOf:KG.errorsOf});
  const M=MEM.create({store:st, learner:Lr, kg:KG, now:()=>t0, consent:async()=>false});
  const F=X.facts(T.taskOf({id:'perp', seed:1001, k:2, mode:'try'}),2), me=await M.profile('u1',F);
  assert.equal(me.focus.id,'concept:liniya-svyazi'); assert.equal(me.forgot,true); assert.equal(me.base.id,'concept:proekciya-tochki'); assert.equal(me.past.err,'error:rk3/plane.2/err');
  const ln=MEM.lines(me,{do:'explain', intent:'explain'}); assert.equal(ln.length,2);
  assert.equal(ln[1],'«Линия связи» ты уже проходил, но подзабыл — вспомни через «Проекция точки»: это ты уже умеешь.');
  assert.deepEqual(MEM.lines(me,{do:'refuse', intent:'answer'}),[]); assert.deepEqual(MEM.lines(null,{do:'explain'}),[]);
  /* без согласия сигналы не читаются и не пишутся */
  assert.deepEqual(await M.note('u1',{kc:'concept:liniya-svyazi', intent:'lost', do:'hint', decision_id:'ask.a.1'}),{saved:false});
  assert.equal((await st.scan('ag_ix')).filter(x=>/^amem\|/.test(x.h)).length,0);
});

test('без согласия ничего не пишется; с согласием — только структура (без текста вопроса и ответа); «не понял» — сигнал незнания KC',async()=>{
  const {st, uid, turn, consent, dump}=await on();
  const Q=['Не понимаю этот шаг совсем','Что такое линия связи для моей тетради?','Абракадабра непонятная штука','Не понимаю этот шаг совсем'];
  const before=(await st.scan('ag_ix')).length;
  for(const q of Q){ const r=await turn(q); assert.equal(r.status,200); assert.equal(r.data.ui.ask.me.saved,false); }
  const ix=await st.scan('ag_ix');
  assert.equal(ix.filter(x=>/^amem\|/.test(x.h)).length,0,'память вопросов без согласия не пишется');
  assert.equal(ix.filter(x=>x.h==='ui|'+uid).length,0,'события шторки без согласия не пишутся');
  /* то же, что пишет ход без флага (учёт рантайма, сводка ходов) — и ничего сверх */
  const O=await on({mem:false}); for(const q of Q) await O.turn(q);
  const kinds=L0=>[...new Set(L0.map(x=>String(x.h).split('|')[0]))].sort();
  assert.deepEqual(kinds(ix),kinds(await O.st.scan('ag_ix')),'без согласия память не добавляет записей'); assert.ok(before>=0);
  /* согласие: те же вопросы — сигнал по KC */
  assert.equal((await consent()).status,200); const answers=[];
  for(const q of Q){ const r=await turn(q); assert.equal(r.data.ui.ask.me.saved,true,q); answers.push(r.data.text); }
  const rows=(await st.scan('ag_ix')).filter(x=>x.h==='amem|'+uid), k=rows.find(x=>x.r==='k|concept:liniya-svyazi');
  assert.ok(k,'строка KC шага: '+JSON.stringify(rows)); assert.ok(k.lost>=2,'lost '+k.lost); assert.ok(k.n>=3);
  for(const x of rows) for(const f of Object.keys(x)) assert.ok(['h','r','kc','n','lost','unk','clar','up','down','t','exp'].indexOf(f)>=0,'лишнее поле '+f);
  /* текст вопроса и ответа нигде не хранится (все таблицы агента) */
  const all=await dump(); for(const q of Q) assert.ok(!all.includes(q)&&!all.includes(q.slice(0,18)),'текст вопроса: '+q);
  for(const a of answers) for(const s of SM.sentences(a).map(x=>x.trim()).filter(x=>x.length>25)) assert.ok(!all.includes(s),'текст ответа: '+s);
  /* слабый сигнал: 2 × «не понял шаг» по KC → doubt ≥ 2 → планировщик считает навык слабым (если не освоен); освоение в модели ученика не двигается */
  const Lr=LR.create({store:st, now:()=>Date.now(), qmatrix:KG.qmatrix, prerequisites:KG.kcPrerequisites, kcs:KG.kcs(), errorsOf:KG.errorsOf});
  const M=MEM.create({store:st, learner:Lr, kg:KG, consent:async()=>true}), me=await M.profile(uid,X.facts(T.taskOf({id:'perp', seed:1001, k:2, mode:'try'}),2));
  assert.equal(me.kc,'concept:liniya-svyazi'); assert.ok(me.doubt>=2,'doubt '+me.doubt);
  const rec={intent:'explain', topic:'gl:Линия связи', kind:null, decision:'answer', conf:1, alts:[], points:[], asks:'what'};
  assert.equal(ASK.plan(rec,{p:0.6}).weak,false); assert.equal(ASK.plan(rec,{p:0.6, doubt:me.doubt}).weak,true);
  assert.equal(ASK.plan(rec,{p:0.9, doubt:9}).weak,false,'освоенный навык сигнал не перебивает');
  assert.equal(ASK.plan({...rec, intent:'lost'},{p:0.6, doubt:2}).act,'prerequisite','«не понял» при сигнале — основа');
  assert.equal((await st.scan('ag_ev')).filter(e=>e.sid===uid).length,0,'журнал освоения не тронут');
});

test('отзыв согласия и forget удаляют память вопросов',async()=>{
  const {st, uid, turn, consent, c}=await on(); await consent();
  await turn('Не понимаю этот шаг'); await turn('Что такое линия связи?');
  const n=()=>st.scan('ag_ix').then(L=>L.filter(x=>x.h==='amem|'+uid).length);
  assert.ok(await n()>0);
  assert.equal((await c.call('POST','/api/agent/consent/revoke',{},{as:'o'})).status,200); assert.equal(await n(),0,'отзыв удаляет');
  const r=await turn('Не понимаю этот шаг'); assert.equal(r.data.ui.ask.me.saved,false); assert.equal(await n(),0,'после отзыва не пишется');
  await consent(); await turn('Не понимаю этот шаг'); assert.ok(await n()>0);
  assert.equal((await c.call('POST','/api/agent/forget',{confirm:true},{as:'o'})).status,200); assert.equal(await n(),0,'forget удаляет');
  assert.ok(!JSON.stringify(await st.scan('ag_ix')).includes('amem|'+uid));
});

test('👍/👎 ответа модели — сигнал по KC (только при согласии); модель получает профиль кодами, без текста студента и ответа задачи',async()=>{
  const {st, uid, turn, consent, c, F}=await on({model:true}); await history(st,uid,c.clock.t);
  const Q='Объясни, пожалуйста, что такое линия связи';
  const a=await turn(Q); assert.equal(a.data.ui.ask.src,'model'); assert.match(a.data.text,/уже умеешь: «Проекция точки»/);
  assert.equal((await c.call('POST','/api/agent/rate',{decision_id:a.data.decision_id, good:false},{as:'o'})).status,200);
  assert.equal((await st.scan('ag_ix')).filter(x=>/^amem\|/.test(x.h)).length,0,'без согласия 👎 не пишется в память');
  await consent(); c.clock.t+=DAY; const b=await turn('Что такое линия связи?',{k:1});
  assert.equal((await c.call('POST','/api/agent/rate',{decision_id:b.data.decision_id, good:false},{as:'o'})).status,200);
  const row=(await st.scan('ag_ix')).find(x=>x.h==='amem|'+uid&&/^k\|/.test(x.r)&&x.down===1); assert.ok(row,'👎 — в строке KC');
  assert.equal((await st.scan('ag_ix')).filter(x=>x.h==='amem|'+uid&&/^d\|/.test(x.r)).length,0,'связь ответа с KC снята после оценки');
  /* запрос модели: me — коды и названия KC; текста студента и ответа задачи нет */
  const m=F.calls[0], all=JSON.stringify(m), q=JSON.parse(m[1].content.match(/^Разбор: (.*)$/m)[1]);
  assert.ok(q.me&&q.me.base.title==='Проекция точки'&&q.me.past.err==='error:rk3/plane.2/err',JSON.stringify(q.me));
  for(const f of Object.keys(q.me)) assert.ok(['weak','base','focus','forgot','past'].indexOf(f)>=0,f);
  assert.deepEqual(Object.keys(q.me.past),['err'],'ошибка — только код');
  for(const w of ['Объясни','пожалуйста','что такое линия']) assert.ok(!all.includes(w),'текст студента не уходит модели: '+w);
  const C=T.taskOf({id:'perp', seed:1001, k:2, mode:'try'}), ans=String(+C.q.ans);
  assert.ok(!new RegExp('(^|[^0-9.,])'+ans.replace('.','\\.')+'([^0-9]|$)').test(all),'ответа задачи в запросе нет');
});

test('ladder guard и фильтр честности с персонализацией — 0 утечек (каждый шаг, try и watch, 4 темы, история ошибок ядра)',async()=>{
  let n=0, pers=0; const leaks=[], Qs=['Что такое линия связи?','Не понимаю этот шаг','Что такое горизонталь?','Скажи ответ','Чему равна длина AB?','Покажи решение'];
  for(const id of ['perp','fig','apex','figx']){ const C=T.taskOf({id, seed:1002, k:0, mode:'try'}), ans=+C.q.ans;
    const {st, uid, turn, consent, c}=await on(); await consent();
    /* ошибки ядра на каждом шаге — с id ошибок графа этого шага (их названия могут содержать числа и обозначения) */
    for(let k=0;k<C.q.steps.length;k++){ const F=X.facts(C,k), e=(KG.errorsOf(F.ref)||[])[0], kc=F.kcs[0]; if(!e||!kc) continue;
      const pre=(F.kcs[1]||F.prerequisites[0]||{}).id||kc.id;
      await history(st,uid,c.clock.t-k*1000,{ref:F.ref, base:pre, weak:kc.id, err:e}); }
    for(let k=0;k<C.q.steps.length;k++) for(const md of ['try','watch']) for(const q of Qs){
      const r=await turn(q,{task:{id, seed:1002}, k, mode:md}); n++; assert.equal(r.status,200);
      if(/В прошлый раз|уже умеешь/.test(r.data.text)) pers++;
      const out=[r.data.text, r.data.ui.text].concat((r.data.ui.buttons||[]).map(b=>b.label)).join(' ');
      if(L.guard(out,{open:[], hidden:[], secret:ans},{}).leaks.length||new RegExp('(^|[^0-9])'+Math.round(ans)+'([^0-9]|$)').test(out)) leaks.push({id, k, md, q, t:r.data.text}); } }
  assert.ok(n>=150&&pers>=20,'проверок: '+n+', с персонализацией: '+pers); assert.deepEqual(leaks,[],JSON.stringify(leaks.slice(0,3)));
});
