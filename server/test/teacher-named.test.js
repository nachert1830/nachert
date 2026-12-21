/* Поимённый вид группы и сообщения студент ↔ преподаватель (server/lib/teacher: index.js, named.js).
   Согласие и отзыв, чужие группы, студенты без согласия, сообщения только в своей группе, лимиты, режим РК, журнал, флаг.
   Только синтетика: тестовые аккаунты и сгенерированные события lab. Сеть — заглушка, платных вызовов нет. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const TEACH=require('../lib/teacher'), NAMED=require('../lib/teacher/named');
const ON={panel:true,ctrl:true,k:5};
const lidOf=i=>('s'+String(i).padStart(3,'0')+'abcdefghijkl').slice(0,16);
const DAY=864e5, EV=Date.parse('2026-10-20T10:00:00Z');

async function setup(teacher){ const c=club({cfg:Object.assign({openSignup:true},teacher===undefined?{}:{teacher})}); await c.owner(); return c; }
const me=async(c,who)=>(await c.call('GET','/api/me',undefined,{as:who})).data.user.id;
async function mkTeacher(c,who){ await c.yandex({id:'77'+Array.from(who,ch=>ch.charCodeAt(0)).join(''),first_name:'Преподаватель'},{who});
  const id=await me(c,who); assert.equal((await c.call('POST','/api/admin/teacher/role',{id},{as:'owner'})).status,200); return id; }
async function mkGroup(c,who,name){ const r=await c.call('POST','/api/teacher/groups',{name},{as:who}); assert.equal(r.status,200,JSON.stringify(r.data)); return r.data.group; }
/* студент вступает; named — отдельная галочка поимённого вида */
async function student(c,i,code,named){ const who='st'+i; await c.yandex({id:'55'+i,first_name:'Студент'+i},{who});
  if(code){ const pv=await c.call('GET','/api/group/preview?code='+code,undefined,{as:who}); assert.equal(pv.status,200);
    const r=await c.call('POST','/api/group/join',{code,consent:true,cv:pv.data.cv,lid:lidOf(i),named:!!named,nv:named?pv.data.nv:undefined},{as:who}); assert.equal(r.status,200,JSON.stringify(r.data)); }
  return who; }
const roster=(c,who,gid)=>c.call('GET','/api/teacher/roster?gid='+gid,undefined,{as:who});
const card=(c,who,gid,uid)=>c.call('GET','/api/teacher/student?gid='+gid+'&uid='+encodeURIComponent(uid),undefined,{as:who});
const names=r=>r.data.students.map(s=>s.name).sort();

test('поимённый вид: только с отдельным согласием; отзыв — сразу исчезает, в агрегатах остаётся',async()=>{
  const c=await setup(ON); await mkTeacher(c,'tch'); const g=await mkGroup(c,'tch','ИУ7-11Б');
  const pv=(await c.call('GET','/api/group/preview?code='+g.code,undefined,{as:'tch'})).data;
  assert.ok(pv.namedSees.length>=3&&pv.nv===TEACH.NAMED_VER&&pv.namedOff&&pv.msgNote,'тексты согласия на поимённый вид');
  await c.yandex({id:'559',first_name:'Студент9'},{who:'st9'});
  assert.equal((await c.call('POST','/api/group/join',{code:g.code,consent:true,cv:pv.cv,named:true,nv:'старая'},{as:'st9'})).status,400,'старая версия текста — отказ');
  for(let i=1;i<=6;i++) await student(c,i,g.code,i<=3);
  const ids={}; for(let i=1;i<=6;i++) ids[i]=await me(c,'st'+i);
  let r=await roster(c,'tch',g.gid); assert.equal(r.status,200); assert.deepEqual(names(r),['Студент1','Студент2','Студент3']); assert.equal(r.data.others,'<5');
  assert.equal((await card(c,'tch',g.gid,ids[4])).status,403,'без согласия — карточки нет');
  assert.equal((await card(c,'tch',g.gid,ids[1])).status,200);
  /* отзыв в кабинете: сразу пропал из таблицы и карточки; в группе (агрегатах) остался */
  assert.equal((await c.call('POST','/api/group/named',{on:false},{as:'st2'})).status,200);
  r=await roster(c,'tch',g.gid); assert.deepEqual(names(r),['Студент1','Студент3']);
  assert.equal((await card(c,'tch',g.gid,ids[2])).status,403);
  const gm=(await c.call('GET','/api/group/me',undefined,{as:'st2'})).data; assert.ok(gm.group); assert.equal(gm.group.named,null);
  const tm=(await c.call('GET','/api/teacher/me',undefined,{as:'tch'})).data.groups[0]; assert.equal(tm.members,6,'в числах группы все шестеро'); assert.equal(tm.named,2);
  /* согласие из кабинета: без текущей версии — отказ; с ней — появляется */
  assert.equal((await c.call('POST','/api/group/named',{on:true},{as:'st4'})).status,400);
  assert.equal((await c.call('POST','/api/group/named',{on:true,nv:TEACH.NAMED_VER},{as:'st4'})).status,200);
  assert.deepEqual(names(await roster(c,'tch',g.gid)),['Студент1','Студент3','Студент4']);
  /* повторное вступление без галочки снимает согласие */
  await c.call('POST','/api/group/join',{code:g.code,consent:true,cv:pv.cv,lid:lidOf(4)},{as:'st4'});
  assert.deepEqual(names(await roster(c,'tch',g.gid)),['Студент1','Студент3']);
  /* вне группы — нечего включать */
  await c.yandex({id:'5510',first_name:'Студент10'},{who:'st10'}); assert.equal((await c.call('POST','/api/group/named',{on:true,nv:TEACH.NAMED_VER},{as:'st10'})).status,404);
  const log=(await c.call('GET','/api/admin/teacher/log?days=2',undefined,{as:'owner'})).data.log;
  assert.equal(log.filter(x=>x.what==='named_on'&&x.role==='student').length,4,'1–3 при вступлении, 4-й — в кабинете');
  assert.equal(log.filter(x=>x.what==='named_off').length,2,'2-й в кабинете, 4-й — вступив заново без галочки');
  assert.ok(log.some(x=>x.what==='named_off'&&x.who===ids[2]&&x.name===''),'у студента в журнале нет имени');
});

test('таблица и карточка: статус, шаг, подсказки, «дай ответ», активность; без текстов; фильтры',async()=>{
  const c=await setup(ON); await mkTeacher(c,'tch'); const g=await mkGroup(c,'tch','РК6');
  c.clock.t=EV-DAY; await student(c,1,g.code,true); await student(c,2,g.code,true); const u1=await me(c,'st1');
  const L=lidOf(1), put=x=>c.store.put('lab',Object.assign({id:'e'+Math.random(),lid:L},x));
  await put({ts:EV-5*DAY,e:'dzs',d:'ng1',n:3,m:'try'});   /* до вступления — не видно */
  await put({ts:EV,e:'dzs',d:'ng1',n:3,m:'try'});
  for(let k=0;k<3;k++) await put({ts:EV+k*60e3,e:'stp',t:'ng1:proj',sd:'a1',k,n:6,m:'dz',h:0});
  await put({ts:EV+5*60e3,e:'agint',t:'d:ng1:3',i:'give',st:'refuse',rid:'r1'});
  await put({ts:EV+6*60e3,e:'agint',t:'d:ng1:3',i:'hint',st:'socratic',rid:'r2'});
  await put({ts:EV+7*60e3,e:'dzchk',d:'ng2',n:4,ok:1});
  await put({ts:EV+8*60e3,e:'res',t:'perp',ok:0,h:1,sd:'b1'});
  await c.store.put('lab',{id:'x2',lid:lidOf(2),ts:EV,e:'agint',t:'rk3:perp:1',i:'hint',rid:'r3'});
  c.clock.t=EV+5*DAY;
  const r=await roster(c,'tch',g.gid); assert.equal(r.status,200); const s1=r.data.students.find(s=>s.uid===u1);
  assert.deepEqual(r.data.cols,['dz:ng1','dz:ng2','rk3']);
  const w=s1.works['dz:ng1']; assert.equal(w.st,'work'); assert.deepEqual([w.step.k,w.step.n],[3,6]); assert.equal(w.hints,2); assert.equal(w.give,1);
  assert.equal(s1.works['dz:ng2'].st,'ok','сверено ядром'); assert.equal(s1.works.rk3.st,'done');
  assert.equal(s1.stuckDays,4); assert.equal(s1.idleDays,4); assert.equal(s1.hints,2); assert.equal(s1.give,1);
  assert.ok(!JSON.stringify(r.data).includes(L),'lid в ответ не попадает');
  const k=await card(c,'tch',g.gid,u1); assert.equal(k.status,200);
  const ag=k.data.timeline.filter(x=>x.e==='agint'); assert.equal(ag.length,2); assert.deepEqual(ag.map(x=>x.i).sort(),['give','hint']);
  assert.ok(ag.every(x=>Object.keys(x).every(f=>['ts','e','w','i','st','give','out','t'].includes(f))),'у ответа Мармелада — только класс, стратегия и исход');
  assert.ok(!k.data.timeline.some(x=>x.ts<EV-DAY),'до вступления — пусто');
  assert.ok(k.data.curve.length>=5); const last=k.data.curve[k.data.curve.length-1]; assert.equal(last.ok,1); assert.equal(last.done,2); assert.equal(last.started,3);
  /* чистая функция: работа по событию */
  assert.equal(NAMED.workOf({e:'stp',t:'ig4:x',m:'dz'}),'dz:ig4'); assert.equal(NAMED.workOf({e:'stp',t:'rk2:fig',m:'sol'}),'rk2');
  assert.equal(NAMED.workOf({e:'agint',t:'rk3:perp:2'}),'rk3'); assert.equal(NAMED.workOf({e:'visit',pg:'rk3'}),null);
});

test('чужая группа и студенты без согласия: таблица, карточка, нити — 403',async()=>{
  const c=await setup(ON); await mkTeacher(c,'ta'); await mkTeacher(c,'tb'); const ga=await mkGroup(c,'ta','А'), gb=await mkGroup(c,'tb','Б');
  await student(c,1,ga.code,true); await student(c,2,gb.code,true); const u1=await me(c,'st1'), u2=await me(c,'st2');
  assert.equal((await roster(c,'tb',ga.gid)).status,403); assert.equal((await card(c,'tb',ga.gid,u1)).status,403);
  assert.equal((await card(c,'ta',ga.gid,u2)).status,403,'студент чужой группы через свою группу');
  for(const [m,p,b] of [['GET','/api/teacher/inbox?gid='+ga.gid],['GET','/api/teacher/thread?gid='+ga.gid+'&uid='+u1],['POST','/api/teacher/msg',{gid:ga.gid,uid:u1,text:'привет'}],['POST','/api/teacher/announce',{gid:ga.gid,text:'всем'}]])
    assert.equal((await c.call(m,p,b,{as:'tb'})).status,403,p);
  assert.equal((await c.call('POST','/api/teacher/msg',{gid:ga.gid,uid:u2,text:'привет'},{as:'ta'})).status,403,'в свою группу чужому студенту');
  assert.equal((await roster(c,'st1',ga.gid)).status,403,'студент — не преподаватель');
  assert.equal((await roster(c,'owner',gb.gid)).status,200,'админ видит любую группу');
});

test('сообщения: только своя группа, значок непрочитанного, объявления, лимиты, режим РК, журнал без текста',async()=>{
  const c=await setup(ON); await mkTeacher(c,'ta'); await mkTeacher(c,'tb'); const ga=await mkGroup(c,'ta','А'), gb=await mkGroup(c,'tb','Б');
  await student(c,1,ga.code,false); await student(c,2,ga.code,false); await student(c,3,null); const u1=await me(c,'st1'), u2=await me(c,'st2');
  const send=(w,text,ctx)=>c.call('POST','/api/group/msg',{text,ctx},{as:w});
  /* без согласия и без своего сообщения — преподаватель писать не может */
  assert.equal((await c.call('POST','/api/teacher/msg',{gid:ga.gid,uid:u1,text:'Как дела?'},{as:'ta'})).status,403);
  assert.equal((await send('st3','привет')).status,404,'вне группы писать некому');
  assert.equal((await send('st1','  ')).status,400);
  const s=await send('st1','Не понимаю шаг 3 в ДЗ №1',{kind:'dz',dz:'ng1',n:7,step:3,of:9,title:'ДЗ 1 <b>x</b>',page:'#/ng1/7',evil:'x'});
  assert.equal(s.status,200,JSON.stringify(s.data)); assert.deepEqual(s.data.msg.ctx,{kind:'dz',title:'ДЗ 1 bx/b',dz:'ng1',n:7,step:3,of:9,page:'#/ng1/7'});
  let tm=(await c.call('GET','/api/teacher/me',undefined,{as:'ta'})).data.groups[0]; assert.equal(tm.unread,1,'значок у преподавателя');
  const inb=(await c.call('GET','/api/teacher/inbox?gid='+ga.gid,undefined,{as:'ta'})).data; assert.equal(inb.threads.length,1); assert.equal(inb.threads[0].name,'Студент1'); assert.equal(inb.threads[0].unread,1); assert.equal(inb.threads[0].named,false);
  const th=(await c.call('GET','/api/teacher/thread?gid='+ga.gid+'&uid='+u1,undefined,{as:'ta'})).data; assert.equal(th.msgs[0].ctx.step,3);
  tm=(await c.call('GET','/api/teacher/me',undefined,{as:'ta'})).data.groups[0]; assert.equal(tm.unread,0,'прочитано');
  assert.equal((await c.call('GET','/api/teacher/thread?gid='+ga.gid+'&uid='+u2,undefined,{as:'ta'})).status,403,'не писал и без согласия');
  assert.equal((await c.call('POST','/api/teacher/msg',{gid:ga.gid,uid:u1,text:'Посмотри, куда проецируется точка B.'},{as:'ta'})).status,200);
  assert.equal((await c.call('POST','/api/teacher/announce',{gid:ga.gid,text:'РК3 в пятницу, ауд. 501'},{as:'ta'})).status,200);
  assert.equal((await c.call('GET','/api/group/me',undefined,{as:'st1'})).data.group.unread,2,'ответ и объявление');
  assert.equal((await c.call('GET','/api/group/me',undefined,{as:'st2'})).data.group.unread,1,'объявление — всей группе');
  const box=(await c.call('GET','/api/group/msgs',undefined,{as:'st1'})).data; assert.equal(box.msgs.length,2); assert.equal(box.ann[0].text,'РК3 в пятницу, ауд. 501'); assert.equal(box.ann[0].unread,true);
  assert.equal((await c.call('GET','/api/group/me',undefined,{as:'st1'})).data.group.unread,0,'открыл — прочитано');
  assert.equal((await c.call('GET','/api/group/msgs',undefined,{as:'st3'})).status,404);
  /* лимиты: подряд без ответа — не больше 5 */
  for(let i=0;i<5;i++){ c.clock.t+=3*60e3; assert.equal((await send('st1','вопрос '+i)).status,200,'№'+i); }
  c.clock.t+=11*60e3; const sp=await send('st1','ещё'); assert.equal(sp.status,429); assert.equal(sp.data.streak,true);
  await c.call('POST','/api/teacher/msg',{gid:ga.gid,uid:u1,text:'Отвечаю'},{as:'ta'}); assert.equal((await send('st1','спасибо')).status,200,'после ответа снова можно');
  /* частота: 5 за 10 минут */
  for(let i=0;i<4;i++) await send('st2','q'+i); assert.equal((await send('st2','q5')).status,200); assert.equal((await send('st2','q6')).status,429);
  /* режим РК: писать преподавателю нельзя вместе с ИИ */
  c.clock.t+=60*60e3; const start=c.clock.t+60e3; await c.call('POST','/api/teacher/ctrl',{gid:ga.gid,from:start,minutes:60},{as:'ta'}); c.clock.t=start+60e3;
  await c.call('POST','/api/teacher/msg',{gid:ga.gid,uid:u1,text:'ok'},{as:'ta'});
  const rk=await send('st1','подскажите'); assert.equal(rk.status,403); assert.equal(rk.data.ctrl,true); assert.match(rk.data.error,/контрольная/);
  assert.ok((await c.call('GET','/api/group/msgs',undefined,{as:'st1'})).data.ctrl,'окно знает о РК — кнопку прячет');
  c.clock.t=start+62*60e3; assert.equal((await send('st1','после РК')).status,200);
  /* журнал: каждое сообщение и поимённый просмотр; текста в журнале нет */
  const log=(await c.call('GET','/api/admin/teacher/log?days=2',undefined,{as:'owner'})).data.log, J=JSON.stringify(log);
  for(const w of ['msg_s','msg_t','announce','inbox','thread']) assert.ok(log.some(x=>x.what===w),w);
  assert.ok(log.some(x=>x.what==='thread'&&x.a.uid===u1&&x.role==='teacher'));
  assert.ok(!/понимаю|пятницу|проецируется/.test(J),'текстов сообщений в журнале нет');
  /* выход из группы удаляет нить; чужая группа не видит ничего */
  assert.equal((await c.call('GET','/api/teacher/inbox?gid='+gb.gid,undefined,{as:'tb'})).data.threads.length,0);
  await c.call('POST','/api/group/leave',{},{as:'st1'}); assert.equal((await c.store.query('ag_ix','tmsg|'+ga.gid+'|'+u1)).length,0);
  assert.equal((await c.call('GET','/api/teacher/inbox?gid='+ga.gid,undefined,{as:'ta'})).data.threads.some(x=>x.uid===u1),false);
});

test('выгрузка «мои данные» и удаление аккаунта: переписка входит и удаляется',async()=>{
  const c=await setup(ON); await mkTeacher(c,'ta'); const g=await mkGroup(c,'ta','А'); await student(c,1,g.code,true); const u1=await me(c,'st1');
  await c.call('POST','/api/group/msg',{text:'вопрос'},{as:'st1'});
  const ex=(await c.call('GET','/api/me/export',undefined,{as:'st1'})).data.teacherGroup; assert.equal(ex.group,'А'); assert.ok(ex.namedConsent); assert.equal(ex.messages[0].text,'вопрос');
  assert.equal((await c.call('POST','/api/me/delete',{confirm:'УДАЛИТЬ'},{as:'st1'})).status,200);
  assert.equal((await c.store.query('ag_ix','tmsg|'+g.gid+'|'+u1)).length,0); assert.equal(await c.store.get('ag_ix',{h:'tmth|'+g.gid,r:u1}),null);
});

test('агрегаты: вычитание поимённых не выдаёт студента без согласия',async()=>{
  const now=Date.parse('2026-10-27T10:00:00Z'), mem=[1,2,3,4,5,6].map(i=>({uid:'u'+i,lids:[lidOf(i)],at:now-30*DAY}));
  const rows=[1,2,3,4,5,6].map(i=>({lid:lidOf(i),ts:EV,e:'res',t:'x',ok:i===6?0:1}));
  const t=(named)=>TEACH.aggregate(rows,mem,{now,named:new Set(named)}).topics[0].correct;
  assert.equal(t([]).hidden,undefined,'никто не поимённо — как раньше (6 ≥ 5)');
  assert.equal(t(['u1','u2','u3','u4','u5']).hidden,true,'5 поимённых + 1 — ячейка скрыта: иначе 6-й = сумма − известные');
  assert.equal(t(['u1']).hidden,undefined,'без согласия 5 ≥ 5 — видно');
  assert.equal(t(['u1','u2','u3','u4','u5','u6']).hidden,undefined,'все поимённо — нового ячейка не выдаёт');
});

test('флаг выключен: новые маршруты 404 как несуществующий',async()=>{
  const off=await setup(undefined); const strip=r=>({status:r.status,data:r.data});
  const none=strip(await off.call('GET','/api/nonexistent-route',undefined,{as:'owner'}));
  for(const [m,p] of [['GET','/api/teacher/roster?gid=g123456'],['GET','/api/teacher/student?gid=g123456&uid=x'],['GET','/api/teacher/inbox?gid=g123456'],['GET','/api/teacher/thread?gid=g123456&uid=x'],
    ['POST','/api/teacher/msg'],['POST','/api/teacher/announce'],['POST','/api/group/named'],['POST','/api/group/msg'],['GET','/api/group/msgs']])
    assert.deepEqual(strip(await off.call(m,p,m==='POST'?{}:undefined,{as:'owner'})),none,p);
  assert.equal((await off.call('GET','/api/me/export',undefined,{as:'owner'})).data.teacherGroup,undefined);
});
