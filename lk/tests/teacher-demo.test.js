'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const {club}=require('../../server/test/helpers');
const teacher=require('../../server/lib/teacher');
const source=name=>fs.readFileSync(path.join(__dirname,'../teacher',name),'utf8');
function start(){
  const window={};
  vm.runInNewContext(source('demo.js'),{window,URL,Blob});
  return window.teacherDemo;
}

test('Пример: шесть недель, порог 5, трое отстают, изменения только до перезагрузки',async()=>{
  const req=start();
  const [g]=(await req('GET','/api/teacher/me')).groups;
  const route='/api/teacher/panel?gid='+g.gid;
  const p=await req('GET',route);
  assert.match(req.summary(g.gid),/ДЗ 3.*шаге 4.*ДЗ 2.*63% до 79%/);
  assert.equal(p.members,27);
  assert.equal(p.weeks.length,6);
  assert.equal(p.topics[0].dropStep.v,4);
  assert.match(p.topics[0].topic,/ДЗ 3/);
  const r=await req('GET','/api/teacher/roster?gid='+g.gid);
  assert.equal(r.students.length,27);
  assert.equal(r.students.filter(s=>s.stuckDays>3).length,3);
  assert.equal(r.students.filter(s=>s.idleDays>=7).length,3);
  for(const s of r.students) assert.match(s.name,/^Студент \d\d$/);
  let previous=0;
  function check(x){
    if(!x||typeof x!=='object') return;
    if(x.hidden) assert.ok(!('v' in x)&&!('n' in x));
    if('v' in x) assert.ok(x.n>=5);
    Object.values(x).forEach(check);
  }
  for(const w of p.weeks){
    const data=await req('GET',route+'&week='+w.week);
    check(data);
    assert.equal(data.week,w.week);
    assert.ok(data.topics[1].correct.v>previous);
    previous=data.topics[1].correct.v;
    assert.equal(data.topics.at(-1).students.hidden,true);
    const csv=await req('GET','/api/teacher/export?gid='+g.gid+'&week='+w.week,null,true);
    assert.equal(Buffer.from(await csv.arrayBuffer()).toString(),teacher.toCsv(data));
  }
  await req('POST','/api/teacher/ctrl',{gid:g.gid,minutes:90});
  await req('POST','/api/teacher/msg',{gid:g.gid,uid:'s1',text:'Ответ'});
  const thread='/api/teacher/thread?gid='+g.gid+'&uid=s1';
  assert.equal((await req('GET',thread)).msgs.at(-1).text,'Ответ');
  assert.equal((await req('GET','/api/teacher/me')).groups[0].ctrl.active,true);
  const reset=start();
  assert.equal((await reset('GET','/api/teacher/me')).groups[0].ctrl,null);
  assert.equal((await reset('GET',thread)).msgs.length,1);
});

// Сравниваем поля и типы на всех уровнях, в массивах — все варианты элементов.
function shape(value){
  if(value===null) return 'null';
  if(Array.isArray(value)) return [...new Set(Array.from(value,x=>JSON.stringify(shape(x))))].sort();
  if(typeof value==='object') return Object.fromEntries(Object.keys(value).sort().map(k=>[k,shape(value[k])]));
  return typeof value;
}

test('Ответы всех маршрутов страницы совпадают по форме с локальным сервером',async()=>{
  const c=club({cfg:{openSignup:true,teacher:{panel:true,ctrl:true,k:5}}});
  await c.owner();
  const req=start(), covered=new Set();
  const [g]=(await req('GET','/api/teacher/me')).groups;
  const real=(await c.call('POST','/api/teacher/groups',{name:g.name},{as:'owner'})).data.group;
  let id;
  async function compare(method,url,b){
    const as=url.startsWith('/api/group/')&&!url.includes('preview')?'guest':'owner';
    const route=url.replace(g.gid,real.gid).replace(g.code,real.code).replace('uid=s1','uid='+id);
    const data=b&&{...b};
    if(data?.gid) data.gid=real.gid;
    if(data?.code) data.code=real.code;
    if(data?.uid) data.uid=id;
    const r=await c.call(method,route,data,{as});
    assert.equal(r.status,200,url+JSON.stringify(r.data?.error));
    const raw=url.startsWith('/api/teacher/export');
    const result=await req(method,url,b,raw);
    if(raw){
      assert.equal(result.type,r.headers['Content-Type']);
      assert.equal((Buffer.from(await result.arrayBuffer()).toString()).split('\r\n')[0],r.raw.body.split('\r\n')[0]);
    }else assert.deepEqual(shape(result),shape(r.data),url);
    covered.add(method+' '+url.split('?')[0]);
    return result;
  }
  const preview=await compare('GET','/api/group/preview?code='+g.code);
  const serverPreview=(await c.call('GET','/api/group/preview?code='+real.code,undefined,{as:'owner'})).data;
  for(const [k,v] of Object.entries(preview)) if(!['name','teacher'].includes(k))
    assert.deepEqual(structuredClone(v),serverPreview[k]);
  const ev=Date.parse('2026-10-20T10:00:00Z');
  for(let i=1;i<=5;i++){
    const who='s'+i,lid=who.padEnd(16,'a');
    await c.yandex({id:'881'+i,first_name:'Студент '+i},{who});
    const join=await c.call('POST','/api/group/join',{code:real.code,consent:true,cv:preview.cv,named:true,nv:preview.nv,lid},{as:who});
    assert.equal(join.status,200);
    if(i===1) id=(await c.call('GET','/api/me',undefined,{as:who})).data.user.id;
    const rows=[
      {e:'res',t:'ng1:1',ts:ev+7*864e5,ok:1,h:0},{e:'res',t:'ng2:1',ts:ev+7*864e5,ok:1,h:0},
      {e:'agint',i:'hint',t:'ng3'},{e:'agint',i:'give',st:'refuse',t:'ng3'},
      {e:'res',h:1,ok:0},{e:'stp',m:'dz',sd:'a',k:3,n:7}
    ];
    if(i===3) rows.push({e:'stp',m:'dz',sd:'a',k:3,n:7,ts:ev+7*864e5});
    if(i>=4) rows.push({e:'res',ok:1,h:0,ts:ev+7*864e5});
    if(i===2) rows.push({e:'res',t:'rare',h:1,ok:0});
    for(const [j,row] of rows.entries())
      await c.store.put('lab',{id:who+'-'+j,lid,ts:ev+j,t:'ng3:1',...row});
  }
  c.clock.t=Date.parse('2026-10-27T10:00:00Z');
  /* «вспышка» в ответе панели есть, только когда у группы есть пробелы */
  for(const m of await c.store.scan('ag_ix',x=>String(x.h).startsWith('tgm|')))
    await c.store.put('ag_ix',{h:'fp|'+m.uid,r:'0',v:1,topics:{'rasst-zameny':{gaps:1,sure:0,ok:0,at:ev,due:ev,n:0}}});
  await c.call('POST','/api/group/msg',{text:'Вопрос',ctx:{kind:'dz',dz:'ng3',step:4,of:7}},{as:'s1'});
  const gid=g.gid;
  await compare('GET','/api/teacher/me');
  await require('../../server/lib/agent/fp/shopper').night({store:c.store,now:Date.now(),n:60});   /* журнал ночной самопроверки */
  await compare('GET','/api/teacher/control?dz=ng3&from=1&to=2');
  await compare('GET','/api/teacher/panel?gid='+gid);
  await compare('GET','/api/teacher/export?gid='+gid);
  await compare('GET','/api/teacher/roster?gid='+gid);
  await compare('GET','/api/teacher/student?gid='+gid+'&uid=s1');
  await compare('POST','/api/teacher/ctrl',{gid,minutes:90});
  await compare('POST','/api/teacher/ctrl',{gid,off:true});
  await compare('POST','/api/teacher/own',{gid,on:false});
  await compare('POST','/api/teacher/own',{gid,on:true});
  await compare('POST','/api/teacher/announce',{gid,text:'Объявление'});
  await compare('GET','/api/teacher/inbox?gid='+gid);
  await compare('GET','/api/teacher/thread?gid='+gid+'&uid=s1');
  await compare('POST','/api/teacher/msg',{gid,uid:'s1',text:'Ответ'});
  await compare('POST','/api/teacher/groups',{name:'Ещё одна'});
  await c.yandex({id:'5567',first_name:'Гость'},{who:'guest'});
  await compare('POST','/api/group/join',{code:g.code,consent:true,cv:preview.cv});
  await compare('POST','/api/group/lid',{lid:'a'.repeat(16)});
  await compare('POST','/api/group/named',{on:true,nv:preview.nv});
  await compare('GET','/api/group/me');
  await compare('POST','/api/group/msg',{text:'Вопрос'});
  await compare('GET','/api/group/msgs');
  await compare('POST','/api/group/leave',{});
  const routes=source('index.html').matchAll(/req\('(GET|POST)','(\/api\/[a-z/]+)/g);
  assert.deepEqual(covered,new Set(Array.from(routes,m=>m[1]+' '+m[2])));
});
