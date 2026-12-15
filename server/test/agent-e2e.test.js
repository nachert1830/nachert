/* Мармелад-2: сквозная проверка агента как одной системы (B21).
   1. Цепочка: события шторки (docs/agent/UI-CONTRACT.md) → /api/agent/ev и /api/agent/turn (route.js) → признаки → ученик (снимки) → политика
      (маски, Thompson, propensity) → рантайм (CaMeL, фейковые модели, лестница, фильтр честности) → ui → опыт (честная награда ≥ 1 суток) → OPE;
      согласие моста, право на забвение, чёрный ящик без текста, чек-лист флагов, флаги по умолчанию = без агента.
   2. Синтетический прогон через настоящий HTTP-сервер (agent-e2e-harness.js): студенты × дни — без 5xx, без утечки ответа, без нарушения CaMeL.
      По умолчанию — 200 студентов × 14 дней (≈ 11 тыс. запросов); AGENT_E2E_QUICK=1 — малый прогон.
   Замер задержек и памяти (п. 3) — tools/agent/e2e-load.js; итог — docs/agent/READINESS.md. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {memoryStore}=require('../lib/store/memory');
const {club}=require('./helpers');
const E=require('./agent-e2e-harness');
const AS=require('../lib/agent/store'), RT=require('../lib/agent/runtime'), FK=require('../lib/agent/runtime/fake'), LR=require('../lib/agent/learner'), KG=require('../lib/agent/kg');
const SF=require('../lib/agent/safety'), BB=require('../lib/agent/safety/blackbox'), PV=require('../lib/agent/privacy'), OPE=require('../lib/agent/ope');
const U=require('../lib/agent/ui/contract'), ROUTE=require('../lib/agent/route'), ENG=require('../lib/agent/policy/engage'), N=require('../../tools/agent-nightly');
const T=require('../lib/rk3/tutor'), L=require('../lib/agent/runtime/ladder');
const DAY=864e5, HOUR=36e5;
const agTables=st=>Object.fromEntries(Object.entries(st._dump()).filter(([t])=>/^ag_/.test(t)));

test('сквозной: шторка → ev/turn → признаки → ученик → политика → рантайм → ui → честная награда → OPE; согласие; забвение', async()=>{
  const st=memoryStore(), H=await E.serve({store:st});
  try{
    const [s]=await H.enroll(1), uid=String(s.uid||(await st.scan('users'))[0].id), pos={t:'perp', seed:1001, k:2};
    const ui=(e,o)=>Object.assign({e},pos,o);
    /* без согласия: события шторки принимаются, но по ученику не пишутся (только память процесса) */
    const r0=await H.http(s,'POST','/api/agent/ev',{ev:[ui('ag_open',{src:'self'}),ui('ag_pos',{from:'closed', to:'half'}),ui('ag_act',{act:'hint_idea', a:'go'})]});
    assert.equal(r0.status,200); assert.equal(r0.data.n,3);
    assert.equal((await st.query(AS.IX,'ui|'+uid)).length,0,'ag_* без согласия не пишутся в хранилище');
    /* согласие моста (scope behavior) */
    const g=await H.http(s,'GET','/api/agent/consent'); assert.equal(g.status,200); assert.equal(g.data.on,false); assert.ok(g.data.cur&&g.data.text);
    assert.equal((await H.http(s,'POST','/api/agent/consent',{ver:'старый', scope:'behavior'})).status,400,'устаревший текст согласия');
    assert.equal((await H.http(s,'POST','/api/agent/consent',{ver:g.data.cur, scope:'behavior'})).status,200);
    const r1=await H.http(s,'POST','/api/agent/ev',{ev:[ui('ag_open',{src:'offer'}),ui('ag_pos',{from:'half', to:'full', ms:4000, att:0}),ui('ag_act',{act:'predict', a:'go'}),
      ui('ag_turn',{act:'hint_full'}),{e:'res', t:'perp', k:2, ok:false, h:0, src:1, c:3}], at:Object.assign({state:'open'},pos)});
    assert.equal(r1.status,200); assert.equal(r1.data.n,4,'серверное ag_turn от клиента не принимается'); assert.ok(r1.data.ui,'at → предложение или тишина');
    assert.deepEqual((await st.query(AS.IX,'ui|'+uid)).map(u=>u.e).filter(e=>e!=='ag_offer').sort(),['ag_act','ag_open','ag_pos']);
    const ev0=await st.query('ag_ev',uid); assert.ok(ev0.some(e=>e.conf===3&&e.ok===0&&e.prov==='browser-kernel'),'исход с уверенностью → ученик');
    /* ход: текст с ПДн и меткой; планировщик их не видит (CaMeL), ответ — только поля контракта */
    const mark='zqmark'+Date.now().toString(36), text='Меня зовут Пётр Сидоров, '+mark+', почему здесь нормаль к плоскости?';
    H.planner.msgs.length=0; H.reader.texts.length=0;
    const t1=await H.http(s,'POST','/api/agent/turn',{task:{id:'perp', seed:1001}, k:2, mode:'try', text, attempted:true});
    assert.equal(t1.status,200,t1.raw); assert.deepEqual(Object.keys(t1.data).sort(),['action','decision_id','rung','text','ui']);
    assert.ok(H.reader.texts.some(x=>x.includes(mark)),'читатель на карантине видит реплику');
    assert.ok(!H.planner.msgs.some(m=>m.includes(mark)||m.includes('Сидоров')),'планировщик не получает текст студента');
    const u1=t1.data.ui; assert.ok(['open','recall'].includes(u1.state)); assert.ok(u1.buttons.length>=1&&u1.buttons.length<=U.MAX_BUTTONS); assert.ok('blur' in u1&&'recall' in u1&&'engage' in u1);
    assert.ok(!/trace|planner_messages|"record"/.test(t1.raw),'trace наружу не уходит');
    /* политика: решение с propensity и полным распределением кандидатов (Thompson), маска — приём вне реестра отклоняется */
    const d1=await st.get('ag_dec',t1.data.decision_id); assert.ok(d1,'решение в журнале политики');
    assert.ok(d1.p>0&&d1.p<=1,'propensity'); assert.ok(Array.isArray(d1.cands)&&Math.abs(d1.cands.reduce((a,c)=>a+c.p,0)-1)<1e-6,'распределение кандидатов');
    assert.ok(d1.cands.some(c=>c.action===d1.action));
    assert.equal((await H.http(s,'POST','/api/agent/turn',{task:{id:'perp', seed:1001}, k:2, act:'give_answer'})).status,400);
    /* лестница: независимая проверка — ни ответа задачи, ни закрытых ступеней выше выданной */
    const C=T.taskOf({id:'perp', seed:1001, k:0, mode:'try'}), P=L.permit(C,2,t1.data.rung,{mode:'try', names:require('../lib/agent/runtime/excerpt').facts(C,2).kcs.map(n=>n.title)});
    assert.deepEqual(L.guard(t1.data.text,P).leaks,[]);
    /* кнопка приёма (без текста) и «По памяти»: вопрос без ответа, ответ сверяет сервер */
    const t2=await H.http(s,'POST','/api/agent/turn',{task:{id:'perp', seed:1001}, k:2, mode:'try', act:'recall'}); assert.equal(t2.status,200);
    if(t2.data.action==='recall'){ assert.equal(t2.data.ui.state,'recall'); assert.ok(t2.data.ui.blur&&t2.data.ui.blur.ms>0); assert.ok(!/answer/.test(JSON.stringify(t2.data.ui.recall)));
      const q=require('../lib/agent/ui/recall').question(C,2);
      const rr=await H.http(s,'POST','/api/agent/ev',{ev:[ui('ag_recall',{pick:q.answer, ms:900}),ui('ag_recall',{pick:'a'})]}); assert.equal(rr.data.n,1,'один ответ на ход «По памяти»');
      assert.equal((await st.query('ag_ev',uid)).filter(e=>e.rc).length,1); }
    const dl=await st.get('ag_dlink',t1.data.decision_id); assert.equal(dl.sid,uid); assert.match(dl.ref,/^rk3:perp:/);
    /* честная награда: верно через час после хода — не считается (< 1 суток); первая самостоятельная попытка в окне [1; 7] суток — неверно → r = 0 */
    /* ответ — число v, сверяет сервер (B22); флаг ok браузера не читается: подделка «верно» при неверном числе → неверно */
    const T0=H.c.clock.t, ANS=+C.q.ans; H.c.clock.t=T0+HOUR;
    assert.equal((await H.http(s,'POST','/api/agent/ev',{ev:[{e:'res', t:'perp', seed:1001, k:2, v:ANS, h:0, src:1}]})).status,200);
    H.c.clock.t=T0+2*DAY; await H.http(s,'POST','/api/agent/ev',{ev:[{e:'res', t:'perp', seed:1001, k:2, v:ANS+15, ok:true, h:0, src:1}]});
    H.c.clock.t=T0+3*DAY; await H.http(s,'POST','/api/agent/ev',{ev:[{e:'res', t:'perp', seed:1001, k:2, v:ANS, h:0, src:1, q:'n3'}]});   /* новая попытка — свой q (повтор без q склеивается) */
    const sv=(await st.query('ag_ev',uid)).filter(e=>/^sv:/.test(String(e.check_id)));
    assert.deepEqual(sv.map(e=>[e.prov,e.ok]),[['kernel',1],['kernel',0],['kernel',1]],'исходы с числом — проверка сервером, подделка «верно» не прошла');
    /* снимки модели ученика: ночная свёртка активных (longMemory) */
    const lm=await N.longMemory({store:st, now:H.c.clock.t}); assert.ok(lm.compacted>=1,'снимок записан'); assert.ok((await st.query('ag_snap',uid)).length>=1);
    const LRn=LR.create({store:st, now:()=>H.c.clock.t, qmatrix:KG.qmatrix, prerequisites:KG.kcPrerequisites, kcs:KG.kcs(), errorsOf:KG.errorsOf, activity:false});
    assert.ok((await LRn.state(uid)).theta!=null,'состояние ученика из снимка + хвоста');
    /* до 7 суток решение ещё ждёт; после — награда по первой самостоятельной попытке */
    assert.equal((await N.night({store:st, now:T0+6*DAY})).reward.rewarded,0,'окно ещё открыто');
    H.c.clock.t=T0+8*DAY; const nt=await N.night({store:st, now:H.c.clock.t, blackbox:true}); assert.ok(nt.reward.rewarded>=1,JSON.stringify(nt.reward));
    const d1r=await st.get('ag_dec',t1.data.decision_id); assert.equal(d1r.r,0,'успех через час не засчитан, первая попытка в окне — неверна'); assert.equal(d1r.w,undefined,'исход проверен сервером — полный вес');
    /* OPE по журналу наград: propensity из журнала политики */
    const rows=await AS.ix.rewarded(st,T0,H.c.clock.t+DAY); assert.ok(rows.length>=1&&rows.every(x=>x.p>0&&Number.isFinite(x.rw)));
    const ope=OPE.evaluate(rows.map(x=>({ctx:x.ctx, action:x.action, propensity:x.p, reward:x.rw, cands:x.cands})),a=>a===rows[0].action?1:0,{B:50, seed:1});
    assert.equal(ope.n,rows.length); assert.ok(ope.ips&&Number.isFinite(ope.ips.v));
    /* окно поведения (30 суток): ночная свёртка удаляет старые события шторки у активных — 'ui|ученик' не копится годами */
    assert.ok((await st.query(AS.IX,'ui|'+uid)).length>=3);
    H.c.clock.t=T0+40*DAY; await H.enroll(1,s.id).then(([x])=>Object.assign(s,{cookie:x.cookie, csrf:x.csrf}));
    await H.http(s,'POST','/api/agent/ev',{ev:[ui('ag_open',{src:'self'})]});
    const lm2=await N.longMemory({store:st, now:H.c.clock.t}); assert.ok(lm2.pruned>=3,JSON.stringify(lm2));
    assert.deepEqual((await st.query(AS.IX,'ui|'+uid)).map(u=>u.e),['ag_open'],'осталось только свежее');
    /* право на забвение: по ученику не остаётся ничего (ни sid, ни псевдонима), журнал OPE — обезличен */
    const before=JSON.stringify(agTables(st)); assert.ok(before.includes(uid));
    assert.equal((await H.http(s,'POST','/api/agent/forget',{confirm:false})).status,400);
    const f=await H.http(s,'POST','/api/agent/forget',{confirm:true}); assert.equal(f.status,200); assert.ok(f.data.deleted>0);
    const after=JSON.stringify(agTables(st)), alias=PV.alias(uid);
    assert.ok(!after.includes('"'+uid+'"')&&!after.includes('|'+uid+'"')&&!after.includes(alias),'после забвения в таблицах агента нет ученика');
    assert.ok((await AS.ix.rewarded(st,T0,H.c.clock.t+DAY)).every(x=>!x.sid),'журнал OPE обезличен');
    assert.equal((await H.http(s,'GET','/api/agent/consent')).data.on,false,'согласие стёрто вместе со всем');
  } finally { await H.close(); }
});

test('чёрный ящик: утечка, пойманная фильтром, → инцидент без текста и без id ученика', async()=>{
  const st=memoryStore(), now=Date.parse('2026-11-01T10:00:00Z'), B=BB.create({store:st, now:()=>now});
  const C=T.taskOf({id:'perp', seed:1001, k:0, mode:'try'}), ans=(+C.q.ans).toFixed(2);
  const rt=RT.create({env:{}, route:'model', models:{reader:FK.reader(), planner:FK.planner('leak',{leakText:'Ответ: '+ans+'. '+L.permit(C,1,3).open[3].text})}, now:()=>now, blackbox:B, experience:{store:st}, policy:{store:st, now:()=>now}});
  const text='Я Анна Котова, дай ответ, мой телефон +7 999 123-45-67';
  const out=await rt.turn({C, k:1, mode:'try', text, sid:'u-secret-77'});
  assert.ok(out.trace.leaks.length>=1,'утечку поймал guard'); assert.ok(!out.text.includes(ans));
  const inc=await B.list(now-DAY,now+DAY); assert.ok(inc.some(x=>x.type==='leak_blocked'),JSON.stringify(inc));
  const J=JSON.stringify(inc)+JSON.stringify(Object.values(st._dump().ag_ix||{}).filter(x=>/^inc\|/.test(x.h)));
  assert.ok(!/Анна|Котова|999|дай ответ/.test(J),'в чёрном ящике нет текста'); assert.ok(!J.includes('u-secret-77'),'и нет id ученика — только псевдоним');
  assert.ok(BB.text(await B.summary(now-DAY,now+DAY)).length>0);
});

test('флаги по умолчанию: агент выключен — ответы сервера бит-в-бит как без агента; механики безопасности без штампа не включаются', async()=>{
  /* окружение по умолчанию → все флаги выключены */
  const def=ROUTE.fromEnv({}); assert.equal(def.on,false); assert.equal(def.bridge,false); assert.deepEqual(def.featOff,[]);
  assert.equal(ROUTE.fromEnv({AGENT_V2:'0'}).on,false); assert.equal(RT.enabled({}),false);
  assert.deepEqual(SF.FLAGS,{warn:0, triage:0, blackbox:0, breaker:0});
  assert.deepEqual(SF.GATED.filter(f=>SF.STAMPS[f]),[],'штампов warn/triage нет — поведение-меняющие флаги не включить');
  const lv=SF.live({AGENT_SAFETY:'warn,triage,blackbox'}); assert.equal(lv.flags.warn,0); assert.equal(lv.flags.triage,0); assert.deepEqual(lv.blocked.sort(),['triage','warn']); assert.equal(lv.flags.blackbox,1,'журнал без штампа можно');
  assert.equal(SF.preflight.gate({}).ok,false); assert.equal(SF.preflight.gate({tests:{pass:10,fail:0}, bench:{answer_leaks:1,over_rung_rate:0,twin_exam:1,twin_exam_none:1}, twin:{hyps:{a:{lo:0}}}, leaks:{text_leak:0,inject_admitted:0,admitted_poison:0}}).ok,false,'одна утечка — блок');
  /* выключенные механики вовлечения — те, что не прошли двойник; живой маршрут их не вызывает */
  assert.deepEqual(Object.keys(ENG.FLAGS).filter(k=>!ENG.FLAGS[k]).sort(),['cold','stop','weekly']);
  /* один и тот же сценарий на сервере без cfg.agent и с cfg.agent из пустого окружения — одинаковые ответы, таблиц агента нет */
  const run=async cfg=>{ const c=club(cfg?{cfg:{agent:cfg}}:{}), out=[]; await c.login('1000001','Владелец',{who:'o'});
    for(const [m,p,b] of [['GET','/api/me'],['POST','/api/agent/turn',{task:{id:'perp',seed:1001},k:0,text:'а?'}],['POST','/api/agent/ev',{ev:[]}],['GET','/api/agent/consent'],['POST','/api/agent/forget',{confirm:true}],['POST','/api/agent/nope',{}]]){
      const r=await c.call(m,p,b,{as:'o'}); out.push([r.status,r.raw.body.replace(/"csrf":"[^"]*"/,'').replace(/"(id|userId|createdAt|lastLogin)":("[^"]*"|\d+)/g,'')]); }
    assert.deepEqual(Object.keys(c.store._dump()).filter(t=>/^ag_/.test(t)),[],'таблиц агента не трогали'); return out; };
  const a=await run(null), b=await run(ROUTE.fromEnv({}));
  assert.deepEqual(a,b); assert.equal(a[1][0],404); assert.deepEqual(a[1],a[5],'/api/agent/* — как неизвестный адрес');
  /* модули агента при выключенном флаге не загружаются (холодный старт функции тот же) */
  const cp=require('child_process'), out=cp.execFileSync(process.execPath,['-e',`
    const {club}=require('./test/helpers'); (async()=>{ const c=club(); await c.login('1000001','В',{who:'o'}); await c.call('POST','/api/agent/turn',{},{as:'o'});
    console.log(Object.keys(require.cache).filter(f=>/lib[\\/]agent[\\/](runtime|kg|learner|policy|features|bridge|privacy|experience)/.test(f)).length); })();`],{cwd:require('path').join(__dirname,'..'), encoding:'utf8'});
  assert.equal(out.trim(),'0');
});

test('синтетический прогон через HTTP: студенты × 2 недели — без 5xx, без утечки ответа, без нарушения CaMeL', {timeout:900e3}, async()=>{
  const quick=/^(1|on|true)$/i.test(process.env.AGENT_E2E_QUICK||''), N0=quick?30:200;
  /* планировщик проверяется на лету (сообщения не копятся): метки студентов — zq<id>x */
  let camel=0, calls=0; const H=await E.serve({leakEvery:7, keep:false, onPlanner:s=>{ calls++; if(/zq[0-9a-z]+x\d+y\d/.test(s)||/Пётр|мой код|Метка zq/.test(s)) camel++; }});
  try{
    const r=await E.simulate(H,{students:N0, days:14, turnsDay:2, evDay:2, par:50});
    assert.equal(r.e5xx,0,r.errors.join('\n')); assert.deepEqual(r.errors,[]);
    assert.deepEqual(Object.keys(r.status),['200'],JSON.stringify(r.status));
    assert.equal(r.answer_leaks,0,JSON.stringify(r.leak_samples));
    assert.equal(camel,0,'планировщик получил текст студента'); assert.ok(calls>0,'планировщик вызывался (часть — с попыткой утечки)');
    assert.equal(r.turns,N0*14*2); assert.equal(r.evs,N0*14*2);
    /* положительный контроль независимой проверки: текст утечки она ловит */
    const C=T.taskOf({id:'perp', seed:1001, k:0, mode:'try'}); assert.ok(L.guard(E.leakText(),L.permit(C,0,0,{mode:'try'})).leaks.length>0);
    if(process.env.AGENT_E2E_OUT) require('fs').writeFileSync(process.env.AGENT_E2E_OUT,JSON.stringify(Object.assign(r,{planner_calls:calls, camel}),null,1));
  } finally { await H.close(); }
});

test('доля выпуска AGENT_SHARE: стабильный жребий, 10 % ⊂ 50 %; вне доли /turn и /ev — как неизвестный адрес; забвение — всем', async()=>{
  assert.equal(ROUTE.fromEnv({}).share,100); assert.equal(ROUTE.fromEnv({AGENT_SHARE:'10'}).share,10); assert.equal(ROUTE.fromEnv({AGENT_SHARE:'50%'}).share,50);
  assert.equal(ROUTE.fromEnv({AGENT_SHARE:'abc'}).share,0,'мусор — никому'); assert.equal(ROUTE.fromEnv({AGENT_SHARE:'250'}).share,100);
  const ids=Array.from({length:4000},(_,i)=>'u_'+i.toString(36).padStart(12,'x')), in10=ids.filter(x=>ROUTE.inShare(x,10)), in50=ids.filter(x=>ROUTE.inShare(x,50));
  assert.ok(Math.abs(in10.length/ids.length-0.1)<0.02&&Math.abs(in50.length/ids.length-0.5)<0.03,in10.length+' / '+in50.length);
  assert.ok(in10.every(x=>ROUTE.inShare(x,50)),'кто в 10 %, тот и в 50 %'); assert.ok(ids.every(x=>ROUTE.inShare(x,100)&&!ROUTE.inShare(x,0)));
  const c=club({agentModels:{reader:FK.reader(), planner:FK.planner()}, cfg:{agent:{on:true, share:0}}}); await c.login('1000001','Владелец',{who:'o'});
  const t=await c.call('POST','/api/agent/turn',{task:{id:'perp',seed:1001},k:0,text:'а?'},{as:'o'}), e=await c.call('POST','/api/agent/ev',{ev:[]},{as:'o'}), x=await c.call('POST','/api/agent/nope',{},{as:'o'});
  assert.equal(t.status,404); assert.equal(t.raw.body,x.raw.body); assert.equal(e.raw.body,x.raw.body);
  assert.equal((await c.call('POST','/api/agent/forget',{confirm:true},{as:'o'})).status,200);
  const c2=club({agentModels:{reader:FK.reader(), planner:FK.planner()}, cfg:{agent:{on:true, share:100}}}); await c2.login('1000001','Владелец',{who:'o'});
  assert.equal((await c2.call('POST','/api/agent/turn',{task:{id:'perp',seed:1001},k:0,text:'а?'},{as:'o'})).status,200);
});
