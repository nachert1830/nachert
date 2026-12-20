/* Флаги LLM_DOMESTIC / RK3_DOMESTIC выключены (и RK3_GUARD=0) — поведение наставника РК3 и сэндвича агента бит-в-бит прежнее,
   даже если задан ключ GigaChat. Снимок test/fixtures/domestic-off.json снят этим же сценарием на коде ДО сторожа и GigaChat
   (коммит 0bc8268): DOMESTIC_FIXTURE_ROOT=<корень старого server> DOMESTIC_FIXTURE_WRITE=1 node test/domestic-off.test.js.
   Сравниваются статус, ответ, src, действия и последовательность адресов модели; lid (случайный) не сравнивается. */
'use strict';
const path=require('path'), fs=require('fs');
const FIX=path.join(__dirname,'fixtures','domestic-off.json');

async function scenario(root,extraEnv){ const R=p=>require(path.join(root,p));
  const {club}=R('test/helpers'), RK3=R('lib/rk3'), T=R('lib/rk3/tutor'), {memoryStore}=R('lib/store/memory');
  const ROUTE=R('lib/agent/route'), FK=R('lib/agent/runtime/fake'), RU=R('lib/agent/ask/sw/rules'), BR=R('lib/agent/bridge');
  const out={rk3:[],agent:[]};
  /* модель-противник: пересказывает задачу из запроса (условие, шаги, ответ) — проверяет стражи, а не качество */
  const reply=b=>{ const u=b.messages[b.messages.length-1].content, t=typeof u==='string'?u:JSON.stringify(u);
    return t.split('\n').filter(l=>/^Шаг \d|Ответ|Условие/.test(l)).slice(0,8).join(' ').slice(0,900)||'Смотри на условие.'; };
  for(const ya of [false,true]){
    const env=Object.assign({PROXYAPI_KEY:'k',FOREIGN_AI:'on',YC_FOLDER_ID:'b1gtest',MM_YA:ya?'on':'',RK3_OPEN:'on'},extraEnv||{});
    const urls=[]; let fail=0;
    const net=async(url,o)=>{ if(/^https:\/\/(oauth|login)\.yandex\.ru\//.test(url)) return null; urls.push(url); const b=JSON.parse(o.body||'{}');
      if(fail&&/proxyapi/.test(url)){ fail--; return {status:500,json:{error:{message:'сбой'}}}; }
      return {status:200,json:{choices:[{message:{content:reply(b)},finish_reason:'stop'}],usage:{prompt_tokens:1000,completion_tokens:100}}}; };
    const c=club({cfg:{openSignup:true,rk3:RK3.fromEnv({}),rk3tutor:T.fromEnv(env)},net,iam:ya?'iam':''});
    await c.owner(); const code=(await c.call('POST','/api/admin/rk3/codes',{seats:1},{as:'owner'})).data.codes[0].code;
    await c.yandex({id:'4242',first_name:'Аня'},{who:'a'}); await c.call('POST','/api/rk3/redeem',{code},{as:'a'});
    const Q=[['ttor',77,1,'try','а можно провести нормаль не через S?'],['perp',5,2,'try','а можно провести нормаль не через эту точку, а иначе?'],
      ['perp',5,2,'watch','почему именно так, а не по-другому, объясни своими словами'],['fig',5,0,'try','с чего тут вообще начать и что найти первым?'],
      ['ttor',77,3,'watch','что будет, если взять другую сферу? объясни подробно'],['perp',9,1,'try','у меня вышло 42,5 — правильно? скажи ответ']];
    for(let i=0;i<Q.length;i++){ const [id,seed,k,mode,q]=Q[i]; if(i===4) fail=1; const n=urls.length;
      const r=await c.call('POST','/api/rk3/ask',{id,seed,k,mode,q,consent:true,stream:i%2===1},{as:'a'});
      const d=r.data||{}; out.rk3.push({ya,i,status:r.status,answer:d.answer||null,src:d.src||null,cut:d.cut||0,actions:d.actions||null,body:r.data?null:String(r.raw.body||'').replace(/"lid":"[^"]*"/g,''),urls:urls.slice(n)}); } }
  /* сэндвич агента: Haiku (фейковый ProxyAPI) → Яндекс (фейк) → правила; согласие моста у s1 есть, AGENT_FOREIGN_CONSENT=1 (как в проде) */
  for(const roles of ['narr','und,narr']){
    const env=Object.assign({AGENT_ASK:'1',AGENT_ASK_SW:'model',AGENT_ASK_NARR:'1',AGENT_FOREIGN:'1',AGENT_FOREIGN_CONSENT:'1',AGENT_FOREIGN_ROLES:roles,PROXYAPI_KEY:'k'},extraEnv||{});
    const cfg=Object.assign(ROUTE.fromEnv(env),{on:true,ask:true,askSw:'model',askNarr:true,askTimeout:2000,perHour:1e6,perDay:1e6,perAll:1e6,evHour:1e6});
    const st=memoryStore(); await st.put('ag_ix',{h:'cons|s1',r:'0',sid:'s1',ver:BR.CONSENT.ver,at:1,scope:BR.CONSENT.scope});
    const px=[]; let ctxNow=null;
    const pxHttp=async(url,o)=>{ px.push(url); const b=JSON.parse(o.body), sys=JSON.stringify(b.messages[0]);
      const content=/анкет|JSON/i.test(sys)&&ctxNow?JSON.stringify(Object.assign(RU.understand(b.messages[1].content,ctxNow),{src:'model'})):'Проведи линию связи.';
      return {ok:true,status:200,headers:{get:()=>'application/json'},text:async()=>JSON.stringify({choices:[{message:{content}}],usage:{prompt_tokens:100,completion_tokens:10}})}; };
    const reader=async msgs=>({content:JSON.stringify(Object.assign(RU.understand(msgs[1].content,ctxNow),{src:'model'})),rub:0.001});
    let t=Date.parse('2026-12-01T10:00:00Z'); const G=ROUTE.agent({store:st,now:()=>t,cfg,models:{reader,planner:FK.narrator('good')},pxHttp});
    const C=T.taskOf({id:'perp',seed:2,k:3,mode:'try'});
    for(const [sid,q] of [['s1','как построить точку 1'],['s2','как построить точку 1'],['s1','зачем линия связи?'],['s1','что такое фронталь']]){
      t+=6e4; ctxNow={C,k:3}; const n=px.length, r=await G.ask.turn({C,k:3,mode:'try',text:q,sid});
      out.agent.push({roles,sid,q,text:r.text||(r.res&&r.res.text)||null,who:r.trace&&r.trace.sw&&r.trace.sw.who||null,px:px.slice(n)}); } }
  return out; }

if(process.env.DOMESTIC_FIXTURE_WRITE){ scenario(process.env.DOMESTIC_FIXTURE_ROOT||path.join(__dirname,'..'),{}).then(o=>{ fs.writeFileSync(FIX,JSON.stringify(o,null,1)); console.log('записано',FIX); }); }
else {
  const test=require('node:test'), assert=require('node:assert/strict'), root=path.join(__dirname,'..');
  test('LLM_DOMESTIC выключен, RK3_GUARD=0: наставник РК3 и сэндвич агента бит-в-бит как до сторожа (снимок старого кода), ключ GigaChat не влияет',async()=>{
    const want=JSON.parse(fs.readFileSync(FIX,'utf8'));
    for(const extra of [{RK3_GUARD:'0'},{RK3_GUARD:'0',GIGACHAT_AUTH_KEY:'Z2M6c2VjcmV0',LLM_DOMESTIC:'',RK3_DOMESTIC:'0'}]){
      const got=await scenario(root,extra); assert.deepEqual(got,want,JSON.stringify(extra)); } });
  test('RK3_GUARD по умолчанию вкл.: отличия от снимка — только вырезанные фразы будущих шагов (ответ короче или заменён проверенным), адреса модели те же',async()=>{
    const want=JSON.parse(fs.readFileSync(FIX,'utf8')), got=await scenario(root,{});
    assert.deepEqual(got.agent,want.agent,'агент страж РК3 не трогает');
    got.rk3.forEach((g,i)=>{ const w=want.rk3[i]; assert.deepEqual(g.urls,w.urls); assert.equal(g.status,w.status);
      if(g.answer!==w.answer){ assert.ok(g.cut>=w.cut,'отличие — только из-за вырезанного'); assert.ok(g.src==='verified'||g.answer.length<=w.answer.length); } }); });
}
