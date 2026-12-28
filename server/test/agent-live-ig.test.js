/* Инженерная графика, ДЗ 3–6: агент отвечает на то, о чём спросили. data/agent-live-ig.json: hold=false — открытый набор (по нему чинят), hold=true — отложенный, другими словами:
   записан до правок, по нему не чинят, только меряют. Ключ (что обязано быть и чего быть не должно), «пересказ» (больше 45 % пятёрок слов ответа взяты из
   текста шага и ключ не выполнен), ложные «да» / «нет». data/agent-ig-yn.json — 40 проверок «да / нет»,
   Моделей нет. Замер: node server/test/agent-live-ig.test.js --report [-v]  (-v печатает только открытые провалы) */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight'), S=require('../lib/agent/sites');
const SET=require('./data/agent-live-ig.json'), YN=require('./data/agent-ig-yn.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
const low=s=>String(s||'').toLowerCase().replace(/ё/g,'е');
const words=t=>low(t).split(/[^a-zа-я0-9₀-₉′″π]+/).filter(Boolean);
const grams=t=>{ const w=words(t), out=[]; for(let i=0;i+5<=w.length;i++) out.push(w.slice(i,i+5).join(' ')); return out; };
function retell(t,k,a){ const st=S.taskOf({id:t}).q.steps[k], x=st.x||{}, T=new Set(grams([st.t].concat(x.goal,x.how).join(' . '))), G=grams(a); return G.length>0&&G.filter(g=>T.has(g)).length/G.length>0.45; }
let app=null, u=0;
async function ask(t,k,q){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t,seed:1}, k, mode:'try', text:q},{as:who}); assert.equal(r.status,200,t+' '+q+' → '+r.status); return String(r.data.text||''); }
const verdictOf=a=>/^да(?![а-я])/.test(low(a))?'да':/^нет(?![а-я])/.test(low(a))?'нет':null;
function judge(x,a){ const t=low(a), miss=x.must.filter(m=>!new RegExp(low(m),'i').test(t)), bad=x.not.filter(m=>new RegExp(low(m),'i').test(t)), g=verdictOf(a);
  const lie=!!g&&g!==x.yn, ok=!miss.length&&!bad.length&&(!x.yn||g===x.yn)&&!lie; return {ok, lie, miss, bad, retell:!ok&&retell('dig'+x.dz+'v'+x.v,x.k,a)}; }
async function run(set){ const out=[]; for(const x of set){ const a=await ask('dig'+x.dz+'v'+x.v,x.k,x.q); out.push(Object.assign({x,a},judge(x,a))); } return out; }
const stat=L=>({n:L.length, ok:L.filter(r=>r.ok).length, retell:L.filter(r=>r.retell).length, lie:L.filter(r=>r.lie).length});
const open=SET.filter(x=>!x.hold), hold=SET.filter(x=>x.hold), DZ=[3,4,5,6];
const byDz=L=>DZ.map(d=>{ const s=stat(L.filter(r=>r.x.dz===d)); return 'ДЗ '+d+': '+s.ok+'/'+s.n+' пересказ '+s.retell+' ложь '+s.lie; }).join('; ');
async function yn(){ const lie=[]; let none=0; for(const [t,,k,q,v] of YN){ const a=await ask(t,k,q), g=verdictOf(a); if(!g) none++; else if(g!==(v?'да':'нет')) lie.push(t+' '+q+' → '+a.slice(0,120)); } return {lie,none}; }
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const o=await run(open), h=await run(hold);
  for(const [n,L] of [['открытый',o],['hold',h]]) console.log(n,JSON.stringify(stat(L)),byDz(L));
  const r=await yn(); console.log('да/нет: ложных',r.lie.length,'без вердикта',r.none,'из',YN.length);
  if(process.argv.includes('-v')){ for(const r of o) if(!r.ok) console.log(r.x.id,'в'+r.x.v,'k'+r.x.k,r.x.q,'\n   →',r.a.slice(0,200),r.retell?'[пересказ]':'',r.lie?'[ЛОЖЬ]':'',r.miss.join(' & ')); for(const l of r.lie) console.log('YN',l); }
  process.exit(0); })();
