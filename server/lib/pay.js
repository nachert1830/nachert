/* ═══ Мармелад Pro — подписка через ЮKassa (docs/PRO.md) ═══
   Тарифы — переменные окружения (PRO_MONTH_RUB, PRO_SEMESTER_RUB); магазин — YOOKASSA_SHOP_ID и секрет YOOKASSA_SECRET.
   Чек по 54-ФЗ формирует ЮKassa: в платеже передаётся receipt (почта для чека — вводит студент при оплате, у нас хранится только
   в записи платежа). Доступ выдаёт только сервер, браузеру не верим:
     POST /api/pay/create {plan, email} (вошедший) → платёж в ЮKassa → {url} для перехода на оплату;
     POST /api/pay/yookassa (уведомление ЮKassa) — тело не доверяем: платёж перечитывается из API ЮKassa по id, и только если он
       succeeded, оплачен, сумма и тариф совпадают с нашей записью — продлевается users.pro.until (один раз на платёж);
     GET  /api/pay/status (вошедший) — тариф и срок; заодно перечитывает свои незавершённые платежи (если уведомление задержалось);
     GET  /api/pay/plans — тарифы для страницы; GET /api/admin/pay — владельцу: оплаты за 30 дней.
   Таблица payments: {id: id платежа ЮKassa, userId, plan, rub, email, status, ts, paidAt}. */
'use strict';
const crypto=require('crypto');
const API='https://api.yookassa.ru/v3', DAY=864e5;
const PLANS=env=>({
  month:{id:'month',title:'Мармелад Pro · месяц',rub:+env.PRO_MONTH_RUB||299,days:31},
  semester:{id:'semester',title:'Мармелад Pro · семестр',rub:+env.PRO_SEMESTER_RUB||990,days:150},
  /* подготовка к РК3 (lib/rk3): покупателю — доступ, за 5 и 10 мест — ещё код на остальных одногруппников */
  rk3_1:{id:'rk3_1',kind:'rk3',title:'Подготовка к РК3 · 1 человек',rub:+env.RK3_RUB_1||199,seats:1},
  rk3_5:{id:'rk3_5',kind:'rk3',title:'Подготовка к РК3 · группа 5 человек',rub:+env.RK3_RUB_5||499,seats:5},
  rk3_10:{id:'rk3_10',kind:'rk3',title:'Подготовка к РК3 · группа 10 человек',rub:+env.RK3_RUB_10||899,seats:10}});
function fromEnv(env){ env=env||process.env;
  return {on:!!(env.YOOKASSA_SHOP_ID&&env.YOOKASSA_SECRET),shopId:env.YOOKASSA_SHOP_ID||'',secret:env.YOOKASSA_SECRET||'',plans:PLANS(env),
    returnUrl:env.PRO_RETURN_URL||'https://nachert1830.ru/new/#/pro/paid',rk3ReturnUrl:env.RK3_RETURN_URL||'https://nachert1830.ru/new/#/ng/rk3/paid',vat:+env.PRO_VAT_CODE||1}; }
const isPro=(u,t)=>!!(u&&u.pro&&u.pro.until>t);
const okEmail=e=>/^[^\s@]{1,64}@[^\s@]{1,190}\.[a-zа-я]{2,}$/i.test(e);

function register(R,A,D,deps){ const {store,now,fail,body,json,limit,http}=deps, cfg=()=>deps.cfg||{on:false,plans:PLANS({})};
  const auth=()=>'Basic '+Buffer.from(cfg().shopId+':'+cfg().secret).toString('base64');
  async function ykGet(id){ const r=await http(API+'/payments/'+encodeURIComponent(id),{headers:{authorization:auth()}}); if(!r.ok) return null; return r.json(); }
  /* выдать доступ по платежу — один раз; срок продлевается от большего из «сейчас» и текущего конца подписки */
  async function settle(pay,yk){ if(!pay||pay.status==='succeeded') return false; const P=cfg().plans[pay.plan];
    if(!yk||yk.status!=='succeeded'||!yk.paid||!P) { if(yk&&yk.status==='canceled') await store.update('payments',pay.id,{status:'canceled'}); return false; }
    if(String(yk.amount&&yk.amount.value)!==pay.rub.toFixed(2)||(yk.metadata||{}).userId!==pay.userId||(yk.metadata||{}).plan!==pay.plan) return false;
    const t=now(), u=await store.get('users',pay.userId); if(!u) return false;
    if(P.kind==='rk3'){ /* сначала занять платёж (ifEq), потом выдать доступ — двойное уведомление не создаст второй код */
      if(!(await store.update('payments',pay.id,{status:'succeeded',paidAt:t},{ifEq:{status:'pending'}}))) return false;
      const rec=deps.rk3Grant?await deps.rk3Grant(u,P):null; if(rec) await store.update('payments',pay.id,{code:rec.id}); return true; }
    const from=Math.max(t,u.pro&&u.pro.until||0), pro={plan:pay.plan,until:from+P.days*DAY,since:(u.pro&&u.pro.since)||t};
    await store.update('payments',pay.id,{status:'succeeded',paidAt:t}); await store.update('users',u.id,{pro}); return true; }

  R['GET /api/pay/plans']=async req=>{ const kind=(req&&req.query&&req.query.kind)==='rk3'?'rk3':'pro';
    return json(200,{on:!!cfg().on,plans:Object.values(cfg().plans).filter(p=>(p.kind||'pro')===kind).map(p=>({id:p.id,title:p.title,rub:p.rub,days:p.days,seats:p.seats}))}); };

  A['POST /api/pay/create']=async(req,S)=>{ const c=cfg(); if(!c.on) fail(503,'Оплата пока не подключена.');
    const b=body(req)||{}, P=c.plans[b.plan], email=String(b.email||'').trim().toLowerCase().slice(0,254);
    if(!P) fail(400,'Нет такого тарифа.'); if(!okEmail(email)) fail(400,'Укажите почту — на неё придёт чек.',{needEmail:true});
    await limit('paycreate',S.user.id,10,3600);
    const value=P.rub.toFixed(2), r=await http(API+'/payments',{method:'POST',headers:{authorization:auth(),'content-type':'application/json','idempotence-key':crypto.randomUUID()},
      body:JSON.stringify({amount:{value,currency:'RUB'},capture:true,confirmation:{type:'redirect',return_url:P.kind==='rk3'?c.rk3ReturnUrl:c.returnUrl},description:P.title,metadata:{userId:S.user.id,plan:P.id},
        receipt:{customer:{email},items:[{description:P.title,quantity:'1.00',amount:{value,currency:'RUB'},vat_code:c.vat,payment_mode:'full_payment',payment_subject:'service'}]}})});
    const j=await r.json().catch(()=>null);
    if(!r.ok||!j||!j.id||!j.confirmation) fail(502,'Платёжный сервис не ответил. Попробуйте через минуту.');
    await store.put('payments',{id:j.id,userId:S.user.id,plan:P.id,rub:P.rub,email,status:'pending',ts:now()});
    return json(200,{url:j.confirmation.confirmation_url,id:j.id}); };

  /* уведомление ЮKassa: телу не верим — перечитываем платёж из API; ответ всегда 200, чтобы ЮKassa не повторяла без конца */
  R['POST /api/pay/yookassa']=async req=>{ const b=body(req)||{}, id=String(b.object&&b.object.id||'');
    if(cfg().on&&/^[\w-]{10,64}$/.test(id)){ const pay=await store.get('payments',id); if(pay&&pay.status==='pending'){ try{ await settle(pay,await ykGet(id)); }catch(e){} } }
    return json(200,{ok:true}); };

  A['GET /api/pay/status']=async(req,S)=>{ const t=now(); let u=S.user;
    if(cfg().on){ const mine=(await store.scan('payments',x=>x.userId===u.id&&x.status==='pending'&&x.ts>t-2*DAY)).slice(-3);
      for(const p of mine){ try{ if(await settle(p,await ykGet(p.id))) u=await store.get('users',u.id); }catch(e){} } }
    return json(200,{pro:isPro(u,t)?{plan:u.pro.plan,until:u.pro.until}:null,on:!!cfg().on}); };

  D['GET /api/admin/pay']=async()=>{ const t=now(), L=await store.scan('payments',x=>x.ts>t-30*DAY), ok=L.filter(x=>x.status==='succeeded'), us=await store.scan('users',u=>isPro(u,t));
    return json(200,{on:!!cfg().on,paid:ok.length,rub:ok.reduce((s,x)=>s+x.rub,0),pending:L.filter(x=>x.status==='pending').length,activePro:us.length,
      recent:ok.sort((a,b)=>b.paidAt-a.paidAt).slice(0,30).map(x=>({plan:x.plan,rub:x.rub,paidAt:x.paidAt}))}); };
}
module.exports={register,fromEnv,isPro,PLANS};
