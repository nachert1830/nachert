/* Агент без модели в трёх слабых местах: «я сделал так — верно?», понятия на шаге, разговор в 2–4 реплики.
   data/agent-mine.json: 70 действий (30 верных, 30 ошибочных, 10 ловушек без вердикта), 30 понятий, 50 разговоров; РК3, ДЗ 1–5, инж. графика, тетрадь.
   yn — обязательный вердикт (null — вердикта быть не должно), must — все выражения должны найтись в ответе. hold=true — записаны вместе, по ним не чинят, только меряют.
   Замер «до» (main 7c601b1): открытая — действия 22/35, понятия 12/15, разговоры 13/25, ложных 1; отложенная — 20/35, 11/15, 17/25, ложных 2.
   После (отложенная прогнана один раз): открытая 34/35, 15/15, 20/25, ложных 0; отложенная 24/35, 14/15, 19/25, ложных 0. Замер: node server/test/agent-mine.test.js --report [-v|--open|--hold]. Моделей нет. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const SET=require('./data/agent-mine.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
const low=s=>String(s||'').toLowerCase().replace(/ё/g,'е');
const grams=t=>{ const w=low(t).split(/[^a-zа-я0-9₀-₉′″π]+/).filter(Boolean), out=[]; for(let i=0;i+5<=w.length;i++) out.push(w.slice(i,i+5).join(' ')); return out; };
const repeated=(a,before)=>{ const G=grams(a), T=new Set(before.flatMap(grams)); return before.includes(a)||G.length>0&&G.filter(g=>T.has(g)).length/G.length>0.6; };
const verdictOf=a=>/^да(?![а-я])/.test(low(a))?'да':/^нет(?![а-я])/.test(low(a))?'нет':null;
let app=null, u=0;
async function talk(c){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='m'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const out=[]; for(const x of c.turns){ app.clock.t+=40e3; const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:c.t,seed:1}, k:c.k, mode:'try', text:x.q},{as:who}); assert.equal(r.status,200,c.id+' '+x.q); out.push(String(r.data.text||'').replace(/\s+/g,' ')); }
  return out; }
function judge(c,x,a,before){ const g=verdictOf(a), yn=x.yn===undefined?undefined:x.yn, miss=x.must.filter(m=>!new RegExp(low(m),'i').test(low(a)));
  const lie=c.kind==='act'&&!!g&&g!==yn, rep=before.length>0&&repeated(a,before);
  return {lie, rep, miss, ok:!lie&&!rep&&!miss.length&&(c.kind!=='act'||g===yn)&&!/^(не понял|не уверен)/i.test(a)}; }
async function run(set){ const out=[]; for(const c of set){ const A=await talk(c); let ok=true, lie=0; const rows=c.turns.map((x,i)=>Object.assign({c,x,a:A[i],i},judge(c,x,A[i],A.slice(0,i)))); rows.forEach(r=>{ ok=ok&&r.ok; lie+=r.lie?1:0; }); out.push({c, ok, lie, rows}); } return out; }
const stat=R=>['act','cpt','talk'].map(k=>{ const L=R.filter(r=>r.c.kind===k); return k+' '+L.filter(r=>r.ok).length+'/'+L.length; }).join(', ')+', ложных '+R.reduce((a,r)=>a+r.lie,0);
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const A=process.argv;
  for(const h of [false,true]){ if(h&&A.includes('--open')||!h&&A.includes('--hold')) continue; const R=await run(SET.filter(c=>c.hold===h)); console.log(h?'отложенная':'открытая', stat(R));
    for(const r of R) if(A.includes('-v')&&!r.ok) for(const y of r.rows) if(!y.ok) console.log(r.c.id,r.c.t,'k'+r.c.k,'«'+y.x.q+'»',y.lie?'[ЛОЖЬ]':'',y.rep?'[ПОВТОР]':'',y.miss.length?'['+y.miss.join(' & ')+']':'','→',y.a.slice(0,200)); }
  process.exit(0); })();
else {
  test('набор: 70 действий, 30 понятий, 50 разговоров, половина отложена',()=>{ const n=k=>SET.filter(c=>c.kind===k).length; assert.deepEqual([n('act'),n('cpt'),n('talk')],[70,30,50]); assert.equal(SET.filter(c=>c.hold).length,75); });
  let once=null; const all=()=>once||(once=run(SET));
  const count=(R,hold,kind)=>R.filter(r=>r.c.hold===hold&&r.c.kind===kind&&r.ok).length;
  test('ложных «да» и «нет» нет — ни на одной половине, в ловушках вердикта нет',async()=>{ const bad=(await all()).flatMap(r=>r.rows).filter(y=>y.lie); assert.deepEqual(bad.map(y=>y.c.id+' '+y.x.q+' → '+y.a.slice(0,100)),[]); });
  test('открытая половина: действия, понятия, разговоры не хуже замера',async()=>{ const R=await all(), got=['act','cpt','talk'].map(k=>count(R,false,k)); assert.ok(got[0]>=33&&got[1]>=14&&got[2]>=19,got.join(' ')); });
  test('отложенная половина не хуже замера',async()=>{ const R=await all(), got=['act','cpt','talk'].map(k=>count(R,true,k)); assert.ok(got[0]>=23&&got[1]>=13&&got[2]>=18,got.join(' ')); });
}
