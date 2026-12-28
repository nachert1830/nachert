'use strict';
/* Особые случаи на листе — приёмка: у вариантов разные прямые, фигуры и поверхности, ответ называет буквы своего варианта. [задача, шаг с 1, реплика, обязано быть, не должно быть] */
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers'), RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight'), D=require('./data/agent-odd2.json');
const O=require('../lib/agent/ask/live/odd'), S=require('../lib/agent/sites'), TU=require('../lib/rk3/tutor'), GEN=require('../lib/rk3/gen'), SET=require('./data/agent-odd.json').set;
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0', RK3_MEMBER:'all'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };

test('ответ про свой вариант',async()=>{ const app=club({cfg:{openSignup:true, agent:FL, rk3Open:true}, agentModels:{reader:off, planner:off, mk:()=>off}}), bad=[]; let u=0;
  for(const [t,k,q,yes,no] of D){ const who='od'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
    const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t,seed:1}, k:k-1, mode:'ask', text:q},{as:who}), a=String(r.data.text||'');
    if(!a||yes&&!new RegExp(yes).test(a)||no&&new RegExp(no).test(a)) bad.push(t+' ш'+k+' «'+q+'» → '+a.slice(0,220)); }
  assert.deepEqual(bad,[]); });

test('ни на одном варианте нет чужих тел, углов и размеров',()=>{ const bad=new Set(), W=['конус','цилиндр','сфер','эллипс','60°','80 мм'], fam=t=>t.replace(/v\d+$/,'');
  const cs=S.list().filter(x=>/^d[ni]g/.test(x.t)).map(x=>[x.t,S.taskOf({id:x.t})]); for(const {id} of GEN.TOPICS) for(let s=1;s<=12;s++) cs.push([id,TU.taskOf({id,seed:s})]);
  for(const [t,C] of cs){ if(!C) continue; const z=(String(C.q.cond)+C.q.steps.map(x=>x.t+JSON.stringify(x.x||'')).join(' ')).replace(/<[^>]+>/g,'').toLowerCase();
    for(const x of SET) if(fam(x[0])===fam(t)) for(let k=0;k<C.q.steps.length;k++){ const r=O.match(x[2],C,k); if(!r) continue; const a=r.text.toLowerCase(); for(const w of W) if(a.includes(w)&&!z.includes(w)) bad.add(t+' '+w+': '+r.text.slice(0,90)); if(/undefined|\u0001/.test(r.text)) bad.add(t+' '+r.text); } }
  assert.deepEqual([...bad].slice(0,5),[]); });
