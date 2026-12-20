/* GigaChat (lib/gigachat.js) на моках: OAuth client credentials, токен в памяти, ошибки с кодами, без ключа — выключен;
   флаг RK3_DOMESTIC / LLM_DOMESTIC: порядок Яндекс → GigaChat → зарубежная (только с согласием и FOREIGN_AI=on) → правила / шаблон. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const GC=require('../lib/agent/runtime/gigachat'), MD=require('../lib/agent/runtime/models'), GATE=require('../lib/llm-gate');
const {club}=require('./helpers');
const RK3=require('../lib/rk3'), T=require('../lib/rk3/tutor'), BR=require('../lib/agent/bridge');
const ROUTE=require('../lib/agent/route'), FK=require('../lib/agent/runtime/fake'), RU=require('../lib/agent/ask/sw/rules'), {memoryStore}=require('../lib/store/memory');
const KEY=Buffer.from('cid:csecret').toString('base64');

function mock(o){ o=o||{}; const log=[]; let n=0;
  const http=async(url,opt)=>{ log.push({url,opt}); const res=(st,j)=>({ok:st<300,status:st,headers:{get:()=>'application/json'},text:async()=>JSON.stringify(j)});
    if(url===GC.OAUTH_URL){ if(o.oauth) return res(o.oauth,{message:'нет'}); n++; return res(200,{access_token:'tok'+n,expires_at:(o.now||Date.now())+30*60e3}); }
    if(url===GC.URL){ if(o.chat) return res(o.chat,{message:'ошибка'}); const b=JSON.parse(opt.body); return res(200,{choices:[{message:{role:'assistant',content:'Ответ GigaChat: '+b.messages.length},finish_reason:'stop'}],usage:{prompt_tokens:100,completion_tokens:20,total_tokens:120}}); }
    return res(404,{}); };
  return {http,log}; }

test('настройки: без ключа — выключен (null); ключ авторизации или пара id/секрет; scope и модель; ключа нет в JSON конфигурации',()=>{
  assert.equal(GC.cfgOf({}),null); assert.equal(MD.gigachat({}),null); assert.equal(GC.cfgOf({GIGACHAT_CLIENT_ID:'x'}),null);
  const c=GC.cfgOf({GIGACHAT_AUTH_KEY:KEY}); assert.equal(c.scope,'GIGACHAT_API_PERS'); assert.equal(c.model,'GigaChat-2'); assert.equal(c.key(),KEY);
  assert.equal(JSON.stringify(c).includes(KEY),false);
  assert.equal(GC.cfgOf({GIGACHAT_CLIENT_ID:'cid',GIGACHAT_CLIENT_SECRET:'csecret'}).key(),KEY);
  assert.equal(GC.cfgOf({GIGACHAT_AUTH_KEY:KEY,GIGACHAT_SCOPE:'GIGACHAT_API_CORP',GIGACHAT_MODEL:'GigaChat-2-Max'}).scope,'GIGACHAT_API_CORP');
  assert.equal(GC.cfgOf({GIGACHAT_AUTH_KEY:KEY,GIGACHAT_SCOPE:'что-то'}).scope,'GIGACHAT_API_PERS');
  assert.equal(typeof MD.gigachat({GIGACHAT_AUTH_KEY:KEY}),'function');
  const pem='-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----';
  assert.equal(GC.caOf(pem),pem); assert.equal(GC.caOf(Buffer.from(pem).toString('base64')),pem); assert.equal(GC.caOf('мусор'),'');
  assert.ok(GC.cfgOf({GIGACHAT_AUTH_KEY:KEY,GIGACHAT_CA:pem}).ca);
});

test('OAuth: Basic + RqUID + scope; токен переиспользуется до конца срока, потом новый; ответ — как у reader / planner Яндекса',async()=>{
  let now=Date.parse('2026-12-20T10:00:00Z'); const M=mock({now}), call=GC.create(GC.cfgOf({GIGACHAT_AUTH_KEY:KEY,GIGACHAT_RUB_1K:'2'}),{http:M.http,now:()=>now,uuid:()=>'u-1'});
  const r=await call([{role:'system',content:'Ты наставник.'},{role:'user',content:'Вопрос'}],null,{max:200,temperature:0});
  assert.equal(r.content,'Ответ GigaChat: 2'); assert.equal(r.model,'gigachat:GigaChat-2'); assert.ok(Math.abs(r.rub-0.24)<1e-9); assert.deepEqual(r.tool_calls,[]);
  const [o,c]=M.log; assert.equal(o.url,GC.OAUTH_URL); assert.equal(o.opt.headers.authorization,'Basic '+KEY); assert.equal(o.opt.headers.rquid,'u-1'); assert.equal(o.opt.body,'scope=GIGACHAT_API_PERS');
  assert.equal(c.url,GC.URL); assert.equal(c.opt.headers.authorization,'Bearer tok1'); const b=JSON.parse(c.opt.body);
  assert.equal(b.model,'GigaChat-2'); assert.equal(b.max_tokens,200); assert.ok(b.temperature>0,'GigaChat: temperature > 0'); assert.equal(b.tools,undefined);
  await call([{role:'user',content:'ещё'}]); assert.equal(M.log.filter(x=>x.url===GC.OAUTH_URL).length,1,'токен в памяти');
  now+=29.5*60e3; await call([{role:'user',content:'ещё'}]); assert.equal(M.log.filter(x=>x.url===GC.OAUTH_URL).length,2,'за минуту до конца — новый токен');
});

test('ошибки: OAuth 401 → auth, 429 / 5xx / 4xx — коды; ₽ = 0; хосты GigaChat российские — сторож не мешает без согласия',async()=>{
  const cfg=GC.cfgOf({GIGACHAT_AUTH_KEY:KEY});
  await assert.rejects(GC.create(cfg,{http:mock({oauth:401}).http})([{role:'user',content:'x'}]),e=>e.code==='auth'&&e.rub===0);
  for(const [st,code] of [[429,'http429'],[503,'http5xx'],[400,'http4xx']]) await assert.rejects(GC.create(cfg,{http:mock({chat:st}).http})([{role:'user',content:'x'}]),e=>e.code===code);
  await assert.rejects(GC.create(GC.cfgOf({GIGACHAT_AUTH_KEY:KEY}),{http:async()=>{ throw Object.assign(new Error('t'),{name:'TimeoutError'}); }})([{role:'user',content:'x'}]),e=>e.code==='timeout');
  GATE.reset(); const r=await GATE.within(false,()=>GC.create(cfg,{http:mock().http})([{role:'user',content:'x'}])); assert.ok(r.content); assert.equal(GATE.stats().blocked,0);
});

/* ── РК3: порядок при RK3_DOMESTIC ── */
async function rk3(env,o){ o=o||{}; const urls=[];
  const net=async(url,opt)=>{ if(/^https:\/\/(oauth|login)\.yandex\.ru\//.test(url)) return null; urls.push(url);
    if(/llm\.api\.cloud\.yandex/.test(url)&&o.yaDown) return {status:500,json:{error:{message:'нет'}}};
    if(url===GC.URL&&o.gigaDown) return {status:503,json:{message:'нет'}};
    if(url===GC.OAUTH_URL) return {status:200,json:{access_token:'g',expires_at:Date.parse('2026-10-17T10:00:00Z')+30*60e3}};
    return {status:200,json:{choices:[{message:{content:'Сначала посмотри на условие: что дано и что нужно найти.'},finish_reason:'stop'}],usage:{prompt_tokens:100,completion_tokens:20}}}; };
  const c=club({cfg:{openSignup:true,rk3:RK3.fromEnv({}),rk3tutor:T.fromEnv(env)},net,iam:o.iam===false?'':'iam'});
  await c.owner(); const code=(await c.call('POST','/api/admin/rk3/codes',{seats:1},{as:'owner'})).data.codes[0].code;
  await c.yandex({id:'5151',first_name:'Аня'},{who:'a'}); await c.call('POST','/api/rk3/redeem',{code},{as:'a'});
  if(o.bridge){ const uid=(await c.call('GET','/api/me',undefined,{as:'a'})).data.user.id; await c.store.put('ag_ix',{h:'cons|'+uid,r:'0',sid:String(uid),ver:BR.CONSENT.ver,at:1,scope:BR.CONSENT.scope}); }
  const r=await c.call('POST','/api/rk3/ask',{id:'ttor',seed:77,k:1,q:'а можно провести нормаль не через S?',consent:true},{as:'a'});
  const kind=u=>/yandex/.test(u)?'ya':u===GC.OAUTH_URL?'oauth':u===GC.URL?'giga':/proxyapi/.test(u)?'px':u;
  return {r,seq:urls.map(kind)}; }
const DOM={PROXYAPI_KEY:'k',FOREIGN_AI:'on',YC_FOLDER_ID:'b1gtest',MM_YA:'on',RK3_DOMESTIC:'1',GIGACHAT_AUTH_KEY:KEY};

test('RK3_DOMESTIC=1: Яндекс первым; Яндекс упал → GigaChat; оба упали → зарубежная только при согласии (здесь согласие пути есть, моста не требуется)',async()=>{
  let x=await rk3(DOM); assert.deepEqual(x.seq,['ya']); assert.equal(x.r.data.src,'model');
  x=await rk3(DOM,{yaDown:true}); assert.deepEqual(x.seq,['ya','oauth','giga']); assert.equal(x.r.data.src,'model');
  x=await rk3(DOM,{yaDown:true,gigaDown:true}); assert.deepEqual(x.seq,['ya','oauth','giga','px']);
  x=await rk3(Object.assign({},DOM,{FOREIGN_AI:''}),{yaDown:true,gigaDown:true}); assert.deepEqual(x.seq,['ya','oauth','giga']); assert.equal(x.r.data.src,'fallback','правила / ответ из разбора');
  x=await rk3(Object.assign({},DOM,{LLM_BRIDGE_CONSENT:'1'}),{yaDown:true,gigaDown:true}); assert.deepEqual(x.seq,['ya','oauth','giga'],'нет согласия моста — за рубеж не идём');
  x=await rk3(Object.assign({},DOM,{LLM_BRIDGE_CONSENT:'1'}),{yaDown:true,gigaDown:true,bridge:true}); assert.deepEqual(x.seq,['ya','oauth','giga','px']);
  x=await rk3(Object.assign({},DOM,{LLM_DOMESTIC:'1',RK3_DOMESTIC:''}),{iam:false}); assert.deepEqual(x.seq,['oauth','giga'],'общий LLM_DOMESTIC; без IAM Яндекса — GigaChat');
  x=await rk3(Object.assign({},DOM,{GIGACHAT_AUTH_KEY:''}),{yaDown:true}); assert.deepEqual(x.seq,['ya','px'],'без ключа GigaChat тихо выключен');
});
test('RK3_DOMESTIC выкл.: прежний порядок (Haiku → Яндекс), GigaChat не зовётся даже с ключом',async()=>{
  const env=Object.assign({},DOM,{RK3_DOMESTIC:''});
  let x=await rk3(env); assert.deepEqual(x.seq,['px']);
  x=await rk3(Object.assign({},env,{FOREIGN_AI:''}),{yaDown:true}); assert.deepEqual(x.seq,['ya']);
});

/* ── агент: порядок сэндвича при LLM_DOMESTIC ── */
async function agentWho(env,o){ o=o||{}; const st=memoryStore(); await st.put('ag_ix',{h:'cons|s1',r:'0',sid:'s1',ver:BR.CONSENT.ver,at:1,scope:BR.CONSENT.scope});
  const cfg=Object.assign(ROUTE.fromEnv(Object.assign({AGENT_ASK:'1',AGENT_ASK_SW:'model',AGENT_ASK_NARR:'1',AGENT_FOREIGN_ROLES:'und,narr',PROXYAPI_KEY:'k'},env)),{on:true,ask:true,askSw:'model',askNarr:true,askTimeout:2000,perHour:1e6,perDay:1e6,perAll:1e6,evHour:1e6});
  let ctx=null; const seq=[];
  const reader=async msgs=>{ seq.push('ya-u'); if(o.yaDown) throw Object.assign(new Error('нет'),{code:'http5xx',rub:0}); return {content:JSON.stringify(Object.assign(RU.understand(msgs[1].content,ctx),{src:'model'})),rub:0.001}; };
  const nar=FK.narrator('good'), planner=async(m,t,x)=>{ seq.push('ya-n'); if(o.yaDown) throw Object.assign(new Error('нет'),{code:'http5xx',rub:0}); return nar(m,t,x); };
  const giga=async(m,t,x)=>{ const isU=/анкет|JSON/i.test(JSON.stringify(m[0])); seq.push(isU?'g-u':'g-n'); return isU?{content:JSON.stringify(Object.assign(RU.understand(m[1].content,ctx),{src:'model'})),rub:0.001}:nar(m,t,x); };
  const G=ROUTE.agent({store:st,now:()=>Date.parse('2026-12-01T10:00:00Z'),cfg,models:{reader,planner},gigachat:giga,foreign:async()=>{ seq.push('h'); throw Object.assign(new Error('Haiku: http5xx'),{code:'http5xx',rub:0}); }});
  const C=T.taskOf({id:'perp',seed:2,k:3,mode:'try'}); ctx={C,k:3};
  const r=await G.ask.turn({C,k:3,mode:'try',text:'как построить точку 1',sid:'s1'}); return {who:r.trace.sw.who,seq}; }

test('LLM_DOMESTIC=1 у агента: Яндекс → GigaChat → Haiku (только при FOREIGN_AI=on и согласии) → правила / шаблон; без флага — прежний порядок',async()=>{
  let x=await agentWho({AGENT_FOREIGN:'1',LLM_DOMESTIC:'1',FOREIGN_AI:'on',GIGACHAT_AUTH_KEY:KEY}); assert.deepEqual(x.seq,['ya-u','ya-n']); assert.deepEqual(x.who,{u:'yandex',n:'yandex',f:[]});
  x=await agentWho({AGENT_FOREIGN:'1',LLM_DOMESTIC:'1',FOREIGN_AI:'on',GIGACHAT_AUTH_KEY:KEY},{yaDown:true}); assert.deepEqual(x.seq.filter(s=>s!=='h'),['ya-u','g-u','ya-n','g-n']); assert.equal(x.who.u,'gigachat'); assert.equal(x.who.n,'gigachat');
  x=await agentWho({AGENT_FOREIGN:'1',LLM_DOMESTIC:'1',GIGACHAT_AUTH_KEY:KEY},{yaDown:true}); assert.equal(x.seq.includes('h'),false,'без FOREIGN_AI=on Haiku выключен');
  x=await agentWho({AGENT_FOREIGN:'1',LLM_DOMESTIC:'',FOREIGN_AI:'on',GIGACHAT_AUTH_KEY:KEY}); assert.equal(x.seq[0],'h','без флага — Haiku первым, как раньше'); assert.equal(x.seq.some(s=>/^g-/.test(s)),false);
});
