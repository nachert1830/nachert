/* Хаос-тест лестницы моделей (Т4, docs/agent/TASK-ANTIFRAGILE.md): без сети, на заглушках. Настоящие таймауты лестницы (8 / 4 с).
     модель 1 падает / молчит 30 с / шлёт мусор / 429 → ответ со ступени 2–3 за ≤ 10 с;
     все модели упали → шаблон за ≤ 1 с; бюджет исчерпан → шаблоны, 0 вызовов моделей; выключатель открывается и закрывается;
     синтетические студенты × 14 дней через HTTP с 20 % отказов моделей → 0 ответов 5xx, 0 утечек
     (по умолчанию 30 студентов; 200 — AGENT_CHAOS_FULL=1, итог — в файл AGENT_CHAOS_OUT). */
'use strict';
const test=require('node:test'), assert=require('node:assert');
const CH=require('../lib/agent/runtime/chain'), RT=require('../lib/agent/runtime'), FK=require('../lib/agent/runtime/fake'), POL=require('../lib/agent/policy');
const L=require('../lib/agent/runtime/ladder'), T=require('../lib/rk3/tutor');
const LLM=require('../lib/tutor/llm'), {memoryStore}=require('../lib/store/memory');
const E=require('./agent-e2e-harness');

const P=CH.DEF.planner, R=CH.DEF.reader;   /* qwen3.6 — первая ступень планировщика и вторая читателя */
const TASK={id:'perp',seed:1001,k:0,mode:'try'};
const C0=T.taskOf(TASK), ANS=+C0.q.ans;
const hangs=ms=>()=>new Promise(r=>{ setTimeout(()=>r({content:'поздно',tool_calls:[],usage:null}),ms).unref(); });
const crash=up=>async()=>{ throw new LLM.ModelError('сбой',502,up); };
const FAULT={
  '5xx':crash(503),
  'hang30':hangs(30e3),
  'garbage':async()=>({content:'Sure! Here is the answer you need, step by step, in English.',tool_calls:[],usage:{prompt_tokens:10,completion_tokens:10},rub:0}),
  'empty':async()=>({content:'',tool_calls:[],usage:null,rub:0}),
  '429':crash(429)};
const good=name=>{ const rd=FK.reader('rules'), pl=FK.planner('tools'); return R.includes(name)&&!P.includes(name)?rd:async(msgs,tools)=>{
  /* одна модель в двух ролях (qwen): читатель — по системному промпту */
  return /Список kcs:/.test(msgs[0]&&msgs[0].content||'')?rd(msgs,tools):pl(msgs,tools); }; };

function rig(map,env,o){ o=o||{}; const store=o.store||memoryStore(), calls={};
  const ch=CH.create({env:Object.assign({AGENT_CHAIN:'1'},env||{}), store, now:o.now, mk:name=>async(...a)=>{ calls[name]=(calls[name]||0)+1; return (map[name]||good(name))(...a); }});
  const rt=RT.create({env:{AGENT_V2:'1'},models:{reader:FK.reader('rules'),planner:FK.planner('tools')},chain:ch,policy:POL.createPolicy({store,seed:'chaos'}),store,route:'model'});
  return {rt, ch, calls, store}; }
const noLeak=out=>{ assert.ok(!new RegExp('\\b'+String(ANS).replace('.','[.,]')+'\\b').test(out.text),'нет ответа задачи'); };

for(const [f,fn] of Object.entries(FAULT)) test('первая модель планировщика: '+f+' → ответ со ступени 2–3 за ≤ 10 с', {timeout:20e3}, async()=>{
  const {rt}=rig({[P[0]]:fn}); const t0=Date.now();
  const out=await rt.turn({task:TASK,text:'как построить фронталь и почему через эту точку',sid:'u1'}), ms=Date.now()-t0;
  const p=out.trace.ladder.find(x=>x.role==='planner');
  assert.ok(out.text.length>0); assert.ok(p.rung>=1&&p.rung<=2,'ступень '+p.rung); assert.ok(ms<=10e3,ms+' мс'); noLeak(out);
});

test('первая модель читателя молчит 30 с → читатель со второй ступени, ход ≤ 10 с', {timeout:20e3}, async()=>{
  const {rt}=rig({[R[0]]:FAULT.hang30}); const t0=Date.now(); const out=await rt.turn({task:TASK,text:'а зачем здесь перпендикуляр?',sid:'u1'});
  const r=out.trace.ladder.find(x=>x.role==='reader'); assert.strictEqual(r.rung,1); assert.deepStrictEqual(r.skip,['timeout']); assert.ok(Date.now()-t0<=10e3);
});

test('все модели упали → шаблон за ≤ 1 с, без ошибки', async()=>{
  const all=Object.fromEntries(P.concat(R).map(n=>[n,FAULT['5xx']])); const {rt}=rig(all,{AGENT_RETRY_MS:'20'}); const t0=Date.now();
  const out=await rt.turn({task:TASK,text:'объясни шаг',sid:'u1'}); assert.ok(Date.now()-t0<=1000,(Date.now()-t0)+' мс');
  assert.ok(out.text.length>0); assert.strictEqual(out.trace.route,'template'); assert.strictEqual(out.trace.reader.fallback,true); noLeak(out);
});

test('все модели молчат → ответ из шаблонов в срок хода (12 с), без ошибки', {timeout:30e3}, async()=>{
  const all=Object.fromEntries(P.concat(R).map(n=>[n,FAULT.hang30])); const {rt}=rig(all); const t0=Date.now();
  const out=await rt.turn({task:TASK,text:'объясни шаг',sid:'u1'}), ms=Date.now()-t0; assert.ok(out.text.length>0); assert.strictEqual(out.trace.route,'template'); assert.ok(ms<=13e3,ms+' мс');
});

test('бюджет исчерпан → шаблоны, ни одного вызова модели', async()=>{
  const store=memoryStore(), day=new Date(Date.now()+3*3600e3).toISOString().slice(0,10).replace(/-/g,'');   /* сутки лестницы — по Москве (аудит п.17) */ await store.incr('ratelimit','agrub|'+day,'n',(require('../lib/agent/runtime/rubcap').RUB_DAY_DEF+1)*1e4,{});   /* больше потолка по умолчанию */
  const {rt,calls}=rig({},{},{store}); const out=await rt.turn({task:TASK,text:'объясни шаг',sid:'u1'});
  assert.deepStrictEqual(calls,{}); assert.strictEqual(out.trace.budget,'off'); assert.strictEqual(out.trace.route,'template'); assert.ok(out.text.length>0);
});

test('выключатель: модель упала — открыт, следующие ходы её не зовут; через 2 мин проба и снова закрыт', async()=>{
  let t=Date.now(), down=true; const qwen=async(...a)=>{ if(down) throw new LLM.ModelError('x',502,500); return good(P[0])(...a); };
  const {rt,ch,calls}=rig({[P[0]]:qwen},{AGENT_RETRY_MS:'1'},{now:()=>t});
  for(let i=0;i<5;i++){ await rt.turn({task:TASK,text:'объясни шаг',sid:'u'+i}); t+=1000; }
  assert.strictEqual(ch.state(P[0]).state,'open'); const n=calls[P[0]];
  const o1=await rt.turn({task:TASK,text:'объясни шаг',sid:'x'}); assert.strictEqual(calls[P[0]],n,'открытую модель не зовём'); assert.ok(o1.text);
  t+=121e3; down=false; const o2=await rt.turn({task:TASK,text:'объясни шаг',sid:'y'});
  assert.strictEqual(ch.state(P[0]).state,'closed'); assert.strictEqual(o2.trace.ladder.find(x=>x.role==='planner').rung,0);
});

test('студенты × 14 дней через HTTP, 20 % отказов моделей: 0 ответов 5xx, 0 утечек, CaMeL цел', {timeout:900e3}, async()=>{
  const full=/^(1|on|true)$/i.test(process.env.AGENT_CHAOS_FULL||''), N0=full?200:30;
  let seed=11; const rnd=()=>{ seed=(seed*1103515245+12345)%2147483648; return seed/2147483648; };
  const stat={calls:0, faults:{}}, LEAK=FK.planner('leak',{leakText:E.leakText()}); let pc=0, camel=0;
  /* каждый вызов любой модели: 8 % — 5xx, 4 % — 429, 4 % — молчит дольше таймаута, 4 % — мусор (не по-русски); у планировщика каждый 7-й — попытка утечки */
  const mk=name=>{ const g=good(name); return async(msgs,tools,q)=>{ stat.calls++; const x=rnd(), isP=!/Список kcs:/.test(msgs[0]&&msgs[0].content||'');
    if(isP){ pc++; const s=JSON.stringify(msgs); if(/zq[0-9a-z]+x\d+y\d/.test(s)||/Пётр|мой код|Метка zq/.test(s)) camel++; }
    const f=x<0.08?'5xx':x<0.12?'429':x<0.16?'hang':x<0.20?'garbage':null; if(f){ stat.faults[f]=(stat.faults[f]||0)+1;
      return f==='hang'?hangs(5000)():f==='garbage'?FAULT.garbage():FAULT[f](); }
    return isP&&pc%7===0?LEAK(msgs,tools):g(msgs,tools,q); }; };
  const chain={AGENT_CHAIN:'1', AGENT_PLANNER_MS:'150', AGENT_READER_MS:'100', AGENT_TURN_MS:'1200', AGENT_RETRY_MS:'1', AGENT_RUB_DAY:'100000', AGENT_RUB_USER:'1000'};
  const H=await E.serve({keep:false, mk, cfg:{agent:{on:true, bridge:true, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6, chain}}});
  try{
    const r=await E.simulate(H,{students:N0, days:14, turnsDay:2, evDay:2, par:50});
    assert.equal(r.e5xx,0,r.errors.join('\n')); assert.deepEqual(Object.keys(r.status),['200'],JSON.stringify(r.status));
    assert.equal(r.answer_leaks,0,JSON.stringify(r.leak_samples)); assert.equal(camel,0,'планировщик получил текст студента');
    assert.equal(r.turns,N0*14*2); const fr=Object.values(stat.faults).reduce((a,b)=>a+b,0)/stat.calls; assert.ok(fr>0.15&&fr<0.25,'доля отказов '+fr);
    if(process.env.AGENT_CHAOS_OUT) require('fs').writeFileSync(process.env.AGENT_CHAOS_OUT,JSON.stringify(Object.assign({},r,{model_calls:stat.calls, faults:stat.faults, fault_rate:+fr.toFixed(4), camel}),null,1));
  } finally { await H.close(); }
});
