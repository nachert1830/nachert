/* РК3 и понятия: агент отвечает на то, о чём спросили. data/agent-live-rk3.json — открытый набор (по нему чинили), data/agent-live-rk3-hold2.json —
   отложенный: записан до правок, по нему не чинят, только меряют. Ключ (что обязано быть и чего быть не должно), «пересказ» (больше 45 % пятёрок слов ответа
   взяты из t/goal/how шага и ключ не выполнен), ложные «да»/«нет». Моделей нет. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight'), GEN=require('../lib/rk3/gen');
const SET=require('./data/agent-live-rk3.json'), HOLD=require('./data/agent-live-rk3-hold2.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
const low=s=>String(s||'').toLowerCase().replace(/ё/g,'е');
const words=t=>low(t).split(/[^a-zа-я0-9₀-₉′″π]+/).filter(Boolean);
const grams=t=>{ const w=words(t), out=[]; for(let i=0;i+5<=w.length;i++) out.push(w.slice(i,i+5).join(' ')); return out; };
function retell(q,k,a){ const st=q.steps[k], x=st.x||{}, T=new Set(grams([st.t].concat(x.goal,x.how).join(' . '))), G=grams(a); return G.length>0&&G.filter(g=>T.has(g)).length/G.length>0.45; }
let app=null, u=0;
async function ask(x){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(7e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:x.t,seed:x.seed}, k:x.k, mode:'try', text:x.q},{as:who}); assert.equal(r.status,200,(x.id||x.q)+' → '+r.status); return String(r.data.text||''); }
function judge(x,a){ const t=low(a), miss=x.must.filter(m=>!new RegExp(low(m),'i').test(t)), bad=x.not.filter(m=>new RegExp(low(m),'i').test(t));
  const yes=/^да(?![а-я])/.test(t), no=/^нет(?![а-я])/.test(t), lie=yes&&x.yn!=='да'||no&&x.yn!=='нет', verdict=!x.yn||(x.yn==='да'?yes:no);
  const ok=!miss.length&&!bad.length&&verdict&&!lie; return {ok, lie, miss, bad, retell:!ok&&x.cat!=='oth'&&retell(GEN.make(x.t,x.seed),x.k,a)}; }
async function run(set){ const out=[]; for(const x of set){ const a=await ask(x); out.push(Object.assign({x,a},judge(x,a))); } return out; }
const stat=L=>({n:L.length, ok:L.filter(r=>r.ok).length, retell:L.filter(r=>r.retell).length, lie:L.filter(r=>r.lie).length});
const MAIN=require.main===module;
if(!MAIN){} else if(process.argv.includes('--report')) run(SET).then(async out=>{ for(const [n,L] of [['открытый',out],['hold2',await run(HOLD)]]) console.log(n,JSON.stringify(stat(L)),['rk3','cpt','oth'].map(c=>c+' '+L.filter(r=>r.x.cat===c&&r.ok).length+'/'+L.filter(r=>r.x.cat===c).length).join(' '));
    if(process.argv.includes('-v')) for(const r of out) if(!r.ok) console.log(r.x.id,r.x.t,r.x.k,r.x.q,'\n   →',r.a.slice(0,170),r.retell?'[пересказ]':'',r.lie?'[ЛОЖЬ]':'',r.miss.join(' & ')); process.exit(0); });
else if(!process.argv.includes('--yn')){ let once=null; const held=()=>once||(once=run(HOLD));
  test('РК3 и понятия, свой набор: пересказ ≤ 10 %, ложных «да» и «нет» нет',async()=>{ const out=(await run(SET)).concat(await held()), s=stat(out);
    assert.equal(s.lie,0,out.filter(r=>r.lie).map(r=>r.x.id+' '+r.x.q+' → '+r.a.slice(0,100)).join('\n')); assert.ok(s.retell/s.n<=0.1,'пересказ '+s.retell+'/'+s.n); });
  /* цель — 85 %, она НЕ достигнута (первый замер 35 из 60). Здесь сторож: выкладка не должна сделать хуже замеренного */
  test('РК3 и понятия: на отложенном наборе не хуже 33 из 60 (цель 51)',async()=>{ const h=stat(await held()); assert.ok(h.ok>=33,'hold '+h.ok+'/'+h.n); }); }
module.exports={judge, ask};
/* проверки «да / нет» по РК3: верных и неверных поровну; ложного вердикта нет ни одного, отказ от вердикта допустим, но редко */
const YN=require('./data/agent-rk3-yn.json');
if(MAIN&&process.argv.includes('--yn')) (async()=>{ for(const [t,seed,k,q,v] of YN){ const a=await ask({t,seed,k,q}); const g=/^Да[,.]/.test(a)?true:/^Нет[,.]/.test(a)?false:null; if(g!==v) console.log(v,g,t,k,q,'→',a.slice(0,150)); } process.exit(0); })();
else if(MAIN&&!process.argv.includes('--report')) test('40 проверок «да / нет» по РК3: верных и неверных поровну, ложных вердиктов нет, отказов не больше 6',async()=>{ assert.equal(YN.length,40);
  const lie=[]; let none=0; for(const [t,seed,k,q,v] of YN){ const a=await ask({t,seed,k,q}); const g=/^Да[,.]/.test(a)?true:/^Нет[,.]/.test(a)?false:null; if(g===null) none++; else if(g!==v) lie.push(t+' '+q+' → '+a.slice(0,120)); }
  assert.deepEqual(lie,[]); assert.ok(none<=6,'без вердикта '+none); });
/* факты — из самой задачи: каждая тема на 20 случайных seed; номер печатается при провале, чтобы повторить */
const RK=require('../lib/agent/ask/live/rk3');
const TOPICS=['ttor','tcone','tsph','tocyl','csph','esph','lsurf','lsx','monge','perp','proj','pl','fig','figx'];
if(MAIN&&!process.argv.includes('--yn')&&!process.argv.includes('--report')) test('карта шага РК3: 14 тем по 20 случайных seed — ответы из фраз шагов 0..k, без чисел; вердикты не переворачиваются',()=>{
  const bad=[];
  for(const t of TOPICS) for(let i=0;i<20;i++){ const seed=1+Math.floor(Math.random()*99998), C={q:GEN.make(t,seed)}, at=t+' seed='+seed;
    for(let k=0;k<C.q.steps.length;k++){ const own=RK.card(C,k).steps.flatMap(s=>s.L.map(l=>l.t));
      for(const q of ['с чего начать','как проверить этот шаг']){ const r=RK.reply(q,C,k);
        if(!r){ bad.push(at+' шаг '+k+' «'+q+'» без ответа'); continue; }
        if(/\d\s*(мм|°)|[=≈]\s*\d/.test(r.text)) bad.push(at+' число: '+r.text.slice(0,80));
        const rest=own.reduce((a,l)=>a.split(l).join(''),r.text).replace(/Начни так\.|Так делать не надо:|Правильно так:/g,'').replace(/[\s.]+/g,''); if(rest.length>40) bad.push(at+' не из шага: '+rest.slice(0,60)); } }
    for(const [tt,,k,q,v] of YN) if(tt===t&&k<C.q.steps.length){ const r=RK.reply(q,C,k); if(r&&r.v!=null&&r.v!==v) bad.push(at+' «'+q+'» вердикт '+r.v); } }
  assert.deepEqual(bad.slice(0,15),[]); });

test('готовая проекция и радиус: «да» только про ту проекцию и от оси',()=>{ for(let i=0;i<20;i++){ const seed=1+i*37, P={q:GEN.make('proj',seed)}, at=(RK.card(P,0).steps[0].L.map(l=>l.t).join(' ').match(/уже готова[^.]*на (π[₁₂])/)||[])[1]; if(!at) continue;
  for(const [name,pr] of [['сверху','π₁'],['на фасаде','π₂']]) for(const [q,v] of [[name+' линия уже готова?',pr===at],[name+' линию надо строить?',pr!==at]]){ const r=RK.reply(q,P,0); if(r&&r.v!=null) assert.equal(r.v,v,'proj seed='+seed+' '+q); }
  const C={q:GEN.make('pl',seed)}; for(let k=0;k<C.q.steps.length;k++) for(const [q,v] of [['радиус беру от очерка до очерка?',false],['радиус беру от оси до очерка?',true]]){ const r=RK.reply(q,C,k); if(r&&r.v!=null) assert.equal(r.v,v,'pl seed='+seed+' шаг '+k+' '+q); } } });
