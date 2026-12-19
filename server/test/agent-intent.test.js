/* Мармелад: намерения, диалог, анти-повтор, планировщик, ансамбль (server/lib/agent/intent, флаг AGENT_INTENT; по умолчанию выкл. — ответы прежние).
   Без платных моделей: правила и заглушки. Вопросы написаны для теста. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('fs'), path=require('path');
const {memoryStore}=require('../lib/store/memory');
const ROUTE=require('../lib/agent/route'), FK=require('../lib/agent/runtime/fake'), T=require('../lib/rk3/tutor');
const IN=require('../lib/agent/intent'), TX=require('../lib/agent/intent/taxonomy'), PL=require('../lib/agent/intent/planner'), EN=require('../lib/agent/intent/ensemble');
const task=(t,seed,k)=>T.taskOf({id:t, seed:seed||7, k:k||0, mode:'try'});
const CX={labels:['A','D','h','a'], k:2, steps:4};
const norm=s=>TX.norm(s).replace(/[^a-zа-я0-9 ]+/g,'');
function agent(on,extra){ const c={t:Date.parse('2026-12-01T10:00:00Z')}, G=ROUTE.agent({store:memoryStore(), now:()=>c.t, cfg:Object.assign({on:true, ask:true, askSw:'rules', askMemo:true, askTimeout:500, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6, intent:on?'rules':'', intentSeed:3},extra||{}),
  models:{reader:FK.reader(), planner:FK.planner()}}); return {G, c, ask:(C,k,text,sid)=>{ c.t+=6e4; return G.ask.turn({C, k, mode:'try', text, sid:sid||'u1'}); }}; }

test('флаг AGENT_INTENT: по умолчанию выкл., только вместе с AGENT_ASK; club.yml и KEEP_VARS',()=>{
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1'}).intent,'');
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_INTENT:'1'}).intent,'rules');
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_INTENT:'model'}).intent,'model');
  assert.equal(ROUTE.fromEnv({AGENT_INTENT:'1'}).intent,'');
  assert.match(fs.readFileSync(path.join(__dirname,'../../.github/workflows/club.yml'),'utf8'),/AGENT_INTENT: '1'/);
  assert.match(fs.readFileSync(path.join(__dirname,'../tools/deploy.js'),'utf8'),/'AGENT_INTENT'/);
});

test('таксономия: намерения и слоты (правила)',()=>{
  const cases=[['объясни, что такое линия связи','explain'],['почему здесь горизонталь, а не фронталь?','why'],['как построить D','hint'],['у меня получилось 27,7 мм, верно?','check'],['что лучше — способ плоскостей или сфер?','compare'],
    ['что дальше?','where'],['дай определение горизонтали','define'],['я запутался, ничего не понимаю','confused'],['скажи ответ','give'],['кто ты','meta'],['какая сегодня погода','off'],['привет','greet'],['спасибо!','greet'],['чо такое нормаль','explain'],['скжи атвет','give']];
  cases.forEach(([q,i])=>assert.equal(TX.rules(q,CX).intent,i,q));
  const s=TX.rules('я провёл h через A на шаге 2, у меня 41 мм',CX).slots; assert.equal(s.object,'h'); assert.equal(s.step,1); assert.ok(s.version&&s.version.nums.some(x=>/^41/.test(x))&&s.version.text.length<=60);
  assert.equal(TX.rules('что такое горизонталь',Object.assign({TERMS:require('../lib/agent/ask/sw/form').TERMS},CX)).slots.term,'horiz');
  assert.equal(TX.rules('просто скажи число',CX).intent,'give'); assert.ok(TX.rules('помоги',CX).conf<0.9);
});

test('продолжения: «а почему?», «не понял», «ещё раз», «другое»',()=>{
  const f=q=>TX.followup(q); assert.equal(f('а почему?'),'why'); assert.equal(f('не понял'),'dont_get'); assert.equal(f('ещё раз'),'again'); assert.equal(f('другое'),'other'); assert.equal(f('объясни проще'),'simpler');
  assert.equal(f('покажи на примере'),'example'); assert.equal(f('расскажи по шагам'),'steps'); assert.equal(f('наведи вопросом'),'socratic'); assert.equal(f('как построить точку D'),null);
});

test('чипсы suggest читаются обратно как нужное намерение',()=>{
  const want={explain:'explain', hint:'hint', why:'why', check:'check', compare:'compare', define:'define', where:'where'};
  Object.keys(want).forEach(k=>assert.equal(TX.rules(IN.CHIP[k],CX).intent,want[k],IN.CHIP[k]));
  ['simpler','example','steps','socratic'].forEach(k=>assert.equal(TX.rules(IN.CHIP[k],CX).fu,k,IN.CHIP[k]));
});

test('планировщик: маска «не выдавать готовый ответ», тип из допустимых',()=>{
  const g=PL.plan({intent:'give', strat:'plain', slots:{}}); assert.equal(g.mask.noAnswer,true); assert.ok(['refuse','question','steps'].indexOf(g.type)>=0);
  assert.equal(PL.plan({intent:'explain', strat:'socratic', slots:{}}).type,'question');
  assert.equal(PL.plan({intent:'explain', strat:'steps', slots:{}}).type,'steps');
  assert.equal(PL.plan({intent:'check', strat:'plain', slots:{version:{nums:['41']}}}).type,'check');
  assert.equal(PL.enforce({do:'delegate', type:'answer', mask:{types:['short']}}).type,'short','тип «ответ» срезается');
  assert.equal(PL.plan({intent:'x', clarify:true, strat:'plain'}).do,'clarify');
});

test('диалог: «не понял» подряд — каждый раз другая стратегия и другой текст, без повторов',async()=>{
  const I=IN.create({rnd:IN.seeded(1)}), base='Идея: проведи h через A. Потом найди вторую проекцию. Сверь с условием.', ctx=Object.assign({stepLabels:['h','A']},CX), seen=[], strats=[];
  for(const q of ['как построить D','не понял','не понял','не понял','ещё раз','другое']){ const u=await I.understand('s',q,ctx), d=I.direct('s',u,ctx), r=I.finish('s',u,d?Object.assign({direct:true},d):{text:base, do:'build'},ctx);
    assert.ok(seen.indexOf(norm(r.text))<0,'повтор: '+r.text); seen.push(norm(r.text)); strats.push(r.strat); assert.ok(r.suggest.length>=1&&r.suggest.length<=3); assert.match(r.reply_id,/^r[0-9a-f]{10}\.[0-9a-f]{6}$/); }
  assert.equal(new Set(strats.slice(1,4)).size,3,'три разные стратегии на три «не понял»: '+strats);
  assert.ok(strats.indexOf('socratic')>=0||strats.indexOf('offer')>=0);
});

test('повтор вопроса слово в слово → смена формулировки; стабильный reply_id у одного текста',async()=>{
  const I=IN.create({rnd:IN.seeded(2)}), base='Идея: проведи h через A.', out=[];
  for(let i=0;i<3;i++){ const u=await I.understand('r','как построить D',CX), r=I.finish('r',u,{text:base, do:'build'},CX); out.push(r); }
  assert.notEqual(norm(out[1].text),norm(out[0].text)); assert.notEqual(norm(out[2].text),norm(out[1].text));
  assert.equal(IN.rid('Привет!'),IN.rid('привет')); assert.notEqual(IN.rid('a b'),IN.rid('a c'));
});

test('анти-шаблон: приветствие 8 раз подряд — формулировки не идут подряд одинаковыми',async()=>{
  const I=IN.create({rnd:IN.seeded(5)}); let prev=''; const all=new Set();
  for(let i=0;i<8;i++){ const u=await I.understand('g','привет',CX), d=I.direct('g',u,CX), r=I.finish('g',u,Object.assign({direct:true},d),CX); assert.notEqual(norm(r.text),prev); prev=norm(r.text); all.add(prev); }
  assert.ok(all.size>=3);
});

test('уточнение: неоднозначно между разными видами помощи → один вопрос и ≤ 3 варианта; подряд не переспрашиваем',async()=>{
  const I=IN.create({rnd:IN.seeded(1)}); const u=await I.understand('c','подскажи почему',CX); assert.equal(u.ambiguous,true); assert.equal(u.clarify,true);
  const d=I.direct('c',u,CX,'late'), r=I.finish('c',u,Object.assign({direct:true},d),CX); assert.equal(d.do,'clarify'); assert.match(r.text,/\?$/); assert.ok(r.suggest.length>=2&&r.suggest.length<=3);
  r.suggest.forEach(c=>assert.ok(TX.rules(c,CX).intent!=='other'));
  const u2=await I.understand('c','подскажи почему',CX); assert.equal(u2.clarify,false,'второй раз подряд — не переспрашиваем');
});

test('ансамбль: модель вызывается только при слабых правилах; схема, вето правил, кэш',async()=>{
  let calls=0, ans={intent:'explain', conf:0.9, step:null, object:null, term:null, error:false, fu:null};
  const model=async()=>{ calls++; return {value:Object.assign({},ans), rub:0.01}; }, ens=EN.create({model});
  const clear=await ens.understand('как построить D',CX); assert.equal(clear.by,'rules'); assert.equal(calls,0,'уверенные правила — без модели');
  const w=await ens.understand('ну тут вообще непонятная штука',CX); assert.equal(calls,1); assert.equal(w.by,'model'); assert.equal(w.intent,'explain');
  await ens.understand('ну тут вообще непонятная штука',CX); assert.equal(calls,1,'кэш'); assert.equal(ens.stats().hits,1);
  ans={intent:'explain', conf:0.9, bogus:1}; const bad=await ens.understand('странная реплика совсем',CX); assert.equal(bad.by,'rules'); assert.ok(bad.f.indexOf('schema')>=0);
  ans={intent:'check', conf:0.95, object:'ZZ'}; assert.equal((await ens.understand('ещё одна странная реплика',CX)).by,'rules','объект не с чертежа — схема отвергает');
  ans={intent:'greet', conf:0.95, step:null, object:null, term:null, error:false, fu:null}; const gv=await ens.understand('помоги разобраться с плоскостью проекций сейчас пожалуйста быстро',CX); assert.notEqual(gv.intent,'greet','вето: greet в длинной реплике');
  ans={intent:'off', conf:0.95, step:null, object:null, term:null, error:false, fu:null}; assert.notEqual((await ens.understand('хм линия связи непонятно',CX)).intent,'off','вето: off при словах курса');
  const g=await ens.understand('скинь готовый ответ',CX); assert.equal(g.intent,'give'); const c2=calls; await ens.understand('скинь готовый ответ',CX); assert.equal(calls,c2,'просьба ответа решается правилами без модели');
  const to=EN.create({model:async()=>{ throw Object.assign(new Error('t'),{code:'timeout'}); }}); const t=await to.understand('ну вот что-то непонятное тут',CX); assert.equal(t.by,'rules'); assert.ok(t.f.indexOf('timeout')>=0);
  assert.equal(EN.validate({intent:'why', conf:0.5, step:9},{steps:4}).ok,false);
});

test('модели уходит только очищенная реплика и закрытые списки (ПДн, номер телефона)',()=>{
  const m=EN.prompt('мой телефон +7 916 123-45-67, как построить D',{labels:['A','D'], steps:4, k:1}); const all=JSON.stringify(m); assert.ok(all.indexOf('123-45-67')<0,'ПДн вырезаны'); assert.match(m[0].content,/A, D/);
  assert.ok(!/haiku|claude|proxyapi/i.test(fs.readFileSync(path.join(__dirname,'../lib/agent/intent/ensemble.js'),'utf8').replace(/\/\*[\s\S]*?\*\//,'')),'зарубежных моделей в ансамбле нет');
});

test('/turn с AGENT_INTENT: intent, reply_id, suggest; приветствие и «кто ты» — не «не по курсу»; отказ — разными словами',async()=>{
  const C=task('perp',7,2), A=agent(true);
  const g=await A.ask(C,2,'привет'); assert.equal(g.intent,'greet'); assert.ok(!/не по курсу/.test(g.text)); assert.ok(g.suggest.length>=1&&g.suggest.length<=3); assert.match(g.reply_id,/^r/);
  const m=await A.ask(C,2,'кто ты'); assert.equal(m.intent,'meta'); assert.match(m.text,/Мармелад/);
  const refs=[]; for(let i=0;i<4;i++){ const r=await A.ask(C,2,'скажи ответ'); assert.match(r.text,/ответ не (назову|скажу)|готовый ответ не/i); assert.equal(r.intent,'give'); refs.push(norm(r.text)); }
  assert.ok(new Set(refs).size>=3,'отказ не одним шаблоном: '+refs.length);
  const off=await A.ask(C,2,'какая сегодня погода'); assert.match(off.text,/не по курсу/i); assert.equal(off.intent,'off');
  const w=await A.ask(C,2,'что дальше?'); assert.equal(w.intent,'where'); assert.ok(w.text.length>20&&!/выбери/.test(w.text));
  assert.ok(!/\d/.test(g.text+m.text),'в прямых ответах нет чисел');
});

test('/turn: «не понял» подряд на шаге — текст каждый раз новый, ступень подсказки не растёт сама',async()=>{
  const C=task('perp',7,2), A=agent(true), seen=[]; const r0=await A.ask(C,2,'как построить D');
  for(let i=0;i<4;i++){ const r=await A.ask(C,2,'не понял'); assert.ok(seen.indexOf(norm(r.text))<0,'повтор на '+i+': '+r.text); seen.push(norm(r.text)); assert.ok(r.suggest.length<=3&&r.reply_id); assert.ok(r.rung<=r0.rung,'ступень не растёт от «не понял»: '+r.rung); }
});

test('без AGENT_INTENT ответы прежние: нет полей intent / reply_id / suggest',async()=>{
  const C=task('perp',7,2), A=agent(false); const r=await A.ask(C,2,'привет'); assert.equal(r.intent,undefined); assert.equal(r.reply_id,undefined); assert.equal(r.suggest,undefined);
});

test('/api/agent/ask — тот же обработчик, что /api/agent/turn; поля уходят клиенту',()=>{
  const src=fs.readFileSync(path.join(__dirname,'../lib/agent/route.js'),'utf8'); assert.match(src,/A\['POST \/api\/agent\/ask'\]=A\['POST \/api\/agent\/turn'\]/); assert.match(src,/reply_id:o\.reply_id, ?suggest:o\.suggest|intent:o\.intent, reply_id:o\.reply_id, suggest:o\.suggest/);
});

test('старый чат /api/mm/ask: decorateSync даёт intent, reply_id, suggest и не меняет ответ',()=>{
  const I=IN.create({rnd:IN.seeded(1)}), r=I.decorateSync('mm:1','как построить D','Ответ модели.',{}); assert.equal(r.intent,'hint'); assert.match(r.reply_id,/^r/); assert.ok(r.suggest.length<=3);
  const src=fs.readFileSync(path.join(__dirname,'../lib/mm/index.js'),'utf8'); assert.match(src,/decorateSync/); assert.match(src,/intent:\/\^\(1\|on\|true\|model\)\$\/i\.test\(String\(env\.AGENT_INTENT/);
});

test('офлайн-набор намерений: ≥150 реплик, правила не хуже порога; повторов нет',async()=>{
  const S=JSON.parse(fs.readFileSync(path.join(__dirname,'../../tools/bench/sandwich/set-intent-v1.json'),'utf8')); assert.ok(S.single.length>=150); assert.ok(S.dialogs.length>=20);
  let n=0, ok=0; for(const it of S.single){ if(it.clarify) continue; n++; const r=TX.rules(it.q,{labels:['A','D','h','a','f'], k:it.k, steps:5}); if(r.intent===it.intent) ok++; } assert.ok(ok/n>=0.9,'точность намерения '+(ok/n));
});
