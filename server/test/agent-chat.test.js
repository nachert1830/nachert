/* Разговоры о предмете: по 4–5 коротких реплик подряд на одном шаге («что за предмет» → «где он» → «а второй» → «не сошлось»).
   data/agent-chat.json: {work, trap, hold, holdtrap}; реплика — [шаг с 1, текст, что обязано быть («A&&B» — и то и другое), чего быть не должно, 'trap'?].
   Ловушка (реплика с 'trap'): смена темы, просьба ответа, сверка числа, не по курсу, усталость, «спасибо» — слой разговора (live/chat.js) молчит.
   hold — написаны до кода: по их текстам код не правят и без -v они не печатаются.
   Замер: node server/test/agent-chat.test.js --report [-v] [--hold] */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель не нужна'); };
const SET=require('./data/agent-chat.json');
let app=null, u=0;
async function talk(c){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='c'+(++u); app.clock.t+=16*6e4;
  await app.yandex({id:String(7e6+u),first_name:'Студент'},{who}); const out=[];
  for(const [k,q,must,not,flag] of c.turns){ app.clock.t+=2e4;
    const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:c.t,seed:1}, k:k-1, mode:'try', text:q},{as:who}); assert.equal(r.status,200,c.t+' ш'+k+' '+q+' → '+r.status);
    out.push({k,q,must,not,flag,text:String(r.data.text||''), ask:r.data.ui&&r.data.ui.ask||{}}); }
  return out; }
const yo=s=>String(s).replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i');
function judge(t){ const a=yo(t.text);
  if(t.flag==='trap') return t.ask.chat?['сработал слой '+t.ask.chat]:[];
  return (t.must?t.must.split('&&').filter(m=>!rx(m).test(a)).map(m=>'нет '+m):[]).concat(t.not&&rx(t.not).test(a)?['лишнее '+t.not]:[]); }
async function run(set){ const out=[]; for(const c of set){ const turns=await talk(c); turns.forEach(t=>{ t.bad=judge(t); }); out.push({c,turns}); } return out; }
const stat=(L,trap)=>{ const T=L.flatMap(x=>x.turns).filter(t=>trap?t.flag==='trap':true);
  return {реплик:T.length, верно:T.filter(t=>!t.bad.length).length, разговоров:L.length, целиком:L.filter(x=>x.turns.every(t=>!t.bad.length)).length, слой:T.filter(t=>t.ask.chat).length}; };
module.exports={run, stat, judge, SET};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const v=process.argv.includes('-v');
  const show=L=>{ for(const x of L) for(const t of x.turns) if(t.bad.length) console.log(x.c.id,x.c.t,'ш'+t.k,t.q,'→',t.text.slice(0,170),'['+t.bad.join('; ')+']',t.ask.chat||''); };
  const o=await run(SET.work); console.log('рабочая',JSON.stringify(stat(o))); const tr=await run(SET.trap); console.log('ловушки',JSON.stringify(stat(tr,true))); if(v){ show(o); show(tr); }
  if(process.argv.includes('--hold')){ console.log('отложенная',JSON.stringify(stat(await run(SET.hold)))); console.log('ловушки (отложенные)',JSON.stringify(stat(await run(SET.holdtrap),true))); }
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  test('разговоры о предмете через сервер: часть рабочей верна, на ловушках слой молчит',async()=>{
    const work=await run(SET.work.filter((c,i)=>i%3===0)), traps=await run(SET.trap.concat(SET.holdtrap).filter((c,i)=>i%3===0));
    const s=stat(work), t=stat(traps,true); assert.ok(s.верно>=s.реплик-2,'рабочая '+s.верно+'/'+s.реплик); assert.equal(t.верно,t.реплик,'ловушки '+t.верно+'/'+t.реплик); });
}
