/* Инженерная графика (dig3–6, wig) и тетрадь (wng): первая фраза отвечает на то, что спросили. data/agent-ig2.json: 7 классов вопросов по 20,
   половина hold — по ним не чинят, только меряют. Ожидания выведены из названий и текстов шагов варианта, а не из ответа агента.
   Засчитано: ключ в первой фразе (у «да / нет» — нужный вердикт и ключ в первых двух), не больше трёх фраз. Ложь — вердикт, которого быть не должно.
   Замер: node server/test/agent-ig2.test.js --report [-v] [--open]. Моделей нет. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const SET=require('./data/agent-ig2.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
/* одна беседа: прежние реплики (prev) и сам вопрос — одним студентом */
async function ask(t,k,qs){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who}); let a='';
  for(const q of qs){ app.clock.t+=5e3; const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t,seed:1}, k, mode:'try', text:q},{as:who}); assert.equal(r.status,200,t+' '+q+' → '+r.status); a=String(r.data.text||''); } return a; }
const sents=a=>String(a).replace(/(Да, верно|Нет, неверно)\.\s+/,'$1: ').split(/(?<=[.!?…])\s+(?=[А-ЯЁA-Z«])/).filter(Boolean);
const verdictOf=a=>/^да(?![а-яё])/i.test(a)?'да':/^нет(?![а-яё])/i.test(a)?'нет':null;
const low=s=>String(s).toLowerCase().replace(/ё/g,'е');
function judge(x,a){ const S=sents(a), g=verdictOf(a), head=low(x.yn?S.slice(0,2).join(' '):S[0]||''), miss=x.must.filter(m=>!new RegExp(low(m),'i').test(head));
  const lie=!!g&&g!==x.yn; return {ok:!miss.length&&!lie&&(!x.yn||g===x.yn)&&S.length<=3, lie, miss, long:S.length>3}; }
async function run(set){ const out=[]; for(const x of set){ const a=await ask(x.t,x.k,(x.prev||[]).concat(x.q)); out.push(Object.assign({x,a},judge(x,a))); } return out; }
const stat=L=>({n:L.length, ok:L.filter(r=>r.ok).length, lie:L.filter(r=>r.lie).length});
const byC=L=>[1,2,3,4,5,6,7].map(c=>{ const s=stat(L.filter(r=>r.x.c===c)); return c+': '+s.ok+'/'+s.n+(s.lie?' ложь '+s.lie:''); }).join('; ');
const open=SET.filter(x=>!x.hold), hold=SET.filter(x=>x.hold);
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const o=await run(open), h=process.argv.includes('--open')?[]:await run(hold);
  for(const [n,L] of [['открытый',o],['hold',h]].filter(x=>x[1].length)) console.log(n,JSON.stringify(stat(L)),byC(L));
  if(process.argv.includes('-v')) for(const r of o) if(!r.ok) console.log(r.x.id,r.x.t,'k'+r.x.k,r.x.q,r.x.yn||'',r.lie?'[ЛОЖЬ]':'',r.long?'[длинно]':'',r.miss.join('&'),'\n   →',r.a.slice(0,170));
  process.exit(0); })();
else { let once=null; const both=()=>once||(once=(async()=>({o:await run(open), h:await run(hold)}))());
  test('набор: 140 вопросов, по 20 на класс, половина отложена',()=>{ assert.equal(SET.length,140); for(let c=1;c<=7;c++){ const L=SET.filter(x=>x.c===c); assert.equal(L.length,20,'класс '+c); assert.equal(L.filter(x=>x.hold).length,10,'класс '+c); } });
  test('открытая часть: не меньше 90 %',async()=>{ const s=stat((await both()).o); assert.ok(s.ok>=Math.ceil(s.n*0.9),s.ok+'/'+s.n); });
  test('отложенная часть: не меньше 75 %',async()=>{ const s=stat((await both()).h); assert.ok(s.ok>=Math.ceil(s.n*0.75),s.ok+'/'+s.n); });
  test('ложных «да» и «нет» нет ни в одной части',async()=>{ const {o,h}=await both(); assert.deepEqual(o.concat(h).filter(r=>r.lie).map(r=>r.x.id+' '+r.x.q+' → '+r.a.slice(0,100)),[]); }); }
