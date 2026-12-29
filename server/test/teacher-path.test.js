/* Путь преподавателя целиком (без браузера): роль → группа → приглашение → вступление → решения и вопросы → неделя → сводка,
   «что разобрать на семинаре», карточка, сообщение, режим РК, отчёт (CSV). Отказы и приватность нового блока. Только синтетика. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const {club}=require('./helpers');
const TEACH=require('../lib/teacher'), N=require('../lib/teacher/names'), P=require('../lib/tutor/pack');
const ON={panel:true,ctrl:true,k:5};
const DAY=864e5;
/* часы клуба — суббота 17.10.2026; события — вторник следующей недели, смотрим через неделю */
const EV=Date.parse('2026-10-20T10:00:00Z'), AFTER=Date.parse('2026-10-27T10:00:00Z'), W='2026-10-19';
const lidOf=i=>('p'+String(i).padStart(3,'0')+'abcdefghijkl').slice(0,16);

async function setup(){ const c=club({cfg:{openSignup:true,teacher:ON}}); await c.owner(); return c; }
const ok=r=>{ assert.equal(r.status,200,JSON.stringify(r.data)); return r.data; };
async function user(c,who,id,name){ await c.yandex({id:String(id),first_name:name},{who}); return ok(await c.call('GET','/api/me',undefined,{as:who})).user.id; }
async function teacher(c,who,id){ const uid=await user(c,who,id,'Преподаватель'); ok(await c.call('POST','/api/admin/teacher/role',{id:uid},{as:'owner'})); return uid; }
async function join(c,i,code,opt){ opt=opt||{}; const who='p'+i, uid=await user(c,who,9000+i,'Студент '+i);
  const pv=ok(await c.call('GET','/api/group/preview?code='+code,undefined,{as:who}));
  const r=await c.call('POST','/api/group/join',{code,consent:opt.consent!==false,cv:pv.cv,named:!!opt.named,nv:opt.named?pv.nv:undefined,lid:lidOf(i)},{as:who});
  return {who,uid,r}; }
let seq=0;
const put=(c,i,list)=>Promise.all(list.map(e=>c.store.put('lab',Object.assign({id:'t'+(++seq),lid:lidOf(i),ts:EV},e))));
/* пошаговое решение ДЗ №1 своего варианта (как пишет сайт): открыл «Дано», дошёл до шага k и бросил */
const dz=(v,k,dzk)=>[0,k].map(x=>({e:'stp',m:'sol',t:'dz:'+(dzk||'ng1')+'/'+v,sd:'v'+v,k:x,n:12}));
const panel=async(c,gid,who,week)=>ok(await c.call('GET','/api/teacher/panel?gid='+gid+(week?'&week='+week:''),undefined,{as:who||'tch'}));
const noCell=x=>{ if(!x||typeof x!=='object') return; if(x.hidden) assert.ok(!('v' in x)&&!('n' in x)); else if('v' in x&&'n' in x) assert.ok(x.n>=5,JSON.stringify(x)); Object.values(x).forEach(noCell); };

test('весь путь преподавателя: от входа до отчёта',async()=>{
  const c=await setup(); await teacher(c,'tch',7001);
  assert.deepEqual(ok(await c.call('GET','/api/teacher/me',undefined,{as:'tch'})).groups,[],'первый вход — групп нет');
  const g=ok(await c.call('POST','/api/teacher/groups',{name:'ИУ7-11Б'},{as:'tch'})).group;
  assert.match(g.code,/^[A-Z2-9]{8}$/);
  /* семь вступают: один с поимённым видом, один потом выходит */
  const st=[]; for(let i=1;i<=7;i++){ const s=await join(c,i,g.code,{named:i===1}); ok(s.r); st[i]=s; }
  for(let i=1;i<=7;i++){
    await put(c,i,dz(i,4));
    await put(c,i,[{e:'res',t:'perp',ok:i<5?1:0,h:1},{e:'agint',i:'hint',t:'perp'},{e:'agint',i:'give',st:'refuse',t:'perp'}]);
  }
  ok(await c.call('POST','/api/group/msg',{text:'Не понимаю шаг 4',ctx:{kind:'dz',dz:'ng1',step:4,of:11}},{as:'p1'}));
  ok(await c.call('POST','/api/group/msg',{text:'И я',ctx:{kind:'dz',dz:'ng1',step:4,of:11}},{as:'p2'}));
  ok(await c.call('POST','/api/group/leave',{},{as:'p7'}));
  c.clock.t=AFTER;
  const me=ok(await c.call('GET','/api/teacher/me',undefined,{as:'tch'})).groups[0];
  assert.equal(me.members,6); assert.equal(me.named,1); assert.equal(me.unread,2);

  const p=await panel(c,g.gid); assert.equal(p.week,W); noCell(p);
  const t=p.topics.find(x=>x.topic==='dz:ng1');
  assert.ok(t,'варианты одного ДЗ — одна тема'); assert.equal(p.topics.filter(x=>/^dz:/.test(x.topic)).length,1);
  assert.match(t.title,/ДЗ №1/); assert.equal(t.students.n,6); assert.equal(t.dropStep.v,4,'номер шага — как на сайте'); assert.equal(t.dropShare.v,1);
  const s=p.seminar.find(x=>x.topic==='dz:ng1'), site=P.pack('ng1').variants[1].steps[3];
  assert.equal(s.step,4); assert.equal(s.stepName,site.title); assert.ok(site.more.includes(s.check)&&s.check); assert.equal(s.link,'#/ng1');
  assert.ok(p.seminar.length<=3);
  assert.equal(p.weeks[0].checks.v,6);

  /* поимённое: только разрешивший; шаг в карточке тот же */
  const roster=ok(await c.call('GET','/api/teacher/roster?gid='+g.gid,undefined,{as:'tch'}));
  assert.equal(roster.students.length,1); assert.equal(roster.students[0].works['dz:ng1'].step.k,4); assert.equal(roster.students[0].works['dz:ng1'].step.n,11);
  const card=ok(await c.call('GET','/api/teacher/student?gid='+g.gid+'&uid='+st[1].uid,undefined,{as:'tch'}));
  assert.ok(card.timeline.some(x=>x.e==='stp'&&x.k===4&&x.n===11));
  ok(await c.call('GET','/api/teacher/thread?gid='+g.gid+'&uid='+st[2].uid,undefined,{as:'tch'}));
  ok(await c.call('POST','/api/teacher/msg',{gid:g.gid,uid:st[1].uid,text:'Разберём в четверг.'},{as:'tch'}));
  assert.equal(ok(await c.call('GET','/api/group/me',undefined,{as:'p1'})).group.unread,1);

  const ctrl=ok(await c.call('POST','/api/teacher/ctrl',{gid:g.gid,minutes:90},{as:'tch'})).ctrl; assert.equal(ctrl.active,true);
  assert.equal((await c.call('POST','/api/group/msg',{text:'Можно?'},{as:'p1'})).status,403);
  ok(await c.call('POST','/api/teacher/ctrl',{gid:g.gid,off:true},{as:'tch'}));

  const csv=(await c.call('GET','/api/teacher/export?gid='+g.gid,undefined,{as:'tch'})).raw.body;
  assert.ok(csv.includes('ДЗ №1')); assert.ok(!csv.includes('Студент 1'));

  /* отказы: чужая группа */
  await teacher(c,'alien',7002);
  for(const url of ['panel','export','roster','inbox']) assert.equal((await c.call('GET','/api/teacher/'+url+'?gid='+g.gid,undefined,{as:'alien'})).status,403,url);
  assert.equal((await c.call('GET','/api/teacher/student?gid='+g.gid+'&uid='+st[1].uid,undefined,{as:'alien'})).status,403);
  /* студент без согласия не вступает; без поимённого согласия карточки нет */
  assert.equal((await join(c,8,g.code,{consent:false})).r.status,400);
  assert.equal((await c.call('GET','/api/teacher/student?gid='+g.gid+'&uid='+st[2].uid,undefined,{as:'tch'})).status,403);
  assert.equal((await c.call('GET','/api/group/preview?code=ZZZZZZZZ',undefined,{as:'p2'})).status,404);
});

test('четыре студента: ни темы, ни шага, ни блока для семинара',async()=>{
  const c=await setup(); await teacher(c,'tch',7001);
  const g=ok(await c.call('POST','/api/teacher/groups',{name:'Малая'},{as:'tch'})).group;
  for(let i=1;i<=4;i++){ ok((await join(c,i,g.code)).r); await put(c,i,dz(i,4)); }
  c.clock.t=AFTER;
  const p=await panel(c,g.gid); noCell(p);
  assert.equal(p.members,'<5'); assert.deepEqual(p.seminar,[]);
  const t=p.topics.find(x=>x.topic==='dz:ng1'); assert.equal(t.students.hidden,true); assert.equal(t.dropStep.hidden,true); assert.deepEqual(t.dropSteps,[]);
});

const NOW=AFTER;
const mem=n=>Array.from({length:n},(_,i)=>({uid:'u'+(i+1),lids:[lidOf(i+1)],at:NOW-30*DAY}));
const ev=(i,e)=>Object.assign({lid:lidOf(i),ts:EV},e);
const stuck=(ids,k,ts)=>[].concat(...ids.map(i=>dz(i,k).map(e=>ev(i,Object.assign(e,ts?{ts}:{})))));
const agg=(rows,n,named,opt)=>TEACH.aggregate(rows,mem(n),Object.assign({now:NOW,named:new Set((named||[]).map(i=>'u'+i))},opt));
const range=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);

test('приватность блока: меньше 5 на шаге, вычитание поимённых, редкие шаги',()=>{
  /* пятеро бросили на шаге 4, один — на шаге 7: редкий шаг не называется вовсе */
  let A=agg(stuck(range(1,5),4).concat(stuck([6],7)),6);
  assert.deepEqual(A.topics[0].dropSteps.map(x=>x.step),[4]); assert.equal(A.seminar[0].step,4);
  /* 4 на одном шаге и 4 на другом — тема есть, блока нет */
  A=agg(stuck(range(1,4),4).concat(stuck(range(5,8),5)),8);
  assert.equal(A.topics[0].students.n,8); assert.deepEqual(A.seminar,[]); assert.deepEqual(A.topics[0].dropSteps,[]);
  /* шестеро, двое поимённо: без поимённого вида только четверо — их нельзя выделить */
  A=agg(stuck(range(1,6),4),6,[1,2]);
  assert.deepEqual(A.seminar,[]); assert.equal(A.topics[0].dropStep.hidden,true); assert.equal(A.topics[0].dropShare.hidden,true);
  /* те же шестеро без поимённых — блок есть, и в нём только открытые числа */
  A=agg(stuck(range(1,6),4),6); assert.equal(A.seminar.length,1); assert.equal(A.seminar[0].share.n,6);
});

test('приватность блока: соседние недели не складываются',()=>{
  /* на этой неделе застряли пятеро, на прошлой — шестеро: прошлая неделя не добавляет ничего в эту и наоборот */
  const prev=EV-7*DAY, rows=stuck(range(1,4),4).concat(stuck(range(1,6),4,prev));
  const A=agg(rows,6); assert.deepEqual(A.seminar,[],'на этой неделе четверо');
  const B=agg(rows,6,[],{week:'2026-10-12'}); assert.equal(B.seminar[0].share.n,6);
  /* вышел участник после первого показа — недели и блока нет */
  const C=TEACH.aggregate(rows,mem(5),{now:NOW,week:'2026-10-12',rec:{'2026-10-12':6}}); assert.deepEqual(C.seminar,[]); assert.equal(C.topics.length,0);
});

test('приватность: порог в итогах недели и в вопросах',()=>{
  const res=(i,t)=>ev(i,{e:'res',t,ok:1,h:0}), q=(i,cls)=>ev(i,{e:'agint',i:cls});
  let A=agg(range(1,6).map(i=>res(i,'perp')).concat([res(1,'fig'),res(1,'fig')]),6);
  assert.equal(A.weeks[0].checks.v,6); assert.equal(A.topics.find(x=>x.topic==='fig').checks.hidden,true);
  A=agg(range(1,6).map(i=>res(i,'perp')).concat([q(2,'hint'),q(2,'hint')]),6);
  assert.equal(A.weeks[0].aiAsks.hidden,true); assert.equal(A.ai.asks.hidden,true);
  A=agg(range(1,6).map(i=>q(i,'hint')).concat([q(1,'why'),q(1,'why')]),6);
  const hint=A.ai.classes.find(x=>x.cls==='hint');
  assert.equal(hint.n,6); assert.ok(!('v' in hint)&&!('asks' in hint)); assert.equal(A.ai.classes.find(x=>x.cls==='why').hidden,true);
  assert.ok(TEACH.toCsv(A).includes('доля скрыта'));
  A=agg(range(1,6).map(i=>q(i,'give')).concat([q(1,'why')]),6);
  assert.equal(A.ai.giveAsks.hidden,true); assert.equal(A.ai.giveShare.hidden,true); assert.equal(A.ai.refused.hidden,true); assert.equal(A.ai.refusedShare.hidden,true);
});

test('названия шагов: только общее для всех вариантов',()=>{
  let named=0;
  for(const d of ['ng1','ng2','ng3','ng4','ng5']){ const V=Object.values(P.pack(d).variants); assert.equal(V.length,30);
    for(let k=1;k<=Math.max(...V.map(v=>v.steps.length));k++){ const s=N.step('dz:'+d,k);
      if(s.name){ named++; assert.ok(V.every(v=>!v.steps[k-1]||v.steps[k-1].title===s.name||d==='ng4'&&/^(Первая|Вторая) линия пересечения: /.test(s.name)&&v.steps[k-1].title.endsWith(s.name.split(': ')[1])),d+' шаг '+k); }
      if(s.check) assert.ok(V.every(v=>!v.steps[k-1]||v.steps[k-1].more.includes(s.check)),d+' проверка '+k); } }
  assert.ok(named>0);
  assert.match(N.step('dz:ng3',4).note,/несколько частей/); assert.equal(N.step('dz:ng3',4).name,'');
  assert.match(N.step('dz:ng1',3).note,/зависит от варианта: «.+» или «.+»/);
  /* блоки подготовки к ДЗ — те же названия, что на сайте (prep/plans.js) */
  const plans=fs.readFileSync(path.join(__dirname,'..','..','prep','plans.js'),'utf8'), site=require('../lib/teacher/site-steps.json');
  for(const [k,v] of Object.entries(site)) assert.ok(plans.includes("S('"+k.split(':')[1]+"','"+v.t+"')"),k);
});

test('ДЗ из нескольких частей: сайт шлёт часть — кабинет называет часть и шаг; без части — честно не называет',()=>{
  const at=(ids,p,k,n)=>[].concat(...ids.map(i=>[0,k].map(x=>ev(i,{e:'stp',m:'sol',t:'dz:ng3/'+i,sd:'v'+i,k:x,n,...(p?{p}:{})}))));
  let A=agg(at(range(1,5),4,3,7),5), s=A.seminar[0];
  assert.equal(s.step,3); assert.equal(s.part,'г) угол SA с основанием'); assert.match(s.stepName,/^Ось вращения — горизонталь h₁/); assert.equal(A.topics[0].dropStep.part,s.part);
  /* тот же номер шага в разных частях — разные шаги: по 4 человека на каждом не складываются */
  A=agg(at(range(1,4),1,3,6).concat(at(range(5,8),2,3,6)),8); assert.deepEqual(A.seminar,[]); assert.deepEqual(A.topics[0].dropSteps,[]);
  /* дошёл до конца части «а» и бросил «б» — остановка в «б» */
  A=agg(at(range(1,5),1,5,6).concat(range(1,5).map(i=>ev(i,{e:'fin',m:'sol',t:'dz:ng3/'+i,sd:'v'+i,n:6,p:1})),at(range(1,5),2,2,6)),5);
  assert.equal(A.seminar[0].step,2); assert.match(A.seminar[0].part,/^б\)/);
  A=agg(at(range(1,5),0,3,6),5); assert.equal(A.seminar[0].stepName,''); assert.match(A.seminar[0].note,/несколько частей/);
  for(const d of ['ng3','ng5']) for(const v of Object.values(P.pack(d).variants)){ const parts=[...new Set(v.steps.map(x=>x.part))]; parts.forEach((p,i)=>{ assert.equal(N.part('dz:'+d,i+1),p); v.steps.filter(x=>x.part===p).forEach((x,k)=>{ const y=N.step('dz:'+d,k+1,i+1); assert.ok(y.name===x.title||y.note.includes(x.title)||y.note==='название зависит от варианта',d+' '+v.n+' '+p+' '+k); }); }); }
});

test('пример (?demo=1) показывает те же слова, что и настоящий кабинет',()=>{ const src=fs.readFileSync(path.join(__dirname,'..','..','lk','teacher','demo.js'),'utf8');
  for(const [t,k,p] of [['dz:ng3',4,1],['dz:ng2',3,0],['dz:ng1',2,0]]){ const x=N.step(t,k,p); for(const w of [N.part(t,p),x.name,x.goal,x.check,x.note]) assert.ok(src.includes(JSON.stringify(w)),t+': '+w); } });

test('приём событий: часть задания хранится только у пошагового решения и только 1–9',()=>{ const {clean}=require('../lib/lab'), x=Object.assign({e:'stp',t:'dz:ng3/9',sd:'abc',k:2,n:6,m:'sol',h:0});
  assert.equal(clean({...x,p:2}).p,2); for(const p of [0,10,'2',1.5,null,undefined]) assert.ok(!('p' in clean({...x,p})),String(p));
  assert.ok(!('p' in clean({...x,m:'try',t:'perp',p:2}))); assert.equal(clean({e:'fin',t:'dz:ng3/9',sd:'abc',n:6,m:'sol',p:3}).p,3); });
