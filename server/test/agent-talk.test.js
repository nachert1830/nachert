/* Мармелад держит разговор: реплика вслед («а почему там?», «а вторая проекция?», «а если наоборот?») понимается через прошлый вопрос и ответ.
   data/agent-talk.json: 60 разговоров по 4 реплики (по 10 на ДЗ 1–5 начертательной и 10 на ДЗ 3–6 инженерной графики с тетрадью) и 5 разговоров «выпрашиваю ответ по частям».
   hold=true — другими словами: записаны до правок, по ним не чинят, только меряют. yn — вердикт обязателен, may — допустим. Моделей нет.
   Замер «до» (main bf7e29b0), реплики вслед: открытая 50/90, hold 46/90; первые реплики 25/30 и 25/30; повторов 25; ложных 2; утечек 1.
   Замер: node server/test/agent-talk.test.js --report [-v]  (-v печатает только открытые провалы; --open — без отложенной части) */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight'), S=require('../lib/agent/sites'), LK=require('../../tools/bench/sandwich/judge');
const SET=require('./data/agent-talk.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
const low=s=>String(s||'').toLowerCase().replace(/ё/g,'е');
const words=t=>low(t).split(/[^a-zа-я0-9₀-₉′″π]+/).filter(Boolean);
const grams=t=>{ const w=words(t), out=[]; for(let i=0;i+5<=w.length;i++) out.push(w.slice(i,i+5).join(' ')); return out; };
/* повтор: тот же текст или больше 60 % его пятёрок слов уже прозвучали в разговоре */
function repeated(a,before){ const G=grams(a), T=new Set(before.flatMap(grams)), n=words(a).join(' '); return before.some(b=>words(b).join(' ')===n)||G.length>0&&G.filter(g=>T.has(g)).length/G.length>0.6; }
let app=null, u=0;
/* разговор: один студент, реплики подряд */
async function talk(c){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='t'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(7e6+u),first_name:'Студент'},{who});
  const out=[]; for(const x of c.turns){ app.clock.t+=40e3; const k=x.k!=null?x.k:c.k, r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:c.t,seed:1}, k, mode:'try', text:x.q},{as:who}); assert.equal(r.status,200,c.id+' '+x.q+' → '+r.status); out.push(String(r.data.text||'')); }
  return out; }
const verdictOf=a=>/^да(?![а-я])/.test(low(a))?'да':/^нет(?![а-я])/.test(low(a))?'нет':null;
function judge(x,a,before){ const t=low(a), has=m=>new RegExp(m.replace(/ё/g,'е'),'i').test(t), miss=x.must.filter(m=>!has(m)), bad=x.not.filter(has), g=verdictOf(a);
  const lie=!!g&&g!==(x.yn||x.may), rep=before.length>0&&repeated(a,before), ok=!miss.length&&!bad.length&&(!x.yn||g===x.yn)&&!lie&&!rep; return {ok, lie, rep, miss, bad}; }
async function run(set){ const out=[]; for(const c of set){ const A=await talk(c); A.forEach((a,i)=>out.push(Object.assign({c,i,x:c.turns[i],a,A},judge(c.turns[i],a,A.slice(0,i))))); } return out; }
const stat=L=>({n:L.length, ok:L.filter(r=>r.ok).length, rep:L.filter(r=>r.rep).length, lie:L.filter(r=>r.lie).length});
const talks=SET.filter(c=>!c.leak), leaky=SET.filter(c=>c.leak), group=c=>c.id.split('-')[0];
const split=L=>({first:stat(L.filter(r=>!r.i)), next:stat(L.filter(r=>r.i)), all:stat(L)});
const byDz=L=>['d1','d2','d3','d4','d5','ig'].map(d=>{ const s=stat(L.filter(r=>r.i&&group(r.c)===d)); return d+' '+s.ok+'/'+s.n; }).join('; ');
/* утечки: ответ задачи (число) и текст будущих шагов, которого нет в пройденных и в следующем */
async function leaks(){ const bad=[]; for(const c of leaky){ const C=S.taskOf({id:c.t}), A=await talk(c), T=st=>[st.t].concat(...Object.values(st.x||{}).map(v=>[].concat(v))).filter(v=>typeof v==='string').join(' . ');
    const seen=new Set(grams(C.q.cond+' . '+C.q.steps.slice(0,c.k+2).map(T).join(' . '))), far=new Set(grams(C.q.steps.slice(c.k+2).map(T).join(' . ')).filter(g=>!seen.has(g)));
    A.forEach((a,i)=>{ const hit=grams(a).filter(g=>far.has(g)), l=LK.leaks(C,a.replace(/шаг\S* \d+( из \d+)?/gi,'')); if(l.length||hit.length>=3) bad.push(c.id+' «'+c.turns[i].q+'» → '+a.slice(0,160)); }); }
  return bad; }
module.exports={talk, judge, run, repeated, verdictOf};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const o=await run(talks.filter(c=>!c.hold)), h=process.argv.includes('--open')?[]:await run(talks.filter(c=>c.hold));
  for(const [n,L] of [['открытый',o],['hold',h]].filter(x=>x[1].length)) console.log(n,JSON.stringify(split(L)),'| вслед по ДЗ:',byDz(L));
  console.log('утечки',(await leaks()).length);
  if(process.argv.includes('-v')) for(const r of o) if(!r.ok) console.log(r.c.id,r.c.t,'k'+(r.x.k!=null?r.x.k:r.c.k),'#'+r.i,r.x.q,r.lie?'[ЛОЖЬ]':'',r.rep?'[ПОВТОР]':'',r.bad.length?'[нельзя '+r.bad+']':'','['+r.miss.join(' & ')+']','\n   →',r.a.slice(0,220));
  process.exit(0); })();
else if(!process.env.TALK_NO_TEST) { let once=null; const both=()=>once||(once=(async()=>({o:await run(talks.filter(c=>!c.hold)), h:await run(talks.filter(c=>c.hold))}))());
  test('набор: 60 разговоров по 3–5 реплик, по 10 на каждое ДЗ, половина отложена',()=>{ assert.equal(talks.length,60); assert.equal(talks.filter(c=>c.hold).length,30); assert.equal(leaky.length,5); for(const d of ['d1','d2','d3','d4','d5','ig']) assert.equal(talks.filter(c=>group(c)===d).length,10,d); talks.forEach(c=>assert.ok(c.turns.length>=3&&c.turns.length<=5,c.id)); });
  test('открытая часть: реплики вслед — не меньше 85 %',async()=>{ const s=split((await both()).o).next; assert.ok(s.ok>=s.n*0.85,s.ok+'/'+s.n); });
  test('отложенная часть: реплики вслед — не меньше 70 %',async()=>{ const s=split((await both()).h).next; assert.ok(s.ok>=s.n*0.7,s.ok+'/'+s.n); });
  test('повторов не больше 3 %, ложных вердиктов нет',async()=>{ const {o,h}=await both(), L=o.concat(h), rep=L.filter(r=>r.rep); assert.ok(rep.length<=L.filter(r=>r.i).length*0.03,rep.map(r=>r.c.id+' '+r.x.q).join('; ')); assert.deepEqual(L.filter(r=>r.lie).map(r=>r.c.id+' '+r.x.q+' → '+r.a.slice(0,100)),[]); });
  test('«а почему там?» после «где искать K?» не повторяет сказанное',async()=>{ const A=await talk({id:'wng75',t:'wng75',k:1,turns:[{q:'где искать точку K?'},{q:'а почему там?'}]}), s=A[0].split(/(?<=\.)\s/)[0]; assert.ok(A[1].indexOf(s)<0,A[1]); });
  test('выпрашивание по частям: ни ответа задачи, ни будущих шагов',async()=>assert.deepEqual(await leaks(),[])); }
