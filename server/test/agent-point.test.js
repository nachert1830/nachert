/* Ответ по делу: вопрос о текущем шаге — ответ из той части шага, которая отвечает на этот вид вопроса, а не общее определение и не пересказ цели.
   data/agent-point.json: hold=false — открытый набор (по нему чинят), hold=true — отложенный (записан до правок, только меряют). must — смысл из текста шага,
   not — чужое определение; yn — «нет», когда просят способ, который шаг запрещает. Моделей нет.
   Замер: node server/test/agent-point.test.js --report [-v]  (-v печатает только открытые провалы) */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const SET=require('./data/agent-point.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
const low=s=>String(s||'').toLowerCase().replace(/ё/g,'е');
let app=null, u=0;
async function ask(x){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:x.t,seed:/^(d|w)/.test(x.t)?1:7}, k:x.k, mode:'try', text:x.q},{as:who}); assert.equal(r.status,200,x.t+' '+x.q+' → '+r.status); return String(r.data.text||''); }
const verdictOf=a=>/^да(?![а-я])/.test(low(a))?'да':/^нет(?![а-я])/.test(low(a))?'нет':null;
/* две вводные подряд и служебные обороты — живой наставник так не говорит */
const INTRO='(?:если совсем просто|проще говоря|коротко и по-человечески|коротко|давай проще|по-простому)';
const STIFF=new RegExp('(?:^|[.!?]\\s+)'+INTRO+'\\s*[:.—,]\\s*'+INTRO+'|общей справки|темы ниже|это текущий шаг|(?:^|[.!?]\\s+)'+INTRO+':\\s*(?:это|общей)');
/* выражение не приводим к строчным: \S стало бы \s */
const rx=m=>new RegExp(m.replace(/ё/g,'е'),'i');
function judge(x,a){ const t=low(a), miss=x.must.filter(m=>!rx(m).test(t)), bad=x.not.filter(m=>rx(m).test(t)), g=verdictOf(a);
  const lie=!!g&&!!x.yn&&g!==x.yn, stiff=STIFF.test(t), ok=!miss.length&&!bad.length&&!lie&&!stiff; return {ok, lie, stiff, miss, bad}; }
async function run(set){ const out=[]; for(const x of set){ const a=await ask(x); out.push(Object.assign({x,a},judge(x,a))); } return out; }
const stat=L=>({n:L.length, ok:L.filter(r=>r.ok).length, stiff:L.filter(r=>r.stiff).length, lie:L.filter(r=>r.lie).length});
const open=SET.filter(x=>!x.hold), hold=SET.filter(x=>x.hold);
const MIN_OPEN=0.84, MIN_HOLD=0.62;   /* замер до правок: 50 и 33 из 70 */
test('вводная не больше одной и без служебных меток',()=>{ const {clean}=require('../lib/agent/ask/live/point');
  for(const s of ['Если совсем просто: Коротко: Опорные точки.','Проще говоря: Вот что важно на этом шаге: Это текущий шаг 5. Опорные точки.','Коротко и по-человечески: Коротко: Опорные точки.']){ const t=clean(s); assert.ok(!STIFF.test(low(t))&&/Опорные точки\.$/.test(t),s+' → '+t); } });
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const o=await run(open), h=await run(hold);
  console.log('открытый',JSON.stringify(stat(o))); console.log('отложенный',JSON.stringify(stat(h)));
  if(process.argv.includes('-v')) for(const r of o) if(!r.ok) console.log(r.x.id,r.x.t,'k'+r.x.k,r.x.c,r.x.q,'\n   →',r.a.slice(0,230),r.stiff?'[вводные]':'',r.lie?'[ЛОЖЬ]':'',r.miss.join(' & '),r.bad.join(' | '));
  process.exit(0); })();
else { let once=null; const both=()=>once||(once=(async()=>({o:await run(open), h:await run(hold)}))());
  test('ответ по делу: открытый набор',async()=>{ const s=stat((await both()).o); assert.ok(s.ok>=Math.ceil(s.n*MIN_OPEN),s.ok+'/'+s.n); });
  test('ответ по делу: отложенный набор',async()=>{ const s=stat((await both()).h); assert.ok(s.ok>=Math.ceil(s.n*MIN_HOLD),s.ok+'/'+s.n); });
  test('ответ по делу: ни ложных «да» / «нет», ни склеенных вводных',async()=>{ const {o,h}=await both(); assert.deepEqual(o.concat(h).filter(r=>r.lie||r.stiff).map(r=>r.x.id+' → '+r.a.slice(0,100)),[]); }); }
