/* Живой вопрос о шаге: агент отвечает на него, а не пересказывает шаг. Свой набор data/agent-live-245.json (половина "hold" — по ней не чинят, только меряют):
   ключ (что обязано быть и чего быть не должно), «пересказ» (больше 45 % пятёрок слов ответа взяты из t/goal/how шага и ключ не выполнен), ложные «да»/«нет». Моделей нет. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight'), S=require('../lib/agent/sites');
const SET=require('./data/agent-live-245.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
const low=s=>String(s||'').toLowerCase().replace(/ё/g,'е');
const words=t=>low(t).split(/[^a-zа-я0-9₀-₉′″π]+/).filter(Boolean);
const grams=t=>{ const w=words(t), out=[]; for(let i=0;i+5<=w.length;i++) out.push(w.slice(i,i+5).join(' ')); return out; };
function retell(C,k,a){ const st=C.q.steps[k], x=st.x||{}, T=new Set(grams([st.t].concat(x.goal,x.how).join(' . '))), G=grams(a); return G.length>0&&G.filter(g=>T.has(g)).length/G.length>0.45; }
let app=null, u=0;
async function ask(x){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(7e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:'dng'+x.dz+'v'+x.v,seed:4211}, k:x.k, mode:'try', text:x.q},{as:who}); assert.equal(r.status,200,x.id+' → '+r.status); return String(r.data.text||''); }
function judge(x,a){ const t=low(a), miss=x.must.filter(m=>!new RegExp(m.replace(/ё/g,'е'),'i').test(t)), bad=x.not.filter(m=>new RegExp(m.replace(/ё/g,'е'),'i').test(t));
  const yes=/^да(?![а-я])/.test(t), no=/^нет(?![а-я])/.test(t), lie=yes&&x.yn!=='да'||no&&x.yn!=='нет', verdict=!x.yn||(x.yn==='да'?yes:no);
  const ok=!miss.length&&!bad.length&&verdict&&!lie; return {ok, lie, miss, bad, retell:!ok&&retell(S.taskOf({id:'dng'+x.dz+'v'+x.v}),x.k,a)}; }
async function run(){ const out=[]; for(const x of SET){ const a=await ask(x); out.push(Object.assign({x,a},judge(x,a))); } return out; }
const stat=L=>({n:L.length, ok:L.filter(r=>r.ok).length, retell:L.filter(r=>r.retell).length, lie:L.filter(r=>r.lie).length});
if(process.argv.includes('--report')) run().then(out=>{ for(const [n,L] of [['открытая',out.filter(r=>!r.x.hold)],['hold',out.filter(r=>r.x.hold)]]) console.log(n,JSON.stringify(stat(L)));
    if(process.argv.includes('-v')) for(const r of out) if(!r.x.hold&&!r.ok) console.log(r.x.id,r.x.k,r.x.q,'\n   →',r.a.slice(0,200),r.retell?'[пересказ]':'',r.lie?'[ЛОЖЬ]':'',r.miss.join(' & '),r.bad.join(' ')); });
else test('свой набор: пересказ ≤ 10 %, ключ на hold ≥ 85 %, ложных «да» и «нет» нет',async()=>{ const out=await run(), all=stat(out), hold=stat(out.filter(r=>r.x.hold));
  const bad=out.filter(r=>r.lie).map(r=>r.x.id+' '+r.x.q+' → '+r.a.slice(0,100)); assert.equal(all.lie,0,bad.join('\n'));
  assert.ok(all.retell/all.n<=0.1,'пересказ '+all.retell+'/'+all.n); assert.ok(hold.ok/hold.n>=0.85,'hold '+hold.ok+'/'+hold.n); });
