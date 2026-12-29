/* Вопросы «какой именно»: какую плоскость / прямую / сферу брать, что за X, от чего до чего, что с чем, откуда куда.
   data/agent-which.json: разговоры, проверяется последняя реплика — ПЕРВОЕ предложение называет именно тот предмет (имя, плоскость, между чем и чем).
   Ловушки (trap): определения, просьбы числа или готового, свои утверждения, вопросы не по шагу — слой молчит.
   Половина отложенная (hold — писана до кода, по её текстам код не правят, тексты не печатаются).
   Замер: node server/test/agent-which.test.js --report [-v] [--hold] */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {talk}=require('./agent-cond.test.js');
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
