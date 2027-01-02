/* «Поиск прокола» (server/lib/agent/fp/where.js): ошибка, которой нет в списке, всё равно находится — по месту на листе */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const J=require('../lib/agent/fp'), W=require('../lib/agent/fp/where'), B=require('../lib/agent/fp/book');
const each=f=>{ for(const dz in W.MAP) for(const t in W.MAP[dz]) for(let n=1;n<=30;n++) if(J.tasksOf(dz,n).includes(t)) f(dz,t,n,J.task(dz,t,n)); };
/* студент честно отвечает: проверка не сходится, если его ошибка из тех, что она ловит; общая — если сломано одно из её мест */
function run(dz,t,n,bad){ const ans=[]; for(let i=0;i<12;i++){ const r=W.walk(dz,t,n,ans); assert.ok(r,dz+' '+t+' '+n); if(r.kind!=='check') return {r,ans}; const x=W.list(dz,t).find(y=>y.id===r.id); ans.push([r.id,bad===x.id||x.over&&x.over.includes(bad)?0:1]); } assert.fail('не кончается'); }

test('у каждой известной ошибки ДЗ 1, 2, 3, 5 есть ровно одно место, и тема у места настоящая',()=>{ each((dz,t,n,T)=>{ const L=W.list(dz,t);
  for(const x of L){ assert.ok(B.known(x.topic),dz+t+x.id); (x.at||[]).forEach(c=>assert.ok(T.errs[c],dz+' '+t+' '+x.id+' '+c)); (x.over||[]).forEach(id=>assert.ok(L.some(y=>y.id===id))); }
  for(const c in T.errs) assert.equal(L.filter(x=>!x.over&&W.catches(T,x).includes(c)).length,1,dz+' '+t+' '+c); });
  for(const dz in W.MAP) for(const t in J.SETS[dz].TASKS) assert.ok(W.has(dz,t),dz+' '+t); assert.equal(W.has('ng4','a11'),false); assert.equal(W.walk('ng3','constructor',1,[]),null); });

test('сломано любое место — путь приводит к нему; всё цело — так и сказано; касаний немного',()=>{ let max=0;
  each((dz,t,n)=>{ const v=J.SETS[dz].given(n); for(const x of W.list(dz,t).filter(x=>!x.over&&!(x.no&&x.no(v)))){ const {r,ans}=run(dz,t,n,x.id); assert.equal(r.kind,'place'); assert.equal(r.id,x.id,dz+' '+t+' '+n); assert.equal(r.step,x.k); max=Math.max(max,ans.length); }
    const ok=run(dz,t,n,null); assert.equal(ok.r.kind,'clear'); max=Math.max(max,ok.ans.length); });
  assert.ok(max<=6,String(max)); });

test('в текстах нет чисел ответа и пустых подстановок; «не знаю» — тоже место',()=>{ each((dz,t,n)=>{ const ans=[]; for(let i=0;i<12;i++){ const r=W.walk(dz,t,n,ans); if(r.kind!=='check') break; assert.doesNotMatch(r.text+r.how,/[{}]|undefined|\d+,\d/); ans.push([r.id,1]); } });
  const a=W.walk('ng3','c',5,[['d',-1]]); assert.equal(a.kind,'place'); assert.equal(a.hazy,true); });

test('ДЗ 3а: «три точки на одной прямой» — общая проверка: верный вид проходит всегда, чужая ось и чужие расстояния — нет',()=>{ const S=J.SETS.ng3, T=S.TASKS.a;
  const off=p=>{ const [a,b,c]=['A','B','C'].map(k=>p[k]), L=Math.max(Math.hypot(b[0]-a[0],b[1]-a[1]),Math.hypot(c[0]-b[0],c[1]-b[1]),Math.hypot(c[0]-a[0],c[1]-a[1])); return Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/L; };
  for(let n=1;n<=30;n++){ const v=S.given(n); assert.ok(off(T.run(v).view.p)<1e-6); for(const c of ['ax-front','ax-par','dist-y']) assert.ok(off(T.run(v,new Set([c])).view.p)>1.5,n+' '+c); } });

test('подделанный путь не проходит',()=>{ for(const a of [[['h',0]],[['line',2]],[['line',1],['d',1]],[['line',0],['d',0],['ax',1]],['x'],'line',[[]],Array(20).fill(['line',1])]) assert.equal(W.walk('ng3','a',5,a),null,JSON.stringify(a)); });

test('маршруты: прокол → пробел; «подвинуть точку» — мимо в пробелы один раз, чужой день не принят',async()=>{
  const R=require('../lib/agent/route'), {serve}=require('./agent-e2e-harness'), {memoryStore}=require('../lib/store/memory'), F=require('../lib/agent/fp/self');
  const store=memoryStore(), H=await serve({store, cfg:{agent:Object.assign(R.fromEnv({AGENT_V2:'1',AGENT_SHARE:'100',AGENT_HOLD:'0'}),{perHour:1e6,perDay:1e6})}});
  try{ const [s,o]=await H.enroll(2), P=(b,w)=>H.http(w||s,'POST','/api/agent/fp',b), me=async w=>(await H.http(w||s,'GET','/api/agent/fp')).data.items, q={dz:'ng3',task:'a',n:5};
    const a=(await P({a:'where',...q})).data; assert.equal(a.kind,'check'); assert.equal(a.id,'line'); assert.equal((await P({a:'yes',via:'where',...q,ans:[]})).status,400,'место не найдено'); assert.equal((await P({a:'where',...q,ans:[['h',0]]})).status,400);
    const ans=[['line',1],['s',0]], b=(await P({a:'where',...q,ans})).data; assert.deepEqual([b.kind,b.step,b.topic],['place',4,'rasst-zameny']); assert.deepEqual(await me(),[],'пока только спросили');
    const y=(await P({a:'yes',via:'where',...q,ans,sure:true})).data; assert.equal(y.step,4); assert.ok(y.fix&&y.title); assert.deepEqual((await me()).map(x=>[x.id,x.sure]),[['rasst-zameny',true]]);
    const k=(await P({a:'self',dz:'ng3',n:5},o)).data; assert.equal(k.items.length,3); assert.ok(!/answer|why|topic/.test(JSON.stringify(k.items))); const pl=F.plan('ng3',5,o.uid+'|'+k.d), bad=pl.map(x=>x.options.find(z=>z.id!==x.answer).id);
    const r=(await P({a:'selfck',dz:'ng3',n:5,d:k.d,ans:bad},o)).data; assert.deepEqual(r.right,[false,false,false]); const row=async()=>(await store.get('ag_ix',{h:'fp|'+o.uid,r:'0'})).topics, t1=JSON.stringify(await row()); assert.deepEqual(Object.keys(await row()).sort(),[...new Set(pl.map(x=>x.topic))].sort());
    await P({a:'selfck',dz:'ng3',n:5,d:k.d,ans:bad},o); assert.equal(JSON.stringify(await row()),t1,'повтор ничего не добавил'); assert.equal((await P({a:'selfck',dz:'ng3',n:5,d:k.d-3,ans:bad},o)).status,409); assert.equal((await P({a:'selfck',dz:'ng3',n:5,d:'x',ans:bad},o)).status,409);
    assert.deepEqual((await P({a:'self',dz:'ng4',n:5},o)).data.items,[]); assert.equal((await P({a:'tasks',dz:'ng4',n:5},o)).data.self,false); }finally{ await H.close(); } });

test('маршрут «Найди ошибку»: до верного ответа виден только ход решения',async()=>{
  const R=require('../lib/agent/route'), {serve}=require('./agent-e2e-harness'), {memoryStore}=require('../lib/store/memory'), FD=require('../lib/agent/fp/find');
  const store=memoryStore(), H=await serve({store, cfg:{agent:Object.assign(R.fromEnv({AGENT_V2:'1',AGENT_SHARE:'100',AGENT_HOLD:'0'}),{perHour:1e6,perDay:1e6})}});
  try{ const [s]=await H.enroll(1), P=b=>H.http(s,'POST','/api/agent/fp',b), r=(await P({a:'find',dz:'ng3'})).data; assert.ok(r.steps.length>=3); assert.deepEqual(Object.keys(r).sort(),['ok','s','steps','title','topic']); assert.ok(r.steps.every(x=>Object.keys(x).sort().join()==='d,svg,t'));
    const w=FD.make(r.topic,r.s).wrong, bad=(await P({a:'findck',topic:r.topic,s:r.s,i:w?0:1})).data; assert.equal(bad.right,false); assert.deepEqual(Object.keys(bad).sort(),['half','ok','right']); const ok=(await P({a:'findck',topic:r.topic,s:r.s,i:w})).data; assert.ok(ok.right&&ok.why&&ok.rule);
    assert.deepEqual((await H.http(s,'GET','/api/agent/fp')).data.items,[],'упражнение не даёт пробелов'); for(const b of [{a:'find',dz:'ig3'},{a:'findck',topic:'constructor',s:1,i:0},{a:'findck',topic:r.topic,s:'x',i:0},{a:'findck',topic:r.topic,s:1,i:99}]) assert.equal((await P(b)).status,400,JSON.stringify(b));
    assert.equal((await P({a:'find',dz:'ng3',topic:'nat-vel'})).data.topic,'nat-vel'); }finally{ await H.close(); } });

test('контрольный замер: ответ сошёлся, а построение неверно — просим одно место, верный лист проходит',()=>{ const J=require('../lib/agent/fp'), S=J.SETS.ng3; let asked=0, n=0;
  const go=(t,v,m)=>{ const x={}; J.fields('ng3',t).forEach(f=>{ x[f.id]=m[f.id]; }); const seen=[]; for(let i=0;i<5;i++){ const r=J.judge({dz:'ng3',task:t,given:v,values:x}); if(r.kind!=='ask') return Object.assign(r,{seen}); seen.push(r.text); x[r.field.id]=m[r.field.id]; } return {kind:'loop',seen}; };
  for(let k=1;k<=30;k++) for(const t in S.TASKS){ const v=S.given(k), r=go(t,v,S.TASKS[t].run(v).m); n++; assert.equal(r.kind,'ok','вариант '+k+' '+t); assert.ok(r.seen.length<=1); if(r.seen.length){ asked++; assert.match(r.seen[0],/^Ответ сошёлся\./); } }
  assert.ok(asked>0&&asked<n*.4,asked+' из '+n);
  const v=S.given(6), b=go('d',v,S.TASKS.d.run(v,new Set(['n-edge'])).m); assert.match(b.seen[0],/^Ответ сошёлся\./); assert.notEqual(b.kind,'ok','перпендикуляр к ребру виден по второму замеру'); const last=J.judge({dz:'ng3',task:'d',given:v,values:{phi:S.TASKS.d.run(v).m.phi},last:true}); assert.equal(last.kind,'ok','больше мерить нечем — не настаиваем'); });
