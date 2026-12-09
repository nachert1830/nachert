/* Платная подготовка к РК3 (server/lib/rk3, docs/RK3-PAID.md): задачи — только с сервера и только с доступом; коды на 1/5/10 мест
   не подобрать и не использовать сверх мест; у аккаунта с доступом не больше двух устройств; оплата группы в ЮKassa даёт код. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RK3=require('../lib/rk3'), PAY=require('../lib/pay');
const YK='https://api.yookassa.ru/v3';

function yk(){ const P={}; let n=0; const Y={P};
  return Object.assign(Y,{net:async(url,o)=>{
    if(url===YK+'/payments'&&o.method==='POST'){ const b=JSON.parse(o.body); if(Y.rejectReceipt&&b.receipt) return {status:400,json:{type:'error',code:'invalid_request',parameter:'receipt'}};
      const id='pay-'+String(++n).padStart(10,'0'); P[id]={id,status:'pending',paid:false,amount:b.amount,metadata:b.metadata,body:b};
      return {status:200,json:{id,status:'pending',confirmation:b.confirmation.type==='qr'?{type:'qr',confirmation_data:'https://qr.nspk.ru/AD10'+id}:{type:'redirect',confirmation_url:'https://yoomoney.ru/checkout/'+id}}}; }
    if(url.startsWith(YK+'/payments/')){ const p=P[url.split('/').pop()]; return p?{status:200,json:p}:{status:404,json:{}}; }
    if(url.startsWith(YK+'/refunds/')){ const f=(Y.F||{})[url.split('/').pop()]; return f?{status:200,json:f}:{status:404,json:{}}; }
    return null; }}); }
async function setup(env){ const Y=yk(); const c=club({cfg:{openSignup:true,rk3:RK3.fromEnv({}),pay:PAY.fromEnv(Object.assign({YOOKASSA_SHOP_ID:'1',YOOKASSA_SECRET:'s'},env||{}))},net:Y.net});
  await c.owner(); return {c,Y}; }
const stud=(c,id,name,who)=>c.yandex({id:String(id),first_name:name||'Студент'},{who});
const ownerCode=async(c,seats)=>(await c.call('POST','/api/admin/rk3/codes',{seats},{as:'owner'})).data.codes[0].code;

test('РК3: код — с контрольным знаком, ввод прощает регистр, пробелы и «РК3» по-русски',()=>{
  for(let i=0;i<200;i++){ const k=RK3.newCode(); assert.match(k,/^RK3-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/); assert.ok(RK3.norm(k));
    assert.equal(RK3.norm(' рк3 '+k.slice(4).toLowerCase().replace(/-/g,' ')),RK3.norm(k)); }
  const k=RK3.newCode(), bad=k.slice(0,-1)+(k.slice(-1)==='A'?'B':'A');
  assert.equal(RK3.norm(bad),null);   /* опечатка в последнем знаке — отказ без запроса к базе */
  assert.equal(RK3.norm('RK3-0000-0000-0000'),null);
});

test('РК3: шаг 1 — всем без входа, остальное — только с доступом; генератора в ответе нет',async()=>{
  const {c}=await setup();
  let r=await c.call('GET','/api/rk3/task?id=perp&seed=5',undefined,{as:'anon'}); assert.equal(r.status,200,'шаг 1 — без входа');
  r=await c.call('GET','/api/rk3/task?id=fig&seed=5',undefined,{as:'anon'}); assert.equal(r.status,401); assert.equal(r.data.member,false);
  await stud(c,1,'Аня','a');
  r=await c.call('GET','/api/rk3/task?id=perp&seed=5',undefined,{as:'a'}); assert.equal(r.status,200);
  assert.ok(r.data.q.steps.length>1); assert.ok(r.data.T.idea); assert.ok(r.data.Q.pre.o.length>=2);
  assert.ok(!/function|=>/.test(JSON.stringify(r.data)));
  r=await c.call('GET','/api/rk3/task?id=fig&seed=5',undefined,{as:'a'}); assert.equal(r.status,402); assert.equal(r.data.pay,true);
  for(const p of ['/api/rk3/ticket','/api/rk3/set?kind=all','/api/rk3/topics']) assert.equal((await c.call('GET',p,undefined,{as:'a'})).status,402,p);
  const info=await c.call('GET','/api/rk3/info',undefined,{as:'anon'}); assert.deepEqual(info.data.prices,{1:199,5:499});
  /* fix1 (09.12, решение владельца): шаги по билетам кафедры — обычные шаги в конце плана (без x), процент — по всем шагам */
  assert.equal(info.data.topics.filter(t=>t.x).length,0,'шагов «сверх плана» нет');
  assert.deepEqual(info.data.topics.map(t=>t.id).slice(-4),['figx','tocyl','lsx','monge'],'новые шаги — в конце плана (09.12: + «Теорема Монжа»)');
  assert.equal(info.data.topics.length,require('../lib/rk3/gen').MAIN.length);
  for(const id of ['figx','tocyl','lsx']) assert.equal((await c.call('GET','/api/rk3/task?id='+id+'&seed=5',undefined,{as:'a'})).status,402,'новый шаг '+id+' — по доступу, как остальные');
  assert.equal(info.data.topics[0].idea,undefined);   /* методика — только с доступом */
});

test('РК3: код на 5 мест — ровно пять аккаунтов, второй раз тем же аккаунтом нельзя, доступ открывает всё',async()=>{
  const {c}=await setup(); const code=await ownerCode(c,5);
  for(let i=1;i<=6;i++) await stud(c,100+i,'С'+i,'s'+i);
  for(let i=1;i<=5;i++){ const r=await c.call('POST','/api/rk3/redeem',{code},{as:'s'+i}); assert.equal(r.status,200,JSON.stringify(r.data)); assert.equal(r.data.left,5-i); }
  const r6=await c.call('POST','/api/rk3/redeem',{code},{as:'s6'}); assert.equal(r6.status,410); assert.match(r6.data.error,/места/);
  assert.equal((await c.call('POST','/api/rk3/redeem',{code},{as:'s1'})).status,409);
  let r=await c.call('GET','/api/rk3/task?id=csph&seed=9',undefined,{as:'s1'}); assert.equal(r.status,200); assert.ok(r.data.q.steps.length);
  for(const id of ['figx','tocyl','lsx']){ const x=await c.call('GET','/api/rk3/task?id='+id+'&seed=9',undefined,{as:'s1'}); assert.equal(x.status,200,id); assert.equal(x.data.q.type,id); assert.ok(x.data.T.idea&&!x.data.T.x,id); assert.ok(x.data.Q.pre.o.length>=2,id); }   /* код открывает и новые шаги */
  r=await c.call('GET','/api/rk3/ticket?seed=12',undefined,{as:'s2'}); assert.equal(r.status,200); assert.deepEqual(r.data.qs.map(q=>q.L),['А','Б','В']);
  assert.equal(r.data.qs.find(q=>q.L==='Б').pairL,'В');
  r=await c.call('GET','/api/rk3/set?kind=group&arg=B&seed=3',undefined,{as:'s3'}); assert.equal(r.status,200); assert.equal(r.data.qs.length,require('../lib/rk3/gen').MAIN.filter(T=>T.g==='B').length*2);   /* по 2 задачи на шаг части Б */
  r=await c.call('GET','/api/rk3/status',undefined,{as:'s1'}); assert.equal(r.data.access.via,'code'); assert.ok(r.data.access.until>c.clock.t);
  const adm=await c.call('GET','/api/admin/rk3',undefined,{as:'owner'}); assert.equal(adm.data.codes[0].used,5); assert.equal(adm.data.active,5);
  assert.equal((await c.call('GET','/api/admin/rk3',undefined,{as:'s1'})).status,403);
});

test('РК3: подбор кода упирается в лимит; отозванный код снимает доступ',async()=>{
  const {c}=await setup(); const code=await ownerCode(c,1); await stud(c,7,'Боря','b');
  let last; for(let i=0;i<9;i++) last=await c.call('POST','/api/rk3/redeem',{code:RK3.newCode()},{as:'b'});
  assert.equal(last.status,429);
  await stud(c,8,'Вера','v'); assert.equal((await c.call('POST','/api/rk3/redeem',{code},{as:'v'})).status,200);
  assert.equal((await c.call('GET','/api/rk3/task?id=fig',undefined,{as:'v'})).status,200);
  assert.equal((await c.call('POST','/api/admin/rk3/revoke',{code},{as:'owner'})).status,200);
  assert.equal((await c.call('GET','/api/rk3/task?id=fig',undefined,{as:'v'})).status,402);
});

const PHONE='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148', PHONE2='Mozilla/5.0 (Linux; Android 15; Pixel 9) Mobile Safari/537.36', LAPTOP='Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0';
test('РК3: аккаунт с доступом — один телефон и один компьютер: второй телефон закрывает первый, ноутбук остаётся',async()=>{
  const {c}=await setup(); const code=await ownerCode(c,1);
  assert.equal(RK3.devClass(PHONE),'m'); assert.equal(RK3.devClass(PHONE2),'m'); assert.equal(RK3.devClass(LAPTOP),'d');
  await c.yandex({id:'55',first_name:'Гоша'},{who:'p1',ua:PHONE}); assert.equal((await c.call('POST','/api/rk3/redeem',{code},{as:'p1'})).status,200);
  c.clock.t+=60e3; await c.yandex({id:'55',first_name:'Гоша'},{who:'l1',ua:LAPTOP});
  assert.equal((await c.call('GET','/api/rk3/status',undefined,{as:'p1'})).status,200);   /* телефон + ноутбук — оба работают */
  assert.equal((await c.call('GET','/api/rk3/status',undefined,{as:'l1'})).status,200);
  c.clock.t+=60e3; await c.yandex({id:'55',first_name:'Гоша'},{who:'p2',ua:PHONE2});
  const k=await c.call('GET','/api/rk3/status',undefined,{as:'p1'}); assert.equal(k.status,401); assert.equal(k.data.kicked,true); assert.match(k.data.error,/другом телефоне/);
  assert.equal((await c.call('GET','/api/rk3/status',undefined,{as:'l1'})).status,200);   /* ноутбук не тронут */
  assert.equal((await c.call('GET','/api/rk3/task?id=fig',undefined,{as:'p1'})).data.kicked,true);
  c.clock.t+=60e3; await c.yandex({id:'55',first_name:'Гоша'},{who:'l2',ua:LAPTOP});
  assert.equal((await c.call('GET','/api/rk3/status',undefined,{as:'l1'})).status,401);
  for(const w of ['p2','l2']) assert.equal((await c.call('GET','/api/rk3/status',undefined,{as:w})).status,200,w);
  /* аудит п. 2: токен с доступом, скопированный в другой браузер, не работает — сессия закрыта, у владельца она тоже закрыта до нового входа */
  const tk=(await c.call('GET','/api/rk3/status',undefined,{as:'p2'})); assert.equal(tk.status,200);
  let x=await c.call('GET','/api/rk3/status',undefined,{as:'p2',headers:{'user-agent':LAPTOP}}); assert.equal(x.status,401); assert.equal(x.data.kicked,true); assert.match(x.data.error,/другом браузере/);
  /* тот же браузер после обновления (другие номера версий) — работает */
  c.clock.t+=60e3; await c.yandex({id:'55',first_name:'Гоша'},{who:'p3',ua:PHONE2});
  assert.equal((await c.call('GET','/api/rk3/status',undefined,{as:'p3',headers:{'user-agent':PHONE2.replace(/\d+/g,'9')}})).status,200,'обновился браузер — не выкидывать');
  /* 05.12 (критика п. 18): ключ устройства. Страница шлёт x-dev-key — сессия привязывается к нему; потом «версия для ПК» (другой
     User-Agent) с тем же ключом не выкидывает, а скопированный токен в браузере с другим ключом — закрыт */
  { const K1='a'.repeat(32), K2='b'.repeat(32); c.clock.t+=60e3; await c.yandex({id:'55',first_name:'Гоша'},{who:'p4',ua:PHONE2});
    assert.equal((await c.call('GET','/api/rk3/status',undefined,{as:'p4',headers:{'user-agent':PHONE2,'x-dev-key':K1}})).status,200,'первый запрос с ключом — привязка');
    assert.equal((await c.call('GET','/api/rk3/status',undefined,{as:'p4',headers:{'user-agent':LAPTOP,'x-dev-key':K1}})).status,200,'«версия для ПК» с тем же ключом — не выкидывать');
    assert.equal((await c.call('GET','/api/rk3/status',undefined,{as:'p4',headers:{'user-agent':PHONE2}})).status,200,'без ключа (другой раздел) — проверка по User-Agent, тот же браузер');
    const y=await c.call('GET','/api/rk3/status',undefined,{as:'p4',headers:{'user-agent':PHONE2,'x-dev-key':K2}}); assert.equal(y.status,401,'токен в браузере с другим ключом — закрыт'); assert.equal(y.data.kicked,true);
    assert.equal(RK3.devKey({'x-dev-key':'не ключ'}),'','мусор вместо ключа не принимается'); }
  /* 05.12: 4 сети за 10 минут — ещё честно (Wi-Fi, LTE, Wi-Fi в метро, новый адрес оператора); 5-я разная IPv4-сеть за 10 минут — закрыта */
  for(const ip of ['31.1.0.5','95.2.0.7']) assert.equal((await c.call('GET','/api/rk3/status',undefined,{as:'l2',ip})).status,200,ip);
  assert.equal((await c.call('GET','/api/rk3/status',undefined,{as:'l2',ip:'31.1.9.9'})).status,200,'та же /16 — не новая сеть');
  assert.equal((await c.call('GET','/api/rk3/status',undefined,{as:'l2',ip:'188.3.0.1'})).status,200,'4-я сеть за 10 минут — ещё можно');
  assert.equal((await c.call('GET','/api/rk3/status',undefined,{as:'l2',ip:'46.4.0.1'})).status,401,'5-я сеть за 10 минут (10.1, 31.1, 95.2, 188.3, 46.4)');
  assert.match((await c.call('GET','/api/rk3/status',undefined,{as:'l2',ip:'46.4.0.1'})).data.error,/просто войди снова/);
  /* без доступа к РК3 устройств сколько угодно */
  for(const w of ['e1','e2','e3']) await c.yandex({id:'56',first_name:'Ева'},{who:w,ua:PHONE});
  for(const w of ['e1','e2','e3']) assert.equal((await c.call('GET','/api/rk3/status',undefined,{as:w})).status,200,w);
});

test('РК3: оплата сразу по СБП (QR — на странице ЮKassa); группа из 5 → доступ покупателю и 4 одноразовых промокода; повтор уведомления ничего не добавляет',async()=>{
  const {c,Y}=await setup(); await stud(c,77,'Дима','g');
  let r=await c.call('GET','/api/pay/plans?kind=rk3',undefined,{as:'anon'}); assert.deepEqual(r.data.plans.map(p=>p.rub),[199,499]);
  /* 05.12, решение автора: почта для чека обязательна (422-ФЗ) */
  r=await c.call('POST','/api/pay/create',{plan:'rk3_5'},{as:'g'}); assert.equal(r.status,400); assert.ok(r.data.needEmail,'без почты — просьба указать почту');
  r=await c.call('POST','/api/pay/create',{plan:'rk3_5',email:'не почта'},{as:'g'}); assert.equal(r.status,400);
  r=await c.call('POST','/api/pay/create',{plan:'rk3_5',email:'gena@example.ru'},{as:'g'}); assert.equal(r.status,200,JSON.stringify(r.data));
  const id=r.data.id; assert.match(r.data.url,/^https:\/\/yoomoney\.ru\/checkout\//); assert.equal(Y.P[id].body.payment_method_data.type,'sbp');
  assert.equal(Y.P[id].body.confirmation.return_url,'https://nachert1830.ru/new/#/ng/rk3/paid');
  assert.equal(Y.P[id].amount.value,'499.00');
  assert.equal((await c.call('GET','/api/pay/one?id='+id,undefined,{as:'g'})).data.status,'pending');
  await stud(c,79,'Чужой','x'); assert.equal((await c.call('GET','/api/pay/one?id='+id,undefined,{as:'x'})).status,404);   /* чужой платёж не видно */
  Y.P[id].status='succeeded'; Y.P[id].paid=true;
  assert.equal((await c.call('GET','/api/pay/one?id='+id,undefined,{as:'g'})).data.status,'succeeded');   /* страница узнаёт сама, без уведомления */
  await c.call('POST','/api/pay/yookassa',{object:{id}},{as:'yk'}); await c.call('POST','/api/pay/yookassa',{object:{id}},{as:'yk'});
  r=await c.call('GET','/api/rk3/status',undefined,{as:'g'}); assert.equal(r.data.access.via,'pay'); assert.equal(r.data.codes.length,4);
  assert.ok(r.data.codes.every(k=>k.seats===1&&k.used===0)); assert.equal(new Set(r.data.codes.map(k=>k.code)).size,4);
  await stud(c,78,'Женя','h'); assert.equal((await c.call('POST','/api/rk3/redeem',{code:r.data.codes[0].code},{as:'h'})).status,200);
  await stud(c,80,'Лёша','i'); assert.equal((await c.call('POST','/api/rk3/redeem',{code:r.data.codes[0].code},{as:'i'})).status,410);   /* промокод одноразовый */
  r=await c.call('GET','/api/rk3/status',undefined,{as:'g'}); assert.equal(r.data.codes[0].used,1); assert.equal(r.data.codes[0].names[0],'Женя');
  /* у кого уже есть доступ — все места уходят промокодами */
  r=await c.call('POST','/api/pay/create',{plan:'rk3_1',email:'st@example.ru'},{as:'g'}); Y.P[r.data.id].status='succeeded'; Y.P[r.data.id].paid=true;
  await c.call('GET','/api/pay/one?id='+r.data.id,undefined,{as:'g'});
  assert.equal((await c.call('GET','/api/rk3/status',undefined,{as:'g'})).data.codes.length,5);
  const adm=(await c.call('GET','/api/admin/rk3',undefined,{as:'owner'})).data; assert.equal(adm.rub,698); assert.equal(adm.payments,2);
});

test('РК3: магазин без онлайн-кассы отказал в чеке — платёж создаётся без чека; уведомление потерялось — таймер выдаёт доступ сам',async()=>{
  const {c,Y}=await setup(); Y.rejectReceipt=true; await stud(c,81,'Оля','o');
  let r=await c.call('POST','/api/pay/create',{plan:'rk3_1',email:'olya@example.ru'},{as:'o'}); assert.equal(r.status,200,JSON.stringify(r.data));
  const id=r.data.id; assert.equal(Y.P[id].body.receipt,undefined);
  { const pay=await c.store.get('payments',id); assert.equal(pay.noReceipt,true,'платёж помечен: чек не отправлен'); }
  Y.P[id].status='succeeded'; Y.P[id].paid=true;
  c.clock.t+=5*60e3; assert.equal(await c.app.sweepPay(),1);   /* никто не открыл страницу, уведомления не было — минутный таймер выдал сам */
  assert.equal((await c.call('GET','/api/pay/one?id='+id,undefined,{as:'o'})).data.status,'succeeded');
  assert.equal((await c.call('GET','/api/rk3/status',undefined,{as:'o'})).data.access.via,'pay');
  /* Pro по-прежнему требует почту для чека */
  assert.equal((await c.call('POST','/api/pay/create',{plan:'month'},{as:'o'})).status,400);
});

test('РК3: владелец создаёт код командой бота /rk3 5, чужой — нет',async()=>{
  const {c}=await setup();
  const say=async(id,text)=>(await c.hook({message:{from:{id,first_name:'X'},chat:{id},text}})).data;
  const m=await say(1000001,'/rk3 5 Иванов ИУ5-11Б'); assert.match(m.text,/RK3-[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}/); assert.match(m.text,/499 ₽/);
  const code=/RK3-[2-9A-Z-]{14}/.exec(m.text)[0];
  await stud(c,90,'Зоя','z'); assert.equal((await c.call('POST','/api/rk3/redeem',{code},{as:'z'})).status,200);
  assert.match((await say(1000001,'/rk3')).text,/мест занято — 1 из 5/);
  await c.login(5555,'Чужой',{who:'x'}); const x=await say(5555,'/rk3 10'); assert.ok(!x||!/RK3-/.test(x.text||''));
});

test('РК3: бесплатный доступ владельца выключен по умолчанию; /rk3 me on|off — только владелец',async()=>{
  const {c}=await setup();
  const say=async(id,text)=>(await c.hook({message:{from:{id,first_name:'X'},chat:{id},text}})).data;
  assert.equal((await c.call('GET','/api/rk3/status',undefined,{as:'owner'})).data.access,null,'по умолчанию владелец видит РК3 как студент');
  assert.equal((await c.call('GET','/api/rk3/task?id=tsph&seed=7',undefined,{as:'owner'})).status,402);
  assert.match((await say(1000001,'/rk3 me on')).text,/открыт бесплатно/);
  assert.equal((await c.call('GET','/api/rk3/status',undefined,{as:'owner'})).data.access.via,'admin');
  assert.equal((await c.call('GET','/api/rk3/task?id=tsph&seed=7',undefined,{as:'owner'})).status,200);
  assert.match((await say(1000001,'/rk3 me off')).text,/как студент/);
  assert.equal((await c.call('GET','/api/rk3/task?id=tsph&seed=7',undefined,{as:'owner'})).status,402);
  await c.login(5555,'Чужой',{who:'x'}); await say(5555,'/rk3 me on');
  assert.equal((await c.call('GET','/api/rk3/task?id=tsph&seed=7',undefined,{as:'owner'})).status,402,'чужой не включит');
  /* промокод работает и у владельца */
  const code=await ownerCode(c,1); assert.equal((await c.call('POST','/api/rk3/redeem',{code},{as:'owner'})).status,200);
  assert.equal((await c.call('GET','/api/rk3/task?id=tsph&seed=7',undefined,{as:'owner'})).status,200);
});

test('РК3: доступ — до конца семестра (10 февраля / 10 июля); контакт и ссылку СБП владелец задаёт из Telegram',async()=>{
  const at=s=>Date.parse(s);
  assert.equal(new Date(RK3.semesterEnd(at('2026-10-17T10:00:00Z'))).toISOString().slice(0,10),'2027-02-10');
  assert.equal(new Date(RK3.semesterEnd(at('2027-01-20T10:00:00Z'))).toISOString().slice(0,10),'2027-02-10');
  assert.equal(new Date(RK3.semesterEnd(at('2027-03-01T10:00:00Z'))).toISOString().slice(0,10),'2027-07-10');
  const {c}=await setup();
  const say=async(id,text)=>(await c.hook({message:{from:{id,first_name:'X'},chat:{id},text}})).data;
  let i=(await c.call('GET','/api/rk3/info',undefined,{as:'anon'})).data; assert.equal(i.contact,'@andrew18m'); assert.equal(i.sbp,'');
  assert.match((await say(1000001,'/rk3 contact @mathanov_rk')).text,/@mathanov_rk/);
  assert.match((await say(1000001,'/rk3 pay javascript:alert(1)')).text,/Пришли ссылку/);
  assert.match((await say(1000001,'/rk3 pay https://qr.nspk.ru/AS1000ABCDEF')).text,/qr\.nspk\.ru/);
  i=(await c.call('GET','/api/rk3/info',undefined,{as:'anon'})).data; assert.equal(i.contact,'@mathanov_rk'); assert.equal(i.sbp,'https://qr.nspk.ru/AS1000ABCDEF');
  assert.equal(new Date(i.until).toISOString().slice(0,10),'2027-02-10');
  await c.login(5555,'Чужой',{who:'x'}); const x=await say(5555,'/rk3 pay https://evil.example/pay'); assert.ok(!x||!/evil/.test(x.text||''));
  assert.equal((await c.call('GET','/api/rk3/info',undefined,{as:'anon'})).data.sbp,'https://qr.nspk.ru/AS1000ABCDEF');
});

test('РК3: шаги со входом (по умолчанию шаг 1) и «Скоро» — владелец меняет из Telegram без развёртывания',async()=>{
  const {c}=await setup();
  const say=async(id,text)=>(await c.hook({message:{from:{id,first_name:'X'},chat:{id},text}})).data;
  let i=(await c.call('GET','/api/rk3/info',undefined,{as:'anon'})).data; assert.deepEqual(i.member,['perp']); assert.deepEqual(i.free,['perp']); assert.equal(i.soon,false);
  /* шаг 1 — без входа (аудит п. 20): задача с разбором приходит гостю; остальные шаги гостю — 401 */
  let r=await c.call('GET','/api/rk3/task?id=perp&seed=7',undefined,{as:'anon'}); assert.equal(r.status,200); assert.ok(r.data.q&&r.data.q.steps&&r.data.q.steps.length>0);
  assert.equal((await c.call('GET','/api/rk3/task?id=fig&seed=7',undefined,{as:'anon'})).status,401);
  await stud(c,7,'Ира','i');
  assert.equal((await c.call('GET','/api/rk3/task?id=perp&seed=7',undefined,{as:'i'})).status,200);
  for(const id of ['fig','apex','tsph','tcone','ttor','lsurf','proj','csph','pl','esph']) assert.equal((await c.call('GET','/api/rk3/task?id='+id+'&seed=7',undefined,{as:'i'})).status,402,id);
  for(const p of ['/api/rk3/ticket','/api/rk3/set?kind=topic&arg=perp','/api/rk3/set?kind=all','/api/rk3/topics']) assert.equal((await c.call('GET',p,undefined,{as:'i'})).status,402,p);
  /* бесплатному аккаунту — свой лимит, ниже платного: 60 задач в час */
  let n=0; for(let k=0;k<70;k++){ if((await c.call('GET','/api/rk3/task?id=perp&seed='+(100+k),undefined,{as:'i'})).status===429){ n=k; break; } }
  assert.ok(n>=55&&n<=61,'лимит в час: '+n);
  /* набор шагов со входом */
  assert.match((await say(1000001,'/rk3 open')).text,/после входа бесплатно: шаг 1\./);
  assert.match((await say(1000001,'/rk3 open perp,tsph')).text,/шаг 1, шаг 4/);
  await stud(c,8,'Оля','o');
  assert.equal((await c.call('GET','/api/rk3/task?id=tsph&seed=7',undefined,{as:'o'})).status,200);
  assert.match((await say(1000001,'/rk3 open чтото')).text,/Не узнал/);
  assert.match((await say(1000001,'/rk3 open off')).text,/бесплатно: ничего/);
  assert.equal((await c.call('GET','/api/rk3/task?id=tsph&seed=7',undefined,{as:'o'})).status,402);
  assert.equal((await c.call('GET','/api/rk3/task?id=perp&seed=7',undefined,{as:'o'})).status,200,'шаг 1 открыт всем при любом /rk3 open');
  assert.match((await say(1000001,'/rk3 open reset')).text,/шаг 1\./);
  /* аудит п. 7: журнал настроек — /rk3 показывает текущее состояние и последние изменения с автором */
  const st=(await say(1000001,'/rk3')).text; assert.match(st,/Настройки: шаги со входом/); assert.match(st,/Последние изменения:[\s\S]*member: [^\n]*→ по умолчанию \(tg:1000001/);
  assert.deepEqual((await c.call('GET','/api/rk3/info',undefined,{as:'anon'})).data.member,['perp']);
  /* «Скоро» ↔ продажа */
  assert.match((await say(1000001,'/rk3 soon')).text,/«Скоро»/);
  assert.match((await say(1000001,'/rk3 soon off')).text,/Открыть доступ/); assert.equal((await c.call('GET','/api/rk3/info',undefined,{as:'anon'})).data.soon,false);
  assert.match((await say(1000001,'/rk3 soon on')).text,/«Скоро»/); assert.equal((await c.call('GET','/api/rk3/info',undefined,{as:'anon'})).data.soon,true);
  await c.login(5555,'Чужой',{who:'x'}); for(const t of ['/rk3 open all','/rk3 soon off']){ const x=await say(5555,t); assert.ok(!x||!/после входа бесплатно:|Открыть доступ/.test(x.text||''),t); }
  assert.equal((await c.call('GET','/api/rk3/info',undefined,{as:'anon'})).data.soon,true);
  /* переменные задают значения по умолчанию */
  assert.deepEqual(RK3.fromEnv({RK3_MEMBER:'perp, ttor ,nope'}).member,['perp','ttor']); assert.deepEqual(RK3.fromEnv({RK3_MEMBER:'off'}).member,[]); assert.equal(RK3.fromEnv({}).member,null);
  assert.equal(RK3.fromEnv({RK3_SOON:'off'}).soon,false); assert.equal(RK3.fromEnv({RK3_SOON:'on'}).soon,true); assert.equal(RK3.fromEnv({}).soon,false);
});

test('РК3: возврат денег забирает купленное — доступ покупателя и коды из этой оплаты; поддельное уведомление о возврате не действует',async()=>{
  const {c,Y}=await setup(); await stud(c,91,'Таня','g'); await stud(c,92,'Петя','h');
  let r=await c.call('POST','/api/pay/create',{plan:'rk3_5',email:'st@example.ru'},{as:'g'}); const id=r.data.id; Y.P[id].status='succeeded'; Y.P[id].paid=true;
  await c.call('POST','/api/pay/yookassa',{event:'payment.succeeded',object:{id}},{as:'yk'});
  const st=(await c.call('GET','/api/rk3/status',undefined,{as:'g'})).data; assert.equal(st.access.via,'pay');
  assert.equal((await c.call('POST','/api/rk3/redeem',{code:st.codes[0].code},{as:'h'})).status,200);
  /* уведомление о возврате, которого в ЮKassa нет, — ничего не меняет */
  await c.call('POST','/api/pay/yookassa',{event:'refund.succeeded',object:{id:'rf-0000000001',payment_id:id,status:'succeeded'}},{as:'yk'});
  assert.ok((await c.call('GET','/api/rk3/status',undefined,{as:'g'})).data.access);
  /* частичный возврат — доступ остаётся */
  Y.F={'rf-0000000001':{id:'rf-0000000001',status:'succeeded',payment_id:id,amount:{value:'100.00',currency:'RUB'}}}; Y.P[id].refunded_amount={value:'100.00',currency:'RUB'};
  await c.call('POST','/api/pay/yookassa',{event:'refund.succeeded',object:{id:'rf-0000000001'}},{as:'yk'});
  assert.ok((await c.call('GET','/api/rk3/status',undefined,{as:'g'})).data.access,'частичный возврат');
  /* полный возврат — доступа нет ни у покупателя, ни у вошедшего по коду из этой оплаты; оставшиеся коды отозваны */
  Y.F['rf-0000000002']={id:'rf-0000000002',status:'succeeded',payment_id:id,amount:{value:'399.00',currency:'RUB'}}; Y.P[id].refunded_amount={value:'499.00',currency:'RUB'};
  await c.call('POST','/api/pay/yookassa',{event:'refund.succeeded',object:{id:'rf-0000000002'}},{as:'yk'});
  assert.equal((await c.call('GET','/api/rk3/status',undefined,{as:'g'})).data.access,null);
  assert.equal((await c.call('GET','/api/rk3/status',undefined,{as:'h'})).data.access,null);
  await stud(c,93,'Оля','i'); assert.notEqual((await c.call('POST','/api/rk3/redeem',{code:st.codes[1].code},{as:'i'})).status,200,'отозванный код');
  assert.equal((await c.call('GET','/api/admin/pay',undefined,{as:'owner'})).data.refunded,1);
});

test('РК3: удаление аккаунта — нет памяти Наставника и журнала вопросов, имя в кодах заменено, оплата осталась для учёта без почты',async()=>{
  const {c,Y}=await setup(); await stud(c,95,'Света','g'); await stud(c,96,'Рома','h');
  let r=await c.call('POST','/api/pay/create',{plan:'rk3_5',email:'sveta@example.ru'},{as:'g'}); const id=r.data.id; Y.P[id].status='succeeded'; Y.P[id].paid=true;
  await c.call('GET','/api/pay/one?id='+id,undefined,{as:'g'});
  const code=(await c.call('GET','/api/rk3/status',undefined,{as:'g'})).data.codes[0].code; await c.call('POST','/api/rk3/redeem',{code},{as:'h'});
  const uid=(await c.store.scan('payments'))[0].userId, hid=(await c.store.scan('users',u=>u.name==='Рома'))[0].id;
  await c.store.put('ratelimit',{id:'rk3mem:'+uid,ls:[['perp','почему h?',1]],exp:c.clock.t+864e5});
  await c.store.put('mmlog',{id:'log-1',ts:c.clock.t,src:'rk3',q:'почему h?',mk:'rk3mem:'+uid});
  await c.call('POST','/api/me/delete',{confirm:'УДАЛИТЬ'},{as:'h'});
  assert.deepEqual((await c.call('GET','/api/rk3/status',undefined,{as:'g'})).data.codes[0].names,['удалён']);
  assert.equal(JSON.stringify(await c.store.scan('rk3codes')).includes(hid),false);
  assert.equal((await c.call('POST','/api/me/delete',{confirm:'УДАЛИТЬ'},{as:'g'})).status,200);
  assert.equal(await c.store.get('ratelimit','rk3mem:'+uid),null); assert.equal((await c.store.scan('mmlog')).length,0);
  const p=(await c.store.scan('payments'))[0]; assert.equal(p.userId,'удалён'); assert.equal(p.email,''); assert.equal(p.rub,499);
});

test('Генератор РК3: номер задачи смешан с солью — утёкшая версия по тем же номерам даёт другие числа (аудит п. 1)',()=>{
  const {execFileSync}=require('child_process');
  const run=salt=>execFileSync(process.execPath,['-e',"const G=require('./lib/rk3/gen');process.stdout.write(JSON.stringify(['perp','fig','tsph','pl'].map(id=>G.make(id,4242).coords||G.make(id,4242).cond)))"],{cwd:__dirname+'/..',env:Object.assign({},process.env,{RK3_SEED_SALT:salt})}).toString();
  const a=run('a'), b=run('b'); assert.notEqual(a,b,'другая соль — другие задачи'); assert.equal(a,run('a'),'та же соль — те же задачи (номер в адресе воспроизводим)');
  /* без соли (как в утёкшей версии) мешалка — тождественная; встроенная соль от неё отличается */
  assert.ok(require('../lib/rk3/gen').SALT>0);
});

/* критика 05.12: подозрение автора — «≤ 3 сетей за 30 минут» выкидывает честного в метро. Дорога в вуз с телефона: дома Wi-Fi (IPv4 и IPv6),
   LTE (IPv4 и IPv6), Wi-Fi в вагоне, после тоннеля новый адрес оператора, Wi-Fi вуза — запрос каждые 2–4 минуты. Сессия жива всю дорогу */
test('РК3: дорога в метро (Wi-Fi ↔ LTE, IPv4 и IPv6, новый адрес после тоннеля) не закрывает сессию; 5 человек одновременно — закрывает',()=>{
  const t0=1e12; const s={ua:'',nets:[]}, UA={'user-agent':'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Mobile/15E148 Safari/604.1'};
  const route=[['85.140.1.2',0],['2a02:6b8:1::5',1],['85.140.1.9',3],['176.59.4.4',5],['2a00:1fa0:3::1',6],['176.59.9.1',8],['94.25.1.1',11],['85.26.7.7',13],
    ['176.59.20.2',15],['31.173.2.2',18],['2a00:1fa0:4::2',19],['95.165.1.1',22],['85.140.3.3',25],['176.59.1.1',28],['212.0.1.1',31],['2a02:6b8:2::1',33]];
  for(const [ip,m] of route){ const r=RK3.guard(s,{headers:UA,ip},t0+m*60e3); assert.ok(!(r&&r.kick),'выкинуло на '+ip+' (минута '+m+')'); if(r&&r.set) Object.assign(s,r.set); }
  /* один токен у пятерых в разных местах: каждый берёт задачу раз в пару минут */
  const g={ua:'',nets:[]}, ips=['85.140.1.1','176.59.2.2','94.25.3.3','95.165.4.4','31.173.5.5']; let kicked=false;
  for(let m=0;m<10&&!kicked;m++) for(const ip of ips){ const r=RK3.guard(g,{headers:UA,ip},t0+m*60e3+ips.indexOf(ip)*1e3); if(r&&r.kick){ kicked=true; break; } if(r&&r.set) Object.assign(g,r.set); }
  assert.ok(kicked,'пятеро с одного аккаунта — должно закрыть');
});

/* критика 05.12: срок доступа — как в оферте (п. 2): с 11 июля по 10 февраля — до 10 февраля, с 11 февраля по 10 июля — до 10 июля (23:59 МСК) */
test('РК3: срок доступа по оферте — в том числе покупка 11–31 июля (раньше срок выходил уже прошедшим)',()=>{
  const msk=s=>Date.parse(s+'+03:00'), end=s=>new Date(RK3.semesterEnd(msk(s))+3*3600e3).toISOString().slice(0,10);
  assert.equal(end('2026-07-15T12:00:00'),'2027-02-10'); assert.equal(end('2026-07-11T00:00:01'),'2027-02-10'); assert.equal(end('2026-07-31T23:00:00'),'2027-02-10');
  assert.equal(end('2026-12-05T12:00:00'),'2027-02-10'); assert.equal(end('2027-02-10T23:00:00'),'2027-02-10'); assert.equal(end('2027-02-11T00:00:01'),'2027-07-10');
  assert.equal(end('2027-07-10T23:59:00'),'2027-07-10'); assert.equal(end('2026-08-01T10:00:00'),'2027-02-10');
  for(let d=0;d<730;d++){ const t=msk('2026-01-01T12:00:00')+d*864e5; assert.ok(RK3.semesterEnd(t)>t,'срок в прошлом: '+new Date(t).toISOString()); }
});

/* критика 05.12: деньги списаны, а выдача доступа упала (сбой базы на записи промокода) — платёж не «застревает» оплаченным без доступа:
   он снова «ожидает», и следующая проверка страницы оплаты выдаёт доступ */
test('РК3: сбой базы при выдаче доступа после оплаты — повторная проверка выдаёт доступ',async()=>{
  const {c,Y}=await setup(); await stud(c,88,'Лена','fl');
  const r=await c.call('POST','/api/pay/create',{plan:'rk3_5',email:'st@example.ru'},{as:'fl'}); const id=r.data.id; Y.P[id].status='succeeded'; Y.P[id].paid=true;
  const put=c.store.put.bind(c.store); let boom=1; c.store.put=async(t,...a)=>{ if(t==='rk3codes'&&boom){ boom=0; throw new Error('сбой базы'); } return put(t,...a); };
  await c.call('GET','/api/pay/one?id='+id,undefined,{as:'fl'});
  assert.equal((await c.store.get('payments',id)).status,'pending','после сбоя платёж снова ждёт выдачи');
  const x=await c.call('GET','/api/pay/one?id='+id,undefined,{as:'fl'}); assert.equal(x.data.status,'succeeded');
  const st=await c.call('GET','/api/rk3/status',undefined,{as:'fl'}); assert.ok(st.data.access,'доступ выдан'); assert.ok(st.data.codes.reduce((n,k)=>n+k.seats,0)>=4,'промокоды на места есть');
});
/* 04.12: оплатил, но на страницу «Проверяю оплату» не вернулся (банк открыл другую вкладку), уведомление ЮKassa потерялось —
   любой заход в РК3 (/api/rk3/status) сам перечитывает платёж и открывает доступ, не дожидаясь таймера */
test('РК3: оплата без возврата на сайт и без уведомления — доступ открывается при следующем заходе в РК3',async()=>{
  const {c,Y}=await setup(); await stud(c,78,'Оля','o');
  const id=(await c.call('POST','/api/pay/create',{plan:'rk3_1',email:'olya@example.ru'},{as:'o'})).data.id;
  assert.equal((await c.call('GET','/api/rk3/status',undefined,{as:'o'})).data.access,null);
  Y.P[id].status='succeeded'; Y.P[id].paid=true;
  const a=(await c.call('GET','/api/rk3/status',undefined,{as:'o'})).data.access; assert.ok(a&&a.until>c.clock.t,'доступ открыт сразу');
});
/* 04.12: перепроверка оплат — до Telegram и Штаба: даже если они падают или съедают время функции, оплата засчитывается */
test('РК3: таймер засчитывает оплату, даже когда рассылка и Штаб падают',async()=>{
  const {c,Y}=await setup(); await stud(c,82,'Петя','p');
  const id=(await c.call('POST','/api/pay/create',{plan:'rk3_1',email:'petya@example.ru'},{as:'p'})).data.id; Y.P[id].status='succeeded'; Y.P[id].paid=true;
  c.clock.t+=5*60e3; c.store.scan=(orig=>async(tb,f)=>{ if(tb==='users') throw new Error('сбой после оплат'); return orig(tb,f); })(c.store.scan);
  await c.app.remind(c.clock.t).catch(()=>{});   /* remind падает на рассылке — оплата уже засчитана до неё */
  assert.equal((await c.store.get('payments',id)).status,'succeeded');
});

/* 06.12, жалоба владельца: «оплатил 499 ₽ — промокодов нет». Три причины: владельцу /api/rk3/status отдавал пустой список кодов;
   страница оплаты получала «оплачено» раньше, чем коды записаны; на главной РК3 купившему их не было видно (сайт). */
test('РК3: владелец оплатил группу — видит свои 4 промокода; «оплачено» — только когда коды записаны; /rk3 codes — кто оплатил и его коды',async()=>{
  const {c,Y}=await setup();
  const say=async(id,text)=>(await c.hook({message:{from:{id,first_name:'X'},chat:{id},text}})).data;
  let r=await c.call('POST','/api/pay/create',{plan:'rk3_5',email:'own@example.ru'},{as:'owner'}); const id=r.data.id;
  Y.P[id].status='succeeded'; Y.P[id].paid=true;
  /* выдача ещё идёт: платёж уже «занят», кодов ещё нет — странице рано говорить «оплачено» */
  await c.store.update('payments',id,{status:'succeeded',paidAt:Date.now()});
  assert.equal((await c.call('GET','/api/pay/one?id='+id,undefined,{as:'owner'})).data.status,'pending');
  await c.store.update('payments',id,{status:'pending',paidAt:null});
  assert.equal((await c.call('GET','/api/pay/one?id='+id,undefined,{as:'owner'})).data.status,'succeeded');
  r=await c.call('GET','/api/rk3/status',undefined,{as:'owner'}); assert.equal(r.data.codes.length,4,'владелец видит свои промокоды');
  /* с включённым бесплатным доступом владельца — коды всё равно видны */
  await say(1000001,'/rk3 me on'); assert.equal((await c.call('GET','/api/rk3/status',undefined,{as:'owner'})).data.codes.length,4);
  const m=(await say(1000001,'/rk3 codes')).text; assert.match(m,/499 ₽/); assert.match(m,/own@example\.ru/); assert.equal((m.match(/RK3-[2-9A-Z-]{14}/g)||[]).length,4);
});

test('РК3: у купившего доступ уже есть — вторая оплата без уведомления засчитывается при заходе в РК3, промокоды видны сразу',async()=>{
  const {c,Y}=await setup(); await stud(c,95,'Вика','v');
  await c.call('POST','/api/rk3/redeem',{code:await ownerCode(c,1)},{as:'v'});
  const r=await c.call('POST','/api/pay/create',{plan:'rk3_5',email:'v@example.ru'},{as:'v'}); Y.P[r.data.id].status='succeeded'; Y.P[r.data.id].paid=true;
  assert.equal((await c.call('GET','/api/rk3/status',undefined,{as:'v'})).data.codes.length,5);
});
