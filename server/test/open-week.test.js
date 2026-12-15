/* «Неделя открытых шагов перед РК3» и подарки заплатившим (08.12, server/lib/rk3):
   шаги 1–6 — любому вошедшему до 13.12 23:59 МСК, потом закрываются сами по часам сервера; шаги 7–11, пробный РК3 и модель
   наставника — только с доступом; аккаунту с платным доступом — ровно 3 подарочных промокода, без цепочек. */
'use strict';
process.env.RK3_GIFT_BEFORE=process.env.RK3_GIFT_BEFORE||String(9e15);   // подарок «старичкам» — в этих тестах все считаются старыми
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RK3=require('../lib/rk3'), PAY=require('../lib/pay'), T=require('../lib/rk3/tutor');
const YK='https://api.yookassa.ru/v3', PX='https://api.proxyapi.ru/v1/chat/completions';
const WEEK=['perp','fig','apex','tsph','tcone','ttor'], REST=['lsurf','proj','pl','csph','esph'];
const AT=s=>Date.parse(s);

function net(){ const P={}, calls=[]; let n=0;
  return {P,calls,net:async(url,o)=>{
    if(url===PX){ calls.push(JSON.parse(o.body)); return {status:200,json:{choices:[{message:{content:'Разберём: через A проводим горизонталь.'}}],usage:{prompt_tokens:1000,completion_tokens:50}}}; }
    if(url===YK+'/payments'&&o.method==='POST'){ const b=JSON.parse(o.body), id='pay-'+String(++n).padStart(10,'0'); P[id]={id,status:'pending',paid:false,amount:b.amount,metadata:b.metadata};
      return {status:200,json:{id,status:'pending',confirmation:{type:'redirect',confirmation_url:'https://yoomoney.ru/checkout/'+id}}}; }
    if(url.startsWith(YK+'/payments/')){ const p=P[url.split('/').pop()]; return p?{status:200,json:p}:{status:404,json:{}}; }
    return null; }}; }
async function setup(env,at){ const N=net(), c=club({cfg:{openSignup:true,rk3:RK3.fromEnv(env||{}),rk3tutor:T.fromEnv({PROXYAPI_KEY:'k',FOREIGN_AI:'on'}),
    pay:PAY.fromEnv({YOOKASSA_SHOP_ID:'1',YOOKASSA_SECRET:'s'})},net:N.net});
  c.clock.t=AT(at||'2026-12-09T09:00:00Z'); await c.owner(); return {c,N}; }
const stud=(c,id,who)=>c.yandex({id:String(id),first_name:'Студент '+id},{who});
const task=(c,id,who)=>c.call('GET','/api/rk3/task?id='+id+'&seed=7',undefined,{as:who});
const ownerCode=async(c,seats)=>(await c.call('POST','/api/admin/rk3/codes',{seats},{as:'owner'})).data.codes[0].code;
const status=(c,who)=>c.call('GET','/api/rk3/status',undefined,{as:who});
async function paid(c,id,who){ await stud(c,id,who); const r=await c.call('POST','/api/rk3/redeem',{code:await ownerCode(c,1)},{as:who}); assert.equal(r.status,200,JSON.stringify(r.data)); }

test('Неделя: шаги 1–6 — всем, и без входа; шаги 7–11, пробный РК3, печать и методика — только с доступом; шаг 1 — и без входа',async()=>{
  const {c}=await setup(); await stud(c,1,'f');
  for(const id of WEEK) assert.equal((await task(c,id,'f')).status,200,id);
  for(const id of REST){ const r=await task(c,id,'f'); assert.equal(r.status,402,id); assert.equal(r.data.pay,true); }
  for(const p of ['/api/rk3/ticket?seed=3','/api/rk3/set?kind=all','/api/rk3/topics','/api/rk3/theory']) assert.equal((await c.call('GET',p,undefined,{as:'f'})).status,402,p);
  assert.equal((await task(c,'perp','anon')).status,200,'шаг 1 — без входа');
  for(const id of WEEK) assert.equal((await task(c,id,'anon')).status,200,'без входа: '+id);
  assert.equal((await task(c,'csph','anon')).status,401);
  const i=(await c.call('GET','/api/rk3/info',undefined,{as:'anon'})).data;
  assert.deepEqual(i.free,WEEK); assert.deepEqual(i.member,WEEK); assert.equal(i.week.until,AT('2026-12-20T21:00:00Z')); assert.equal(i.giftN,3);
  /* с доступом — всё */
  await paid(c,2,'p'); for(const id of WEEK.concat(REST)) assert.equal((await task(c,id,'p')).status,200,id);
  assert.equal((await c.call('GET','/api/rk3/ticket?seed=3',undefined,{as:'p'})).status,200);
});

test('Неделя: закрывается сама по часам сервера после 13.12 23:59 МСК (без выпуска); до 08.12 — не началась',async()=>{
  const {c}=await setup({},'2026-12-20T20:58:00Z'); await stud(c,1,'f');
  assert.equal((await task(c,'ttor','f')).status,200,'13.12 23:58 МСК — ещё открыто');
  c.clock.t=AT('2026-12-20T21:00:00Z');   /* 21.12 00:00 МСК: кэш настроек (минута) не держит неделю открытой */
  for(const id of WEEK.slice(1)) assert.equal((await task(c,id,'f')).status,402,id);
  assert.equal((await task(c,'perp','f')).status,200,'шаг 1 — как раньше'); assert.equal((await task(c,'perp','anon')).status,200);
  assert.equal((await task(c,'fig','anon')).status,401);
  const i=(await c.call('GET','/api/rk3/info',undefined,{as:'anon'})).data; assert.deepEqual(i.member,['perp']); assert.deepEqual(i.free,['perp']); assert.equal(i.week,undefined);
  /* тесты из старого набора идут 17.10 — недели нет */
  const old=await setup({},'2026-10-17T10:00:00Z'); await stud(old.c,1,'f'); assert.equal((await task(old.c,'fig','f')).status,402);
  /* RK3_WEEK=off — выключена; владелец — /rk3 week off|on */
  const off=await setup({RK3_WEEK:'off'}); await stud(off.c,1,'f'); assert.equal((await task(off.c,'fig','f')).status,402);
  const say=async text=>(await c.hook({message:{from:{id:1000001,first_name:'X'},chat:{id:1000001},text}})).data.text;
  c.clock.t=AT('2026-12-10T10:00:00Z'); assert.equal((await task(c,'fig','f')).status,200);
  assert.match(await say('/rk3 week off'),/выключена/); assert.equal((await task(c,'fig','f')).status,402);
  assert.match(await say('/rk3 week on'),/20\.12 23:59/); assert.equal((await task(c,'fig','f')).status,200);
});

test('Подарок: ровно 3 одноразовых промокода на платный аккаунт; повторный и параллельный заход новых не создаёт',async()=>{
  const {c}=await setup(); await paid(c,1,'p');
  const [a,b,d]=await Promise.all([status(c,'p'),status(c,'p'),status(c,'p')]);
  const r=await status(c,'p'); assert.equal(r.data.gift.length,3); assert.equal(new Set(r.data.gift.map(x=>x.code)).size,3);
  assert.ok(r.data.gift.every(x=>/^RK3-/.test(x.code)&&x.used===false&&x.at===null));
  for(const x of [a,b,d]) assert.ok(x.data.gift.length<=3);
  c.clock.t+=3*864e5; assert.deepEqual((await status(c,'p')).data.gift.map(x=>x.code),r.data.gift.map(x=>x.code),'через 3 дня — те же коды');
  assert.equal((await c.store.scan('rk3codes',x=>x.by==='gift')).length,3);
  assert.deepEqual(r.data.codes,[],'подарочные не смешаны с промокодами за оплату');
  /* бесплатный аккаунт и гость — без подарка */
  await stud(c,5,'f'); assert.deepEqual((await status(c,'f')).data.gift,[]);
  const adm=(await c.call('GET','/api/admin/rk3',undefined,{as:'owner'})).data; assert.deepEqual(adm.gift,{accounts:1,codes:3,used:0,eligible:1});
});

test('Подарок: код даёт другу тот же доступ на тот же срок; статус «активирован ДД.ММ» без имени; у друга подарка нет — без цепочек',async()=>{
  const {c}=await setup(); await paid(c,1,'p'); const g=(await status(c,'p')).data.gift;
  await stud(c,7,'fr'); assert.equal((await task(c,'csph','fr')).status,402);
  const r=await c.call('POST','/api/rk3/redeem',{code:g[1].code.toLowerCase().replace(/-/g,' ')},{as:'fr'}); assert.equal(r.status,200,JSON.stringify(r.data));
  const own=(await status(c,'p')).data, fr=(await status(c,'fr')).data;
  assert.equal(fr.access.via,'gift'); assert.equal(fr.access.until,own.access.until,'тот же срок, что у оплаты');
  assert.equal((await task(c,'csph','fr')).status,200); assert.equal((await c.call('GET','/api/rk3/ticket?seed=4',undefined,{as:'fr'})).status,200);
  assert.deepEqual(fr.gift,[],'по подарочному коду — без подарка'); assert.equal((await c.store.scan('rk3codes',x=>x.by==='gift')).length,3);
  const x=own.gift[1]; assert.equal(x.used,true); assert.equal(x.at,c.clock.t); assert.ok(!('names' in x)&&!JSON.stringify(own.gift).includes('Студент 7'),'имя друга не показывается');
  assert.equal(own.gift[0].used,false);
  await stud(c,8,'fr2'); assert.equal((await c.call('POST','/api/rk3/redeem',{code:g[1].code},{as:'fr2'})).status,410,'одноразовый');
  /* занявший место по групповому коду — платный: подарок есть */
  const grp=await ownerCode(c,5); await stud(c,9,'gm'); assert.equal((await c.call('POST','/api/rk3/redeem',{code:grp},{as:'gm'})).status,200);
  assert.equal((await status(c,'gm')).data.gift.length,3);
  const adm=(await c.call('GET','/api/admin/rk3',undefined,{as:'owner'})).data; assert.equal(adm.gift.accounts,2); assert.equal(adm.gift.used,1);
  assert.equal(adm.seatsSold,6,'подарочные коды не считаются проданными местами');
});

test('Подарок: новому покупателю — сразу при оплате; 4 промокода группы и 3 подарочных — отдельно; старые коды работают как раньше',async()=>{
  const {c,N}=await setup(); await stud(c,1,'g');
  const r=await c.call('POST','/api/pay/create',{plan:'rk3_5',email:'g@example.ru'},{as:'g'}); assert.equal(r.status,200,JSON.stringify(r.data));
  N.P[r.data.id].status='succeeded'; N.P[r.data.id].paid=true; await c.call('POST','/api/pay/yookassa',{object:{id:r.data.id}},{as:'yk'});
  assert.equal((await c.store.scan('rk3codes',x=>x.by==='gift')).length,3,'при оплате, до захода на страницу');
  const s=(await status(c,'g')).data; assert.equal(s.access.via,'pay'); assert.equal(s.codes.length,4); assert.equal(s.gift.length,3);
  await c.call('POST','/api/pay/yookassa',{object:{id:r.data.id}},{as:'yk'}); assert.equal((await c.store.scan('rk3codes',x=>x.by==='gift')).length,3,'повтор уведомления — без новых');
  await stud(c,2,'m'); assert.equal((await c.call('POST','/api/rk3/redeem',{code:s.codes[0].code},{as:'m'})).status,200);
  const m=(await status(c,'m')).data; assert.equal(m.access.via,'code'); assert.equal(m.gift.length,3,'место из группового тарифа — тоже подарок');
  assert.deepEqual((await status(c,'g')).data.codes[0].names,['Студент 2'],'промокоды группы — как раньше');
});

test('Расширенный наставник: модель — у платных; без доступа — проверенный ответ из разбора без ошибки и без согласия; пробный РК3 — только платным',async()=>{
  const {c,N}=await setup(); await stud(c,1,'f'); await paid(c,2,'p');
  const ask=(who,o)=>c.call('POST','/api/rk3/ask',Object.assign({id:'tsph',seed:5,k:0,q:'а можно провести нормаль иначе?'},o),{as:who});
  let r=await ask('f',{}); assert.equal(r.status,200,JSON.stringify(r.data)); assert.equal(r.data.src,'free'); assert.ok(!r.data.note); assert.ok(r.data.answer.length>20);
  r=await ask('f',{id:'perp',consent:true,stream:true}); assert.equal(r.status,200); assert.match(String(r.raw.body),/"src":"free"/);
  assert.equal(N.calls.length,0,'без доступа модель не спрашивается');
  assert.equal((await ask('f',{id:'csph'})).status,402,'шаг 7+ — только с доступом');
  assert.equal((await c.call('POST','/api/rk3/ask',{ticket:{seed:12,L:'А',open:false},q:'с чего начать решение?',consent:true},{as:'f'})).status,402);
  r=await ask('p',{consent:true}); assert.equal(r.status,200); assert.equal(r.data.src,'model'); assert.equal(N.calls.length,1); assert.match(N.calls[0].model,/haiku/);
  r=await ask('p',{id:'esph',consent:true,q:'а если взять другую сферу?'}); assert.equal(r.data.src,'model');
  /* лимиты расхода — на месте: бюджет дня исчерпан — ответ из данных шага */
  const key='rk3kop:'+new Date(c.clock.t+3*3600e3).toISOString().slice(0,10); await c.store.put('ratelimit',{id:key,n:1e6,exp:c.clock.t+864e5});
  r=await ask('p',{consent:true,q:'а можно через другую точку?'}); assert.equal(r.status,200); assert.equal(r.data.src,'budget'); assert.equal(N.calls.length,2);
});

test('15.12: RK3_OPEN=on — вся подготовка к РК3 бесплатна всем, и без входа: все шаги, пробный билет, теория; info.open',async()=>{
  const {c}=await setup({RK3_OPEN:'on'}); await stud(c,1,'f');
  for(const id of WEEK.concat(REST)){ assert.equal((await task(c,id,'f')).status,200,'вошедший: '+id); assert.equal((await task(c,id,'anon')).status,200,'без входа: '+id); }
  for(const p of ['/api/rk3/ticket?seed=3','/api/rk3/set?kind=all','/api/rk3/topics','/api/rk3/theory']){
    assert.equal((await c.call('GET',p,undefined,{as:'f'})).status,200,p); assert.equal((await c.call('GET',p,undefined,{as:'anon'})).status,200,'без входа: '+p); }
  const i=(await c.call('GET','/api/rk3/info',undefined,{as:'anon'})).data;
  assert.equal(i.open,true); assert.equal(i.free.length,15);
  const off=await setup({}); assert.equal((await off.c.call('GET','/api/rk3/info',undefined,{as:'anon'})).data.open,false);
});
