/* Сетка «шаг × предмет × вид вопроса» для ДЗ 4 и инженерной графики (live/grid.js, grid-d4.js, grid-ig.js).
   data/agent-gridig.json: work и hold — разговоры {t (ДЗ), v (вариант), turns:[[шаг с 1, реплика, что обязано быть («A&&B» — и то и другое), чего быть не должно]]},
   trap — [ДЗ, вариант, шаг, реплика]: сетка молчит. hold написаны до кода, равномерно по заданиям и шагам: по их текстам код не правят и без -v они не печатаются.
   Замер: node server/test/agent-gridig.test.js --report [-v] [--hold]; «было» — с AGENT_GRID=0. */
process.env.AGENT_GRID=process.env.AGENT_GRID||'1';
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель не нужна'); };
const SET=require('./data/agent-gridig.json');
let app=null, u=0;
async function talk(t,v,turns){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='z'+(++u); app.clock.t+=16*6e4;
  await app.yandex({id:String(9e6+u),first_name:'Студент'},{who}); const out=[];
  for(const [k,q,must,not] of turns){ app.clock.t+=2e4;
    const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:'d'+t+'v'+v,seed:1}, k:k-1, mode:'try', text:q},{as:who}); assert.equal(r.status,200,t+'v'+v+' ш'+k+' '+q+' → '+r.status);
    out.push({k,q,must,not,text:String(r.data.text||''), ask:r.data.ui&&r.data.ui.ask||{}}); }
  return out; }
const yo=s=>String(s).replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i');
const judge=t=>(t.must?t.must.split('&&').filter(m=>!rx(m).test(yo(t.text))).map(m=>'нет '+m):[]).concat(t.not&&rx(t.not).test(yo(t.text))?['лишнее '+t.not]:[]);
async function run(set){ const out=[]; for(const c of set){ const turns=await talk(c.t,c.v,c.turns); turns.forEach(t=>{ t.bad=judge(t); }); out.push({c,turns}); } return out; }
const stat=L=>{ const T=L.flatMap(x=>x.turns); return {реплик:T.length, верно:T.filter(t=>!t.bad.length).length, разговоров:L.length, целиком:L.filter(x=>x.turns.every(t=>!t.bad.length)).length, сетка:T.filter(t=>t.ask.grid).length}; };
async function traps(list){ const out=[]; for(const [t,v,k,q] of list){ const [x]=await talk(t,v,[[k,q]]); out.push({t,v,k,q,text:x.text,grid:x.ask.grid}); } return out; }
module.exports={run, stat, traps, SET};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const v=process.argv.includes('-v');
  const show=L=>{ for(const x of L) for(const t of x.turns) if(t.bad.length) console.log(x.c.t+'v'+x.c.v,'ш'+t.k,t.q,'→',t.text.slice(0,200),'['+t.bad.join('; ')+']',t.ask.grid||''); };
  const o=await run(SET.work); console.log('рабочая',JSON.stringify(stat(o))); const tr=await traps(SET.trap); console.log('ловушки',tr.length,'сетка молчит',tr.filter(x=>!x.grid).length);
  if(v){ show(o); tr.filter(x=>x.grid).forEach(x=>console.log('ловушка',x.t,x.q,'→',x.text,x.grid)); }
  if(process.argv.includes('--hold')) console.log('отложенная',JSON.stringify(stat(await run(SET.hold))));
  process.exit(0); })();
