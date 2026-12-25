/* Выпуск Мармелада-2 канарейкой (14.12): флаги в выкладке, откат, согласие, псевдонимность /out, сводка канарейки.
   (а) .github/workflows/club.yml и agent-nightly.yml: флаги выпуска — в git (V2, доля 100 % с 14.12, holdout 10 %, исходы, мост, выключатель; навигатор,
       warn, triage — выкл.); доля и holdout у функции и ночного прохода одинаковы;
   (б) откат: AGENT_SHARE=0 — все ученики в контроле, /turn и /ev — 404 всем, /out работает; доля 8 % — около 8 % учеников;
   (в) согласие (152-ФЗ): без согласия события шторки ag_* по ученику не пишутся; после согласия — пишутся;
   (г) /out псевдонимен: лишние поля (имя, текст) не сохраняются; в строках нет ничего, кроме id аккаунта и чисел исхода;
   (д) tools/agent/canary-report.js: студенты по плечам, исходы, ходы, стоимость, утечки → тревога; ничего не пишет. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('fs'), path=require('path');
const R=require('../lib/agent/route'), T=require('../lib/rk3/tutor'), E=require('./agent-e2e-harness'), AS=require('../lib/agent/store');
const CR=require('../../tools/agent/canary-report');
const {memoryStore}=require('../lib/store/memory');
const ROOT=path.join(__dirname,'..','..');
const ANS=seed=>+T.taskOf({id:'perp', seed, k:0, mode:'try'}).q.ans;

function envOf(file){ const s=fs.readFileSync(path.join(ROOT,'.github','workflows',file),'utf8'), o={};
  for(const m of s.matchAll(/^\s+(AGENT_[A-Z0-9_]+): '([^']*)'/gm)) o[m[1]]=m[2];
  /* флаги выпуска — единый файл .github/agent-flags.env (шаг «Флаги выпуска» каждого workflow пишет их в $GITHUB_ENV) */
  for(const l of fs.readFileSync(path.join(ROOT,'.github','agent-flags.env'),'utf8').split('\n')){ const m=/^\s*(AGENT_[A-Z0-9_]+)=([^#\s]*)/.exec(l); if(m) o[m[1]]=m[2]; } return o; }
async function dump(store){ const o={}; for(const t of AS.TABLES) o[t]=await store.scan(t).catch(()=>[]); return JSON.stringify(o); }

test('(а) флаги выпуска — в git: агент, доля 100 % (на всех с 14.12), holdout 0 % (25.12: агент у каждого), исходы, мост, выключатель; навигатор, warn, triage — выкл.', ()=>{
  const env=envOf('club.yml'), cfg=R.fromEnv(env);
  assert.deepEqual([cfg.on, cfg.share, cfg.hold, cfg.out, cfg.bridge, cfg.nav],[true, 100, 0, true, true, false]);
  assert.deepEqual([cfg.safety.blackbox, cfg.safety.breaker, cfg.safety.warn, cfg.safety.triage],[1, 1, 0, 0]);
  assert.deepEqual(cfg.blocked,[],'warn/triage не запрошены');
  for(const f of ['agent-nightly.yml','agent-canary.yml']){ const nt=envOf(f);
    for(const k of require('../lib/agent/safety').BUILD_FLAGS) assert.equal(nt[k],env[k],f+': '+k+' как в club.yml (плечи выключателя, привязка штампа)'); }
});

test('(б) откат AGENT_SHARE=0: агент выключен всем за одну выкладку; доля 8 % ≈ 8 % учеников', async()=>{
  const c8=R.fromEnv({AGENT_V2:'1', AGENT_SHARE:'8', AGENT_BREAKER:'on'}), c0=R.fromEnv({AGENT_V2:'1', AGENT_SHARE:'0', AGENT_BREAKER:'on'});
  let in8=0; for(let i=0;i<20000;i++){ const sid=String(1e6+i); if(R.armPure(sid,c8)!=='ctl') in8++; assert.equal(R.armPure(sid,c0),'ctl'); }
  assert.ok(in8>20000*0.07&&in8<20000*0.09,'в доле '+in8);
  /* выпуск на всех с 14.12 (флаги club.yml): 100/0 с 25.12 — агент у каждого, контрольной доли нет */
  const cA=R.fromEnv(Object.assign({AGENT_V2:'1'},require('../../tools/agent/preflight').releaseEnv())), n={ctl:0,hold:0,on:0};
  for(let i=0;i<20000;i++) n[R.armPure(String(1e6+i),cA)]++;
  assert.equal(n.ctl,0,'вне доли'); assert.equal(n.hold,0,'holdout'); assert.equal(n.on,20000,'агент у каждого'); assert.equal(cA.perAll,6000,'AGENT_TURNS_ALL'); assert.equal(cA.rubDay,150,'AGENT_RUB_DAY (14.12, решение владельца: 700 → 150)');
  const cfg=Object.assign(R.fromEnv({AGENT_V2:'1', AGENT_SHARE:'0', AGENT_OUT:'1'}),{perHour:1e6, perDay:1e6}), H=await E.serve({cfg:{agent:cfg}});
  try{ const S=await H.enroll(6, 8e6);
    for(const s of S){
      assert.equal((await H.http(s,'POST','/api/agent/turn',{task:{id:'perp', seed:1001}, k:0, text:'С чего начать?'})).status,404);
      assert.equal((await H.http(s,'POST','/api/agent/ev',{ev:[]})).status,404);
      const c=await H.http(s,'GET','/api/agent/cfg'); assert.deepEqual(Object.keys(c.data).sort(),['agent','bridge','out'],'плечо не отдаётся'); assert.equal(c.data.agent,0);
      assert.equal((await H.http(s,'POST','/api/agent/out',{ev:[{e:'res', t:'perp', seed:1001, v:ANS(1001), ok:true, h:0, src:1}]})).data.n,1); }
    assert.equal(H.planner.calls+H.reader.calls,0,'модель не вызывалась');
  } finally{ await H.close(); }
});

test('(в) согласие: без него ag_* по ученику не пишутся; после явного согласия — пишутся', async()=>{
  const store=memoryStore(), cfg=Object.assign(R.fromEnv({AGENT_V2:'1', AGENT_SHARE:'100', AGENT_HOLD:'0', AGENT_OUT:'1', AGENT_BRIDGE:'1', AGENT_BREAKER:'off'}),{perHour:1e6, perDay:1e6}), H=await E.serve({store, cfg:{agent:cfg}});
  try{ const [s]=await H.enroll(1, 8.1e6);
    const ev={ev:[{e:'ag_open', t:'perp', seed:1001, k:0, src:'self', full:0}, {e:'ag_pos', t:'perp', seed:1001, k:0, from:'peek', to:'half'}]};
    assert.equal((await H.http(s,'POST','/api/agent/ev',ev)).status,200);
    assert.ok(!/ag_open|ag_pos/.test(await dump(store)),'без согласия — ни строки событий шторки');
    const g=await H.http(s,'GET','/api/agent/consent'); assert.equal(g.data.on,false,'согласие не стоит заранее');
    assert.equal((await H.http(s,'POST','/api/agent/consent',{ver:g.data.cur, scope:'behavior'})).status,200);
    assert.equal((await H.http(s,'POST','/api/agent/ev',ev)).status,200);
    assert.ok(/ag_open/.test(await dump(store)),'после согласия — пишутся');
    assert.equal((await H.http(s,'POST','/api/agent/consent/revoke',{})).status,200);
    assert.equal((await H.http(s,'GET','/api/agent/consent')).data.on,false);
  } finally{ await H.close(); }
});

test('(г) /out псевдонимен: имя, текст и лишние поля не сохраняются', async()=>{
  const store=memoryStore(), cfg=Object.assign(R.fromEnv({AGENT_V2:'1', AGENT_SHARE:'0', AGENT_OUT:'1'}),{perHour:1e6, perDay:1e6}), H=await E.serve({store, cfg:{agent:cfg}});
  try{ const [s]=await H.enroll(1, 8.2e6);
    const r=await H.http(s,'POST','/api/agent/out',{ev:[{e:'res', t:'perp', seed:1001, v:ANS(1001), ok:true, h:0, src:1, name:'Иван Петров', text:'мой телефон 89991234567', mail:'x@y.ru'},
      {e:'ag_open', t:'perp', seed:1001, k:0, src:'self'}]});
    assert.deepEqual(r.data,{ok:true, n:1, v:1},'ag_* в /out не принимаются');
    const rows=await store.scan('ag_ev'); assert.equal(rows.length,1);
    const all=await dump(store); assert.ok(!/Иван|89991234567|x@y\.ru|Студент/.test(all),'ни имени, ни текста, ни телефона');
    const keys=Object.keys(rows[0]).filter(k=>!['assist','valid_from','recorded_at','invalidated_at','h','r','sid','ref','kind','ok','t','ts','prov','check_id','kc','err','src','h0','hints','lid','w','sp','rc','seed','v','hard','conf','id','e','k','kc0','tm','dt'].includes(k));
    assert.deepEqual(keys,[],'лишние поля в журнале: '+keys.join(', '));
  } finally{ await H.close(); }
});

test('(д) сводка канарейки: плечи, исходы, ходы, стоимость; утечка → тревога; отчёт ничего не пишет', async()=>{
  const store=memoryStore(), cfg=Object.assign(R.fromEnv({AGENT_V2:'1', AGENT_SHARE:'50', AGENT_HOLD:'0', AGENT_OUT:'1'}),{perHour:1e6, perDay:1e6}), H=await E.serve({store, cfg:{agent:cfg}, leakEvery:1});
  try{ const S=await H.enroll(16, 8.3e6), on=S.filter(s=>R.armPure(String(s.uid),cfg)==='on'), ctl=S.filter(s=>R.armPure(String(s.uid),cfg)==='ctl');
    assert.ok(on.length&&ctl.length);
    for(const s of ctl) await H.http(s,'POST','/api/agent/out',{ev:[{e:'res', t:'perp', seed:1001, v:ANS(1001), ok:true, h:0, src:1}]});
    let turns=0; for(const s of on.slice(0,3)){ await H.http(s,'POST','/api/agent/ev',{ev:[{e:'res', t:'perp', seed:1001, v:ANS(1001)+40, ok:true, h:0, src:1}]});
      for(const id of ['perp','fig','apex']) for(const k of [0,1,2]) for(const text of ['Почему здесь нормаль?','Не понимаю, что строить.','Как начать этот шаг?']){
        const r=await H.http(s,'POST','/api/agent/turn',{task:{id, seed:1001}, k, mode:'try', text, attempted:true}); assert.equal(r.status,200); turns++; } }
    const before=await dump(store), now=H.c.clock.t+1000;
    const r=await CR.report({store, now, cfg});
    assert.equal(await dump(store),before,'отчёт только читает');
    assert.equal(r.students.ctl,ctl.length); assert.ok(r.students.on>=3);
    assert.equal(r.outcomes.ctl.n,ctl.length); assert.equal(r.outcomes.ctl.kernel,ctl.length); assert.ok(r.outcomes.on.n>=3);
    assert.equal(r.turns.n,turns); assert.equal(r.turns.err,0); assert.ok(r.turns.rub>0,'стоимость вызовов модели'); assert.ok(r.turns.ms_p50!=null);
    assert.ok(H.planner.calls>0,'планировщик вызывался');
    assert.ok(r.turns.leaks>0&&r.alerts.some(a=>/утечки/.test(a)),'утечка, вырезанная guard, — тревога');
    const txt=CR.text(r); assert.match(txt,/в агенте/); assert.ok(!/s8300|83000/.test(txt),'в тексте нет id');
    const empty=await CR.report({store:memoryStore(), now, cfg}); assert.ok(empty.alerts.some(a=>/нет ни одного активного/.test(a)));
  } finally{ await H.close(); }
});

test('(е) штамп привязан к сборке: другой код или другие флаги выпуска — штамп не действует (и сброс выключателя тоже)', ()=>{
  const SF=require('../lib/agent/safety'), PFT=require('../../tools/agent/preflight');
  const GOOD={tests:{pass:10,fail:0}, bench:{answer_leaks:0,over_rung_rate:0,twin_exam:0.6,twin_exam_none:0.5},
    twin:{hyps:{a:{lo:0.001},b:{lo:0.002}}}, leaks:{text_leak:0,inject_admitted:0,admitted_poison:0}, breaker:{tripped:false}};
  const env=PFT.releaseEnv(), st={ok:true, r:GOOD, at:Date.now(), code:SF.codeHash(), flags:SF.flagsHash(env)};
  assert.equal(env.AGENT_SHARE,'100','флаги штампа — из club.yml (выпуск на всех с 14.12)'); assert.equal(env.AGENT_HOLD,'0','25.12, решение владельца: агент у каждого, без контрольной доли');
  assert.equal(SF.bound(st,env),true);
  assert.equal(SF.bound(st,Object.assign({},env,{AGENT_SHARE:'50'})),false,'другая доля');
  assert.equal(SF.bound(st,Object.assign({},env,{AGENT_NAV:'1'})),false,'другой флаг');
  assert.equal(SF.bound(Object.assign({},st,{code:'0'.repeat(64)}),env),false,'другой код');
  assert.equal(SF.bound(Object.assign({},st,{code:undefined, flags:undefined}),env),false,'штамп без привязки');
  assert.equal(SF.bound(Object.assign({},st,{r:Object.assign({},GOOD,{tests:{pass:10,fail:1}})}),env),false,'gate пересчитывается');
  assert.equal(SF.codeHash(),SF.codeHash()); assert.match(SF.codeHash(),/^[0-9a-f]{64}$/);
});

test('(ж) сводка канарейки — в базу и админу (GET /api/admin/agent/canary); в открытый лог — только «ok» / коды тревог без чисел', async()=>{
  const {club}=require('./helpers'), c=club();
  assert.equal((await c.call('GET','/api/admin/agent/canary',undefined,{as:'owner'})).status>=401,true,'до входа — нет');
  await c.owner();
  assert.equal((await c.call('GET','/api/admin/agent/canary',undefined,{as:'owner'})).status,404,'сводки ещё нет');
  const cfg=R.fromEnv({AGENT_V2:'1', AGENT_SHARE:'8', AGENT_OUT:'1'}), now=c.clock.t;
  const r=await CR.report({store:c.store, now, cfg}); await CR.save(c.store,r);
  const g=await c.call('GET','/api/admin/agent/canary',undefined,{as:'owner'}); assert.equal(g.status,200); assert.deepEqual(g.data,JSON.parse(JSON.stringify(r)));
  await c.login(2000077,'Студент',{who:'st'}); assert.ok((await c.call('GET','/api/admin/agent/canary',undefined,{as:'st'})).status>=401,'студенту — нет');
  assert.equal(CR.line(r),'тревога: no_students'); assert.ok(!/\d/.test(CR.line(r)),'в строке лога нет чисел');
  assert.equal(CR.line(Object.assign({},r,{codes:[]})),'ok');
  /* живой запуск печатает только эту строку: проверка по исходнику (полный текст и сводка прогона — не в --live) */
  const src=fs.readFileSync(path.join(ROOT,'tools','agent','canary-report.js'),'utf8'), live=src.slice(src.indexOf("if(argv.includes('--live')){\n    /*"));
  assert.ok(!/GITHUB_STEP_SUMMARY/.test(src)); assert.ok(/return 0; }\n  console\.log\(argv\.includes\('--json'\)/.test(live),'полный текст — только не в --live');
});
