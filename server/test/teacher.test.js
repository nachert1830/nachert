/* Панель преподавателя (server/lib/teacher): k-анонимность (k = 5), согласие, чужая группа, флаги, режим РК, журнал просмотров, CSV.
   Только синтетика: студенты — тестовые аккаунты, события lab — сгенерированы здесь. Сеть — заглушка, платных вызовов нет. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const TEACH=require('../lib/teacher'), RK3=require('../lib/rk3'), T=require('../lib/rk3/tutor'), TUTOR=require('../lib/tutor');
const ON={panel:true,ctrl:true,k:5};
const lidOf=i=>('s'+String(i).padStart(3,'0')+'abcdefghijkl').slice(0,16);
const DAY=864e5;
/* время: часы клуба стоят на субботе 17.10.2026; события — во вторник следующей недели (неделя с 19.10), панель — через неделю,
   когда эта неделя уже завершена (панель показывает только завершённые календарные недели) */
const EV=Date.parse('2026-10-20T10:00:00Z'), AFTER=Date.parse('2026-10-27T10:00:00Z'), W='2026-10-19';

const REPLY='Через точку A проводим горизонталь h. Её фронтальная проекция параллельна оси. Затем строим фронталь f.';
const net=async(url,o)=>/proxyapi\.ru/.test(url)?{status:200,json:{choices:[{message:{role:'assistant',content:REPLY},finish_reason:'stop'}],usage:{prompt_tokens:100,completion_tokens:30}}}:null;
async function setup(teacher,extra){ const cfg=Object.assign({openSignup:true},teacher===undefined?{}:{teacher},extra||{});
  const c=club({cfg,net,iam:'iam-token'}); await c.owner(); return c; }
const me=async(c,who)=>(await c.call('GET','/api/me',undefined,{as:who})).data.user.id;
async function mkTeacher(c,who){ await c.yandex({id:'77'+Array.from(who,ch=>ch.charCodeAt(0)).join(''),first_name:'Преподаватель'},{who});
  const id=await me(c,who); assert.equal((await c.call('POST','/api/admin/teacher/role',{id},{as:'owner'})).status,200); return id; }
async function mkGroup(c,who,name){ const r=await c.call('POST','/api/teacher/groups',{name},{as:who}); assert.equal(r.status,200,JSON.stringify(r.data)); return r.data.group; }
async function student(c,i,code,o){ o=o||{}; const who='st'+i; await c.yandex({id:'55'+i,first_name:'Студент'+i},{who});
  if(code){ const pv=await c.call('GET','/api/group/preview?code='+code,undefined,{as:who}); assert.equal(pv.status,200);
    const r=await c.call('POST','/api/group/join',{code,consent:o.consent!==false,cv:pv.data.cv,lid:lidOf(i)},{as:who}); if(o.consent!==false) assert.equal(r.status,200,JSON.stringify(r.data)); else assert.equal(r.status,400); }
  return who; }
/* сверки по теме: каждый студент — одна res на тему; ok по маске */
async function labRes(c,ids,t,ok){ for(const i of ids){ await c.store.put('lab',{id:'r'+t+i+Math.random(),lid:lidOf(i),ts:EV,e:'res',t,ok:ok?1:0,h:2,sd:'a1'}); } }
const panel=(c,who,gid,q)=>c.call('GET','/api/teacher/panel?gid='+gid+(q||''),undefined,{as:who});

test('k-анонимность: тема с 4 студентами скрыта, с 5 — видна',async()=>{
  const c=await setup(ON); await mkTeacher(c,'tch'); const g=await mkGroup(c,'tch','ИУ7-11Б');
  for(let i=1;i<=5;i++) await student(c,i,g.code);
  await labRes(c,[1,2,3,4],'ng1',true); await labRes(c,[1,2,3,4,5],'ng2',true); c.clock.t=AFTER;
  const p=(await panel(c,'tch',g.gid)).data, t1=p.topics.find(x=>x.topic==='ng1'), t2=p.topics.find(x=>x.topic==='ng2');
  assert.equal(t1.correct.hidden,true); assert.equal(t1.correct.why,'мало данных'); assert.equal(t1.students.hidden,true); assert.equal(t1.hints.hidden,true);
  assert.equal(t2.correct.hidden,undefined); assert.equal(t2.correct.n,5); assert.equal(t2.correct.v,1); assert.equal(t2.hints.v,2);
  assert.equal(p.members,5); assert.equal(p.week,W);
  /* чистая функция — граница 4/5 и для вопросов к ИИ */
  const now=AFTER, mem=[1,2,3,4,5].map(i=>({uid:'u'+i,lids:[lidOf(i)],at:now-30*DAY}));
  const q=(ids,i,st)=>ids.map(n=>({lid:lidOf(n),ts:EV,e:'agint',i,st}));
  const A=TEACH.aggregate(q([1,2,3,4],'give','refuse').concat(q([1,2,3,4,5],'hint')),mem,{now});
  assert.equal(A.ai.classes.find(x=>x.cls==='give').hidden,true); assert.equal(A.ai.classes.find(x=>x.cls==='hint').n,5);
  assert.equal(A.ai.giveShare.hidden,true); assert.equal(A.ai.refused.hidden,true);
  const B=TEACH.aggregate(q([1,2,3,4,5],'give','refuse').concat(q([1,2,3,4,5],'hint')),mem,{now});
  assert.equal(B.ai.giveShare.v,0.5); assert.equal(B.ai.refused.v,5); assert.equal(B.ai.refusedShare.v,1);
});

test('без согласия студент в агрегат не входит; вышел — тоже не входит',async()=>{
  const c=await setup(ON); await mkTeacher(c,'tch'); const g=await mkGroup(c,'tch','РК6-31Б');
  for(let i=1;i<=4;i++) await student(c,i,g.code);
  await student(c,5,g.code,{consent:false});   /* без согласия: 400, записи нет */
  await student(c,6,g.code); await labRes(c,[1,2,3,4,5,6],'ng3',true); c.clock.t=AFTER;
  let p=(await panel(c,'tch',g.gid)).data; assert.equal(p.members,5); assert.equal(p.topics.find(x=>x.topic==='ng3').correct.n,5,'пятый без согласия не считается');
  assert.equal((await c.call('POST','/api/group/leave',{},{as:'st6'})).status,200);
  assert.equal((await c.call('GET','/api/group/me',undefined,{as:'st6'})).data.group,null);
  p=(await panel(c,'tch',g.gid)).data; assert.equal(p.members,'<5','меньше 5 вступивших — «<5»'); assert.equal(p.changed,true);
  assert.equal(p.topics.length,0,'вышедший не считается: неделя после выхода скрыта целиком'); assert.equal(p.active.why,'состав группы изменился');
});

test('чужая группа → 403; студент и не-преподаватель — 403',async()=>{
  const c=await setup(ON); await mkTeacher(c,'ta'); await mkTeacher(c,'tb');
  const ga=await mkGroup(c,'ta','А'), gb=await mkGroup(c,'tb','Б');
  assert.equal((await panel(c,'ta',gb.gid)).status,403); assert.equal((await panel(c,'tb',ga.gid)).status,403);
  assert.equal((await c.call('GET','/api/teacher/export?gid='+gb.gid,undefined,{as:'ta'})).status,403);
  assert.equal((await panel(c,'ta','gnonexistent1')).status,403);
  await student(c,1,ga.code); assert.equal((await panel(c,'st1',ga.gid)).status,403);
  assert.equal((await c.call('POST','/api/teacher/groups',{name:'x'},{as:'st1'})).status,403);
  assert.equal((await c.call('POST','/api/teacher/ctrl',{gid:ga.gid,minutes:60},{as:'tb'})).status,403);
  assert.equal((await panel(c,'ta',ga.gid)).status,200); assert.equal((await panel(c,'owner',gb.gid)).status,200,'админ видит любую группу');
});

test('флаг выключен: маршруты 404 бит-в-бит как несуществующий, остальной API тот же',async()=>{
  const off=await setup(undefined), off2=await setup({panel:false,ctrl:true}), on=await setup(ON);
  const strip=r=>({status:r.status,data:r.data,headers:r.headers});
  const none=strip(await off.call('GET','/api/nonexistent-route',undefined,{as:'owner'}));
  for(const [m,p] of [['GET','/api/teacher/panel?gid=g123456'],['GET','/api/teacher/me'],['GET','/api/teacher/export?gid=g123456'],['POST','/api/teacher/ctrl'],['POST','/api/group/join'],['GET','/api/group/me'],['POST','/api/admin/teacher/role'],['GET','/api/admin/teacher/log']])
    for(const c of [off,off2]){ const r=strip(await c.call(m,p,m==='POST'?{}:undefined,{as:'owner'})); assert.deepEqual(r,Object.assign({},none,{}),p); }
  assert.equal((await on.call('GET','/api/teacher/me',undefined,{as:'owner'})).status,200);
  /* ctrl без panel не включается; panel без ctrl — нет маршрута режима РК */
  assert.deepEqual(TEACH.fromEnv({}),{panel:false,ctrl:false,k:5}); assert.equal(TEACH.fromEnv({TEACHER_CTRL:'1'}).ctrl,false);
  assert.deepEqual(TEACH.fromEnv({TEACHER_PANEL:'1',TEACHER_CTRL:'1'}),{panel:true,ctrl:true,k:5});
  const p1=await setup({panel:true,ctrl:false,k:5}); assert.equal((await p1.call('POST','/api/teacher/ctrl',{},{as:'owner'})).status,404);
  /* /api/me одинаков с выключенным флагом и без него */
  const a=(await off.call('GET','/api/me',undefined,{as:'owner'})).data, b=(await off2.call('GET','/api/me',undefined,{as:'owner'})).data;
  delete a.user.id; delete b.user.id; delete a.user.createdAt; delete b.user.createdAt; delete a.csrf; delete b.csrf; assert.deepEqual(a,b);
  assert.equal(require('../lib/config').fromEnv.length>=0,true);
});

test('TEACHER_CTRL: подсказка блокируется только в своей группе и только в окне; включение и выключение — в журнале',async()=>{
  const c=await setup(ON,{rk3:RK3.fromEnv({}),rk3tutor:T.fromEnv({PROXYAPI_KEY:'k',FOREIGN_AI:'on'}),tutor:TUTOR.fromEnv({PROXYAPI_KEY:'px-key',FOREIGN_AI:'on',TUTOR_CACHE:'off'})});
  await mkTeacher(c,'ta'); await mkTeacher(c,'tb'); const ga=await mkGroup(c,'ta','А'), gb=await mkGroup(c,'tb','Б');
  await student(c,1,ga.code); await student(c,2,gb.code); await student(c,3,null);
  for(const w of ['st1','st2','st3']) await c.call('POST','/api/me/profile',{ai:true},{as:w});
  const ask=w=>c.call('POST','/api/rk3/ask',{kind:'rk2',id:'fig',seed:5,k:1,q:'почему горизонталь?',consent:true},{as:w});
  const chat=w=>c.call('POST','/api/tutor/chat',{dz:'ig4',n:7,text:'почему горизонталь?'},{as:w});
  const before={a:await ask('st1'),c:await chat('st1')}; assert.notEqual(before.a.data&&before.a.data.ctrl,true); assert.notEqual(before.c.data&&before.c.data.ctrl,true);
  const start=c.clock.t+3600e3;
  const r=await c.call('POST','/api/teacher/ctrl',{gid:ga.gid,from:start,minutes:90},{as:'ta'}); assert.equal(r.status,200,JSON.stringify(r.data)); assert.equal(r.data.ctrl.active,false);
  assert.equal((await chat('st1')).status,200,'до начала окна — работает');
  c.clock.t=start+60e3;
  /* единый вход Мармелада (lib/marmelad.js) — тот же режим РК, что у прежних входов (AI_ROUTES) */
  const mm=(w,b)=>c.call('POST','/api/marmelad',b,{as:w});
  for(const res of [await ask('st1'),await chat('st1'),await mm('st1',{about:'dz',dz:'ig4',n:7,text:'почему горизонталь?'}),await mm('st1',{about:'rk2',kind:'rk2',id:'fig',seed:5,k:1,q:'почему?',consent:true})]){ assert.equal(res.status,403); assert.equal(res.data.ctrl,true); assert.match(res.data.error,/контрольная/); }
  for(const w of ['st2','st3']){ assert.notEqual((await ask(w)).data.ctrl,true,w+': чужая группа / без группы'); assert.equal((await chat(w)).status,200,w+': наставник ДЗ отвечает'); }
  assert.notEqual((await c.call('POST','/api/rk3/ask',{kind:'rk2',id:'fig',seed:5,k:1,q:'почему?'},{as:'guest'})).data.ctrl,true,'гость — без группы');
  assert.equal((await c.call('GET','/api/group/me',undefined,{as:'st1'})).data.group.ctrl.to,start+90*60e3);
  c.clock.t=start+91*60e3; assert.equal((await chat('st1')).status,200,'после окна — работает');
  await c.call('POST','/api/teacher/ctrl',{gid:ga.gid,minutes:30},{as:'ta'}); assert.equal((await chat('st1')).data.ctrl,true);
  assert.equal((await c.call('POST','/api/teacher/ctrl',{gid:ga.gid,off:true},{as:'ta'})).status,200); assert.equal((await chat('st1')).status,200,'выключено досрочно');
  const log=(await c.call('GET','/api/admin/teacher/log?days=3',undefined,{as:'owner'})).data.log;
  assert.equal(log.filter(x=>x.what==='ctrl_on'&&x.gid===ga.gid).length,2); assert.equal(log.filter(x=>x.what==='ctrl_off').length,1);
  assert.equal((await c.call('POST','/api/teacher/ctrl',{gid:ga.gid,minutes:5},{as:'ta'})).status,400);
});

test('журнал просмотров: кто, когда, что; видит только админ',async()=>{
  const c=await setup(ON); const tid=await mkTeacher(c,'tch'); const g=await mkGroup(c,'tch','Г');
  await panel(c,'tch',g.gid); await c.call('GET','/api/teacher/export?gid='+g.gid+'&week=2026-10-05',undefined,{as:'tch'});
  const L=(await c.call('GET','/api/admin/teacher/log',undefined,{as:'owner'})).data.log;
  const v=L.find(x=>x.what==='panel'), e=L.find(x=>x.what==='csv');
  assert.ok(v&&v.who===tid&&v.gid===g.gid&&v.ts===c.clock.t&&v.role==='teacher'); assert.ok(e&&e.a.week==='2026-10-05');
  assert.equal((await c.call('GET','/api/admin/teacher/log',undefined,{as:'tch'})).status,403);
});

test('CSV: агрегаты с тем же k ≥ 5; без lid, почты, имён и id',async()=>{
  const c=await setup(ON); await mkTeacher(c,'tch'); const g=await mkGroup(c,'tch','Д');
  for(let i=1;i<=6;i++) await student(c,i,g.code);
  await labRes(c,[1,2,3,4,5,6],'ng4',true); await labRes(c,[1,2],'ng5',false); c.clock.t=AFTER;
  for(const i of [1,2,3,4,5]) await c.store.put('lab',{id:'q'+i,lid:lidOf(i),ts:EV,e:'agint',i:'give',st:'refuse',rid:'x'+i});
  for(const i of [1,2,3,4,5,6]){ for(let k=0;k<3;k++) await c.store.put('lab',{id:'s'+i+k,lid:lidOf(i),ts:EV+k,e:'stp',t:'ng4',sd:'b'+i,k,n:6,m:'try',h:0}); }
  const r=await c.call('GET','/api/teacher/export?gid='+g.gid,undefined,{as:'tch'}); assert.equal(r.status,200); assert.match(r.headers['Content-Type'],/text\/csv/);
  const csv=r.raw.body; assert.match(csv,/ng4;доля верных сверок;1;6/); assert.match(csv,/ng5;доля верных сверок;мало данных;/);
  assert.match(csv,/ng4;доля брошенных решений;1;6/); assert.match(csv,/ng4 \/ шаг 3;бросили на шаге;6;6/);
  assert.match(csv,/дай ответ;ИИ отклонил;5;5/);
  for(let i=1;i<=6;i++){ assert.ok(!csv.includes(lidOf(i)),'lid'); assert.ok(!csv.includes('Студент'+i),'имя'); }
  const ids=[]; for(let i=1;i<=6;i++) ids.push(await me(c,'st'+i)); ids.forEach(id=>assert.ok(!csv.includes(id),'id аккаунта'));
  assert.ok(!/@/.test(csv),'почта'); assert.ok(!csv.includes('x1'),'id ответа');
  const p=JSON.stringify((await panel(c,'tch',g.gid)).data); for(let i=1;i<=6;i++){ assert.ok(!p.includes(lidOf(i))); assert.ok(!p.includes('Студент'+i)); } ids.forEach(id=>assert.ok(!p.includes(id)));
});

test('удаление аккаунта убирает членство; админ выдаёт код группы преподавателю',async()=>{
  const c=await setup(ON); const tid=await mkTeacher(c,'tch');
  const r=await c.call('POST','/api/admin/teacher/groups',{teacher:tid,name:'Е'},{as:'owner'}); assert.equal(r.status,200); assert.match(r.data.group.code,/^[A-Z2-9]{8}$/);
  const mine=(await c.call('GET','/api/teacher/me',undefined,{as:'tch'})).data; assert.equal(mine.groups.length,1); assert.equal(mine.groups[0].code,r.data.group.code);
  await student(c,1,r.data.group.code); const uid=await me(c,'st1');
  assert.ok(await c.store.get('ag_ix',{h:'tmu|'+uid,r:'0'}));
  assert.equal((await c.call('POST','/api/me/delete',{confirm:'УДАЛИТЬ'},{as:'st1'})).status,200);
  assert.equal(await c.store.get('ag_ix',{h:'tmu|'+uid,r:'0'}),null);
  assert.equal((await c.store.query('ag_ix','tgm|'+r.data.group.gid)).length,0);
});

test('разностная атака: вступление 6-го не меняет прошлые недели; выход — неделя скрыта; произвольного окна нет',async()=>{
  const c=await setup(ON); await mkTeacher(c,'tch'); const g=await mkGroup(c,'tch','Ж');
  for(let i=1;i<=5;i++) await student(c,i,g.code);
  await labRes(c,[1,2,3,4,5],'ng7',true);
  /* у будущего 6-го на том же устройстве (lid) есть события той же недели — до вступления */
  await c.store.put('lab',{id:'r6pre',lid:lidOf(6),ts:EV,e:'res',t:'ng7',ok:0,h:9,sd:'a1'});
  await c.store.put('lab',{id:'q6pre',lid:lidOf(6),ts:EV,e:'agint',i:'give',st:'answer'});
  c.clock.t=AFTER; const strip=p=>({active:p.active,topics:p.topics,ai:p.ai,weeks:p.weeks,cohort:p.cohort,week:p.week});
  const before=(await panel(c,'tch',g.gid)).data; assert.equal(before.topics.find(x=>x.topic==='ng7').correct.v,1);
  await student(c,6,g.code);   /* вступил 6-й, его прошлые события того же lid уже в базе */
  await c.store.put('lab',{id:'r6now',lid:lidOf(6),ts:AFTER+60e3,e:'res',t:'ng7',ok:0,h:9,sd:'a1'});   /* и решает в текущей неделе */
  const after=(await panel(c,'tch',g.gid)).data;
  assert.deepEqual(strip(after),strip(before),'исход 6-го не выдаётся разностью «до/после вступления»');
  /* произвольного окна нет: days игнорируется, текущая (незавершённая) неделя не показывается */
  for(const q of ['&days=7','&days=120','&week='+TEACH.weekOf(AFTER),'&week=2030-01-07']) assert.deepEqual(strip((await panel(c,'tch',g.gid,q)).data),strip(before),q);
  const csv1=(await c.call('GET','/api/teacher/export?gid='+g.gid,undefined,{as:'tch'})).raw.body;
  /* выход одного: неделя, уже показанная с ним, скрывается целиком — разность до/после выхода пуста */
  assert.equal((await c.call('POST','/api/group/leave',{},{as:'st5'})).status,200);
  const gone=(await panel(c,'tch',g.gid)).data; assert.equal(gone.changed,true); assert.equal(gone.topics.length,0); assert.equal(gone.ai.classes.length,0);
  assert.ok(gone.weeks.every(w=>w.week!==W||w.changed&&w.active.hidden&&w.checks.hidden&&w.correct.hidden&&w.aiAsks.hidden));
  const csv2=(await c.call('GET','/api/teacher/export?gid='+g.gid,undefined,{as:'tch'})).raw.body;
  assert.match(csv1,/ng7;доля верных сверок;1;5/); assert.ok(!/ng7/.test(csv2),'после выхода чисел недели нет');
  /* в записи о показе — только число, без id */
  const rec=await c.store.get('ag_ix',{h:'tgs|'+g.gid,r:W}); assert.deepEqual(Object.keys(rec).filter(x=>!['h','r','n','at'].includes(x)),[]); assert.equal(rec.n,5);
  /* чистая функция: та же атака без хранилища */
  const mem=n=>Array.from({length:n},(_,j)=>({uid:'u'+(j+1),lids:[lidOf(j+1)],at:j<5?EV-5*DAY:AFTER}));
  const rows=[1,2,3,4,5].map(i=>({lid:lidOf(i),ts:EV,e:'res',t:'x',ok:1})).concat([{lid:lidOf(6),ts:EV,e:'res',t:'x',ok:0}]);
  assert.deepEqual(TEACH.aggregate(rows,mem(5),{now:AFTER}).topics,TEACH.aggregate(rows,mem(6),{now:AFTER}).topics);
  assert.equal(TEACH.aggregate(rows,mem(4),{now:AFTER,rec:{[W]:5}}).changed,true);
});

test('TEACHER_CTRL: в окне закрыты все ИИ-маршруты (AI_ROUTES); вне окна, чужой группе и гостю — нет',async()=>{
  const c=await setup(ON,{rk3:RK3.fromEnv({}),rk3tutor:T.fromEnv({PROXYAPI_KEY:'k',FOREIGN_AI:'on'}),tutor:TUTOR.fromEnv({PROXYAPI_KEY:'px-key',FOREIGN_AI:'on',TUTOR_CACHE:'off'}),agent:{on:true}});
  await mkTeacher(c,'ta'); await mkTeacher(c,'tb'); const ga=await mkGroup(c,'ta','А'), gb=await mkGroup(c,'tb','Б');
  await student(c,1,ga.code); await student(c,2,gb.code); await student(c,3,null);
  const hit=(w,key)=>{ const [m,p]=key.split(' '); return c.call(m,p,{q:'почему?',text:'почему?'},{as:w}); };
  const ctrlOf=r=>!!(r&&r.data&&r.data.ctrl===true);
  assert.ok(TEACH.AI_ROUTES.length>=7);
  for(const key of TEACH.AI_ROUTES) assert.equal(ctrlOf(await hit('st1',key)),false,'до окна: '+key);
  const start=c.clock.t+3600e3; assert.equal((await c.call('POST','/api/teacher/ctrl',{gid:ga.gid,from:start,minutes:60},{as:'ta'})).status,200);
  c.clock.t=start+60e3;
  for(const key of TEACH.AI_ROUTES){ const r=await hit('st1',key); assert.equal(r.status,403,key); assert.equal(ctrlOf(r),true,key); }
  for(const w of ['st2','st3','guest']) for(const key of TEACH.AI_ROUTES) assert.equal(ctrlOf(await hit(w,key)),false,w+': '+key);
  c.clock.t=start+61*60e3;
  for(const key of TEACH.AI_ROUTES) assert.equal(ctrlOf(await hit('st1',key)),false,'после окна: '+key);
});

test('«сначала сам»: у группы включено сразу, меняет только её преподаватель; признак — в /api/agent/cfg',async()=>{
  const c=await setup(ON,{agent:require('../lib/agent/route').fromEnv({AGENT_V2:'1',AGENT_SHARE:'100',AGENT_HOLD:'0',AGENT_OUT:'1'})}); await mkTeacher(c,'tch'); await mkTeacher(c,'tch2'); const g=await mkGroup(c,'tch','ИУ7-12Б'); assert.equal(g.own,true);
  const inG=await student(c,1,g.code), out=await student(c,2);
  const set=(who,on)=>c.call('POST','/api/teacher/own',{gid:g.gid,on},{as:who}), own=async who=>{ const r=await c.call('GET','/api/agent/cfg',undefined,{as:who}); assert.equal(r.status,200); return r.data.own; };
  assert.equal(await own(inG),1); assert.equal(await own(out),undefined);
  assert.notEqual((await set('tch2',false)).status,200); assert.notEqual((await set(inG,false)).status,200); assert.equal((await set('tch','нет')).status,400);
  assert.equal(await own(inG),1); assert.deepEqual((await set('tch',false)).data,{ok:true,own:false}); assert.equal(await own(inG),undefined);
  assert.equal((await c.call('GET','/api/teacher/me',undefined,{as:'tch'})).data.groups[0].own,false);
  await set('tch',true); assert.equal((await c.call('POST','/api/group/leave',{},{as:inG})).status,200); assert.equal(await own(inG),undefined); });
