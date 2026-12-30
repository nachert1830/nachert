/* Разговоры о предмете: по 4–5 коротких реплик подряд на одном шаге («что за предмет» → «где он» → «а второй» → «не сошлось»).
   data/agent-chat.json: {work, trap, hold, holdtrap}; реплика — [шаг с 1, текст, что обязано быть («A&&B» — и то и другое), чего быть не должно, 'trap'?].
   Ловушка (реплика с 'trap'): смена темы, просьба ответа, сверка числа, не по курсу, усталость, «спасибо» — слой разговора (live/chat.js) молчит.
   hold — написаны до кода: по их текстам код не правят и без -v они не печатаются.
   Замер: node server/test/agent-chat.test.js --report [-v] [--hold] */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель не нужна'); };
const SET=require('./data/agent-chat.json');
let app=null, u=0;
async function talk(c){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='c'+(++u); app.clock.t+=16*6e4;
  await app.yandex({id:String(7e6+u),first_name:'Студент'},{who}); const out=[];
  for(const [k,q,must,not,flag] of c.turns){ app.clock.t+=2e4;
    const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:c.t,seed:1}, k:k-1, mode:'try', text:q},{as:who}); assert.equal(r.status,200,c.t+' ш'+k+' '+q+' → '+r.status);
    out.push({k,q,must,not,flag,text:String(r.data.text||''), ask:r.data.ui&&r.data.ui.ask||{}}); }
  return out; }
const yo=s=>String(s).replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i');
function judge(t){ const a=yo(t.text);
  if(t.flag==='trap') return t.ask.chat?['сработал слой '+t.ask.chat]:[];
  return (t.must?t.must.split('&&').filter(m=>!rx(m).test(a)).map(m=>'нет '+m):[]).concat(t.not&&rx(t.not).test(a)?['лишнее '+t.not]:[]); }
async function run(set){ const out=[]; for(const c of set){ const turns=await talk(c); turns.forEach(t=>{ t.bad=judge(t); }); out.push({c,turns}); } return out; }
const stat=(L,trap)=>{ const T=L.flatMap(x=>x.turns).filter(t=>trap?t.flag==='trap':true);
  return {реплик:T.length, верно:T.filter(t=>!t.bad.length).length, разговоров:L.length, целиком:L.filter(x=>x.turns.every(t=>!t.bad.length)).length, слой:T.filter(t=>t.ask.chat).length}; };
module.exports={run, stat, judge, SET};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const v=process.argv.includes('-v');
  const show=L=>{ for(const x of L) for(const t of x.turns) if(t.bad.length) console.log(x.c.id,x.c.t,'ш'+t.k,t.q,'→',t.text.slice(0,170),'['+t.bad.join('; ')+']',t.ask.chat||''); };
  const o=await run(SET.work); console.log('рабочая',JSON.stringify(stat(o))); const tr=await run(SET.trap); console.log('ловушки',JSON.stringify(stat(tr,true))); if(v){ show(o); show(tr); }
  if(process.argv.includes('--hold')){ console.log('отложенная',JSON.stringify(stat(await run(SET.hold)))); console.log('ловушки (отложенные)',JSON.stringify(stat(await run(SET.holdtrap),true))); }
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  /* утверждения — из текста своего варианта: на всех вариантах ДЗ и зёрнах РК3 нет дыр, чисел ответа и букв, которых в задаче нет */
  test('все варианты: в ответах нет дыр, чисел с чертежа и чужих букв',()=>{
    const CH=require('../lib/agent/ask/live/chat'), S=require('../lib/agent/sites'), G=require('../lib/rk3/gen'), tasks=[];
    for(const t of 'perp fig apex figx tsph tcone ttor lsurf lsx proj pl csph esph tocyl monge'.split(' ')) for(let v=1;v<=6;v++) tasks.push([t+':'+v,{q:G.make(t,v)}]);
    for(const d of ['ng1','ng2','ng3','ng4','ng5','ig3','ig4','ig5','ig6']) for(let v=1;v<=30;v++){ const C=S.taskOf({id:'d'+d+'v'+v}); if(C) tasks.push(['d'+d+'v'+v,C]); }
    const Q=['что это','где он','куда ее вести','в какую сторону','на сколько','сколько их','почему две','а второй','остальные так же','чем они отличаются','что с ним делать','а видно','а на фасаде','а на плане','не сошлось','как проверить','через какие точки','какой катет','откуда брать','а как провести','что поворачиваем','вокруг чего','что режем','чем','где посредник','почему','а 4','какой шар брать','что мы делаем','где угол','сколько точек','какие соединять','где прямые']; let n=0; const bad=new Set();
    for(const [id,C] of tasks){ const all=(String(C.q.cond)+JSON.stringify(C.q.steps)).replace(/<[^>]+>/g,'');
      C.q.steps.forEach((_,k)=>{ const ids=CH.cards(C,k).map(c=>c.id); for(const q of Q) for(const mem of [[]].concat(ids.map(x=>[x]))){
        const g=CH.match({text:q,C,k,was:'Не понял.',said:[],ids:mem}); if(!g) continue; n++;
        if(/undefined|NaN|null|\[object|  |«»/.test(g.text)||/\d\s*мм|≈/.test(g.text)) bad.add(id+' ш'+(k+1)+' '+g.text);
        if(g.id!=='absent') (g.text.match(/[ΣΓγβ]|[A-Z][₀-₉]?/g)||[]).forEach(m=>{ if(all.indexOf(m)<0&&!/R/.test(m)) bad.add(id+' ш'+(k+1)+' нет '+m+': '+g.text); }); } }); }
    assert.ok(n>2000,String(n)); assert.deepEqual([...bad].slice(0,8),[]); });
  test('разговоры о предмете через сервер: часть рабочей верна, на ловушках слой молчит',async()=>{
    const work=await run(SET.work.filter((c,i)=>i%3===0)), traps=await run(SET.trap.concat(SET.holdtrap).filter((c,i)=>i%3===0));
    const s=stat(work), t=stat(traps,true); assert.ok(s.верно>=s.реплик-2,'рабочая '+s.верно+'/'+s.реплик); assert.equal(t.верно,t.реплик,'ловушки '+t.верно+'/'+t.реплик); });
}
