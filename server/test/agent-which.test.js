/* Вопросы «какой именно»: какую плоскость / прямую / сферу брать, что за X, от чего до чего, что с чем, откуда куда.
   data/agent-which.json: разговоры, проверяется последняя реплика — ПЕРВОЕ предложение называет именно тот предмет (имя, плоскость, между чем и чем).
   Ловушки (trap): определения, просьбы числа или готового, свои утверждения, вопросы не по шагу — слой молчит.
   Половина отложенная (hold — писана до кода, по её текстам код не правят, тексты не печатаются).
   Замер: node server/test/agent-which.test.js --report [-v] [--hold] */
'use strict';
process.env.AGENT_MIND='0';
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function talk(x){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const out=[]; for(const q of x.q){ const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:x.t,seed:1}, k:x.k, mode:'try', text:q},{as:who}); assert.equal(r.status,200,x.t+' ш'+(x.k+1)+' '+q+' → '+r.status);
    out.push({text:String(r.data.text||''), ask:r.data.ui&&r.data.ui.ask||{}}); app.clock.t+=2000; } return out; }
const SET=require('./data/agent-which.json');
const yo=s=>String(s).replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i'), first=t=>yo(t).split(/(?<=[.!?])\s+(?=[А-ЯЁA-Zπ«])/)[0];
async function run(set){ const out=[]; for(const x of set){ const R=await talk(x), last=R[R.length-1], a=last.text, f=first(a); let miss=[], bad=[];
    if(x.trap){ if(last.ask.which) bad.push('сработал слой '+last.ask.which); }
    else { miss=x.must.filter(m=>!rx(m).test(f)); bad=(x.not||[]).filter(m=>rx(m).test(yo(a))); }
    out.push({x,R,miss,bad,ok:!miss.length&&!bad.length}); } return out; }
const stat=L=>({разговоров:L.length, верно:L.filter(r=>r.ok).length, 'слой':L.filter(r=>r.R[r.R.length-1].ask.which).length});
const part=(hold,trap)=>SET.filter(x=>!x.trap===!trap&&!x.hold===!hold);
module.exports={run, SET, stat, part};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const v=process.argv.includes('-v');
  const o=await run(part(false,false)); console.log('рабочая',JSON.stringify(stat(o))); const t=await run(part(false,true)); console.log('ловушки (открытые)',JSON.stringify(stat(t)));
  if(v) for(const r of o.concat(t)) if(!r.ok) console.log(r.x.id,r.x.t,'ш'+(r.x.k+1),r.x.q.slice(-1)[0],'→',r.R[r.R.length-1].text.slice(0,130),'| ask',Object.keys(r.R[r.R.length-1].ask).filter(k=>!/intent|conf|topic/.test(k)).map(k=>k+':'+JSON.stringify(r.R[r.R.length-1].ask[k]).slice(0,20)).join(' '));
  if(process.argv.includes('--hold')){ console.log('отложенная',JSON.stringify(stat(await run(part(true,false))))); console.log('ловушки (отложенные)',JSON.stringify(stat(await run(part(true,true))))); }
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  /* Первый прогон отложенной — 75/80 (рабочая тогда 109/109). Пороги — сторож от отката */
  test('какой именно: рабочая и отложенная называют предмет первым предложением, на ловушках слой молчит',async()=>{
    const s=stat(await run(part(false,false))), h=stat(await run(part(true,false))), tr=(await run(part(false,true))).concat(await run(part(true,true)));
    assert.ok(s.верно>=Math.floor(s.разговоров*0.95),'рабочая '+s.верно+'/'+s.разговоров); assert.ok(h.верно>=Math.floor(h.разговоров*0.9),'отложенная '+h.верно+'/'+h.разговоров);
    assert.equal(stat(tr).верно,tr.length,'ловушки '+stat(tr).верно+'/'+tr.length); });
  test('слово из текущего шага не получает отказ «такого понятия нет»',async()=>{
    for(const [t,k,q] of [['esph',1,'что за окружность выбрать'],['pl',2,'что за плоскость взять']]){ const R=await talk({t,k,q:[q]}); assert.doesNotMatch(R[0].text,/Такого понятия/,t+' '+q); } });
  test('предлог, «вторая» и «самая большая» — про них и ответ',async()=>{ const last=async(t,k,...q)=>{ const R=await talk({t,k,q}); return R[R.length-1].text; };
    assert.match(await last('perp',0,'к какой прямой перпендикуляр'),/^К прямой a/); assert.match(await last('tcone',1,'зачем образующая','а вторая прямая какая'),/^Вторая — касательная t/);
    assert.doesNotMatch(await last('csph',2,'какой самый большой радиус сферы'),/^Rmin/); assert.match(await last('fig',4,'какой отрезок откладывать'),/^Половину основания/); });
}
