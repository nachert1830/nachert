/* Мармелад держит нить разговора: 3–5 реплик подряд — возврат к предмету, «проще», «ещё раз», «то есть …?», местоимения (live/dialog.js).
   data/agent-dialog.json: 60 разговоров по РК3, ДЗ 1–5, инженерной графике и тетради. must/not — по тексту шага, записаны до правок. hold=true — по ним не чинят, только меряют. Моделей нет.
   Замер: node server/test/agent-dialog.test.js --report [-v] (-v — только открытые провалы; --open — без отложенной части) */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const SET=require('./data/agent-dialog.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
const low=s=>String(s||'').toLowerCase().replace(/ё/g,'е');
const words=t=>low(t).split(/[^a-zа-я0-9₀-₉′″π]+/).filter(Boolean);
const grams=t=>{ const w=words(t), out=[]; for(let i=0;i+5<=w.length;i++) out.push(w.slice(i,i+5).join(' ')); return out; };
/* дословный повтор: тот же текст или больше 60 % пятёрок слов уже были в прошлом ответе */
function repeated(a,prev){ if(prev==null) return false; const G=grams(a), T=new Set(grams(prev)); return words(a).join(' ')===words(prev).join(' ')||G.length>0&&G.filter(g=>T.has(g)).length/G.length>0.6; }
let app=null, u=0;
async function talk(c){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='d'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const out=[]; for(const x of c.turns){ app.clock.t+=40e3; const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:c.t,seed:c.seed}, k:c.k, mode:'try', text:x.q},{as:who}); assert.equal(r.status,200,c.id+' '+x.q+' → '+r.status); out.push(String(r.data.text||'')); }
  return out; }
const verdictOf=a=>/^да(?![а-я])/.test(low(a))?'да':/^нет(?![а-я])/.test(low(a))?'нет':null;
function judge(x,a,prev){ const t=low(a), has=m=>new RegExp(m.replace(/ё/g,'е'),'i').test(t), miss=x.must.filter(m=>!has(m)), bad=x.not.filter(has), g=verdictOf(a);
  const lie=!!g&&!!x.yn&&g!==x.yn, rep=repeated(a,prev), ok=!miss.length&&!bad.length&&!lie&&!rep; return {ok, lie, rep, miss, bad}; }
async function run(set){ const out=[]; for(const c of set){ const A=await talk(c); A.forEach((a,i)=>{ if(i) out.push(Object.assign({c,i,x:c.turns[i],a,A},judge(c.turns[i],a,A[i-1]))); }); } return out; }
const stat=L=>({n:L.length, ok:L.filter(r=>r.ok).length, rep:L.filter(r=>r.rep).length, lie:L.filter(r=>r.lie).length});
const split=L=>({all:stat(L), r2:stat(L.filter(r=>r.i===1)), r3:stat(L.filter(r=>r.i===2)), r45:stat(L.filter(r=>r.i>2))});
const open=SET.filter(c=>!c.hold), hold=SET.filter(c=>c.hold);
module.exports={talk, judge, run, repeated, verdictOf};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const o=await run(open), h=process.argv.includes('--open')?[]:await run(hold);
  for(const [n,L] of [['открытый',o],['hold',h]].filter(x=>x[1].length)) console.log(n,JSON.stringify(split(L)));
  if(process.argv.includes('-v')) for(const r of o) if(!r.ok) console.log(r.c.id,r.c.t,'k'+r.c.k,'#'+r.i,r.x.q,r.lie?'[ЛОЖЬ]':'',r.rep?'[ПОВТОР]':'',r.bad.length?'[нельзя '+r.bad+']':'','['+r.miss.join(' & ')+']','\n   ←',r.A[r.i-1].slice(0,160),'\n   →',r.a.slice(0,240));
  process.exit(0); })();
else if(!process.env.TALK_NO_TEST){ let once=null; const both=()=>once||(once=(async()=>({o:await run(open), h:await run(hold)}))());
  test('набор: 60 разговоров по 3–5 реплик, половина отложена',()=>{ assert.equal(SET.length,60); assert.equal(hold.length,30); SET.forEach(c=>assert.ok(c.turns.length>=3&&c.turns.length<=5,c.id)); });
  test('реплики со второй: открытая часть — не меньше 85 %, отложенная — не меньше 70 %',async()=>{ const {o,h}=await both(), a=stat(o), b=stat(h); assert.ok(a.ok>=a.n*0.85,a.ok+'/'+a.n); assert.ok(b.ok>=b.n*0.7,b.ok+'/'+b.n); });
  test('дословных повторов прошлого ответа не больше 3 %, ложных «да» / «нет» нет',async()=>{ const {o,h}=await both(), L=o.concat(h), rep=L.filter(r=>r.rep); assert.ok(rep.length<=L.length*0.03,rep.map(r=>r.c.id+' '+r.x.q).join('; ')); assert.deepEqual(L.filter(r=>r.lie).map(r=>r.c.id+' '+r.x.q),[]); });
  test('«проще» после ответа — другими фразами о том же; «вернёмся к …» — о названном',async()=>{ const A=await talk({id:'t1',t:'ttor',seed:3,k:0,turns:[{q:'что делать с точкой а'},{q:'не понял'},{q:'еще раз проще'}]}); assert.ok(!repeated(A[1],A[0])&&!repeated(A[2],A[1]),A.join(' / ')); assert.match(A[2],/параллел|окружност|горизонтальн/i); }); }
