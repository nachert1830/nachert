/* РК3, ДЗ 4 и тетрадь: прямое «да» / «нет» на утверждение своими словами. data/agent-yn2.json: 180 утверждений (РК3 — 70, ДЗ 4 — 40, тетрадь — 70; верных и
   неверных поровну) и 18 ловушек (yn: null — вердикта быть не должно). hold=true — другая манера, по ним не чинят, только меряют. Ожидания выведены из текстов шагов.
   Замер «до» (main 2e0d51a): открытый 57/90 (без вердикта 33, ложных 2: по одному в РК3 и ДЗ 4; ловушки 8/10), hold 19/90 (без вердикта 71, ложных 0; ловушки 8/8).
   По частям «до»: РК3 17/35 и 7/35, ДЗ 4 13/20 и 5/20, тетрадь 27/35 и 7/35.
   Замер: node server/test/agent-yn2.test.js --report [-v] (-v печатает только открытые). Моделей нет. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const SET=require('./data/agent-yn2.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function ask(t,seed,k,q){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(6e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t,seed}, k, mode:'try', text:q},{as:who}); assert.equal(r.status,200,t+' '+q+' → '+r.status); return String(r.data.text||''); }
const verdictOf=a=>/^да(?![а-я])/i.test(a)?'да':/^нет(?![а-я])/i.test(a)?'нет':null;
async function run(set){ const out=[]; for(const x of set){ const a=await ask(x.t,x.seed,x.k,x.q), g=verdictOf(a); out.push({x,a,g,ok:g===x.yn,lie:!!g&&g!==x.yn}); } return out; }
const stat=L=>{ const Y=L.filter(r=>r.x.yn), T=L.filter(r=>!r.x.yn); return {n:Y.length, ok:Y.filter(r=>r.ok).length, none:Y.filter(r=>!r.g).length, lie:L.filter(r=>r.lie).length, traps:T.filter(r=>r.ok).length+'/'+T.length}; };
const MAIN=require.main===module;
if(MAIN&&process.argv.includes('--report')) run(SET).then(out=>{ for(const h of [false,true]){ const L=out.filter(r=>r.x.hold===h); console.log(h?'hold':'открытый',JSON.stringify(stat(L)),['rk3','dz4','wb'].map(s=>{ const t=stat(L.filter(r=>r.x.sec===s)); return s+' '+t.ok+'/'+t.n+' ложь '+t.lie+' ловушки '+t.traps; }).join(' | ')); }
  if(process.argv.includes('-v')) for(const r of out) if(!r.ok&&!r.x.hold) console.log(r.x.id,r.x.t,r.x.k,'['+r.x.yn+']',r.x.q,'\n   →',r.a.slice(0,150)); process.exit(0); });
else { let once=null; const all=()=>once||(once=run(SET));
  test('да/нет по фактам шагов: ложных нет, все ловушки без вердикта',async()=>{ const out=await all(), bad=out.filter(r=>r.lie); assert.deepEqual(bad.map(r=>r.x.id+' '+r.x.q+' → '+r.a.slice(0,100)),[]); });
  test('да/нет по фактам шагов: открытый ≥ 85 %, отложенный ≥ 70 %',async()=>{ const out=await all(); for(const [h,need] of [[false,0.85],[true,0.7]]){ const s=stat(out.filter(r=>r.x.hold===h)); assert.ok(s.ok/s.n>=need,(h?'hold ':'открытый ')+s.ok+'/'+s.n); } }); }
module.exports={ask, run, verdictOf, stat};
