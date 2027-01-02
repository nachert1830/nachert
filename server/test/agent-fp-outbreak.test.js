/* «Вспышка» (agent/fp/outbreak): порог, малые числа, отсутствие имён, гаснет после закрытия темы; панель живёт и без блока. Только синтетика. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers'), B=require('../lib/agent/fp/book'), O=require('../lib/agent/fp/outbreak'), T=require('../lib/agent/fp/task');
const NOW=Date.parse('2026-10-27T10:00:00Z'), DAY=B.DAY, TOP='rasst-zameny', OTHER='nat-vel';
const ago=d=>NOW-d*DAY;
/* студент с данными: верный ответ по посторонней теме; gaps — [тема, дней назад, был уверен] */
function stu(gaps,o){ o=o||{}; const row={topics:{}}; if(o.data!==false){ B.issue(row,'opornye',{seed:1,t:ago(3)}); B.result(row,'opornye',true,ago(o.dataAgo||3)); }
  for(const [topic,d,sure] of gaps||[]) B.gap(row,topic,{sure:!!sure,t:ago(d)}); return {row, jt:o.jt==null?ago(90):o.jt, named:!!o.named}; }
const group=(n,of,topic)=>Array.from({length:of},(_,i)=>stu(i<n?[[topic||TOP,2]]:[]));

test('порог: не меньше 5 и не меньше 30 %',()=>{
  const o=O.outbreak(group(9,25),NOW);
  assert.equal(o.topic,TOP); assert.equal(o.title,'Какое расстояние переносить на новый вид'); assert.equal(o.n,9); assert.equal(o.of,25); assert.equal(o.minutes,5);
  assert.equal(O.outbreak(group(6,20),NOW).n,6,'ровно 30 %');
  assert.equal(O.outbreak(group(6,21),NOW),null,'меньше 30 %');
  assert.equal(O.outbreak(group(4,10),NOW),null,'40 %, но меньше 5');
  assert.equal(O.assess(group(4,10),NOW).state,'none');
});

test('мало данных: студентов с данными меньше 5; без данных в знаменатель не идут',()=>{
  assert.equal(O.assess(group(4,4),NOW).state,'few');
  assert.equal(O.assess([],NOW).state,'few'); assert.equal(O.assess([{row:null,jt:0}],NOW).state,'few');
  const ss=group(5,10).concat(Array.from({length:20},()=>stu([],{data:false})));
  assert.equal(O.outbreak(ss,NOW).of,10);
});

test('старше 14 дней и до вступления в группу — не считается',()=>{
  const old=Array.from({length:12},(_,i)=>stu(i<8?[[TOP,15]]:[]));
  assert.equal(O.outbreak(old,NOW),null);
  const late=Array.from({length:12},(_,i)=>stu(i<8?[[TOP,5]]:[],{jt:ago(4)}));
  assert.equal(O.outbreak(late,NOW),null,'пробелы появились до согласия');
});

test('из нескольких — самая частая, при равенстве — где больше «был уверен и ошибся»',()=>{
  const ss=Array.from({length:20},(_,i)=>stu([...(i<6?[[TOP,2]]:[]),...(i>=6&&i<14?[[OTHER,2]]:[])]));
  assert.equal(O.outbreak(ss,NOW).topic,OTHER);
  const eq=Array.from({length:20},(_,i)=>stu([...(i<6?[[TOP,2]]:[]),...(i>=6&&i<12?[[OTHER,2,true]]:[])]));
  assert.equal(O.outbreak(eq,NOW).topic,OTHER);
});

test('утечка малого числа: остаток меньше k и поимённые — не показываем',()=>{
  assert.equal(O.assess(group(9,10),NOW).state,'hidden','один без пробела был бы виден по разности');
  assert.equal(O.assess(group(21,25),NOW).state,'hidden');
  assert.equal(O.outbreak(group(20,25),NOW).n,20); assert.equal(O.outbreak(group(10,10),NOW).n,10);
  const ss=group(9,25); for(let i=0;i<5;i++) ss[i].named=true;   /* без поимённых в наборе 4 */
  assert.equal(O.assess(ss,NOW).state,'hidden');
});

test('в ответе нет имён и id; пример — с верным ответом из того же генератора',()=>{
  const ss=group(9,25).map((s,i)=>Object.assign(s,{uid:'uid-секрет-'+i,name:'Фамилия'+i}));
  const r=O.assess(ss,NOW,{seed:7}), text=JSON.stringify(r);
  assert.ok(!/секрет|Фамилия|"uid"|"name"/.test(text));
  assert.deepEqual(Object.keys(r.outbreak).filter(k=>k!=='trend').sort(),['example','minutes','n','of','title','topic']);
  const x=r.outbreak.example; assert.ok(x.text&&x.svg.startsWith('<svg')&&x.why); assert.equal(T.check(TOP,7,x.answer.id).ok,true);
  for(const topic of Object.keys(B.TOPICS)) for(let seed=1;seed<=4;seed++) assert.ok(O.example(topic,seed),topic+' '+seed);
});

test('гаснет после закрытия темы; ответ студенту не изменился',()=>{
  const ss=group(9,25); assert.ok(O.outbreak(ss,NOW));
  for(let i=0;i<5;i++){ const row=ss[i].row;
    B.issue(row,TOP,{seed:1,t:ago(1.5)}); B.result(row,TOP,true,ago(1.5)); assert.equal(B.state(row.topics[TOP]),'work'); B.issue(row,TOP,{seed:2,t:ago(.1)}); B.result(row,TOP,true,ago(.1)); assert.equal(B.state(row.topics[TOP]),'ok'); }
  assert.equal(O.outbreak(ss,NOW),null,'осталось 4');
  assert.ok(!('answer' in T.make(TOP,7))&&!('why' in T.make(TOP,7)));
});

test('промах в задаче тоже открывает пробел; старые строки без log читаются',()=>{
  const ss=Array.from({length:12},(_,i)=>{ const s=stu(); if(i<6){ B.issue(s.row,TOP,{seed:1,t:ago(1)}); B.once(s.row,TOP,false,ago(1)); } return s; });
  assert.equal(O.outbreak(ss,NOW).n,6);
  const legacy=Array.from({length:12},(_,i)=>({jt:ago(90), row:{topics:i<6?{[TOP]:{gaps:1,sure:0,ok:0,due:ago(2),at:ago(2),n:0}}:{[OTHER]:{gaps:0,ok:2,at:ago(2),due:0,n:2}}}}));
  const o=O.outbreak(legacy,NOW); assert.equal(o.n,6); assert.ok(!('trend' in o),'истории нет — не сравниваем');
});

test('сравнение с прошлыми 14 днями: растёт, проходит, так же; без истории — молчим',()=>{
  const mk=(before,now)=>Array.from({length:20},(_,i)=>stu([...(i<before?[[TOP,20]]:[]),...(i<now?[[TOP,2]]:[])],{dataAgo:20}));
  assert.equal(O.outbreak(mk(2,8),NOW).trend,'растёт');
  assert.equal(O.outbreak(mk(8,8),NOW).trend,'так же');
  const down=mk(12,0); for(let i=0;i<8;i++) B.gap(down[i].row,TOP,{sure:false,t:ago(2)});
  assert.equal(O.outbreak(down,NOW).trend,'проходит');
  assert.ok(!('trend' in O.outbreak(group(9,25),NOW)));
});

/* ── панель ── */
const AFTER=NOW;
async function setup(){ const c=club({cfg:{openSignup:true,teacher:{panel:true,ctrl:true,k:5}}}); await c.owner();
  await c.yandex({id:'7700',first_name:'Преподаватель'},{who:'tch'}); const id=(await c.call('GET','/api/me',undefined,{as:'tch'})).data.user.id;
  assert.equal((await c.call('POST','/api/admin/teacher/role',{id},{as:'owner'})).status,200);
  const g=(await c.call('POST','/api/teacher/groups',{name:'ИУ7-11Б'},{as:'tch'})).data.group, uids=[];
  for(let i=1;i<=12;i++){ const who='st'+i; await c.yandex({id:'55'+i,first_name:'Секретов'+i},{who});
    const pv=(await c.call('GET','/api/group/preview?code='+g.code,undefined,{as:who})).data;
    assert.equal((await c.call('POST','/api/group/join',{code:g.code,consent:true,cv:pv.cv},{as:who})).status,200);
    uids.push((await c.call('GET','/api/me',undefined,{as:who})).data.user.id); }
  c.clock.t=AFTER;   /* следующая неделя: вступившие входят в когорту */
  for(let i=0;i<12;i++){ const {row}=stu(i<6?[[TOP,1]]:[]); await c.store.put('ag_ix',{h:'fp|'+uids[i], r:'0', topics:row.topics, v:1}); }
  const panel=()=>c.call('GET','/api/teacher/panel?gid='+g.gid,undefined,{as:'tch'});
  return {c,g,uids,panel}; }

test('панель: блок fp без имён и id; выход из когорты прячет его до конца недели',async()=>{
  const {c,uids,panel}=await setup();
  let p=(await panel()).data; assert.equal(p.fp.state,'outbreak'); assert.equal(p.fp.outbreak.n,6); assert.equal(p.fp.outbreak.of,12);
  const text=JSON.stringify(p.fp); assert.ok(!/Секретов/.test(text)); for(const u of uids) assert.ok(!text.includes(u));
  assert.equal((await c.call('POST','/api/group/leave',{},{as:'st12'})).status,200);
  p=(await panel()).data; assert.equal(p.fp.state,'changed'); assert.equal(p.fp.outbreak,null);
});

test('панель жива при сбое блока: и расчёта, и чтения строк',async()=>{
  const {c,panel}=await setup();
  const assess=O.assess; O.assess=()=>{ throw new Error('сбой'); };
  try{ const r=await panel(); assert.equal(r.status,200); assert.ok(!('fp' in r.data)); assert.equal(r.data.members,12); } finally{ O.assess=assess; }
  const get=c.store.get; c.store.get=async(t,k)=>{ if(String(k&&k.h).startsWith('fp|')) throw new Error('база'); return get.call(c.store,t,k); };
  try{ const r=await panel(); assert.equal(r.status,200); assert.ok(!('fp' in r.data),'не прочитали — не пишем «вспышки нет»'); } finally{ c.store.get=get; }
});
