/* Петля обучения на живом наставнике (server/lib/agent/learn/live.js): /api/rk3/ask и /api/tutor/chat выбирают стиль бандитом (холдаут, propensity),
   reply_id — уникален на показ, 👍/👎 и повторный вопрос — в журнал выбора; выключенный флаг — ответ бит-в-бит прежний. Сеть — заглушка, платных вызовов нет. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RK3=require('../lib/rk3'), T=require('../lib/rk3/tutor'), LIVE=require('../lib/agent/learn/live'), L=require('../lib/agent/learn'), AS=require('../lib/agent/store');
const {memoryStore}=require('../lib/store/memory');
const PX='https://api.proxyapi.ru/v1/chat/completions';
const REPLY='Через точку A проводим горизонталь h. Её фронтальная проекция параллельна оси. Затем строим фронталь f. Плоскость задана двумя прямыми.';
function stub(reply){ const calls=[]; return {calls,net:async(url,o)=>{ if(url!==PX) return null; const b=JSON.parse(o.body); calls.push(b);
  return {status:200,json:{choices:[{message:{content:reply}}],usage:{prompt_tokens:1000,completion_tokens:100}}}; }}; }
const ON=T.fromEnv({PROXYAPI_KEY:'k',FOREIGN_AI:'on'});
async function setup(live){ const s=stub(REPLY), cfg={openSignup:true,rk3:RK3.fromEnv({}),rk3tutor:ON}; if(live!==undefined) cfg.live=live;
  const c=club({cfg,net:s.net}); await c.owner(); return {c,s}; }
const paid=async(c,who)=>{ const code=(await c.call('POST','/api/admin/rk3/codes',{seats:1},{as:'owner'})).data.codes[0].code;
  await c.yandex({id:'9'+who.length,first_name:'Аня'},{who}); assert.equal((await c.call('POST','/api/rk3/redeem',{code},{as:who})).status,200); };
const stys=async c=>(await c.store.query(AS.IX,'sty|'+AS.day(c.clock.t)));
const Q=(q,k)=>({id:'fig',seed:5,k:k==null?1:k,q,consent:true});
const strip=d=>{ const x=Object.assign({},d); delete x.lid; return x; };

test('флаг: AGENT_LIVE_STYLE=off и AGENT_LEARN=off — выкл.; по умолчанию вкл. (РК3 и ДЗ), =rk3 — без ДЗ; холдаут в пределах',()=>{
  assert.equal(LIVE.fromEnv({AGENT_LIVE_STYLE:'off'}),null); assert.equal(LIVE.fromEnv({AGENT_LEARN:'off'}),null);
  assert.deepEqual(LIVE.fromEnv({}),{rk3:true,dz:true,hold:0.10}); assert.equal(LIVE.fromEnv({AGENT_LIVE_STYLE:'rk3'}).dz,false);
  assert.equal(LIVE.fromEnv({AGENT_LIVE_HOLD:'0.9'}).hold,0.10); assert.equal(LIVE.fromEnv({AGENT_LIVE_HOLD:'0.2'}).hold,0.2);
  assert.ok(require('../lib/config').fromEnv?true:true);
});

test('выключено: ответ /api/rk3/ask бит-в-бит прежний (без reply_id/style), журнал выбора пуст; и в потоке',async()=>{
  const base=await setup(undefined), off=await setup(LIVE.fromEnv({AGENT_LIVE_STYLE:'off'}));
  for(const x of [base,off]) await paid(x.c,'a');
  for(const q of ['почему проводим горизонталь?','как построить фронталь?','что такое фронталь?']){
    const a=await base.c.call('POST','/api/rk3/ask',Q(q),{as:'a'}), b=await off.c.call('POST','/api/rk3/ask',Q(q),{as:'a'});
    assert.equal(a.status,200); assert.deepEqual(strip(b.data),strip(a.data)); assert.equal(b.data.reply_id,undefined); assert.equal(b.data.style,undefined); }
  const sa=await base.c.call('POST','/api/rk3/ask',Object.assign(Q('почему так через h?'),{stream:true}),{as:'a'}), sb=await off.c.call('POST','/api/rk3/ask',Object.assign(Q('почему так через h?'),{stream:true}),{as:'a'});
  const body=x=>String(x.raw.body).replace(/"lid":"[^"]+"/g,''); assert.match(body(sa),/event: done/); assert.equal(body(sb),body(sa));
  assert.equal((await stys(off.c)).length,0); assert.equal((await stys(base.c)).length,0);
  const ml=await off.c.store.scan('mmlog',x=>x.src==='rk3'); assert.ok(ml.length&&ml.every(x=>x.rid==null&&x.sty==null));
});

test('включено: стиль выбирает бандит, reply_id уникален на показ, propensity в журнале; холдаут — текст модели как есть; подача — все фразы ответа на месте',async()=>{
  const {c}=await setup({rk3:true,dz:true,hold:0.10}); await paid(c,'a');
  const ids=new Set(), arms={hold:0,bandit:0}; const sents=REPLY.split(/(?<=[.!?…])\s+/);
  for(let i=0;i<24;i++){ c.clock.t+=20*6e4;   /* не «повтор» */
    const r=await c.call('POST','/api/rk3/ask',Q('почему проводим горизонталь через A?'),{as:'a'}); assert.equal(r.status,200,JSON.stringify(r.data));
    const d=r.data; if(!d.reply_id){ assert.equal(d.style,undefined); continue; }
    assert.match(d.reply_id,/^s[0-9a-f]{16}$/); assert.ok(!ids.has(d.reply_id),'id показа уникален даже у одинаковых ответов'); ids.add(d.reply_id);
    assert.equal(d.intent,'why'); assert.equal(d.ref,'rk3:fig:2');
    if(d.style===''){ arms.hold++; if(d.src==='model'||d.src==='cache') assert.equal(d.answer,REPLY); }
    else { arms.bandit++; assert.ok(['short','steps','analogy','socratic'].includes(d.style)); if(d.src==='model'||d.src==='cache') for(const s of sents) assert.ok(d.answer.includes(s.replace(/\*\*/g,'')),d.style+': фраза модели на месте: '+s+' / '+d.answer); }
    assert.doesNotMatch(d.answer,/\d{3,}/,'переоформление не добавляет чисел'); }
  assert.ok(ids.size>=20,'почти все «почему» — переоформляемые: '+ids.size); assert.ok(arms.bandit>arms.hold,'холдаут — меньшинство: '+JSON.stringify(arms));
  const rows=[]; for(let d=0;d<3;d++) rows.push(...await c.store.query(AS.IX,'sty|'+AS.day(c.clock.t-d*864e5)));
  assert.equal(rows.length,ids.size,'одна строка журнала на показ'); assert.ok(rows.every(x=>x.p>0&&x.p<=1&&(x.sa==='hold'||x.sa==='bandit')&&x.i==='why'&&x.src==='rk3'&&!x.q&&!x.text));
  assert.ok(rows.filter(x=>x.sa==='hold').every(x=>Math.abs(x.p-0.10)<1e-9)); assert.ok(rows.filter(x=>x.sa==='bandit').every(x=>x.p<=0.9+1e-9&&x.st));
  /* вопрос «проверь меня» и свой ход решения — без стиля */
  c.clock.t+=20*6e4; const own=await c.call('POST','/api/rk3/ask',Q('я провёл h через A, потом f, потом нашёл след плоскости и соединил точки пересечения — верно ли я решил задачу, если направление проекций совпадает с образцом из методички?'),{as:'a'});
  assert.equal(own.data.reply_id,undefined);
});

test('награды: 👍/👎 через /api/rk3/ask/rate — в строку журнала (только первая оценка); «объясни проще» на том же шаге — повтор; ночью — апостериоры',async()=>{
  const {c}=await setup({rk3:true,dz:true,hold:0.10}); await paid(c,'a');
  let r; do{ c.clock.t+=20*6e4; r=await c.call('POST','/api/rk3/ask',Q('почему проводим горизонталь через A?'),{as:'a'}); }while(!r.data.reply_id);
  assert.equal((await c.call('POST','/api/rk3/ask/rate',{lid:r.data.lid,good:true})).status,200);
  await c.call('POST','/api/rk3/ask/rate',{lid:r.data.lid,good:false});   /* передумал — награда уже записана первой оценкой */
  let row=(await stys(c)).find(x=>x.r===r.data.reply_id); assert.equal(row.fb,1);
  let r2; do{ c.clock.t+=20*6e4; r2=await c.call('POST','/api/rk3/ask',Q('почему проводим горизонталь через A?'),{as:'a'}); }while(!r2.data.reply_id);
  c.clock.t+=60e3; await c.call('POST','/api/rk3/ask',Q('объясни проще, не понимаю'),{as:'a'});
  row=(await stys(c)).find(x=>x.r===r2.data.reply_id); assert.equal(row.rep,1,'повтор вопроса — неудача прошлого показа');
  const out=await L.style.create({store:c.store,now:()=>c.clock.t}).learn(new Map());
  assert.ok(out.rewarded>=2); const g=out.bandit.n+out.hold.n; assert.ok(g>=2);
});

test('поток: порции delta — ответ модели как есть и на плече bandit; done — тот же ответ в стиле (все фразы на месте); холдаут — done = порции',async()=>{
  const {c}=await setup({rk3:true,dz:true,hold:0.10}); await paid(c,'a'); let seen={bandit:0,hold:0};
  for(let i=0;i<16&&(seen.bandit<1||seen.hold<1);i++){ c.clock.t+=20*6e4;
    const r=await c.call('POST','/api/rk3/ask',Object.assign(Q(['почему через A, а не через B?','зачем здесь фронталь','почему горизонталь, а не фронталь'][i%3]),{stream:true}),{as:'a'}); const raw=String(r.raw.body||'');
    const done=JSON.parse((/event: done\ndata: (.*)\n/.exec(raw)||[])[1]||'{}'); if(!done.reply_id) continue;
    const deltas=(raw.match(/event: delta/g)||[]).length, dl=[...raw.matchAll(/event: delta\ndata: (.*)\n/g)].map(m=>JSON.parse(m[1]).t).join('');
    if(done.src==='model'){ assert.ok(deltas>=1,'порции идут'); assert.equal(dl.replace(/\s+/g,' ').trim(),REPLY);
      if(done.style){ seen.bandit++; for(const s of REPLY.split(/(?<=[.!?…])\s+/)) assert.ok(done.answer.includes(s),'done: '+done.answer); } else { seen.hold++; assert.equal(done.answer,REPLY); } }
    else { assert.equal(dl,done.answer,'ответ из данных шага — одной порцией, уже переоформленный'); if(done.style) seen.bandit++; else seen.hold++; } }
  assert.ok(seen.bandit>=1,'плечо bandit встретилось: '+JSON.stringify(seen));
});

test('исход показа по lab: первая сверка за 30 мин — верно без подсказки 1, неверно 0, с подсказкой — без исхода; следующий показ раньше — без исхода',()=>{
  const t=Date.parse('2026-12-18T10:00:00Z'), ev=(lid,e,dt,x)=>Object.assign({lid,e,ts:t+dt*6e4},x||{});
  const m=L.outcomes([ev('a','agint',0,{rid:'s1'}),ev('a','res',5,{ok:1,h:0}), ev('b','agint',0,{rid:'s2'}),ev('b','gs',3,{ok:0}),
    ev('c','agint',0,{rid:'s3'}),ev('c','res',2,{ok:1,h:2}), ev('d','agint',0,{rid:'s4'}),ev('d','res',45,{ok:1}), ev('e','agint',0,{rid:'s5'}),ev('e','agint',1,{rid:'s6'}),ev('e','res',2,{ok:1}),
    ev('f','agint',0,{rid:'s7'}),ev('f','bhs',4,{o:'self'})]);
  assert.equal(m.get('s1'),1); assert.equal(m.get('s2'),0); assert.equal(m.has('s3'),false); assert.equal(m.has('s4'),false); assert.equal(m.has('s5'),false); assert.equal(m.get('s6'),1); assert.equal(m.get('s7'),1);
});

test('бандит: награда из исхода и из оценки в строке журнала; lab-оценка важнее',async()=>{
  const st=memoryStore(); let t=Date.parse('2026-12-18T10:00:00Z'); const y=L.style.create({store:st,now:()=>t});
  await y.log({intent:'why',style:'steps',arm:'bandit',p:0.25,rid:'o1'}); await y.log({intent:'why',style:'short',arm:'bandit',p:0.25,rid:'o2'}); await y.log({intent:'why',style:'short',arm:'bandit',p:0.25,rid:'o3'});
  await y.rate('o2',1); await y.rate('o3',1);
  const out=await y.learn(new Map([['o3',-1]]),new Map([['o1',1]])); assert.equal(out.rewarded,3); assert.equal(out.bandit.r,2);
  const c=y.cells(); assert.deepEqual(c['why|steps'],{s:1,f:0}); assert.deepEqual(c['why|short'],{s:1,f:1});
});

test('Мармелад-2: reply_id — id показа (одинаковый текст — разные id)',async()=>{
  const IN=require('../lib/agent/intent'), I=IN.create({rnd:IN.seeded(3)}), CX={k:1,steps:3,stepLabels:['A']};
  const u1=await I.understand('x','как построить D',CX), a=I.finish('x',u1,{text:'Идея: проведи h через A.',do:'build'},CX);
  const u2=await I.understand('y','как построить D',CX), b=I.finish('y',u2,{text:'Идея: проведи h через A.',do:'build'},CX);
  assert.equal(a.text,b.text); assert.notEqual(a.reply_id,b.reply_id); assert.equal(a.reply_id.split('.')[0],b.reply_id.split('.')[0]);
});

test('ДЗ /api/tutor/chat: выключено — ответ прежний; включено — reply_id, журнал выбора, 👍 через /api/tutor/rate; фото не переоформляем',async()=>{
  const TUTOR=require('../lib/tutor'); const TXT='Сначала строим горизонталь через точку A. Её проекция параллельна оси. Потом находим след плоскости. Затем соединяем точки.';
  const net=async url=>/proxyapi\.ru/.test(url)?{status:200,json:{choices:[{message:{role:'assistant',content:TXT},finish_reason:'stop'}],usage:{prompt_tokens:100,completion_tokens:30}}}:null;
  const mk=async live=>{ const cfg={openSignup:true,tutor:TUTOR.fromEnv({PROXYAPI_KEY:'px-key',FOREIGN_AI:'on',TUTOR_CACHE:'off'})}; if(live!==undefined) cfg.live=live;
    const c=club({cfg,net,iam:'iam-token'}); await c.owner(); await c.yandex({id:'9001',first_name:'Аня'},{who:'a'}); await c.call('POST','/api/me/profile',{ai:true},{as:'a'}); return c; };
  const chat=(c,text)=>c.call('POST','/api/tutor/chat',{dz:'ig4',n:7,text},{as:'a'});
  const a=await mk(undefined), b=await mk(LIVE.fromEnv({AGENT_LIVE_STYLE:'rk3'}));
  const ra=await chat(a,'почему горизонталь?'), rb=await chat(b,'почему горизонталь?'); assert.equal(ra.status,200,JSON.stringify(ra.data));
  const k=d=>{ const x=Object.assign({},d); delete x.id; return x; }; assert.deepEqual(k(rb.data),k(ra.data)); assert.equal(rb.data.reply_id,undefined);
  const c=await mk({rk3:true,dz:true,hold:0.10}); let r; for(let i=0;i<8;i++){ c.clock.t+=20*6e4; r=await chat(c,'почему проводим горизонталь?'); assert.equal(r.status,200); if(r.data.reply_id&&r.data.style) break; }
  assert.match(r.data.reply_id,/^s[0-9a-f]{16}$/); assert.equal(r.data.intent,'why');
  assert.equal((await c.call('POST','/api/tutor/rate',{id:r.data.id,good:true},{as:'a'})).status,200);
  const row=(await stys(c)).find(x=>x.r===r.data.reply_id); assert.ok(row&&row.src==='dz'&&row.fb===1&&row.sa==='bandit');
  const st=await c.call('GET','/api/tutor/state?dz=ig4&n=7',null,{as:'a'}); assert.ok(st.data.msgs.some(m=>m.text===r.data.reply),'в истории — тот же текст, что увидел студент');
});
