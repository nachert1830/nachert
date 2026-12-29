/* Вопросы об условиях и границах шага («а если одна?», «двух хватит?», «без неё можно?», «а наоборот?»). data/agent-cond.json: разговоры по 2–3 реплики,
   проверяется последняя: ПЕРВОЕ предложение отвечает да / нет / хватит / тогда… с верной причиной. Ловушки (trap): V — утверждение с вердиктом «Да / Нет»,
   вердикт не меняется; U — «а если», на которое факта нет, слой условий молчит. Половина отложенная (hold — по ней не правят, тексты не печатаются).
   Замер: node server/test/agent-cond.test.js --report [-v] [--hold] */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function talk(x){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const out=[]; for(const q of x.q){ const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:x.t,seed:1}, k:x.k, mode:'try', text:q},{as:who}); assert.equal(r.status,200,x.t+' ш'+(x.k+1)+' '+q+' → '+r.status);
    out.push({text:String(r.data.text||''), ask:r.data.ui&&r.data.ui.ask||{}}); app.clock.t+=2000; } return out; }
const SET=require('./data/agent-cond.json');
const yo=s=>String(s).replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i'), first=t=>yo(t).split(/(?<=[.!?])\s+(?=[А-ЯЁA-Zπ«])/)[0];
const word=t=>(/^(Да|Нет)(?![а-яё])/.exec(t)||[])[1]||null;
async function run(set){ const out=[]; for(const x of set){ const R=await talk(x), a=R[R.length-1].text, f=first(a); let miss=[], bad=[];
    if(x.trap){ if(x.trap==='U'){ if(R[R.length-1].ask.cond) bad.push('сработал слой '+R[R.length-1].ask.cond); if(word(a)) bad.push('выдуман ответ'); } else { if(word(a)!==x.trap) miss.push('вердикт '+x.trap); if(R[R.length-1].ask.cond) bad.push('сработал слой '+R[R.length-1].ask.cond); } }
    else { miss=x.must.filter(m=>!rx(m).test(f)); bad=x.not.filter(m=>rx(m).test(yo(a))); }
    out.push({x,R,miss,bad,ok:!miss.length&&!bad.length}); } return out; }
const stat=L=>({разговоров:L.length, верно:L.filter(r=>r.ok).length, неверных:L.filter(r=>r.bad.length).length});
const part=(hold,trap)=>SET.filter(x=>!x.trap===!trap&&!x.hold===!hold);
module.exports={talk, run, SET, stat, part};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const hold=process.argv.includes('--hold');
  const o=await run(part(false,false)); console.log('рабочая',JSON.stringify(stat(o))); const t=await run(part(false,true)); console.log('ловушки (открытые)',JSON.stringify(stat(t)));
  if(process.argv.includes('-v')) for(const r of o.concat(t)) if(!r.ok) console.log(r.x.id,r.x.t,'ш'+(r.x.k+1),r.x.q.slice(-1)[0],'→',r.R[r.R.length-1].text.slice(0,150),r.miss.concat(r.bad).join(' & '));
  if(hold){ console.log('отложенная',JSON.stringify(stat(await run(part(true,false))))); console.log('ловушки (отложенные)',JSON.stringify(stat(await run(part(true,true))))); }
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  /* Цель — отложенная с первого прогона ≥ 60 % (вышло 82/100; после сужения ответов по всем вариантам — 77), ловушки ≥ 96 %, неверных 0.
     Обе половины писал автор кода: на чужих формулировках будет ниже. Пороги — сторож от отката */
  test('условия и границы: рабочая ≥ 92 %, отложенная ≥ 75 %, неверных нет; вердикты на ловушках прежние, на «если без факта» слой молчит',async()=>{
    const s=stat(await run(part(false,false))), h=stat(await run(part(true,false))), tr=(await run(part(false,true))).concat(await run(part(true,true)));
    assert.ok(s.верно>=Math.floor(s.разговоров*0.92),'рабочая '+s.верно+'/'+s.разговоров); assert.ok(h.верно>=Math.floor(h.разговоров*0.75),'отложенная '+h.верно+'/'+h.разговоров);
    assert.equal(s.неверных,0); assert.equal(h.неверных,0); assert.ok(stat(tr).верно>=Math.floor(tr.length*0.96),'ловушки '+stat(tr).верно+'/'+tr.length); });
  test('ответ про условие — про то, о чём спросили',async()=>{ const last=async(t,k,...q)=>{ const R=await talk({t,k,q}); return R[R.length-1].text; };
    assert.match(await last('dng5v9',5,'что невидимо','а снаружи конуса вся видна?'),/^Нет, не обязательно вся/);
    assert.match(await last('dng1v1',1,'где высота','а без линии связи?'),/^Нет/); assert.doesNotMatch(await last('dng1v9',1,'зачем эта высота','а без нее никак'),/^Да, только по линии связи/);
    assert.match(await last('fig',4,'сколько откладывать','обе вершины сразу?'),/^Да, откладывают в обе/); assert.doesNotMatch(await last('perp',1,'где точки','всегда прямой угол?'),/горизонтально-проецирующая/);
    assert.match(await last('dng5v5',2,'что дают точки на основании','одной хватит?'),/^Нет, нужны обе точки/); });
}
