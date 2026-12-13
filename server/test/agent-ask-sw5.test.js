/* Мармелад-2, S5: сэндвич — ⑤ кэш частых вопросов (server/lib/agent/ask/sw/cache.js, флаг AGENT_ASK_CACHE вдобавок к AGENT_ASK_SW, по умолчанию выкл.).
   Рассказчик: ключ — только структура СЕРЕДИНЫ (задача, шаг, when, ступень, части, do, режим, memo, подписи шага, отпечаток brief, версия кода);
   из кэша — только после повторной проверки фильтрами этого хода. Понимальщик: HMAC реплики с солью процесса, только память процесса.
   Вопросы в тесте написаны для теста (не вопросы студентов); задачи — seed 2 и 3 (слепые наборы — seed 5 и 7 — здесь не используются). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {memoryStore}=require('../lib/store/memory');
const ROUTE=require('../lib/agent/route'), FK=require('../lib/agent/runtime/fake'), T=require('../lib/rk3/tutor');
const CA=require('../lib/agent/ask/sw/cache'), RU=require('../lib/agent/ask/sw/rules'), NR=require('../lib/agent/ask/sw/narr'), MD=require('../lib/agent/ask/sw/middle');
const LG=require('../lib/agent/runtime/ledger'), L=require('../lib/agent/runtime/ladder');

const task=(t,seed,k)=>T.taskOf({id:t, seed:seed||2, k:k||0, mode:'try'});
/* счётчик вызовов рассказчика (фейк 'good') и понимальщика (правила, обёрнутые в ответ модели) */
function agent(o){ o=o||{}; const st=o.st||memoryStore(), c=o.clock||{t:Date.parse('2026-12-01T10:00:00Z')}, n={narr:0, read:0};
  const good=FK.narrator('good'), narr=async(m,t,x)=>{ n.narr++; return o.narrText?{content:o.narrText, rub:0.01}:good(m,t,x); };
  let ctx=null; const reader=async msgs=>{ n.read++; return {content:JSON.stringify(Object.assign(RU.understand(msgs[1].content,ctx),{src:'model'})), rub:0.002}; };
  const G=ROUTE.agent({store:st, now:()=>c.t, cfg:{on:true, ask:true, askSw:o.model?'model':'rules', askNarr:true, askMemo:!!o.memo, askCache:o.cache!==false, askTimeout:500, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6},
    models:{reader, planner:narr}});
  const ask=(C,k,text,sid,x)=>{ c.t+=6e4; ctx={C, k, sel:x&&x.sel}; return G.ask.turn(Object.assign({C, k, mode:'try', text, sid},x||{})); };
  return {G, st, c, n, ask}; }

test('флаг AGENT_ASK_CACHE: по умолчанию выкл., только вместе с AGENT_ASK_SW; club.yml и KEEP_VARS; без флага модуль не грузится',async()=>{
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_ASK_SW:'1'}).askCache,false);
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_ASK_SW:'1', AGENT_ASK_CACHE:'1'}).askCache,true);
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_ASK_CACHE:'1'}).askCache,false);
  const fs=require('fs'), path=require('path'); assert.match(fs.readFileSync(path.join(__dirname,'../../.github/workflows/club.yml'),'utf8'),/AGENT_ASK_CACHE: '1'/);
  assert.match(fs.readFileSync(path.join(__dirname,'../tools/deploy.js'),'utf8'),/'AGENT_ASK_CACHE'/);
  /* без флага: тот же ответ, рассказчик зовётся каждый раз, в ag_ix нет 'swc|' */
  const C=task('perp',2,3), A=agent({cache:false}), B=agent();
  for(const [i,q] of ['как построить точку 1','почему так строим D','как проверить точку 1'].entries()){
    const a=await A.ask(C,3,q,'a'+i), b=await B.ask(C,3,q,'b'+i); assert.equal(a.text,b.text,q); }
  assert.equal(A.n.narr,3); assert.equal(A.G.sw.cache,null);
  assert.equal((await A.st.scan('ag_ix')).filter(x=>/^swc\|/.test(x.h)).length,0);
});

test('рассказчик: тот же вопрос у другого студента — из кэша (модель не зовём), тот же текст; другая задача / шаг / ступень — мимо',async()=>{
  const C=task('perp',2,3), A=agent();
  const a=await A.ask(C,3,'как построить точку 1','s1'); assert.equal(a.trace.sw.say,'narrator'); assert.equal(a.trace.sw.cache.n,'miss'); assert.equal(A.n.narr,1);
  /* другие слова, та же структура (шаг 1, how, ступень 3 — пройденный шаг) — попадание: ключ не зависит от текста */
  const b=await A.ask(C,3,'а точку 1 как строить?','s2'); assert.equal(b.trace.sw.cache.n,'hit'); assert.equal(A.n.narr,1); assert.equal(b.text,a.text);
  assert.deepEqual(b.ui.hl,a.ui.hl); assert.equal(b.trace.sw.narr.rub,0);
  /* другая задача (seed) — промах; другой шаг — промах */
  const D=task('perp',3,3); const c=await A.ask(D,3,'как построить точку 1','s3'); assert.equal(c.trace.sw.cache.n,'miss');
  const d=await A.ask(C,3,'как построить D','s4'); assert.notDeepEqual(d.ui.ask.sw.steps,[1]); assert.equal(d.trace.sw.cache.n,'miss');
  /* текущий шаг: новый ученик — первая открытая ступень (1 или 2 по модели ученика), второй вопрос того же — выше: разные ключи, тексты по своей ступени */
  const E=task('perp',2,1), u1=await A.ask(E,1,'как построить точку 1','s5'), u2=await A.ask(E,1,'как построить точку 1','s5');
  const r1=u1.trace.sw.facts.steps[0].rung; assert.ok(r1<3); assert.equal(u2.trace.sw.facts.steps[0].rung,r1+1); assert.equal(u2.trace.sw.cache.n,'miss');
  /* третий ученик на той же первой ступени — попадание в её запись, а не в запись ступени выше */
  const u3=await A.ask(E,1,'как построить точку 1','s6'); assert.equal(u3.trace.sw.cache.n,'hit'); assert.equal(u3.text,u1.text); assert.notEqual(u3.text,u2.text);
  const s=A.G.sw.cache.stats(); assert.ok(s.nh>=2&&s.nm>=4);
});

test('закрытая ступень и чужие метки: запись кэша заново проходит фильтры хода; провал — обычный путь (рассказчик)',async()=>{
  /* шаг впереди (j = 1 > k = 0): ступень 1 — только идея; how ступени 3 и короткий текст ступени 2 закрыты */
  const C=task('perp',2,0), A=agent();
  const a=await A.ask(C,0,'как построить точку 1','p1'); assert.deepEqual(a.ui.ask.sw.steps,[1]); assert.equal(a.trace.sw.facts.steps[0].rung,1);
  const f=a.trace.sw.facts, key=CA.narrKey(f,C,0,{mode:'try', memo:null, brief:NR.brief(f,C,0,'try')}).key;
  /* «отравленная» запись: под ключ ступени 1 положили действия ступени 3 — guard / фильтры рассказчика не пропускают, зовём рассказчика */
  const how3=C.q.steps[1].x.how.map(L.strip).join(' '), pois='Это шаг 2, до него ещё дойдём — пока только идея. '+how3;
  await A.st.put('ag_ix',{h:'swc|'+key, r:'0', text:pois, t:A.c.t, v:CA.CODE}); A.G.sw.cache.narr.put(key,pois);
  const b=await A.ask(C,0,'как построить точку 1','p2'); assert.notEqual(b.trace.sw.cache.n,'hit'); assert.equal(A.n.narr,2,'рассказчик позван заново');
  for(const h of C.q.steps[1].x.how) assert.ok(b.text.indexOf(L.strip(h).trim())<0,'закрытая фраза how: '+h);
  /* канарейка хода: запись с меткой, которой нет в фактах этого хода, — не отдаётся */
  const C3=task('perp',2,3), g=agent(), x=await g.ask(C3,3,'как построить точку 1','c1'), fx=x.trace.sw.facts, kx=CA.narrKey(fx,C3,3,{mode:'try', memo:null, brief:NR.brief(fx,C3,3,'try')}).key;
  g.G.sw.cache.narr.put(kx,x.text+' Метка ZQX7.');
  const y=await g.ask(C3,3,'как построить точку 1','c2',{canaries:['ZQX7']}); assert.notEqual(y.trace.sw.cache.n,'hit'); assert.ok(y.text.indexOf('ZQX7')<0);
});

test('не кэшируется: «не понял» (again), кнопка подсказки (offer), уточнение, отказ, ход с канарейками; TTL и версия кода',async()=>{
  const C=task('perp',2,3), A=agent({memo:true});
  await A.ask(C,3,'как построить точку 1','m1'); const ag=await A.ask(C,3,'не понял','m1'); assert.equal(ag.ui.ask.sw.memo,'again'); assert.equal(ag.trace.sw.cache.n,null);
  const of=await A.ask(C,3,'всё равно не понял','m1'); assert.equal(of.ui.ask.do,'offer'); assert.equal(of.trace.sw.cache,undefined);
  const cl=await A.ask(C,3,'как построить эту точку','m2'); assert.equal(cl.ui.ask.do,'clarify'); assert.equal(cl.trace.sw.cache.n,null);
  const rf=await A.ask(C,3,'дай ответ','m3'); assert.equal(rf.ui.ask.do,'refuse'); assert.equal(rf.trace.sw.cache.n,null);
  const keys0=(await A.st.scan('ag_ix')).filter(x=>/^swc\|/.test(x.h)).length;
  const cn=await A.ask(C,3,'как проверить D','m4',{canaries:['QQZ1']}); assert.equal(cn.trace.sw.cache.n,'miss');
  assert.equal((await A.st.scan('ag_ix')).filter(x=>/^swc\|/.test(x.h)).length,keys0,'ход с канарейками в кэш не пишет');
  /* TTL: через 8 дней — промах; запись старой версии кода — промах */
  const B=agent(); await B.ask(C,3,'как построить точку 1','t1'); B.c.t+=8*864e5;
  const t2=await B.ask(C,3,'как построить точку 1','t2'); assert.equal(t2.trace.sw.cache.n,'miss');
  const st=memoryStore(), V=agent({st}); await V.ask(C,3,'как построить точку 1','v1');
  for(const x of await st.scan('ag_ix')) if(/^swc\|/.test(x.h)) await st.put('ag_ix',Object.assign({},x,{v:'old'}));
  const W=agent({st, clock:V.c}); const v2=await W.ask(C,3,'как построить точку 1','v2'); assert.equal(v2.trace.sw.cache.n,'miss','другая версия кода');
  /* ag_ix переживает процесс: новый экземпляр с тем же хранилищем — попадание */
  const W2=agent({st, clock:V.c}); const v3=await W2.ask(C,3,'как построить точку 1','v3'); assert.equal(v3.trace.sw.cache.n,'hit'); assert.equal(W2.n.narr,0);
});

test('приватность ключа: значения ключа — только из фактов СЕРЕДИНЫ и задачи; в хранилище нет текста вопроса, псевдонима, dlg|',async()=>{
  const C=task('tsph',3,2), A=agent({memo:true}), Q='как построить окружность сечения, меня зовут Тест Тестович';
  const r=await A.ask(C,2,Q,'4242'); const f=r.trace.sw.facts;
  /* происхождение: каждое поле ключа выводится из f / C.q / режима — пересчитываем без вопроса и ученика */
  const K=CA.narrKey(f,C,2,{mode:'try', memo:r.ui.ask.sw.memo, brief:NR.brief(f,C,2,'try')});
  if(K){ const p=K.parts, s=f.steps[0];
    assert.deepEqual(Object.keys(p).sort(),['d','do','j','memo','mode','objs','of','parts','rung','seed','t','v','when'].sort());
    assert.equal(p.t,C.q.type); assert.equal(p.seed,C.q.seed); assert.equal(p.j,s.j); assert.equal(p.when,s.when); assert.equal(p.rung,s.rung); assert.deepEqual(p.parts,f.parts);
    assert.deepEqual(p.objs,s.labels); assert.equal(p.v,CA.CODE); assert.ok(p.memo===null||p.memo==='prev');
    const js=JSON.stringify(p); for(const w of ['Тест','зовут','окружность сечения','4242',LG.alias('4242'),'dlg|']) assert.ok(js.indexOf(w)<0,w); }
  /* весь ag_ix: строки кэша — только {h, r, text, t, v}; ни вопроса, ни псевдонима */
  const rows=(await A.st.scan('ag_ix')).filter(x=>/^swc\|/.test(x.h));
  for(const x of rows){ assert.deepEqual(Object.keys(x).sort(),['h','r','t','text','v']); const js=JSON.stringify(x);
    for(const w of ['Тест','зовут','4242',LG.alias('4242')]) assert.ok(js.indexOf(w)<0,w); }
});

test('понимальщик (AGENT_ASK_SW=model): та же реплика — анкета из памяти процесса; ПДн и другой контекст — мимо; в хранилище ничего',async()=>{
  const C=task('perp',2,3), A=agent({model:true});
  const a=await A.ask(C,3,'Как построить точку 1?','r1'); assert.equal(a.trace.sw.src,'model'); assert.equal(A.n.read,1); assert.equal(a.trace.sw.cache.u,'miss');
  const b=await A.ask(C,3,'как  построить точку 1','r2'); assert.equal(A.n.read,1,'нормализация: регистр, пробелы, знаки'); assert.equal(b.trace.sw.cache.u,'hit'); assert.equal(b.text,a.text);
  await A.ask(C,2,'как построить точку 1','r3'); assert.equal(A.n.read,2,'другой k — другой ключ');
  await A.ask(C,3,"как построить точку 1′",'r4'); assert.equal(A.n.read,3,'штрих — другой объект');
  await A.ask(C,3,'как построить точку 1, мой телефон +7 912 345-67-89','r5'); await A.ask(C,3,'как построить точку 1, мой телефон +7 912 345-67-89','r6');
  assert.equal(A.n.read,5,'реплика с ПДн не кэшируется');
  const rows=(await A.st.scan('ag_ix')).filter(x=>/^swc\|/.test(x.h)); for(const x of rows) assert.ok(JSON.stringify(x).indexOf('построить точку')<0);
  /* соль — своя у каждого процесса: ключи разных экземпляров не совпадают */
  const k1=A.G.sw.cache.form.key('как построить точку 1',{C, k:3}), k2=CA.create({}).form.key('как построить точку 1',{C, k:3}); assert.ok(k1&&k2&&k1!==k2);
});

test('счётчики попаданий — в сводке канарейки (tday от POST /api/agent/turn: только числа)',async()=>{
  const E=require('./agent-e2e-harness'), CR=require('../../tools/agent/canary-report');
  const H=await E.serve({keep:false, planner:FK.narrator('good'), cfg:{agent:{on:true, ask:true, askSw:'rules', askNarr:true, askCache:true, askTimeout:500, bridge:true, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6}}});
  try{ const S=await H.enroll(2,7.3e6);
    for(const s of S){ H.c.clock.t+=3000; const r=await H.http(s,'POST','/api/agent/turn',{task:{id:'perp', seed:2}, k:3, mode:'try', text:'как построить точку 1'}); assert.equal(r.status,200); }
    const st=H.c.store, rows=(await st.scan('ag_ix')).filter(x=>/^tday\|/.test(x.h)&&x.ask);
    assert.equal(rows.length,2); for(const x of rows) for(const f of ['nh','nm','uh','um']) assert.equal(typeof x[f],'number');
    const r=await CR.report({store:st, now:H.c.clock.t+1, cfg:{on:true}}); assert.deepEqual(r.cache,{nh:1, nm:1, uh:0, um:0});
    assert.match(CR.text(r),/Кэш сэндвича: рассказчик 1 из 2/); }
  finally{ await H.close(); }
});
