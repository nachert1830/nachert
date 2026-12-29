/* Четыре рода вопросов (live/selfcheck.js): «как проверить себя», «можно ли иначе», «что невидимо», «чем обводить и что писать».
   data/agent-check.json: must — что обязано быть в ответе, not — чего быть не должно. Ловушки (trap) — слой молчит, ответ прежний.
   Половина отложенная (hold — писана до кода, по её текстам код не правят, тексты не печатаются).
   Замер: node server/test/agent-check.test.js --report [-v] [--hold] */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function ask(x){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  let out=null; for(const text of [].concat(x.q)){ const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:x.t,seed:x.seed||1}, k:x.k, mode:'try', text},{as:who}); assert.equal(r.status,200,x.t+' ш'+(x.k+1)+' → '+r.status);
    out={text:String(r.data.text||''), ask:r.data.ui&&r.data.ui.ask||{}}; app.clock.t+=2000; } return out; }
const SET=require('./data/agent-check.json');
const yo=s=>String(s).replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i');
async function run(set){ const out=[]; for(const x of set){ const R=await ask(x), a=yo(R.text); let miss=[], bad=[];
    if(x.trap){ if(R.ask.self) bad.push('сработал слой '+R.ask.self); }
    else { miss=x.must.filter(m=>!rx(m).test(a)); bad=(x.not||[]).filter(m=>rx(m).test(a)); }
    out.push({x,R,miss,bad,ok:!miss.length&&!bad.length}); } return out; }
const stat=L=>{ const by={}; for(const r of L) if(r.x.kind){ by[r.x.kind]=by[r.x.kind]||[0,0]; by[r.x.kind][1]++; if(r.ok) by[r.x.kind][0]++; }
  return Object.assign({вопросов:L.length, верно:L.filter(r=>r.ok).length, 'слой':L.filter(r=>r.R.ask.self).length},Object.fromEntries(Object.entries(by).map(([k,v])=>[k,v.join('/')]))); };
const part=(hold,trap)=>SET.filter(x=>!x.trap===!trap&&!x.hold===!hold);
module.exports={run, ask, SET, stat, part};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const v=process.argv.includes('-v');
  const o=await run(part(false,false)); console.log('рабочая',JSON.stringify(stat(o))); const t=await run(part(false,true)); console.log('ловушки (открытые)',JSON.stringify(stat(t)));
  if(v) for(const r of o.concat(t)) if(!r.ok) console.log(r.x.id,r.x.t,'ш'+(r.x.k+1),r.x.q,'→',r.R.text.slice(0,150),'| нет',r.miss.join(' '),r.bad.join(' '),r.R.ask.self||'');
  if(process.argv.includes('--hold')){ console.log('отложенная',JSON.stringify(stat(await run(part(true,false))))); console.log('ловушки (отложенные)',JSON.stringify(stat(await run(part(true,true))))); }
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  /* Первый прогон отложенной — 70/75, ловушки 25/25 (до слоя: 41/75; рабочая 51/123); после правок ради старых наборов — 69/75. Пороги — сторож от отката */
  test('проверка себя, «можно ли иначе», видимость, обводка: рабочая и отложенная по делу, на ловушках слой молчит',async()=>{
    const s=stat(await run(part(false,false))), h=stat(await run(part(true,false))), tr=(await run(part(false,true))).concat(await run(part(true,true)));
    assert.ok(s.верно>=Math.floor(s.вопросов*0.98),'рабочая '+s.верно+'/'+s.вопросов); assert.ok(h.верно>=69,'отложенная '+h.верно+'/'+h.вопросов);
    assert.equal(stat(tr).верно,tr.length,'ловушки '+stat(tr).верно+'/'+tr.length); });
  test('предмет вопроса: одна вершина — не середина, видимость — с точками своего варианта, ребро жёсткости — не о штриховой',()=>{
    const M=require('../lib/agent/ask/live/selfcheck'), G=require('../lib/rk3/gen'), say=(t,s,k,q,was)=>(M.match(q,{q:G.make(t,s)},k-1,was||'')||{}).text||'';
    assert.match(say('fig',1,5,'как проверить сторону'),/остаётся серединой/); for(const [t,s] of [['fig',2],['fig',4],['fig',5],['figx',3],['figx',4],['figx',5]]) assert.doesNotMatch(say(t,s,5,'как проверить сторону'),/серединой/,t+s);
    assert.equal(say('lsurf',5,2,'можно ли без параллелей'),''); assert.match(say('lsurf',1,2,'можно ли без параллелей'),/^Нет/); assert.equal(say('fig',1,5,'почему не сразу'),'');
    const S=require('../lib/agent/sites'), dz=(id,k,q,was)=>(M.match(q,S.taskOf({id}),k-1,was||'')||{}).text||'';
    assert.match(dz('dng4v18',5,'какая часть линии невидима','Видимость меняется в точках на очерках: на π₁ — точки 5, 6.'),/точки 5, 6\.$/); assert.equal(dz('dig5v12',5,'почему ребро не штрихуют'),''); });
  test('чисел ответа нет, «верно» про невиданный чертёж не говорим',async()=>{ const R=await run(part(false,false));
    for(const r of R) if(r.R.ask.self) assert.doesNotMatch(r.R.text,/(^|[^а-яё])(верно|правильно|молодец)[.!]/i,r.x.t+' '+r.x.q); });
  test('«можно ли иначе» — да или нет первым словом',async()=>{ for(const r of await run(part(false,false).filter(x=>x.kind==='alt'))) assert.match(r.R.text,/^(Да|Нет|Можно|Нельзя|Не обязательно|Нормаль выйдет)/,r.x.t+' '+r.x.q); });
}
