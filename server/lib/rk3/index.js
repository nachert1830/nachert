/* ═══ Платная «Подготовка к РК3» по начерту (docs/RK3-PAID.md) ═══
   Генератор задач (./gen.js) живёт только на сервере: браузер получает готовые задачи, и только при доступе.
   Три уровня:
   • гость — список шагов и шаг 1 целиком (FREE — шаги без входа: задача, разбор, вопросы; аккаунт нужен только для покупки);
   • вошёл (бесплатный аккаунт) — «шаги со входом» (MEMBER: по умолчанию шаг 1 — perp; RK3_MEMBER или команда бота «/rk3 open …»
     без развёртывания), с лимитом задач ниже платного;
   • доступ users.rk3 = {until, via, code, at} — всё: остальные шаги, дополнительные способы, пробный билет, печать, методика.
   Продажа включена: закрытые шаги — «Открыть доступ» с ценами. «Скоро» без цен — RK3_SOON=on или «/rk3 soon on» (вернуть продажу — «/rk3 soon off»).

   Доступ даёт:
   • промокод «RK3-XXXX-XXXX-XXXX» на N мест (1 / 5 / 10): владелец создаёт его командой бота /rk3 или в /api/admin/rk3/codes,
     либо он появляется сам после оплаты группового тарифа в ЮKassa (lib/pay.js → grant). Один аккаунт — одно место;
     мест не больше N (атомарно, ifEq); код ищется по SHA-256, 55 случайных бит + контрольный знак, попыток — 8 в час на аккаунт
     и 30 в час на сеть: подобрать нельзя;
   • оплата тарифа rk3_1 / rk3_5 (lib/pay.js; rk3_10 — только старые платежи).

   Против «один аккаунт на всю группу»: у аккаунта с доступом — один телефон и один компьютер (класс устройства — по User-Agent при
   входе, devClass): вход со второго телефона закрывает первый телефон, компьютер при этом остаётся; сети, с которых берут задачи, считаются по дням (rk3seen) — владелец видит аккаунты с 4+ сетями за день.
   Против выкачивания: лимиты на задачи (в час и в сутки), номер задачи — только 1…99999.
   Маршруты:
     GET  /api/rk3/info                         — цены, бесплатные шаги, включена ли оплата (всем)
     GET  /api/rk3/task?id&seed&hard            — задача шага: {T, Q, q} (шаг 1 — всем, остальное — с доступом)
     GET  /api/rk3/set?kind=topic|group|all&arg&seed — задачи для печати (с доступом)
     GET  /api/rk3/ticket?seed                  — пробный билет: три задачи (с доступом)
     GET  /api/rk3/topics                       — методика шагов для помощника (с доступом)
     GET  /api/rk3/theory                       — теория к билету: определения и вопросы Б и В (с доступом)
     POST /api/rk3/ask                          — репетитор РК3: вопрос по задаче шага или билета (./tutor.js, docs/RK3-TUTOR.md)
     GET  /api/rk3/status   (вошедший)          — доступ, свои коды для группы
     POST /api/rk3/redeem   (вошедший) {code}   — активировать код
     GET  /api/admin/rk3, POST /api/admin/rk3/codes {seats,n,note,rub}, POST /api/admin/rk3/revoke {code|userId} — владельцу. */
'use strict';
const crypto=require('crypto');
const C=require('../crypto');
const GEN=require('./gen');

const DAY=864e5, MAX_DEV=2, FREE=['perp'], MEMBER0=['perp'];   /* 04.12 (решение автора, аудит п. 20): шаг 1 — без входа */
/* список шагов из переменной или команды бота: только настоящие шаги, без повторов; 'off' — ничего сверх шага 1 */
function memberList(x){ if(x==null) return null; const s=String(x).trim(); if(!s) return null; if(s==='off') return [];
  const ids=GEN.TOPICS.map(T=>T.id); return s.split(/[\s,;]+/).filter((v,i,a)=>ids.includes(v)&&a.indexOf(v)===i); }
/* класс устройства: m — телефон или планшет, d — компьютер. На каждый класс — одна сессия у аккаунта с доступом */
const devClass=ua=>/Android|iPhone|iPad|iPod|Mobile|Mobi|Windows Phone|IEMobile|Opera Mini|webOS|BlackBerry/i.test(String(ua||''))?'m':'d';
const DEVNAME={m:'телефоне',d:'компьютере'};
/* подпись браузера: User-Agent без цифр (обновление браузера не выкидывает), регистр и пробелы — как есть */
const uaSig=ua=>{ const v=String(ua||'').replace(/[\d_.]+/g,'#').replace(/\s+/g,' ').trim().slice(0,400); return v?require('crypto').createHash('sha256').update(v).digest('hex').slice(0,16):''; };
/* сеть — /16 для IPv4, /32 для IPv6: переход телефона Wi-Fi ↔ мобильная сеть — это 2 сети, а не повод выкинуть */
const netOf=ip=>{ ip=String(ip||''); if(/^\d+\.\d+\.\d+\.\d+$/.test(ip)) return ip.split('.').slice(0,2).join('.'); if(ip.includes(':')) return ip.toLowerCase().split(':').slice(0,2).join(':'); return ''; };
/* 05.12 (критика РК3): честного студента не выкидывать. Телефон с IPv4 и IPv6 на домашнем Wi-Fi и на LTE — это уже 4 «сети», а в метро
   добавляются Wi-Fi вагона и новый адрес оператора после тоннеля (CGNAT раздаёт адреса из разных /16). Поэтому: IPv4 и IPv6 считаются
   отдельно (один и тот же телефон ходит то так, то так), окно — 10 минут, закрыть — только на 5-й разной сети одного семейства в окне.
   Один аккаунт, которым одновременно пользуются 5+ человек в разных местах, так по-прежнему закрывается; меньшие группы видит
   владелец в списке suspicious (rk3seen) */
const MAX_NETS=4, NET_WIN=10*60e3, NET_TOUCH=60e3;
const famOf=n=>String(n).includes(':')?6:4;
/* проверка сессии аккаунта с доступом: {kick:'ua'|'net'} — закрыть; {set} — запомнить сеть/браузер; null — всё как было */
/* 05.12 (критика п. 18): ключ устройства. Страница хранит случайный ключ (localStorage) и шлёт его заголовком x-dev-key; сессия
   привязывается к нему (в базе — хэш). Пока ключ привязан, User-Agent не проверяется: «версия для ПК» и обновление браузера
   не выкидывают. Чужой браузер со скопированным токеном ключа не знает — закрыт. Без заголовка (старая страница, другие
   разделы) — прежняя проверка по подписи User-Agent */
const devKey=h=>{ const k=String(h&&h['x-dev-key']||''); return /^[0-9a-f]{32}$/.test(k)?require('crypto').createHash('sha256').update('dk:'+k).digest('hex').slice(0,24):''; };
function guard(s,req,t){ const h=req&&req.headers||{}, sig=uaSig(h['user-agent']), dk=devKey(h), set={};
  if(s.dk&&dk){ if(s.dk!==dk) return {kick:'ua'}; }
  else { if(s.ua&&sig&&s.ua!==sig) return {kick:'ua'};
    if(!s.ua&&sig) set.ua=sig;   /* сессии до 05.12 — привязываются к первому браузеру, который ими пользуется */
    if(!s.dk&&dk) set.dk=dk; }   /* первый запрос с ключом из того же браузера — привязать ключ */
  const n=netOf(req&&req.ip);
  if(n){ const L=(s.nets||[]).filter(x=>x&&t-x[1]<NET_WIN), i=L.findIndex(x=>x[0]===n);
    if(i<0){ L.push([n,t]); if(L.filter(x=>famOf(x[0])===famOf(n)).length>MAX_NETS) return {kick:'net'}; set.nets=L; }
    else if(t-L[i][1]>=NET_TOUCH){ L[i]=[n,t]; set.nets=L; } }
  return Object.keys(set).length?{set}:null; }
const ALPHA='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';   /* без 0/O и 1/I — не перепутать при наборе */
const PRICES=env=>({1:+env.RK3_RUB_1||199,5:+env.RK3_RUB_5||499});   /* 10 мест сняты с продажи 03.12 */
/* 08.12 — «Неделя открытых шагов перед РК3»: шаги 1–6 открыты любому вошедшему (механизм «шагов со входом») с 08.12 00:00 до 13.12 23:59 МСК (14.12: продлена владельцем до 20.12 23:59 МСК).
   Закрываются сами по часам сервера (без нового выпуска). Шаги 7–11, пробный РК3 и расширенный наставник — только с доступом.
   Переменные: RK3_WEEK=off — выключить, RK3_WEEK_FROM / RK3_WEEK_UNTIL — другие границы (ISO); владелец — «/rk3 week off|on» */
const WEEK_STEPS=['perp','fig','apex','tsph','tcone','ttor'];
function weekFromEnv(env){ if(env.RK3_WEEK==='off') return null; const f=Date.parse(env.RK3_WEEK_FROM||''), u=Date.parse(env.RK3_WEEK_UNTIL||'');
  return {from:isFinite(f)?f:Date.parse('2026-12-07T21:00:00Z'),until:isFinite(u)?u:Date.parse('2026-12-20T21:00:00Z'),steps:WEEK_STEPS.slice()}; }
/* подарок заплатившим (08.12): 3 одноразовых промокода для друзей на аккаунт с платным доступом (оплата или место по коду); по подарочному коду — без подарка */
const GIFT_N=3;
function fromEnv(env){ env=env||process.env; const u=Date.parse(env.RK3_UNTIL||'');
  return {prices:PRICES(env),until:isFinite(u)?u:0,contact:String(env.RK3_CONTACT||'@andrew18m').slice(0,200),payUrl:String(env.RK3_PAY_URL||'').slice(0,300),member:memberList(env.RK3_MEMBER),soon:env.RK3_SOON==='on',open:/^(1|on|true|yes)$/i.test(String(env.RK3_OPEN||'')),week:weekFromEnv(env),gift:env.RK3_GIFT!=='off'}; }
/* конец семестра (по Москве): осенний — 10 февраля, весенний — 10 июля; доступ до него, если не задан RK3_UNTIL */
/* критика 05.12: раньше покупка 11–31 июля давала срок «10 июля» — уже прошедший, доступ закрывался сразу. Теперь — ближайшая граница после t */
function semesterEnd(t){ const y=new Date(t+3*3600e3).getUTCFullYear(), at=(Y,M)=>Date.UTC(Y,M,10,20,59,59);
  return [at(y,1),at(y,6),at(y+1,1)].find(x=>x>t); }
/* настройки, которые владелец меняет из Telegram: контакт и ссылка на оплату по СБП (таблица config, запись rk3) */
const okContact=x=>/^@[A-Za-z0-9_]{4,32}$/.test(x)||/^https:\/\/[^\s<>"]{4,200}$/.test(x);
const okPay=x=>/^https:\/\/[^\s<>"]{6,300}$/.test(x);

/* ── коды ── */
const chk=s=>{ let h=7; for(const c of s) h=(h*31+ALPHA.indexOf(c))%ALPHA.length; return ALPHA[h]; };
function newCode(){ let s=''; for(let i=0;i<11;i++) s+=ALPHA[crypto.randomInt(ALPHA.length)]; s+=chk(s); return 'RK3-'+s.slice(0,4)+'-'+s.slice(4,8)+'-'+s.slice(8); }
/* ввод студента: регистр, пробелы, тире, «РК3» по-русски, О→0 и I→1 не бывает — их нет в алфавите */
function norm(raw){ let s=String(raw||'').toUpperCase().replace(/[РК]/g,c=>({Р:'R',К:'K'})[c]).replace(/[^A-Z0-9]/g,'');
  if(s.startsWith('RK3')) s=s.slice(3); if(s.length!==12||[...s].some(c=>ALPHA.indexOf(c)<0)||chk(s.slice(0,11))!==s[11]) return null; return s; }
const codeId=s=>C.sha256('rk3:'+s);

/* ── задачи для браузера: без функций, без служебных полей генератора, числа — до сотых ── */
const DROP=new Set(['T','tr','surfs','surf','Q','pair','u']);
const r2=v=>Math.round(v*100)/100;
function clean(v,depth){ if(depth>40) return null;
  if(typeof v==='number') return isFinite(v)?r2(v):null;
  if(typeof v==='function'||v===undefined) return undefined;
  if(Array.isArray(v)) return v.map(x=>{ const y=clean(x,depth+1); return y===undefined?null:y; });
  if(v&&typeof v==='object'){ const o={}; for(const k of Object.keys(v)){ if(DROP.has(k)) continue; const y=clean(v[k],depth+1); if(y!==undefined) o[k]=y; } return o; }
  return v; }
/* 3D для окна «3D» (03.12): у элементов чертежа — точки в пространстве (p3: {at|a|b|c: [x, y, z, плоскость], p: [...]}),
   у задачи — поверхности (s3) и линия пересечения в пространстве (tr3, прорежена). Это данные той же задачи, что на чертеже,
   генератор по ним не восстановить */
const R2=v=>v.map(r2);
const t3=q=>q&&q._3?R2(q._3).concat([q._pl]):null;
function lift(it){ if(!it||typeof it!=='object') return; const o={}; let n=0;
  ['at','a','b','c'].forEach(k=>{ const v=t3(it[k]); if(v){ o[k]=v; n++; } });
  if(Array.isArray(it.p)&&it.p.some(q=>q&&q._3)){ o.p=it.p.map(t3); n++; }
  return n?o:null; }
function surf3(s){ if(!s||!s.k) return null; const P=['k','O','R','Hc','Q','d','r','t0','t1','C','B','z0','z1','w','h'], o={};
  P.forEach(k=>{ if(s[k]!==undefined&&typeof s[k]!=='function') o[k]=clean(s[k],0); }); if(s.k==='lem'){ o.dd=r2(s.d); o.top=r2(s.top); delete o.d; } return o; }
function thin(tr){ return (tr||[]).map(t=>{ const st=Math.max(1,Math.ceil(t.length/90)), o=t.filter((_,i)=>i%st===0); if(o[o.length-1]!==t[t.length-1]) o.push(t[t.length-1]); const r=o.map(R2); if(t.closed) r.push(R2(t[0])); return r; }); }
function ser(q){ const o=clean(q,0); if(q.pair&&q.pair.L) o.pairL=q.pair.L;
  const add=(src,dst)=>(src||[]).forEach((it,i)=>{ const l=lift(it); if(l&&dst[i]) dst[i].p3=l; });
  add(q.given,o.given||[]); (q.steps||[]).forEach((s,i)=>add(s.it,(o.steps[i]||{}).it||[]));
  const S3=(q.surfs||(q.surf?[q.surf]:[])).map(surf3).filter(Boolean); if(S3.length) o.s3=S3;
  if(q.tr) o.tr3=thin(q.tr);
  return o; }
function topicFull(T){ return clean(Object.assign({},T,{x:!!T.x}),0); }
/* вопросы шага: значения, зависящие от задачи (варианты, номер шага «почему?»), считаются здесь */
function qsFor(id,q){ const Q=GEN.QS[id]||{}, out={};
  for(const key of Object.keys(Q)){ const x=Q[key], o={}; for(const f of Object.keys(x)) o[f]=typeof x[f]==='function'?x[f](q):x[f]; out[key]=clean(o,0); }
  /* fix1 (09.12): «почему так?» — не на последнем шаге разбора. Там место «Главному», «найди ошибку» и теории к билету: если вопрос
     выпадал на последний шаг (короткий вариант задачи — 2–3 шага), они не показывались, пока студент не ответит, а кнопка внизу уводила дальше */
  const n=q&&q.steps?q.steps.length:0; if(out.why&&typeof out.why.k==='number'&&n>=2&&out.why.k>n-2) out.why.k=n-2;
  return out; }
const topicsPublic=()=>GEN.TOPICS.map(T=>({id:T.id,g:T.g,t:T.t,sub:T.sub,x:!!T.x}));

function register(R,A,D,deps){ const {store,now,fail,json,limit,session,maskIp}=deps, cfg=()=>deps.cfg||fromEnv({});
  /* владелец: бесплатный доступ к РК3 выключен по умолчанию — видит раздел как студент (замки, оплата, промокод) и может купить
     сам; включить — «/rk3 me on» (настройка в базе, читается не чаще раза в минуту; ADM — последнее прочитанное значение) */
  let ADM={t:0,v:false}; async function adminFree(){ const t=now(); if(ADM.t&&t-ADM.t<60e3) return ADM.v; ADM={t,v:(await opts()).admin===true}; return ADM.v; }
  const has=(u,t)=>!!(u&&((u.role==='admin'&&ADM.v)||(u.rk3&&u.rk3.until>(t||now()))));
  const untilFrom=t=>{ const c=cfg(); return c.until>t+7*DAY?c.until:semesterEnd(t); };
  async function opts(){ const c=cfg(), r=(await store.get('config','rk3'))||{}; return {contact:r.contact||c.contact||'',payUrl:r.payUrl||c.payUrl||'',
    member:Array.isArray(r.member)?r.member:(c.member||MEMBER0),soon:typeof r.soon==='boolean'?r.soon:c.soon!==false,admin:r.admin===true,week:r.week!==false}; }
  /* шаги со входом: настройка из базы (команда бота) — главнее переменной; читается не чаще раза в минуту */
  let MC=null; async function member0(){ const t=now(); if(MC&&t-MC.t<60e3) return MC.v; const o=await opts(); MC={t,v:o.member,wk:o.week!==false}; return MC.v; }
  /* неделя открытых шагов: сверх настройки — шаги недели, пока часы сервера внутри срока (проверка — на каждый запрос, не из кэша) */
  const weekOf=t=>{ const w=cfg().week; return w&&t>=w.from&&t<w.until?w:null; };
  async function week(){ try{ const w=weekOf(now()); if(!w) return null; await member0(); return MC&&MC.wk===false?null:w; }catch(e){ return null; } }
  /* 08.12 (решение автора): на неделе шаги 1–6 открыты всем посетителям, без входа */
  /* 15.12 (решение владельца): RK3_OPEN=on — подготовка к РК3 открыта всем бесплатно: все шаги, теория, пробный билет; оплата не нужна */
  const OPEN=()=>!!cfg().open, ALL=()=>GEN.TOPICS.map(T=>T.id);
  async function freeNow(){ if(OPEN()) return ALL(); try{ const w=await week(); if(w) return FREE.concat(w.steps.filter(id=>!FREE.includes(id))); }catch(e){} return FREE; }
  async function member(){ if(OPEN()) return ALL(); const v=await member0(); try{ const w=await week(); if(w) return v.concat(w.steps.filter(id=>!v.includes(id))); }catch(e){} return v; }
  /* аудит п. 7: каждая смена настройки — в журнал (кто, когда, было, стало; последние 50 записей в той же записи config) */
  let WHO='бот';
  async function setOpt(k,v){ const r=(await store.get('config','rk3'))||{id:'rk3'}, was=r[k];
    if(v===undefined) delete r[k]; else r[k]=v;
    if(JSON.stringify(was)!==JSON.stringify(v)) r.log=(r.log||[]).concat([{t:now(),k,was:was===undefined?null:was,now:v===undefined?null:v,by:WHO}]).slice(-50);
    await store.put('config',Object.assign({id:'rk3'},r)); MC=null; ADM={t:0,v:false}; }
  const showV=v=>v==null?'по умолчанию':Array.isArray(v)?(v.join(',')||'ничего'):typeof v==='boolean'?(v?'on':'off'):String(v)||'пусто';
  async function stateText(){ const o=await opts(), r=(await store.get('config','rk3'))||{}, L=(r.log||[]).slice(-5).reverse();
    return 'Настройки: шаги со входом — '+showV(o.member)+'; «Скоро» — '+(o.soon?'on':'off')+'; доступ владельца — '+(o.admin?'on':'off')+'; контакт — '+(o.contact||'—')+'; ссылка СБП — '+(o.payUrl?'есть':'нет')+'.'+
      (L.length?'\n\nПоследние изменения:\n'+L.map(x=>new Date(x.t+3*3600e3).toISOString().slice(5,16).replace('T',' ')+' · '+x.k+': '+showV(x.was)+' → '+showV(x.now)+' ('+x.by+')').join('\n'):''); }

  /* у аккаунта с доступом — одна сессия на телефоне и одна на компьютере: остаются текущая и самые свежие; остальные помечены
     «вышли» (kickedAt) — их браузер увидит понятное сообщение, а не просто «нужно войти»; запись уберёт уборка через сутки */
  async function trim(userId,keepHash){ const t=now(), U=await store.get('users',userId), L=((await require('../idlist').load(store,'sessions',U,'sessIds',x=>x.userId===userId))||await store.scan('sessions',x=>x.userId===userId)).filter(x=>!x.kickedAt).sort((a,b)=>(b.id===keepHash)-(a.id===keepHash)||(b.lastSeen||0)-(a.lastSeen||0));
    const seen={}; let n=0;
    for(const s of L){ const k=s.dev||'d'; if(!seen[k]){ seen[k]=1; continue; } await store.update('sessions',s.id,{kickedAt:t,expiresAt:Math.min(s.expiresAt||t+DAY,t+DAY)}); n++; }
    return n; }

  async function makeCode(o){ const t=now();
    for(let i=0;i<5;i++){ const show=newCode(), id=codeId(norm(show));
      const rec={id,show,seats:o.seats,n:0,users:[],by:o.by||'owner',buyer:o.buyer||null,note:String(o.note||'').slice(0,120),rub:o.rub||0,pay:o.pay||null,createdAt:t,exp:o.exp||t+180*DAY,revokedAt:null};
      if(await store.put('rk3codes',rec,{ifNotExists:true})){ if(rec.buyer) try{ await store.update('users',rec.buyer,{rk3buyer:1}); }catch(e){} return rec; } }
    throw new Error('не удалось создать код'); }

  async function grantUser(u,via,code,t){ const until=Math.max(untilFrom(t),u.rk3&&u.rk3.until||0);
    await store.update('users',u.id,{rk3:{until,via,code:code||'',at:t}}); return until; }

  /* оплата в ЮKassa (lib/pay.js): покупателю — доступ; за групповой тариф — код на остальные места */
  /* оплата: покупателю — доступ (если его ещё нет), на остальные места — по ОДНОРАЗОВОМУ промокоду на человека.
     Уже есть доступ — все места уходят промокодами (купил одногруппникам). */
  async function grant(u,P,pay){ const t=now(), had=!!(u.rk3&&u.rk3.until>t); let n=P.seats;
    if(!had){ await grantUser(u,'pay','',t); n--; }
    if(pay) await store.update('payments',pay.id,{rk3self:!had});   /* возврат должен знать, давала ли эта оплата доступ покупателю */
    const out=[]; for(let i=0;i<n;i++) out.push(await makeCode({seats:1,by:'pay',buyer:u.id,rub:0,pay:pay?pay.id:null,note:P.title+(pay?' · '+String(pay.id).slice(0,12):'')}));
    await trim(u.id,null); await giveGift(u.id); return out; }

  /* ── подарок: 3 промокода для друзей ──
     Кому: аккаунт с платным доступом — оплатил сам (via pay) или занял место по коду (via code: групповой код, код владельца).
     Вошедшие по подарочному коду (via gift) подарка не получают — без цепочек. Ровно GIFT_N кодов: метка giftAt ставится атомарно
     (ifEq: поля нет) — два параллельных захода не создадут 6 кодов; если запись кодов оборвалась, следующий заход дописывает недостающие
     (не раньше чем через минуту, снова через ifEq). Любой сбой — подарка пока нет, всё остальное работает как раньше. */
  /* 08.12, решение владельца: подарок — только «старичкам», чей доступ открыт до 08.12 00:00 МСК (RK3_GIFT_BEFORE — мс) */
  const GIFT_BEFORE=+(process.env.RK3_GIFT_BEFORE||Date.UTC(2026,11,7,21));
  const giftOK=(u,t)=>!!(cfg().gift!==false&&u&&u.rk3&&u.rk3.until>t&&(u.rk3.via==='pay'||u.rk3.via==='code')&&!((u.rk3.at||0)>=GIFT_BEFORE));
  async function giveGift(uid){ try{ const t=now(), u=await store.get('users',uid); if(!giftOK(u,t)) return 0;
      if(u.giftAt&&t-u.giftAt<60e3) return 0;
      const have=(await store.scan('rk3codes',x=>x.buyer===uid&&x.by==='gift')).length;   /* отозванные тоже считаются: отзыв не выдаёт новый */
      if(have>=GIFT_N) return 0;
      if(!await store.update('users',uid,{giftAt:t},{ifEq:{giftAt:u.giftAt==null?null:u.giftAt}})) return 0;
      const exp=Math.max(untilFrom(t),u.rk3.until||0);
      for(let i=have;i<GIFT_N;i++) await makeCode({seats:1,by:'gift',buyer:uid,rub:0,note:'подарок к РК3',exp});
      return GIFT_N-have; }catch(e){ return 0; } }

  /* ── что видит студент ── */
  const kickMsg=k=>k==='ua'?'Вход сброшен: этот аккаунт открыли в другом браузере (или включили «версию для ПК»). Войди снова — прогресс сохранён. Аккаунт с доступом к РК3 работает на одном телефоне и одном компьютере одного человека.':k==='net'?'Вход сброшен: за 10 минут аккаунт открывали из слишком многих разных сетей — похоже, им пользуются несколько человек. Если это ты — просто войди снова, прогресс сохранён.':'Твой аккаунт открыли на другом '+(DEVNAME[k]||'устройстве')+' — здесь вышли. Аккаунт с доступом работает на одном телефоне и одном компьютере. Войди снова — тогда выйдет то устройство.';
  async function who(req){ let S=null; try{ S=await session(req); }catch(e){} return S; }
  async function seen(u,req){ const t=now(), d=Math.floor(t/DAY), ip=maskIp(req.ip)||'?', id=u.id+':'+d;
    try{ const r=await store.get('rk3seen',id); if(!r) await store.put('rk3seen',{id,userId:u.id,d,ips:[ip],exp:t+14*DAY});
      else if(!r.ips.includes(ip)&&r.ips.length<12) await store.update('rk3seen',id,{ips:r.ips.concat([ip])}); }catch(e){} }
  /* доступ: free — шаг открыт всем; mem — шаг со входом (открыт любому вошедшему); иначе — вошёл, есть доступ, не превышены лимиты */
  async function gate(req,free,mem){ const S=await who(req), ip=maskIp(req.ip)||'?'; if(S&&S.user.role==='admin') await adminFree();
    if(OPEN()){ if(!S){ await limit('rk3free',ip,600,3600); return S; }   /* всё открыто: гостю — лимит по сети, вошедшему — обычные лимиты */
      if(S.user.role!=='admin'){ await limit('rk3h',S.user.id,150,3600); await limit('rk3d',S.user.id,700,86400); } await seen(S.user,req); return S; }
    if(free&&!S){ await limit('rk3free',ip,240,3600); return S; }
    if(free&&!has(S.user)) mem=true;   /* вошедший без доступа на бесплатном шаге — лимиты бесплатного аккаунта */
    if(!S) fail(401,req.kicked?kickMsg(req.kicked):mem?'Войди — этот шаг откроется бесплатно.':'Войди, чтобы открыть подготовку к РК3.',{login:true,member:!!mem,kicked:!!req.kicked});
    if(mem&&!has(S.user)){ await limit('rk3m',S.user.id,60,3600); await limit('rk3md',S.user.id,200,86400); await seen(S.user,req); return S; }
    if(!has(S.user)) fail(402,'Этот шаг — в платной подготовке к РК3.',{pay:true});
    if(S.user.role!=='admin'){ await limit('rk3h',S.user.id,150,3600); await limit('rk3d',S.user.id,700,86400); }
    await seen(S.user,req); return S; }
  const seedOf=v=>{ const n=parseInt(v,10); return n>=1&&n<=99999?n:1+crypto.randomInt(99998); };
  const reply=o=>json(200,o,{'Cache-Control':'private, no-store'});

  R['GET /api/rk3/info']=async()=>{ const c=cfg(), p=deps.payOn&&deps.payOn(), o=await opts(), w=await week();
    return json(200,Object.assign({free:await freeNow(),member:await member(),soon:o.soon,open:OPEN(),prices:c.prices,pay:!!p,contact:o.contact,sbp:o.payUrl,until:untilFrom(now()),topics:topicsPublic(),maxDev:MAX_DEV},
      w?{week:{until:w.until,steps:w.steps}}:{},c.gift!==false?{giftN:GIFT_N}:{}),{'Cache-Control':'no-store'}); };

  R['GET /api/rk3/task']=async req=>{ const q0=req.query||{}, id=String(q0.id||''), T=GEN.TOP(id); if(!T) fail(404,'Нет такого шага.');
    await gate(req,(await freeNow()).includes(id),(await member()).includes(id));
    const seed=seedOf(q0.seed), q=GEN.make(id,seed,q0.hard==='1'); if(!q) fail(500,'Не удалось составить задачу — попробуй ещё раз.');
    return reply({T:topicFull(T),Q:qsFor(id,q),q:ser(q)}); };

  R['GET /api/rk3/set']=async req=>{ const q0=req.query||{}, kind=String(q0.kind||''), arg=String(q0.arg||'');
    if(!['topic','group','all'].includes(kind)||(kind==='topic'&&!GEN.TOP(arg))||(kind==='group'&&!['A','B','V'].includes(arg))) fail(400,'Неверный запрос.');
    await gate(req,false); return reply({qs:GEN.setFor(kind,arg,seedOf(q0.seed)).map(ser)}); };

  R['GET /api/rk3/ticket']=async req=>{ await gate(req,false); const seed=seedOf((req.query||{}).seed), qs=GEN.ticket(seed);
    if(qs.length!==3) fail(500,'Не удалось составить билет — попробуй ещё раз.'); return reply({seed,qs:qs.map(ser)}); };

  R['GET /api/rk3/topics']=async req=>{ await gate(req,false); return reply({topics:GEN.TOPICS.map(topicFull)}); };
  /* теория к билету: определения и вопросы Б и В с эталоном и списком «что должно быть в ответе» (./theory.js) */
  R['GET /api/rk3/theory']=async req=>{ await gate(req,false); const TH=require('./theory'); return reply({defs:TH.DEFS,qs:TH.questions()}); };

  A['GET /api/rk3/status']=async(req,S)=>{ let u=S.user; const t=now(); if(u.role==='admin') await adminFree();
    /* 04.12: «оплатил, а доступа нет» — нет доступа, а платёж висит (не вернулся на страницу оплаты, уведомление ЮKassa потерялось) —
       перечитать свои платежи прямо сейчас, не дожидаясь таймера */
    /* 06.12: перепроверять всегда, не только без доступа — у купившего второй раз (или у владельца) доступ уже есть, а промокоды висели */
    if(deps.recheck){ try{ if(await deps.recheck(u)) u=await store.get('users',u.id)||u; }catch(e){} }
    /* 06.12: промокоды покупателя видны всем, владельцу тоже (раньше владельцу — пустой список: оплатил и не увидел кодов) */
    /* 13.12: экономия чтений YDB — таблицу промокодов читаем только у тех, кто мог их получить (был доступ, платил, отметка покупателя) */
    const mayBuy=!!(u.rk3||u.payAt||u.rk3buyer||u.role==='admin');
    let all=mayBuy?(await store.scan('rk3codes',x=>x.buyer===u.id&&!x.revokedAt)).sort((a,b)=>a.createdAt-b.createdAt):[];
    /* 08.12: подарок — 3 промокода для друзей; у старых покупателей появляется при первом заходе после выпуска, повторный заход новых не создаёт */
    try{ if(giftOK(u,t)&&all.filter(x=>x.by==='gift').length<GIFT_N&&await giveGift(u.id)) all=(await store.scan('rk3codes',x=>x.buyer===u.id&&!x.revokedAt)).sort((a,b)=>a.createdAt-b.createdAt); }catch(e){}
    const mine=all.filter(x=>x.by!=='gift').map(x=>({code:x.show,seats:x.seats,used:x.n,names:x.users.map(z=>z.name)}));
    /* подарочные: только «свободен» или «активирован ДД.ММ» — имени друга не отдаём (приватность) */
    const gift=all.filter(x=>x.by==='gift').slice(0,GIFT_N).map(x=>({code:x.show,used:x.n>=x.seats,at:x.n?(x.users[0]&&x.users[0].at)||null:null}));
    const own=!!(u.rk3&&u.rk3.until>t);
    return json(200,{access:has(u,t)?{until:own?u.rk3.until:null,via:own?u.rk3.via:'admin'}:null,codes:mine,gift,maxDev:MAX_DEV}); };

  A['POST /api/rk3/redeem']=async(req,S)=>{ const u=S.user, t=now(), b=deps.body(req)||{};
    await limit('rk3code',u.id,8,3600); await limit('rk3codeip',maskIp(req.ip)||'?',30,3600);
    if(has(u,t)&&u.role!=='admin') fail(409,'У тебя уже есть доступ к РК3 — код сохрани для одногруппника.');
    const s=norm(b.code); if(!s) fail(400,'Код не похож на настоящий. Он выглядит так: RK3-XXXX-XXXX-XXXX.');
    const id=codeId(s);
    for(let i=0;i<6;i++){ const c=await store.get('rk3codes',id);
      if(!c) fail(404,'Такого кода нет. Проверь, нет ли опечатки.');
      if(c.revokedAt) fail(410,'Этот код отозван.');
      if(c.exp<t) fail(410,'Срок активации этого кода истёк.');
      if(c.users.some(z=>z.id===u.id)) fail(409,'Ты уже активировал этот код.');
      if(c.n>=c.seats) fail(410,'Все места по этому коду уже заняты.');
      const ok=await store.update('rk3codes',id,{n:c.n+1,users:c.users.concat([{id:u.id,name:u.name||'Участник',at:t}])},{ifEq:{n:c.n}});
      if(!ok) continue;
      const until=await grantUser(u,c.by==='gift'?'gift':'code',id.slice(0,12),t); await trim(u.id,S.h);
      try{ await deps.logAct(u.id,'rk3code',{seats:c.seats,gift:c.by==='gift'?1:undefined}); }catch(e){}
      if(c.by!=='gift') await giveGift(u.id);
      return json(200,{ok:true,until,left:c.seats-c.n-1}); }
    fail(409,'Код сейчас активирует кто-то ещё — попробуй через секунду.'); };

  /* ── владельцу ── */
  async function ownerCodes(o){ const seats=[1,5,10].includes(+o.seats)?+o.seats:Math.max(1,Math.min(50,parseInt(o.seats,10)||1)), n=Math.max(1,Math.min(20,parseInt(o.n,10)||1));
    const rub=o.rub!=null&&o.rub!==''?Math.max(0,parseInt(o.rub,10)||0):(cfg().prices[seats]||0), out=[];
    for(let i=0;i<n;i++) out.push(await makeCode({seats,note:o.note,rub,by:'owner'})); return out; }
  D['POST /api/admin/rk3/codes']=async req=>{ const b=deps.body(req)||{}; const L=await ownerCodes(b); return json(200,{codes:L.map(x=>({code:x.show,seats:x.seats,rub:x.rub}))}); };
  D['GET /api/admin/rk3']=async()=>{ const t=now(); let codes=await store.scan('rk3codes'); const users=await store.scan('users',u=>u.rk3&&u.rk3.until>t);
    const sus=(await store.scan('rk3seen',x=>x.ips.length>=4)).sort((a,b)=>b.ips.length-a.ips.length).slice(0,30);
    const paid=await store.scan('payments',x=>x.status==='succeeded'&&/^rk3_/.test(x.plan||''));
    const gc=codes.filter(c=>c.by==='gift'); codes=codes.filter(c=>c.by!=='gift');
    return json(200,{gift:{accounts:new Set(gc.map(c=>c.buyer)).size,codes:gc.length,used:gc.filter(c=>c.n>0).length,eligible:users.filter(u=>u.rk3.via==='pay'||u.rk3.via==='code').length},active:users.length,seatsSold:codes.reduce((s,c)=>s+c.seats,0),seatsUsed:codes.reduce((s,c)=>s+c.n,0),
      rub:codes.reduce((s,c)=>s+(c.rub||0),0)+paid.reduce((s,x)=>s+(x.rub||0),0),payments:paid.length,
      codes:codes.sort((a,b)=>b.createdAt-a.createdAt).slice(0,200).map(c=>({code:c.show,seats:c.seats,used:c.n,by:c.by,note:c.note,rub:c.rub,createdAt:c.createdAt,revoked:!!c.revokedAt,names:c.users.map(z=>z.name)})),
      suspicious:sus.map(x=>({userId:x.userId,day:new Date(x.d*DAY).toISOString().slice(0,10),nets:x.ips.length}))}); };
  async function revoke(b){ const t=now();
    if(b.code){ const s=norm(b.code); const c=s&&await store.get('rk3codes',codeId(s)); if(!c) fail(404,'Нет такого кода.');
      await store.update('rk3codes',c.id,{revokedAt:t});
      for(const z of c.users){ const u=await store.get('users',z.id); if(u&&u.rk3&&u.rk3.code===c.id.slice(0,12)) await store.update('users',u.id,{rk3:null}); }
      return {code:c.show,users:c.users.length}; }
    if(b.userId){ const u=await store.get('users',String(b.userId)); if(!u) fail(404,'Нет такого участника.'); await store.update('users',u.id,{rk3:null}); return {userId:u.id}; }
    fail(400,'Укажите code или userId.'); }
  /* возврат оплаты (lib/pay.js): коды на места из этой оплаты отзываются (и доступ тех, кто по ним вошёл); у покупателя
     доступ закрывается, если его дала эта оплата. Доступ, полученный иначе (код старосты, другая оплата), не трогаем */
  async function refundPay(u,pay){ const cur=await store.get('payments',pay.id)||pay, codes=await store.scan('rk3codes',x=>x.pay===pay.id&&!x.revokedAt);
    for(const x of codes) await revoke({code:x.show});
    if(cur.rk3self&&u.rk3&&u.rk3.via==='pay'){ await store.update('users',u.id,{rk3:null});
      /* подарок за эту покупку: свободные подарочные коды отзываются, уже активированные друзьями — остаются */
      try{ for(const x of await store.scan('rk3codes',x=>x.buyer===u.id&&x.by==='gift'&&!x.revokedAt&&!x.n)) await store.update('rk3codes',x.id,{revokedAt:now()}); }catch(e){} }
    return codes.length; }
  D['POST /api/admin/rk3/revoke']=async req=>json(200,Object.assign({ok:true},await revoke(deps.body(req)||{})));

  /* команда бота владельцу: «/rk3 5 Иванов ИУ5-11Б» — код на 5 мест; «/rk3» — сводка; «/rk3 off RK3-…» — отозвать */
  async function bot(parts,who){ const a=parts.slice(1); WHO=String(who||'бот').slice(0,60);
    if(a[0]==='contact'){ const x=String(a[1]||''); if(x==='off'){ await setOpt('contact',''); return 'Контакт убран: на сайте будет «Задать вопрос».'; }
      if(!okContact(x)) return 'Пример: /rk3 contact @mynick (или ссылка https://…)'; await setOpt('contact',x); return 'Контакт на странице доступа: '+x; }
    if(a[0]==='pay'){ const x=String(a[1]||''); if(x==='off'){ await setOpt('payUrl',''); return 'Кнопка «Оплатить по СБП» убрана.'; }
      if(!okPay(x)) return 'Пришли ссылку на оплату по СБП из приложения банка: /rk3 pay https://qr.nspk.ru/…'; await setOpt('payUrl',x); return 'Кнопка «Оплатить по СБП» ведёт на: '+x; }
    if(a[0]==='me'){ if(a[1]==='on'||a[1]==='off') await setOpt('admin',a[1]==='on');
      return (await opts()).admin?'У тебя (владельца) доступ к РК3 открыт бесплатно. Смотреть раздел как студент: /rk3 me off':'Бесплатный доступ владельца выключен: ты видишь РК3 как студент — замки, оплата, промокод (купленный или введённый доступ работает как у всех). Вернуть: /rk3 me on'; }
    if(a[0]==='week'){ if(a[1]==='on'||a[1]==='off') await setOpt('week',a[1]==='on'); const w=cfg().week, on=(await opts()).week, d=w?new Date(w.until-1+3*3600e3).toISOString().slice(0,10).split('-').reverse().slice(0,2).join('.'):'';
      return !w?'Неделя открытых шагов выключена переменной RK3_WEEK.':on?'Неделя открытых шагов: шаги 1–6 после входа бесплатно до '+d+' 23:59 МСК (закроются сами). Выключить раньше: /rk3 week off':'Неделя открытых шагов выключена. Включить: /rk3 week on'; }
    if(a[0]==='soon'){ if(a[1]==='on'||a[1]==='off'){ await setOpt('soon',a[1]==='on'); }
      const on=(await opts()).soon; return on?'Закрытые шаги на сайте — «Скоро» (без цен и кнопки «Открыть доступ»). Запустить продажу: /rk3 soon off':'Закрытые шаги — «Открыть доступ» с ценами. Вернуть «Скоро»: /rk3 soon on'; }
    if(a[0]==='open'){ const NUMS=GEN.TOPICS.filter(T=>!T.x).map(T=>T.id), lbl=L=>L.length?L.map(id=>{ const n=NUMS.indexOf(id); return n>=0?'шаг '+(n+1):id; }).join(', '):'ничего';
      if(a[1]==='reset'){ await setOpt('member',undefined); return 'Шаги со входом — как по умолчанию: '+lbl(await member())+'.'; }
      if(!a[1]) return 'Сейчас после входа бесплатно: '+lbl(await member())+'.\n\nИзменить: /rk3 open perp,tsph,lsurf (id шагов: '+GEN.TOPICS.map(T=>T.id).join(', ')+')\nЗакрыть всё: /rk3 open off\nКак по умолчанию (шаг 1): /rk3 open reset';
      const L=memberList(a.slice(1).join(',')); if(!L||(a[1]!=='off'&&!L.length)) return 'Не узнал шаги. Пример: /rk3 open perp,tsph,lsurf';
      await setOpt('member',L); return 'После входа бесплатно: '+lbl(L)+'. Остальное — по доступу.'; }
    /* 06.12: «люди платят, а промокодов не видят» — владельцу: последние оплаты РК3, кто купил, почта и его промокоды (переслать вручную) */
    if(a[0]==='codes'){ const d=Math.min(Math.max(parseInt(a[1],10)||14,1),90), t=now();
      const pays=(await store.scan('payments',x=>/^rk3_/.test(x.plan||'')&&x.status==='succeeded'&&(x.paidAt||x.ts)>t-d*DAY)).sort((x,y)=>(y.paidAt||y.ts)-(x.paidAt||x.ts)).slice(0,25);
      if(!pays.length) return 'Оплат РК3 за '+d+' дн. нет. Застрявшие платежи: /pays';
      const all=await store.scan('rk3codes',x=>!!x.pay), out=[];
      for(const p of pays){ const u=await store.get('users',p.userId).catch(()=>null), L=all.filter(c=>c.pay===p.id);
        out.push(new Date((p.paidAt||p.ts)+3*3600e3).toISOString().slice(5,16).replace('T',' ')+' · '+p.rub+' ₽ · '+((u&&u.name)||p.userId)+(p.email?' · '+p.email:'')+(p.noReceipt?'\n  🧾 чек НЕ отправлен ЮKassa — выбей в «Мой налог» на эту почту':'')+
          (L.length?'\n'+L.map(c=>'  '+c.show+(c.revokedAt?' (отозван)':c.n>=c.seats?' (активирован: '+c.users.map(z=>z.name).join(', ')+')':' — свободен')).join('\n'):'\n  промокодов нет'+(p.plan==='rk3_1'?' (тариф на 1 человека)':''))); }
      return 'Оплаты РК3 за '+d+' дн. ('+pays.length+'):\n\n'+out.join('\n\n')+'\n\nПокупатель видит свои промокоды на сайте: кнопка «РК3» в шапке.'; }
    if(!a.length){ const t=now(), all=await store.scan('rk3codes'), codes=all.filter(c=>c.by!=='gift'), gc=all.filter(c=>c.by==='gift'), act=(await store.scan('users',u=>u.rk3&&u.rk3.until>t)).length;
      return 'РК3: активных доступов — '+act+', кодов — '+codes.length+', мест занято — '+codes.reduce((s,c)=>s+c.n,0)+' из '+codes.reduce((s,c)=>s+c.seats,0)+
        ', выручка по кодам — '+codes.reduce((s,c)=>s+(c.rub||0),0)+' ₽.'+(gc.length?'\n🎁 Подарок: у '+new Set(gc.map(c=>c.buyer)).size+' аккаунтов, кодов — '+gc.length+', активировано — '+gc.filter(c=>c.n>0).length+'.':'')+'\n\n'+(await stateText())+'\n\nНовый код: /rk3 <мест: 1, 5 или 10> [кто купил]\nКто оплатил и их промокоды: /rk3 codes [дней]\nОтозвать: /rk3 off <код>\nКонтакт на сайте: /rk3 contact @ник\nСсылка на оплату СБП: /rk3 pay <ссылка>\nЧто открыто после входа: /rk3 open\nМой бесплатный доступ владельца: /rk3 me\n«Скоро» или продажа: /rk3 soon'; }
    if(a[0]==='off'){ try{ const r=await revoke({code:a[1]}); return 'Код '+r.code+' отозван, доступ снят у '+r.users+' чел.'; }catch(e){ return 'Не вышло: '+e.message; } }
    const seats=parseInt(a[0],10); if(!(seats>=1&&seats<=50)) return 'Число мест — 1, 5 или 10. Пример: /rk3 5 Иванов';
    const [c]=await ownerCodes({seats,note:a.slice(1).join(' ')});
    return 'Код на '+seats+' '+(seats===1?'место':seats<5?'места':'мест')+' ('+c.rub+' ₽):\n\n'+c.show+'\n\nАктивировать: nachert1830.ru/new/#/ng/rk3 → «Ввести код». Действует до '+new Date(untilFrom(now())).toLocaleDateString('ru-RU')+'.'; }

  /* репетитор РК3 (./tutor.js): тот же доступ, задача пересчитывается по номеру */
  if(deps.tutor) require('./tutor').register(R,{store,now,fail,body:deps.body,json,limit,http:deps.http,gate,has,maskIp,FREE,member,freeNow,open:OPEN,iamToken:deps.iamToken,cfg:deps.tutor,liveCfg:deps.liveCfg});
  return {has,trim,grant,refundPay,bot,ownerCodes,kickMsg,gate,member,week,giveGift,MAX_DEV}; }

module.exports={register,fromEnv,WEEK_STEPS,GIFT_N,semesterEnd,devClass,uaSig,devKey,netOf,guard,MAX_NETS,NET_WIN,famOf,norm,newCode,codeId,ser,qsFor,FREE,MEMBER0,memberList,MAX_DEV,PRICES};
