/* «Застрял» (live/stuck.js): вышло не так, ошибся на шаге N, запутался в буквах и осях, дано / найти, сколько осталось, проще, защита и баллы.
   data/agent-stuck.json: {t, k, kind, q, must, not}; ловушки (trap) — слой молчит. Половина отложенная (hold — писана до кода, по её текстам код не правят, тексты не печатаются).
   Замер: node server/test/agent-stuck.test.js --report [-v] [--hold]   (-v печатает только открытые провалы) */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function talk(x){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:x.t,seed:1}, k:x.k, mode:'try', text:x.q},{as:who}); assert.equal(r.status,200,x.t+' ш'+(x.k+1)+' '+x.q+' → '+r.status);
  return {text:String(r.data.text||''), ask:r.data.ui&&r.data.ui.ask||{}}; }
const SET=require('./data/agent-stuck.json');
const yo=s=>String(s).replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i');
async function run(set){ const out=[]; for(const x of set){ const R=await talk(x), a=yo(R.text); let miss=[], bad=[];
    if(x.trap){ if(R.ask.stuck) bad.push('сработал слой '+R.ask.stuck); } else { miss=x.must.filter(m=>!rx(m).test(a)); bad=(x.not||[]).filter(m=>rx(m).test(a)); }
    out.push({x,R,miss,bad,ok:!miss.length&&!bad.length}); } return out; }
const stat=L=>({реплик:L.length, верно:L.filter(r=>r.ok).length, 'слой':L.filter(r=>r.R.ask.stuck).length});
const part=(hold,trap)=>SET.filter(x=>!x.trap===!trap&&!x.hold===!hold);
module.exports={run, SET, stat, part};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const v=process.argv.includes('-v');
  const o=await run(part(false,false)); console.log('рабочая',JSON.stringify(stat(o))); const t=await run(part(false,true)); console.log('ловушки (открытые)',JSON.stringify(stat(t)));
  if(v) for(const r of o.concat(t)) if(!r.ok) console.log(r.x.id,r.x.t,'ш'+(r.x.k+1),r.x.q,'→',r.R.text.slice(0,160),r.miss.length?'[нет '+r.miss.join(' & ')+']':'',r.bad.length?'[НЕВЕРНО '+r.bad.join()+']':'','| '+Object.keys(r.R.ask).filter(k=>!/intent|conf|topic|^do$/.test(k)).join(','));
  if(process.argv.includes('--hold')){ console.log('отложенная',JSON.stringify(stat(await run(part(true,false))))); console.log('ловушки (отложенные)',JSON.stringify(stat(await run(part(true,true))))); }
  process.exit(0); })();
