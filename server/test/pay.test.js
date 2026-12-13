/* Мармелад Pro (server/lib/pay.js) и тарифы Мармелада (server/lib/mm): платёж ЮKassa, выдача доступа только по перепроверенному
   платежу, продление, лимиты бесплатных ответов, «Проверь мой лист» (Pro / одна пробная, точки — только из эталона). ЮKassa и модели — заглушки. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const PAY=require('../lib/pay'), MM=require('../lib/mm');
const YK='https://api.yookassa.ru/v3', PX='https://api.proxyapi.ru/v1/chat/completions', DAY=864e5;
const JPG='data:image/jpeg;base64,'+Buffer.from('фото листа').toString('base64');
function yk(){ const P={}, F={}, calls=[]; let n=0, model=null;
  return {P,F,calls,setModel:f=>{ model=f; },net:async(url,o)=>{ calls.push({url,o});
    if(url===YK+'/payments'&&o.method==='POST'){ const b=JSON.parse(o.body), id='pay-'+String(++n).padStart(10,'0'); P[id]={id,status:'pending',paid:false,amount:b.amount,metadata:b.metadata,receipt:b.receipt};
      return {status:200,json:{id,status:'pending',confirmation:{type:'redirect',confirmation_url:'https://yoomoney.ru/checkout/'+id}}}; }
    if(url.startsWith(YK+'/payments/')){ const p=P[url.split('/').pop()]; return p?{status:200,json:p}:{status:404,json:{}}; }
    if(url.startsWith(YK+'/refunds/')){ const f=F[url.split('/').pop()]; return f?{status:200,json:f}:{status:404,json:{}}; }
    if(url===PX&&model) return {status:200,json:{choices:[{message:{content:JSON.stringify(model(JSON.parse(o.body)))}}],usage:{prompt_tokens:3000,completion_tokens:200}}};
    return null; }}; }
async function setup(env){ const Y=yk(); const c=club({cfg:{openSignup:true,pay:PAY.fromEnv(Object.assign({YOOKASSA_SHOP_ID:'123',YOOKASSA_SECRET:'sk'},env||{})),mm:MM.fromEnv({PROXYAPI_KEY:'px',FOREIGN_AI:'on',MM_FREE_DAY:'2'})},net:Y.net});
  await c.owner(); await c.yandex({id:'9101',first_name:'Аня'},{who:'a'}); return {c,Y}; }

test('Pro: платёж создаётся с чеком; доступ — только после перепроверки платежа в ЮKassa, один раз; продление складывается',async()=>{
  const {c,Y}=await setup();
  assert.equal((await c.call('POST','/api/pay/create',{plan:'month'},{as:'a'})).status,400);   /* без почты для чека */
  let r=await c.call('POST','/api/pay/create',{plan:'month',email:'anya@example.ru'},{as:'a'});
  assert.equal(r.status,200); assert.match(r.data.url,/^https:\/\/yoomoney\.ru\/checkout\//); const id=r.data.id;
  assert.equal(Y.P[id].amount.value,'299.00'); assert.equal(Y.P[id].receipt.customer.email,'anya@example.ru'); assert.equal(Y.P[id].receipt.items[0].vat_code,1);
  /* поддельное уведомление «оплачено», а в ЮKassa платёж ещё pending — доступа нет */
  await c.call('POST','/api/pay/yookassa',{event:'payment.succeeded',object:{id,status:'succeeded'}},{as:'yk',headers:{origin:'https://evil.example'}});
  assert.equal((await c.call('GET','/api/pay/status',undefined,{as:'a'})).data.pro,null);
  /* оплачено по-настоящему */
  Y.P[id].status='succeeded'; Y.P[id].paid=true;
  r=await c.call('POST','/api/pay/yookassa',{event:'payment.succeeded',object:{id}},{as:'yk',headers:{origin:'https://yookassa.ru'}}); assert.equal(r.status,200);
  const s1=(await c.call('GET','/api/pay/status',undefined,{as:'a'})).data.pro; assert.equal(s1.plan,'month'); assert.ok(s1.until>c.clock.t+30*DAY);
  await c.call('POST','/api/pay/yookassa',{object:{id}},{as:'yk'});   /* повтор уведомления — срок не растёт */
  assert.equal((await c.call('GET','/api/pay/status',undefined,{as:'a'})).data.pro.until,s1.until);
  /* второй платёж — семестр — продлевает от конца текущей подписки; уведомление не пришло — статус сам перечитает платёж */
  r=await c.call('POST','/api/pay/create',{plan:'semester',email:'anya@example.ru'},{as:'a'}); Y.P[r.data.id].status='succeeded'; Y.P[r.data.id].paid=true;
  c.clock.t+=1*DAY; const s2=(await c.call('GET','/api/pay/status',undefined,{as:'a'})).data.pro;
  assert.equal(s2.plan,'semester'); assert.equal(s2.until,s1.until+150*DAY);   /* семестр добавлен к концу месяца, а не к сегодня */
});
test('Pro: платёж с чужой суммой или чужим пользователем не даёт доступа; без магазина оплата выключена',async()=>{
  const {c,Y}=await setup(); const r=await c.call('POST','/api/pay/create',{plan:'month',email:'a@b.ru'},{as:'a'}), id=r.data.id;
  Y.P[id].status='succeeded'; Y.P[id].paid=true; Y.P[id].amount={value:'1.00',currency:'RUB'};
  await c.call('POST','/api/pay/yookassa',{object:{id}},{as:'yk'}); assert.equal((await c.call('GET','/api/pay/status',undefined,{as:'a'})).data.pro,null);
  const off=club({cfg:{openSignup:true,pay:PAY.fromEnv({})}}); await off.owner(); await off.yandex({id:'9102',first_name:'Б'},{who:'b'});
  assert.equal((await off.call('POST','/api/pay/create',{plan:'month',email:'a@b.ru'},{as:'b'})).status,503);
  assert.equal((await off.call('GET','/api/pay/plans')).data.plans.length,2);
});
test('Мармелад: бесплатно — N ответов старшей модели в день, дальше 402 с предложением Pro; с Pro лимит выше; выученное бесплатно всегда',async()=>{
  const {c,Y}=await setup(); Y.setModel(()=>({answer:'Эпюр — чертёж, на котором плоскости проекций совмещены в одну плоскость.',topic:null}));
  const ask=(q,as)=>c.call('POST','/api/mm/ask',{q,consent:true},{as:as||'anon',ip:'10.5.5.5'});
  assert.equal((await ask('что такое эпюр')).status,200); assert.equal((await ask('линия связи горизонталь')).status,200);
  let r=await ask('конкурирующие точки видимость'); assert.equal(r.status,402); assert.equal(r.data.pro,true);
  assert.equal((await ask('эпюр что такое')).data.cached,true);   /* выученное — без лимита */
  /* Аня с Pro: лимит Pro */
  const p=await c.call('POST','/api/pay/create',{plan:'month',email:'a@b.ru'},{as:'a'}); Y.P[p.data.id].status='succeeded'; Y.P[p.data.id].paid=true; await c.call('GET','/api/pay/status',undefined,{as:'a'});
  for(const q of ['следы прямой как найти','натуральная величина отрезка','фронталь плоскости уровня']) assert.equal((await ask(q,'a')).status,200);
});
test('«Проверь мой лист»: согласие, одна пробная проверка, Pro — дальше; точки не из эталона отбрасываются',async()=>{
  const {c,Y}=await setup(); Y.setModel(()=>({readable:true,findings:[{point:'K₁',view:'front',problem:'K₁″ не на A″B″'},{point:'Z9',view:'top',problem:'выдуманная точка'}],overall:'Ошибка в K₁.'}));
  const send=()=>c.call('POST','/api/mm/sheet',{dz:'ng5',n:1,photo:JPG,ref:JPG},{as:'a'});
  assert.equal((await send()).status,403);   /* нет согласия на зарубежную модель */
  await c.call('POST','/api/me/profile',{ai:true},{as:'a'});
  let r=await send(); assert.equal(r.status,200); assert.equal(r.data.findings.length,1); assert.equal(r.data.findings[0].point,'K₁'); assert.equal(r.data.trialUsed,true);
  assert.equal((await send()).status,402);   /* пробная использована */
  const p=await c.call('POST','/api/pay/create',{plan:'month',email:'a@b.ru'},{as:'a'}); Y.P[p.data.id].status='succeeded'; Y.P[p.data.id].paid=true; await c.call('GET','/api/pay/status',undefined,{as:'a'});
  r=await send(); assert.equal(r.status,200); assert.equal(r.data.pro,true);
  assert.equal((await c.call('POST','/api/mm/sheet',{dz:'ng9',n:1,photo:JPG,ref:JPG},{as:'a'})).status,400);
  assert.equal((await c.call('POST','/api/mm/sheet',{dz:'ng5',n:1,photo:'data:text/html;base64,AAAA',ref:JPG},{as:'a'})).status,400);
});

test('Pro: два уведомления одновременно продлевают один раз; платёж не в рублях не даёт доступа; полный возврат укорачивает подписку',async()=>{
  const {c,Y}=await setup(); let r=await c.call('POST','/api/pay/create',{plan:'month',email:'a@b.ru'},{as:'a'}); const id=r.data.id;
  Y.P[id].status='succeeded'; Y.P[id].paid=true; Y.P[id].amount={value:'299.00',currency:'USD'};
  await c.call('POST','/api/pay/yookassa',{object:{id}},{as:'yk'}); assert.equal((await c.call('GET','/api/pay/status',undefined,{as:'a'})).data.pro,null,'валюта');
  Y.P[id].amount={value:'299.00',currency:'RUB'};
  await Promise.all([c.call('POST','/api/pay/yookassa',{object:{id}},{as:'yk'}),c.call('POST','/api/pay/yookassa',{object:{id}},{as:'yk'})]);
  const s1=(await c.call('GET','/api/pay/status',undefined,{as:'a'})).data.pro; assert.ok(s1.until<c.clock.t+32*DAY,'продлено один раз');
  Y.F['rf-pro-00001']={id:'rf-pro-00001',status:'succeeded',payment_id:id,amount:{value:'299.00',currency:'RUB'}}; Y.P[id].refunded_amount={value:'299.00',currency:'RUB'};
  await c.call('POST','/api/pay/yookassa',{event:'refund.succeeded',object:{id:'rf-pro-00001'}},{as:'yk'});
  await c.call('POST','/api/pay/yookassa',{event:'refund.succeeded',object:{id:'rf-pro-00001'}},{as:'yk'});   /* повтор — не укорачивает второй раз */
  assert.equal((await c.call('GET','/api/pay/status',undefined,{as:'a'})).data.pro,null);
});
test('Pro: два разных платежа, подтверждённые одновременно, продлевают оба',async()=>{
  const {c,Y}=await setup(), ids=[];
  for(let i=0;i<2;i++){ const r=await c.call('POST','/api/pay/create',{plan:'month',email:'a@b.ru'},{as:'a'}); ids.push(r.data.id); Y.P[r.data.id].status='succeeded'; Y.P[r.data.id].paid=true; }
  await Promise.all(ids.map(id=>c.call('POST','/api/pay/yookassa',{object:{id}},{as:'yk'})));
  const s=(await c.call('GET','/api/pay/status',undefined,{as:'a'})).data.pro; assert.ok(s.until>=c.clock.t+62*DAY,'оба месяца засчитаны');
});
/* 04.12: «оплатил, а доступа нет» — владелец пишет боту /pays: застрявшие платежи перечитываются, выдаются, остальные объяснены */
test('Бот /pays: старый (неделя) оплаченный платёж выдаётся, отменённый объяснён; не владельцу — нет',async()=>{
  const {c,Y}=await setup(); const say=async(id,text)=>(await c.hook({message:{from:{id,first_name:'X'},chat:{id},text}})).data;
  const a=(await c.call('POST','/api/pay/create',{plan:'month',email:'anya@example.ru'},{as:'a'})).data.id;
  const b=(await c.call('POST','/api/pay/create',{plan:'semester',email:'anya@example.ru'},{as:'a'})).data.id;
  c.clock.t+=7*DAY; Y.P[a].status='succeeded'; Y.P[a].paid=true; Y.P[b].status='canceled'; Y.P[b].cancellation_details={reason:'expired_on_confirmation'};
  const m=await say(1000001,'/pays'); assert.match(m.text,/выдано сейчас 1/); assert.match(m.text,/доступ выдан сейчас/); assert.match(m.text,/canceled.*expired_on_confirmation/);
  assert.equal((await c.call('GET','/api/pay/status',undefined,{as:'a'})).data.pro.plan,'month');
  const x=await say(5555,'/pays'); assert.ok(!x||!/Оплаты за/.test(x.text||''));
});
