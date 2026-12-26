/* Учит ли Мармелад (server/lib/agent/effect): метрики эффекта, агент против контроля.
   (а) статистика: t-квантиль, ДИ среднего, Уэлч, парный;
   (б) подходы к типу шага: повтор после ошибки — один подход, подсказка = ошибка, номер подхода, перерыв для удержания;
   (в) наблюдения ученика: кривая, подсказки, перенос, удержание, просьбы ответа, РКИ по задаче (стабильный жребий);
   (г) план анализа: числа docs/agent/EFFECT-PLAN.md = PLAN, хэш файла = PLAN_SHA, изменение плана помечает отчёт;
   (д) цифровой двойник: подсаженный эффект находится, при нулевом — ложных срабатываний ≤ 5 % (по правилу плана);
   (е) живые маршруты: проба «реши сам» одинаково всем плечам и закрывается сверкой ядром, РКИ по задаче — «Мармелад отдыхает», флаги по умолчанию выкл.;
   (ж) ночной проход → агрегаты; админ-отчёт только админу; блок группы преподавателя: правило ≥ 5, вычитание поимённых, смена состава. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('fs'), crypto=require('crypto');
const S=require('../lib/agent/effect/stats'), E=require('../lib/agent/effect'), PR=require('../lib/agent/effect/probe'), N=require('../lib/agent/effect/night');
const SM=require('../lib/agent/sim/effect'), R=require('../lib/agent/route'), KG=require('../lib/agent/kg'), LR=require('../lib/agent/learner');
const {memoryStore}=require('../lib/store/memory');
const DAY=864e5, MIN=6e4;
const at=(sid,ref,t,ok,assist,i)=>({sid, ref, kind:'attempt', ok, assist:assist|0, t, prov:'kernel', check_id:'c'+i});

test('(а) статистика: t-квантиль, ДИ, Уэлч, парный', ()=>{
  assert.ok(Math.abs(S.tq(0.975,5)-2.571)<0.01); assert.ok(Math.abs(S.tq(0.975,30)-2.042)<0.005); assert.ok(Math.abs(S.tq(0.975,1e9)-1.96)<0.001);
  const c=S.mci([1,2,3,4]); assert.equal(c.n,4); assert.equal(c.m,2.5); assert.ok(c.lo<2.5&&c.hi>2.5);
  assert.deepEqual(S.mci([1]),{n:1, m:1, lo:null, hi:null});
  const w=S.welch([1,1,1,2,2,2],[0,0,0,1,1,1]); assert.equal(w.d,1); assert.ok(w.lo>0,'разность видна'); assert.equal(S.welch([1],[2,3]),null,'одного в плече мало');
  assert.equal(S.paired([0.1,0.2,0.3]).d,0.2);
});

test('(б) подходы: повтор после ошибки — один подход; подсказка — ошибка; номер и перерыв', ()=>{
  assert.equal(E.stepType('dz:ng1.7:ans'),'dz:ng1:ans'); assert.equal(E.taskType('dz:ng1.7:3'),'dz:ng1'); assert.equal(E.taskType('rk3:perp:ans'),'rk3:perp');
  assert.equal(E.family('rk3:perp:2'),'perp'); assert.equal(E.family('dz:ng1.7:ans'),'dz');
  assert.equal(E.taskTypeOfId('perp'),'rk3:perp'); assert.equal(E.taskTypeOfId('dng1v7'),'dz:ng1');
  const t0=Date.parse('2026-10-01T10:00:00Z'), ev=[at('a','rk3:perp:ans',t0,0,0,1), at('a','rk3:perp:ans',t0+5*MIN,1,1,2),   /* ошибка, повтор с подсказкой — один подход */
    at('a','rk3:perp:ans',t0+DAY,1,0,3), at('a','rk3:perp:ans',t0+15*DAY,1,2,4), {sid:'a', ref:'rk3:perp:ans', kind:'attempt', ok:1, assist:0, t:t0+16*DAY, prov:'self'}];
  const O=E.opps(ev); assert.equal(O.length,3,'самоотчёт не считается, повтор склеен');
  assert.deepEqual(O.map(x=>[x.n,x.err,x.assist]),[[1,1,1],[2,0,0],[3,1,2]]); assert.ok(Math.abs(O[2].gapd-14)<0.01);
});

test('(в) наблюдения ученика: кривая, подсказки, перенос, удержание, просьбы ответа, РКИ по задаче', ()=>{
  const t0=Date.parse('2026-09-07T10:00:00Z'), ev=[]; let i=0;
  for(let n=0;n<6;n++){ ev.push(at('u1','rk3:perp:ans',t0+n*2*DAY,n>1?1:0,n<2?2:0,i++)); ev.push(at('u1','rk3:fig:ans',t0+n*2*DAY+36e5,1,0,i++)); }
  ev.push(at('u1','rk3:fig:ans',t0+10*DAY+15*DAY,1,0,i++));   /* через 15 суток после прошлого — удержание r14 */
  const weeks=[{r:'2026-09-07', n:4, give:2, dd:1},{r:'2026-09-14', n:4, give:1},{r:'2026-09-21', n:4, give:0},{r:'2026-09-28', n:2, give:0}];
  const probes=[{kind:'xfer', t:'perp', ok:1, at:t0+20*DAY},{kind:'xfer', t:'fig', ok:0, sp:1, at:t0+21*DAY},{kind:'r28', t:'fig', ok:1, at:t0+30*DAY}];
  const rk=[{tp:'rk3:perp', ok:1, a:0, t:t0+30*DAY},{tp:'rk3:fig', ok:0, a:0, t:t0+30*DAY}];
  const st=E.student(ev,{now:t0+60*DAY, sid:'u1', p:0.5, probes, weeks, rk}), by=m=>st.obs.filter(x=>x.m===m).map(x=>x.v);
  assert.deepEqual(by('err@1'),[1,0]); assert.equal(by('lc').length,9,'подходы n ≥ 3'); assert.ok(by('fade')[0]>0,'подсказки затухли');
  assert.deepEqual(by('xfer'),[1],'испорченная подсказкой проба не идёт'); assert.deepEqual(by('r28'),[1]); assert.deepEqual(by('r14'),[1]);
  assert.deepEqual(by('give').map(v=>+v.toFixed(2)),[0.5,0.25,0,0]); assert.ok(by('giveTrend')[0]<0,'просьб ответа меньше');
  assert.equal(st.dv,'d'); assert.ok(st.lv&&st.lv.acc>0);
  /* РКИ: жребий стабилен и зависит от (ученик, тип); разность «с» − «без» только если есть оба плеча */
  assert.equal(E.taskArm('u1','rk3:perp',0.5),E.taskArm('u1','rk3:perp',0.5)); assert.equal(E.taskArm('u1','rk3:perp',0),'on');
  const arms=['rk3:perp','rk3:fig'].map(t=>E.taskArm('u1',t,0.5)); assert.equal(by('rct').length,arms[0]!==arms[1]?1:0);
  let off=0; for(let k=0;k<4000;k++) if(E.taskArm('s'+k,'rk3:perp',0.3)==='off') off++; assert.ok(off>4000*0.27&&off<4000*0.33,'доля '+off);
});

test('(г) план анализа: числа файла = PLAN, хэш = PLAN_SHA; изменение плана помечает отчёт', async()=>{
  const md=fs.readFileSync(N.PLAN_FILE,'utf8'), js=JSON.parse(/```json\n([\s\S]*?)\n```/.exec(md)[1]);
  assert.deepEqual(js,JSON.parse(JSON.stringify(E.PLAN)),'числа плана в docs и в коде совпадают');
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(N.PLAN_FILE)).digest('hex'),N.PLAN_SHA,'план менять — только вместе с PLAN_SHA (и с пометкой в отчёте)');
  const store=memoryStore(), t=Date.parse('2026-12-21T00:00:00Z');
  const a=await N.planCheck(store,t); assert.equal(a.ok,true); assert.equal(a.note,'план не менялся');
  const b=await N.planCheck(store,t+DAY,{sha:'0'.repeat(64)}); assert.equal(b.ok,false); assert.match(b.note,/изменён/);
  const c=await N.planCheck(store,t+DAY,{sha:'1'.repeat(64), frozen:'1'.repeat(64)}); assert.equal(c.ok,false); assert.match(c.note,/после начала сбора/); assert.equal(c.first,t,'первая ночь не перезаписывается');
});

test('(д) двойник: подсаженный эффект находится; при нулевом ложных срабатываний ≤ 5 %', ()=>{
  const eff={learn:0.3, xfer:0.4, ret:0.5};
  /* подсаженный эффект (средний): 60 классов по 100 учеников, holdout 50 % — метрики находят его в большинстве классов, вред — никогда */
  const P=SM.power({n:100, hold:50, p:0.3, eff, seed:5},60);
  for(const [m,min] of [['lc',0.7],['hint',0.7],['xfer',0.85],['rct',0.9],['rctN',0.9],['r28',0.3]]) assert.ok(P[m].pos>=min&&P[m].neg===0,m+': найдено в '+P[m].pos);
  assert.ok(P.fam>=0.9,'по плану хоть одно «эффект есть»: '+P.fam);
  /* нулевой эффект: 200 классов по 100 учеников, holdout 50 % */
  const z=SM.power({n:100, hold:50, p:0.3, eff:{}, seed:7},200);
  for(const m of ['lc','hint','xfer','r14','r28','rct','rctN']) assert.ok(z[m].any<=0.08,m+': ложных по 95 % ДИ '+z[m].any+' (номинально 5 %, допуск — ошибка Монте-Карло)');
  assert.ok(z.fam<=0.05,'по правилу плана хоть одно ложное срабатывание: '+z.fam);
  for(const m of E.PLAN.primary) assert.ok(z.plan[m].yes<=0.03,m+': ложное «эффект есть» '+z.plan[m].yes);
  /* holdout 10 %: контроля ~10 < minN — межстуденческих решений нет, РКИ по задаче решает */
  const h=SM.power({n:100, hold:10, p:0.3, eff, seed:5},30); assert.equal(h.plan.lc.ready,0); assert.ok(h.plan.rct.yes>=0.8,'РКИ по задаче: мощность '+h.plan.rct.yes);
});

test('(е) живые маршруты: проба «реши сам» всем плечам, исход — сверкой ядром; РКИ по задаче; флаги по умолчанию выкл.', async()=>{
  assert.deepEqual(R.fromEnv({AGENT_V2:'1'}).effect,{transfer:false, taskRct:0},'по умолчанию выкл.');
  assert.deepEqual(PR.fromEnv({AGENT_TRANSFER:'1', AGENT_TASK_RCT:'on'}),{transfer:true, taskRct:E.PLAN.rctP}); assert.equal(PR.fromEnv({AGENT_TASK_RCT:'0.5'}).taskRct,0.5); assert.equal(PR.fromEnv({AGENT_TASK_RCT:'0.9'}).taskRct,0);
  const H0=require('./agent-e2e-harness'), T=require('../lib/rk3/tutor'), ANS=(id,seed)=>+T.taskOf({id, seed, k:0, mode:'try'}).q.ans;
  const store=memoryStore(), cfg=Object.assign(R.fromEnv({AGENT_V2:'1', AGENT_SHARE:'100', AGENT_HOLD:'50', AGENT_OUT:'1', AGENT_BREAKER:'on', AGENT_TRANSFER:'1', AGENT_TASK_RCT:'0.5'}),{perHour:1e6, perDay:1e6});
  const H=await H0.serve({store, cfg:{agent:cfg}});
  try{ let S=await H.enroll(8, 8.3e6); for(let i=1;i<8&&new Set(S.map(x=>R.armPure(String(x.uid),cfg))).size<2;i++) S=S.concat(await H.enroll(4, 8.3e6+i*100));   /* uid случайный: 8 подряд в одном плече — 1 раз на 128, это сорвало выкладку 26.12 */
    const now=H.c.clock.t, L=LR.create({store, now:()=>now, qmatrix:KG.qmatrix, prerequisites:KG.kcPrerequisites, kcs:KG.kcs(), errorsOf:KG.errorsOf});
    for(const s of S) for(const [j,d] of [3,2].entries()) await L.record(at(String(s.uid),'rk3:perp:ans',now-d*DAY,1,0,'h'+j));
    const arms=new Set();
    for(const s of S){ const sid=String(s.uid), c=await H.http(s,'GET','/api/agent/cfg'); arms.add(R.armPure(sid,cfg));
      assert.ok(c.data.xfer&&c.data.xfer.t==='perp'&&Number.isInteger(c.data.xfer.seed),'проба предложена плечу '+R.armPure(sid,cfg));
      assert.deepEqual(Object.keys(c.data.xfer).sort(),['seed','t','text'],'в пробе нет плеча и вида');
      const again=await H.http(s,'GET','/api/agent/cfg'); assert.equal(again.data.xfer.seed,c.data.xfer.seed,'одна проба на неделю');
      const seed=c.data.xfer.seed; assert.equal((await H.http(s,'POST','/api/agent/out',{ev:[{e:'res', t:'perp', seed, v:ANS('perp',seed), ok:true, h:0, src:1, q:'p1'}]})).status,200);
      const row=(await store.query('ag_ix','xfr|'+sid))[0]; assert.equal(row.ok,1,'проба закрыта сверкой ядром');
      assert.equal((await H.http(s,'GET','/api/agent/cfg')).data.xfer,undefined,'решённая проба больше не предлагается'); }
    assert.ok(arms.has('on')&&arms.has('hold'),'в выборке оба плеча: '+[...arms]);
    /* РКИ по задаче: тип «без Мармелада» — вежливый отказ без модели; режим РК преподавателя закрывает ход раньше (обёртка lib/app.js) */
    const ids=['perp','fig','apex','figx','tsph','tcone'], both=u=>new Set(ids.map(id=>E.taskArm(u,'rk3:'+id,0.5))).size===2;   /* uid случайный: у 3 % все шесть задач в одном плече */
    const on=S.find(s=>R.armPure(String(s.uid),cfg)==='on'&&both(String(s.uid))), sid=String(on.uid);
    const offId=ids.find(id=>E.taskArm(sid,'rk3:'+id,0.5)==='off'), onId=ids.find(id=>E.taskArm(sid,'rk3:'+id,0.5)==='on');
    const calls=H.planner.calls+H.reader.calls, r=await H.http(on,'POST','/api/agent/turn',{task:{id:offId, seed:1001}, k:0, text:'С чего начать?'});
    assert.equal(r.status,200); assert.equal(r.data.action,'rest'); assert.equal(H.planner.calls+H.reader.calls,calls,'модель не вызывалась');
    const r2=await H.http(on,'POST','/api/agent/turn',{task:{id:onId, seed:1001}, k:0, text:'С чего начать?'}); assert.notEqual(r2.data.action,'rest');
    const w=await store.query('ag_ix','efw|'+sid); assert.ok(w.length&&(w[0].dd|0)+(w[0].dm|0)>=1,'устройство недели');
    /* забвение стирает строки метрик ученика */
    await require('../lib/agent/privacy').forget(store,sid,{now}); for(const p of ['efw','xfr','efk']) assert.equal((await store.query('ag_ix',p+'|'+sid)).length,0,p);
  } finally{ await H.close(); }
});

test('(е2) недельные просьбы ответа, проба удержания, исходы РК', async()=>{
  const store=memoryStore(), t=Date.parse('2026-11-10T10:00:00Z');
  await PR.mark(store,'7',t,{ask:true, give:true, ua:'Mozilla/5.0 (iPhone)'}); await PR.mark(store,'7',t+36e5,{ask:true}); await PR.mark(store,'7',t,{ua:'Mozilla/5.0 (iPhone)'});
  const w=(await store.query('ag_ix','efw|7'))[0]; assert.deepEqual([w.n,w.give,w.dm],[2,1,1],'устройство за неделю — один раз');
  const ev=[at('7','rk3:fig:ans',t-30*DAY,1,0,1),at('7','rk3:fig:ans',t-29*DAY,1,0,2),at('7','rk3:perp:ans',t-3*DAY,1,0,3),at('7','rk3:perp:ans',t-2*DAY,1,0,4)];
  assert.equal(PR.pick(ev,t,'7').kind,'r28','удержание раньше переноса'); assert.equal(PR.pick(ev.slice(2),t,'7').kind,'xfer'); assert.equal(PR.pick(ev.slice(0,1),t,'7'),null);
  assert.equal(PR.pick([at('7','rk3:tsph:ans',t-3*DAY,1,0,7),at('7','rk3:tsph:ans',t-2*DAY,1,0,8)],t,'7'),null,'тема без числа ответа — ядру сверять нечего, пробы нет');
  const p=await PR.offer(store,'7',{now:t, events:async()=>ev}); assert.equal(p.t,'fig');
  assert.equal(await PR.outcome(store,'7',[{x:{t:'fig', seed:p.seed}, e:at('7','rk3:fig:ans',t,1,1,9)}],t+MIN),1); assert.equal((await store.query('ag_ix','xfr|7'))[0].sp,1,'подсказка до ответа — проба испорчена');
  assert.equal(await PR.rk(store,'7',[at('7','dz:ng1.4:ans',t,1,0,5),{sid:'7', ref:'x', kind:'hint', t, prov:'kernel'}],t),1);
  assert.equal((await store.query('ag_ix','efk|7'))[0].tp,'dz:ng1');
});

test('(ж) ночной проход → агрегаты; админ-отчёт только админу; блок группы: ≥ 5, вычитание поимённых, смена состава', async()=>{
  const {club}=require('./helpers'), c=club(), T=require('../lib/teacher');
  assert.ok((await c.call('GET','/api/admin/effect',undefined,{as:'owner'})).status>=401,'до входа — нет');
  await c.owner(); assert.equal((await c.call('GET','/api/admin/effect',undefined,{as:'owner'})).status,404,'отчёта ещё нет');
  /* синтетический класс двойника → журнал (с индексом активности) → ночной проход */
  const store=c.store, now=Date.parse('2026-12-14T12:00:00Z');
  const L=LR.create({store, now:()=>now, qmatrix:KG.qmatrix, prerequisites:KG.kcPrerequisites, kcs:KG.kcs(), errorsOf:KG.errorsOf});
  /* 12 учеников по 10 сверок за последние 60 суток (запись журнала ведёт и индекс активности 'lact|ДЕНЬ') */
  const raw=[]; const R0=(()=>{ let a=5; return ()=>{ a=(a*16807)%2147483647; return a/2147483647; }; })();
  for(let i=0;i<12;i++) raw.push({id:String(3000+i)});
  for(const s of raw){ for(let j=0;j<10;j++){ const t=now-(60-j*5)*DAY; await L.record(at(s.id,(j%2?'rk3:perp':'rk3:fig')+':ans',t,R0()<0.7?1:0,R0()<0.3?1:0,'n'+j)); } }
  const cfg=R.fromEnv({AGENT_V2:'1', AGENT_SHARE:'100', AGENT_HOLD:'0', AGENT_BREAKER:'on'});
  /* группа преподавателя: 7 участников (3 поимённых) — ячейка 7 студентов, без поимённого согласия 4 < 5 → скрыто; 7 без поимённых → видно */
  const gid='g1', put=x=>store.put('ag_ix',x), joined=now-90*DAY;
  for(const s of raw.slice(0,7)){ await put({h:'tgm|'+gid, r:s.id, uid:s.id, at:joined, cv:T.CONSENT_VER, lids:[]}); await put({h:'tmu|'+s.id, r:'0', gid}); }
  for(const s of raw.slice(0,3)) await store.update('ag_ix',{h:'tgm|'+gid, r:s.id},{nm:{v:T.NAMED_VER, at:joined}});
  for(const s of raw.slice(7)){ await put({h:'tgm|g2', r:s.id, uid:s.id, at:joined, cv:T.CONSENT_VER, lids:[]}); await put({h:'tmu|'+s.id, r:'0', gid:'g2'}); }
  const r=await N.night({store, now, cfg});
  assert.ok(r.n.on>=10,'учеников '+JSON.stringify(r.n)); assert.equal(r.groups.all.lc.on.n,r.n.on); assert.ok(r.groups.all.lc.on.lo!=null,'95 % ДИ');
  assert.equal(r.plan.ok,true); assert.equal(r.decision.final,false,'набор: решений нет'); assert.ok(r.curves.err.length===E.PLAN.opp.maxN);
  assert.equal(r.teach.groups,2);
  const week=T.doneWeeks(now,1)[0], g1=(await store.get('ag_cfg','eff|g|g1|'+week)).body, g2=(await store.get('ag_cfg','eff|g|g2|'+week)).body;
  assert.equal(g1.all.lc.on.hidden,true,'вычитание поимённых: без согласия 4 < 5 → скрыто');
  assert.equal(g2.all.lc.on.n,5,'g2: 5 студентов без поимённых — видно (порог ≥ 5)'); assert.equal(g2.all.lc.ctl.n,0,'контроля нет (holdout 0)');
  assert.ok(!JSON.stringify(g1).includes('"id"'),'в блоке нет id учеников');
  /* без поимённых в g1 (снять согласие) — пересчёт следующей недели: ячейка 7 ≥ 5 видна */
  for(const s of raw.slice(0,3)) await store.update('ag_ix',{h:'tgm|'+gid, r:s.id},{nm:null});
  const r2=await N.night({store, now:now+7*DAY, cfg}); const w2=T.doneWeeks(now+7*DAY,1)[0], g1b=(await store.get('ag_cfg','eff|g|g1|'+w2)).body;
  assert.equal(g1b.all.lc.on.n,7,'видно: 7 студентов'); assert.ok(r2.teach.groups>=1);
  /* чтение панелью: состав уменьшился после расчёта → скрыто */
  const ms=(await store.query('ag_ix','tgm|g1')).filter(m=>m.cv===T.CONSENT_VER);
  assert.equal((await N.groupBlock(store,'g1',ms,[w2])).all.lc.on.n,7);
  assert.deepEqual(await N.groupBlock(store,'g1',ms.slice(1),[w2]),{week:w2, hidden:true, why:'состав группы изменился'});
  /* админ: отчёт есть; студенту — нет */
  const g=await c.call('GET','/api/admin/effect',undefined,{as:'owner'}); assert.equal(g.status,200); assert.equal(g.data.n.on,r2.n.on); assert.ok(g.data.plan&&g.data.decision);
  await c.login(2000078,'Студент',{who:'st'}); assert.ok((await c.call('GET','/api/admin/effect',undefined,{as:'st'})).status>=401,'студенту — нет');
  assert.match(N.text(r2),/Эффект \(учит ли\)/);
});

test('(е3) режим РК преподавателя: проба «реши сам» не предлагается', async()=>{
  const store=memoryStore(), now=Date.parse('2026-11-10T10:00:00Z'), A={}, sid='4242';
  const L=LR.create({store, now:()=>now, qmatrix:KG.qmatrix, prerequisites:KG.kcPrerequisites, kcs:KG.kcs(), errorsOf:KG.errorsOf});
  for(const [j,d] of [3,2].entries()) await L.record(at(sid,'rk3:perp:ans',now-d*DAY,1,0,'r'+j));
  let rk=true; const cfg=R.fromEnv({AGENT_V2:'1', AGENT_SHARE:'100', AGENT_HOLD:'0', AGENT_BREAKER:'off', AGENT_TRANSFER:'1'});
  R.register({},A,{store, now:()=>now, cfg, fail:(s,m)=>{ throw Object.assign(new Error(String(m)),{status:s}); }, body:q=>q.body, json:(status,data)=>({status,data}), limit:async()=>{}, log:{info(){}, error(){}}, models:{reader:require('../lib/agent/runtime/fake').reader(), planner:require('../lib/agent/runtime/fake').planner()}, rk:async()=>rk?{to:now+36e5}:null});
  const get=async()=>(await A['GET /api/agent/cfg']({headers:{}},{user:{id:sid}})).data;
  assert.equal((await get()).xfer,undefined,'идёт контрольная — пробы нет');
  rk=false; const c=await get(); assert.equal(c.xfer&&c.xfer.t,'perp','после контрольной — есть');
});
