/* Аудит п.3–4: фоновые задачи не сканируют таблицы без нужды; пользовательские пути — без Scan. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const {memoryStore}=require('../lib/store/memory');
const PAY=require('../lib/pay');
const YK='https://api.yookassa.ru/v3', MIN=6e4, DAY=864e5;
function spy(){ const s=memoryStore(null), n={}; const o=Object.assign({},s); o.scan=async(t,f)=>{ n[t]=(n[t]||0)+1; return s.scan(t,f); }; o.n=n; o.raw=s; return o; }
function yk(){ const P={}; let k=0; return {P,net:async(url,o)=>{
  if(url===YK+'/payments'&&o.method==='POST'){ const b=JSON.parse(o.body), id='pay-'+String(++k).padStart(10,'0'); P[id]={id,status:'pending',paid:false,amount:b.amount,metadata:b.metadata};
    return {status:200,json:{id,status:'pending',confirmation:{type:'redirect',confirmation_url:'https://yoomoney.ru/c/'+id}}}; }
  if(url.startsWith(YK+'/payments/')){ const p=P[url.split('/').pop()]; return p?{status:200,json:p}:{status:404,json:{}}; } return null; }}; }

test('п.3: sweep сканирует payments только при наличии pending и не чаще раза в 5 минут',async()=>{
  const st=spy(), Y=yk(), c=club({store:st,cfg:{openSignup:true,pay:PAY.fromEnv({YOOKASSA_SHOP_ID:'123',YOOKASSA_SECRET:'sk'})},net:Y.net});
  await c.owner(); await c.yandex({id:'9101',first_name:'Аня'},{who:'a'});
  const sc=()=>st.n.payments||0;
  await c.app.sweepPay(); const base=sc(); c.clock.t+=10*MIN; await c.app.sweepPay(); c.clock.t+=10*MIN; await c.app.sweepPay();
  assert.equal(sc(),base,'платежей нет — полный Scan не повторяется');
  const r=await c.call('POST','/api/pay/create',{plan:'month',email:'a@example.ru'},{as:'a'}); assert.equal(r.status,200);
  const b1=sc(); c.clock.t+=2*MIN; await c.app.sweepPay(); const b2=sc(); assert.ok(b2>b1,'есть pending — сверка идёт');
  c.clock.t+=1*MIN; await c.app.sweepPay(); assert.equal(sc(),b2,'не чаще раза в 5 минут');
  Y.P[r.data.id].status='succeeded'; Y.P[r.data.id].paid=true; c.clock.t+=6*MIN; assert.equal(await c.app.sweepPay(),1,'оплаченный выдан');
  c.clock.t+=6*MIN; await c.app.sweepPay(); const b3=sc(); c.clock.t+=6*MIN; await c.app.sweepPay(); assert.equal(sc(),b3,'pending кончились — Scan прекращается'); });

test('п.3: remind — скан users не чаще раза в 45 минут, напоминание не теряется (окно 3 часа)',async()=>{
  const st=spy(), c=club({store:st,cfg:{openSignup:true}}); await c.owner();
  const base0=st.n.users||0; for(let i=0;i<6;i++){ c.clock.t+=15*MIN; await c.app.remind(); }
  const used=(st.n.users||0)-base0; assert.ok(used<=3,'за 90 минут скан users не чаще 3 раз, было '+used); });

test('п.9: /api/act — не больше 60 запросов в час и 10 событий за запрос',async()=>{
  const st=memoryStore(null), c=club({store:st,cfg:{openSignup:true}}); await c.owner(); await c.login(3001,'Вера',{who:'v'});
  const ev=Array.from({length:25},()=>({type:'task',d:{}}));
  const types=require('../lib/app.js'); void types;
  const before=(await st.scan('activity')).length; assert.equal((await c.call('POST','/api/act',{ev},{as:'v'})).status,200);
  const n=(await st.scan('activity')).length-before; assert.ok(n<=10,'записано событий за запрос: '+n);
  let last=200; for(let i=0;i<70&&last===200;i++) last=(await c.call('POST','/api/act',{ev:[],view:'cab'},{as:'v'})).status;
  assert.equal(last,429,'61-й запрос за час отклонён'); });

test('п.12: GET /api/config и POST /api/pay/yookassa ограничены по адресу',async()=>{
  const Y=yk(), c=club({cfg:{openSignup:true,pay:PAY.fromEnv({YOOKASSA_SHOP_ID:'123',YOOKASSA_SECRET:'sk'})},net:Y.net});
  let last=200; for(let i=0;i<200&&last===200;i++) last=(await c.call('GET','/api/config',undefined,{ip:'10.8.0.1'})).status; assert.equal(last,429,'/api/config');
  assert.equal((await c.call('GET','/api/config',undefined,{ip:'10.9.0.2'})).status,200,'другой адрес не задет');
  last=200; for(let i=0;i<400&&last===200;i++) last=(await c.call('POST','/api/pay/yookassa',{object:{id:'pay-0000000001'}},{ip:'10.8.0.3',as:'yk'})).status; assert.equal(last,429,'/api/pay/yookassa'); });
