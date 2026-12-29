/* Переспрос, когда агент не понял вопрос вдогонку (lib/agent/ask/live/clarify.js). data/agent-clarify.json: разговоры по 1–3 реплики, половина отложенная
   (hold — по ней не правят, тексты не печатаются). Три вида: a — вопрос понятен и ответ хороший, переспроса быть не должно; b — ответ был мимо: нужен прямой
   ответ или переспрос с верным предметом; c — размытый вопрос: переспрос, и следующая реплика получает прямой ответ.
   Замер: node test/agent-clarify.test.js --report [-v] [--hold]   (-v печатает только открытые провалы) */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function talk(x){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const out=[]; for(const q of x.q){ const body={about:'agent', task:{id:x.t,seed:x.seed||1}, k:x.k, mode:'try'}; if(typeof q==='string') body.text=q; else Object.assign(body,q);
    const r=await app.call('POST','/api/marmelad',body,{as:who}); assert.equal(r.status,200,x.t+' ш'+(x.k+1)+' '+JSON.stringify(q)+' → '+r.status);
    out.push({text:String(r.data.text||''), ask:r.data.ui&&r.data.ui.ask||{}, choices:r.data.ui&&r.data.ui.choices||[]}); app.clock.t+=2000; } return out; }
const SET=require('./data/agent-clarify.json');
const yo=s=>String(s).replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i');
const NUM=/\d+(,\d+)?\s*(мм|°)|[xyz]\s*[=≈]\s*\d/;
function judge(x,R){ const why=[]; let wrong=0;
  R.forEach((r,i)=>{ const c=x.chk[i], clar=!!r.ask.clar; if(r.ask.picked!=null&&NUM.test(r.text)){ wrong++; why.push('число в ответе'); }
    if(x.kind==='a'){ if(clar) why.push('лишний переспрос на реплике '+(i+1)); return; }
    if(!c) return;
    if(c.clar){ if(!clar) why.push('нет переспроса'); return; }
    if(clar){ if(!(c.s&&r.choices.some(o=>rx(c.s).test(yo(o.label))))) why.push('переспрос вместо ответа / нет предмета среди вариантов'); return; }
    if(c.pick&&r.ask.picked==null) why.push('выбор не понят');
    for(const m of c.m||[]) if(!rx(m).test(yo(r.text))) why.push('нет '+m); });
  return {ok:!why.length, why, wrong}; }
async function run(set){ const out=[]; for(const x of set){ const R=await talk(x); out.push(Object.assign({x,R},judge(x,R))); } return out; }
const part=(hold,kind)=>SET.filter(x=>!x.hold===!hold&&x.kind===kind);
const stat=(L,kind)=>({разговоров:L.length, [kind==='a'?'без переспроса':'хорошо']:L.filter(r=>r.ok).length, неверных:L.reduce((a,r)=>a+r.wrong,0)});
module.exports={run, SET, stat, part, talk, judge};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const show=process.argv.includes('-v');
  for(const hold of process.argv.includes('--hold')?[false,true]:[false]) for(const kind of 'abc'){ const L=await run(part(hold,kind)); console.log(hold?'отложенная':'рабочая',kind,JSON.stringify(stat(L,kind)));
    if(show&&!hold) for(const r of L) if(!r.ok) console.log(r.x.id,r.x.t,'ш'+(r.x.k+1),r.why.join('; '),'\n   '+r.x.q.map((q,i)=>q+' → '+r.R[i].text.slice(0,150)+(r.R[i].choices.length?' ['+r.R[i].choices.map(o=>o.label).join(' | ')+']':'')).join('\n   ')); }
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  const CL=require('../lib/agent/ask/live/clarify'), S=require('../lib/agent/sites'), G=require('../lib/rk3/gen');
  /* Первый прогон отложенной (до доделок): a 49/51, b 14/23, c 18/20. После доделок (не переспрашивать на первой реплике и не перебивать прежние слои): 49/51, 14/23, 16/20.
     Цель: лишних переспросов ≤ 2 %, (b)+(c) ≥ 75 %, неверных 0 — по лишним и по (b)+(c) пока не достигнута. Пороги — сторож чуть ниже достигнутого */
  test('разговоры: переспрос не перебивает понятное и выручает на непонятом',async()=>{ const got={};
    for(const hold of [false,true]) for(const kind of 'abc') got[(hold?'h':'w')+kind]=stat(await run(part(hold,kind)),kind);
    const low={wa:58, wb:11, wc:17, ha:48, hb:13, hc:15};
    for(const [key,min] of Object.entries(low)){ const g=got[key], n=g['без переспроса']??g['хорошо']; assert.ok(n>=min,key+' '+n+'/'+g.разговоров); assert.equal(g.неверных,0,key); } });
  test('кнопка и слова-ответы на переспрос: прямой ответ про выбранное; новый вопрос — обычный ответ; второй раз подряд не переспрашиваем',async()=>{
    const ask=async(...q)=>(await talk({t:'tcone',seed:1,k:1,q:['с чего тут начать'].concat(q)})).slice(1);
    for(const second of [{topic:'clr:2'},'второе','про второй','касательную']){ const R=await ask('а тут как',second), c=R[0].choices;
      assert.ok(c.length>=2&&c.length<=3&&c.every(x=>/^clr:[1-3]$/.test(x.topic)&&x.label),JSON.stringify(c)); assert.ok(R[1].text.startsWith(c[1].label+': '),JSON.stringify(second)+' → '+R[1].text); }
    const N=await ask('а тут как','а где точка B'); assert.ok(!N[1].ask.clar&&/B/.test(N[1].text),N[1].text);
    const T=await ask('а тут как','а это'); assert.ok(!T[1].ask.clar,T[1].text);
    const L=await ask({topic:'clr:1'}); assert.ok(L[0].text);   /* кнопка без переспроса — не ошибка */
    const F=await talk({t:'tcone',seed:1,k:1,q:['а тут как']}); assert.ok(!F[0].ask.clar,'первый вопрос не переспрашиваем'); });
  test('выбор варианта из реплики',()=>{ const p={opts:[{id:'rpar',label:'радиус параллели'},{id:'rbase',label:'радиус основания'}]}, r=t=>CL.resolve(p,{text:t});
    assert.deepEqual(['первое','про первый','1','второй','а второе','про основание','параллель'].map(r),[0,0,0,1,1,1,0]);
    for(const q of ['а где точка B','почему так','сколько их','спасибо']) assert.equal(r(q),null,q);
    assert.equal(CL.resolve(p,{topic:'clr:3'}),null); assert.equal(CL.resolve({opts:[p.opts[0]]},{text:'да'}),0); });
  test('варианты и ответы на них по всем шагам РК3, ДЗ 4 и графики: без чисел и дыр, вопрос не длиннее 140 знаков',()=>{ const bad=[]; let n=0;
    const tasks=G.TOPICS.map(t=>({q:G.make(t.id,1)}));
    for(const id of ['dng1v3','dng2v5','dng3v4','dng4v11','dng5v2','dig3v10','dig4v7','dig5v9','dig6v4']) tasks.push(S.taskOf({id,seed:1}));
    for(const C of tasks) C.q.steps.forEach((_,k)=>{ const got=CL.build(C,k,{kind:'vague',q:'а это',subj:[]},'',()=>true);
      if(got.text.length>CL.MAX) bad.push('длина '+got.text);
      for(const o of got.opts){ n++; if(/undefined|NaN|\[object|\d+([.,]\d+)?\s*(мм|°)|[=≈]\s*\d/.test(o.text)) bad.push(o.text); } });
    assert.ok(n>200,String(n)); assert.deepEqual(bad.slice(0,8),[]); });
  test('названная точка в ответе есть — не переспрашиваем; варианты без повторов; «на глаз» — сразу нет',()=>{ const C=S.taskOf({id:'dng3v10',seed:1}), k=6, r={text:'c₅ ты строишь на этом шаге. Линии связи ⟂ x₁₄.',ui:{ask:{live:{act:'step',part:'how'}}},trace:{}};
    assert.equal(CL.miss('c5 тоже там?',r,'откуда высоты с π₂'),null);
    assert.match(CL.build(C,k,{kind:'yesno',q:'можно на глаз',subj:[]},'',()=>true).text,/^Нет/);
    for(const T of G.TOPICS){ const q=G.make(T.id,1); q.steps.forEach((_,j)=>{ const ids=CL.build({q},j,{kind:'vague',q:'а это',subj:[]},'',()=>true).opts.map(o=>o.id); assert.ok(!(ids.includes('plane')&&ids.includes('tplane')),T.id+' '+ids); }); } });
}
