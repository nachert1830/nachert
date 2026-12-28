/* Вопросы о ходе работы (live/coach.js): план, что сделано, что получится, с чего начать, главное, защита, РК, запомнить, проще, спасибо.
   data/agent-coachask.json: ask — [задача, шаг с 1, реплика, вид, прежняя реплика?], traps — похожие реплики других видов (модуль обязан молчать). */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const CO=require('../lib/agent/ask/live/coach'), S=require('../lib/agent/sites'), TU=require('../lib/rk3/tutor'), GEN=require('../lib/rk3/gen');
const D=require('./data/agent-coachask.json');
const taskOf=(t,seed)=>S.isSite(t)?S.taskOf({id:t}):TU.taskOf({id:t,seed:seed||1});

test('реплики своего вида распознаны', ()=>{ let ok=0;
  for(const [t,k,q,kind,prev] of D.ask){ const C=taskOf(t), last=prev&&CO.match(prev,C,k-1,{}); const r=CO.match(q,C,k-1,{last:last&&last.kind});
    if(r&&(r.kind===kind||kind==='simple'&&r.kind==='simple2')) ok++; }
  assert.ok(ok>=D.ask.length-3,ok+' из '+D.ask.length); });

test('похожие реплики других видов не перехвачены', ()=>{
  for(const [t,k,q] of D.traps){ const C=taskOf(t); for(const last of [null,'simple']){ const r=CO.match(q,C,k-1,{last}); assert.equal(r,null,t+' ш'+k+' «'+q+'» → '+(r&&r.kind)); } } });

const ASK={plan:'расскажи план задачи', done:'что уже сделано', result:'что я получу на этом шаге', start:'с чего начать', key:'что самое важное', defense:'что спросят на защите',
  scope:'это будет на рк', memo:'как запомнить', simple:'объясни проще', simple2:'все равно не понял', thanks:'спасибо'};
const pairs=s=>[['(',')'],['«','»']].every(([a,b])=>s.split(a).length===s.split(b).length);
const tasks=()=>S.list().filter(x=>x.covered).map(x=>x.t).concat(GEN.TOPICS.map(t=>t.id));

test('все задачи и все шаги: без пустот, обрывков и чужих шагов', ()=>{ const bad=[], long={}; let n=0;
  for(const t of tasks()){ const site=S.isSite(t), seeds=site?[1]:[1,7,23];
    for(const seed of seeds){ const C=taskOf(t,seed); if(!C) continue;
      for(let k=0;k<C.q.steps.length;k++){ if(site&&!S.stepOk(t,k)) continue;
        for(const kind of Object.keys(ASK)){ n++; const r=CO.match(ASK[kind],C,k,{last:kind==='simple2'?'simple':null}), at=t+'/'+seed+' ш'+(k+1)+' '+kind+': ';
          if(!r){ bad.push(at+'нет ответа'); continue; } const a=r.text;
          if(!a||/undefined|NaN|\[object|«\s*»|:\s*[.;]|—\s*[.;]| {2}/.test(a)) bad.push(at+'пустота · '+a);
          if(!pairs(a.replace(/(^| )[123]\) /g,' '))) bad.push(at+'скобки · '+a);
          if(!/[.!?»)]$/.test(a)) bad.push(at+'обрыв · '+a);
          if(a.length>(kind==='plan'||kind==='done'?480:470)) long[kind]=(long[kind]||[]).concat(at+a.length);
          const nums=[]; a.replace(/(?:^|[^а-яa-z])(?:ш|шаге?|шагу|шага)\s*(\d+)(?:–(\d+))?/g,(_,x,y)=>{ nums.push(+x); if(y) nums.push(+y); return _; });
          if(kind==='done'&&nums.some(x=>x>k+1)) bad.push(at+'будущий шаг · '+a);
          if((kind==='result'||kind==='start')&&nums.some(x=>x!==k+1)) bad.push(at+'чужой шаг · '+a);
          if(kind==='plan'){ if(!a.includes('на шаге '+(k+1)+' из')) bad.push(at+'где сейчас · '+a); if(C.q.steps.length>=3&&nums.length<4) bad.push(at+'этапы · '+a); } } } } }
  assert.deepEqual(bad.slice(0,8),[],bad.length+' из '+n);
  assert.deepEqual(Object.fromEntries(Object.entries(long).map(([k,v])=>[k,v.slice(0,3)])),{}); });

const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function chat(t,k,qs){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='c'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(7e6+u),first_name:'Студент'},{who});
  const out=[]; for(const q of qs){ const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t,seed:1}, k:k-1, mode:'ask', text:q},{as:who}); assert.equal(r.status,200,t+' '+q+' → '+r.status); out.push(String(r.data.text||'')); } return out; }

test('в разговоре: каждый вид доходит до ответа, повтор «проще» — другим ходом', async()=>{
  for(const [t,k,q,kind,prev] of D.ask){ const C=taskOf(t), a=await chat(t,k,prev?[prev,q]:[q]), last=prev&&CO.match(prev,C,k-1,{}), want=CO.match(q,C,k-1,{last:last&&last.kind});
    if(kind==='defense'&&/^Давай\. /.test(a[a.length-1])) continue; /* «задай мне вопросы» — сразу опрос */
    if(want&&want.kind===kind) assert.equal(a[a.length-1],want.text,t+' ш'+k+' '+q); if(prev) assert.notEqual(a[0],a[1]); }
  const [a,b]=await chat('dng2v6',4,['объясни как пятикласснику','всё равно не понял']); assert.notEqual(a,b); assert.ok(!/[⟂∥∩≡]/.test(a+b),a+b);
  assert.match((await chat('dng2v6',4,['а что такое нормаль вообще']))[0],/^Нормаль — прямая, (перпендикулярная|которая стоит под прямым углом)/); });
