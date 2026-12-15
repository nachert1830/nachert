/* ═══ Мармелад Pro — подписка через ЮKassa (docs/PRO.md) ═══
   Тарифы — переменные окружения (PRO_MONTH_RUB, PRO_SEMESTER_RUB); магазин — YOOKASSA_SHOP_ID и секрет YOOKASSA_SECRET.
   Чек по 54-ФЗ формирует ЮKassa: в платеже передаётся receipt (почта для чека — вводит студент при оплате, у нас хранится только
   в записи платежа). Доступ выдаёт только сервер, браузеру не верим:
     POST /api/pay/create {plan, email} (вошедший) → платёж в ЮKassa → {url} для перехода на оплату;
     POST /api/pay/yookassa (уведомление ЮKassa) — тело не доверяем: платёж перечитывается из API ЮKassa по id, и только если он
       succeeded, оплачен, сумма и тариф совпадают с нашей записью — продлевается users.pro.until (один раз на платёж);
     GET  /api/pay/status (вошедший) — тариф и срок; заодно перечитывает свои незавершённые платежи (если уведомление задержалось);
     GET  /api/pay/plans — тарифы для страницы; GET /api/admin/pay — владельцу: оплаты за 30 дней.
   Подготовка к РК3 (lib/rk3, docs/RK3-PAID.md): платёж сразу по СБП — страница ЮKassa показывает QR (на компьютере) или список
   банков (на телефоне), потом возвращает на сайт; почта для чека обязательна (422-ФЗ, решение автора 05.12). GET /api/pay/one?id — статус своего платежа.
   Платёж, по которому не пришло уведомление, перепроверяет таймер (sweepPay в lib/app.js: каждую минуту перед опросом бота и в начале remind) — без участия владельца.
   Возврат (уведомление refund.succeeded — подписать в кабинете ЮKassa вместе с payment.succeeded): возврат перечитывается из API
   по id; полный возврат забирает купленное — Pro укорачивается на срок тарифа, у РК3 закрывается доступ покупателя (если он был
   выдан этой оплатой) и отзываются коды на места из этой оплаты (deps.rk3Refund). Деньги вернули — доступа нет.
   Таблица payments: {id: id платежа ЮKassa, userId, plan, rub, email, status, ts, paidAt, refundedAt}. */
'use strict';
const crypto=require('crypto');
const API='https://api.yookassa.ru/v3', DAY=864e5;
const PLANS=env=>({
  month:{id:'month',title:'Мармелад Pro · месяц',rub:+env.PRO_MONTH_RUB||299,days:31},
  semester:{id:'semester',title:'Мармелад Pro · семестр',rub:+env.PRO_SEMESTER_RUB||990,days:150},
  /* подготовка к РК3 (lib/rk3): покупателю — доступ (если его ещё нет), на остальные места — одноразовые промокоды */
  rk3_1:{id:'rk3_1',kind:'rk3',title:'Подготовка к РК3 · 1 человек',rub:+env.RK3_RUB_1||199,seats:1},
  rk3_5:{id:'rk3_5',kind:'rk3',title:'Подготовка к РК3 · группа 5 человек',rub:+env.RK3_RUB_5||499,seats:5},
  /* 03.12: тариф на 10 человек снят с продажи — оставлен только для платежей, созданных раньше (сверка, возврат) */
  rk3_10:{id:'rk3_10',kind:'rk3',title:'Подготовка к РК3 · группа 10 человек',rub:+env.RK3_RUB_10||899,seats:10,off:true}});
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
    if(String(yk.amount&&yk.amount.value)!==pay.rub.toFixed(2)||(yk.amount&&yk.amount.currency)!=='RUB'||(yk.metadata||{}).userId!==pay.userId||(yk.metadata||{}).plan!==pay.plan) return false;
    const t=now(), u=await store.get('users',pay.userId); if(!u) return false;
    if(P.kind==='rk3'){ /* сначала занять платёж (ifEq), потом выдать доступ — двойное уведомление не создаст второй код */
      if(!(await store.update('payments',pay.id,{status:'succeeded',paidAt:t},{ifEq:{status:'pending'}}))) return false;
      /* критика 05.12: деньги списаны, а выдача доступа упала (сбой базы) — вернуть платёж в «ожидает»: следующая перепроверка
         (страница оплаты, /api/pay/status, sweep раз в 15 минут) выдаст доступ. Если часть промокодов успела создаться — повтор выдаст
         все места заново (в пользу покупателя), а не оставит его без доступа */
      let codes; try{ codes=deps.rk3Grant?await deps.rk3Grant(u,P,pay):[]; }
      catch(e){ await store.update('payments',pay.id,{status:'pending',paidAt:null,grantErr:String(e&&e.message||e).slice(0,200)},{ifEq:{status:'succeeded'}}); throw e; }
      await store.update('payments',pay.id,{codes:(codes||[]).length}); return true; }
    /* Pro: тоже сначала занять платёж — два уведомления подряд не продлят подписку дважды */
    if(!(await store.update('payments',pay.id,{status:'succeeded',paidAt:t},{ifEq:{status:'pending'}}))) return false;
    try{ if(!(await proPatch(u.id,cur=>{ const from=Math.max(t,cur&&cur.until||0); return {plan:pay.plan,until:from+P.days*DAY,since:(cur&&cur.since)||t}; })))
        throw new Error('pro: запись занята'); }
    catch(e){ await store.update('payments',pay.id,{status:'pending',paidAt:null,grantErr:String(e&&e.message||e).slice(0,200)},{ifEq:{status:'succeeded'}}); throw e; }
    return true; }
  /* срок Pro меняется только через версию записи (proRev, ifEq): два платежа или платёж и возврат одновременно не затирают друг друга */
  async function proPatch(uid,f){ for(let i=0;i<8;i++){ const u=await store.get('users',uid); if(!u) return null; const rev=u.proRev==null?null:u.proRev;
      const r=await store.update('users',uid,{pro:f(u.pro||null),proRev:(rev||0)+1},{ifEq:{proRev:rev}}); if(r) return r; }
    return null; }

  /* почему платёж не дал доступа — для владельца (бот /pays): те же проверки, что в settle, словами */
  function why(pay,yk){ const P=cfg().plans[pay.plan];
    if(!yk) return 'ЮKassa не отдала платёж (ключ магазина или сеть)';
    if(!P) return 'тариф '+pay.plan+' неизвестен серверу';
    if(yk.status!=='succeeded'||!yk.paid) return 'в ЮKassa статус «'+yk.status+'»'+(yk.cancellation_details?' ('+yk.cancellation_details.reason+')':'')+' — деньги не списаны или ещё не подтверждены';
    if(String(yk.amount&&yk.amount.value)!==pay.rub.toFixed(2)) return 'сумма в ЮKassa '+(yk.amount&&yk.amount.value)+' ≠ '+pay.rub.toFixed(2);
    if((yk.metadata||{}).userId!==pay.userId||(yk.metadata||{}).plan!==pay.plan) return 'метаданные платежа не совпадают с записью';
    return pay.grantErr?'сбой выдачи: '+pay.grantErr:'не выдан — причина неизвестна'; }
  /* владелец (бот /pays [дней]): все неоплаченные у нас платежи за N дней — перечитать из ЮKassa, выдать, что можно, и объяснить остальное */
  async function audit(days){ if(!cfg().on) return 'Оплата не подключена (нет YOOKASSA_SHOP_ID/YOOKASSA_SECRET).'; const t=now(), d=Math.min(Math.max(+days||14,1),90);
    const L=(await store.scan('payments',x=>x.status==='pending'&&x.ts>t-d*DAY)).sort((a,b)=>b.ts-a.ts).slice(0,40), out=[]; let ok=0;
    for(const p of L){ let yk=null, r=false, err=''; try{ yk=await ykGet(p.id); r=await settle(p,yk); }catch(e){ err=String(e&&e.message||e).slice(0,120); }
      const u=await store.get('users',p.userId).catch(()=>null), who=(u&&u.name||p.userId)+(p.email?' · '+p.email:''), when=new Date(p.ts+3*3600e3).toISOString().slice(5,16).replace('T',' ');
      if(r){ ok++; out.push('✅ '+when+' '+p.plan+' '+p.rub+' ₽ — '+who+': доступ выдан сейчас'); }
      else if(!yk||yk.status!=='pending') out.push((yk&&yk.status==='canceled'?'✖️ ':'⚠️ ')+when+' '+p.plan+' '+p.rub+' ₽ — '+who+': '+(err||why(Object.assign({},p,await store.get('payments',p.id)||{}),yk))+' · '+p.id); }
    const all=(await store.scan('payments',x=>x.ts>t-d*DAY)), paid=all.filter(x=>x.status==='succeeded');
    return 'Оплаты за '+d+' дн.: оплачено '+paid.length+', ждали подтверждения '+L.length+(ok?', выдано сейчас '+ok:'')+'.'+(out.length?'\n\n'+out.join('\n'):'\nЗастрявших платежей нет.'); }

  /* возврат: перечитать из ЮKassa; полный и успешный — забрать купленное по этому платежу, один раз */
  async function refund(rid){ const r=await http(API+'/refunds/'+encodeURIComponent(rid),{headers:{authorization:auth()}}); if(!r.ok) return false;
    const rf=await r.json().catch(()=>null); if(!rf||rf.status!=='succeeded'||!rf.payment_id) return false;
    const pay=await store.get('payments',String(rf.payment_id)); if(!pay||pay.status!=='succeeded') return false;
    const yk=await ykGet(pay.id), back=+(yk&&yk.refunded_amount&&yk.refunded_amount.value||rf.amount&&rf.amount.value||0);
    if(back+0.001<pay.rub) { await store.update('payments',pay.id,{refundedRub:back}); return false; }   /* частичный возврат — доступ остаётся, сумма видна владельцу */
    const t=now(); if(!(await store.update('payments',pay.id,{status:'refunded',refundedAt:t,refundedRub:back},{ifEq:{status:'succeeded'}}))) return false;
    const P=cfg().plans[pay.plan], u=await store.get('users',pay.userId); if(!P||!u) return true;
    if(P.kind==='rk3'){ if(deps.rk3Refund) await deps.rk3Refund(u,pay); return true; }
    if(u.pro&&u.pro.until) await proPatch(u.id,cur=>{ if(!cur||!cur.until) return cur; const until=cur.until-P.days*DAY; return until>t?Object.assign({},cur,{until}):null; });
    return true; }

  R['GET /api/pay/plans']=async req=>{ const kind=(req&&req.query&&req.query.kind)==='rk3'?'rk3':'pro';
    return json(200,{on:!!cfg().on,plans:Object.values(cfg().plans).filter(p=>(p.kind||'pro')===kind&&!p.off).map(p=>({id:p.id,title:p.title,rub:p.rub,days:p.days,seats:p.seats}))}); };

  A['POST /api/pay/create']=async(req,S)=>{ const c=cfg(); if(!c.on) fail(503,'Оплата пока не подключена.');
    const b=body(req)||{}, P=c.plans[b.plan], email=String(b.email||'').trim().toLowerCase().slice(0,254), rk3=!!(P&&P.kind==='rk3');
    if(!P||P.off) fail(400,'Нет такого тарифа.');
    /* чек на почту обязателен: Pro — 54-ФЗ, РК3 — 422-ФЗ (самозанятый отдаёт покупателю чек из «Мой налог»; решение автора 05.12) */
    if(!okEmail(email)) fail(400,email?'Почта выглядит неправильно.':'Укажите почту — на неё придёт чек.',{needEmail:true});
    await limit('paycreate',S.user.id,10,3600);
    /* РК3: сразу СБП (QR или банк — на странице ЮKassa); method=any — все способы ЮKassa (карта и др.) */
    const sbp=rk3&&b.method!=='any', value=P.rub.toFixed(2);
    const base={amount:{value,currency:'RUB'},capture:true,description:P.title,metadata:{userId:S.user.id,plan:P.id},
      confirmation:{type:'redirect',return_url:rk3?c.rk3ReturnUrl:c.returnUrl}};
    if(sbp) base.payment_method_data={type:'sbp'};
    const receipt=email?{customer:{email},items:[{description:P.title,quantity:'1.00',amount:{value,currency:'RUB'},vat_code:c.vat,payment_mode:'full_payment',payment_subject:'service'}]}:null;
    const post=o=>http(API+'/payments',{method:'POST',headers:{authorization:auth(),'content-type':'application/json','idempotence-key':crypto.randomUUID()},body:JSON.stringify(o)});
    let r=await post(receipt?Object.assign({receipt},base):base), j=await r.json().catch(()=>null);
    /* магазин самозанятого без онлайн-кассы может отказать в чеке — для РК3 повторяем без чека, оплата не должна вставать */
    let noReceipt=false;
    if(rk3&&receipt&&!r.ok&&r.status===400){ r=await post(base); j=await r.json().catch(()=>null); noReceipt=true; }
    if(!r.ok||!j||!j.id||!j.confirmation) fail(502,'Платёжный сервис не ответил. Попробуйте через минуту.');
    /* 06.12: ЮKassa отказала в чеке (сервис чеков для самозанятых закрыт с 29.12.2025) — чек покупателю не уйдёт сам:
       помечаем, владелец видит в /rk3 codes и выбивает чек в «Мой налог» на эту почту */
    await store.put('payments',Object.assign({id:j.id,userId:S.user.id,plan:P.id,rub:P.rub,email,status:'pending',ts:now()},noReceipt?{noReceipt:true}:{}));
    { const t=now(), u=t+14*DAY; try{ if(!await store.update('config','paypend',{until:u})) await store.put('config',{id:'paypend',until:u,last:0},{ifNotExists:true}); }catch(e){} }   /* есть pending — сверка по таймеру включена */
    /* 12.12: метка «есть недавний платёж» — по ней заход на страницу перечитывает платежи; без неё — не читает таблицу payments целиком */
    try{ await store.update('users',S.user.id,{payAt:now()}); }catch(e){}
    return json(200,{id:j.id,url:j.confirmation.confirmation_url}); };

  /* статус своего платежа — страница оплаты спрашивает раз в несколько секунд, пока не «оплачено» */
  A['GET /api/pay/one']=async(req,S)=>{ const id=String((req.query||{}).id||''); if(!/^[\w-]{10,64}$/.test(id)) fail(400,'Неверный платёж.');
    let pay=await store.get('payments',id); if(!pay||pay.userId!==S.user.id) fail(404,'Платёж не найден.');
    if(pay.status==='pending'&&cfg().on){ await limit('payone',S.user.id,90,60); try{ await settle(pay,await ykGet(id)); }catch(e){} pay=await store.get('payments',id); }
    /* 06.12: РК3 — «оплачено» только когда промокоды уже записаны (pay.codes). Раньше статус «succeeded» ставился до выдачи кодов:
       страница оплаты успевала спросить в этот момент, показывала «Готово» без промокодов — и больше их нигде не было видно */
    const st=pay.status==='succeeded'&&(cfg().plans[pay.plan]||{}).kind==='rk3'&&pay.codes==null?'pending':pay.status;
    return json(200,{id,status:st,plan:pay.plan,rub:pay.rub,codes:pay.codes||0}); };

  /* уведомление ЮKassa: телу не верим — перечитываем платёж из API; ответ всегда 200, чтобы ЮKassa не повторяла без конца */
  R['POST /api/pay/yookassa']=async req=>{ await limit('ykhook',String(req.ip||'?'),120,60); const b=body(req)||{}, id=String(b.object&&b.object.id||'');
    if(cfg().on&&/^refund\./.test(String(b.event||''))&&/^[\w-]{10,64}$/.test(id)){ try{ await refund(id); }catch(e){} return json(200,{ok:true}); }
    if(cfg().on&&/^[\w-]{10,64}$/.test(id)){ const pay=await store.get('payments',id); if(pay&&pay.status==='pending'){ try{ await settle(pay,await ykGet(id)); }catch(e){} } }
    return json(200,{ok:true}); };

  /* свои неподтверждённые платежи — перечитать из ЮKassa (страница Pro и страница РК3 зовут при каждом заходе); true — что-то выдано */
  /* 12.12: каждый заход на страницу РК3/Pro читал таблицу payments целиком (Scan) — теперь только у тех, кто платил последние 14 дней
     (метка payAt у пользователя). Платежи без метки (созданные до 12.12) перепроверяет таймер (sweep) */
  async function recheck(user){ if(!cfg().on) return false; const t=now(); let n=false;
    const u=user&&typeof user==='object'?user:await store.get('users',user); if(!u||!u.payAt||t-u.payAt>14*DAY) return false; const userId=u.id;
    const mine=(await store.scan('payments',x=>x.userId===userId&&x.status==='pending'&&x.ts>t-14*DAY)).sort((a,b)=>b.ts-a.ts).slice(0,3);
    for(const p of mine){ try{ if(await settle(p,await ykGet(p.id))) n=true; }catch(e){} } return n; }
  A['GET /api/pay/status']=async(req,S)=>{ const t=now(); let u=S.user;
    if(await recheck(u)) u=await store.get('users',u.id);
    return json(200,{pro:isPro(u,t)?{plan:u.pro.plan,until:u.pro.until}:null,on:!!cfg().on}); };

  /* перепроверка: платежи последних двух недель (04.12: было двое суток — платёж, застрявший дольше, не выдавался никогда), по которым не пришло уведомление (таймер, lib/app.js → maintain) */
  /* флаг config/paypend {until, last}: until — до какого момента возможны неподтверждённые платежи (создание платежа ставит ts+14 суток), last — последняя сверка.
     Нет флага (база до 15.12) — одна полная сверка, дальше работает флаг. Раньше полный Scan payments шёл каждую минуту */
  async function sweep(){ if(!cfg().on) return 0; const t=now(); let n=0;
    let f=null; try{ f=await store.get('config','paypend'); }catch(e){}
    if(f){ if(!(f.until>t)) return 0; if(t-(f.last||0)<5*60e3) return 0; }
    const all=await store.scan('payments',x=>x.status==='pending'&&x.ts>t-14*DAY), L=all.filter(x=>x.ts<t-60e3).slice(0,60);
    const until=all.length?Math.max.apply(null,all.map(x=>x.ts))+14*DAY:0;
    try{ if(f) await store.update('config','paypend',{until,last:t},{ifEq:{until:f.until==null?null:f.until}}); else await store.put('config',{id:'paypend',until,last:t},{ifNotExists:true}); }catch(e){}
    for(const p of L){ try{ if(await settle(p,await ykGet(p.id))) n++; }catch(e){} } return n; }

  D['GET /api/admin/pay']=async()=>{ const t=now(), L=await store.scan('payments',x=>x.ts>t-30*DAY), ok=L.filter(x=>x.status==='succeeded'), us=await store.scan('users',u=>isPro(u,t));
    return json(200,{on:!!cfg().on,paid:ok.length,rub:ok.reduce((s,x)=>s+x.rub,0),pending:L.filter(x=>x.status==='pending').length,activePro:us.length,
      refunded:L.filter(x=>x.status==='refunded').length,
      recent:ok.sort((a,b)=>b.paidAt-a.paidAt).slice(0,30).map(x=>({plan:x.plan,rub:x.rub,paidAt:x.paidAt}))}); };
  return {sweep,audit,recheck};
}
module.exports={register,fromEnv,isPro,PLANS};
