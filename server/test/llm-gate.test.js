/* Единый сторож языковых моделей (lib/llm-gate.js): без действующего согласия студента запросов к зарубежным хостам — 0
   при ЛЮБОМ сочетании флагов. Сеть — мок (opt.net клуба, pxHttp агента) и подменённый global fetch: считается каждый запрос
   к зарубежному хосту (ProxyAPI, OpenRouter, Anthropic, OpenAI и любой не российский адрес), дошёл он до сети или нет. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const {memoryStore}=require('../lib/store/memory');
const GATE=require('../lib/llm-gate'), LLM=require('../lib/tutor/llm'), BR=require('../lib/agent/bridge');
const RK3=require('../lib/rk3'), T=require('../lib/rk3/tutor'), MM=require('../lib/mm'), TU=require('../lib/tutor'), EY=require('../lib/eyes');
const ROUTE=require('../lib/agent/route'), FK=require('../lib/agent/runtime/fake'), RU=require('../lib/agent/ask/sw/rules');
const IMG='data:image/jpeg;base64,'+Buffer.from('фото листа').toString('base64');

/* все найденные в коде зарубежные адреса моделей (grep по server/lib: tutor/llm PX_URL, eyes PX_URL / OR_URL) — закрыты */
test('адреса: зарубежные — закрыты, российские (Яндекс, GigaChat) и localhost — нет; неизвестный адрес — зарубежный',()=>{
  for(const u of [LLM.PX_URL,EY.PX_URL,EY.OR_URL,'https://api.anthropic.com/v1/messages','https://api.openai.com/v1/chat/completions','https://example.com/v1/chat/completions','x'])
    assert.equal(GATE.isForeign(u),true,u);
  for(const u of [LLM.YA_URL,'https://ngw.devices.sberbank.ru:9443/api/v2/oauth','https://gigachat.devices.sberbank.ru/api/v1/chat/completions','http://127.0.0.1:8787/x','http://localhost/x'])
    assert.equal(GATE.isForeign(u),false,u);
  assert.equal(GATE.isForeign('https://ru-model.example/v1',['ru-model.example']),false,'EYES_FOREIGN=0: свой российский адрес сканера');
});

test('решение: выключатель пути + согласие пути; LLM_BRIDGE_CONSENT=1 — ещё и мост; агент — всегда мост; LLM_DOMESTIC=1 у агента требует FOREIGN_AI=on',()=>{
  const F=GATE.foreignAllowed;
  assert.equal(F({env:{FOREIGN_AI:'on'},path:'rk3',consent:{path:true}}),true);
  assert.equal(F({env:{FOREIGN_AI:'on'},path:'rk3',consent:{path:false,bridge:true}}),false);
  assert.equal(F({env:{},path:'rk3',consent:{path:true,bridge:true}}),false);
  assert.equal(F({env:{FOREIGN_AI:'on',LLM_BRIDGE_CONSENT:'1'},path:'rk3',consent:{path:true}}),false);
  assert.equal(F({env:{FOREIGN_AI:'on',LLM_BRIDGE_CONSENT:'1'},path:'rk3',consent:{path:true,bridge:true}}),true);
  assert.equal(F({env:{AGENT_FOREIGN:'1'},path:'agent',consent:{path:true}}),false,'агент: согласие пути — это мост');
  assert.equal(F({env:{AGENT_FOREIGN:'1'},path:'agent',consent:{bridge:true}}),true);
  assert.equal(F({env:{AGENT_FOREIGN:'1',LLM_DOMESTIC:'1'},path:'agent',consent:{bridge:true}}),false);
  assert.equal(F({env:{AGENT_FOREIGN:'1',LLM_DOMESTIC:'1',FOREIGN_AI:'on'},path:'agent',consent:{bridge:true}}),true);
});

test('выход: вне within(true) запрос к зарубежному хосту не уходит в сеть (451), российский — уходит; контекст переживает await',async()=>{
  const seen=[], base=async url=>{ seen.push(url); return {ok:true,status:200,text:async()=>'{}'}; }, h=GATE.http(base);
  await assert.rejects(h(LLM.PX_URL,{}),e=>e.code==='foreign_blocked'&&e.status===451);
  await assert.rejects(GATE.within(false,()=>h(LLM.PX_URL,{})),e=>e.code==='foreign_blocked');
  await h(LLM.YA_URL,{}); assert.deepEqual(seen,[LLM.YA_URL]);
  await GATE.within(true,async()=>{ await new Promise(r=>setTimeout(r,5)); await h(LLM.PX_URL,{}); });
  assert.deepEqual(seen,[LLM.YA_URL,LLM.PX_URL]);
  /* LLM.chat — тот же выход: ключ есть, а контекста нет — ModelError 451, сеть не тронута */
  await assert.rejects(LLM.chat({http:base,key:'k'},{url:LLM.PX_URL,model:'anthropic/claude-haiku-5-5'},{messages:[{role:'user',content:'x'}]}),e=>e.status===451);
  assert.equal(seen.length,2);
});

/* ── перебор флагов: каждый путь, у студента нет действующего согласия ── */
const FLAGS={FOREIGN_AI:['on',''],AGENT_FOREIGN:['1','0'],AGENT_FOREIGN_CONSENT:['1','0'],LLM_DOMESTIC:['1',''],LLM_BRIDGE_CONSENT:['1',''],MM_YA:['on',''],RK3_DOMESTIC:['1','']};
function combos(){ let out=[{}]; for(const [k,vs] of Object.entries(FLAGS)) out=out.flatMap(o=>vs.map(v=>Object.assign({},o,{[k]:v}))); return out; }
const BASE={PROXYAPI_KEY:'px-key',YC_FOLDER_ID:'b1gtest',AGENT_FOLDER:'b1gtest',EYES_FOLDER:'b1gtest',GIGACHAT_AUTH_KEY:'Z2M6c2VjcmV0',AGENT_FOREIGN_ROLES:'und,narr',TUTOR_CACHE:'off',RK3_OPEN:'on'};
/* сеть: любой адрес отвечает как модель; GigaChat OAuth — токен. foreign — запросы к зарубежным хостам */
function net(){ const N={foreign:[],all:0};
  N.fn=async(url,o)=>{ if(/^https:\/\/(oauth|login)\.yandex\.ru\//.test(url)) return null;   /* вход Яндекс ID — поддельный клуба */
    N.all++; if(GATE.isForeign(url)) N.foreign.push(url); N.log&&N.log.push(url);
    if(/\/oauth$/.test(url)) return {status:200,json:{access_token:'gtok',expires_at:Date.now()+20*60e3}};
    return {status:200,json:{choices:[{message:{content:'{"drawings":[]} Смотри на условие задачи.'},finish_reason:'stop'}],usage:{prompt_tokens:10,completion_tokens:5}}}; };
  return N; }
const fetchMock=N=>async(url,o)=>{ const a=await N.fn(String(url),o); return {ok:a.status<300,status:a.status,headers:{get:()=>'application/json'},text:async()=>JSON.stringify(a.json),json:async()=>a.json}; };

async function clubPaths(env,N,give){ /* give: {path} — отметки пути (галочка, ai, «лист мой»); моста нет */
  const c=club({cfg:{openSignup:true,rk3:RK3.fromEnv({}),rk3tutor:T.fromEnv(env),mm:MM.fromEnv(env),tutor:TU.fromEnv(env)},net:N.fn,iam:'iam-token',eyes:EY.eyesFromEnv(env)});
  await c.owner(); const code=(await c.call('POST','/api/admin/rk3/codes',{seats:1},{as:'owner'})).data.codes[0].code;
  await c.yandex({id:'777',first_name:'Аня'},{who:'a'}); await c.call('POST','/api/rk3/redeem',{code},{as:'a'});
  if(give.path) await c.call('POST','/api/me/profile',{ai:true},{as:'a'});
  const cs=give.path===true;
  await c.call('POST','/api/rk3/ask',{id:'perp',seed:5,k:2,mode:'try',q:'а можно провести нормаль не через эту точку, а иначе?',consent:cs},{as:'a'});
  await c.call('POST','/api/rk3/ask',{id:'ttor',seed:77,k:1,q:'а можно провести нормаль не через S?',consent:cs,stream:true},{as:'a'});
  await c.call('POST','/api/mm/ask',{q:'почему конкурирующие точки определяют видимость ребра пирамиды',consent:cs},{as:'a'});
  await c.call('POST','/api/tutor/chat',{dz:'ig4',n:7,text:'с чего начать?'},{as:'a'});
  await c.call('POST','/api/eyes',{img:IMG,w:800,h:600,consent:cs},{as:'a'});
  await c.call('POST','/api/eyes',{img:IMG,w:800,h:600,consent:cs,mode:'digit'},{as:'a'});
  await c.call('POST','/api/mm/sheet',{dz:'ng5',n:1,photo:IMG,ref:IMG},{as:'a'});
  return c; }
async function agentPath(env,N,cons){ const st=memoryStore(); if(cons) await st.put('ag_ix',{h:'cons|s1',r:'0',sid:'s1',ver:BR.CONSENT.ver,at:1,scope:BR.CONSENT.scope});
  const cfg=Object.assign(ROUTE.fromEnv(Object.assign({AGENT_ASK:'1',AGENT_ASK_SW:'model',AGENT_ASK_NARR:'1'},env)),{on:true,ask:true,askSw:'model',askNarr:true,askTimeout:2000,perHour:1e6,perDay:1e6,perAll:1e6,evHour:1e6});
  const reader=async msgs=>({content:JSON.stringify(Object.assign(RU.understand(msgs[1].content,null),{src:'model'})),rub:0.001});
  const G=ROUTE.agent({store:st,now:()=>Date.parse('2026-12-01T10:00:00Z'),cfg,models:{reader,planner:FK.narrator('good')},pxHttp:N.fn&&fetchMock(N),gigaHttp:fetchMock(N)});
  const C=T.taskOf({id:'perp',seed:2,k:3,mode:'try'});
  await G.ask.turn({C,k:3,mode:'try',text:'как построить точку 1',sid:'s1'}); }

test('сторож: при любом сочетании флагов без согласия студента (ни отметки пути, ни моста) — 0 запросов за рубеж на всех путях',async()=>{
  const N=net(), g0=globalThis.fetch; globalThis.fetch=fetchMock(N);
  try{ const all=combos(); assert.equal(all.length,128);
    for(const f of all){ const env=Object.assign({},BASE,f), n0=N.foreign.length;
      await clubPaths(env,N,{path:false}); await agentPath(env,N);
      assert.equal(N.foreign.length,n0,'флаги '+JSON.stringify(f)+': '+N.foreign.slice(n0).join(' ')); }
    assert.ok(N.all>0,'пути действительно ходили в сеть (Яндекс / GigaChat)'); }
  finally{ globalThis.fetch=g0; } });

test('сторож: LLM_BRIDGE_CONSENT=1 — отметки пути есть, согласия моста нет → 0 за рубеж при любых прочих флагах; у агента мост нужен всегда',async()=>{
  const N=net(), g0=globalThis.fetch; globalThis.fetch=fetchMock(N);
  try{ for(const f of combos()){ const env=Object.assign({},BASE,f), n0=N.foreign.length;
      if(f.LLM_BRIDGE_CONSENT==='1') await clubPaths(env,N,{path:true});
      await agentPath(env,N);
      assert.equal(N.foreign.length,n0,'флаги '+JSON.stringify(f)+': '+N.foreign.slice(n0).join(' ')); } }
  finally{ globalThis.fetch=g0; } });

test('контроль путей: без LLM_BRIDGE_CONSENT, FOREIGN_AI=on и отметки пути — все шесть путей клуба доходят до зарубежной модели (прежнее поведение)',async()=>{
  const N=net(); N.log=[]; await clubPaths(Object.assign({},BASE,{FOREIGN_AI:'on',MM_YA:''}),N,{path:true});
  assert.ok(N.foreign.length>=7,'запросов за рубеж: '+N.foreign.length+' '+N.log.join(' '));
});

test('контроль агента: AGENT_FOREIGN=1 и действующее согласие моста — Haiku спрашивается (ProxyAPI); LLM_DOMESTIC=1 без FOREIGN_AI=on — нет',async()=>{
  const N=net(); await agentPath(Object.assign({},BASE,{AGENT_FOREIGN:'1'}),N,true); assert.ok(N.foreign.length>=1);
  const M=net(); await agentPath(Object.assign({},BASE,{AGENT_FOREIGN:'1',LLM_DOMESTIC:'1'}),M,true); assert.equal(M.foreign.length,0);
});

test('контроль (тест не пустой): FOREIGN_AI=on, отметки пути и действующее согласие моста — зарубежная модель спрашивается; согласие на старый текст — нет',async()=>{
  const N=net(), env=Object.assign({},BASE,{FOREIGN_AI:'on',LLM_BRIDGE_CONSENT:'1'});
  const c=club({cfg:{openSignup:true,rk3:RK3.fromEnv({}),rk3tutor:T.fromEnv(env)},net:N.fn,iam:''});
  await c.owner(); const code=(await c.call('POST','/api/admin/rk3/codes',{seats:1},{as:'owner'})).data.codes[0].code;
  await c.yandex({id:'778',first_name:'Боря'},{who:'b'}); await c.call('POST','/api/rk3/redeem',{code},{as:'b'});
  const uid=(await c.call('GET','/api/me',undefined,{as:'b'})).data.user.id;
  const ask=()=>c.call('POST','/api/rk3/ask',{id:'ttor',seed:77,k:1,q:'а можно провести нормаль не через S?',consent:true},{as:'b'});
  await c.store.put('ag_ix',{h:'cons|'+uid,r:'0',sid:String(uid),ver:'b0-old',at:1,scope:BR.CONSENT.scope});
  let r=await ask(); assert.equal(r.status,200); assert.equal(N.foreign.length,0,'согласие на прежний текст — не действует'); assert.equal(r.data.src,'consent');
  await c.store.put('ag_ix',{h:'cons|'+uid,r:'0',sid:String(uid),ver:BR.CONSENT.ver,at:2,scope:BR.CONSENT.scope});
  r=await ask(); assert.equal(r.status,200); assert.ok(N.foreign.length>=1,'с действующим согласием — ProxyAPI'); assert.ok(N.foreign.every(u=>u===LLM.PX_URL));
  await c.store.update('ag_ix',{h:'cons|'+uid,r:'0'},{revoked_at:3}); const n=N.foreign.length;
  await c.call('POST','/api/rk3/ask',{id:'ttor',seed:77,k:2,q:'а можно провести нормаль не через S?',consent:true},{as:'b'}); assert.equal(N.foreign.length,n,'отозванное согласие — не действует');
});
