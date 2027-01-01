/* «Отпечаток ошибки» (lib/agent/fp): ядро ДЗ 3 против ответов сайта и независимого расчёта, судья, память пробелов, маршруты.
   Отчёт о качестве: node server/test/agent-fp.test.js --report */
'use strict';
const assert=require('node:assert/strict'), fs=require('fs'), path=require('path');
const J=require('../lib/agent/fp'), B=require('../lib/agent/fp/book'), N3=J.SETS.ng3, PK=require('../lib/tutor/pack');
const DAY=864e5, SECOND=path.join(__dirname,'../../tests/second/fp-ng3.json');
const num=s=>+s.replace(',','.');

/* имитация: шум линейки, судья просит замеры по одному */
function sim(rep){ let sd=7; const rnd=()=>{ sd=(sd*1103515245+12345)&0x7fffffff; return sd/0x7fffffff; }, gs=()=>Math.sqrt(-2*Math.log(rnd()+1e-9))*Math.cos(6.283185*rnd());
  const go=(t,v,m)=>{ const T=N3.TASKS[t], all={}, x={}; T.vals.forEach(f=>all[f.id]=Math.min(400,Math.max(0,m[f.id]+gs()*(f.unit==='°'?1.5:1)))); J.fields('ng3',t).forEach(f=>x[f.id]=all[f.id]);
    for(let i=0;i<5;i++){ const r=J.judge({dz:'ng3',task:t,given:v,values:x}); if(r.kind!=='ask') return Object.assign(r,{n:Object.keys(x).length}); x[r.field.id]=all[r.field.id]; } return {kind:'loop'}; };
  const R={right:0,rightN:0,hit:0,wrong:0,miss:0,idk:0,n:0,asked:0};
  for(const t in N3.TASKS){ const T=N3.TASKS[t]; for(let n=1;n<=30;n++){ const v=N3.given(n), ok=T.run(v).m; for(let r=0;r<rep*4;r++){ R.rightN++; if(go(t,v,ok).kind==='ok') R.right++; }
    for(const c in T.errs){ const m=T.run(v,new Set([c])).m; if(T.vals.every(f=>Math.abs(m[f.id]-ok[f.id])<(f.unit==='°'?2.25:1.5))) continue;   /* ошибка в этом варианте не меняет чисел */
      for(let r=0;r<rep;r++){ const a=go(t,v,m); R.n++; R.asked+=a.n; if(a.kind==='loop') R.loop=1; else if(a.kind==='guess') a.code===c?R.hit++:R.wrong++; else if(a.kind==='pick') a.options.some(o=>o.code===c)?R.hit++:R.idk++; else if(a.kind==='ok') R.miss++; else R.idk++; } } } }
  return R; }

if(process.argv.includes('--report')){ const R=sim(6), p=(a,b)=>(100*a/b).toFixed(1)+' %';
  console.log('верный лист принят',p(R.right,R.rightN),'| ошибка найдена (сразу или из двух версий)',p(R.hit,R.n),'| названа чужая',p(R.wrong,R.n),'| не узнал',p(R.idk,R.n),'| пропущена',p(R.miss,R.n),'| замеров',(R.asked/R.n).toFixed(1)); return; }

const test=require('node:test');
test('верный лист: числа ядра — те же, что в ответах ДЗ 3, во всех 30 вариантах',()=>{
  for(let n=1;n<=30;n++){ const v=N3.given(n), a=PK.variant('ng3',n).answer, T=N3.TASKS, near=(x,y,w)=>assert.ok(Math.abs(x-y)<=.06,'вариант '+n+' '+w+': '+x+' и '+y);
    near(T.a.run(v).m.H,num(/H = ([\d,]+)/.exec(a)[1]),'высота'); near(T.b.run(v).m.dih,num(/AB: ([\d,]+)/.exec(a)[1]),'угол граней'); near(T.d.run(v).m.phi,num(/φ = ([\d,]+)/.exec(a)[1]),'угол SA');
    const s=/AB = ([\d,]+), BC = ([\d,]+), CA = ([\d,]+)/.exec(a).slice(1).map(num), m=T.c.run(v).m; near(m.AB,s[0],'AB'); near(m.BC,s[1],'BC'); near(m.CA,s[2],'CA'); } });

test('независимый расчёт (tests/second/fp-ng3.json): верные числа и общие ошибки совпадают',{skip:!fs.existsSync(SECOND)},()=>{ const P=JSON.parse(fs.readFileSync(SECOND,'utf8')), V={a:['H','SA4','alpha'],b:['dih','CA5','SA5'],c:['AB','BC','CA'],d:['phi','AS0']};
  const M={a_parallel:'a ax-par @bc',a_y:'a s-y',a_flip:'a s-flip',a_vertex:'a to-A',a_vertical:'a link-h',a_z:'a to-axis',b_parallel:'b ax2-par',b_z:'b two-z',b_y:'b two-y',b_flip:'b s-flip',b_adjacent:'b adjacent',b_plan:'b plan',b_first:'b one-step',c_plan:'c r-proj',c_dz:'c r-dz',c_sum:'c r-sum',c_absolute:'c z-full @a',c_start:'c from-pt',c_side:'c side @a',c_along:'c along @a',d_plan:'d r-proj',d_dz:'d r-dz',d_absolute:'d z-full',d_start:'d from-pt',d_horizontal:'d pi1',d_axis:'d ax-ang'};
  for(const t in V) for(let n=1;n<=30;n++){ const m=N3.TASKS[t].run(N3.given(n)).m; for(const k of V[t]) assert.ok(Math.abs(m[k]-P.ok[n][k])<.01,n+' '+k); }
  for(const q in M){ const [t,...c]=M[q].split(' '); let same=0; for(let n=1;n<=30;n++){ const m=N3.TASKS[t].run(N3.given(n),new Set(c)).m; if(V[t].every(k=>Math.abs(Math.min(400,m[k])-Math.min(400,P.bad[q][n][k]))<.5)) same++; } assert.ok(same>=27,q+': совпало '+same+' из 30'); } });

test('ошибки описаны: шаг своей задачи, известная тема, без чисел ответа; числа конечны',()=>{ const from={a:[1,5],b:[6,10],c:[11,15],d:[16,21]}, KG=require('../lib/agent/kg');
  for(const t in N3.TASKS){ const T=N3.TASKS[t]; for(const c in T.errs){ const e=T.errs[c]; assert.ok(e.step>=from[t][0]&&e.step<=from[t][1],t+' '+c+' шаг'); assert.ok(B.known(e.topic),t+' '+c+' тема '+e.topic); assert.ok(e.did&&e.fix&&!/\d{2,}[,.]?\d*\s*(мм|°)/.test(e.did+e.fix.replace('90°','')),t+' '+c);
      if(e.kg) assert.ok(KG.node(e.kg),e.kg); for(let n=1;n<=30;n++) for(const k of T.vals) assert.ok(isFinite(T.run(N3.given(n),new Set([c])).m[k.id]),t+' '+c+' '+n+' '+k.id); } }
  for(const t in B.TOPICS) for(const k of B.TOPICS[t].kc) assert.ok(KG.node(k),k); });

test('судья: верный лист — «сошлось», ошибка узнаётся, чужая называется редко, чисел в ответе нет',()=>{ const R=sim(1); assert.ok(!R.loop); assert.ok(R.right/R.rightN>.96,'верный '+R.right/R.rightN); assert.ok(R.hit/R.n>.84,'найдена '+R.hit/R.n); assert.ok(R.wrong/R.n<.045,'чужая '+R.wrong/R.n);
  const v=N3.given(6), m=N3.TASKS.b.run(v,new Set(['two-z'])).m, r=J.judge({dz:'ng3',task:'b',variant:6,values:m}); assert.equal(r.kind,'guess'); assert.equal(r.code,'two-z'); assert.equal(r.topic,'vtoraya-zamena');
  assert.equal(J.judge({dz:'ng3',task:'b',variant:6,values:{}}).kind,'ask'); const no=J.judge({dz:'ng3',task:'b',variant:6,values:m,no:['two-z']}); assert.notEqual(no.code,'two-z'); assert.notEqual(no.kind,'ok','студент сказал «по-другому» — это не значит «сошлось»');
  for(const t in N3.TASKS) for(const c in N3.TASKS[t].errs){ const q=J.judge({dz:'ng3',task:t,variant:6,values:N3.TASKS[t].run(v,new Set([c])).m,last:true}), ok=N3.TASKS[t].run(v).m; const s=JSON.stringify(Object.assign({},q,{p:0})); for(const k in ok) assert.ok(!s.includes(ok[k].toFixed(1))&&!s.includes(ok[k].toFixed(1).replace('.',',')),t+' '+c+': число в ответе'); } });

test('«расскажи, как делал»: вопросы есть у каждой задачи и варианта, верный не отмечен, картинки заметно разные',()=>{ const K=require('../lib/agent/fp/look'); let pix=0;
  for(const t in N3.TASKS) for(let n=1;n<=30;n++){ const P=K.plan('ng3',t,n,'s1'), first=[]; assert.ok(P.Q.length>=(N3.TASKS[t].pix?2:3),t+n); P.Q.forEach((q,i)=>{ const o=K.question('ng3',t,n,'s1',i), s=JSON.stringify(o); assert.ok(o.options.length>=2); assert.equal(new Set(o.options.map(x=>x.id)).size,o.options.length); assert.ok(!/NaN|undefined|Infinity/.test(s),t+n);
        assert.ok(!/ok|null|err/.test(o.options.map(x=>x.id+(x.label||'')).join(' ').replace(/[а-яё]/gi,'').replace(/[0-9a-f]{8}/g,''))); first.push(q.L.findIndex(x=>!x.c)); if(q.kind==='pics'){ pix++; for(const a of q.L) for(const b of q.L) if(a!==b) assert.ok(Math.max(...a.s.map((x,j)=>Math.abs(x-b.s[j])))>=K.MIN); }
        for(const x of q.L){ const r=K.answer('ng3',t,n,'s1',i,x.id); if(x.c){ assert.equal(r.code,x.c); assert.ok(N3.TASKS[t].errs[x.c]); } else assert.equal(r.kind,i+1<P.Q.length?'next':'done'); } }); assert.equal(K.answer('ng3',t,n,'s2',0,P.Q[0].L[0].id),null,'чужой id'); }
  assert.ok(pix>=58,'картинки '+pix); });

test('пробелы: закрыт только двумя верными с первой попытки, вторая — не сразу; уверенная ошибка — первой',()=>{ const r={topics:{}}, t=1e12; B.gap(r,'nat-vel',{sure:false,t}); B.gap(r,'perp-plosk',{sure:true,t});
  assert.deepEqual(B.items(r,t).map(x=>x.id),['perp-plosk','nat-vel']); B.issue(r,'perp-plosk',{seed:5,t}); assert.equal(B.issue(r,'perp-plosk',{seed:9,t}),5,'та же задача, пока не решена');
  assert.equal(B.result(r,'perp-plosk',true,t).state,'work'); assert.equal(B.result(r,'perp-plosk',true,t),null,'без задачи ответа нет'); B.issue(r,'perp-plosk',{seed:6,t}); assert.equal(B.result(r,'perp-plosk',true,t+36e5).state,'work','через час — рано'); 
  B.issue(r,'perp-plosk',{seed:7,t}); assert.equal(B.result(r,'perp-plosk',true,t+DAY).state,'ok'); const it=B.items(r,t+DAY); assert.equal(it[it.length-1].id,'perp-plosk'); assert.equal(it[it.length-1].due,3);
  B.issue(r,'nat-vel',{seed:1,t}); assert.equal(B.result(r,'nat-vel',false,t).state,'gap'); assert.equal(B.result(r,'nat-vel',true,t).state,'gap','со второй попытки не засчитано'); });

test('маршруты: цепочка ошибка → тема → задача → пробел закрыт; чужая версия не принимается; забвение стирает',async()=>{
  const R=require('../lib/agent/route'), {serve}=require('./agent-e2e-harness'), {memoryStore}=require('../lib/store/memory'), TK=require('../lib/agent/fp/task');
  const store=memoryStore(), H=await serve({store, cfg:{agent:Object.assign(R.fromEnv({AGENT_V2:'1',AGENT_SHARE:'100',AGENT_HOLD:'0'}),{perHour:1e6,perDay:1e6})}});
  try{ const [s,o]=await H.enroll(2), P=(b,w)=>H.http(w||s,'POST','/api/agent/fp',b), q={dz:'ng3',task:'b',n:6}, m=N3.TASKS.b.run(N3.given(6),new Set(['two-z'])).m;
    assert.ok((await H.http(null,'POST','/api/agent/fp',{a:'start',...q})).status>=400,'без входа нельзя'); for(const b of [{...q,dz:'__proto__'},{...q,task:'constructor'},{...q,n:31},{a:'task',topic:'__proto__'},{a:'x',topic:'nat-vel'}]) assert.equal((await P(b)).status,400,JSON.stringify(b));
    const st=(await P({a:'start',...q})).data; assert.deepEqual(st.fields.map(f=>f.id),['dih']); const j=(await P({a:'judge',...q,values:m})).data; assert.equal(j.code,'two-z'); assert.equal(j.p,undefined); assert.equal(j.kg,undefined);
    assert.equal((await P({a:'yes',...q,values:m,code:'adjacent',sure:true})).status,400,'судья такого не говорил'); const y=(await P({a:'yes',...q,values:m,code:'two-z',sure:true})).data; assert.equal(y.topic,'vtoraya-zamena');
    const me=async w=>(await H.http(w||s,'GET','/api/agent/fp')).data.items; assert.deepEqual((await me()).map(x=>[x.id,x.state,x.sure]),[['vtoraya-zamena','gap',true]]); assert.deepEqual(await me(o),[],'у другого — своё');
    const solve=async()=>{ const k=(await P({a:'task',topic:y.topic})).data; assert.ok(k.svg&&k.options.length>1); assert.equal(k.seed,undefined,'зерно не отдаём: по нему можно посчитать ответ'); const row=await store.get('ag_ix',{h:'fp|'+s.uid,r:'0'}), seed=row.topics[y.topic].seed; return k.options.map(x=>x.id).find(id=>TK.check(y.topic,seed,id).ok); };
    let r=(await P({a:'pick',topic:y.topic,pick:await solve()})).data; assert.equal(r.right,true); assert.equal(r.state,'work'); assert.ok(r.text); assert.equal((await P({a:'pick',topic:y.topic,pick:'1'})).status,409);
    H.c.clock.t+=DAY; r=(await P({a:'pick',topic:y.topic,pick:await solve()})).data; assert.equal(r.state,'ok'); assert.equal((await me())[0].state,'ok');
    /* второй путь: без чисел */ const q2={dz:'ng3',task:'c',n:4}; let w=(await P({a:'ask',...q2,i:0},o)).data; const PL=require('../lib/agent/fp/look').plan('ng3','c',4,String(o.uid)); w=(await P({a:'tell',...q2,i:0,pick:PL.Q[0].L.find(x=>!x.c).id},o)).data; assert.equal(w.i,1); w=(await P({a:'tell',...q2,i:1,pick:PL.Q[1].L.find(x=>x.c==='r-proj').id},o)).data; assert.equal(w.code,'r-proj');
    w=(await P({a:'yes',via:'tell',...q2,code:'r-proj',sure:true},o)).data; assert.equal(w.topic,'radius-vrash'); assert.deepEqual((await me(o)).map(x=>x.id),['radius-vrash']); assert.equal((await P({a:'yes',via:'tell',...q2,code:'constructor'},o)).status,400);
    await require('../lib/agent/privacy').forget(store,String(s.uid),{now:H.c.clock.t}); assert.deepEqual(await me(),[]); }finally{ await H.close(); } });

test('проверка за 5 минут: одна попытка на тему, мимо и «не знаю» — пробел, закрытые темы не спрашиваем',()=>{ const B=require('../lib/agent/fp/book'), t=1e12, row={topics:{}}, all=Object.keys(B.TOPICS).filter(k=>!/^ig-/.test(k)), ig=B.quiz(row,t,'ig'); assert.ok(ig.length>=8&&ig.every(k=>/^ig-/.test(k)),'инженерная графика — свой список'); assert.deepEqual(B.quiz(row,t),all);
  B.issue(row,all[0],{seed:1}); assert.equal(B.once(row,all[0],false,t).state,'gap'); assert.equal(row.topics[all[0]].seed,undefined,'второй попытки нет'); B.issue(row,all[1],{seed:2}); assert.equal(B.once(row,all[1],true,t).state,'work');
  B.issue(row,all[0],{seed:3}); assert.equal(B.result(row,all[0],true,t+1).first,true,'следующая задача — снова с чистого листа');
  const I=B.items(row,t); assert.deepEqual(I.map(x=>x.id).sort(),[all[0],all[1]].sort()); B.issue(row,all[1],{seed:4}); B.once(row,all[1],true,t+B.DAY); assert.equal(B.quiz(row,t+B.DAY).includes(all[1]),false,'закрытую не спрашиваем'); assert.equal(B.quiz(row,t+30*B.DAY).length,all.length,'подошёл повтор — спрашиваем'); });

test('сводка без имён: версии, доля подтверждённых, пробелы по темам',()=>{ const B=require('../lib/agent/fp/book'), t=1e12, a={topics:{}}, b={topics:{}}; B.count(B.gap(a,'nat-vel',{sure:true,t}),'yes'); B.count(a,'no'); B.count(a,'constructor'); B.count(b,'ok');
  const s=B.summary([a,b],t); assert.equal(s.students,2); assert.equal(s.hit,.5); assert.equal(s.gaps,1); assert.equal(s.sure,1); assert.equal(s.topics['nat-vel'].gap,1); assert.equal(s.c.ok,1); assert.ok(!/fp\||u_/.test(JSON.stringify(s))); assert.equal(B.summary([],t).hit,null); });
