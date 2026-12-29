/* Домашние по начерту ДЗ 1, 2, 3, 5: прямой ответ про свой шаг и разговор вдогонку. data/agent-hw.json: реплики (половина отложенная — hold, по ней не правят)
   и 60 ловушек. must — что обязано быть в ответе на последнюю реплику, not — чего быть не должно. Моделей нет.
   Замер: node server/test/agent-hw.test.js --report [-v] [--hold]   (-v печатает только открытые провалы) */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const SET=require('./data/agent-hw.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function ask(t,k,qs){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(7e6+u),first_name:'Студент'},{who});
  let text=''; for(const q of qs){ const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t,seed:1}, k, mode:'try', text:q},{as:who}); assert.equal(r.status,200,t+' '+q+' → '+r.status); text=String(r.data.text||''); app.clock.t+=2000; } return text; }
const rx=s=>new RegExp(s,'i'), yo=s=>s.replace(/ё/g,'е'), bare=s=>yo(s).replace(/[′″]/g,'');   /* «MN» засчитывается и за «M″N″» */
async function run(set){ const out=[]; for(const x of set){ const a=await ask(x.t,x.k,x.q), miss=x.must.filter(m=>!rx(yo(m)).test(yo(a))&&(/[′″]/.test(m)||!rx(yo(m)).test(bare(a)))), bad=x.not.filter(m=>rx(yo(m)).test(yo(a))); out.push({x,a,miss,bad,ok:!miss.length&&!bad.length}); } return out; }
const stat=L=>({всего:L.length, верно:L.filter(r=>r.ok).length, неверных:L.filter(r=>r.bad.length).length});
const part=(hold,trap)=>SET.filter(x=>!x.trap===!trap&&!x.hold===!hold);
module.exports={run, SET, stat, part};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const hold=process.argv.includes('--hold');
  const o=await run(part(false,false)); console.log('рабочая',JSON.stringify(stat(o))); const t=await run(part(false,true)); console.log('ловушки (открытые)',JSON.stringify(stat(t)));
  if(process.argv.includes('-v')) for(const r of o.concat(t)) if(!r.ok) console.log(r.x.id,r.x.t,'k'+r.x.k,r.x.q.join(' / '),'\n   →',r.a.slice(0,220),r.bad.length?'[НЕВЕРНО '+r.bad.join(' | ')+']':'нет: '+r.miss.join(' & '));
  if(hold){ console.log('отложенная',JSON.stringify(stat(await run(part(true,false))))); console.log('ловушки (отложенные)',JSON.stringify(stat(await run(part(true,true))))); }
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  /* Цель по отложенной — 85 % и 30/30 ловушек, не достигнута: первый прогон 126/178 (71 %) и 28/30. Пороги ниже — сторож от отката, не цель. */
  test('реплики: рабочая ≥ 95 %, отложенная ≥ 70 %, неверных нет',async()=>{ const o=await run(part(false,false)), h=await run(part(true,false)), s=stat(o), sh=stat(h);
    assert.ok(s.верно>=Math.ceil(s.всего*0.95),'рабочая '+s.верно+'/'+s.всего); assert.ok(sh.верно>=Math.ceil(sh.всего*0.70),'отложенная '+sh.верно+'/'+sh.всего);
    assert.deepEqual(o.concat(h).filter(r=>r.bad.length).map(r=>r.x.id+' '+r.x.q.join(' / ')),[]); });
  test('ловушки: открытые все, отложенных не меньше 28 из 30, неверных нет',async()=>{ const L=await run(part(false,true)), H=await run(part(true,true)); assert.deepEqual(L.filter(r=>!r.ok).map(r=>r.x.id+' '+r.x.q.join(' / ')),[]);
    assert.ok(stat(H).верно>=28,'отложенные ловушки '+stat(H).верно); assert.equal(stat(H).неверных,0); }); }
