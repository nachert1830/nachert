/* Мармелад-2: контракт интерфейса (ui/contract.js), слой признаков (features/), приём «По памяти» (ui/recall.js, policy/actions.js),
   приём событий шторки в /api/agent/ev и ответ ui в /api/agent/turn — за флагом AGENT_V2. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {memoryStore}=require('../lib/store/memory');
const {club}=require('./helpers');
const U=require('../lib/agent/ui/contract'), RC=require('../lib/agent/ui/recall'), FE=require('../lib/agent/features');
const A=require('../lib/agent/policy/actions'), POL=require('../lib/agent/policy'), EV=require('../lib/agent/learner/events');
const X=require('../lib/agent/experience'), FK=require('../lib/agent/runtime/fake'), RT=require('../lib/agent/runtime'), LR=require('../lib/agent/learner'), KG=require('../lib/agent/kg');
const T=require('../lib/rk3/tutor');
const DAY=864e5, MIN=6e4, SEC=1e3;
const base={t:'perp', seed:1001, k:2};
const ev=(o)=>Object.assign({},base,o);

test('контракт: состояния, переходы, 4 момента, подписи всех приёмов', ()=>{
  assert.deepEqual(U.STATES,['closed','offer','open','full','recall']);
  assert.deepEqual(U.MOMENTS,['error','stuck','leave','predict']);
  U.STATES.forEach(s=>U.TRANS[s].forEach(n=>assert.ok(U.STATES.includes(n),s+'→'+n)));
  assert.ok(!U.TRANS.closed.includes('recall'),'«По памяти» — только из открытой шторки');
  A.ids().filter(id=>id!=='none').forEach(id=>assert.ok(U.LABELS[id],'подпись '+id));
  U.MOMENTS.forEach(m=>{ assert.ok(U.OFFER_TEXT[m].length<=60,'строка короткая: '+m); assert.ok(A.get(U.OFFER_ACT[m])); });
});

test('контракт: события UI → сервер — проверка полей, лишнее выбрасывается, a = show | go | no как у лаборатории', ()=>{
  assert.deepEqual(U.clean(ev({e:'ag_open', src:'self', x:1, name:'Пётр'})),{e:'ag_open', t:'perp', seed:1001, k:2, src:'self'});
  assert.deepEqual(U.clean(ev({e:'ag_offer', a:'no', mo:'stuck', did:'main-1-a'})),{e:'ag_offer', t:'perp', seed:1001, k:2, a:'no', mo:'stuck', did:'main-1-a'});
  assert.equal(U.clean(ev({e:'ag_offer', a:'off', mo:'stuck'})),null,'off — не из контракта шторки');
  assert.equal(U.clean(ev({e:'ag_offer', a:'go', mo:'bored'})),null);
  assert.equal(U.clean(ev({e:'ag_act', act:'hint_full', a:'go'})).act,'hint_full');
  assert.equal(U.clean(ev({e:'ag_act', act:'give_answer', a:'go'})),null,'приём — только из реестра');
  assert.equal(U.clean(ev({e:'ag_act', act:'none', a:'go'})),null);
  assert.equal(U.clean(ev({e:'ag_conf', c:4})),null); assert.equal(U.clean(ev({e:'ag_conf', c:3})).c,3);
  assert.equal(U.clean(ev({e:'ag_recall', pick:'d'})),null); assert.equal(U.clean(ev({e:'ag_recall', pick:'b', ms:1200})).pick,'b');
  assert.equal(U.clean(ev({e:'ag_vis', why:'try', ms:-1})),null); assert.equal(U.clean(ev({e:'ag_vis', why:'try', ms:9e9})),null);
  assert.equal(U.clean(ev({e:'ag_vis', why:'try', ms:12345.6})).ms,12346);
  assert.equal(U.clean(ev({e:'ag_close'})),null,'обязательное ms');
  assert.equal(U.clean(ev({e:'ag_step', from:3})).from,3);
  assert.equal(U.clean(ev({e:'ag_turn', act:'hint_full'})),null,'серверные события клиент не пишет');
  assert.equal(U.clean(ev({e:'ag_rc', ok:1})),null);
  assert.equal(U.clean({e:'ag_open', src:'self', t:'<b>', seed:1, k:0}),null);
  assert.equal(U.clean({e:'ag_open', src:'self', t:'perp', seed:1.5, k:0}),null);
  assert.equal(U.clean({e:'ag_open', src:'self', t:'perp', seed:1, k:41}),null);
  assert.equal(U.clean(null),null); assert.equal(U.clean([1]),null);
  /* каждое событие из таблицы проходит с минимальным набором полей */
  assert.deepEqual(U.clean(ev({e:'ag_pos', from:'half', to:'full', ms:4000, att:0})),{e:'ag_pos', t:'perp', seed:1001, k:2, from:'half', to:'full', ms:4000, att:0});
  assert.equal(U.clean(ev({e:'ag_pos', from:'half', to:'half'})),null); assert.equal(U.clean(ev({e:'ag_pos', from:'half', to:'max'})),null);
  assert.equal(U.clean(ev({e:'ag_rul', w:'check'})).w,'check'); assert.equal(U.clean(ev({e:'ag_rul', w:'block'})),null);
  const MIN_OK={ag_pos:{from:'closed', to:'half'}, ag_rul:{w:'3d'}, ag_open:{src:'offer'}, ag_close:{ms:0}, ag_offer:{a:'show', mo:'predict'}, ag_act:{act:'predict', a:'no'}, ag_conf:{c:1}, ag_recall:{pick:'a'}, ag_vis:{ms:1, why:'hide'}, ag_idle:{ms:150000}, ag_step:{from:0}};
  assert.deepEqual(Object.keys(MIN_OK).sort(),U.CLIENT.slice().sort());
  for(const [e,f] of Object.entries(MIN_OK)) assert.ok(U.clean(ev(Object.assign({e},f))),e);
});

test('контракт: ответ агента → UI (кнопки по вероятности, recall с blur и вариантами, предложение или тишина)', ()=>{
  const d={decision_id:'m-1', action:'hint_idea', candidates:[{action:'none',p:0.3},{action:'hint_idea',p:0.4},{action:'attempt',p:0.2},{action:'predict',p:0.05},{action:'find_error',p:0.03},{action:'self_explain_menu',p:0.01},{action:'recall',p:0.01}]};
  const r=U.reply({decision:d, text:'Идея: …'});
  assert.equal(r.state,'open'); assert.equal(r.pos,'half','агент сам — не больше чем наполовину'); assert.equal(r.offer,null);
  assert.ok(!U.STATES.filter(x=>x!=='full').includes('full')&&U.reply({decision:d, text:'x', full:true}).state==='open','full сервер не отдаёт');
  assert.deepEqual(U.reply({decision:d, text:'Через A″ к O′; AB не трогай', hl:U.marks('Через A″ к O′; AB не трогай',['A″','O′','B','C'])}).hl,['A″','O′']); assert.equal(r.blur,null); assert.equal(r.silent,false);
  assert.deepEqual(r.buttons.map(b=>b.act),['hint_idea','attempt','predict','recall'],'≤ 4 кнопки, «По памяти» — если допустим');
  assert.ok(r.buttons.every(b=>b.label&&typeof b.bits==='number'));
  const q={q:'?', options:[{id:'a',text:'x'},{id:'b',text:'y'},{id:'c',text:'z'}]};
  const rr=U.reply({decision:Object.assign({},d,{action:'recall'}), text:'По памяти…', recall:q});
  assert.equal(rr.state,'recall'); assert.deepEqual(rr.blur,{ms:U.BLUR.ms}); assert.deepEqual(rr.recall,q); assert.ok(!rr.buttons.some(b=>b.act==='recall'));
  assert.equal(U.blurMs(100),U.BLUR.min); assert.equal(U.blurMs(1e6),U.BLUR.max);
  assert.deepEqual(U.say({mo:'stuck'}),{state:'offer', silent:false, offer:{mo:'stuck', text:U.OFFER_TEXT.stuck, act:'hint_idea'}});
  const s=U.say({mo:null, why:'смахивает'}); assert.equal(s.silent,true); assert.equal(s.state,null); assert.equal(s.why,'смахивает');
});

test('«По памяти»: вопрос из задачи ядра, ответ сверяет сервер, наружу без ответа; шаг 0 — недоступно', ()=>{
  const C=T.taskOf({id:'perp', seed:1001, k:0, mode:'try'});
  assert.equal(RC.question(C,0),null,'на шаге 0 на чертеже ещё нечего вспоминать');
  const q=RC.question(C,2); assert.ok(q); assert.equal(q.options.length,3);
  assert.equal(q.options.find(o=>o.id===q.answer).text,RC.title(C.q.steps[1]),'верно — построенное на прошлом шаге');
  assert.deepEqual(RC.question(C,2),q,'детерминированно: сервер пересобирает при проверке');
  assert.equal(RC.check(C,2,q.answer).ok,true); assert.equal(RC.check(C,2,['a','b','c'].find(x=>x!==q.answer)).ok,false);
  assert.ok(!('answer' in RC.pub(q)));
});

/* ── маски политики ── */
const ctx0={mode:'coach', attempted:true, allowed_depth:3, level:'high', kc:'k', p_mastery:0.75, kc_n:5};
test('маска «По памяти»: только с признаками; разрешён почти освоившему / через сутки / самоуверенному; запрещён новичку, буксующему, уставшему, уходящему, во время подсказки', ()=>{
  assert.equal(A.why('recall',ctx0),'нет признаков','без слоя признаков приёма нет — прежнее поведение');
  const f=o=>Object.assign({},ctx0,{feat:1, struggle:'progress'},o);
  assert.equal(A.why('recall',f()),null); assert.equal(A.get('recall').bits,0);
  assert.equal(A.why('recall',f({p_mastery:0.5})),'не пора');
  assert.equal(A.why('recall',f({p_mastery:0.5, gap_days:1.2})),null,'повторение через ≥ 1 сутки');
  assert.equal(A.why('recall',f({p_mastery:0.5, over:0.2})),null,'самоуверен по калибровке');
  assert.equal(A.why('recall',f({kc_n:1})),'новичок'); assert.equal(A.why('recall',f({p_mastery:0.3, gap_days:3})),'новичок');
  assert.equal(A.why('recall',f({struggle:'stuck'})),'буксует'); assert.equal(A.why('recall',f({struggle:'leaving'})),'уходит');
  assert.equal(A.why('recall',f({fatigue:true})),'устал'); assert.equal(A.why('recall',f({hint_open:true})),'идёт подсказка');
  assert.equal(A.why('recall',f({gaming:true})),'прокликивает'); assert.equal(A.why('recall',f({recall_q:false})),'нет вопроса');
});

test('маски по признакам: прокликивает — без дорогих подсказок; буксует — не та же подсказка; уходит/устал — без длинных приёмов', ()=>{
  const f=o=>Object.assign({},ctx0,{feat:1, struggle:'progress'},o);
  const ok0=A.allowed(f()); ['hint_short','hint_full','worked_example','faded_example'].forEach(a=>assert.ok(ok0.includes(a),a));
  const g=A.allowed(f({gaming:true})); ['hint_short','hint_full','worked_example','faded_example'].forEach(a=>assert.ok(!g.includes(a),a)); assert.ok(g.includes('hint_idea'));
  assert.equal(A.why('hint_short',f({gaming:true, mode:'explain'})),null,'в «Смотрю» разбор — сам режим');
  assert.equal(A.why('hint_idea',f({struggle:'stuck', last_action:'hint_idea'})),'буксует: та же подсказка');
  assert.equal(A.why('hint_short',f({struggle:'stuck', last_action:'hint_idea'})),null);
  const L=A.allowed(f({struggle:'leaving'})); ['worked_example','self_explain_menu','find_error'].forEach(a=>assert.ok(!L.includes(a),a)); assert.ok(L.includes('attempt')&&L.includes('hint_idea'));
  assert.equal(A.why('find_error',f({fatigue:true})),'устал');
  /* без признаков — ничего из этого не действует */
  assert.deepEqual(A.allowed(Object.assign({},ctx0,{gaming:true, struggle:'leaving'})),A.allowed(ctx0).filter(a=>a!=='recall'));
});

test('политика: признаки — в контексте журнала решений; кнопка студента — by student, награда не учит ни ячейки, ни ρ', async()=>{
  const s=memoryStore(); let now=Date.UTC(2026,10,1); const pol=POL.createPolicy({store:s, now:()=>now});
  const d=await pol.decide(Object.assign({},ctx0,{feat:1, struggle:'stuck', gaming:true, forced:'predict'}));
  assert.equal(d.action,'predict'); assert.equal(d.by,'student');
  const rec=await s.get('ag_dec',d.decision_id); assert.equal(rec.by,'student'); assert.equal(rec.ctx.struggle,'stuck'); assert.equal(rec.ctx.gaming,true);
  const cells0=JSON.stringify(await s.scan('ag_cell')), st0=JSON.stringify(await pol.state());
  const r=await pol.reward(d.decision_id,1); assert.equal(r.student,true);
  assert.equal(JSON.stringify(await s.scan('ag_cell')),cells0); assert.equal(JSON.stringify(await pol.state()),st0);
  /* недопустимую кнопку политика не выполняет */
  const d2=await pol.decide(Object.assign({},ctx0,{feat:1, gaming:true, forced:'hint_full'})); assert.notEqual(d2.action,'hint_full'); assert.equal(d2.by,'policy');
  /* ячейка: буксование и прокликивание — только на частном уровне, «продвигается» — прежний ключ */
  const TS=POL.ts; assert.equal(TS.cellId('attempt',3,{mode:'coach', struggle:'progress'}),TS.cellId('attempt',3,{mode:'coach'}));
  assert.match(TS.cellId('attempt',3,{mode:'coach', struggle:'stuck', gaming:true}),/\|sg:stuck\|gm$/);
  assert.equal(TS.cellId('attempt',2,{mode:'coach', struggle:'stuck'}),TS.cellId('attempt',2,{mode:'coach'}));
});

/* ── признаки ── */
const REF='rk3:perp:x', KC=['kc:a'], cur={pos:'perp:1001:2', ref:REF, kcs:KC};
const att=(t,ok,o)=>Object.assign({sid:'u', ref:REF, kc:KC, kind:'attempt', ok:ok?1:0, assist:0, t, prov:'kernel', check_id:'c'+t},o||{});
const T0=Date.UTC(2026,11,1,10);
const ui=(e,at,o)=>Object.assign({e, at, pos:cur.pos, ref:REF},o||{});

test('признаки: буксует по Beck & Gong — 3 одинаковые ошибки или 10 возможностей без 3 верных подряд; 3 подряд — сброс', ()=>{
  const same=[att(T0,0,{err:'e1'}),att(T0+MIN,0,{err:'e1'}),att(T0+2*MIN,0,{err:'e1'})];
  const F=FE.compute({ev:same, ui:[], now:T0+3*MIN, cur}); assert.equal(F.stuck.on,true); assert.equal(F.stuck.same,3); assert.equal(F.struggle,'stuck');
  const mix=[]; for(let i=0;i<10;i++) mix.push(att(T0+i*MIN,i%3===0,{err:i%3?'e'+i:undefined}));
  const G=FE.compute({ev:mix, ui:[], now:T0+11*MIN, cur}); assert.equal(G.stuck.opp,10); assert.equal(G.stuck.on,true);
  const ok3=mix.slice(0,7).concat([att(T0+20*MIN,1),att(T0+21*MIN,1),att(T0+22*MIN,1)]);
  const H=FE.compute({ev:ok3, ui:[], now:T0+23*MIN, cur}); assert.equal(H.stuck.on,false); assert.equal(H.stuck.mastered,true);
  /* окно 14 суток: старые неудачи не считаются */
  const I=FE.compute({ev:same, ui:[], now:T0+15*DAY, cur}); assert.equal(I.stuck.on,false);
  /* ответы «По памяти» (rc) — не возможности */
  const J=FE.compute({ev:same.map(e=>Object.assign({},e,{rc:1, kind:'predict'})), ui:[], now:T0+3*MIN, cur}); assert.equal(J.stuck.on,false);
});

test('признаки: уходит — простой ≥ 150 с / 2 шага назад / 2 скрытия за 5 мин без попытки после; темп — только видимая вкладка', ()=>{
  const now=T0+10*MIN;
  assert.equal(FE.compute({ev:[], ui:[ui('ag_idle',now-MIN,{ms:160e3})], now, cur}).struggle,'leaving');
  assert.equal(FE.compute({ev:[], ui:[ui('ag_idle',now-MIN,{ms:100e3})], now, cur}).struggle,'progress');
  assert.equal(FE.compute({ev:[], ui:[ui('ag_idle',now-6*MIN,{ms:160e3})], now, cur}).struggle,'progress','окно 5 мин');
  assert.equal(FE.compute({ev:[att(now-30*SEC,0)], ui:[ui('ag_idle',now-MIN,{ms:160e3})], now, cur}).leaving.on,false,'после сигнала была попытка');
  assert.equal(FE.compute({ev:[], ui:[ui('ag_step',now-MIN,{k:1, from:2}),ui('ag_step',now-50*SEC,{k:0, from:1})], now, cur}).struggle,'leaving');
  assert.equal(FE.compute({ev:[], ui:[ui('ag_vis',now-MIN,{why:'hide', ms:5000}),ui('ag_vis',now-30*SEC,{why:'hide', ms:5000})], now, cur}).struggle,'leaving');
  /* темп: z = ln(сек) − медиана; видимое время — сумма ag_vis позиции */
  const F=FE.compute({ev:[], ui:[ui('ag_vis',now-MIN,{why:'hide', ms:30e3}),ui('ag_vis',now-SEC,{why:'try', ms:30e3})], now, cur, pace:{med:Math.log(60)}});
  assert.equal(F.pace.sec,60); assert.equal(F.pace.z,0);
});

test('признаки: прокликивание (быстрая ошибка, подсказки подряд < 5 с, манипуляция), калибровка, отклик, упорство, усталость', ()=>{
  const now=T0+5*MIN, p10=Math.log(8);
  const fast=[att(now-2*MIN,0),att(now-MIN,0)], tries=[ui('ag_vis',now-2*MIN,{why:'try', ms:2000}),ui('ag_vis',now-MIN,{why:'try', ms:3000})];
  const G=FE.compute({ev:fast, ui:tries, now, cur, pace:{p10}}); assert.equal(G.gaming.fast,2); assert.equal(G.gaming.on,true);
  const slow=tries.map(u=>Object.assign({},u,{ms:40e3})); assert.equal(FE.compute({ev:fast, ui:slow, now, cur, pace:{p10}}).gaming.on,false);
  const burst=[ui('ag_act',now-10*SEC,{act:'hint_idea', a:'go'}),ui('ag_turn',now-7*SEC,{act:'hint_short'})];
  assert.equal(FE.compute({ev:[], ui:burst, now, cur}).gaming.burst,1);
  assert.equal(FE.compute({ev:[], ui:[ui('ag_turn',now-MIN,{act:'none', manip:1})], now, cur}).gaming.on,true);
  /* калибровка: уверен (3) и неверно — самоуверенность */
  const cal=[0,1,2,3,4].map(i=>att(T0-i*DAY,i===0,{conf:3}));
  const C=FE.compute({ev:cal, ui:[], now, cur}); assert.equal(C.calib.n,5); assert.ok(C.calib.over>0.6&&C.calib.brier>0.5);
  assert.equal(FE.compute({ev:cal.slice(0,4), ui:[], now, cur}).calib.over,null,'n < 5 — нет оценки');
  /* отклик на приём: доля go */
  const R=FE.compute({ev:[], ui:[ui('ag_offer',now-DAY,{a:'go', mo:'stuck'}),ui('ag_offer',now-DAY,{a:'no', mo:'predict'}),ui('ag_act',now-DAY,{a:'no', act:'recall'}),ui('ag_offer',now-DAY,{a:'show', mo:'leave'})], now, cur});
  assert.equal(R.response.n,3); assert.equal(R.response.rate,0.333); assert.equal(R.response.by['offer:stuck'].go,1);
  /* упорство: после ошибки — снова попытка без подсказки */
  const P=FE.compute({ev:[att(now-4*MIN,0),att(now-3*MIN,1),att(now-2*MIN,0)], ui:[], now, cur}); assert.equal(P.persist.n,2); assert.equal(P.persist.rate,0.5);
  /* усталость: ≥ 40 мин видимого времени в сессии (разрыв ≥ 30 мин — новая) */
  const long=[]; for(let i=0;i<9;i++) long.push(ui('ag_vis',now-i*5*MIN,{why:'leave', ms:5*MIN}));
  assert.equal(FE.compute({ev:[], ui:long, now, cur}).fatigue.on,true);
  const gap=long.slice(0,4).concat(long.slice(4).map(u=>Object.assign({},u,{at:u.at-2*36e5})));
  assert.equal(FE.compute({ev:[], ui:gap, now, cur}).fatigue.on,false);
  /* положение шторки: развернул на экран дважды — «хочет подробно» (контекст, не маска) */
  const S=FE.compute({ev:[], ui:[ui('ag_pos',now-DAY,{from:'half', to:'full', att:1}),ui('ag_pos',now-MIN,{from:'half', to:'full', att:0})], now, cur});
  assert.equal(S.size.pref,'detail'); assert.equal(FE.ctxOf(S).pref,'detail');
  assert.equal(FE.compute({ev:[], ui:[ui('ag_pos',now-DAY,{from:'half', to:'closed', att:0}),ui('ag_pos',now-MIN,{from:'half', to:'closed', att:0})], now, cur}).size.pref,'self');
  /* «Проверить» после простоя — вернулся к делу */
  assert.equal(FE.compute({ev:[], ui:[ui('ag_idle',now-MIN,{ms:200e3}),ui('ag_rul',now-30*SEC,{w:'check'})], now, cur}).leaving.on,false);
  /* срок жизни 30 суток */
  assert.equal(FE.compute({ev:cal, ui:[], now:T0+40*DAY, cur}).calib.n,0);
});

test('предложение: 4 момента по признакам, иначе тишина; одно на шаг; после двух «смахнул» — тишина', ()=>{
  const now=T0+10*MIN, F=(ev,u)=>FE.compute({ev, ui:u, now, cur});
  const of=(ev,u,o)=>FE.offer(F(ev,u),Object.assign({sid:'u', pos:cur.pos, ui:u, now},o||{}));
  assert.equal(of([att(now-MIN,0,{err:'e1'})],[]).mo,'error');
  assert.equal(of([0,1,2].map(i=>att(now-(i+1)*MIN,0,{err:'e1'})),[]).mo,'stuck');
  assert.equal(of([],[ui('ag_idle',now-MIN,{ms:200e3})]).mo,'leave');
  assert.equal(of([att(now-MIN,0,{err:'e1'})],[],{state:'open'}).mo,null,'шторка открыта — молчим');
  assert.equal(of([att(now-MIN,0,{err:'e1'})],[ui('ag_offer',now-2*MIN,{a:'show', mo:'error'})]).mo,null,'уже предлагал на шаге');
  const no2=[ui('ag_offer',now-2*MIN,{a:'no', mo:'predict', pos:'x:1:0'}),ui('ag_offer',now-MIN,{a:'no', mo:'predict', pos:'x:1:1'})];
  assert.equal(of([att(now-MIN,0,{err:'e1'})],no2).why,'смахивает');
  assert.equal(of([att(now-10*MIN,1)],[]).mo,null,'продвигается — молчим');
  /* ошибка при прокликивании — не предлагаем (подсказку он просто прокликает) */
  const gm=[ui('ag_turn',now-MIN,{act:'none', manip:1, pos:'y:1:1'})];
  assert.equal(of([att(now-30*SEC,0,{err:'e1'})],gm).mo,null);
  /* «Предскажи» — детерминированно у части шагов в начале */
  let n=0; for(let i=0;i<400;i++){ const pos='perp:'+i+':1', c2=Object.assign({},cur,{pos}), r=FE.offer(FE.compute({ev:[], ui:[], now, cur:c2}),{sid:'u', pos, ui:[], now}); if(r.mo==='predict') n++; }
  assert.ok(n>60&&n<140,'около 25 %: '+n);
});

test('признаки в хранилище: события по ученику, гистограмма темпа шага у всех, срок жизни', async()=>{
  const s=memoryStore(); let now=T0; const fs=FE.create({store:s, now:()=>now});
  for(let i=0;i<30;i++) await fs.record('u'+i,{e:'ag_vis', why:'try', ms:(20+i)*SEC, t:'perp', seed:1001, k:2},{ref:REF});
  await fs.record('u0',{e:'ag_vis', why:'try', ms:999*SEC, t:'perp', seed:1001, k:2},{ref:REF});   /* вторая попытка — не время до первой */
  const pc=await fs.pace(REF); assert.equal(pc.n,30); assert.ok(Math.abs(Math.exp(pc.med)-34)<6,'медиана ≈ 34 с: '+Math.exp(pc.med));
  assert.ok(pc.p10<pc.med);
  const r=await fs.of('u0',cur,[]); assert.equal(r.ui.length,2); assert.ok(r.F.pace);
  now+=31*DAY; assert.equal((await fs.list('u0')).length,0); assert.equal(await fs.prune('u0'),2);
});

test('награда честная: признаки и ответы «По памяти» в неё не входят', ()=>{
  const d={id:'d1', ts:T0, ctx:{kc:'kc:a', struggle:'stuck', gaming:true}}, l={id:'d1', sid:'u', ref:REF, kc:KC};
  const rc=att(T0+2*DAY,1,{kind:'predict', rc:1, sp:1});
  assert.ok(EV.measured(EV.validate(rc))&&!EV.measuredServer(EV.validate(rc)),'модель ученика учится, награда — нет');
  assert.equal(X.reward.judge(d,l,[rc],{}).skip,true);
  const real=att(T0+2*DAY,1);
  const a=X.reward.judge(d,l,[real],{}), b=X.reward.judge(Object.assign({},d,{ctx:{kc:'kc:a'}}),l,[real],{});
  assert.deepEqual(a,b,'контекст поведения не меняет награду');
  /* ответ по памяти двигает θ_spatial */
  const S=LR.fold([EV.validate(Object.assign({},rc,{ok:1}))]); assert.ok(S.theta_spatial>0);
});

/* ── сквозной: маршрут за флагом ── */
const models=()=>({reader:FK.reader(), planner:FK.planner()});
test('маршрут: /api/agent/ev принимает события шторки и сверяет «По памяти»; at → предложение или тишина; /turn → ui, кнопка приёма', async()=>{
  const st=memoryStore(); const c=club({store:st, agentModels:models(), cfg:{agent:{on:true}}});
  await c.login('1000001','Владелец',{who:'o'}); const uid=(await st.scan('users'))[0].id;
  /* поведение по ученику хранится только при согласии (bridge consent, scope behavior); без него — agent-memory.test.js */
  await require('../lib/agent/bridge').create({store:st}).consent(String(uid),{ver:require('../lib/agent/bridge').CONSENT.ver, scope:'behavior'});
  const C=T.taskOf({id:'perp', seed:1001, k:0, mode:'try'}), q=RC.question(C,2);
  /* ответ «По памяти» без хода recall — не принимается (перебор) */
  const r0=await c.call('POST','/api/agent/ev',{ev:[ev({e:'ag_recall', pick:q.answer})]},{as:'o'}); assert.equal(r0.data.n,0);
  const fs=FE.create({store:st, now:()=>Date.parse('2026-10-17T10:00:00Z')}); await fs.record(uid,{e:'ag_turn', t:'perp', seed:1001, k:2, act:'recall', by:'policy'},{at:Date.parse('2026-10-17T09:59:00Z')});
  const r=await c.call('POST','/api/agent/ev',{ev:[ev({e:'ag_open', src:'self'}),ev({e:'ag_offer', a:'zzz', mo:'stuck'}),ev({e:'ag_recall', pick:q.answer, ms:900}),
    ev({e:'ag_recall', pick:'a'}),ev({e:'ag_turn', act:'hint_full'}),{e:'res',t:'perp',ok:true,h:0,src:1,c:3}]},{as:'o'});
  assert.equal(r.status,200); assert.equal(r.data.n,3,JSON.stringify(r.data)); assert.ok(!('ui' in r.data),'без at — ответ прежний');
  const evs=await st.query('ag_ev',uid), rc=evs.filter(e=>e.rc);
  assert.equal(rc.length,1,'один ответ на один ход «По памяти»');
  assert.ok(rc[0].ok===1&&rc[0].sp===1&&rc[0].prov==='kernel'&&rc[0].kind==='predict','ответ «По памяти» сверен сервером');
  assert.ok(evs.find(e=>!e.rc&&e.conf===3),'уверенность попала в исход');
  const L=(await st.query('ag_ix','ui|'+uid)).map(u=>u.e).sort(); assert.deepEqual(L,['ag_open','ag_rc','ag_turn']);
  /* тишина и предложение */
  const s1=await c.call('POST','/api/agent/ev',{ev:[], at:{t:'perp', seed:1001, k:2, state:'closed'}},{as:'o'}); assert.equal(s1.status,200); assert.ok(s1.data.ui);
  const idle=await c.call('POST','/api/agent/ev',{ev:[ev({e:'ag_idle', ms:200e3, k:3})], at:{t:'perp', seed:1001, k:3}},{as:'o'});
  assert.deepEqual(idle.data.ui.offer&&idle.data.ui.offer.mo,'leave',JSON.stringify(idle.data));
  const again=await c.call('POST','/api/agent/ev',{ev:[], at:{t:'perp', seed:1001, k:3}},{as:'o'}); assert.equal(again.data.ui.silent,true,'одно предложение на шаг');
  /* ход: ui с кнопками; нажатая кнопка без текста */
  const t1=await c.call('POST','/api/agent/turn',{task:{id:'perp', seed:1001}, k:2, mode:'try', text:'Как начать?'},{as:'o'});
  assert.equal(t1.status,200); assert.ok(['open','recall'].includes(t1.data.ui.state)); assert.ok(Array.isArray(t1.data.ui.buttons)&&t1.data.ui.buttons.length);
  assert.ok(!/answer/.test(JSON.stringify(t1.data.ui.recall||{})),'ответ «По памяти» наружу не уходит');
  const t2=await c.call('POST','/api/agent/turn',{task:{id:'perp', seed:1001}, k:2, mode:'try', act:'predict'},{as:'o'});
  assert.equal(t2.status,200); assert.equal(t2.data.action,'predict');
  assert.equal((await c.call('POST','/api/agent/turn',{task:{id:'perp', seed:1001}, k:2, act:'give_answer'},{as:'o'})).status,400);
  /* серверное ag_turn записано (последний приём шага, манипуляция) */
  assert.ok((await st.query('ag_ix','ui|'+uid)).some(u=>u.e==='ag_turn'&&u.act==='predict'&&u.by==='student'));
});

test('рантайм: признаки доходят до политики (маска прокликивания), без признаков — прежнее поведение', async()=>{
  const s=memoryStore(); let now=T0; const learner=LR.create({store:s, now:()=>now, qmatrix:KG.qmatrix, prerequisites:KG.kcPrerequisites, errorsOf:KG.errorsOf});
  const feats=FE.create({store:s, now:()=>now});
  const rt=RT.create({env:{}, route:'template', models:{reader:FK.reader('rules'), planner:FK.planner('tools')}, learner, experience:{store:s}, policy:{store:s, now:()=>now}, now:()=>now, features:feats});
  await feats.record('u',{e:'ag_turn', t:'perp', seed:1001, k:2, act:'none', manip:1},{at:now-MIN});
  const o=await rt.turn({task:{id:'perp', seed:1001, k:2, mode:'try'}, text:'Не выходит, дай подсказку', sid:'u', attempted:true});
  assert.equal(o.trace.features.gaming,true);
  const dec=await s.get('ag_dec',o.trace.decision.decision_id); assert.equal(dec.ctx.gaming,true);
  assert.ok(!dec.cands.some(c=>['hint_short','hint_full','faded_example','worked_example'].includes(c.action)),'дорогие подсказки отсечены');
  assert.ok(o.ui&&o.ui.buttons.every(b=>b.bits<2));
  const rt0=RT.create({env:{}, route:'template', models:{reader:FK.reader('rules'), planner:FK.planner('tools')}, learner, experience:{store:s}, policy:{store:s, now:()=>now}, now:()=>now});
  const o0=await rt0.turn({task:{id:'perp', seed:1001, k:2, mode:'try'}, text:'Не выходит, дай подсказку', sid:'u', attempted:true});
  assert.equal(o0.trace.features,undefined); assert.equal((await s.get('ag_dec',o0.trace.decision.decision_id)).ctx.feat,undefined);
});
