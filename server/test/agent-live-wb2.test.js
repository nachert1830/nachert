/* Рабочая тетрадь, начерт: вердикт по фактам из шагов и ответы «почему / как / куда / зачем». data/agent-live-wb2.json: 60 «да / нет» (поровну) и 40 вопросов, другими словами,
   записаны до правок; половина отложенная (hold) — по ней не чинят и меряют один раз в конце. Моделей нет.
   «До» (b71d415), только открытая часть: вердикт 2/30, вопросы 13/20, ложных 0. Hold «до» не мерили.
   Замер: node server/test/agent-live-wb2.test.js --report [-v]  (открытая часть; --hold — и отложенная; -v печатает только открытые провалы) */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const SET=require('./data/agent-live-wb2.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
const low=s=>String(s||'').toLowerCase().replace(/ё/g,'е');
let app=null, u=0;
async function ask(t,k,q){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(7e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t,seed:1}, k, mode:'try', text:q},{as:who}); assert.equal(r.status,200,t+' '+q+' → '+r.status); return String(r.data.text||''); }
const verdictOf=a=>/^да(?![а-я])/.test(low(a))?'да':/^нет(?![а-я])/.test(low(a))?'нет':null;
async function run(set){ const out=[]; for(const x of set){ const a=await ask(x.t,x.k,x.q), g=verdictOf(a), miss=x.must.filter(m=>!new RegExp(low(m),'i').test(low(a))), lie=!!g&&g!==x.yn; out.push({x,a,g,miss,lie,ok:!lie&&!miss.length&&(!x.yn||g===x.yn)}); } return out; }
const stat=L=>{ const y=L.filter(r=>r.x.kind==='yn'), q=L.filter(r=>r.x.kind==='wh'); return {yn:y.length, verdict:y.filter(r=>r.g===r.x.yn).length, lie:L.filter(r=>r.lie).length, wh:q.length, ok:q.filter(r=>r.ok).length}; };
const open=SET.filter(x=>!x.hold), hold=SET.filter(x=>x.hold);
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const o=await run(open); console.log('открытый',JSON.stringify(stat(o)));
  if(process.argv.includes('--hold')) console.log('hold',JSON.stringify(stat(await run(hold))));
  if(process.argv.includes('-v')) for(const r of o) if(!r.ok) console.log(r.x.id,r.x.t,'k'+r.x.k,r.x.q,'\n   →',r.a.slice(0,200),r.lie?'[ЛОЖЬ]':'',r.miss.join(' & '));
  process.exit(0); })();
else { let once=null; const both=()=>once||(once=(async()=>({o:await run(open), h:await run(hold)}))());
  test('открытая часть: вердикт ≥ 60 %, вопросы ≥ 80 %',async()=>{ const s=stat((await both()).o); assert.ok(s.verdict>=Math.ceil(s.yn*0.6),'вердикт '+s.verdict+'/'+s.yn); assert.ok(s.ok>=Math.ceil(s.wh*0.8),'вопросы '+s.ok+'/'+s.wh); });
  test('ложных «да» и «нет» нет ни в одной части',async()=>{ const {o,h}=await both(); assert.deepEqual(o.concat(h).filter(r=>r.lie).map(r=>r.x.id+' '+r.x.q+' → '+r.a.slice(0,100)),[]); }); }
