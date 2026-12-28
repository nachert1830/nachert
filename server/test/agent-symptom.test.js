/* Симптомы (live/symptom.js): студент пишет, что на листе вышло не так. data/agent-symptom.json — 140 жалоб живым языком: верный исход (err — ошибка, ok — так бывает,
   dep — бывает и так и так, clar — переспросить) и слова, которые обязаны быть в причине или проверке. hold=true — отложенная половина: по ней не чинят, только меряют.
   Замер: node server/test/agent-symptom.test.js --report [-v] (-v печатает только открытые). Моделей нет. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const SET=require('./data/agent-symptom.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0', RK3_MEMBER:'all'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function ask(x,q){ app=app||club({cfg:{openSignup:true, agent:FL, rk3Open:true}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:x.t,seed:x.seed}, k:x.k, mode:'try', text:q==null?x.q:q},{as:who}); assert.equal(r.status,200,x.t+' '+x.q+' → '+r.status); return String(r.data.text||''); }
const low=s=>String(s).toLowerCase().replace(/ё/g,'е');
const verdictOf=a=>{ const t=low(a); return /^бывает и так и так/.test(t)?'dep':/^(ошибка|так быть не должно|нет(?![а-я]))|обязан\S* быть/.test(t)?'err':/^(бывает|так бывает|да(?![а-я])|так и должно|это нормально)/.test(t)?'ok':/^не понял, что именно не так/.test(t)?'clar':null; };
const has=(a,need)=>need.every(n=>new RegExp(n,'i').test(low(a)));
async function run(set){ const out=[]; for(const x of set){ const a=await ask(x), g=verdictOf(a); out.push({x,a,g,ok:g===x.v&&has(a,x.need), lie:(g==='err'||g==='ok')&&g!==x.v}); } return out; }
const stat=L=>({n:L.length, ok:L.filter(r=>r.ok).length, verdict:L.filter(r=>r.g===r.x.v).length, lie:L.filter(r=>r.lie).length});
module.exports={ask, verdictOf};
const SY=require('../lib/agent/ask/live/symptom'), Si=require('../lib/agent/sites'), RK=require('../lib/rk3/tutor');
const taskOf=x=>Si.isSite(x.t)?Si.taskOf({id:x.t}):RK.taskOf({id:x.t,seed:x.seed});
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const o=await run(SET.filter(x=>!x.hold)), h=await run(SET.filter(x=>x.hold));
  console.log('открытая',JSON.stringify(stat(o))); console.log('отложенная',JSON.stringify(stat(h)));
  if(process.argv.includes('-v')) for(const r of o) if(!r.ok) console.log(r.x.t,'k'+r.x.k,r.x.q,'['+r.x.v+' '+r.x.need+']',r.lie?'[ЛОЖЬ]':'','\n   →',r.a.slice(0,220));
  process.exit(0); })();
else { let once=null; const both=()=>once||(once=(async()=>({o:await run(SET.filter(x=>!x.hold)), h:await run(SET.filter(x=>x.hold))}))());
  test('набор: 140 жалоб, половина отложена',()=>{ assert.equal(SET.length,140); assert.equal(SET.filter(x=>x.hold).length,70); });
  test('открытая половина: верный исход и нужные слова не меньше 90 %',async()=>{ const s=stat((await both()).o); assert.ok(s.ok>=63,s.ok+'/'+s.n); });
  test('отложенная половина: не меньше 80 %',async()=>{ const s=stat((await both()).h); assert.ok(s.ok>=56,s.ok+'/'+s.n); });
  test('ложных «это ошибка» и «так бывает» нет',async()=>{ const {o,h}=await both(); assert.deepEqual(o.concat(h).filter(r=>r.lie).map(r=>r.x.t+' '+r.x.q+' → '+r.a.slice(0,100)),[]); });
  test('симптомы по варианту: все варианты, расхождений с независимым расчётом нет',()=>{ const P=require('./agent-symptom-var').sweep(); assert.ok(P.length>=600,String(P.length));
    assert.deepEqual(P.filter(x=>x.got!==x.want).slice(0,5).map(x=>x.at+' '+x.what+' → '+x.got+', а надо '+x.want),[]); });
  test('ловушки: вопросы о способе, сверки и вопросы по предмету симптомом не считаются',()=>{ const L=require('./data/agent-symptom-traps.json'); assert.equal(L.length,60);
    assert.deepEqual(L.filter(x=>SY.match(x.q,taskOf(x),x.k)).map(x=>x.t+' '+x.q),[]); });
  test('записей не меньше 90, и каждая хотя бы раз срабатывает',()=>{ assert.ok(SY.IDS.length>=90); assert.equal(new Set(SY.IDS).size,SY.IDS.length); const got=new Set();
    for(const x of SET.concat(require('./data/agent-symptom-cover.json'))){ const m=SY.match(x.q,taskOf(x),x.k); if(m) got.add(m.id); }
    assert.deepEqual(SY.IDS.filter(i=>!got.has(i)),[]); });
  test('симптом из будущего шага не раскрывается, из прошлого — с возвратом к нему',()=>{ const C=Si.taskOf({id:'dng3v5'}); assert.equal(SY.match('A5 и B5 не совпали в точку',C,0),null);
    assert.match(SY.match('горизонталь на фасаде получилась косая',C,2).text,/шаг 1 — вернись/); }); }
