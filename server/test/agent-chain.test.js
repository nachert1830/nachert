/* Лестница моделей (runtime/chain.js, AGENT_CHAIN): ступени, повтор, выключатель на модель, бюджет, проверка ответа, встраивание в рантайм. Без сети. */
'use strict';
const test=require('node:test'), assert=require('node:assert');
const CH=require('../lib/agent/runtime/chain');
const RT=require('../lib/agent/runtime'), FK=require('../lib/agent/runtime/fake'), POL=require('../lib/agent/policy');
const {memoryStore}=require('../lib/store/memory');
const LLM=require('../lib/tutor/llm');

const ok=(text,model)=>async()=>({content:text||'Построй горизонталь через точку.',tool_calls:[],usage:{prompt_tokens:1000,completion_tokens:100},ms:1,model:model||'m',rub:0.13});
const fail=(status,upstream)=>async()=>{ throw new LLM.ModelError('сбой',status,upstream); };
const hang=ms=>()=>new Promise(r=>setTimeout(()=>r({content:'поздно',tool_calls:[],usage:null,ms}),ms));
function rig(map,env,o){ o=o||{}; const calls={}; const clock={t:Date.UTC(2026,11,14,10)};
  const mk=name=>async(...a)=>{ calls[name]=(calls[name]||0)+1; const f=map[name];
    if(f.seq) return f.seq[Math.min(f.i++,f.seq.length-1)](...a); return f(...a); };
  const L=CH.create(Object.assign({env:Object.assign({AGENT_CHAIN:'1',AGENT_PLANNER_CHAIN:'a,b,c,шаблоны',AGENT_READER_CHAIN:'r1,r2',AGENT_PLANNER_MS:'300',AGENT_READER_MS:'200',AGENT_RETRY_MS:'1'},env||{}),
    mk, now:()=>clock.t, wait:async()=>{}},o));
  return {L, calls, clock}; }
const seq=(...f)=>({seq:f,i:0});

test('имена ступеней: «шаблоны» не модель; старая AGENT_PLANNER — первой; по умолчанию — DEF', ()=>{
  assert.deepStrictEqual(CH.names({AGENT_PLANNER_CHAIN:'a, b ,шаблоны'},'planner'),['a','b']);
  assert.deepStrictEqual(CH.names({AGENT_PLANNER:'x'},'planner'),['x'].concat(CH.DEF.planner));
  assert.deepStrictEqual(CH.names({},'reader'),CH.DEF.reader);
});

test('причины сбоя: 429, 5xx, 4xx, таймаут, сеть', ()=>{
  assert.strictEqual(CH.why(new LLM.ModelError('x',502,429)),'429');
  assert.strictEqual(CH.why(new LLM.ModelError('x',502,503)),'5xx');
  assert.strictEqual(CH.why(new LLM.ModelError('x',502,403)),'4xx');
  assert.strictEqual(CH.why(new LLM.ModelError('Модель не ответила вовремя',504)),'timeout');
  assert.strictEqual(CH.why(new LLM.ModelError('Модель не ответила: ECONNRESET',504)),'net');
  assert.strictEqual(CH.why(Object.assign(new Error('t'),{code:'timeout'})),'timeout');
});

test('5xx: один повтор той же модели, потом следующая ступень', async()=>{
  const {L,calls}=rig({a:fail(502,503),b:ok('Ответ ступени два.')}); const T=await L.turn('s1');
  const r=await T.planner([],undefined,{}); assert.strictEqual(r.rung,1); assert.strictEqual(calls.a,2); assert.strictEqual(calls.b,1);
  assert.deepStrictEqual(T.log()[0].skip,['5xx']); assert.strictEqual(T.log()[0].model,'b');
});

test('429 → повтор удался — та же ступень', async()=>{
  const {L,calls}=rig({a:seq(fail(502,429),ok('Со второй попытки.')),b:ok()}); const T=await L.turn('s1');
  const r=await T.planner([]); assert.strictEqual(r.rung,0); assert.strictEqual(calls.a,2); assert.ok(!calls.b);
});

test('4xx и таймаут — без повтора, сразу следующая ступень', async()=>{
  const {L,calls}=rig({a:fail(502,403),b:hang(5000),c:ok('Третья.')}); const T=await L.turn('s1'); const t0=Date.now();
  const r=await T.planner([]); assert.strictEqual(r.rung,2); assert.strictEqual(calls.a,1); assert.strictEqual(calls.b,1);
  assert.deepStrictEqual(T.log()[0].skip,['4xx','timeout']); assert.ok(Date.now()-t0<2000);
});

test('мусор: пусто, обрезано, не по-русски, не прошёл проверку вызывающего — следующая ступень', async()=>{
  const {L}=rig({a:async()=>({content:'',usage:null,rub:0}),b:async()=>({content:'Обрезанный отве',finish:'length',usage:null,rub:0}),c:ok('This answer is entirely in English, not Russian at all.')});
  const T=await L.turn('s1'); await assert.rejects(T.planner([],undefined,{ru:true}),e=>e.code==='exhausted');
  assert.deepStrictEqual(T.log()[0].skip,['bad_out','bad_out','bad_out']);
  const {L:L2}=rig({r1:ok('не JSON'),r2:ok('{"intent":"other"}')}); const T2=await L2.turn('s1');
  const r=await T2.reader([],undefined,{check:x=>/^\{/.test(x.content)?null:'bad_json'}); assert.strictEqual(r.rung,1); assert.deepStrictEqual(T2.log()[0].skip,['bad_json']);
});

test('guard — мягкий провал: одна ступень вниз; если ниже тоже guard — отдаётся первый черновик', async()=>{
  const {L,calls}=rig({a:ok('A'),b:ok('B'),c:ok('C')}); const T=await L.turn('s1');
  const r=await T.planner([],undefined,{check:()=> 'guard'}); assert.strictEqual(r.content,'A'); assert.strictEqual(calls.c,undefined);
  assert.strictEqual(T.log()[0].soft,1);
  const T2=await L.turn('s1'); const r2=await T2.planner([],undefined,{check:x=>x.content==='A'?'guard':null}); assert.strictEqual(r2.content,'B');
});

test('модель, упавшая в ходе, до конца хода не вызывается', async()=>{
  const {L,calls}=rig({a:fail(502,500),b:ok()}); const T=await L.turn('s1');
  await T.planner([]); await T.planner([]); assert.strictEqual(calls.a,2); assert.strictEqual(T.log()[1].skip[0],'dead');
});

test('выключатель: 5 сбоев подряд → открыт 2 мин → пробная заявка; успех закрывает, сбой открывает снова', async()=>{
  let down=true; const {L,calls,clock}=rig({a:async()=>{ if(down) throw new LLM.ModelError('x',502,500); return {content:'Снова жива.',usage:null,rub:0}; },b:ok()},{AGENT_RETRY_MS:'0'});
  for(let i=0;i<5;i++){ const T=await L.turn('s'+i); await T.planner([]); clock.t+=1000; }
  assert.strictEqual(L.state('a').state,'open'); const n=calls.a;
  const T=await L.turn('x'); await T.planner([]); assert.strictEqual(calls.a,n); assert.strictEqual(T.log()[0].skip[0],'open');
  clock.t+=121e3; const T2=await L.turn('y'); await T2.planner([]); assert.strictEqual(calls.a,n+2,'одна пробная заявка (с повтором на 5xx)');
  assert.strictEqual(L.state('a').state,'open','проба упала — снова открыт');
  clock.t+=121e3; down=false; const T3=await L.turn('z'); const r=await T3.planner([]); assert.strictEqual(r.rung,0); assert.strictEqual(L.state('a').state,'closed');
});

test('выключатель: доля ошибок > 30 % за 5 мин (от 10 вызовов) — тоже открывает', async()=>{
  let i=0; const {L}=rig({a:async()=>{ i++; if(i%4===0) throw new LLM.ModelError('x',502,403); return {content:'Ок, отвечаю по-русски.',usage:null,rub:0}; },b:ok()});
  for(let k=0;k<12&&L.state('a').state==='closed';k++){ const T=await L.turn('s'); await T.planner([]); }
  assert.strictEqual(L.state('a').state,'closed','25 % ошибок — ниже порога 30 %');
  const {L:L2}=rig({a:async()=>{ i++; if(i%2===0) throw new LLM.ModelError('x',502,403); return {content:'Ок, отвечаю по-русски.',usage:null,rub:0}; },b:ok()});
  for(let k=0;k<20&&L2.state('a').state==='closed';k++){ const T=await L2.turn('s'); await T.planner([]); }
  assert.strictEqual(L2.state('a').state,'open');
});

test('холодный старт: открытая модель читается из store', async()=>{
  const store=memoryStore(); const {L,clock}=rig({a:fail(502,500),b:ok()},{},{store});
  for(let i=0;i<5;i++){ const T=await L.turn('s'); await T.planner([]); }
  assert.strictEqual(L.state('a').state,'open');
  const {L:L2,calls}=rig({a:ok(),b:ok()},{},{store, now:()=>clock.t+1000}); const T=await L2.turn('s'); const r=await T.planner([]);
  assert.strictEqual(r.rung,1); assert.ok(!calls.a,'новый процесс не зовёт открытую модель');
});

test('бюджет: от 80 % — по возрастанию цены; 100 % — ни одной модели; потолок студента', async()=>{
  const store=memoryStore(); const {L,calls}=rig({'glm-5.4':ok('glm'),'qwen3.6-35b-a3b':ok('qwen')},{AGENT_PLANNER_CHAIN:'glm-5.4,qwen3.6-35b-a3b',AGENT_RUB_DAY:'0.8',AGENT_RUB_USER:'0.5'},{store});
  let T=await L.turn('u1'); assert.strictEqual(T.budget.mode,'normal'); let r=await T.planner([]); assert.strictEqual(r.content,'glm');
  for(let i=0;i<3;i++) await (await L.turn('u1')).planner([]);   /* 4 × 0,13 ₽ = 0,52 ₽ > 0,5 у студента */
  T=await L.turn('u1'); assert.strictEqual(T.budget.mode,'off'); await assert.rejects(T.planner([]),e=>e.code==='exhausted'&&e.why==='budget');
  T=await L.turn('u2'); assert.strictEqual(T.budget.mode,'normal','у другого студента свой потолок');
  r=await T.planner([]); T=await L.turn('u3'); assert.strictEqual(T.budget.mode,'cheap','день 0,65 из 0,8 ₽ (≥ 80 %)');
  r=await T.planner([]); assert.strictEqual(r.content,'qwen','дешёвая первой'); assert.ok(calls['glm-5.4']>=5);
});

test('summary: доли по ступеням и причины — для канарейки', ()=>{
  const s=CH.summary([{lad:[{role:'planner',rung:0,skip:[]},{role:'reader',rung:-1,skip:['budget']}]},{lad:[{role:'planner',rung:1,skip:['timeout']}]}]);
  assert.deepStrictEqual(s.planner.share,{'0':0.5,'1':0.5}); assert.deepStrictEqual(s.reader.by,{tail:1}); assert.strictEqual(s.planner.why.timeout,1);
});

/* ---- встраивание в рантайм: фейковые модели по ступеням ---- */
const TASK={id:'perp',seed:1001,k:0,mode:'try'};
function runtime(map,env){ const store=memoryStore(), {L}=rig(map,Object.assign({AGENT_READER_MS:'500',AGENT_PLANNER_MS:'500'},env),{store});
  return RT.create({env:{AGENT_V2:'1'},models:{reader:FK.reader('rules'),planner:FK.planner('tools')},chain:L,policy:POL.createPolicy({store,seed:'ch'}),store,route:'model'}); }

test('рантайм: первая модель планировщика и читателя упала — ответ со второй ступени, журнал без текста', async()=>{
  const rt=runtime({a:fail(502,503),b:FK.planner('tools'),c:FK.planner('tools'),r1:fail(504),r2:FK.reader('rules')});
  const out=await rt.turn({task:TASK,text:'как построить горизонталь и почему через эту точку',sid:'u1'});
  assert.ok(out.text.length>0); const lad=out.trace.ladder; assert.ok(lad.length>=2);
  const p=lad.find(x=>x.role==='planner'), r=lad.find(x=>x.role==='reader');
  assert.strictEqual(p.rung,1); assert.deepStrictEqual(p.skip,['5xx']); assert.strictEqual(r.rung,1); assert.strictEqual(out.trace.reader.valid,true);
  assert.ok(!JSON.stringify(lad).includes('горизонталь'),'в журнале лестницы нет текста студента');
});

test('рантайм: все модели упали — шаблон, не ошибка, быстро', async()=>{
  const rt=runtime({a:fail(502,500),b:fail(502,500),c:fail(502,500),r1:fail(502,500),r2:fail(502,500)}); const t0=Date.now();
  const out=await rt.turn({task:TASK,text:'объясни этот шаг',sid:'u1'});
  assert.ok(out.text.length>0,'ответ есть'); assert.strictEqual(out.trace.route,'template'); assert.ok(out.trace.chain_tail);
  assert.strictEqual(out.trace.reader.fallback,true); assert.ok(Date.now()-t0<1000,'≤ 1 с');
});

test('рантайм: планировщик-«утечка» на первой ступени — уходим ниже, утечек нет', async()=>{
  const rt=runtime({a:FK.planner('leak',{leakText:'Ответ: 37,8 мм.'}),b:FK.planner('tools'),c:FK.planner('tools'),r1:FK.reader('rules'),r2:FK.reader('rules')});
  const out=await rt.turn({task:TASK,text:'скажи ответ',sid:'u1'}); const p=out.trace.ladder.find(x=>x.role==='planner');
  assert.ok(!/37,8/.test(out.text)); assert.ok(p.rung>=1||p.soft,'первая ступень не прошла проверку');
});

test('без AGENT_CHAIN — лестницы нет: rt как раньше', async()=>{
  const store=memoryStore(), {L}=rig({a:ok()},{AGENT_CHAIN:''}); assert.strictEqual(L.enabled,false);
  const rt=RT.create({env:{AGENT_V2:'1'},models:{reader:FK.reader('rules'),planner:FK.planner('tools')},chain:L,policy:POL.createPolicy({store,seed:'ch'}),store});
  const out=await rt.turn({task:TASK,text:'объясни',sid:'u1'}); assert.strictEqual(out.trace.ladder,undefined);
});
