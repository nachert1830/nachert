/* Мармелад-2, H: Claude Haiku 5.5 через ProxyAPI — первая ступень понимальщика и рассказчика сэндвича (флаг AGENT_FOREIGN, runtime/foreign.js).
   Порядок каждой роли: Haiku → модель Яндекса → правила / шаблон. ProxyAPI здесь — фейк (pxHttp): сети нет, ключ — строка теста.
   Вопросы написаны для теста (не вопросы студентов); ПДн в них выдуманы. Задача — perp, seed 2 (слепые наборы — seed 5 и 7 — не используются). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {memoryStore}=require('../lib/store/memory');
const ROUTE=require('../lib/agent/route'), FK=require('../lib/agent/runtime/fake'), FR=require('../lib/agent/runtime/foreign'), T=require('../lib/rk3/tutor');
const RU=require('../lib/agent/ask/sw/rules'), NR=require('../lib/agent/ask/sw/narr'), MD=require('../lib/agent/ask/sw/model'), PII=require('../lib/pii'), LLM=require('../lib/tutor/llm');

const task=(t,seed,k)=>T.taskOf({id:t, seed:seed||2, k:k||0, mode:'try'});
const sysText=m=>typeof m.content==='string'?m.content:m.content.map(p=>p.text).join('');
const resp=(status,obj)=>({ok:status>=200&&status<300, status, headers:{get:()=>'application/json'}, text:async()=>typeof obj==='string'?obj:JSON.stringify(obj)});

/* фейковый ProxyAPI: режимы по роли (u — понимальщик, n — рассказчик): ok | 500 | 429 | slow | garbage | net | invent; очередь режимов — по одному на запрос */
function proxy(o){ o=o||{}; const log=[], q={u:[].concat(o.u||'ok'), n:[].concat(o.n||'ok')}; let ctx=null;
  const http=async(url,opt)=>{ const b=JSON.parse(opt.body), role=/^Ты разбираешь/.test(sysText(b.messages[0]))?'u':'n'; log.push({url, role, body:b, headers:opt.headers});
    const mode=q[role].length>1?q[role].shift():q[role][0];
    if(mode==='net') throw new TypeError('fetch failed');
    if(mode==='slow') return new Promise((_,rej)=>{ const t=setTimeout(()=>rej(new Error('поздно')),10000); t.unref&&t.unref(); opt.signal.addEventListener('abort',()=>{ clearTimeout(t); rej(opt.signal.reason); }); });
    if(mode==='500') return resp(500,{error:{message:'upstream'}});
    if(mode==='429') return resp(429,{error:{message:'rate'}});
    const usage={prompt_tokens:3000, completion_tokens:60, prompt_tokens_details:{cached_tokens:2800}};
    let content;
    if(mode==='garbage') content='Конечно! Вот разбор вопроса без JSON.';
    else if(role==='u') content=JSON.stringify(Object.assign(RU.understand(b.messages[1].content,ctx),{src:'model'}));
    else if(mode==='invent') content=(await FK.narrator('invent')(b.messages)).content;
    else content=(await FK.narrator('good')(b.messages)).content;
    return resp(200,{choices:[{message:{content}, finish_reason:'stop'}], usage}); };
  return {http, log, ctx:c=>{ ctx=c; }}; }

/* агент: Яндекс — фейки со счётчиками (понимальщик — правила, обёрнутые в JSON; рассказчик — 'good' | 'invent'); Haiku — фейковый ProxyAPI */
function agent(o){ o=o||{}; const st=o.st||memoryStore(), c={t:Date.parse('2026-12-01T10:00:00Z')}, n={read:0, narr:0}, P=proxy(o.px);
  const reader=async msgs=>{ n.read++; if(o.yaU==='garbage') return {content:'нет', rub:0.002}; return {content:JSON.stringify(Object.assign(RU.understand(msgs[1].content,ctxNow),{src:'model'})), rub:0.002}; };
  const nar=FK.narrator(o.yaN||'good'), planner=async(m,t,x)=>{ n.narr++; return nar(m,t,x); };
  let ctxNow=null;
  const env=Object.assign({AGENT_ASK:'1', AGENT_ASK_SW:'model', AGENT_FOREIGN:'1', AGENT_FOREIGN_ROLES:'und,narr', PROXYAPI_KEY:'test-key', AGENT_FOREIGN_TIMEOUT:'900'},o.env||{});
  const cfg={on:true, ask:true, askSw:'model', askNarr:o.narr!==false, askTimeout:2000, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6, foreign:FR.cfgOf(env)};
  const G=ROUTE.agent({store:st, now:()=>c.t, cfg, models:{reader, planner}, pxHttp:P.http});
  /* единый сторож (lib/llm-gate.js): Haiku — только при согласии моста; ученик s1 по умолчанию согласился (запись моста с текущей версией текста) */
  let seeded=!!o.noConsent; const BR=require('../lib/agent/bridge'), seed=async()=>{ if(seeded) return; seeded=true; await st.put('ag_ix',{h:'cons|s1', r:'0', sid:'s1', ver:BR.CONSENT.ver, at:c.t, scope:BR.CONSENT.scope}); };
  const ask=async(C,k,text,sid,x)=>{ await seed(); c.t+=6e4; ctxNow={C, k, sel:x&&x.sel}; P.ctx(ctxNow); return G.ask.turn(Object.assign({C, k, mode:'try', text, sid:sid||'s1'},x||{})); };
  return {G, st, n, P, ask}; }

test('флаг AGENT_FOREIGN: по умолчанию выкл.; без ключа выкл.; FOREIGN_AI не смотрится и не включается; ключа нет в JSON конфигурации; club.yml и KEEP_VARS',()=>{
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_ASK_SW:'model', PROXYAPI_KEY:'k'}).foreign,null);
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_ASK_SW:'model', AGENT_FOREIGN:'0', PROXYAPI_KEY:'k'}).foreign,null);
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_ASK_SW:'model', AGENT_FOREIGN:'1'}).foreign,null);
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_FOREIGN:'1', PROXYAPI_KEY:'k'}).foreign,null);   /* без сэндвича — нечего включать */
  const c=ROUTE.fromEnv({AGENT_ASK:'1', AGENT_ASK_SW:'model', AGENT_FOREIGN:'1', PROXYAPI_KEY:'secret-k'});
  assert.ok(c.foreign); assert.equal(c.foreign.model,'anthropic/claude-haiku-5-5'); assert.equal(c.foreign.consent,false); assert.equal(c.foreign.key(),'secret-k');
  assert.doesNotMatch(JSON.stringify(c),/secret-k/);
  assert.equal(LLM.pxKey({AGENT_FOREIGN:'1', PROXYAPI_KEY:'secret-k'}),'');   /* общий выключатель сайта прежний */
  assert.equal(FR.cfgOf({AGENT_FOREIGN:'1', PROXYAPI_KEY:'k', AGENT_FOREIGN_CONSENT:'1'}).consent,true);
  const fs=require('fs'), path=require('path'), y=fs.readFileSync(path.join(__dirname,'../../.github/workflows/club.yml'),'utf8'), d=fs.readFileSync(path.join(__dirname,'../tools/deploy.js'),'utf8');
  assert.match(y,/AGENT_FOREIGN: '1'/); assert.match(y,/AGENT_FOREIGN_CONSENT: '1'/);   /* 16.12: решение владельца — Haiku разрешён */ assert.match(y,/PROXYAPI_KEY: \$\{\{ secrets\.PROXYAPI_KEY \}\}/);
  for(const v of ['FOREIGN_AI','AGENT_FOREIGN','AGENT_FOREIGN_CONSENT','AGENT_FOREIGN_TIMEOUT']) assert.match(d,new RegExp("'"+v+"'"));
  assert.match(y,/FOREIGN_AI: 'on'/);   /* 16.12: Haiku (ProxyAPI) — основная модель звезды и наставника, Яндекс — запасной */
});

test('Haiku отвечает → ВХОД и ВЫХОД — Haiku; Яндекс не зовётся; запрос — только ProxyAPI, без temperature, размышление выкл., системная часть с cache_control',async()=>{
  const C=task('perp',2,3), A=agent(), r=await A.ask(C,3,'как построить точку 1');
  assert.deepEqual(r.trace.sw.who,{u:'haiku', n:'haiku', f:[]}); assert.equal(r.trace.sw.say,'narrator');
  assert.equal(A.n.read,0); assert.equal(A.n.narr,0); assert.equal(A.P.log.length,2);
  for(const x of A.P.log){ assert.equal(x.url,LLM.PX_URL); assert.equal(x.headers.authorization,'Bearer test-key'); assert.equal(x.body.model,'anthropic/claude-haiku-5-5');
    assert.equal('temperature' in x.body,false); assert.deepEqual(x.body.thinking,{type:'disabled'}); }
  const u=A.P.log.find(x=>x.role==='u').body; assert.ok(Array.isArray(u.messages[0].content)); assert.deepEqual(u.messages[0].content[0].cache_control,{type:'ephemeral'});
  /* постоянная часть промпта — одна на все задачи (кэш промпта работает между задачами): начало до первой метки cache_control */
  const B=agent(), C2=task('perp',3,1); await B.ask(C2,1,'как построить точку 1');
  assert.equal(B.P.log.find(x=>x.role==='u').body.messages[0].content[0].text,u.messages[0].content[0].text);
  assert.ok(u.messages[0].content[0].text.length>6000);
});

test('ступени: 5xx → один повтор → Яндекс; 429 → повтор → Haiku; сеть → повтор → Яндекс; таймаут — без повтора → Яндекс; мусор → Яндекс; оба провала → правила / шаблон',async()=>{
  const C=task('perp',2,3), q='как построить точку 1';
  let A=agent({px:{u:'500', n:'500'}}), r=await A.ask(C,3,q);
  assert.deepEqual(r.trace.sw.who,{u:'yandex', n:'yandex', f:['h:http5xx','h:http5xx']}); assert.equal(A.P.log.length,4); assert.equal(A.n.read,1); assert.equal(A.n.narr,1);
  A=agent({px:{u:['429','ok'], n:['429','ok']}}); r=await A.ask(C,3,q); assert.equal(r.trace.sw.who.u,'haiku'); assert.equal(r.trace.sw.who.n,'haiku'); assert.equal(A.P.log.length,4); assert.equal(A.n.read,0);
  A=agent({px:{u:'net', n:'net'}}); r=await A.ask(C,3,q); assert.equal(r.trace.sw.who.u,'yandex'); assert.deepEqual(r.trace.sw.who.f.slice(0,1),['h:net']); assert.equal(A.P.log.length,4);
  A=agent({px:{u:'slow', n:'ok'}}); const t0=Date.now(); r=await A.ask(C,3,q);
  assert.equal(r.trace.sw.who.u,'yandex'); assert.equal(r.trace.sw.who.f[0],'h:timeout'); assert.equal(A.P.log.filter(x=>x.role==='u').length,1); assert.ok(Date.now()-t0<2500);
  assert.equal(r.trace.sw.who.n,'haiku');
  A=agent({px:{u:'garbage', n:'garbage'}}); r=await A.ask(C,3,q); assert.equal(r.trace.sw.who.u,'yandex'); assert.equal(r.trace.sw.who.f[0],'h:json'); assert.equal(r.trace.sw.who.n,'yandex');
  /* рассказчик Haiku выдумал точку и число — narr.check отверг → Яндекс; Яндекс тоже выдумал → шаблон */
  A=agent({px:{n:'invent'}}); r=await A.ask(C,3,q); assert.equal(r.trace.sw.who.n,'yandex'); assert.match(r.trace.sw.who.f.join(),/h:ядро|h:чужой_шаг$/);
  A=agent({px:{u:'500', n:'invent'}, yaU:'garbage', yaN:'invent'}); r=await A.ask(C,3,q);
  assert.equal(r.trace.sw.who.u,'rules'); assert.equal(r.trace.sw.who.n,'tpl'); assert.equal(r.trace.sw.say,'tpl'); assert.ok(r.text.length>20);
  assert.doesNotMatch(r.text,/Q″|37,5|99′/);
});

test('нет ключа / флаг выкл. → ProxyAPI не зовётся, ступени — как в S5; нет ключа в вызове → код nokey',async()=>{
  const C=task('perp',2,3), q='как построить точку 1';
  for(const env of [{AGENT_FOREIGN:'0'},{PROXYAPI_KEY:''}]){ const A=agent({env}), r=await A.ask(C,3,q);
    assert.equal(A.P.log.length,0); assert.deepEqual(r.trace.sw.who,{u:'yandex', n:'yandex', f:[]}); assert.equal(A.G.sw.foreign,false); }
  const call=FR.create({model:FR.MODEL, key:()=>'', timeout:1000},{http:async()=>{ throw new Error('не должен звать'); }});
  await assert.rejects(call([{role:'user', content:'x'}]),e=>e.code==='nokey');
  /* без флага — те же тексты, что S5 (рассказчик и понимальщик Яндекса) */
  const A=agent({env:{AGENT_FOREIGN:'0'}}), S5=ROUTE.agent({store:memoryStore(), now:()=>Date.parse('2026-12-01T10:01:00Z'), cfg:{on:true, ask:true, askSw:'model', askNarr:true, askTimeout:2000, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6},
    models:{reader:async msgs=>({content:JSON.stringify(Object.assign(RU.understand(msgs[1].content,{C, k:3}),{src:'model'}))}), planner:FK.narrator('good')}});
  for(const t of ['как построить точку 1','почему так строим D','как проверить точку 1']){ const a=await A.ask(C,3,t), b=await S5.ask.turn({C, k:3, mode:'try', text:t, sid:'s1'}); assert.equal(a.text,b.text,t); }
});

test('ПДн: в запрос понимальщику уходит ровно pii.scrub(реплики) и системная часть, не зависящая от реплики; рассказчику — ровно narr.prompt(brief) (по происхождению)',async()=>{
  const C=task('perp',2,3), A=agent();
  const q='Меня зовут Иванов Пётр Сергеевич, почта ivanov.test@example.com, тел +7 900 123-45-67, зелёненький вопрос: как построить точку 1';
  const r=await A.ask(C,3,q), U=A.P.log.find(x=>x.role==='u').body, N=A.P.log.find(x=>x.role==='n').body;
  /* понимальщик: поля тела — только служебные; сообщения — системное (из закрытых списков) + пользовательское = scrub(реплики) */
  assert.deepEqual(Object.keys(U).sort(),['max_completion_tokens','messages','model','thinking']);
  assert.equal(U.messages.length,2); assert.equal(U.messages[1].role,'user'); assert.equal(U.messages[1].content,PII.scrub(q));
  assert.equal(sysText(U.messages[0]),MD.cached('совсем другой текст',{C, k:3}).messages[0].content);
  /* значения, которые мы вложили как ПДн, не дошли ни в одном виде */
  const s=JSON.stringify(U); for(const v of ['Иванов','Пётр','Сергеевич','ivanov.test','example.com','900','123-45-67']) assert.equal(s.includes(v),false,v);
  /* рассказчик: ровно сообщения narr.prompt(brief(фактов хода)) — ни слова реплики */
  assert.deepEqual(Object.keys(N).sort(),['max_completion_tokens','messages','model','thinking']);
  assert.deepEqual(N.messages,NR.prompt(NR.brief(r.trace.sw.facts,C,3,'try')));
  const ns=JSON.stringify(N); for(const v of ['Иванов','ivanov','зелёненький','Меня','почта']) assert.equal(ns.includes(v),false,v);
});

test('согласие (AGENT_FOREIGN_CONSENT=1): без согласия моста ступень Haiku пропускается (ProxyAPI не зовётся); с согласием — Haiku',async()=>{
  const C=task('perp',2,3), BR=require('../lib/agent/bridge'), A=agent({env:{AGENT_FOREIGN_CONSENT:'1'}});
  let r=await A.ask(C,3,'как построить точку 1','nocons');
  assert.equal(A.P.log.length,0); assert.deepEqual(r.trace.sw.who,{u:'yandex', n:'yandex', f:['h:consent','h:consent']});
  await A.st.put('ag_ix',{h:'cons|yes1', r:'0', sid:'yes1', ver:BR.CONSENT.ver, at:Date.now(), scope:BR.CONSENT.scope});
  r=await A.ask(C,3,'как построить точку 1','yes1'); assert.deepEqual(r.trace.sw.who,{u:'haiku', n:'haiku', f:[]});
  /* отозванное — как нет */
  await A.st.put('ag_ix',{h:'cons|rev1', r:'0', sid:'rev1', ver:BR.CONSENT.ver, at:Date.now(), scope:BR.CONSENT.scope, revoked_at:Date.now()});
  r=await A.ask(C,3,'как построить точку 1','rev1'); assert.equal(r.trace.sw.who.u,'yandex');
});

test('₽ по фактическим токенам Haiku (кэш промпта — по цене кэша, курс TUTOR_RATE) и сводка tday от POST /api/agent/turn (hu, hn — только числа)',async()=>{
  const p=LLM.PRICES['anthropic/claude-haiku-5-5'], u={prompt_tokens:3000, completion_tokens:60, prompt_tokens_details:{cached_tokens:2800}};
  const one=(200*p.in+2800*p.cache+60*p.out)/1e6*110; assert.ok(Math.abs(FR.rub(FR.MODEL,u,110)-one)<1e-9);
  assert.ok(Math.abs(FR.rub(FR.MODEL,Object.assign({},u,{cache_creation_input_tokens:200, prompt_tokens_details:{cached_tokens:0}}),100)-(2800*p.in+200*p.in*1.25+60*p.out)/1e6*100)<1e-9);
  assert.equal(FR.rub(FR.MODEL,{cost_rub:0.05},110),0.05);
  const C=task('perp',2,3), A=agent(), r=await A.ask(C,3,'как построить точку 1'); assert.ok(Math.abs(r.trace.sw.rub-2*one)<1e-9);
  /* сквозной ход через маршрут: строка tday с hu / hn, без текста */
  const E=require('./agent-e2e-harness'), P=proxy();
  const call=FR.create(FR.cfgOf({AGENT_FOREIGN:'1', AGENT_FOREIGN_ROLES:'und,narr', PROXYAPI_KEY:'test-key'}),{http:async(url,opt)=>{ const b=JSON.parse(opt.body); P.ctx({C:T.taskOf({id:'perp', seed:2, k:3, mode:'try'}), k:3}); return P.http(url,opt); }});
  const H=await E.serve({keep:false, planner:FK.narrator('good'), foreign:call, cfg:{agent:{on:true, ask:true, askSw:'model', askNarr:true, askTimeout:2000, bridge:true, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6,
    foreign:FR.cfgOf({AGENT_FOREIGN:'1', AGENT_FOREIGN_ROLES:'und,narr', PROXYAPI_KEY:'test-key'})}}});
  try{ const S=await H.enroll(1,7.3e6), BR=require('../lib/agent/bridge');
    assert.equal((await H.http(S[0],'POST','/api/agent/consent',{ver:BR.CONSENT.ver, scope:BR.CONSENT.scope})).status,200);   /* сторож: Haiku — только с согласием моста */
    const x=await H.http(S[0],'POST','/api/agent/turn',{task:{id:'perp', seed:2}, k:3, mode:'try', text:'как построить точку 1'}); assert.equal(x.status,200);
    const rows=(await H.c.store.scan('ag_ix')).filter(y=>/^tday\|/.test(y.h)&&y.ask); assert.equal(rows.length,1);
    assert.equal(rows[0].hu,1); assert.equal(rows[0].hn,1); assert.equal(rows[0].hf,0); assert.ok(rows[0].rub>0);
    assert.doesNotMatch(JSON.stringify(rows[0]),/точку|построить/); }
  finally{ await H.close(); }
});
