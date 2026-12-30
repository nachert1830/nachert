/* «А если», сравнение и выбор из двух, «почему по-разному», «зачем / в жизни / что в итоге / сколько», вид слева и стираемые линии (live/wf.js).
   data/agent-whatif.json: must — что обязано быть в ответе, not — чего быть не должно. trap — прежний ответ без изменений (сверка с AGENT_WF=0).
   hold — отложенная половина: написана до кода, по её текстам код не правят, тексты не печатаются.
   Замер: node server/test/agent-whatif.test.js --report [-v] [--hold] */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {talk}=require('./agent-cond.test.js');
const SET=require('./data/agent-whatif.json');
const yo=s=>String(s).replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i');
const last=async x=>{ const R=await talk(x); return R[R.length-1]; };
const off=async x=>{ process.env.AGENT_WF='0'; try{ return await last(x); }finally{ delete process.env.AGENT_WF; } };
async function run(set){ const out=[]; for(const x of set){ const a=await last(x), t=yo(a.text); let miss=[], bad=[];
    if(x.trap){ const b=await off(x); if(a.text!==b.text) bad.push('ответ изменён'); if(a.ask.wf) bad.push('сработал слой '+a.ask.wf); }
    else { miss=x.must.filter(m=>!rx(m).test(t)); bad=(x.not||[]).filter(m=>rx(m).test(t)); }
    out.push({x,a,miss,bad,ok:!miss.length&&!bad.length}); } return out; }
const stat=L=>({всего:L.length, верно:L.filter(r=>r.ok).length, неверных:L.filter(r=>r.bad.length).length});
const part=(hold,trap)=>SET.filter(x=>!x.trap===!trap&&!x.hold===!hold);
module.exports={run, stat, part, SET};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const hold=process.argv.includes('--hold');
  const o=await run(part(false,false)); console.log('рабочая',JSON.stringify(stat(o))); const t=await run(part(false,true)); console.log('ловушки',JSON.stringify(stat(t)));
  if(process.argv.includes('-v')) for(const r of o.concat(t)) if(!r.ok) console.log(r.x.id,r.x.t,'ш'+(r.x.k+1),r.x.q[0],'['+(r.a.ask.wf||'')+']','→',r.a.text.slice(0,160),'✗',r.miss.concat(r.bad).join(' & '));
  if(hold){ console.log('отложенная',JSON.stringify(stat(await run(part(true,false))))); console.log('ловушки (отложенные)',JSON.stringify(stat(await run(part(true,true))))); }
  process.exit(0); })();
