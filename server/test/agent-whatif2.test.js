/* Приёмка «а если иначе / почему так / зачем» (live/whatif.js) на вопросах, которых не видел автор правил: data/agent-whatif2.json — {t — задача, k — шаг с 1, q, need — что обязано быть в ответе (или чего быть не должно)}. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers'), RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const Si=require('../lib/agent/sites'), WI=require('../lib/agent/ask/live/whatif');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0', RK3_MEMBER:'all'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
test('замена, выбор, польза: верный вывод и причина',async()=>{ const app=club({cfg:{openSignup:true, agent:FL, rk3Open:true}, agentModels:{reader:off, planner:off, mk:()=>off}}); let u=0; const bad=[];
  for(const x of require('./data/agent-whatif2.json')){ const who='y'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(7e6+u),first_name:'Студент'},{who});
    const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:x.t,seed:1}, k:x.k-1, mode:'ask', text:x.q},{as:who}), a=String(r.data.text||''); if(!new RegExp(x.need,'i').test(a)) bad.push(x.t+' ш'+x.k+' '+x.q+' → '+a.slice(0,120)); }
  assert.deepEqual(bad,[]); });
test('ось вдоль AB: для высоты нельзя, для ребра — так и надо; вторая ось — поперёк (все варианты)',()=>{ for(let n=1;n<=30;n++){ const C=Si.taskOf({id:'dng3v'+n}), at=re=>C.q.steps.findIndex(s=>re.test(s.title)), v=(q,k)=>(WI.match(q,C,k)||{}).v;
  assert.equal(v('а если ось параллельно AB поставлю',1),'no'); assert.equal(v('а если ось параллельно AB поставлю',at(/π₄: AB/)),'yes'); assert.equal(v('а можно ось параллельно ребру поставить',at(/x₄₅/)),'no'); } });
test('эксцентрические сферы: вторая поверхность названа верно',()=>{ const RK=require('../lib/rk3/tutor'); for(let s=1;s<=30;s++){ const C=RK.taskOf({id:'esph',seed:s}), t=WI.match('можно центр в другом месте взять',C,1).text; assert.equal(/конус/.test(t),/конус/.test(C.q.cond)); } });
