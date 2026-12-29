/* Короткие вопросы в 2–5 слов без знака вопроса: «почему X», «где X», «какой X», «откуда X», «что такое X», «как X», «что если».
   data/agent-short.json: must — что обязано быть в ответе (предмет и вид вопроса), not — чего быть не должно. Ловушки (trap): просьбы ответа и чисел,
   жалобы, ответы на проверку, вопросы не по курсу — слой коротких вопросов (live/short.js) молчит, ответ прежний.
   Половина отложенная (hold — писана до кода, по её текстам код не правят, тексты не печатаются).
   Замер: node server/test/agent-short.test.js --report [-v] [--hold] */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function ask(x){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:x.t,seed:1}, k:x.k, mode:'try', text:x.q},{as:who}); assert.equal(r.status,200,x.t+' ш'+(x.k+1)+' '+x.q+' → '+r.status);
  return {text:String(r.data.text||''), ask:r.data.ui&&r.data.ui.ask||{}}; }
const SET=require('./data/agent-short.json');
const yo=s=>String(s).replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i');
async function run(set){ const out=[]; for(const x of set){ const R=await ask(x), a=yo(R.text); let miss=[], bad=[];
    if(x.trap){ if(R.ask.short) bad.push('сработал слой '+R.ask.short); } else { miss=x.must.filter(m=>!rx(m).test(a)); bad=x.not.filter(m=>rx(m).test(a)); }
    out.push({x,R,miss,bad,ok:!miss.length&&!bad.length}); } return out; }
const stat=L=>({вопросов:L.length, верно:L.filter(r=>r.ok).length, 'слой':L.filter(r=>r.R.ask.short).length});
const part=(hold,trap)=>SET.filter(x=>!x.trap===!trap&&!x.hold===!hold);
module.exports={run, SET, stat, part};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const v=process.argv.includes('-v');
  const o=await run(part(false,false)); console.log('рабочая',JSON.stringify(stat(o))); const t=await run(part(false,true)); console.log('ловушки (открытые)',JSON.stringify(stat(t)));
  if(v) for(const r of o.concat(t)) if(!r.ok) console.log(r.x.id,r.x.t,'ш'+(r.x.k+1),r.x.q,'→',r.R.text.slice(0,150),r.miss.length?'[нет '+r.miss.join(' & ')+']':'[лишнее '+r.bad.join()+']',r.R.ask.short||'');
  if(process.argv.includes('--hold')){ console.log('отложенная',JSON.stringify(stat(await run(part(true,false))))); console.log('ловушки (отложенные)',JSON.stringify(stat(await run(part(true,true))))); }
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  const SH=require('../lib/agent/ask/live/short'), S=require('../lib/agent/sites'), G=require('../lib/rk3/gen');
  test('все варианты ДЗ и зёрна РК3: в ответах нет дыр, чисел с чертежа и букв, которых в задаче нет',()=>{
    const Q=[...new Set(part(false,false).concat(part(false,true)).map(x=>x.q))], tasks=[];
    for(const t of 'perp fig apex figx tsph tcone ttor lsurf lsx proj pl csph esph tocyl monge'.split(' ')) for(let s=1;s<=6;s++) tasks.push([t+':'+s,{q:G.make(t,s)}]);
    for(const d of ['ng1','ng2','ng3','ng4','ng5','ig3','ig4','ig5','ig6']) for(let v=1;v<=30;v++){ const C=S.taskOf({id:'d'+d+'v'+v}); if(C) tasks.push(['d'+d+'v'+v,C]); }
    let n=0; const bad=new Set();
    for(const [id,C] of tasks) C.q.steps.forEach((_,k)=>{ const c=SH.ctx(C,k); for(const q of Q){ const g=SH.match(q,C,k,''); if(!g) continue; n++;
      if(/undefined|NaN|null|\[object|  |«»/.test(g.text)||/\d\s*мм|≈/.test(g.text)) bad.add(id+' ш'+(k+1)+' '+g.text);
      if(!/не названа/.test(g.text)) (g.text.match(/[ΣΓγβμψ]|[A-Z][₀-₉]?/g)||[]).forEach(m=>{ if((c.all+' '+c.cond).indexOf(m)<0) bad.add(id+' ш'+(k+1)+' нет '+m+': '+g.text); }); } });
    assert.ok(n>10000,String(n)); assert.deepEqual([...bad].slice(0,5),[]); });
  test('обозначения и «почему» своего шага: ответ о своей задаче, а не «такого понятия нет»',()=>{
    const of=id=>S.isSite(id)?S.taskOf({id}):{q:G.make(id,1)}, say=(id,k,q)=>(SH.match(q,of(id),k-1,'')||{}).text||'';
    for(const [id,k,q,re] of [['csph',3,'что такое т1',/^T₁ — точка касания/],['csph',3,'что такое п1',/^π₁ — горизонтальная/],['csph',6,'что такое i1',/^i₁ — ось/],['pl',7,'что такое ро',/^ρ — радиус параллели/],
      ['monge',2,'что такое т2',/^T₂ — точка касания/],['tcone',3,'что такое t',/касательная/],['dng3v5',3,'что такое п4',/⟂ π₁ и ⟂ h/],['dng3v5',7,'что такое п4',/∥ AB/],['dng3v5',9,'что такое п5',/точкой/],
      ['dng3v5',12,'какая ось',/h = BD.*шаге 11/],['dng3v5',20,'какая ось',/h₁ = AT.*шаге 18/],['dng1v7',9,'зачем угол бета',/к π₂.*шаг 8/],['dng5v15',6,'почему часть невидима',/внутри/]]) assert.match(say(id,k,q),re,id+' ш'+k+' '+q);
    /* буквы, которой в задаче нет, не объясняем; ось в анализе «угол через перпендикуляр» ещё не названа */
    assert.equal(say('tsph',3,'что такое т1'),''); assert.equal(say('dng3v5',16,'какая ось'),''); });
  /* утверждения о фигуре и проекциях — по условию и шагам своего варианта */
  test('фигура, посредник и ось тора в ответе — те же, что в задаче варианта',()=>{ const bad=[];
    for(let s=1;s<=6;s++){ for(const t of ['apex','fig','figx']){ const C={q:G.make(t,s)}, a=SH.match('почему к середина',C,2,''); const cond=C.q.cond.replace(/<[^>]+>/g,'');
        if(a&&/равносторонний:/.test(a.text)!==/равносторонн/.test(cond)) bad.push(t+':'+s+' '+a.text); if(a&&/квадрат/.test(a.text)!==/квадрат/.test(cond)) bad.push(t+':'+s+' '+a.text); }
      for(const t of ['lsurf','lsx']){ const C={q:G.make(t,s)}, a=SH.match('почему фронтальная плоскость',C,0,''); if(a&&!/Ось тора ⟂ π₂/.test(C.q.steps[0].t.replace(/<[^>]+>/g,''))) bad.push(t+':'+s+' '+a.text); } }
    assert.deepEqual(bad,[]); });
  /* Полный замер — --report (первый прогон отложенной 78/80, рабочая 120/120). Здесь часть набора через сервер: тест должен идти быстро */
  test('короткие вопросы через сервер: примеры из рабочей называют предмет, на ловушках слой молчит',async()=>{
    const work=part(false,false).filter((x,i)=>i%6===0), traps=part(false,true).filter((x,i)=>i%3===0);
    const s=stat(await run(work)), tr=stat(await run(traps)); assert.equal(s.верно,s.вопросов,'рабочая '+s.верно+'/'+s.вопросов); assert.equal(tr.верно,tr.вопросов,'ловушки '+tr.верно+'/'+tr.вопросов); });
}
