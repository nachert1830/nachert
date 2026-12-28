/* Инженерная графика, ДЗ 3–6: агент отвечает на то, о чём спросили. data/agent-live-ig.json: hold=false — открытый набор (по нему чинят), hold=true — отложенный, другими словами:
   записан до правок, по нему не чинят, только меряют. Ключ (что обязано быть и чего быть не должно), «пересказ» (больше 45 % пятёрок слов ответа взяты из
   текста шага и ключ не выполнен), ложные «да» / «нет». data/agent-ig-yn.json — 40 проверок «да / нет»,
   После замера в одной отложенной строке (ig6-h9) исправлен ключ: «в разрезанной части пунктиры лишние?» — верно «да», а было записано «без вердикта».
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
function judge(x,a){ const t=low(a), has=m=>new RegExp(m.replace(/ё/g,'е'),'i').test(t), miss=x.must.filter(m=>!has(m)), bad=x.not.filter(has), g=verdictOf(a);
  const lie=!!g&&g!==x.yn, ok=!miss.length&&!bad.length&&(!x.yn||g===x.yn)&&!lie; return {ok, lie, miss, bad, retell:!ok&&retell('dig'+x.dz+'v'+x.v,x.k,a)}; }
async function run(set){ const out=[]; for(const x of set){ const a=await ask('dig'+x.dz+'v'+x.v,x.k,x.q); out.push(Object.assign({x,a},judge(x,a))); } return out; }
const stat=L=>({n:L.length, ok:L.filter(r=>r.ok).length, retell:L.filter(r=>r.retell).length, lie:L.filter(r=>r.lie).length});
const open=SET.filter(x=>!x.hold), hold=SET.filter(x=>x.hold), DZ=[3,4,5,6];
const byDz=L=>DZ.map(d=>{ const s=stat(L.filter(r=>r.x.dz===d)); return 'ДЗ '+d+': '+s.ok+'/'+s.n+' пересказ '+s.retell+' ложь '+s.lie; }).join('; ');
async function yn(){ const lie=[]; let none=0; for(const [t,,k,q,v] of YN){ const a=await ask(t,k,q), g=verdictOf(a); if(!g) none++; else if(g!==(v?'да':'нет')) lie.push(t+' '+q+' → '+a.slice(0,120)); } return {lie,none}; }
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const o=await run(open), h=process.argv.includes('--open')?[]:await run(hold);
  for(const [n,L] of [['открытый',o],['hold',h]].filter(x=>x[1].length)) console.log(n,JSON.stringify(stat(L)),byDz(L));
  const r=await yn(); console.log('да/нет: ложных',r.lie.length,'без вердикта',r.none,'из',YN.length);
  if(process.argv.includes('-v')){ for(const r of o) if(!r.ok) console.log(r.x.id,'в'+r.x.v,'k'+r.x.k,r.x.q,'\n   →',r.a.slice(0,200),r.retell?'[пересказ]':'',r.lie?'[ЛОЖЬ]':'',r.miss.join(' & ')); for(const l of r.lie) console.log('YN',l); }
  process.exit(0); })();
else { let once=null; const both=()=>once||(once=(async()=>({o:await run(open), h:await run(hold)}))());
  test('ДЗ 3–6, открытый набор: не меньше 90 %',async()=>{ const s=stat((await both()).o); assert.ok(s.ok>=Math.ceil(s.n*0.9),s.ok+'/'+s.n); });
  test('ДЗ 3–6, отложенный набор: не меньше 75 %',async()=>{ const s=stat((await both()).h); assert.ok(s.ok>=Math.ceil(s.n*0.75),s.ok+'/'+s.n); });
  test('ДЗ 3–6: пересказ ≤ 10 %, ложных «да» и «нет» нет ни в одной части',async()=>{ const {o,h}=await both(), L=o.concat(h), s=stat(L);
    assert.deepEqual(L.filter(r=>r.lie).map(r=>r.x.id+' '+r.x.q+' → '+r.a.slice(0,100)),[]); assert.ok(s.retell/s.n<=0.1,'пересказ '+s.retell+'/'+s.n); });
  test('40 проверок «да / нет» по ДЗ 3–6: ложных вердиктов нет, отказов не больше 6',async()=>{ assert.equal(YN.length,40); assert.ok(Math.abs(YN.filter(x=>x[4]).length-20)<=1);
    const r=await yn(); assert.deepEqual(r.lie,[]); assert.ok(r.none<=6,'без вердикта '+r.none); }); }

const ACTS=require('../lib/agent/ask/live/acts'), PK=require('../lib/tutor/pack'), IG=require('../lib/agent/ask/live/dzig');
const each=fn=>{ for(const d of [3,4,5,6]) for(let n=1;n<=30;n++) fn(S.taskOf({id:'dig'+d+'v'+n}), PK.variant('ig'+d,n), 'ig'+d+' в.'+n); };
/* правда о разрезе слева — из шагов самого варианта; где шаги молчат (ДЗ 3), вердикта нет */
test('половинный или полный разрез слева — по шагам каждого из 120 вариантов',()=>{ let half=0, full=0;
  each((C,v,id)=>{ const k=v.steps.findIndex(s=>/^Профильный разрез/.test(s.title)); if(k<0) return; const kind=IG.leftCut(v.steps); assert.ok(kind,id); kind==='half'?half++:full++;
    const q=(t,x)=>{ const r=ACTS.reply(t,C,k); assert.equal(r&&r.v,x,id+' «'+t+'» → '+(r&&r.text)); };
    q('на виде слева тут половина вида и половина разреза, да?',kind==='half'); q('на виде слева тут полный разрез, да?',kind==='full'); });
  assert.ok(half>=50&&full>=20,half+'/'+full); });
test('на всех шагах 120 вариантов карта отвечает на «с чего начать вид слева» и «что соединять»; голые «почему так», «с чего начать» отдаёт прежнему пути; готовое и размеры не называет',()=>{
  each((C,v,id)=>v.steps.forEach((s,k)=>{ for(const q of ['с чего начать вид слева?','что с чем соединять?']){ const r=ACTS.reply(q,C,k); assert.ok(r&&r.text,id+' шаг '+(k+1)+' '+q); }
    for(const q of ['почему так','как это сделать','а как проверить','с чего тут начать','это что за точка']) assert.equal(ACTS.reply(q,C,k),null,id+' '+q);
    for(const q of ['скинь готовый чертеж','дай ответ','построй за меня вид слева','чему равна ширина вида слева?','сколько мм высота отверстия?']) assert.equal(ACTS.reply(q,C,k),null,id+' '+q); })); });
/* оговорка меняет смысл — карта не подтверждает */
test('ложного «да» на перевёрнутых и оговорённых фразах нет',()=>{ const C=S.taskOf({id:'dig5v1'}), k=PK.variant('ig5',1).steps.findIndex(s=>/^Фронтальный/.test(s.title));
  for(const q of ['ширина отверстия на виде сверху с вида слева, да?','ширина вида слева равна высоте главного вида, да?','а если провести штриховые на половине вида, это ошибка?',
    'убирать штриховые на половине вида неправильно?','размерную линию ставлю в 10 мм от другой размерной, да?','на разрезе а-а сначала оси, потом сплошные, да?','угол у конуса 45 градусов, да?',
    'ребро жесткости поперек разрезал не штрихую, да?','вырез с углом 90 градусов в разрезе, да?']){ const r=ACTS.reply(q,C,k); assert.ok(!r||r.v!==true,q+' → '+(r&&r.text)); } });
