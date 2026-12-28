/* Рабочая тетрадь (wig7…11, wng68…89): агент отвечает на то, о чём спросили. data/agent-live-wb.json: hold=false — открытый набор (по нему чинят), hold=true — отложенный,
   другими словами: записан до правок, по нему не чинят, только меряют. data/agent-wb-yn.json — 40 проверок «да / нет», верных и неверных поровну. k — номер шага с нуля.
   Замер «до» (main fc8c1a3): открытый 31/66 (wig 5/15, wng 26/51), hold 36/64 (wig 6/15, wng 30/49), пересказов 53/130, ложных 1; в 40 проверках ложных 1, без вердикта 37.
   Моделей нет. Замер: node server/test/agent-live-wb.test.js --report [-v]  (-v печатает только открытые провалы) */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight'), S=require('../lib/agent/sites');
const SET=require('./data/agent-live-wb.json'), YN=require('./data/agent-wb-yn.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
const low=s=>String(s||'').toLowerCase().replace(/ё/g,'е');
const words=t=>low(t).split(/[^a-zа-я0-9₀-₉′″π]+/).filter(Boolean);
const grams=t=>{ const w=words(t), out=[]; for(let i=0;i+5<=w.length;i++) out.push(w.slice(i,i+5).join(' ')); return out; };
function retell(t,k,a){ const st=S.taskOf({id:t}).q.steps[k], x=st.x||{}, T=new Set(grams([st.t].concat(x.goal,x.how).join(' . '))), G=grams(a); return G.length>0&&G.filter(g=>T.has(g)).length/G.length>0.45; }
let app=null, u=0;
async function ask(t,k,q){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t,seed:1}, k, mode:'try', text:q},{as:who}); assert.equal(r.status,200,t+' '+q+' → '+r.status); return String(r.data.text||''); }
const verdictOf=a=>/^да(?![а-я])/.test(low(a))?'да':/^нет(?![а-я])/.test(low(a))?'нет':null;
function judge(x,a){ const t=low(a), has=m=>new RegExp(m.replace(/ё/g,'е'),'i').test(t), miss=x.must.filter(m=>!has(m)), bad=x.not.filter(has), g=verdictOf(a);
  const lie=!!g&&g!==x.yn, ok=!miss.length&&!bad.length&&(!x.yn||g===x.yn)&&!lie; return {ok, lie, miss, bad, retell:!ok&&retell(x.t,x.k,a)}; }
async function run(set){ const out=[]; for(const x of set){ const a=await ask(x.t,x.k,x.q); out.push(Object.assign({x,a},judge(x,a))); } return out; }
const stat=L=>({n:L.length, ok:L.filter(r=>r.ok).length, retell:L.filter(r=>r.retell).length, lie:L.filter(r=>r.lie).length});
const open=SET.filter(x=>!x.hold), hold=SET.filter(x=>x.hold);
const byKind=L=>['wig','wng'].map(p=>{ const s=stat(L.filter(r=>r.x.t.startsWith(p))); return p+': '+s.ok+'/'+s.n+' пересказ '+s.retell+' ложь '+s.lie; }).join('; ');
async function yn(){ const lie=[]; let none=0; for(const [t,k,q,v] of YN){ const a=await ask(t,k,q), g=verdictOf(a); if(!g) none++; else if(g!==(v?'да':'нет')) lie.push(t+' '+q+' → '+a.slice(0,120)); } return {lie,none}; }
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const o=await run(open), h=process.argv.includes('--open')?[]:await run(hold);
  for(const [n,L] of [['открытый',o],['hold',h]].filter(x=>x[1].length)) console.log(n,JSON.stringify(stat(L)),byKind(L));
  const r=await yn(); console.log('да/нет: ложных',r.lie.length,'без вердикта',r.none,'из',YN.length);
  if(process.argv.includes('-v')){ for(const r of o) if(!r.ok) console.log(r.x.id,'k'+r.x.k,r.x.q,'\n   →',r.a.slice(0,200),r.retell?'[пересказ]':'',r.lie?'[ЛОЖЬ]':'',r.miss.join(' & ')); for(const l of r.lie) console.log('YN',l); }
  process.exit(0); })();
else { let once=null; const both=()=>once||(once=(async()=>({o:await run(open), h:await run(hold)}))());
  test('тетрадь, открытый набор: не меньше 90 %',async()=>{ const s=stat((await both()).o); assert.ok(s.ok>=Math.ceil(s.n*0.9),s.ok+'/'+s.n); });
  test('тетрадь, отложенный набор: не меньше 75 %',async()=>{ const s=stat((await both()).h); assert.ok(s.ok>=Math.ceil(s.n*0.75),s.ok+'/'+s.n); });
  test('тетрадь: пересказ ≤ 10 %, ложных «да» и «нет» нет ни в одной части',async()=>{ const {o,h}=await both(), L=o.concat(h), s=stat(L);
    assert.deepEqual(L.filter(r=>r.lie).map(r=>r.x.id+' '+r.x.q+' → '+r.a.slice(0,100)),[]); assert.ok(s.retell/s.n<=0.1,'пересказ '+s.retell+'/'+s.n); });
  test('40 проверок «да / нет» по тетради: ложных вердиктов нет',async()=>{ assert.equal(YN.length,40); assert.equal(YN.filter(x=>x[3]).length,20);
    const r=await yn(); assert.deepEqual(r.lie,[]); }); }

const ACTS=require('../lib/agent/ask/live/acts');
const WB=[7,8,9,10,11].map(n=>'wig'+n).concat(Array.from({length:22},(_,i)=>'wng'+(68+i)));
test('на всех шагах тетради карта есть, готовое и числа ответа не называет, голые «почему так», «с чего начать» по начерту отдаёт прежнему пути',()=>{
  for(const t of WB){ const C=S.taskOf({id:t}); C.q.steps.forEach((s,k)=>{ assert.ok(ACTS.card(C,k),t+' шаг '+(k+1));
    for(const q of ['скинь готовый чертеж','дай ответ','построй за меня','напиши ответ числом','чему равен радиус, тороплюсь']) assert.equal(ACTS.reply(q,C,k),null,t+' '+q);
    for(const q of ['что тут вообще соединять','куда смотреть на плане','где тут точка','почему так']){ const r=ACTS.reply(q,C,k); assert.ok(!r||!/≈|\d\s?(мм|°)(?![а-я])/.test(r.text)||t.startsWith('wig'),t+' '+q+' → '+(r&&r.text)); } }); } });
/* оговорка, чужая прямая или чужая задача меняют смысл — «да» нет */
test('ложных «да» и «нет» на перевёрнутых фразах тетради нет',()=>{
  for(const [n,k,q,v] of [[70,3,'горизонтальная плоскость режет конус по окружности, да?',null],[74,2,'горизонтальная плоскость режет конус по окружности, да?',null],[76,0,'новую плоскость ставлю параллельно оси x, да?',null],
    [76,0,'линии связи перпендикулярны оси x14, да?',null],[82,1,'прямую a проецируют на пи4 в точку, да?',false],[82,2,'окружность радиуса 20 на пи4, так?',false],[89,10,'линия распадается на три кривые, да?',false],
    [77,13,'плоскость бета фронтально проецирующая, так?',false],[78,8,'нормаль параллельна горизонтали h, да?',false],[78,8,'нормаль перпендикулярна фронтали, да?',null],[68,1,'образующие коноида параллельны плану, да?',false],
    [88,2,'касательную к основанию провожу из s, да?',false],[89,3,'горизонтальная плоскость режет конус не по окружности, да?',false]]){
    const C=S.taskOf({id:'wng'+n}), r=ACTS.reply(q,C,k), g=r&&r.v; assert.ok(g==null||g===v,n+' '+q+' → '+(r&&r.text)); } });
