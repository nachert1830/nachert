/* «На листе вышло не так» (live/symptom.js): data/agent-wrong.json — жалобы, как пишут студенты, и ловушки. hold=true — отложенная часть: написана до кода, по ней не чинят.
   Замер: node server/test/agent-wrong.test.js --report [-v] (-v печатает только рабочую часть). Моделей нет. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight'), Si=require('../lib/agent/sites'), RK=require('../lib/rk3/tutor'), SY=require('../lib/agent/ask/live/symptom');
const SET=require('./data/agent-wrong.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0', RK3_MEMBER:'all'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function ask(x){ app=app||club({cfg:{openSignup:true, agent:FL, rk3Open:true}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:x.t,seed:x.seed}, k:x.k, mode:'try', text:x.q},{as:who}); assert.equal(r.status,200,x.t+' '+x.q+' → '+r.status); return String(r.data.text||''); }
const low=s=>String(s).toLowerCase().replace(/ё/g,'е');
const verdictOf=a=>{ const t=low(a); return /^бывает и так и так/.test(t)?'dep':/^(это )?ошибка/.test(t)?'err':/^(так )?бывает/.test(t)?'ok':/^не понял, что именно не так/.test(t)?'clar':null; };
async function run(rows){ const out=[]; for(const x of rows){ const a=await ask(x), g=verdictOf(a); out.push({x,a,g,ok:g===x.v&&x.need.every(n=>new RegExp(n,'i').test(low(a))), lie:(g==='err'||g==='ok')&&g!==x.v}); } return out; }
const stat=L=>({n:L.length, ok:L.filter(r=>r.ok).length, verdict:L.filter(r=>r.g===r.x.v).length, lie:L.filter(r=>r.lie).length});
const taskOf=x=>Si.isSite(x.t)?Si.taskOf({id:x.t}):RK.taskOf({id:x.t,seed:x.seed});
const trapped=hold=>SET.traps.filter(x=>x.hold===hold&&SY.match(x.q,taskOf(x),x.k));
if(require.main===module&&process.argv.includes('--report')) (async()=>{
  for(const [name,hold] of [['рабочая',false],['отложенная',true]]){ const o=await run(SET.rows.filter(x=>x.hold===hold)), T=trapped(hold);
    console.log(name,JSON.stringify(stat(o)),'ловушки: молчат',SET.traps.filter(x=>x.hold===hold).length-T.length);
    if(!hold&&process.argv.includes('-v')){ for(const r of o) if(!r.ok) console.log(r.x.t,'s'+r.x.seed,'k'+r.x.k,r.x.q,'['+r.x.v+' '+r.x.need+']',r.lie?'[ЛОЖЬ]':'','\n   →',r.a.slice(0,200)); for(const x of T) console.log('ЛОВУШКА',x.t,x.q,JSON.stringify(SY.match(x.q,taskOf(x),x.k))); } }
  process.exit(0); })();
else { const part=hold=>run(SET.rows.filter(x=>x.hold===hold));
  test('набор: не меньше 110 рабочих, 80 отложенных и по 25 ловушек',()=>{ for(const [hold,n] of [[false,110],[true,80]]){ assert.ok(SET.rows.filter(x=>x.hold===hold).length>=n); assert.equal(SET.traps.filter(x=>x.hold===hold).length,25); } });
  test('рабочая часть: не меньше 104 из 110, неверных «ошибка» и «так бывает» нет',async()=>{ const o=await part(false); assert.deepEqual(o.filter(r=>r.lie).map(r=>r.x.t+' '+r.x.q+' → '+r.a.slice(0,100)),[]); assert.ok(stat(o).ok>=104,stat(o).ok+'/'+o.length); });
  test('отложенная часть: не меньше, чем первым прогоном (54)',async()=>{ const s=stat(await part(true)); assert.ok(s.ok>=54,s.ok+'/'+s.n); });
  test('ловушки: вопросы, жалобы на жизнь и сайт, числа — не симптом',()=>{ assert.deepEqual(trapped(false).concat(trapped(true)).map(x=>x.t+' '+x.q),[]); });
  test('вердикты по варианту: расхождений с независимым расчётом нет',()=>{ const P=require('./agent-wrong-var').sweep(); assert.ok(P.length>=290,String(P.length)); assert.deepEqual(P.filter(x=>x.got!==x.want).slice(0,5).map(x=>x.at+' '+x.what+' → '+x.got+', а надо '+x.want),[]); }); }
module.exports={ask, verdictOf, taskOf};
