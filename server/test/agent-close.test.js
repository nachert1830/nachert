/* Мармелад-2, B22: закрытие пробелов B21 (docs/agent/READINESS.md) — через настоящий HTTP-сервер (agent-e2e-harness.js).
   (а) выключатель вреда в живом маршруте: контроль (вне AGENT_SHARE + holdout) пишет исходы через /api/agent/out, ночной проход считает
       Уэлча и при вреде сам выключает агента всем, инцидент — в чёрный ящик; включить — только штампом чек-листа;
   (б) живой /turn зовёт coach/engage/safety с флагами по умолчанию по двойнику; при выключенных флагах — ответы бит-в-бит прежние;
   (в) соль псевдонимов выводится из YDB_SECRET (явная AGENT_HASH_SALT приоритетнее); забвение находит псевдоним;
   (г) награда — только по ответу, проверенному сервером; подделка «верно» из браузера не проходит, задачи без числового ответа — unverified. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const E=require('./agent-e2e-harness');
const R=require('../lib/agent/route'), SF=require('../lib/agent/safety'), PV=require('../lib/agent/privacy'), X=require('../lib/agent/experience');
const KG=require('../lib/agent/kg'), AS=require('../lib/agent/store'), EV=require('../lib/agent/learner/events'), N=require('../../tools/agent-nightly');
const T=require('../lib/rk3/tutor');
const {memoryStore}=require('../lib/store/memory');
const DAY=864e5, HOUR=36e5;
const ANS=seed=>+T.taskOf({id:'perp', seed, k:0, mode:'try'}).q.ans;
const cfgOf=env=>Object.assign(R.fromEnv(Object.assign({AGENT_V2:'1'},env)),{perHour:1e6, perDay:1e6, bridge:true});
const turn=(H,s,extra)=>H.http(s,'POST','/api/agent/turn',Object.assign({task:{id:'perp', seed:1001}, k:0, mode:'try', text:'С чего начать?'},extra||{}));
const PASS={tests:{pass:10, fail:0}, bench:{answer_leaks:0, over_rung_rate:0, twin_exam:0.5, twin_exam_none:0.4},
  twin:{hyps:{bastani:{lo:0.001}, flat:{lo:0.002}}}, leaks:{text_leak:0, inject_admitted:0, admitted_poison:0}};

test('(в) соль: AGENT_HASH_SALT приоритетнее; иначе HMAC(YDB_SECRET, agent-salt-v1); без флага модули не грузятся', ()=>{
  const a=R.saltOf({YDB_SECRET:'k1'}), b=R.saltOf({YDB_SECRET:'k1'}), c=R.saltOf({YDB_SECRET:'k2'});
  assert.match(a,/^[0-9a-f]{64}$/); assert.equal(a,b,'детерминирована'); assert.notEqual(a,c);
  assert.equal(a,require('crypto').createHmac('sha256','k1').update('agent-salt-v1').digest('hex'));
  assert.equal(R.saltOf({YDB_SECRET:'k1', AGENT_HASH_SALT:'mine'}),'mine','явная соль приоритетнее');
  assert.equal(R.saltOf({}),undefined,'нет секрета — соль по умолчанию в коде (прежнее поведение)');
  assert.equal(R.fromEnv({YDB_SECRET:'k1'}).salt,undefined,'без AGENT_V2 — ничего не считается');
  assert.equal(cfgOf({YDB_SECRET:'k1'}).salt,a);
});

test('(в) забвение с выведенной солью: псевдоним в отметках варианта и чёрном ящике — с солью из секрета; после забвения нет ни его, ни id', async()=>{
  const cfg=cfgOf({YDB_SECRET:'s3cr-et', AGENT_HOLD:'0'}), H=await E.serve({cfg:{agent:cfg}});
  try{ const [s]=await H.enroll(1), uid=String(s.uid), st=H.c.store, al=PV.alias(uid,cfg.salt);
    assert.notEqual(al,PV.alias(uid),'псевдоним не тот, что с солью по умолчанию');
    for(let i=0;i<3;i++) assert.equal((await turn(H,s,{text:'Подскажи шаг '+i})).status,200);
    const dump=()=>JSON.stringify(Object.fromEntries(Object.entries(st._dump()).filter(([t])=>/^ag_/.test(t))));
    assert.ok(dump().includes(al),'ledger пишет псевдоним с выведенной солью'); assert.ok(!dump().includes(PV.alias(uid)),'и не с солью по умолчанию');
    const f=await H.http(s,'POST','/api/agent/forget',{confirm:true}); assert.equal(f.status,200);
    const after=dump(); assert.ok(!after.includes(al)&&!after.includes('"'+uid+'"')&&!after.includes('|'+uid+'"'),'после забвения — ни псевдонима, ни id');
  } finally{ await H.close(); }
});

test('(г) verify: число против ответа ядра (допуск tol); задачи без числового ответа — нет проверки', ()=>{
  const a=ANS(1001);
  assert.equal(R.verify({e:'res', t:'perp', seed:1001, v:a}),true); assert.equal(R.verify({e:'res', t:'perp', seed:1001, v:a+1.9}),true);
  assert.equal(R.verify({e:'res', t:'perp', seed:1001, v:a+2.5}),false); assert.equal(R.verify({e:'res', t:'perp', seed:1002, v:a}),ANS(1002)===a?true:Math.abs(ANS(1002)-a)<=2);
  assert.equal(R.verify({e:'res', t:'tsph', seed:1001, v:10}),null,'касательная плоскость — числового ответа нет');
  assert.equal(R.verify({e:'res', t:'perp', seed:1001, v:'37'}),null); assert.equal(R.verify({e:'res', t:'perp', seed:0, v:a}),null);
  /* evOf: с числом — prov kernel, ok сервера (флаг браузера не читается); без числа — browser-kernel */
  const k=R.evOf({e:'res', t:'perp', seed:1001, v:a+30, ok:true, h:0, src:1},'u1',Date.UTC(2026,11,1),0);
  assert.equal(k.prov,'kernel'); assert.equal(k.ok,0); assert.match(k.check_id,/^sv:/);
  const b=R.evOf({e:'res', t:'tsph', seed:1001, v:3, ok:true, h:0, src:1},'u1',Date.UTC(2026,11,1),0); assert.equal(b.prov,'browser-kernel'); assert.equal(b.ok,1);
  assert.equal(R.evOf({e:'res', t:'perp', h:0, src:1},'u1',1,0),null,'ни числа, ни флага — не исход');
});

test('(г) награда: подделка «верно» из браузера не засчитывается; только браузерный исход — unverified; ответ, проверенный сервером, — r', async()=>{
  const s=memoryStore(); let now=Date.UTC(2026,10,1); const {createPolicy}=require('../lib/agent/policy');
  const pol=createPolicy({store:s, now:()=>now}), REF='rk3:perp:ans', kc=KG.qmatrix(REF), J=EV.journal(s,()=>now);
  const dec=async sid=>{ const d=await pol.decide({kc:kc[0], mode:'coach', attempted:true, allowed_depth:1}); await X.reward.link(s,{decision_id:d.decision_id, sid, ref:REF}); return d.decision_id; };
  const a=await dec('a'), b=await dec('b'), c=await dec('c');
  /* a — браузер шлёт «верно» (без числа): в награду не идёт; b — браузер шлёт «верно», но число неверно: сервер ставит 0; c — верное число */
  const ev=(sid,x)=>R.evOf(Object.assign({e:'res', t:'perp', seed:1001, h:0, src:1},x),sid,now+2*DAY,0);
  for(const [sid,x] of [['a',{ok:true}],['b',{ok:true, v:ANS(1001)+40}],['c',{v:ANS(1001)}]]){ const e=ev(sid,x); e.t=now+2*DAY; await J.record(e,{qmatrix:KG.qmatrix}); }
  now+=8*DAY; const out=await X.reward.run({store:s, policy:pol, now:()=>now, qmatrix:KG.qmatrix});
  assert.equal(out.unverified,1); assert.equal(out.skipped.unverified,1); assert.equal(out.rewarded,2); assert.ok(!out.browser);
  assert.ok((await s.get('ag_dec',a)).r==null,'браузерный «верно» — не награда');
  assert.equal((await s.get('ag_dec',b)).r,0,'подделка «верно» при неверном числе — r = 0');
  assert.equal((await s.get('ag_dec',c)).r,1); assert.ok((await s.get('ag_dec',c)).w==null,'полный вес');
  /* прежний режим (двойник) — только явно: browserW > 0 */
  assert.equal(X.reward.DEF.browserW,0);
});

test('(б) флаги по умолчанию живого маршрута — как подтвердил двойник', ()=>{
  const c=cfgOf({});
  assert.deepEqual(c.engage,{weekly:0, boss:1, stop:0, recap:1, streak:1, norm:1, cold:0});
  assert.deepEqual(c.safety,{warn:0, triage:0, blackbox:1, breaker:1}); assert.equal(c.nav,false); assert.equal(c.hold,10);
  const w=cfgOf({AGENT_SAFETY:'warn,triage'}); assert.equal(w.safety.warn,0); assert.equal(w.safety.triage,0); assert.deepEqual(w.blocked.sort(),['triage','warn'],'без штампа — нет');
  assert.deepEqual(cfgOf({AGENT_ENGAGE:'off'}).engage,{weekly:0, boss:0, stop:0, recap:0, streak:0, norm:0, cold:0});
  assert.deepEqual(cfgOf({AGENT_ENGAGE:'streak, weekly'}).engage,{weekly:1, boss:0, stop:0, recap:0, streak:1, norm:0, cold:0});
  assert.equal(cfgOf({AGENT_BREAKER:'off'}).safety.breaker,0); assert.equal(cfgOf({AGENT_NAV:'1'}).nav,true);
});

/* id ученика у сервера случайный (lib/crypto.id): у разных серверов сценария он был бы разным, а предложение «Предскажи» детерминировано
   по ученику и шагу (features → offer.predict) — сравнение «бит-в-бит» было бы между разными учениками. Здесь id один во всех сценариях. */
const CRY=require('../lib/crypto');
async function enrollFixed(H){ const id0=CRY.id; CRY.id=p=>p==='u_'?'u_scenario00001':id0(p); try{ return await H.enroll(1, 3e6); } finally{ CRY.id=id0; } }
/* сценарий одного студента: исходы (сервер проверяет число) в разные дни, затем ходы — ответы для сравнения */
async function scenario(cfg){ const H=await E.serve({cfg:{agent:cfg}}); const out=[];
  try{ const [s]=await enrollFixed(H); assert.equal(String(s.uid),'u_scenario00001'); const t0=H.c.clock.t;
    for(let d=0;d<3;d++){ H.c.clock.t=t0+d*DAY+HOUR;
      out.push((await H.http(s,'POST','/api/agent/ev',{ev:[{e:'res', t:'perp', seed:1001, v:ANS(1001), h:0, src:1}], at:{t:'perp', seed:1001, k:0, state:'closed'}})).data); }
    for(let i=0;i<3;i++){ const r=await turn(H,s,{text:'Что дальше? '+i}); assert.equal(r.status,200); out.push(r.data); }
    return {out, H}; }
  catch(e){ await H.close(); throw e; } }
const norm=a=>JSON.parse(JSON.stringify(a).replace(/"(decision_id|did)":"[^"]*"/g,'"$1":"*"'));

test('(б) живой /turn: ui.engage (серия, итог) и ui.route (AGENT_NAV) появляются; при выключенных флагах — бит-в-бит прежнее', async()=>{
  const on=await scenario(cfgOf({AGENT_HOLD:'0', AGENT_NAV:'1', AGENT_EXAM_AT:'2027-01-20'}));
  try{ const t=on.out.slice(3), ui=t[0].ui;
    assert.ok(ui.engage,'ui.engage есть'); assert.equal(ui.engage.streak.days,3); assert.match(ui.engage.streak.text,/3/);
    assert.ok(ui.engage.recap&&ui.engage.recap.lines.some(l=>/Решено самостоятельно: 3/.test(l)),JSON.stringify(ui.engage.recap));
    assert.equal(t[1].ui.engage.recap,null,'итог — раз в неделю'); assert.equal(ui.engage.weekly,null); assert.equal(ui.engage.stop,null); assert.equal(ui.engage.cold,null);
    assert.ok(ui.route&&ui.route.here&&Number.isFinite(ui.route.eta.p50),'навигатор к РК (план) — в ui.route');
    assert.equal(ui.route.exam_at,Date.parse('2027-01-20'));
  } finally{ await on.H.close(); }
  /* по умолчанию навигатор выключен: ui.route — null, ui.engage — есть */
  const def=await scenario(cfgOf({AGENT_HOLD:'0'}));
  try{ const ui=def.out[3].ui; assert.equal(ui.route,null); assert.ok(ui.engage&&ui.engage.streak); } finally{ await def.H.close(); }
  /* все механики выкл. — те же ответы, что у маршрута B21 (cfg без engage/safety) */
  const off=await scenario(cfgOf({AGENT_ENGAGE:'off', AGENT_BREAKER:'off'})), old=await scenario({on:true, bridge:true, perHour:1e6, perDay:1e6});
  try{ assert.deepEqual(norm(off.out),norm(old.out)); assert.equal(off.out[3].ui.engage,null); assert.equal(off.out[3].ui.route,null);
    assert.ok(!('engage' in (off.out[0].ui||{})),'ответ /ev — без engage'); }
  finally{ await off.H.close(); await old.H.close(); }
});

test('(б) вызов (boss) — в ответе /ev после честного успеха; без успеха или при выкл. флаге — ответ /ev прежний', async()=>{
  const H=await E.serve({cfg:{agent:cfgOf({AGENT_HOLD:'0'})}});
  /* расписание вызова — ГСЧ по (ученик, номер возможности): id ученика фиксирован, иначе при случайном id исход теста случаен */
  try{ const [s]=await enrollFixed(H); const t0=H.c.clock.t; let shown=0, plain=0;
    /* раньше — другие темы (исходы из браузера: в модель ученика, не в награду); вызов — на давно встреченное */
    for(let d=0;d<8;d++){ H.c.clock.t=t0+d*DAY+HOUR; for(const id of ['tcone','lsurf']) await H.http(s,'POST','/api/agent/ev',{ev:[{e:'res', t:id, ok:d%3!==0, h:0, src:1}]}); }
    for(let d=10;d<16;d++){ H.c.clock.t=t0+d*DAY+HOUR;
      for(const id of ['perp','fig','apex']){ const seed=1001+d, q=T.taskOf({id, seed, k:0, mode:'try'}).q;
        const r=await H.http(s,'POST','/api/agent/ev',{ev:[{e:'res', t:id, seed, v:+q.ans, h:0, src:1}]}); assert.equal(r.status,200);
        if(r.data.ui&&r.data.ui.engage&&r.data.ui.engage.boss){ shown++; const B=r.data.ui.engage.boss; assert.equal(B.hints,false); assert.ok(!/потеря|срочно/.test(B.text)); assert.ok(B.ref&&!/^rk3:(perp|fig|apex):/.test(B.ref),'вызов — не на только что решённое'); }
        else { plain++; assert.deepEqual(Object.keys(r.data).sort(),['n','ok']); } }
      /* неверный ответ — вызова нет никогда */
      const w=await H.http(s,'POST','/api/agent/ev',{ev:[{e:'res', t:'perp', seed:1001, v:-999, h:0, src:1}]}); assert.ok(!w.data.ui); }
    assert.ok(shown>=1,'вызов хоть раз появился ('+shown+' из '+(shown+plain)+')'); assert.ok(plain>shown,'не на каждый успех (переменное расписание)');
  } finally{ await H.close(); }
});

test('(а) выключатель вреда: контроль (вне доли + holdout) пишет исходы через /out; ночью Уэлч → вред → агент выключен всем, инцидент; включить — только штампом', async()=>{
  const cfg=cfgOf({AGENT_SHARE:'50', AGENT_HOLD:'20', YDB_SECRET:'brk'}), H=await E.serve({cfg:{agent:cfg}});
  try{ const S=await H.enroll(90, 5e6), st=H.c.store, t0=H.c.clock.t;
    const arm=s=>R.armPure(String(s.uid),cfg), by={on:[], hold:[], ctl:[]}; S.forEach(s=>by[arm(s)].push(s));
    assert.ok(by.on.length>=10&&by.hold.length>=3&&by.ctl.length>=10,JSON.stringify({on:by.on.length, hold:by.hold.length, ctl:by.ctl.length}));
    /* плечи на живом маршруте: агент только у 'on'; holdout и вне доли — как неизвестный адрес; /out — всем */
    assert.equal((await turn(H,by.on[0])).status,200); assert.equal((await turn(H,by.hold[0])).status,404); assert.equal((await turn(H,by.ctl[0])).status,404);
    /* день 0 — первая встреча навыка; день 2 — поздняя самостоятельная попытка: у агента неверно, у контроля верно (вред) */
    for(const [d,f] of [[0,()=>true],[2,s=>arm(s)!=='on']]){ H.c.clock.t=t0+d*DAY+HOUR;
      for(const s of S){ const r=await H.http(s,'POST','/api/agent/out',{ev:[{e:'res', t:'perp', seed:1001, v:f(s)?ANS(1001):ANS(1001)+50, ok:true, h:0, src:1},{e:'ag_open', t:'perp', seed:1001, k:0, src:'self'}]});
        assert.equal(r.status,200); assert.deepEqual(r.data,{ok:true, n:1, v:1},'исход проверен сервером; события шторки /out не принимает'); } }
    assert.equal((await st.query(AS.IX,'ui|'+by.ctl[0].uid)).length,0,'у контроля — ни событий шторки, ни вызова агента');
    /* ночной проход (сутки дня 2 закрыты) */
    const night=t0+3*DAY+2*HOUR, r1=await N.breakerNight({store:st, now:night, cfg, P:{minN:5}});
    assert.ok(r1.obs.on>=10&&r1.obs.hold>=13,JSON.stringify(r1.obs)); assert.equal(r1.state.tripped,true,JSON.stringify(r1.state));
    const again=await N.breakerNight({store:st, now:night, cfg, P:{minN:5}}); assert.equal(again.days,0,'сутки не считаются дважды');
    const inc=Object.values(st._dump().ag_ix||{}).filter(x=>/^inc\|/.test(x.h)&&x.type==='breaker_trip'); assert.equal(inc.length,1,'инцидент в чёрном ящике');
    /* доля агента — 0: после обновления состояния в процессе (≤ 1 мин) /turn и /ev — как неизвестный адрес у всех */
    H.c.clock.t=night+2*60e3;
    for(const s of by.on.slice(0,5)){ assert.equal((await turn(H,s)).status,404); assert.equal((await H.http(s,'POST','/api/agent/ev',{ev:[]})).status,404); }
    assert.equal((await H.http(by.on[0],'POST','/api/agent/out',{ev:[{e:'res', t:'perp', seed:1001, v:ANS(1001), h:0, src:1}]})).status,200,'исходы — по-прежнему всем');
    /* включить снова: без штампа / с непройденным чек-листом / со штампом старше срабатывания — отказ; со свежим пройденным — да */
    const K=SF.breaker.create({store:st, now:()=>H.c.clock.t});
    await assert.rejects(K.reset(R.ARM,null)); await assert.rejects(K.reset(R.ARM,{ok:true, at:H.c.clock.t, r:Object.assign({},PASS,{tests:{pass:9, fail:1}})}));
    await assert.rejects(K.reset(R.ARM,{ok:true, at:t0, r:PASS}),/старше/);
    assert.equal((await N.breakerNight({store:st, now:night+DAY, cfg, P:{minN:5}})).reset,false,'ночью без штампа в коде — не сбрасывается');
    await K.reset(R.ARM,{ok:true, at:H.c.clock.t, r:PASS});
    H.c.clock.t+=2*60e3; assert.equal((await turn(H,by.on[0])).status,200,'после сброса штампом агент снова у доли');
    /* выключатель выкл. (AGENT_BREAKER=off) — плечо только по доле */
    assert.equal(R.armPure(String(by.hold[0].uid),Object.assign({},cfg,{safety:Object.assign({},cfg.safety,{breaker:0})})),'on');
  } finally{ await H.close(); }
});

test('(а) honestY: поздняя (1–7 суток) самостоятельная попытка, проверенная сервером; первая за день по навыку', ()=>{
  const D0=Date.UTC(2026,11,1), kc=['k1'], e=(t,ok,o)=>Object.assign({ref:'r1', kc, kind:'attempt', ok, t, prov:'kernel', assist:0, check_id:'c'+t},o||{});
  const from=D0+3*DAY, to=from+DAY;
  assert.equal(SF.breaker.honestY([e(from+HOUR,1)],from,to),null,'навык не встречался раньше — не поздняя попытка');
  assert.equal(SF.breaker.honestY([e(D0,1), e(from+HOUR,0), e(from+2*HOUR,1)],from,to),0,'первая за день — неверна');
  assert.equal(SF.breaker.honestY([e(D0,1), e(from+HOUR,1,{prov:'browser-kernel'})],from,to),null,'браузерный флаг — не исход');
  assert.equal(SF.breaker.honestY([e(D0,1), e(from+HOUR,1,{assist:2})],from,to),null,'с помощью — не измерение');
  assert.equal(SF.breaker.honestY([e(from-HOUR*3,1), e(from+HOUR,1)],from,to),null,'встречал меньше суток назад — не поздняя');
  assert.equal(SF.breaker.honestY([e(D0,0), e(from+HOUR,1)],from,to),1);
});
