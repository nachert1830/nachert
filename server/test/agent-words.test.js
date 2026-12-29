/* Первый вопрос бытовыми словами («бублик», «палка», «протыкает», «намутить»): прямой ответ на вид вопроса первым предложением. data/agent-words.json: вопросы и ловушки (trap —
   обычные вопросы и слова-двойники: ответ не должен измениться, was — каким он был до слоя перевода), половина отложенная (hold — по ней не правят, тексты не печатаются).
   Замер: node test/agent-words.test.js --report [-v] [--hold]   (-v печатает только открытые провалы); --was записывает ответы ловушек до правок */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), path=require('path');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function ask(x){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:x.t,seed:1}, k:x.k, mode:'try', text:x.q},{as:who}); assert.equal(r.status,200,x.t+' ш'+(x.k+1)+' '+x.q+' → '+r.status); return String(r.data.text||''); }
const FILE=path.join(__dirname,'data','agent-words.json'), SET=require(FILE);
const yo=s=>String(s).replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i');
/* первое предложение: точка внутри числа и обозначения предложение не заканчивает */
const first=t=>(/^[\s\S]*?[.!?](?=\s+[«А-ЯЁA-ZΣΓΔ]|$)/.exec(t)||[t])[0];
async function run(set){ const out=[]; for(const x of set){ const a=await ask(x); let ok, bad=false;
      if(x.trap) ok=a===x.was; else { const f=yo(first(a)); ok=x.must.some(m=>rx(m).test(f))&&!x.not.some(m=>rx(m).test(yo(a))); }
      out.push({x,a,ok}); } return out; }
/* must — варианты верного ответа: годится любой, но в ПЕРВОМ предложении */
const part=(hold,trap)=>SET.filter(x=>!x.trap===!trap&&!x.hold===!hold);
const stat=L=>({всего:L.length, верно:L.filter(r=>r.ok).length, доля:Math.round(1000*L.filter(r=>r.ok).length/L.length)/10});
module.exports={run, SET, stat, part, first};
if(require.main===module&&process.argv.includes('--was')) (async()=>{ for(const x of SET) if(x.trap) x.was=await ask(x); fs.writeFileSync(FILE,'[\n'+SET.map(x=>JSON.stringify(x)).join(',\n')+'\n]\n'); console.log('записано'); process.exit(0); })();
else if(require.main===module&&process.argv.includes('--report')) (async()=>{ const hold=process.argv.includes('--hold'), show=process.argv.includes('-v');
  for(const h of hold?[false,true]:[false]) for(const t of [false,true]){ const L=await run(part(h,t)); console.log(h?'отложенная':'рабочая', t?'ловушки':'вопросы', JSON.stringify(stat(L)));
    if(show&&!h) for(const r of L) if(!r.ok) console.log(r.x.id,r.x.t,'ш'+(r.x.k+1),r.x.q,'→',r.a.slice(0,160)); }
  process.exit(0); })();
