/* Вопросы автору внутри сайта: пишет только вошедший, автор видит все ветки и отвечает, ученик видит ответ и «новое». */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const IMG='data:image/jpeg;base64,'+Buffer.from('фото чертежа').toString('base64');

test('вопрос → ответ автора → «новое» у ученика; чужое не видно; без входа — нельзя',async()=>{
  const c=club({cfg:{openSignup:true}}); await c.owner();
  await c.yandex({id:'7001',first_name:'Аня'},{who:'a'}); await c.call('POST','/api/me/profile',{group:'РК6-31Б',variant:8},{as:'a'});
  await c.yandex({id:'7002',first_name:'Боря'},{who:'b'});
  assert.equal((await c.call('POST','/api/ask',{text:'Как найти НВ?'},{as:'nobody'})).status,401,'без входа писать нельзя');
  assert.equal((await c.call('POST','/api/ask',{text:' '},{as:'a'})).status,400,'пустой вопрос — отказ');
  const q=await c.call('POST','/api/ask',{text:'Как найти натуральную величину?\nВариант 8',src:'#/ng3/8',img:IMG},{as:'a'});
  assert.equal(q.status,200); const id=q.data.thread.id; assert.equal(q.data.thread.title,'Как найти натуральную величину?');
  assert.equal((await c.call('GET','/api/ask/t?id='+id,undefined,{as:'b'})).status,404,'чужой вопрос не открыть');
  assert.equal((await c.call('GET','/api/ask',undefined,{as:'b'})).data.threads.length,0);
  const imgId=q.data.thread.msgs[0].img; assert.ok(imgId);
  assert.equal((await c.call('GET','/api/ask/img?id='+imgId,undefined,{as:'b'})).status,404,'чужое фото не открыть');
  assert.equal((await c.call('GET','/api/ask/img?id='+imgId,undefined,{as:'owner'})).data.data,IMG,'автор видит фото');
  assert.equal((await c.call('GET','/api/admin/ask',undefined,{as:'a'})).status,403,'список всех — только автору');
  const L=(await c.call('GET','/api/admin/ask',undefined,{as:'owner'})).data;
  assert.equal(L.waiting,1); assert.equal(L.unread,1); assert.equal(L.threads[0].user.name,'Аня'); assert.equal(L.threads[0].user.group,'РК6-31Б'); assert.equal(L.threads[0].src,'#/ng3/8');
  c.clock.t+=60e3;
  const T=(await c.call('GET','/api/admin/ask/t?id='+id,undefined,{as:'owner'})).data.thread; assert.equal(T.msgs.length,1);
  assert.equal((await c.call('GET','/api/admin/ask',undefined,{as:'owner'})).data.unread,0,'открыл — прочитано');
  c.clock.t+=60e3;
  assert.equal((await c.call('POST','/api/admin/ask/msg',{id,text:'Заменой плоскостей: π₄ ∥ AB.'},{as:'owner'})).status,200);
  const my=(await c.call('GET','/api/ask',undefined,{as:'a'})).data; assert.equal(my.unread,1,'у ученика — новый ответ'); assert.ok(my.threads[0].answered); assert.ok(!my.threads[0].waiting);
  const t2=(await c.call('GET','/api/ask/t?id='+id,undefined,{as:'a'})).data.thread; assert.equal(t2.msgs[1].from,'a'); assert.equal(t2.msgs[1].text,'Заменой плоскостей: π₄ ∥ AB.');
  assert.equal((await c.call('GET','/api/ask',undefined,{as:'a'})).data.unread,0,'прочитал ответ');
  c.clock.t+=60e3;
  assert.equal((await c.call('POST','/api/ask/msg',{id,text:'Спасибо! А угол?'},{as:'a'})).status,200);
  assert.equal((await c.call('POST','/api/ask/msg',{id,text:'влезть в чужое'},{as:'b'})).status,404);
  assert.equal((await c.call('GET','/api/admin/ask',undefined,{as:'owner'})).data.waiting,1,'уточнение — снова ждёт ответа');
  assert.equal((await c.call('POST','/api/admin/ask/close',{id},{as:'owner'})).data.thread.closed,true);
  assert.equal((await c.call('GET','/api/admin/ask',undefined,{as:'owner'})).data.waiting,0,'закрытый не ждёт');
  assert.equal((await c.call('POST','/api/ask',{text:'x',img:'data:text/html;base64,AAAA'},{as:'a'})).status,400,'не картинка — отказ');
  const ex=(await c.call('GET','/api/me/export',undefined,{as:'a'})).data; assert.equal(ex.questions[0].messages.length,3,'вопросы — в выгрузке своих данных');
  assert.equal((await c.call('POST','/api/me/delete',{confirm:'УДАЛИТЬ'},{as:'a'})).status,200);
  assert.equal((await c.store.scan('ask')).length,0,'удалил аккаунт — вопросы удалены'); assert.equal((await c.store.scan('askimg')).length,0);
});

test('«Не сходится с условием?»: гость и вошедший — ветка во «Вопросах» автора и сообщение автору в Telegram',async()=>{
  const c=club({cfg:{openSignup:true}}); await c.owner();
  c.outbox.length=0;
  const g=await c.call('POST','/api/report',{dz:'ig5',n:25,where:'Инж. графика · ДЗ №5 · вариант 25',src:'#/ig5/25',text:'Вершина — не конус'},{as:'guest'});
  assert.equal(g.status,200);
  const L=(await c.call('GET','/api/admin/ask',undefined,{as:'owner'})).data;
  assert.equal(L.waiting,1); const t=L.threads[0];
  assert.equal(t.title,'Не сходится с условием · Инж. графика · ДЗ №5 · вариант 25'); assert.equal(t.src,'#/ig5/25'); assert.equal(t.user.name,'Гость');
  const sent=c.outbox.map(m=>m.body||{}).filter(m=>String(m.chat_id)==='1000001'&&/Не сходится с условием/.test(m.text||''));
  assert.equal(sent.length,1,'автору ушло сообщение в Telegram'); assert.match(sent[0].text,/https:\/\/nachert1830\.ru\/#\/ig5\/25/);
  assert.equal((await c.call('POST','/api/report',{n:3},{as:'guest'})).status,400,'без ДЗ — отказ');
  for(let i=0;i<8;i++) await c.call('POST','/api/report',{dz:'ig4',n:i+1},{as:'guest',ip:'10.9.9.9'});
  assert.equal((await c.call('POST','/api/report',{dz:'ig4',n:9},{as:'guest',ip:'10.9.9.9'})).status,429,'не больше 8 в час с адреса');
  /* аудит п. 8: ротация адресов — общий суточный лимит гостей; в Telegram от гостей — не больше 5 в сутки */
  let st=[]; for(let i=0;i<40;i++) st.push((await c.call('POST','/api/report',{dz:'ig4',n:1},{as:'guest',ip:'10.8.'+i+'.1'})).status);
  assert.ok(st.includes(429),'общий суточный лимит гостей сработал');
  assert.ok(c.outbox.map(m=>m.body||{}).filter(m=>/Не сходится с условием/.test(m.text||'')&&/От гостя/.test(m.text||'')).length<=5,'в Telegram от гостей — не больше 5 в сутки');
});

test('сводка обращений: раз в сутки одна задача GitHub с меткой «обращения», без имён и групп',async()=>{
  const sent=[]; const net=async(url,o)=>{ if(url.startsWith('https://api.github.com/')){ sent.push({url,body:JSON.parse(o.body)}); return {status:201,json:{number:1}}; } return null; };
  const c=club({cfg:{openSignup:true,hq:{ghToken:'gh-t',ghRepo:'o/r'}},net}); await c.owner();
  await c.yandex({id:'7101',first_name:'Аня'},{who:'a'}); await c.call('POST','/api/me/profile',{group:'РК6-31Б',variant:8},{as:'a'});
  await c.app.remind(); assert.equal(sent.length,0,'обращений нет — задачи нет');
  await c.call('POST','/api/ask',{text:'Шрифт на телефоне налезает на чертёж',src:'#/ng3/8'},{as:'a'});
  c.clock.t+=3600e3; await c.app.remind(); assert.equal(sent.length,0,'сутки не прошли');
  c.clock.t+=864e5; await c.app.remind(); assert.equal(sent.length,1,'сводка ушла');
  const b=sent[0].body; assert.deepEqual(b.labels,['обращения']); assert.match(b.body,/Обращения \(1\)/); assert.doesNotMatch(b.body,/Шрифт на телефоне налезает|ng3\/8/,'репозиторий открытый — без текста');
  assert.doesNotMatch(b.body+b.title,/Аня|РК6-31Б/,'без имени и группы');
  c.clock.t+=864e5+1; await c.app.remind(); assert.equal(sent.length,1,'новых нет — повтора нет');
});

/* 13.12: экономия чтений YDB — свои вопросы без полного Scan таблицы ask; пульт перечитывает таблицу, только если что-то изменилось */
test('вопросы: ученик читает только свои ветки (без Scan), пульт — Scan только после изменений',async()=>{
  const c=club({cfg:{openSignup:true}}); await c.owner();
  await c.yandex({id:'7101',first_name:'Аня'},{who:'a'}); await c.yandex({id:'7102',first_name:'Боря'},{who:'b'});
  /* старая ветка без индекса — как в базе до 13.12 */
  const u=(await c.store.scan('users',x=>x.name==='Аня'))[0];
  await c.store.put('ask',{id:'qold',userId:u.id,name:'Аня',title:'старый',msgs:[{id:'m',from:'u',text:'старый',ts:1}],createdAt:1,updatedAt:1,seenU:1,seenA:0,closed:false,ver:0});
  let scans=0; const sc=c.store.scan.bind(c.store); c.store.scan=(t,...a)=>{ if(t==='ask') scans++; return sc(t,...a); };
  assert.equal((await c.call('GET','/api/ask',undefined,{as:'a'})).data.threads.length,1,'старая ветка видна (индекс построен)');
  const s1=scans;
  assert.equal((await c.call('GET','/api/ask',undefined,{as:'a'})).data.threads.length,1);
  assert.equal((await c.call('GET','/api/ask',undefined,{as:'b'})).data.threads.length,0);
  assert.equal(scans,s1,'после индекса — без Scan');
  const q=await c.call('POST','/api/ask',{text:'Новый вопрос'},{as:'b'}); assert.equal(q.status,200);
  assert.equal((await c.call('GET','/api/ask',undefined,{as:'b'})).data.threads.length,1,'новая ветка — сразу в индексе');
  assert.equal(scans,s1);
  const L1=(await c.call('GET','/api/admin/ask',undefined,{as:'owner'})).data; assert.equal(L1.threads.length,2); const s2=scans;
  assert.equal((await c.call('GET','/api/admin/ask',undefined,{as:'owner'})).data.waiting,2); assert.equal(scans,s2,'без изменений — из памяти');
  await c.call('POST','/api/admin/ask/msg',{id:q.data.thread.id,text:'Ответ'},{as:'owner'});
  assert.equal((await c.call('GET','/api/admin/ask',undefined,{as:'owner'})).data.waiting,1,'изменение — перечитал'); assert.equal(scans,s2+1);
});
