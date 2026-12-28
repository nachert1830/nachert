/* Особый случай на листе (live/odd.js): совпало, не пересеклось, одна точка, касание, не влезло, особое положение, тупой угол, перевернулось, у друга иначе, «можно меньше».
   data/agent-odd.json: set — [задача, шаг с 1, реплика, вывод (err|ok|dep, через |), что обязано быть, hold], половина hold отложена — по ней не чинят; traps — похожие реплики других видов.
   Замер идёт по всему пути (API), моделей нет. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers'), RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const O=require('../lib/agent/ask/live/odd'), S=require('../lib/agent/sites'), TU=require('../lib/rk3/tutor'), D=require('./data/agent-odd.json');
const taskOf=t=>S.isSite(t)?S.taskOf({id:t}):TU.taskOf({id:t,seed:1});
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0', RK3_MEMBER:'all'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };

/* вывод, заявленный в начале ответа */
const verdict=a=>/^(Это ошибка|Ошибка)/.test(a)?'err':/^(Так бывает|Бывает(?! и так))/.test(a)?'ok':/^Бывает и так и так/.test(a)?'dep':null;
let once=null; const run=()=>once||(once=(async()=>{ const app=club({cfg:{openSignup:true, agent:FL, rk3Open:true}, agentModels:{reader:off, planner:off, mk:()=>off}}); let u=0; const out=[];
  for(const [t,k,q,v,need,hold] of D.set){ const who='z'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(9e6+u),first_name:'Студент'},{who});
    const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t,seed:1}, k:k-1, mode:'ask', text:q},{as:who}), a=String(r.data.text||''), got=verdict(a), vs=v.split('|');
    out.push({t,k,q,a,hold, lie:!!got&&!vs.includes(got), ok:!!got&&vs.includes(got)&&new RegExp(need,'i').test(a)}); }
  return out; })());

test('набор: 160 реплик, половина отложена; 80 ловушек',()=>{ assert.equal(D.set.length,160); assert.equal(D.set.filter(x=>x[5]).length,80); assert.ok(D.traps.length>=80); });
test('рабочая половина: верный вывод и суть не меньше 93 %, неверных выводов нет',async()=>{ const r=(await run()).filter(x=>!x.hold), bad=r.filter(x=>!x.ok).map(x=>x.t+' ш'+x.k+' '+x.q+' → '+x.a.slice(0,120));
  assert.ok(bad.length<=5,bad.join('\n')); assert.deepEqual(r.filter(x=>x.lie).map(x=>x.q),[]); });
test('отложенная половина: не меньше 68 %',async()=>{ const r=(await run()).filter(x=>x.hold); assert.ok(r.filter(x=>x.ok).length>=55,String(r.filter(x=>x.ok).length)); });
test('ловушки: объяснения, сверки, рассказы, ход работы, понятия — не перехватываем',()=>{ assert.deepEqual(D.traps.map(x=>[x,O.match(x[2],taskOf(x[0]),x[1]-1)]).filter(p=>p[1]).map(p=>p[0].join(' ')+' → '+p[1].kind),[]); });
test('все задачи, каждый шаг: без пустот, обрывков, непарных скобок и предметов из будущих шагов',()=>{ const ids=S.list().map(x=>x.t).concat(['perp','fig','apex','tsph','ttor','tcone','csph','esph','pl','lsurf','proj','figx','tocyl','lsx','monge']), bad=new Map(); let hit=0;
  for(const t of ids){ const C=taskOf(t); for(let k=0;k<C.q.steps.length;k++) for(const x of D.set){ const r=O.match(x[2],C,k); if(!r) continue; hit++; const a=r.text;
    if(/undefined|null|NaN|\[object|\s{2}|\s[,.;:]/.test(a)||a.split('(').length!==a.split(')').length||a.split('«').length!==a.split('»').length||!/\.$/.test(a)||a.length<60||a.length>420) bad.set(a,t+' ш'+(k+1)); } }
  assert.ok(hit>10000,String(hit)); assert.deepEqual([...bad].slice(0,5),[]); });
