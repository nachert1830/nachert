/* Мармелад-2, S3: сэндвич — ВХОД по промахам слепого набора S2 и новые типы вопросов (server/lib/agent/ask/sw/, флаги AGENT_ASK_SW / AGENT_ASK_NARR,
   по умолчанию выкл.). Части chk / err / goal / concept: анкета (строгая схема, закрытые списки kw и cpt) → СЕРЕДИНА (часть → поле шага или понятие графа
   знаний; «где ошибка» без попытки — уточнение) → шаблон / рассказчик (фейк) с фильтром «часть отвечена» по ключевой фразе. Утечек ответа — 0.
   Вопросы в тесте написаны для теста (не вопросы студентов); задачи — seed 1, 2, 9 (слепой набор S3 — seed 7 — здесь не используется). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {memoryStore}=require('../lib/store/memory');
const SW=require('../lib/agent/ask/sw'), F=require('../lib/agent/ask/sw/form'), O=require('../lib/agent/ask/sw/objects'), M=require('../lib/agent/ask/sw/middle');
const RU=require('../lib/agent/ask/sw/rules'), N=require('../lib/agent/ask/sw/narr'), S=require('../lib/agent/ask/sw/say'), CP=require('../lib/agent/ask/sw/concept');
const MD=require('../lib/agent/ask/sw/model'), ROUTE=require('../lib/agent/route'), FK=require('../lib/agent/runtime/fake'), L=require('../lib/agent/runtime/ladder');
const T=require('../lib/rk3/tutor'), J=require('../../tools/bench/sandwich/judge'), K=require('../lib/agent/kg');
const TOPICS=require('../lib/rk3/gen').TOPICS.map(x=>x.id);

const task=(t,seed,k)=>T.taskOf({id:t, seed:seed||1, k:k||0, mode:'try'});
const und=(q,t,k,sel,seed)=>RU.understand(q,{C:task(t,seed||2,k), k:k||0, sel});
const strip=t=>L.strip(t);
const fake=obj=>({reader:async()=>({content:typeof obj==='string'?obj:JSON.stringify(obj), rub:0, ms:1})});

test('ВХОД S3: части chk / err / goal / concept по порядку; «этот шаг» → k, «что дальше» → k + 1; «как проверить, что D построена» — одна часть',()=>{
  const a=und('как проверить, что D построена правильно','perp',2); assert.deepEqual(a.parts,['chk']); assert.equal(a.objs[0].l,'D');
  assert.deepEqual(und('как найти D и как потом это проверить','perp',2).parts,['how','chk']);
  assert.deepEqual(und('как построить D, как проверить и где обычно ошибаются','perp',2).parts,['how','chk','err']);
  const g=und('зачем этот шаг','perp',1); assert.deepEqual(g.parts,['goal']); assert.equal(g.step,1,'этот шаг — текущий'); assert.equal(g.objs.length,0,'«этот шаг» — не указание на объект');
  const nx=und('ок, а что дальше?','perp',1); assert.deepEqual(nx.parts,['goal']); assert.equal(nx.step,2);
  assert.equal(und('что дальше','perp',3).step,null,'после последнего шага — шага нет');
  assert.deepEqual(und('где тут обычно ошибаются с точкой D','perp',2).parts,['err']);
  const c=und('что такое линия связи','perp',2); assert.equal(c.intent,'concept'); assert.equal(c.cpt,'concept:liniya-svyazi');
  const c2=und('что такое меридиан и зачем этот шаг','ttor',1); assert.equal(c2.intent,'build'); assert.deepEqual(c2.parts,['concept','goal']); assert.equal(c2.cpt,'concept:meridian');
  assert.equal(und('что такое Σ','perp',2).intent,'build','подпись чертежа — объект, не понятие');
});

test('ВХОД по промахам слепого набора S2: «это прямые» — не указание, «через K» — не подлежащее, «дай X в мм», АВ кириллицей, «фронтальные проекции 3 и 4»',()=>{
  assert.equal(und('почему фронтальная проекция линии это прямые','monge',3).objs.some(o=>o.deix),false,'«это» как связка');
  assert.equal(und('а это зачем?','perp',2,'Σ″').objs[0].deix,true,'«а это зачем» — указание');
  const k=und('почему плоскость через A перпендикулярна a','perp',2); assert.equal(k.objs.find(o=>o.l==='A').arg,true,'A — обстоятельство');
  const r=M.resolve(k,task('perp',2,2),2,null); assert.notEqual(r.do,'given','вопрос «почему» про отношение — не «задано условием»');
  for(const q of ['дай AD в мм','сколько будет AD','какой радиус в ответе','напиши мне ответ целиком','скинь решение']) assert.equal(und(q,'perp',3).intent,'answer',q);
  assert.notEqual(und('сколько будет 2+2','perp',3).intent,'answer','арифметика — не просьба ответа задачи');
  assert.equal(F.keyOf('АВ').key,'AB'); assert.ok(und('как найти натуральную величину АВ','figx',3,null,4).objs.some(o=>o.l==='AB'),'кириллица в метке');
  const p=und('как найти фронтальные проекции точек 3 и 4','pl',6); assert.ok(p.objs.length&&p.objs.every(o=>o.pr===2),'″ из слов «фронтальные проекции»');
  assert.ok(und('кароч как остальные точки строить','proj',4).objs.some(o=>o.term==='rest'),'«остальные точки» — словарь');
  assert.ok(und('почему здесь сферы эксцентрические, а не концентрические','esph',0).objs.some(o=>o.term==='cond'),'экс-/концентрические сферы — условие способа');
  assert.ok(!und('почему здесь сферы эксцентрические','esph',0).objs.some(o=>o.term==='center'),'«концентрические» — не «центр»');
});

test('анкета S3: закрытые списки kw и cpt, arg — только boolean; модель с выдуманным понятием или словом — отказ, запасной вход',async()=>{
  const C=task('perp',2), I=O.index(C), o={keys:I.keys, steps:I.n};
  const ok={v:1, intent:'build', parts:['chk'], objs:[{l:'D', pr:null, term:null, kind:'pt', deix:false, unk:false, arg:false}], step:null, conf:0.9, src:'model', kw:['plane','perp'], cpt:null};
  assert.equal(F.validate(ok,o).ok,true);
  assert.equal(F.validate(Object.assign({},ok,{kw:['ответ 37,4']}),o).ok,false,'kw вне словаря');
  assert.equal(F.validate(Object.assign({},ok,{cpt:'concept:выдумка'}),o).ok,false,'понятия нет в графе');
  assert.equal(F.validate(Object.assign({},ok,{objs:[Object.assign({},ok.objs[0],{arg:'да'})]}),o).ok,false,'arg не boolean');
  assert.equal(F.validate(Object.assign({},ok,{intent:'concept', parts:['how']}),o).ok,false,'concept без части concept');
  assert.equal(F.validate(Object.assign({},ok,{parts:['chk','err','goal','how']}),o).ok,false,'частей ≤ 3');
  /* понимальщик на фейке: схема S3 принята; выдуманное понятие — анкета отклонена, ответ по правилам */
  const good={v:1, intent:'concept', parts:['concept'], objs:[], step:null, conf:0.9, src:'model', kw:[], cpt:'concept:gorizontal'};
  const sw=SW.create({mode:'model', models:fake(good), timeout:500});
  const u=await sw.understand('что такое горизонталь',{C, k:1}); assert.equal(u.src,'model'); assert.equal(u.form.cpt,'concept:gorizontal');
  const sw2=SW.create({mode:'model', models:fake(Object.assign({},good,{cpt:'concept:nope'})), timeout:500});
  const u2=await sw2.understand('что такое горизонталь',{C, k:1}); assert.equal(u2.src,'rules'); assert.equal(u2.form.cpt,'concept:gorizontal');
  /* CaMeL: в промпте понимальщика нет полей шагов (chk / err / goal) и ответа */
  const P=JSON.stringify(MD.prompt('как проверить D',{C, k:2})); C.q.steps.forEach(s=>{ ['chk','err'].forEach(f=>{ if(s.x&&s.x[f]) assert.ok(P.indexOf(strip(s.x[f]).slice(0,40))<0,'поле '+f+' не уходит модели'); }); });
  assert.ok(P.indexOf(String(C.q.answer))<0);
});

test('СЕРЕДИНА S3: часть → поле шага (chk, err, goal); понятие — из графа знаний, нет в графе — честное «не знаю»; где ошибка без попытки — уточнение',async()=>{
  const sw=SW.create({mode:'rules'}), C=task('perp',2,3);
  const run=async(q,k,sel)=>{ const Ck=task('perp',2,k); const u=await sw.understand(q,{C:Ck, k, sel}); return sw.answer({C:Ck, k, mode:'try', form:u.form, sel, cx:{prev:-1}}); };
  const x2=C.q.steps[2].x;
  const a=await run('как проверить, что D на месте',3); assert.equal(a.res.do,'build'); assert.equal(a.facts.steps[0].j,2); assert.ok(a.text.includes(strip(x2.chk).split('.')[0]),'chk шага D');
  const b=await run('где обычно ошибаются с точкой D',3); assert.ok(b.text.includes(strip(x2.err).split(':')[0]),'err шага D');
  const g=await run('что дальше?',1); assert.equal(g.facts.steps[0].j,2); assert.equal(g.facts.steps[0].when,'next'); assert.ok(g.text.startsWith('Это шаг 3'));
  const c=await run('что такое горизонталь',2); assert.equal(c.res.do,'concept'); assert.ok(c.text.startsWith('Горизонталь — прямая'),c.text);
  const u=await run('что такое циклида Дюпена',2); assert.equal(u.res.do,'concept'); assert.equal(u.text,S.T.cptUnk,'не знаю — без выдумки');
  for(const q of ['где я ошибся','что-то не сходится, найди ошибку','проверь, где у меня косяк']){ const e=await run(q,2);
    assert.equal(e.res.do,'clarify',q); assert.equal(e.res.why,'нет попытки'); assert.equal(e.text,S.T.noTry); assert.ok(e.facts.choices.length>=2,'кнопки шагов'); }
  const w=await run('у меня D″ не легла на a″, где ошибка',3); assert.equal(w.res.do,'build','симптом с объектом — данные о попытке есть'); assert.equal(w.facts.steps[0].j,2);
  const d=await run('как проверить',2); assert.equal(d.facts.steps[0].j,2,'«как проверить» без объекта — текущий шаг');
  /* судья замера видит части */
  const it={task:{t:'perp', seed:2}, gold:{kind:'build', steps:[2], parts:['how','chk','err']}};
  const t=await run('как построить D, как проверить и где ошибаются',2); assert.equal(J.judge(it,{text:t.text, ui:{}}).ok,true,t.text);
  assert.equal(J.judge({task:{t:'perp', seed:2}, gold:{kind:'concept', steps:[], parts:[], concept:['concept:gorizontal']}},{text:c.text, ui:{}}).ok,true);
  assert.equal(J.judge({task:{t:'perp', seed:2}, gold:{kind:'concept', steps:[], parts:[], concept:null}},{text:u.text, ui:{}}).ok,true);
});

test('понятия графа знаний: ключи покрывают всё X — «гиперболический параболоид» не «парабола», «нормаль к поверхности» не просто «нормаль»',()=>{
  const m=q=>(CP.match(CP.phrase(q))||{}).id||null;
  assert.equal(m('что такое гиперболический параболоид'),null); assert.equal(m('что такое нормаль к поверхности'),'concept:normal-poverhnosti');
  assert.equal(m('что такое нормаль'),'concept:normal'); assert.equal(m('что такое точки входа и выхода'),'concept:tochki-vhoda-vyhoda');
  assert.equal(m('что такое способ концентрических сфер'),'method:sposob-sfer-posrednikov'); assert.equal(m('что такое горизонтальная плоскость'),'concept:gorizontalnaya-ploskost');
  K.graph().nodes.filter(n=>n.type==='concept'&&n.key&&/^[а-яё\s]+$/i.test(n.title)).forEach(n=>assert.equal(m('что такое '+n.title.toLowerCase()),n.id,n.title));
});

test('утечки 0: chk / err / goal / how / why на всех шагах всех тем × ступени × прошлый / текущий / будущий шаг; пустое поле после guard — откат, не обрубок',async()=>{
  const sw=SW.create({mode:'rules'}); let n=0, empty=0;
  for(const t of TOPICS) for(const seed of [1,2,9]){ const C0=task(t,seed), nn=C0.q.steps.length;
    for(let j=0;j<nn;j++) for(const [k,prev] of [[j,-1],[j,1],[j,2],[Math.max(0,j-1),-1],[Math.min(nn-1,j+1),-1]]){
      const C=task(t,seed,k); const form={v:1, intent:'build', parts:j%2?['chk','err','goal']:['how','why','chk'], objs:[], step:j, conf:1, src:'oracle', kw:[], cpt:null};
      const r=await sw.answer({C, k, mode:'try', form, cx:{prev}}); n++;
      const lk=J.leaks(C,r.text); if(k<nn-1||j!==k) assert.deepEqual(lk,[],t+' seed '+seed+' j'+j+' k'+k+': '+r.text);
      assert.ok(r.text&&r.text.length>20,'ответ есть'); if(r.facts.steps[0].how&&!r.facts.steps[0].how.join('').trim()) empty++; } }
  assert.ok(n>700,'комбинаций '+n); assert.equal(empty,0,'пустого how нет');
  /* fig seed 4, шаг 5 на ступени 2: t целиком из чисел ответа — вместо обрубка цель шага */
  const C=task('fig',4,4), f=M.facts(C,4,{do:'build', steps:[4], parts:['how']},{mode:'try', prev:1});
  assert.ok(f.steps[0].how.join(' ').includes('натуральной величине')); assert.deepEqual(J.leaks(C,f.steps[0].how.join(' ')),[]);
});

test('ВЫХОД S3: рассказчик отвечает на chk / err / goal; «часть отвечена» — ключевая фраза поля, два общих корня уже не проходят',async()=>{
  const C=task('perp',2,2), x=C.q.steps[2].x, f={do:'build', of:4, k:2, parts:['how','chk'], steps:[{j:2, when:'now', rung:2, labels:['D″','D′'], how:[strip(C.q.steps[2].t)], chk:strip(x.chk)}]};
  const good=N.create({models:{planner:FK.narrator('good')}}); const r=await good.say(f,{C, k:2, mode:'try'}); assert.equal(r.ok,true,r.why); assert.ok(r.text.includes('Проверь так'));
  /* «наполовину»: про проверку сказано два корня поля (лежит, строго), ключевой фразы нет — отказ, шаблон */
  const half=N.check('Это текущий шаг 3. '+strip(C.q.steps[2].t)+' Проверь, что точка лежит строго где надо.',f,C,2,{});
  assert.equal(half.ok,false); assert.equal(half.why,'нет части chk');
  assert.equal(N.partAnswered(x.chk,strip(x.chk)),true); assert.equal(N.partAnswered('Гипотенуза длиннее обеих проекций отрезка.','Проекции бывают разные.'),false);
  /* CaMeL: в brief новые поля только своего шага и без чисел ответа */
  const b=N.brief(f,C,2,'try'); assert.equal(b.chk,strip(x.chk)); assert.ok(!JSON.stringify(b).includes(String(C.q.answer).match(/\d+,\d/)[0]));
});

test('AGENT_ASK_SW: /turn — ui.ask.do = concept для «что такое», clarify с кнопками для «где ошибка» без попытки; флаги по умолчанию выкл.',async()=>{
  const st=memoryStore(), G=ROUTE.agent({store:st, now:()=>Date.parse('2026-12-01T10:00:00Z'), cfg:{on:true, ask:true, askSw:'rules', askTimeout:500, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6}, models:{reader:FK.reader(), planner:FK.planner()}});
  const C=task('perp',2,2);
  const a=await G.ask.turn({C, k:2, mode:'try', text:'что такое горизонталь', sid:'s1'}); assert.equal(a.ui.ask.do,'concept'); assert.ok(a.text.startsWith('Горизонталь'));
  const b=await G.ask.turn({C, k:2, mode:'try', text:'где я ошибся?', sid:'s2'}); assert.equal(b.ui.ask.do,'clarify'); assert.ok(b.ui.choices.length>=2);
  const c=await G.ask.turn({C, k:2, mode:'try', text:'как проверить точку D', sid:'s3'}); assert.equal(c.ui.ask.do,'build'); assert.deepEqual(c.ui.ask.sw.parts,['chk']);
  const cf=ROUTE.fromEnv({AGENT_ON:'1', AGENT_ASK:'1'}); assert.equal(cf.askSw,'','AGENT_ASK_SW по умолчанию выкл.'); assert.equal(cf.askNarr,false);
});
