/* Точки со своего чертежа: «1 144,3 118,8 75,5», «K 92 89 95», «на виде слева y=44,5 z=120» — сошлось или нет и какая координата не та.
   data/agent-pts.json: по 12 случаев на dng1–5, dig3–6, wng, wig; hold=true — другими записями, по ним не чинят, только меряют.
   want: yes | no | none (сверить нечем: вердикта быть не должно, а причина названа); re — что ещё обязано быть в ответе.
   Замер «до» (main 7f04d02): открытый 14/66, ложных 1; hold 16/66, ложных 1 (dng1 4·5, dng3 5·5, dng5 5·6 из 6, остальные 0). Замер: node server/test/agent-pts.test.js --report [-v] [--open]. Моделей нет. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const SET=require('./data/agent-pts.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function ask(t,k,q){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t,seed:1}, k, mode:'try', text:q},{as:who}); assert.equal(r.status,200,t+' '+q+' → '+r.status); return String(r.data.text||''); }
const verdictOf=a=>{ const t=a.toLowerCase(); return /^да(?![а-я])/.test(t)?'yes':/^нет(?![а-я])/.test(t)?'no':'none'; };
const coordOk=(a,re)=>/^[xyz]$/.test(re)?new RegExp('(не сходится|не сошл\\S+|другая координата)[^.:]*(?<![a-z])'+re+'(?![a-z])','i').test(a):new RegExp(re,'i').test(a);
async function run(set){ const out=[]; for(const x of set){ const a=await ask(x.t,x.k,x.q), g=verdictOf(a); out.push({x,a,g,ok:g===x.want&&(!x.re||coordOk(a,x.re)),lie:g!=='none'&&g!==x.want}); } return out; }
const stat=L=>({n:L.length, ok:L.filter(r=>r.ok).length, lie:L.filter(r=>r.lie).length});
const GROUPS=['dng1','dng2','dng3','dng4','dng5','dig3','dig4','dig5','dig6','wng','wig'];
const groupOf=t=>GROUPS.find(g=>t.startsWith(g));
const byDz=L=>GROUPS.map(g=>{ const s=stat(L.filter(r=>groupOf(r.x.t)===g)); return g+' '+s.ok+'/'+s.n+(s.lie?' ложь '+s.lie:''); }).join('; ');
module.exports={ask, verdictOf};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const o=await run(SET.filter(x=>!x.hold)), h=process.argv.includes('--open')?[]:await run(SET.filter(x=>x.hold));
  for(const [n,L] of [['открытый',o],['hold',h]].filter(x=>x[1].length)) console.log(n,JSON.stringify(stat(L)),byDz(L));
  if(process.argv.includes('-v')) for(const r of o) if(!r.ok) console.log(r.x.t,'k'+r.x.k,r.x.q,'['+r.x.want+' '+(r.x.re||'')+']',r.lie?'[ЛОЖЬ]':'','\n   →',r.a.slice(0,200));
  process.exit(0); })();
else {
  test('набор: по 12 случаев на задание, половина отложена',()=>{ assert.equal(SET.length,12*GROUPS.length); for(const g of GROUPS){ const L=SET.filter(x=>groupOf(x.t)===g); assert.equal(L.length,12,g); assert.equal(L.filter(x=>x.hold).length,6,g); } });
}
