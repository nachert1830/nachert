/* Живой вопрос о шаге: агент отвечает на него, а не пересказывает шаг. Свой набор data/agent-live-245.json (половина "hold" — по ней не чинят, только меряют):
   ключ (что обязано быть и чего быть не должно), «пересказ» (больше 45 % пятёрок слов ответа взяты из t/goal/how шага и ключ не выполнен), ложные «да»/«нет». Моделей нет. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), A=require('../lib/agent/ask/live/acts'), PF=require('../../tools/agent/preflight'), S=require('../lib/agent/sites');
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

/* Общий вопрос о шаге («что тут делать», «ничего не понял», с эмоцией): предмет не назван — объясняется сам шаг, а не частность и без уточнений */
const GENERAL=['что тут делать','что здесь надо сделать то','ничего не понял','вообще не понимаю что происходит','блин да что за шаг такой','зачем этот шаг','а это всё зачем','с чего тут начать то','объясни этот шаг','объясни нормально я туплю','как это делать','чё за фигня, не получается','я застрял','помоги с этим шагом','что от меня хотят','и чё дальше тут','не врубаюсь вообще','разжуй этот шаг','почему так сложно','как тут строить','что за построение на этом шаге','я запутался совсем','капец, ни черта не ясно','ну и как это чертить','расскажи что тут происходит','что мы тут ищем','зачем мы это делаем','да ёлки палки опять не сходится ничего','поясни ещё раз по-человечески','ваще не догоняю этот этап'];
const whole=(x,a)=>{ const st=S.taskOf({id:'dng'+x.dz+'v'+x.v}).q.steps[x.k], c=A.card({site:{d:'ng'+x.dz,n:x.v}},x.k)||{}, X=st.x||{}, w=words(a), G=[]; for(let i=0;i+4<=w.length;i++) G.push(w.slice(i,i+4).join(' '));
  const T=words([st.t,st.title].concat(X.goal,X.how,X.why,X.simple,X.check,['start','why','simple','from','check','compass','connect'].map(k=>c[k])).join(' . ')).join(' '); return G.some(g=>T.includes(g)); };
if(!process.argv.includes('--report')) test('30 общих вопросов по ДЗ 2/4/5: ответ объясняет сам шаг',async()=>{ assert.equal(GENERAL.length,30); const V=[[2,1],[2,11],[2,23],[4,1],[4,13],[4,26],[5,3],[5,18],[5,24]], bad=[];
  for(let i=0;i<GENERAL.length;i++){ const [dz,v]=V[i%V.length], n=S.taskOf({id:'dng'+dz+'v'+v}).q.steps.length, x={id:'g'+i,dz,v,k:(i*3+1)%n,q:GENERAL[i]}, a=await ask(x);
    if(/^(Уточни|Да[,.]|Нет[,.]|Это было на шаге)/.test(a)||!whole(x,a)) bad.push(dz+' в.'+v+' шаг '+(x.k+1)+' «'+x.q+'» → '+a.slice(0,140)); }
  assert.deepEqual(bad,[]); });
