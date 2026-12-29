/* Разговоры по 3–6 реплик: студент спрашивает коротко («а где она», «сколько их», «нарисовал»), ответ обязан держать предмет разговора.
   data/agent-long.json: у реплики must — что обязано быть в ответе, not — чего быть не должно. Ловушки (trap): ответ такой же, как без слоя предмета
   (live/thread.js, выключается AGENT_THREAD=0). Половина отложенная (hold — писана до кода, по её текстам код не правят, тексты не печатаются).
   Замер: node server/test/agent-long.test.js --report [-v] [--hold] */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let u=0;
const mk=()=>club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}});
async function talk(app,x){ const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who}); const out=[];
  for(const t of x.turns){ app.clock.t+=2e4; const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:x.t,seed:1}, k:x.k-1, mode:'try', text:t.q},{as:who});
    assert.equal(r.status,200,x.t+' ш'+x.k+' '+t.q+' → '+r.status); out.push({text:String(r.data.text||''), ask:r.data.ui&&r.data.ui.ask||{}}); } return out; }
const SET=require('./data/agent-long.json');
const yo=s=>String(s).replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i');
/* переспрос слоя предмета или прежнего слоя уточнений */
const asked=R=>R.ask.thread==='which'||R.ask.do==='clarify';
async function run(set){ const app=mk(), base=set.some(x=>x.trap)?mk():null, out=[];
  for(const x of set){ const R=await talk(app,x);
    if(x.trap){ process.env.AGENT_THREAD='0'; let B; try{ B=await talk(base,x); } finally{ delete process.env.AGENT_THREAD; }
      out.push({x, turns:x.turns.map((t,i)=>({t, R:R[i], miss:[], bad:R[i].text===B[i].text?[]:['ответ изменился, был: '+B[i].text.slice(0,100)]}))}); }
    else out.push({x, turns:x.turns.map((t,i)=>{ const a=yo(R[i].text); return {t, R:R[i], miss:t.must.filter(m=>!rx(m).test(a)), bad:t.not.filter(m=>rx(m).test(a)).concat(i&&R[i].text===R[i-1].text?['тот же ответ дважды']:[])}; })}); }
  for(const c of out){ for(const r of c.turns) r.ok=!r.miss.length&&!r.bad.length; c.ok=c.turns.every(r=>r.ok); }
  return out; }
const stat=L=>{ const T=[].concat(...L.map(c=>c.turns)); return {разговоров:L.length, 'целиком верно':L.filter(c=>c.ok).length, реплик:T.length, 'реплик верно':T.filter(r=>r.ok).length, переспросов:T.filter(r=>asked(r.R)).length}; };
const part=(hold,trap)=>SET.filter(x=>!x.trap===!trap&&!x.hold===!hold);
module.exports={run, SET, stat, part};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const v=process.argv.includes('-v');
  const o=await run(part(false,false)); console.log('рабочая',JSON.stringify(stat(o))); const t=await run(part(false,true)); console.log('ловушки (открытые)',JSON.stringify(stat(t)));
  if(v) for(const c of o.concat(t)) for(const r of c.turns) if(!r.ok) console.log(c.x.id,c.x.t,'ш'+c.x.k,r.t.q,'→',r.R.text.slice(0,200),r.miss.length?'[нет '+r.miss.join(' & ')+']':'[лишнее '+r.bad.join()+']',r.R.ask.thread||'');
  if(process.argv.includes('--hold')){ console.log('отложенная',JSON.stringify(stat(await run(part(true,false))))); console.log('ловушки (отложенные)',JSON.stringify(stat(await run(part(true,true))))); }
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  /* утверждения карточек по всем вариантам: 6 зёрен РК3 и 30 вариантов ДЗ — без дыр, чужих букв и тел */
  test('предметы разговора на всех вариантах: в ответах нет дыр, чисел расчёта и букв, которых в задаче нет',()=>{
    const S=require('../lib/agent/sites'), G=require('../lib/rk3/gen'), CARDS=require('../lib/agent/ask/live/thread-cards');
    const tasks=[]; for(const t of 'perp fig apex figx tsph tcone ttor lsurf lsx proj pl csph esph tocyl monge'.split(' ')) for(let s=1;s<=6;s++) tasks.push([t+':'+s,{q:G.make(t,s)}]);
    for(const d of ['ng1','ng2','ng3','ng4','ng5','ig3','ig4','ig5','ig6']) for(let v=1;v<=30;v++){ const C=S.taskOf({id:'d'+d+'v'+v}); if(C) tasks.push(['d'+d+'v'+v,C]); }
    const bad=new Set(); let n=0;
    for(const [id,C] of tasks){ const all=String(C.q.cond+' '+C.q.steps.map(s=>[s.title,s.t,JSON.stringify(s.x||{})].join(' ')).join(' ')).replace(/<[^>]+>/g,'');
      C.q.steps.forEach((_,k)=>{ for(const c of CARDS.of(C,k)){ const A=[]; for(const key of 'what how why where from to count which order next check find done front top'.split(' ')) if(c[key]) A.push(...c[key]); for(const [,a] of (c.x||[]).concat(c.hard||[])) A.push(...[].concat(a));
        for(const a of A){ n++; if(/undefined|NaN|null|\[object|  |«»/.test(a)||/\d\s*мм|≈|\d,\d/.test(a)||(a.match(/[ΣΓβμψ]|[A-Z][₀-₉]?/g)||[]).some(m=>all.indexOf(m)<0)) bad.add(id+' ш'+(k+1)+' '+c.id+': '+a); } } }); }
    assert.ok(n>30000,String(n)); assert.deepEqual([...bad].slice(0,5),[]); });
  test('короткие вопросы: ответ о предмете разговора, а не о соседнем',async()=>{
    const app=mk(), say=async(t,k,...q)=>(await talk(app,{t,k,turns:q.map(x=>({q:x}))})).pop().text;
    assert.match(await say('perp',3,'откуда взялась точка d','а на фасаде'),/D″ лежит на a″/); assert.match(await say('proj',3,'зачем параллель','а радиус откуда'),/от центра сферы/);
    assert.match(await say('csph',7,'что делать с отрезками','сколько там точек'),/две точки линии, передняя и задняя/); assert.match(await say('tocyl',2,'что такое q'),/^Q — центр нижнего основания/);
    assert.match(await say('dng3v20',12,'где ось'),/горизонталь h/); assert.match(await say('dng5v4',7,'зачем образующая','а касательная'),/на следующем шаге/); assert.doesNotMatch(await say('pl',9,'почему тут штрих а не сплошная'),/касаются/); });
  test('разговоры через сервер: часть рабочей держит предмет, на ловушках ответ прежний',async()=>{
    const s=stat(await run(part(false,false).filter((x,i)=>i%4===0))), tr=stat(await run(part(false,true).filter((x,i)=>i%2===0)));
    assert.ok(s['реплик верно']>=s.реплик*0.9,'рабочая '+s['реплик верно']+'/'+s.реплик); assert.equal(tr['реплик верно'],tr.реплик,'ловушки '+tr['реплик верно']+'/'+tr.реплик); });
}
