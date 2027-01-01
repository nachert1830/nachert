/* Поиск ошибки назад по шагам (ask/live/backtrack.js). data/agent-backtrack.json: work и hold — разговоры {t, v, turns:[[шаг с 1, реплика, что обязано быть («A&&B»), чего быть не должно]]},
   trap — [t, v, шаг, реплика]: слой молчит. hold написаны до кода, по их текстам код не правят, без -v они не печатаются.
   Замер: node server/test/agent-backtrack.test.js --report [-v] [--hold]; «было» — с AGENT_BACKTRACK=0. */
process.env.AGENT_BACKTRACK=process.env.AGENT_BACKTRACK||'1';
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель не нужна'); };
const SET=require('./data/agent-backtrack.json');
const RK=/^(pl|monge|perp|tsph)$/;
let app=null, u=0;
async function talk(t,v,turns){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='z'+(++u); app.clock.t+=16*6e4;
  await app.yandex({id:String(9e6+u),first_name:'Студент'},{who}); const out=[];
  for(const [k,q,must,not] of turns){ app.clock.t+=2e4;
    const r=await app.call('POST','/api/marmelad',{about:'agent', task:RK.test(t)?{id:t,seed:v}:{id:'d'+t+'v'+v,seed:1}, k:k-1, mode:'try', text:q},{as:who}); assert.equal(r.status,200,t+'v'+v+' ш'+k+' '+q+' → '+r.status);
    out.push({k,q,must,not,text:String(r.data.text||''), ask:r.data.ui&&r.data.ui.ask||{}}); }
  return out; }
const yo=s=>String(s).replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i');
const judge=t=>(t.must?t.must.split('&&').filter(m=>!rx(m).test(yo(t.text))).map(m=>'нет '+m):[]).concat(t.not&&rx(t.not).test(yo(t.text))?['лишнее '+t.not]:[]);
async function run(set){ const out=[]; for(const c of set){ const turns=await talk(c.t,c.v,c.turns); turns.forEach(t=>{ t.bad=judge(t); }); out.push({c,turns}); } return out; }
const stat=L=>{ const T=L.flatMap(x=>x.turns); return {реплик:T.length, верно:T.filter(t=>!t.bad.length).length, разговоров:L.length, целиком:L.filter(x=>x.turns.every(t=>!t.bad.length)).length, слой:T.filter(t=>t.ask.backtrack).length}; };
async function traps(list){ const out=[]; for(const [t,v,k,q] of list){ const [x]=await talk(t,v,[[k,q]]); out.push({t,v,k,q,text:x.text,bt:x.ask.backtrack}); } return out; }
module.exports={run, stat, traps, SET};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const v=process.argv.includes('-v');
  const show=L=>{ for(const x of L) for(const t of x.turns) if(t.bad.length) console.log(x.c.t+'v'+x.c.v,'ш'+t.k,t.q,'→',t.text.slice(0,260),'['+t.bad.join('; ')+']',t.ask.backtrack||''); };
  const o=await run(SET.work); console.log('рабочая',JSON.stringify(stat(o))); const tr=await traps(SET.trap); console.log('ловушки',tr.length,'слой молчит',tr.filter(x=>!x.bt).length);
  if(v){ show(o); tr.filter(x=>x.bt).forEach(x=>console.log('ловушка',x.t,x.q,'→',x.text,x.bt)); }
  if(process.argv.includes('--hold')) console.log('отложенная',JSON.stringify(stat(await run(SET.hold))));
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  /* ── сплошная проверка: все задания × варианты × шаги ── */
  const BT=require('../lib/agent/ask/live/backtrack'), FX=require('../lib/agent/ask/live/facts'), S=require('../lib/agent/sites'), G=require('../lib/rk3/gen');
  const all=[]; for(const t of ['pl','monge','perp','tsph']) for(let v=1;v<=12;v++) all.push({id:t+' '+v, C:{q:G.make(t,v)}});
  for(const d of ['ng1','ng2','ng3','ng4','ng5','ig3','ig4','ig5','ig6']) for(let v=1;v<=30;v++) all.push({id:'d'+d+'v'+v, C:S.taskOf({id:'d'+d+'v'+v})});
  const ask=['с какого шага переделывать','тут сошлось','и тут сошлось','вот тут не сошлось','всё стирать?','как проверить радиус','как проверить высоту'];

  test('карта: зависимости только назад, цепочка доходит до условия; шагов без связи мало',()=>{
    let n=0, lost=[];
    for(const x of all){ const M=BT.map(x.C); assert.ok(M,x.id); assert.equal(M.length,x.C.q.steps.length);
      M.forEach((s,k)=>{ n++; for(const d of s.deps){ assert.ok(d.j>=0&&d.j<k,x.id+' ш'+(k+1)); assert.ok(d.what&&!/\$|undefined/.test(d.what),x.id+' '+d.what); }
        if(!s.root&&!s.deps.length) lost.push(x.id+' ш'+(k+1));
        else { const ch=BT.chain(M,k); const end=ch.length?ch[ch.length-1].j:k; assert.ok(M[end].root||!M[end].deps.length,x.id+' ш'+(k+1)); } }); }
    assert.ok(n>2500,String(n)); assert.ok(lost.length/n<0.02,lost.slice(0,10).join('; ')); });

  test('ответы: до трёх фраз, без чужих букв, тел, чисел ответа и дальних шагов',()=>{
    let n=0; const bad=new Set();
    for(const x of all){ const src=[x.C.q.cond,x.C.site&&x.C.site.title,JSON.stringify(x.C.q.steps)].join(' '), F0=FX.of(x.C);
      for(let k=0;k<x.C.q.steps.length;k++){ let st=null; const said=[];
        for(const q of ask){ const g=BT.turn(q,x.C,k,st,said); if(!g) continue; st=Object.assign({t:0},g.state); said.push(g.text); n++; const t=g.text, id=x.id+' ш'+(k+1)+' «'+q+'» '+t;
          if(/undefined|NaN|null|\[object|  |«»|\$\d/.test(t)) bad.add('дыра '+id);
          if(FX.sents(t).length>3) bad.add('длинно '+id);
          if(F0.hot(t.replace(/(шаг\S*|начиная с) \(?(\d+(, | и )?)+\)?/g,'шаг'))) bad.add('число ответа '+id);
          for(const m of t.matchAll(/шаг(?:а|у|ом|и|ов)? (\d+)(?: и (\d+))?/g)) for(const s of [m[1],m[2]]) if(s&&+s>k+1) bad.add('шаг вперёд '+id);
          for(const m of t.match(/(?<![A-Za-z])[A-Za-z](?![a-z])/g)||[]) if(src.indexOf(m)<0&&!/^[xyzhfnRK]$/.test(m)) bad.add('чужая буква '+m+' '+id);
          for(const w of ['конус','цилиндр','призм','пирамид','полутор','полусфер','шестигран','тор ','сфер']) if(new RegExp('(^|[^а-яё])'+w,'i').test(t)&&src.toLowerCase().indexOf(w.trim())<0) bad.add('чужое тело '+w+' '+id); } } }
    assert.ok(n>10000,String(n)); assert.deepEqual([...bad].slice(0,10),[]); });

  test('точная проверка шага и названная ошибка не уступают общему правилу',()=>{
    const B=require('../lib/agent/ask/live/backtrack');
    assert.equal(B.enough('keep','поставил ось неправильно, всё заново','Исправь шаг 6 «Идея» и перестрой то, что на нём стоит.'),true);
    assert.equal(B.enough('keep','всё стирать?','Стирай мягким ластиком.'),false); });
  test('разговоры: рабочий набор и ловушки',async()=>{
    const o=await run(SET.work), s=stat(o); assert.ok(s.верно>=Math.floor(s.реплик*0.9),JSON.stringify(s));
    const tr=await traps(SET.trap); assert.deepEqual(tr.filter(x=>x.bt).map(x=>x.q),[]); });
}
