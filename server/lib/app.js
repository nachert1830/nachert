/* API клуба. Одна функция обслуживает и API (/api/*), и статику клуба (club/), поэтому заголовки безопасности одни.
   createApp({cfg, store, clock, bot, log}) → {handle(req), remind(now), maintain(now)}.
   Безопасность (подробно — lk/README.md, раздел «Безопасность»):
   • регистрация только по одноразовому приглашению (или владелец из ADMIN_TG_IDS / ADMIN_YA_LOGINS);
   • вход через Яндекс ID (OAuth, код подтверждения обменивается на сервере; хранится только id и имя) или через бота;
   • вход через бота: участник нажимает «Старт» у бота, бот присылает в ЕГО чат кнопку с одноразовой ссылкой (10 минут, один раз,
     в базе — только SHA-256); входит тот браузер, где ссылку открыли. Telegram id — только из обновления на вебхук с секретом;
   • сессия — токен в заголовке Authorization (страница клуба на nachert1830.ru — другой сайт, cookie туда не дойдёт)
     или cookie HttpOnly, Secure, SameSite=Lax для страницы с адреса функции; в базе только SHA-256;
     CSRF — Origin из списка сайтов клуба, для cookie ещё токен в заголовке X-CSRF-Token;
   • лимиты запросов, журнал входов (IP усечён), выгрузка и удаление своих данных. */
'use strict';
const C=require('./crypto');
const LET=require('./letters');
const H=require('./http');
const FEAT=require('../../lk/lib/features.js');
const SYNC=require('../../lk/lib/sync.js');
const CAL=require('../../lk/lib/calendar.js');
const REM=require('../../lk/lib/reminder.js'), IL=require('./idlist');
const SRS=require('../../lk/lib/srs.js');
const EYES=require('./eyes'), GATE=require('./llm-gate');
const TUTOR=require('./tutor');
const LUKA=require('./luka');
const MM=require('./mm');
const PAY=require('./pay');
const RK3=require('./rk3');
const LABS=require('./lab');   /* Лаборатория обучения: эксперименты с предрегистрацией (docs/LAB.md) */
const AGENT=require('./agent/route');   /* агент «Мармелад-2» — за флагом AGENT_V2 */
const TEACH=require('./teacher');   /* панель преподавателя — за флагами TEACHER_PANEL / TEACHER_CTRL */

const DOCS_VERSION='2026-12-03';
const SESSION_DAYS=30, IDLE_DAYS=14, LOGIN_MIN=10, LOG_DAYS=90, ACT_DAYS=30, MAX_BODY=300*1024, EYES_BODY=3*1024*1024;
const DAY=864e5;
/* лимиты с одной сети /24 за 10 минут: студенты общежития или аудитории выходят в интернет через немногие адреса — на семинаре
   регистрируется вся группа. От перебора защищают строгие лимиты на сам объект: 5 писем в час на адрес, 5 попыток на код,
   токены входа по 192 бита */
const LOGIN_IP=100, EMAIL_IP=60;

class HttpError extends Error{ constructor(status,msg,extra){ super(msg); this.status=status; this.extra=extra; } }
const fail=(s,m,x)=>{ throw new HttpError(s,m,x); };

function maskIp(ip){ ip=String(ip||''); if(/^\d+\.\d+\.\d+\.\d+$/.test(ip)) return ip.replace(/\.\d+$/,'.0'); if(ip.includes(':')) return ip.split(':').slice(0,3).join(':')+'::/48'; return ''; }
/* учебная группа: «ИУ5-11Б», «рк6-31б» → «РК6-31Б»; пусто — не указана */
const cleanGroup=s=>{ let x=String(s||'').toUpperCase().trim().replace(/[–—]/g,'-'); if(!x.includes('-')) x=x.replace(/[\s_]+/,'-'); return x.replace(/[^А-ЯЁA-Z0-9.\/-]/g,'').slice(0,16); };
const cleanVariant=v=>{ const n=parseInt(v,10); return n>=1&&n<=40?n:0; };
const okGroup=g=>/^[А-ЯЁA-Z]{1,6}\d{0,2}[А-ЯЁA-Z]?-[\d.]{1,5}(\/\d)?[А-ЯЁA-Z]{0,2}$/.test(g);
const cleanName=s=>String(s||'').replace(/[\u0000-\u001f\u007f<>]/g,'').replace(/\s+/g,' ').trim().slice(0,60);

function createApp(o){
  const {cfg,store}=o, now=()=>(o.clock?o.clock():Date.now()), log=o.log||console, http=o.fetch||((...a)=>fetch(...a));
  let rk3=null, payApi=null, labApi=null;   /* платная подготовка к РК3 — lib/rk3, оплата — lib/pay; подключаются ниже */
  cfg.fronts=cfg.fronts||[cfg.origin]; cfg.frontUrl=cfg.frontUrl||cfg.origin+'/'; cfg.yandex=Object.assign({authUrl:'https://oauth.yandex.ru/authorize',tokenUrl:'https://oauth.yandex.ru/token',
    infoUrl:'https://login.yandex.ru/info?format=json',revokeUrl:'https://oauth.yandex.ru/revoke_token'},cfg.yandex||{}); cfg.adminYa=cfg.adminYa||[];
  const cookieName=cfg.secure?'__Host-club_sid':'club_sid';
  const isBootstrap=key=>key.startsWith('tg:')&&cfg.adminTg.includes(key.slice(3));

  /* ── конфигурация клуба ── */
  async function flagsRaw(){ const r=await store.get('config','flags'); return FEAT.normalize(r&&r.values); }
  async function settings(){ const r=await store.get('config','settings'); const w=r&&CAL.isDate(r.week1)?r.week1:(CAL.isDate(cfg.week1)?cfg.week1:CAL.DEFAULT_WEEK1); return {week1:w}; }

  /* ── лимиты запросов: фиксированное окно ── */
  async function limit(bucket,key,max,winSec){ const t=now(), w=Math.floor(t/1000/winSec);
    const n=await store.incr('ratelimit',bucket+':'+key+':'+w,'n',1,{exp:(w+1)*winSec*1000});
    if(n>max*(cfg.limitScale||1)) fail(429,'Слишком много попыток. Подождите немного и попробуйте снова.',{retry:Math.ceil(((w+1)*winSec*1000-t)/1000)}); }

  async function logLogin(req,userId,method,ok,reason){ const t=now();
    try{ await store.put('loginlog',{h:userId||'anon',r:new Date(t).toISOString()+'#'+C.token(4),ts:t,method,ok,reason:reason||'',ip:maskIp(req.ip)}); }catch(e){ log.error('loginlog',e); } }

  /* сессии пользователя: по списку в записи; у старой записи (списка нет) — Scan, как раньше */
  const sessionsOf=async u=>(await IL.load(store,'sessions',u,'sessIds',x=>x.userId===u.id))||await store.scan('sessions',x=>x.userId===u.id);
  /* ── сессии ── */
  async function newSession(req,user){ const tok=C.token(32), csrf=C.token(24), t=now();
    await store.put('sessions',{id:C.sha256(tok),userId:user.id,csrf,createdAt:t,lastSeen:t,expiresAt:t+SESSION_DAYS*DAY,dev:RK3.devClass(req&&req.headers&&req.headers['user-agent']),ua:RK3.uaSig(req&&req.headers&&req.headers['user-agent']),dk:RK3.devKey(req&&req.headers)||undefined});
    /* список сессий пользователя (users.sessIds) — logout-all, блокировка, выгрузка и trim РК3 идут по нему, а не полным Scan таблицы */
    try{ await IL.add(store,user.id,'sessIds',C.sha256(tok),{cap:100,keep:id=>store.get('sessions',id).then(Boolean),legacy:async()=>(await store.scan('sessions',x=>x.userId===user.id)).map(x=>x.id)}); }catch(e){ log.error('sessIds',e&&e.message); }
    /* платная подготовка к РК3: у аккаунта с доступом — один телефон и один компьютер; новый вход закрывает прежнее устройство того же типа (lib/rk3) */
    if(rk3&&rk3.has(user,t)&&user.role!=='admin'){ try{ await rk3.trim(user.id,C.sha256(tok)); }catch(e){ log.error('rk3 trim',e&&e.message); } }
    return {tok,cookie:H.cookie(cookieName,tok,{secure:cfg.secure,maxAge:SESSION_DAYS*86400}),csrf}; }
  /* токен — из заголовка Authorization: Bearer (страница на другом сайте) или из cookie */
  async function session(req){ const m=/^Bearer ([A-Za-z0-9_-]{20,64})$/.exec(req.headers.authorization||''), bearer=!!m, tok=m?m[1]:req.cookies[cookieName];
    if(!tok||!/^[A-Za-z0-9_-]{20,64}$/.test(tok)) return null;
    const h=C.sha256(tok), s=await store.get('sessions',h), t=now(); if(!s) return null;
    if(s.kickedAt){ req.kicked=s.kickWhy||s.dev||'d'; return null; }   /* закрыта входом на другом устройстве того же типа (lib/rk3 → trim) */
    if(s.expiresAt<t||s.lastSeen+IDLE_DAYS*DAY<t){ await store.del('sessions',h); return null; }
    const u=await store.get('users',s.userId); if(!u||u.blocked){ await store.del('sessions',h); return null; }
    /* аудит п. 2: сессия аккаунта с доступом к РК3 привязана к браузеру входа (подпись User-Agent без номеров версий) и не живёт
       сразу в нескольких сетях: другой браузер или больше RK3.MAX_NETS сетей за RK3.NET_WIN — сессия закрыта, нужно войти снова
       (а вход закроет прежнее устройство того же типа). Скопированный из DevTools токен у одногруппника так не работает */
    if(rk3&&u.role!=='admin'&&rk3.has(u,t)){ const why=RK3.guard(s,req,t);
      if(why){ if(why.kick){ await store.update('sessions',h,{kickedAt:t,kickWhy:why.kick,expiresAt:Math.min(s.expiresAt,t+DAY)}); req.kicked=why.kick; return null; }
        await store.update('sessions',h,why.set); Object.assign(s,why.set); } }
    if(t-s.lastSeen>10*60e3){ await store.update('sessions',h,{lastSeen:t}); await store.update('users',u.id,{lastSeen:t}); }
    return {h,s,user:u,bearer}; }
  const clearCookie=()=>H.cookie(cookieName,'',{secure:cfg.secure,maxAge:0});

  /* ── приглашения ── */
  /* открытая регистрация (по умолчанию): приглашения не нужны — первый вход по почте или через Яндекс ID создаёт аккаунт */
  async function inviteState(h){ if(cfg.openSignup) return {ok:true,open:true};
    if(!h) return {ok:false,why:'Клуб закрытый: для регистрации нужно приглашение.'};
    const inv=await store.get('invites',h), t=now();
    if(!inv) return {ok:false,why:'Приглашение не найдено. Проверьте ссылку.'};
    if(inv.revokedAt) return {ok:false,why:'Приглашение отозвано.'};
    if(inv.multi){ if((inv.uses||0)>=inv.maxUses) return {ok:false,why:'По этой ссылке уже зарегистрировались все, кого приглашали.'}; }
    else if(inv.usedAt) return {ok:false,why:'Приглашение уже использовано.'};
    if(inv.expiresAt<t) return {ok:false,why:'Срок приглашения истёк.'};
    return {ok:true,inv}; }
  const inviteHash=code=>typeof code==='string'&&/^[A-Za-z0-9_-]{16,64}$/.test(code)?C.sha256(code):null;
  function consentOk(c){ return !!(c&&c.terms===true&&c.pd===true); }

  /* вход существующего участника или регистрация нового */
  async function enter(req,{key,method,name,tgId,invite,consent,boot,group,variant}){
    const ident=await store.get('identities',key); let user=ident?await store.get('users',ident.userId):null, isNew=false;
    if(user&&user.blocked){ await logLogin(req,user.id,method,false,'заблокирован'); fail(403,'Доступ к личному кабинету закрыт.'); }
    if(!user){
      boot=!!boot||isBootstrap(key);
      let st=null; if(!boot){ st=await inviteState(invite); if(!st.ok){ await logLogin(req,null,method,false,'без приглашения: '+st.why); fail(403,st.why,{needInvite:true}); } }
      if(!consentOk(consent)){ await logLogin(req,null,method,false,'нет согласия'); fail(400,'Для регистрации нужно принять соглашение и дать согласие на обработку данных.',{needConsent:true}); }
      const t=now(), id=C.id('u_');
      if(st&&st.inv&&st.inv.multi){ let ok=false; for(let i=0;i<5&&!ok;i++){ const cur=await store.get('invites',invite); if(!cur||cur.revokedAt||(cur.uses||0)>=cur.maxUses) break;
          ok=!!(await store.update('invites',invite,{uses:(cur.uses||0)+1,lastUsedAt:t},{ifEq:{uses:cur.uses||0}})); }
        if(!ok) fail(403,'По этой ссылке уже зарегистрировались все, кого приглашали.',{needInvite:true}); }
      else if(st&&st.inv){ const claimed=await store.update('invites',invite,{usedAt:t,usedBy:id},{ifEq:{usedAt:null,revokedAt:null}}); if(!claimed) fail(403,'Приглашение уже использовано.',{needInvite:true}); }
      user={id,name:cleanName(name)||'Участник',role:boot?'admin':(st&&st.inv&&st.inv.role==='admin'?'admin':'member'),method,createdAt:t,
        tgId:tgId||null,ya:key.startsWith('ya:'),em:key.startsWith('em:'),...(group&&okGroup(group)?{group}:{}),...(cleanVariant(variant)?{variant:cleanVariant(variant)}:{}),consent:{terms:DOCS_VERSION,pd:DOCS_VERSION,at:t,photos:!!consent.photos,photosAt:t},reminders:Object.assign(REM.norm({}),{canWrite:true}),invite:invite?invite.slice(0,12):null};
      if(!(await store.put('identities',{id:key,userId:id,type:method,createdAt:t},{ifNotExists:true}))) fail(409,'Этот вход уже привязан к другому участнику.');
      await store.put('users',user); isNew=true; }
    const ses=await newSession(req,user); await store.update('users',user.id,{lastLogin:now()}); await logLogin(req,user.id,method,true,isNew?'регистрация':''); await logAct(user.id,isNew?'signup':'login',{m:method});
    return {resp:H.json(200,{ok:true,isNew,user:publicUser(user),csrf:ses.csrf,session:ses.tok}),cookie:ses.cookie}; }
  const publicUser=u=>({id:u.id,name:u.name,group:u.group||'',variant:u.variant||0,role:u.role,method:u.method,telegram:!!u.tgId,yandex:!!u.ya,email:!!u.em,createdAt:u.createdAt,photos:!!(u.consent&&u.consent.photos),ai:!!(u.consent&&u.consent.ai),aiAsked:!!(u.consent&&(u.consent.ai===true||u.consent.aiAt))});

  /* ── проверки запроса ── */
  /* запрос — со страницы клуба: с адреса функции (тот же сайт) или с nachert1830.ru (список FRONT_ORIGINS, ответы с CORS) */
  function sameOrigin(req){ const org=req.headers.origin; if(!org||!cfg.fronts.includes(org)) return false;
    const sfs=req.headers['sec-fetch-site']; return org!==cfg.origin||!sfs||sfs==='same-origin'||sfs==='none'; }
  function body(req,max){ if(req.body.length>(max||MAX_BODY)) fail(413,'Слишком большой запрос.');
    if(!/^application\/json\b/i.test(req.headers['content-type']||'')) fail(415,'Нужен JSON.');
    try{ const b=JSON.parse(req.body||'{}'); if(!b||typeof b!=='object'||Array.isArray(b)) throw 0; return b; }catch(e){ fail(400,'Неверный JSON.'); } }

  /* ── обработчики ── */
  const R={};
  R['GET /api/config']=async(req)=>{ await limit('cfg',maskIp(req&&req.ip)||'?',120,60); const s=await settings(); return H.json(200,{botId:(cfg.botToken.split(':')[0])||null,botName:cfg.botName||null,
    frontUrl:cfg.frontUrl,telegram:!!(cfg.dev||cfg.tgLoginOn),openSignup:!!cfg.openSignup,yandex:!!cfg.yandex.clientId,email:!!(o.mail&&o.mail.enabled),devBot:!!cfg.dev,tgLogin:cfg.botToken&&cfg.tgLogin&&cfg.tgLogin.origins.length?cfg.tgLogin:null,mainUrl:cfg.mainUrl,week1:s.week1,docs:DOCS_VERSION,features:FEAT.FEATURES.map(f=>({id:f.id,t:f.t}))}); };

  R['GET /api/invite/check']=async(req)=>{ await limit('inv',maskIp(req.ip),30,600); const st=await inviteState(inviteHash(req.query.code)); return H.json(200,{valid:st.ok,why:st.ok?'':st.why}); };

  /* ── вход через бота ──
     1) сайт ведёт на t.me/<бот>?start=login (или start=i_<код приглашения>);
     2) «Старт» приходит на вебхук (с секретом) — сервер знает Telegram id и присылает в этот чат кнопку «Войти в клуб»
        со ссылкой <клуб>/#/tg/<токен>: токен — 192 бита, в базе только SHA-256, 10 минут, один раз;
     3) по ссылке страница показывает «Войти как <имя>?» и после нажатия получает сессию.
     Ключ идёт из Telegram в браузер, который выбрал сам участник: присланная кем-то ссылка на бота ничего не даёт присылающему. */
  const loginId=tok=>C.sha256('login:'+tok).slice(0,40);
  /* ответ на «Старт» отдаётся прямо в ответе вебхуку (Telegram сам выполнит sendMessage): облаку не нужно ходить в api.telegram.org */
  async function botLoginLink(from,param){ const t=now(), key='tg:'+from.id;
    const member=await store.get('identities',key), code=/^i_[A-Za-z0-9_-]{16,62}$/.test(param||'')?param.slice(2):null, inv=code?inviteHash(code):null;
    if(!member&&!isBootstrap(key)){ const st=await inviteState(inv);
      if(!st.ok) return say(from.id,'Это бот личного кабинета Начерта. '+(code?st.why:'Вход — по личной ссылке-приглашению.')); }
    const tok=C.token(24), name=cleanName(from.first_name)||'Участник';
    await store.put('botlogin',{id:loginId(tok),key,method:'telegram',name,invite:member?null:inv,exp:t+LOGIN_MIN*60e3,used:false,createdAt:t});
    return say(from.id,'Вход в личный кабинет Начерта.\n\nНажмите кнопку — откроется кабинет, и вы войдёте. Ссылка действует '+LOGIN_MIN+' минут и срабатывает один раз. Не пересылайте её: по ней можно войти в ваш аккаунт.',
      {reply_markup:{inline_keyboard:[[{text:'Войти в кабинет',url:cfg.frontUrl+'#/tg/'+tok}]]}}); }
  /* вход владельца без Telegram: ссылку выдаёт сама функция при прямом вызове из yc (server/tools/login.js).
     Вызвать функцию напрямую может только тот, у кого есть права в облаке, — шлюз передаёт ей лишь HTTP-запросы. */
  async function ownerLink(){ const owner=cfg.adminTg[0]; if(!owner) throw new Error('ADMIN_TG_IDS не задан');
    const ex=await store.get('identities','tg:'+owner), u=ex&&await store.get('users',ex.userId);
    const tok=C.token(24), t=now(), min=30;
    await store.put('botlogin',{id:loginId(tok),key:'tg:'+owner,method:'telegram',name:(u&&u.name)||'Владелец',invite:null,exp:t+min*60e3,used:false,createdAt:t,via:'owner'});
    return {link:cfg.frontUrl+'#/tg/'+tok,minutes:min}; }
  const say=(chat,text,extra)=>Object.assign({method:'sendMessage',chat_id:chat,text,disable_web_page_preview:true},extra||{});

  /* ── вход ботом с возвратом в ту же вкладку (без номера телефона и без ссылок из чата) ──
     1) сайт: POST /api/auth/tg/start → {code, poll, url: t.me/<бот>?start=w_<code>}; в базе — SHA-256 от code и от poll, 10 минут;
     2) человек жмёт «Старт» → бот спрашивает «Войти на сайт?» с кнопкой (присланная кем-то ссылка на бота без этой кнопки ничего не даёт);
     3) кнопка «Да, войти» привязывает Telegram id к ожиданию (один раз);
     4) сайт раз в 2 секунды спрашивает POST /api/auth/tg/poll {code, poll} — poll знает только вкладка, начавшая вход, —
        и получает одноразовый вход, дальше как обычно (/api/auth/bot/redeem). */
  const waitId=code=>C.sha256('tgwait:'+code).slice(0,40);
  R['POST /api/auth/tg/start']=async(req)=>{ const b=body(req); await limit('tgw',maskIp(req.ip),30,600);
    if(!cfg.botToken||!cfg.botName) fail(404,'Вход через Telegram не настроен.');
    const code=C.token(15), poll=C.token(24), t=now(), inv=b.invite?inviteHash(b.invite):null;
    /* ret — страница сайта, куда вернуть из бота: только путь нового сайта (/new/#/…), никаких внешних адресов */
    const ret=typeof b.ret==='string'&&/^\/new\/(#\/[\w\/-]{0,80})?$/.test(b.ret)?b.ret:'/new/';
    await store.put('botlogin',{id:waitId(code),kind:'tgwait',poll:C.sha256('poll:'+poll),invite:inv,ret,tg:'',name:'',done:false,used:false,exp:t+LOGIN_MIN*60e3,createdAt:t});
    return H.json(200,{code,poll,url:'https://t.me/'+cfg.botName+'?start=w_'+code,minutes:LOGIN_MIN}); };
  R['POST /api/auth/tg/poll']=async(req)=>{ const b=body(req); await limit('tgp',maskIp(req.ip),900,600);
    const code=String(b.code||''), poll=String(b.poll||''); if(!/^[A-Za-z0-9_-]{20}$/.test(code)||!/^[A-Za-z0-9_-]{32}$/.test(poll)) fail(400,'Неверный вход.');
    const id=waitId(code), t=now(); let r=await store.get('botlogin',id);
    if(!r||r.kind!=='tgwait'||!C.safeEqual(r.poll,C.sha256('poll:'+poll))) fail(404,'Вход не найден. Нажмите «Войти через Telegram» ещё раз.',{expired:true});
    if(r.used) fail(410,'Этот вход уже использован.',{expired:true});
    if(!r.done){ if(r.exp<t) fail(410,'Время вышло. Нажмите «Войти через Telegram» ещё раз.',{expired:true});
      /* вкладка ждёт «Да, войти»: заодно забрать обновления бота (если таймер опроса не запущен или опаздывает) */
      if(cfg.tgPull){ try{ await pullBot(0); }catch(e){ log.error('бот: опрос',e&&e.message); } r=await store.get('botlogin',id); if(!r||!r.done||r.used) return H.json(200,{wait:true}); }
      else return H.json(200,{wait:true}); }
    if(!(await store.update('botlogin',id,{used:true,usedAt:t},{ifEq:{used:false}}))) fail(410,'Этот вход уже использован.',{expired:true});
    const tok=C.token(24), key='tg:'+r.tg, member=!!(await store.get('identities',key));
    await store.put('botlogin',{id:loginId(tok),key,method:'telegram',name:r.name,invite:member?null:r.invite,exp:t+LOGIN_MIN*60e3,used:false,createdAt:t});
    return H.json(200,{token:tok,name:r.name,member}); };
  /* можно ли этому человеку войти (участник, владелец или регистрация открыта/по приглашению) */
  async function waitAllowed(key,r){ if(await store.get('identities',key)||isBootstrap(key)) return {ok:true}; return inviteState(r.invite); }
  async function botWaitStart(from,code){ const r=/^[A-Za-z0-9_-]{20}$/.test(code)?await store.get('botlogin',waitId(code)):null;
    if(!r||r.kind!=='tgwait'||r.used||r.done||r.exp<now()) return say(from.id,'Эта ссылка для входа устарела. Вернитесь на сайт и нажмите «Войти через Telegram» ещё раз.');
    const st=await waitAllowed('tg:'+from.id,r); if(!st.ok) return say(from.id,'Это бот личного кабинета Начерта. '+(st.why||'Регистрация сейчас закрыта.'));
    /* 07.12: «Да, войти» — кнопка-ссылка: нажал — сразу на сайте и уже вошёл (без второй кнопки «Вернуться на сайт»).
       В ней одноразовый вход (10 минут, один раз) и страница возврата; когда он использован, вкладка, начавшая вход, тоже входит
       (redeem привязывает ожидание к этому Telegram). Ответ идёт прямо в ответе на «Старт» — отдельного запроса к Telegram нет.
       protect_content: сообщение нельзя переслать или сохранить — ссылку не передать другому. */
    const tok=C.token(24), key='tg:'+from.id, member=!!(await store.get('identities',key)), t=now(), name=cleanName(from.first_name)||'Участник';
    await store.put('botlogin',{id:loginId(tok),key,method:'telegram',name,invite:member?null:r.invite||null,wait:waitId(code),exp:Math.min(r.exp,t+LOGIN_MIN*60e3),used:false,createdAt:t});
    return say(from.id,'Войти на сайт Начерта (nachert1830.ru)?\n\nНажмите «Да, войти» — сайт откроется, и вы уже войдёте. Если вы сейчас не входили на сайте — ничего не нажимайте.',
      {protect_content:true,reply_markup:{inline_keyboard:[[{text:'✅ Да, войти',url:cfg.frontUrl+'#/tg/'+tok+'/r/'+encodeURIComponent(r.ret||'/new/')}]]}}); }
  /* кнопка «Да, войти» старых сообщений (до 07.12) была не ссылкой, а callback — они продолжают работать */
  async function botWaitConfirm(cb,code){ const from=cb.from, ans=(text,alert)=>({method:'answerCallbackQuery',callback_query_id:cb.id,text,show_alert:!!alert});
    const id=/^[A-Za-z0-9_-]{20}$/.test(code)?waitId(code):null, r=id&&await store.get('botlogin',id);
    if(!r||r.kind!=='tgwait'||r.used||r.exp<now()) return ans('Вход устарел. Нажмите «Войти через Telegram» на сайте ещё раз.',true);
    if(r.done) return ans(r.tg===String(from.id)?'Уже подтверждено — вернитесь на сайт.':'Этот вход уже подтвердил другой аккаунт.',true);
    const st=await waitAllowed('tg:'+from.id,r); if(!st.ok) return ans(st.why||'Регистрация сейчас закрыта.',true);
    if(!(await store.update('botlogin',id,{done:true,tg:String(from.id),name:cleanName(from.first_name)||'Участник'},{ifEq:{done:false}}))) return ans('Этот вход уже подтверждён.',true);
    /* вместо «Да, войти» — кнопка «Вернуться на сайт» на ту страницу, где начат вход (вкладка там уже вошла сама, опрашивая сервер);
       ошибка Telegram вход не ломает */
    /* 06.12: «Вернуться на сайт» сама входит: кнопка Telegram открывает сайт во встроенном браузере или другом приложении, где вкладка,
       начавшая вход, не видна — там человек оказывался не вошедшим. Теперь в кнопке одноразовый вход (10 минут, один раз) и страница
       возврата: кабинет входит и сразу отправляет на неё (lk/index.html, #/tg/<вход>/r/<страница>) */
    let back=cfg.mainUrl+(r.ret||'/new/');
    try{ const tok=C.token(24), key='tg:'+from.id, member=!!(await store.get('identities',key)), t=now();
      await store.put('botlogin',{id:loginId(tok),key,method:'telegram',name:cleanName(from.first_name)||'Участник',invite:member?null:r.invite||null,exp:t+LOGIN_MIN*60e3,used:false,createdAt:t});
      back=cfg.frontUrl+'#/tg/'+tok+'/r/'+encodeURIComponent(r.ret||'/new/'); }catch(e){}
    if(cb.message&&cb.message.chat&&o.bot) await Promise.race([Promise.resolve().then(()=>o.bot.api('editMessageText',{chat_id:cb.message.chat.id,message_id:cb.message.message_id,
      text:'✅ Вход подтверждён — вкладка на сайте уже вошла.',reply_markup:{inline_keyboard:[[{text:'↩️ Вернуться на сайт',url:back}]]}})).catch(()=>{}),new Promise(r=>setTimeout(r,2000))]);
    return ans('Готово! Возвращайтесь на сайт — вы уже вошли.'); }

  /* шаг 3: confirm=false — только узнать имя («Войти как …?»), confirm=true — войти */
  R['POST /api/auth/bot/redeem']=async(req)=>{ const b=body(req); await limit('login',maskIp(req.ip),LOGIN_IP,600);
    const tok=String(b.token||''); if(!/^[A-Za-z0-9_-]{30,40}$/.test(tok)) fail(400,'Ссылка для входа неверная. Нажмите «Старт» у бота ещё раз.');
    const id=loginId(tok), r=await store.get('botlogin',id), t=now();
    if(!r||r.exp<t||r.kind){ await logLogin(req,null,'telegram',false,'ссылка устарела'); fail(410,'Ссылка для входа устарела. Нажмите «Старт» у бота ещё раз — придёт новая.',{expired:true}); }
    if(r.used){ await logLogin(req,null,'telegram',false,'повтор ссылки'); fail(410,'Эта ссылка уже использована. Нажмите «Старт» у бота ещё раз — придёт новая.',{expired:true}); }
    const key=r.key||'tg:'+r.tg, method=r.method||'telegram', member=!!(await store.get('identities',key));
    if(!b.confirm) return H.json(200,Object.assign({name:r.name,member,method},r.label?{label:r.label}:{}));
    const nm=cleanName(b.name);
    const consent=consentOk(b.consent)?{terms:true,pd:true,photos:!!b.consent.photos}:null;
    if(!member&&!consent) fail(400,'Для регистрации нужно принять соглашение и дать согласие на обработку данных.',{needConsent:true});
    if(!(await store.update('botlogin',id,{used:true,usedAt:t},{ifEq:{used:false}}))) fail(410,'Эта ссылка уже использована.',{expired:true});
    /* вход по кнопке «Да, войти»: вкладка, где он начат, тоже входит (первый подтвердивший Telegram, один раз) */
    if(r.wait){ const w=await store.get('botlogin',r.wait); if(w&&w.kind==='tgwait'&&!w.used&&!w.done&&w.exp>=t)
      await store.update('botlogin',r.wait,{done:true,tg:key.slice(3),name:r.name},{ifEq:{done:false}}); }
    return enter(req,{key,method,name:nm||r.name,group:cleanGroup(b.group),variant:b.variant,tgId:key.startsWith('tg:')?key.slice(3):null,invite:r.invite,consent,boot:r.boot}); };

  /* ── официальный вход Telegram (oauth.telegram.org) — убран 05.12 (решение автора, аудит п. 6): Telegram — только через бота
     (кнопка «Telegram» на сайте → бот → «Да, войти», или /login у бота). Аккаунты те же (identities tg:<id>), никто не теряет вход. ── */
  R['POST /api/auth/telegram']=async()=>fail(410,'Этот способ входа отключён. Нажми «Telegram» — вход через бота Начерта.');

  /* ── вход по почте: код из 6 цифр на 10 минут, 5 попыток ──
     Адрес почты не хранится: в базе только SHA-256 от него (ключ входа em:<хеш>) и хеш кода. Писать участнику потом нечем — и не нужно. */
  const mailer=o.mail||{enabled:false};
  const normEmail=e=>String(e||'').trim().toLowerCase();
  const okEmail=e=>e.length<=254&&/^[^\s@<>()",;:]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(e);
  const emKey=e=>'em:'+C.sha256('email:'+e).slice(0,40), emRec=e=>C.sha256('emcode:'+e).slice(0,40);
  const maskEmail=e=>{ const [u,d]=e.split('@'); return (u.length<=2?u[0]+'•':u.slice(0,2)+'•••')+'@'+d; };
  R['POST /api/auth/email/start']=async(req)=>{ const b=body(req), e=normEmail(b.email);
    if(!mailer.enabled) fail(404,'Вход по почте пока не настроен.');
    if(!okEmail(e)) fail(400,'Проверьте адрес почты.');
    /* лимиты — по паре IP + адрес (5 в час): чужой адрес с другого IP не заблокировать. Общий потолок на адрес (30 в час) — только от бомбардировки ящика */
    const ipm=maskIp(req.ip); await limit('emip',ipm,EMAIL_IP,600); await limit('emaddr',C.sha256(ipm+'|'+e).slice(0,24),5,3600); await limit('emaddrall',C.sha256(e).slice(0,24),30,3600);
    const key=emKey(e), member=!!(await store.get('identities',key)), inv=member?null:inviteHash(b.invite);
    /* ответ одинаков для участника и чужого адреса (нельзя выяснить, кто в клубе): без действующего приглашения письмо не уходит, ответ — тот же. Приглашение проверяет /api/invite/check */
    if(!member){ const st=await inviteState(inv); if(!st.ok){ await logLogin(req,null,'email',false,'без приглашения: '+st.why); return H.json(200,{ok:true,to:maskEmail(e),minutes:LOGIN_MIN}); } }
    const code=String(require('crypto').randomInt(0,1e6)).padStart(6,'0'), t=now();
    await store.put('botlogin',{id:emRec(e),kind:'emcode',code:C.sha256(code+':'+e),invite:inv,tries:0,exp:t+LOGIN_MIN*60e3,createdAt:t});
    const r=await mailer.send(Object.assign({to:e},LET.loginCode(code,LOGIN_MIN)));
    if(!r||!r.ok){ log.error('почта',r&&r.error); fail(502,'Не получилось отправить письмо. Попробуйте ещё раз через минуту.'); }
    return H.json(200,{ok:true,to:maskEmail(e),minutes:LOGIN_MIN}); };
  R['POST /api/auth/email/verify']=async(req)=>{ const b=body(req), e=normEmail(b.email), code=String(b.code||'').replace(/\D/g,''), t=now();
    await limit('emver',maskIp(req.ip),LOGIN_IP,600);
    const r=okEmail(e)?await store.get('botlogin',emRec(e)):null;
    if(!r||r.kind!=='emcode'||r.exp<t) fail(410,'Код устарел. Запросите новый.',{expired:true});
    if(r.tries>=5) fail(429,'Слишком много попыток. Запросите новый код.',{expired:true});
    if(!(await store.update('botlogin',r.id,{tries:r.tries+1},{ifEq:{tries:r.tries}}))) fail(409,'Попробуйте ещё раз.');
    if(code.length!==6||!C.safeEqual(C.sha256(code+':'+e),r.code)){ await logLogin(req,null,'email',false,'неверный код'); fail(400,'Код не подошёл. Осталось попыток: '+(4-r.tries)+'.'); }
    await store.del('botlogin',r.id);
    const tok=C.token(24);
    await store.put('botlogin',{id:loginId(tok),key:emKey(e),method:'email',name:'Участник',label:maskEmail(e),invite:r.invite||null,exp:t+LOGIN_MIN*60e3,used:false,createdAt:t});
    return H.json(200,{token:tok}); };

  R['POST /api/tg/webhook']=async(req)=>{ if(!cfg.webhookSecret||!C.safeEqual(req.headers['x-telegram-bot-api-secret-token']||'',cfg.webhookSecret)) fail(403,'нет');
    let u={}; try{ u=JSON.parse(req.body||'{}'); }catch(e){} const act=await onUpdate(u); return H.json(200,act||{ok:true}); };

  /* ── вход через Яндекс ID (OAuth 2.0, код подтверждения) ──
     1) страница клуба уходит на /api/auth/yandex/start?ret=<страница>&s=<случайная строка из sessionStorage>[&invite|&link];
     2) сервер запоминает state (10 минут, один раз) и отправляет на oauth.yandex.ru;
     3) Яндекс возвращает на /api/auth/yandex/callback с кодом; сервер меняет код на токен (с Client secret), берёт id и имя,
        сразу отзывает токен Яндекса и отправляет на <страница>#/ya/<одноразовый вход>/<s>;
     4) страница сверяет s со своим sessionStorage (вход начат в этом же браузере) и показывает «Войти как …?».
     Хранится только Yandex id и имя; логин Яндекса — только для сравнения с ADMIN_YA_LOGINS, не сохраняется. */
  const stateId=st=>C.sha256('yastate:'+st).slice(0,40), linkId=code=>C.sha256('link:'+code).slice(0,40);
  const okRet=u=>typeof u==='string'&&(u===cfg.frontUrl||cfg.fronts.some(f=>u===f+'/'||u===f+'/lk/'||u===f+'/club/'));
  const back=(ret,frag)=>({statusCode:302,headers:{Location:ret+'#/'+frag,'Cache-Control':'no-store'},body:''});
  R['GET /api/auth/yandex/start']=async(req)=>{ const q=req.query||{};
    if(!cfg.yandex.clientId) fail(404,'Вход через Яндекс ID не настроен.');
    const ret=okRet(q.ret)?q.ret:cfg.frontUrl; if(!/^[A-Za-z0-9_-]{16,64}$/.test(q.s||'')) return back(ret,'oops/state');
    await limit('yastart',maskIp(req.ip),LOGIN_IP,600);
    const t=now(), st=C.token(24), rec={id:stateId(st),kind:'yastate',ret,cs:q.s,exp:t+LOGIN_MIN*60e3,used:false,createdAt:t};
    if(q.link){ const l=/^[A-Za-z0-9_-]{20,40}$/.test(q.link)?await store.get('botlogin',linkId(q.link)):null;
      if(!l||l.kind!=='link'||l.used||l.exp<t||l.to!=='yandex') return back(ret,'oops/link'); rec.link=l.id; }
    else if(q.invite&&inviteHash(q.invite)) rec.invite=inviteHash(q.invite);
    await store.put('botlogin',rec);
    const u=new URL(cfg.yandex.authUrl); u.search=new URLSearchParams({response_type:'code',client_id:cfg.yandex.clientId,redirect_uri:cfg.origin+'/api/auth/yandex/callback',state:st,force_confirm:'no'}).toString();
    return {statusCode:302,headers:{Location:u.toString(),'Cache-Control':'no-store'},body:''}; };

  async function yandexProfile(code){
    const tr=await http(cfg.yandex.tokenUrl,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},signal:AbortSignal.timeout(8000),
      body:new URLSearchParams({grant_type:'authorization_code',code,client_id:cfg.yandex.clientId,client_secret:cfg.yandex.secret}).toString()});
    const tj=await tr.json().catch(()=>({})); if(!tr.ok||!tj.access_token) throw new Error('token: '+tr.status+' '+(tj.error||''));
    const ir=await http(cfg.yandex.infoUrl,{headers:{Authorization:'OAuth '+tj.access_token},signal:AbortSignal.timeout(8000)});
    const p=await ir.json().catch(()=>({}));
    /* токен Яндекса больше не нужен — отзываем, не храним */
    http(cfg.yandex.revokeUrl,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},signal:AbortSignal.timeout(5000),
      body:new URLSearchParams({access_token:tj.access_token,client_id:cfg.yandex.clientId,client_secret:cfg.yandex.secret}).toString()}).catch(()=>{});
    if(!ir.ok||!/^\d{1,20}$/.test(String(p.id||''))) throw new Error('info: '+ir.status);
    if(p.client_id&&p.client_id!==cfg.yandex.clientId) throw new Error('чужое приложение');
    return {id:String(p.id),name:cleanName(p.first_name||p.display_name||p.real_name)||'Участник',login:String(p.login||'').toLowerCase()}; }

  R['GET /api/auth/yandex/callback']=async(req)=>{ const q=req.query||{}, t=now();
    const rec=/^[A-Za-z0-9_-]{30,40}$/.test(q.state||'')?await store.get('botlogin',stateId(q.state)):null;
    if(!rec||rec.kind!=='yastate'||rec.exp<t||rec.used) return back(cfg.frontUrl,'oops/state');
    if(!(await store.update('botlogin',rec.id,{used:true,usedAt:t},{ifEq:{used:false}}))) return back(rec.ret,'oops/state');
    if(q.error||!q.code) return back(rec.ret,'oops/denied');
    let p; try{ p=await yandexProfile(String(q.code).slice(0,200)); }catch(e){ log.error('Яндекс ID',e&&e.message); await logLogin(req,null,'yandex',false,'Яндекс ID не ответил'); return back(rec.ret,'oops/fail'); }
    const key='ya:'+p.id;
    if(rec.link){ const l=await store.get('botlogin',rec.link);
      if(!l||l.used||l.exp<t||!(await store.update('botlogin',l.id,{used:true,usedAt:t},{ifEq:{used:false}}))) return back(rec.ret,'oops/link');
      const ex=await store.get('identities',key); if(ex&&ex.userId!==l.userId) return back(rec.ret,'oops/taken');
      return back(rec.ret,'link/'+(await linkOk(l.userId,key))+'/'+rec.cs); }
    const login=normLogin(p.login), member=!!(await store.get('identities',key)), boot=!!login&&cfg.adminYa.map(normLogin).includes(login);
    if(!member&&!boot){ const st=await inviteState(rec.invite); if(!st.ok){ await logLogin(req,null,'yandex',false,'без приглашения: '+st.why); return back(rec.ret,'oops/'+(rec.invite?'invite':'noinvite')); } }
    const tok=C.token(24);
    await store.put('botlogin',{id:loginId(tok),key,method:'yandex',name:p.name,invite:member?null:rec.invite||null,boot,exp:t+LOGIN_MIN*60e3,used:false,createdAt:t});
    return back(rec.ret,'ya/'+tok+'/'+rec.cs); };

  /* в логинах Яндекса точка и дефис — одно и то же */
  const normLogin=x=>String(x||'').toLowerCase().replace(/\./g,'-');
  /* ── второй способ входа: привязать Яндекс ID или Telegram к уже существующему аккаунту ──
     Код привязки (10 минут) → вход в Яндекс или «Старт» у бота → одноразовая ссылка #/link/<токен>, которую подтверждает
     только браузер, где открыт ТОТ ЖЕ аккаунт: присланная кем-то ссылка на привязку не подцепит ваш вход к чужому аккаунту. */
  const okId=tok=>C.sha256('linkok:'+tok).slice(0,40);
  async function linkOk(userId,key){ const tok=C.token(24), t=now();
    await store.put('botlogin',{id:okId(tok),kind:'linkok',userId,key,exp:t+LOGIN_MIN*60e3,used:false,createdAt:t}); return tok; }
  async function linkCode(S,to){ const code=C.token(18), t=now(); await limit('link',S.user.id,10,3600);
    await store.put('botlogin',{id:linkId(code),kind:'link',to,userId:S.user.id,exp:t+LOGIN_MIN*60e3,used:false,createdAt:t}); return code; }
  async function linkTelegram(from,code){ const t=now(), l=/^[A-Za-z0-9_-]{20,40}$/.test(code)?await store.get('botlogin',linkId(code)):null;
    if(!l||l.kind!=='link'||l.to!=='telegram'||l.used||l.exp<t) return say(from.id,'Ссылка для привязки устарела. Нажмите «Привязать Telegram» в профиле личного кабинета ещё раз.');
    const key='tg:'+from.id, ex=await store.get('identities',key);
    if(ex&&ex.userId!==l.userId) return say(from.id,'Этот Telegram уже привязан к другому аккаунту.');
    if(!(await store.update('botlogin',l.id,{used:true,usedAt:t},{ifEq:{used:false}}))) return say(from.id,'Ссылка уже использована.');
    const tok=await linkOk(l.userId,key);
    return say(from.id,'Привязка Telegram к личному кабинету. Нажмите кнопку — откроется кабинет, где вы вошли, и привязка завершится. Ссылка действует '+LOGIN_MIN+' минут.',
      {reply_markup:{inline_keyboard:[[{text:'Привязать к кабинету',url:cfg.frontUrl+'#/link/'+tok}]]}}); }

  /* — с сессией — */
  const A={};
  A['GET /api/me']=async(req,S)=>{ const [fl,st]=await Promise.all([flagsRaw(),settings()]);
    return H.json(200,{user:publicUser(S.user),csrf:S.s.csrf,flags:FEAT.effective(fl,S.user.role),week1:st.week1,reminders:Object.assign(REM.norm(S.user.reminders),{canWrite:S.user.reminders&&S.user.reminders.canWrite!==false&&!!S.user.tgId}),
      botName:cfg.botName||null,mainUrl:cfg.mainUrl,docs:DOCS_VERSION}); };
  A['POST /api/auth/logout']=async(req,S)=>{ await store.del('sessions',S.h); return {resp:H.json(200,{ok:true}),cookie:clearCookie()}; };
  A['POST /api/auth/logout-all']=async(req,S)=>{ const all=await sessionsOf(S.user); for(const s of all) await store.del('sessions',s.id); try{ if(Array.isArray(S.user.sessIds)) await store.update('users',S.user.id,{sessIds:[]}); }catch(e){} return {resp:H.json(200,{ok:true,closed:all.length}),cookie:clearCookie()}; };

  A['GET /api/progress']=async(req,S)=>{ const p=await store.get('progress',S.user.id); return H.json(200,p?{data:p.data||{},mt:p.mt||{},rev:p.rev||0,updatedAt:p.updatedAt}:{data:{},mt:{},rev:0,empty:true}); };
  A['PUT /api/progress']=async(req,S)=>{ const fl=FEAT.effective(await flagsRaw(),S.user.role); if(!fl.sync) fail(403,'Синхронизация сейчас выключена.');
    await limit('sync',S.user.id,60,300); const b=body(req), bad=SYNC.validate(b); if(bad) fail(400,'Прогресс не принят: '+bad+'.');
    for(let i=0;i<3;i++){ const cur=await store.get('progress',S.user.id), merged=SYNC.merge(cur||{},SYNC.clean(b));
      if(SYNC.size(merged)>SYNC.LIMIT_TOTAL) fail(413,'Прогресс слишком большой.');
      const rev=((cur&&cur.rev)||0)+1, rec={id:S.user.id,data:merged.data,mt:merged.mt,rev,updatedAt:now()};
      const ok=cur?await store.update('progress',S.user.id,{data:rec.data,mt:rec.mt,rev,updatedAt:rec.updatedAt},{ifEq:{rev:cur.rev||0}}):await store.put('progress',rec,{ifNotExists:true});
      if(ok) return H.json(200,{data:rec.data,mt:rec.mt,rev}); }
    fail(409,'Прогресс меняется с другого устройства — попробуйте ещё раз.'); };

  A['POST /api/me/profile']=async(req,S)=>{ const b=body(req), set={};
    if(b.name!=null){ const n=cleanName(b.name); if(!n) fail(400,'Имя не может быть пустым.'); set.name=n; }
    if(b.group!=null){ const g=cleanGroup(b.group); if(g&&!okGroup(g)) fail(400,'Группа — как в расписании, например ИУ5-12/6.'); set.group=g; }
    if(b.variant!=null) set.variant=cleanVariant(b.variant);
    if(b.photos!=null) set.consent=Object.assign({},S.user.consent,{photos:b.photos===true,photosAt:now()});
    /* согласие на отправку текста вопроса и фото листа зарубежной модели (наставник, docs/TUTOR.md) */
    if(b.ai!=null) set.consent=Object.assign({},set.consent||S.user.consent,{ai:b.ai===true,aiAt:now()});
    const u=await store.update('users',S.user.id,set); return H.json(200,{user:publicUser(u)}); };

  A['POST /api/me/reminders']=async(req,S)=>{ const fl=FEAT.effective(await flagsRaw(),S.user.role); if(!fl.reminders) fail(403,'Напоминания сейчас выключены.');
    const b=body(req), cur=S.user.reminders||{}, next=REM.norm(Object.assign({},cur,b));
    if(b.tz!=null&&!REM.validTz(b.tz)) fail(400,'Неизвестный часовой пояс.');
    if(b.enabled&&!S.user.tgId) fail(409,'Напоминания приходят в Telegram — сначала привяжите его: «Настройки» → «Способы входа».',{needTelegram:true});
    let canWrite=cur.canWrite;
    if(next.enabled&&(!cur.enabled||cur.canWrite===false)){ await limit('remtest',S.user.id,5,3600);
      const r=await o.bot.send(S.user.tgId,'Напоминания личного кабинета Начерта включены: не чаще раза в день, около '+next.time+', тихие часы '+next.quietFrom+'–'+next.quietTo+'. Пауза — /pause или в профиле личного кабинета.');
      canWrite=!!(r&&r.ok);
      if(!canWrite){ await store.update('users',S.user.id,{reminders:Object.assign({},cur,{canWrite:false})});
        fail(409,'Бот пока не может вам писать. Откройте бота и нажмите «Старт», затем включите напоминания ещё раз.',{needStart:true,bot:cfg.botName?'https://t.me/'+cfg.botName+'?start=remind':null}); } }
    const rec=Object.assign({},next,{canWrite:canWrite!==false,lastSent:cur.lastSent||null});
    await store.update('users',S.user.id,{reminders:rec}); return H.json(200,{reminders:REM.norm(rec)}); };

  A['POST /api/me/link']=async(req,S)=>{ const b=body(req);
    if(b.to==='telegram'){ if(S.user.tgId) fail(409,'Telegram уже привязан.'); if(!cfg.botName) fail(404,'Бот не настроен.');
      return H.json(200,{url:'https://t.me/'+cfg.botName+'?start=l_'+(await linkCode(S,'telegram'))}); }
    if(b.to==='yandex'){ if(S.user.ya) fail(409,'Яндекс ID уже привязан.'); if(!cfg.yandex.clientId) fail(404,'Вход через Яндекс ID не настроен.');
      if(!okRet(b.ret)||!/^[A-Za-z0-9_-]{16,64}$/.test(b.s||'')) fail(400,'Неверный адрес возврата.');
      return H.json(200,{url:cfg.origin+'/api/auth/yandex/start?'+new URLSearchParams({link:await linkCode(S,'yandex'),ret:b.ret,s:b.s}).toString()}); }
    if(b.to==='email'){ const e=normEmail(b.email); if(!mailer.enabled) fail(404,'Вход по почте пока не настроен.'); if(!okEmail(e)) fail(400,'Проверьте адрес почты.');
      await limit('link',S.user.id,10,3600); const ex=await store.get('identities',emKey(e)); if(ex&&ex.userId!==S.user.id) fail(409,'Эта почта уже привязана к другому аккаунту.');
      const code=String(require('crypto').randomInt(0,1e6)).padStart(6,'0'), t=now();
      await store.put('botlogin',{id:C.sha256('emlink:'+S.user.id+':'+e).slice(0,40),kind:'emlink',code:C.sha256(code+':'+e),tries:0,exp:t+LOGIN_MIN*60e3,createdAt:t});
      const r=await mailer.send(Object.assign({to:e},LET.linkCode(code,LOGIN_MIN)));
      if(!r||!r.ok) fail(502,'Не получилось отправить письмо. Попробуйте ещё раз через минуту.');
      return H.json(200,{to:maskEmail(e),minutes:LOGIN_MIN}); }
    fail(400,'Что привязать: telegram, yandex или email.'); };
  A['POST /api/me/link/email']=async(req,S)=>{ const b=body(req), e=normEmail(b.email), code=String(b.code||'').replace(/\D/g,''), t=now();
    const id=C.sha256('emlink:'+S.user.id+':'+e).slice(0,40), r=okEmail(e)?await store.get('botlogin',id):null;
    if(!r||r.kind!=='emlink'||r.exp<t) fail(410,'Код устарел. Запросите новый.');
    if(r.tries>=5) fail(429,'Слишком много попыток. Запросите новый код.');
    if(!(await store.update('botlogin',id,{tries:r.tries+1},{ifEq:{tries:r.tries}}))) fail(409,'Попробуйте ещё раз.');
    if(code.length!==6||!C.safeEqual(C.sha256(code+':'+e),r.code)) fail(400,'Код не подошёл.');
    await store.del('botlogin',id);
    const ex=await store.get('identities',emKey(e)); if(ex&&ex.userId!==S.user.id) fail(409,'Эта почта уже привязана к другому аккаунту.');
    if(!ex) await store.put('identities',{id:emKey(e),userId:S.user.id,type:'email',createdAt:t},{ifNotExists:true});
    const u=await store.update('users',S.user.id,{em:true}); await logLogin(req,S.user.id,'email',true,'привязка почты');
    return H.json(200,{user:publicUser(u)}); };
  A['POST /api/me/link/confirm']=async(req,S)=>{ const b=body(req), tok=String(b.token||''), t=now();
    const r=/^[A-Za-z0-9_-]{30,40}$/.test(tok)?await store.get('botlogin',okId(tok)):null;
    if(!r||r.kind!=='linkok'||r.used||r.exp<t) fail(410,'Ссылка для привязки устарела. Нажмите «Привязать» в настройках ещё раз.');
    if(r.userId!==S.user.id) fail(403,'Эта ссылка привязки — для другого аккаунта. Привязка не выполнена.');
    const ex=await store.get('identities',r.key); if(ex&&ex.userId!==S.user.id) fail(409,'Этот вход уже привязан к другому аккаунту.');
    if(!(await store.update('botlogin',r.id,{used:true,usedAt:t},{ifEq:{used:false}}))) fail(410,'Ссылка уже использована.');
    const tg=r.key.startsWith('tg:');
    if(!ex) await store.put('identities',{id:r.key,userId:S.user.id,type:tg?'telegram':'yandex',createdAt:t},{ifNotExists:true});
    const u=await store.update('users',S.user.id,tg?{tgId:r.key.slice(3),reminders:Object.assign({},S.user.reminders||{},{canWrite:true})}:{ya:true});
    await logLogin(req,S.user.id,tg?'telegram':'yandex',true,'привязка');
    return H.json(200,{user:publicUser(u),linked:tg?'telegram':'yandex'}); };
  A['GET /api/me/logins']=async(req,S)=>{ const l=await store.query('loginlog',S.user.id,{desc:true,limit:50}); return H.json(200,{logins:l.map(x=>({ts:x.ts,method:x.method,ok:x.ok,reason:x.reason,ip:x.ip}))}); };

  A['GET /api/me/requests']=async(req,S)=>{ const l=(await IL.load(store,'feedback',S.user,'privIds',x=>x.userId===S.user.id&&x.feature==='privacy'))||await store.scan('feedback',x=>x.userId===S.user.id&&x.feature==='privacy');
    return H.json(200,{requests:l.sort((a,b)=>b.ts-a.ts).map(f=>({ts:f.ts,text:f.text,reply:f.reply||null,replyAt:f.replyAt||null}))}); };
  A['GET /api/me/export']=async(req,S)=>{ await limit('export',S.user.id,10,3600); const u=S.user;
    const [ids,prog,ses,logs,fb]=await Promise.all([store.scan('identities',x=>x.userId===u.id),store.get('progress',u.id),sessionsOf(u),
      store.query('loginlog',u.id),store.scan('feedback',x=>x.userId===u.id)]), qs=await store.scan('ask',x=>x.userId===u.id);
    const out={exportedAt:new Date(now()).toISOString(),about:'Все данные, которые личный кабинет Начерта хранит о вас (nachert1830.ru).',
      user:{id:u.id,name:u.name,group:u.group||null,variant:u.variant||null,role:u.role,method:u.method,telegramId:u.tgId||null,createdAt:u.createdAt,lastLogin:u.lastLogin||null,consent:u.consent,reminders:u.reminders,blocked:!!u.blocked},
      identities:ids.map(i=>({type:i.type,key:i.id,createdAt:i.createdAt})),
      progress:prog?{data:prog.data,updatedAt:prog.updatedAt}:null,
      sessions:ses.map(s=>({createdAt:s.createdAt,lastSeen:s.lastSeen,expiresAt:s.expiresAt,current:s.id===S.h})),
      loginLog:logs.map(x=>({ts:x.ts,method:x.method,ok:x.ok,reason:x.reason,ip:x.ip})),feedback:fb.map(f=>({ts:f.ts,feature:f.feature,mood:f.mood,text:f.text,reply:f.reply||null})),
      questions:qs.map(q=>({createdAt:q.createdAt,src:q.src,messages:q.msgs.map(m=>({from:m.from==='a'?'поддержка':'вы',text:m.text,photo:!!m.img,ts:m.ts}))})),
      tutor:await TUTOR.exportOf(store,u.id), ...(cfg.teacher&&cfg.teacher.panel?{teacherGroup:await TEACH.exportOf(store,u.id)}:{})};
    return H.json(200,out,{'Content-Disposition':'attachment; filename="nachert-club-my-data.json"'}); };

  A['POST /api/me/delete']=async(req,S)=>{ const b=body(req); if(b.confirm!=='УДАЛИТЬ') fail(400,'Подтвердите удаление словом УДАЛИТЬ.');
    await removeUser(S.user.id); log.log&&log.log('аккаунт удалён',S.user.id); return {resp:H.json(200,{ok:true}),cookie:clearCookie()}; };

  /* глаза сканера: фото чертежа → модель со зрением → подписи точек (server/lib/eyes.js). Фото не сохраняется */
  A['POST /api/eyes']=async(req,S)=>{ const ec=o.eyes; if(!ec||!ec.on) fail(503,'Проверка по фото пока не подключена.');
    const b=body(req,EYES_BODY), img=String(b.img||''), admin=S.user.role==='admin'; await limit('eyes',S.user.id,admin?1000:60,3600);
    if(!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/]+=*$/.test(img)) fail(400,'Нужно фото (JPEG, PNG или WebP).');
    const w=Math.round(+b.w)||0, h=Math.round(+b.h)||0; if(!(w>=200&&h>=200&&w<=4096&&h<=4096)) fail(400,'Размер фото — от 200 до 4096 px.');
    const dz=[1,2,3,4,5].includes(+b.dz)?+b.dz:null, n=cleanVariant(b.n)||null;
    /* consent — студент отметил, что лист его (или пример) и фото можно отправить зарубежной модели; без отметки — только Yandex */
    /* лучшая (зарубежная) модель: кому можно (EYES_BEST_FOR) и нужна ли отметка «лист мой» (EYES_BEST_DEFAULT — стенд владельца) */
    /* зарубежная модель (Claude через ProxyAPI) — только с отметкой студента (b.consent: лист его, фото можно отправить за рубеж —
       трансграничная передача, ст. 12 152-ФЗ) или владельцу; без отметки — российская модель (Yandex), а режимы, которым нужна
       зарубежная, отвечают 403 с объяснением. Регистрация открыта всем — «кабинет для одного владельца» больше не так */
    /* единый сторож (lib/llm-gate.js): при LLM_BRIDGE_CONSENT=1 — ещё и действующее согласие моста; без согласия запрос за рубеж не уходит */
    const consent=(admin||b.consent===true)&&(!GATE.bridgeNeeded(ec.gate)||await GATE.bridge(store,S.user.id));
    /* mode: 'digit' — оцифровка чертежа целиком (Sonnet): точки, отрезки, записанные ответы; part — часть, которую выбрал студент */
    const part=[1,2,3,4].includes(+b.part)?+b.part:null;
    /* mode: 'layout' — раскладка листа (где чертежи), 'crop' — оцифровка одного чертежа (кадр уже вырезан браузером): конвейер листа, lab/beta */
    const mode=['digit','layout','crop'].includes(b.mode)?b.mode:'eyes';
    try{ const r=mode==='digit'?await EYES.askDigit(ec,{image:img,w,h,n,part,consent},{fetch:http}):mode==='layout'?await EYES.askLayout(ec,{image:img,w,h,consent},{fetch:http}):mode==='crop'?await EYES.askCrop(ec,{image:img,w,h,consent},{fetch:http}):await EYES.askAny(ec,{image:img,w,h,dz,n,consent},{fetch:http,token:o.iamToken}); if(r.fallback) log.error('eyes',r.fallback);
      return H.json(200,{ok:true,text:r.text,model:r.model,fallback:!!r.fallback,mode,usage:r.info&&r.info.usage?{in:r.info.usage.prompt_tokens,out:r.info.usage.completion_tokens}:null}); }
    catch(e){ if(e instanceof HttpError) throw e; log.error('eyes',e&&e.message); fail(e&&e.status||502,e&&e.status?e.message:'Модель зрения не ответила. Попробуйте ещё раз.'); } };
  A['POST /api/feedback']=async(req,S)=>{ const b=body(req); await limit('fb',S.user.id,20,3600);
    const feature=FEAT.ids.includes(b.feature)||b.feature==='privacy'?b.feature:'general', mood=['good','unclear','bad'].includes(b.mood)?b.mood:null, text=String(b.text||'').replace(/\u0000/g,'').trim().slice(0,2000);
    if(!text&&!mood) fail(400,'Напишите пару слов или выберите оценку.');
    const t=now(); const fid=new Date(t).toISOString()+'#'+C.token(4); await store.put('feedback',{id:fid,userId:S.user.id,name:S.user.name,feature,mood,text,ts:t,ver:String(b.ver||'').slice(0,20)});
    if(feature==='privacy'){ try{ await IL.add(store,S.user.id,'privIds',fid,{cap:100,legacy:async()=>(await store.scan('feedback',x=>x.userId===S.user.id&&x.feature==='privacy')).map(x=>x.id)}); }catch(e){ log.error('privIds',e&&e.message); } }
    return H.json(200,{ok:true}); };

  /* ── вопросы автору: переписка внутри сайта (таблицы ask — ветки, askimg — фото) ──
     Писать может только вошедший. Ветка: {id, userId, имя/группа/вариант на момент вопроса, src — откуда спросили,
     msgs:[{id, from:'u'|'a', text, img?, ts}], seenU / seenA — когда ученик / автор последний раз открывали, closed}.
     Фото — отдельной записью (до ~280 КБ JPEG/WebP), в ветке только его id; открыть фото может хозяин ветки или админ. */
  const ASK_MAX_MSGS=80, ASK_IMG=280*1024, ASK_TEXT=3000;
  const askText=s=>String(s||'').replace(/\u0000/g,'').replace(/\r\n?/g,'\n').replace(/\n{4,}/g,'\n\n\n').trim().slice(0,ASK_TEXT);
  const askSrc=s=>String(s||'').replace(/[^\w\/#.-]/g,'').slice(0,80);
  async function askImg(b,threadId){ if(!b.img) return null; const img=String(b.img);
    if(img.length>ASK_IMG||!/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+\/]+=*$/.test(img)) fail(400,'Фото не подошло: нужен снимок до 200 КБ (сайт сжимает сам).');
    const id='i'+now().toString(36)+C.token(6); await store.put('askimg',{id,threadId,data:img,ts:now()}); return id; }
  const lastOf=t=>t.msgs[t.msgs.length-1]||{};
  const askBrief=(t,who)=>{ const L=lastOf(t), seen=who==='a'?(t.seenA||0):(t.seenU||0), other=who==='a'?'u':'a';
    return {id:t.id,title:t.title,src:t.src||'',where:t.where||'',createdAt:t.createdAt,updatedAt:t.updatedAt,closed:!!t.closed,n:t.msgs.length,
      last:{from:L.from,text:String(L.text||'').slice(0,140),img:!!L.img,ts:L.ts},
      unread:t.msgs.filter(m=>m.from===other&&m.ts>seen).length,
      answered:t.msgs.some(m=>m.from==='a'),waiting:L.from==='u'&&!t.closed}; };
  const askFull=(t,who)=>Object.assign(askBrief(t,who),{msgs:t.msgs.map(m=>({id:m.id,from:m.from,text:m.text,img:m.img||null,ts:m.ts}))});
  const askMsg=(from,text,img)=>({id:now().toString(36)+C.token(3),from,text,...(img?{img}:{}),ts:now()});
  async function askAppend(t,m,patch){ for(let i=0;i<5;i++){ const cur=await store.get('ask',t.id); if(!cur) fail(404,'Нет такого вопроса.');
      if(cur.msgs.length>=ASK_MAX_MSGS) fail(409,'В этой переписке уже много сообщений — задай новый вопрос.');
      const msgs=cur.msgs.concat([m]), r=await store.update('ask',t.id,Object.assign({msgs,updatedAt:m.ts,ver:(cur.ver||0)+1},patch||{}),{ifEq:{ver:cur.ver==null?null:cur.ver}});
      if(r){ await askTouch(); return r; } }
    fail(409,'Не получилось сохранить — попробуй ещё раз.'); }
  async function myThread(req,S){ const t=await store.get('ask',String((req.query&&req.query.id)||'')); if(!t||t.userId!==S.user.id) fail(404,'Нет такого вопроса.'); return t; }
  /* 13.12: экономия чтений YDB. Раньше каждый вошедший студент с открытым сайтом раз в минуту читал ВСЮ таблицу ask (Scan),
     пульт владельца — ask и users целиком раз в 30 с: чтение базы росло с числом студентов. Теперь:
     — у пользователя список своих веток users.askIds (строится один раз на весь сервер — config/askidx, дальше пополняется при создании);
     — метка config/askstamp меняется при любой записи в ask: пульт перечитывает таблицу, только если метка сдвинулась */
  let ASK_READY=false, ADM_ASK=null;
  async function askTouch(){ try{ await store.put('config',{id:'askstamp',at:now(),r:C.token(8)}); }catch(e){} }
  async function askAddId(uid,id){ if(!uid||uid==='guest') return; for(let i=0;i<4;i++){ const u=await store.get('users',uid); if(!u) return;
      const ids=(Array.isArray(u.askIds)?u.askIds:[]).filter(x=>x!==id).concat([id]).slice(-200), v=u.askV==null?null:u.askV;
      if(await store.update('users',uid,{askIds:ids,askV:(v||0)+1},{ifEq:{askV:v}})) return; } }
  async function askBuilt(){ if(ASK_READY) return true; const t=now(); let c=null; try{ c=await store.get('config','askidx'); }catch(e){ return false; }
    if(c&&c.done){ ASK_READY=true; return true; } if(c&&c.until>t) return false;
    const ok=c?await store.update('config','askidx',{until:t+180e3},{ifEq:{until:c.until}}):await store.put('config',{id:'askidx',until:t+180e3,done:false},{ifNotExists:true});
    if(!ok) return false;
    try{ const by={}; (await store.scan('ask')).forEach(x=>{ if(x.userId&&x.userId!=='guest') (by[x.userId]=by[x.userId]||[]).push(x.id); });
      for(const uid of Object.keys(by)) for(const id of by[uid]) await askAddId(uid,id);
      await store.update('config','askidx',{done:true,until:0,n:Object.keys(by).length}); ASK_READY=true; return true; }
    catch(e){ log.error('индекс вопросов',e&&e.message); try{ await store.update('config','askidx',{until:0}); }catch(x){} return false; } }
  async function myAsks(u){ if(Array.isArray(u.askIds)) return (await Promise.all(u.askIds.map(id=>store.get('ask',id).catch(()=>null)))).filter(t=>t&&t.userId===u.id);
    const was=ASK_READY; if(await askBuilt()){ if(was) return []; const f=await store.get('users',u.id); return f&&Array.isArray(f.askIds)?myAsks(f):[]; }
    return store.scan('ask',x=>x.userId===u.id); }
  A['GET /api/ask']=async(req,S)=>{ const l=await myAsks(S.user), br=l.sort((a,b)=>b.updatedAt-a.updatedAt).map(t=>askBrief(t,'u'));
    return H.json(200,{threads:br,unread:br.reduce((n,t)=>n+t.unread,0)}); };
  A['GET /api/ask/t']=async(req,S)=>{ const t=await myThread(req,S); const r=await store.update('ask',t.id,{seenU:now()})||t; return H.json(200,{thread:askFull(r,'u')}); };
  A['POST /api/ask']=async(req,S)=>{ const b=body(req); await limit('ask',S.user.id,12,3600);
    const text=askText(b.text); if(text.length<2&&!b.img) fail(400,'Напиши вопрос — хотя бы пару слов.');
    const th=await askNew(S.user,{text,src:b.src,where:b.where},b); return H.json(200,{thread:askFull(th,'u')}); };
  /* новая ветка вопроса (её же создаёт наставник по согласию студента — kind:'tutor') */
  async function askNew(u,q,b){ const t0=now(), id='q'+t0.toString(36)+C.token(4), img=b?await askImg(b,id):null, text=askText(q.text);
    const th={id,userId:u.id,name:u.name,group:u.group||'',variant:u.variant||0,src:askSrc(q.src),where:cleanName(q.where),title:(text||'Фото').split('\n')[0].slice(0,90),
      msgs:[askMsg('u',text,img)],createdAt:t0,updatedAt:t0,seenU:t0,seenA:0,closed:false,ver:0,...(q.kind?{kind:q.kind}:{})};
    await store.put('ask',th); await askAddId(u.id,id); await askTouch(); await logAct(u.id,'ask',{n:1}); return th; }
  A['POST /api/ask/msg']=async(req,S)=>{ const b=body(req); await limit('askm',S.user.id,60,3600);
    const t=await myThread({query:{id:b.id}},S), text=askText(b.text); if(!text&&!b.img) fail(400,'Пустое сообщение.');
    const r=await askAppend(t,askMsg('u',text,await askImg(b,t.id)),{seenU:now(),closed:false}); return H.json(200,{thread:askFull(r,'u')}); };
  A['GET /api/ask/img']=async(req,S)=>{ const im=await store.get('askimg',String((req.query&&req.query.id)||'')); if(!im) fail(404,'Нет фото.');
    if(S.user.role!=='admin'){ const t=await store.get('ask',im.threadId); if(!t||t.userId!==S.user.id) fail(404,'Нет фото.'); }
    return H.json(200,{data:im.data},{'Cache-Control':'private, max-age=86400'}); };
  /* «Не сходится с условием?» — кнопка у варианта ДЗ: чертёж сайта не совпадает с заданием кафедры. Писать может и гость
     (без входа — аноним, 8 в час с адреса). Сообщение ложится веткой во «Вопросы» пульта (kind:'cond', ждёт ответа)
     и уходит автору в Telegram (ADMIN_TG_IDS), если бот может ему писать. */
  const REP_GUEST_DAY=40, REP_GUEST_TG=5;
  R['POST /api/report']=async(req)=>{ const b=body(req); await limit('rep',maskIp(req.ip),8,3600);
    const dz=String(b.dz||'').replace(/[^a-z0-9]/g,'').slice(0,8), n=Math.max(0,Math.min(99,parseInt(b.n,10)||0));
    if(!dz) fail(400,'Не указано, какое ДЗ.');
    let u=null; try{ const S=await session(req); if(S) u=S.user; }catch(e){ u=null; }
    /* аудит п. 8: гостей через ротацию адресов не больше REP_GUEST_DAY в сутки на всех; в Telegram от гостей — только первые REP_GUEST_TG
       за сутки (остальные ждут в «Вопросах» пульта), чтобы кнопка не стала каналом спама владельцу */
    let tgOk=true; if(!u){ await limit('repg','all',REP_GUEST_DAY,86400); const d=Math.floor(now()/864e5), k='repgtg:'+d;
      tgOk=(await store.incr('ratelimit',k,'n',1,{exp:(d+2)*864e5}))<=REP_GUEST_TG; }
    const where=cleanName(b.where)||dz+(n?' · вариант '+n:''), what=askText(b.text).slice(0,1500);
    const text='Не сходится с условием: '+where+(what?'\n\n'+what:''), t0=now(), id='r'+t0.toString(36)+C.token(4);
    const th={id,userId:u?u.id:'guest',name:u?u.name:'Гость',group:u&&u.group||'',variant:n||(u&&u.variant)||0,kind:'cond',dz,n,src:askSrc(b.src),where,
      title:('Не сходится с условием · '+where).slice(0,90),msgs:[askMsg('u',text,null)],createdAt:t0,updatedAt:t0,seenU:t0,seenA:0,closed:false,ver:0};
    await store.put('ask',th); if(u) await askAddId(u.id,id); await askTouch();
    const link=cfg.mainUrl+'/'+(th.src?th.src.replace(/^\/?/,''):'');
    if(tgOk) for(const chat of cfg.adminTg||[]){ try{ await o.bot.send(chat,'⚠️ '+text+'\n'+(u?'От: '+u.name+(u.group?', '+u.group:''):'От гостя')+'\n'+link); }catch(e){ log.error('report tg',e&&e.message); } }
    return H.json(200,{ok:true,id}); };
  /* — что делают участники: короткие события из кабинета и «я сейчас здесь» (для живого пульта владельца) — */
  const ACT_TYPES=new Set(['task','check','train','diag','mock','plan','skill','scan']), VIEWS=/^[a-z]{0,12}$/;
  const actClean=d=>{ const o={}; if(!d||typeof d!=='object') return o; for(const k of Object.keys(d).slice(0,6)){ if(!/^[a-z]{1,8}$/.test(k)) continue; const v=d[k];
    if(typeof v==='number'&&isFinite(v)) o[k]=Math.round(v*100)/100; else if(typeof v==='string') o[k]=v.replace(/[\u0000-\u001f]/g,'').slice(0,40); else if(typeof v==='boolean') o[k]=v; } return o; };
  async function logAct(userId,type,d,t){ t=t||now(); await store.put('activity',{id:t.toString(36)+C.token(4),userId,ts:t,type,d:d||{}}); }
  A['POST /api/act']=async(req,S)=>{ await limit('act',S.user.id,60,3600); const b=body(req), t=now(), ev=Array.isArray(b.ev)?b.ev.slice(0,10):[];
    for(const e of ev){ if(!e||!ACT_TYPES.has(e.type)) continue; await logAct(S.user.id,e.type,actClean(e.d),Math.min(t,Math.max(t-DAY,+e.t||t))); }
    const v=VIEWS.test(String(b.view||''))?String(b.view||''):'', cur=S.user.live||{};
    if(!b.away&&(t-(cur.at||0)>30e3||cur.view!==v)) await store.update('users',S.user.id,{live:{at:t,view:v}});
    if(b.away) await store.update('users',S.user.id,{live:{at:0,view:v}});
    return H.json(200,{ok:true}); };

  /* — админ — */
  const D={};
  D['GET /api/admin/overview']=async()=>{ const [inv,us,fl,st,fb,lg]=await Promise.all([store.scan('invites'),store.scan('users'),flagsRaw(),settings(),store.scan('feedback'),store.scan('loginlog')]);
    const ids=await store.scan('identities'); const methods={}; ids.forEach(i=>{ (methods[i.userId]=methods[i.userId]||[]).push(i.type); });
    return H.json(200,{invites:inv.sort((a,b)=>b.createdAt-a.createdAt).map(i=>({h:i.id,label:i.label,role:i.role||'member',multi:!!i.multi,uses:i.uses||0,maxUses:i.maxUses||1,createdAt:i.createdAt,expiresAt:i.expiresAt,usedAt:i.usedAt||null,usedBy:i.usedBy||null,revokedAt:i.revokedAt||null})),
      users:us.sort((a,b)=>a.createdAt-b.createdAt).map(u=>({id:u.id,name:u.name,group:u.group||'',variant:u.variant||0,method:u.method,lastSeen:u.lastSeen||u.lastLogin||null,role:u.role,methods:methods[u.id]||[],createdAt:u.createdAt,lastLogin:u.lastLogin||null,blocked:!!u.blocked,reminders:!!(u.reminders&&u.reminders.enabled),photos:!!(u.consent&&u.consent.photos)})),
      flags:fl,modes:FEAT.MODES,features:FEAT.FEATURES,settings:st,
      feedback:fb.sort((a,b)=>b.ts-a.ts).slice(0,300).map(f=>({id:f.id,ts:f.ts,name:f.name,feature:f.feature,mood:f.mood,text:f.text,reply:f.reply||null,replyAt:f.replyAt||null})),
      logins:lg.sort((a,b)=>b.ts-a.ts).slice(0,200).map(x=>({ts:x.ts,user:x.h==='anon'?null:x.h,method:x.method,ok:x.ok,reason:x.reason,ip:x.ip}))}); };
  /* живой пульт: кто сейчас в кабинете и где, лента действий, итоги дня, часы активности, где спотыкаются */
  const mskDay=t=>new Date(t+3*3600e3).toISOString().slice(0,10);
  /* сводка канарейки Мармелада-2 (tools/agent/canary-report.js пишет в ag_ix 'canary|latest'): числа — только админу, лог Actions открытого репозитория — без чисел */
  /* «Проверь свой лист»: сводка без имён — сколько версий подтвердилось, где пробелы (lib/agent/fp/book.js) */
  D['GET /api/admin/fp']=async()=>{ const V=require('./agent/fp/wave'), s=require('./agent/fp/book').summary(await store.scan('ag_ix',x=>String(x.h).startsWith('fp|')),now()); let e=null, q=null; try{ e=await store.get('ag_cfg','eff|last'); q=await store.get('ag_cfg','fpq|last'); }catch(x){}
    return H.json(200,Object.assign(s,{share:V.share(now()), compare:e&&e.body&&e.body.fp||null, quality:require('./agent/fp/shopper').brief(q)})); };
  D['GET /api/admin/agent/canary']=async()=>{ let x=null; try{ x=await store.get('ag_ix',{h:'canary',r:'latest'}); }catch(e){}
    /* + подгруппы и тень (agent/learn/fair.js, ночной проход): бандит стиля по уровню / устройству / теме с ДИ, разрыв слабые − сильные, тревоги, OPE тени — только админу */
    const fair=await require('./agent/learn/fair').last(store);
    if((!x||!x.body)&&!fair) fail(404,'Сводки канарейки ещё нет.'); return H.json(200,fair?Object.assign({},x&&x.body||{},{fair}):x.body); };
  /* учит ли Мармелад (agent/effect, ночной проход): агент против контроля по подгруппам, 95 % ДИ и число учеников, сверка плана анализа — только админу */
  D['GET /api/admin/effect']=async()=>{ let x=null; try{ x=await store.get('ag_cfg','eff|last'); }catch(e){}
    if(!x||!x.body) fail(404,'Отчёта об эффекте ещё нет (считает ночной проход).'); return H.json(200,x.body); };
  D['GET /api/admin/live']=async()=>{ const t=now(), [us,acts]=await Promise.all([store.scan('users'),store.scan('activity',x=>x.ts>t-7*DAY)]);
    const U={}; us.forEach(u=>{ U[u.id]=u; }); const td=mskDay(t), today=acts.filter(a=>mskDay(a.ts)===td), tasks=today.filter(a=>a.type==='task');
    const online=us.filter(u=>u.live&&u.live.at>t-120e3&&!u.blocked).sort((a,b)=>b.live.at-a.live.at).map(u=>({id:u.id,name:u.name,group:u.group||'',view:u.live.view||'',at:u.live.at}));
    const activeToday=new Set(today.map(a=>a.userId)); us.forEach(u=>{ if(u.lastSeen&&mskDay(u.lastSeen)===td) activeToday.add(u.id); });
    const hours=[...Array(24)].map((_,i)=>{ const from=t-(23-i)*3600e3-(t%3600e3), to=from+3600e3; return {h:new Date(from+3*3600e3).getUTCHours(),n:acts.filter(a=>a.ts>=from&&a.ts<to).length}; });
    const fails={}; acts.filter(a=>a.type==='task'&&a.d&&a.d.n).forEach(a=>{ const x=fails[a.d.n]||(fails[a.d.n]={n:a.d.n,total:0,bad:0,who:new Set()}); x.total++; if(a.d.v===0) x.bad++; x.who.add(a.userId); });
    const hard=Object.values(fails).filter(x=>x.bad).sort((a,b)=>b.bad-a.bad||b.total-a.total).slice(0,8).map(x=>({n:x.n,total:x.total,bad:x.bad,people:x.who.size}));
    const byG={}; today.forEach(a=>{ const g=(U[a.userId]&&U[a.userId].group)||'— без группы'; const x=byG[g]||(byG[g]={g,users:new Set(),acts:0}); x.users.add(a.userId); x.acts++; });
    const feed=acts.sort((a,b)=>b.ts-a.ts).slice(0,120).map(a=>({ts:a.ts,type:a.type,d:a.d||{},user:a.userId,name:(U[a.userId]&&U[a.userId].name)||'удалён',group:(U[a.userId]&&U[a.userId].group)||''}));
    return H.json(200,{now:t,online,feed,hours,hard,
      groups:Object.values(byG).map(x=>({g:x.g,users:x.users.size,acts:x.acts})).sort((a,b)=>b.users-a.users),
      kpi:{online:online.length,today:activeToday.size,tasks:tasks.length,solved:tasks.filter(a=>a.d&&a.d.v===2).length,checks:today.filter(a=>a.type==='check'||a.type==='scan').length,
        newToday:us.filter(u=>mskDay(u.createdAt)===td).length,total:us.length,week:new Set(acts.map(a=>a.userId)).size}}); };
  /* карточка участника: его действия и сводка прогресса (из синхронизированного localStorage) */
  D['GET /api/admin/user']=async(req)=>{ const id=String((req.query&&req.query.id)||''), u=await store.get('users',id); if(!u) fail(404,'Нет участника.');
    const [acts,p]=await Promise.all([store.scan('activity',x=>x.userId===id),store.get('progress',id)]), data=(p&&p.data)||{}, J=k=>{ try{ return JSON.parse(data[k]||'null'); }catch(e){ return null; } };
    const rep=J('nch2_rep')||{}, ev=J('nch2_club_ev')||[], done=J('nch2_club_done')||{}, tk=acts.filter(a=>a.type==='task');
    const due=SRS.queue(rep,CAL.toDay(mskDay(now()))).filter(x=>x.due).length, okEv=ev.filter(e=>e&&e.ok).length;
    return H.json(200,{user:{id:u.id,name:u.name,group:u.group||'',variant:u.variant||0,role:u.role,createdAt:u.createdAt,lastSeen:u.lastSeen||u.lastLogin||null,live:u.live&&u.live.at>now()-120e3?u.live:null},
      progress:{tasks:Object.keys(rep).length,due,skillObs:ev.length,skillOk:ev.length?Math.round(okEv/ev.length*100):null,done:Object.values(done).filter(x=>x&&x.v).length,syncedAt:p?p.updatedAt:null},
      stats:{tasks:tk.length,solved:tk.filter(a=>a.d&&a.d.v===2).length,hint:tk.filter(a=>a.d&&a.d.v===1).length,fail:tk.filter(a=>a.d&&a.d.v===0).length,checks:acts.filter(a=>a.type==='check'||a.type==='scan').length,days:new Set(acts.map(a=>mskDay(a.ts))).size},
      acts:acts.sort((a,b)=>b.ts-a.ts).slice(0,150).map(a=>({ts:a.ts,type:a.type,d:a.d||{}}))}); };
  D['POST /api/admin/invites']=async(req,S)=>{ const b=body(req), days=Math.max(1,Math.min(60,+b.days||14)), code=C.token(16), t=now(), h=C.sha256(code);
    const inv={id:h,label:cleanName(b.label)||'без подписи',role:b.role==='admin'?'admin':'member',createdAt:t,expiresAt:t+days*DAY,createdBy:S.user.id};
    /* публичная ссылка: одна на многих (друзья, группа) — до maxUses регистраций, роль всегда «участник» */
    if(b.multi===true){ inv.multi=true; inv.maxUses=Math.max(2,Math.min(500,+b.uses||50)); inv.uses=0; inv.role='member'; }
    await store.put('invites',inv); return H.json(200,{code,link:cfg.frontUrl+'#/invite/'+code,invite:{h,label:inv.label,expiresAt:inv.expiresAt,role:inv.role,multi:!!inv.multi,maxUses:inv.maxUses||1}}); };
  D['POST /api/admin/invites/revoke']=async(req)=>{ const b=body(req); if(!/^[0-9a-f]{64}$/.test(b.h||'')) fail(400,'Нет приглашения.');
    const cur=await store.get('invites',b.h); const r=cur&&(cur.multi?await store.update('invites',b.h,{revokedAt:now()}):await store.update('invites',b.h,{revokedAt:now()},{ifEq:{usedAt:null}}));
    if(!r) fail(409,'Приглашение уже использовано или не найдено.'); return H.json(200,{ok:true}); };
  D['POST /api/admin/users/role']=async(req,S)=>{ const b=body(req); if(!['admin','member'].includes(b.role)) fail(400,'Роль: admin или member.');
    const u=await store.get('users',String(b.id||'')); if(!u) fail(404,'Нет участника.');
    if(u.id===S.user.id&&b.role!=='admin'){ const admins=await store.scan('users',x=>x.role==='admin'&&!x.blocked); if(admins.length<2) fail(409,'Нельзя снять с себя роль единственного админа.'); }
    await store.update('users',u.id,{role:b.role}); return H.json(200,{ok:true}); };
  D['POST /api/admin/users/block']=async(req,S)=>{ const b=body(req); const u=await store.get('users',String(b.id||'')); if(!u) fail(404,'Нет участника.');
    if(u.id===S.user.id) fail(409,'Нельзя заблокировать себя.'); await store.update('users',u.id,{blocked:b.blocked===true});
    if(b.blocked===true){ const all=await sessionsOf(u); for(const s of all) await store.del('sessions',s.id); }
    return H.json(200,{ok:true}); };
  /* ответ на обращение: виден участнику в кабинете */
  D['POST /api/admin/reply']=async(req)=>{ const b=body(req), text=String(b.text||'').replace(/\u0000/g,'').trim().slice(0,2000); if(!text) fail(400,'Пустой ответ.');
    const f=await store.get('feedback',String(b.id||'')); if(!f||f.feature!=='privacy') fail(404,'Нет такого обращения.');
    await store.update('feedback',f.id,{reply:text,replyAt:now()});
    return H.json(200,{ok:true}); };
  /* вопросы: все ветки — автору; ответ, закрыть / открыть снова */
  D['GET /api/admin/ask']=async()=>{ let st=null; try{ st=await store.get('config','askstamp'); }catch(e){} const at=(st&&st.r)||'';
    if(ADM_ASK&&at&&ADM_ASK.at===at&&now()-ADM_ASK.t<6*3600e3) return H.json(200,ADM_ASK.body);
    const l=await store.scan('ask'), U={}, ids=[...new Set(l.map(t=>t.userId).filter(x=>x&&x!=='guest'))];
    for(let i=0;i<ids.length;i+=25) (await Promise.all(ids.slice(i,i+25).map(id=>store.get('users',id).catch(()=>null)))).forEach(u=>{ if(u) U[u.id]=u; });
    const br=l.sort((a,b)=>b.updatedAt-a.updatedAt).map(t=>Object.assign(askBrief(t,'a'),{user:{id:t.userId,name:(U[t.userId]&&U[t.userId].name)||t.name,group:(U[t.userId]&&U[t.userId].group)||t.group||'',variant:(U[t.userId]&&U[t.userId].variant)||t.variant||0}}));
    const body={threads:br,unread:br.reduce((n,t)=>n+t.unread,0),waiting:br.filter(t=>t.waiting).length}; ADM_ASK={at,t:now(),body}; return H.json(200,body); };
  D['GET /api/admin/ask/t']=async(req)=>{ const t=await store.get('ask',String((req.query&&req.query.id)||'')); if(!t) fail(404,'Нет такого вопроса.');
    const fresh=t.msgs.some(m=>m.from==='u'&&m.ts>(t.seenA||0)), r=fresh?(await store.update('ask',t.id,{seenA:now()})||t):t; if(fresh) await askTouch(); const u=await store.get('users',t.userId);
    return H.json(200,{thread:Object.assign(askFull(r,'a'),{user:{id:t.userId,name:(u&&u.name)||t.name,group:(u&&u.group)||t.group||'',variant:(u&&u.variant)||t.variant||0}})}); };
  D['POST /api/admin/ask/msg']=async(req)=>{ const b=body(req), t=await store.get('ask',String(b.id||'')); if(!t) fail(404,'Нет такого вопроса.');
    const text=askText(b.text); if(!text&&!b.img) fail(400,'Пустой ответ.');
    const r=await askAppend(t,askMsg('a',text,await askImg(b,t.id)),{seenA:now()}); return H.json(200,{thread:askFull(r,'a')}); };
  D['POST /api/admin/ask/close']=async(req)=>{ const b=body(req), t=await store.get('ask',String(b.id||'')); if(!t) fail(404,'Нет такого вопроса.');
    const r=await store.update('ask',t.id,{closed:b.closed!==false}); await askTouch(); return H.json(200,{thread:askFull(r,'a')}); };
  D['POST /api/admin/flags']=async(req)=>{ const b=body(req), cur=await flagsRaw();
    Object.keys(b.flags||{}).forEach(k=>{ if(FEAT.ids.includes(k)&&FEAT.MODES.includes(b.flags[k])) cur[k]=b.flags[k]; });
    await store.put('config',{id:'flags',values:cur}); return H.json(200,{flags:cur}); };
  D['POST /api/admin/settings']=async(req)=>{ const b=body(req);
    if(!CAL.isDate(b.week1)||CAL.weekday(CAL.toDay(b.week1))!==1) fail(400,'Дата начала недели 1 — понедельник в формате ГГГГ-ММ-ДД.');
    await store.put('config',{id:'settings',week1:b.week1}); return H.json(200,{settings:{week1:b.week1}}); };

  async function removeUser(id){
    for(const t of ['identities','sessions']){ const all=await store.scan(t,x=>x.userId===id); for(const x of all) await store.del(t,x.id); }
    const logs=await store.query('loginlog',id); for(const x of logs) await store.del('loginlog',{h:x.h,r:x.r});
    const fb=await store.scan('feedback',x=>x.userId===id); for(const x of fb) await store.del('feedback',x.id);
    const inv=await store.scan('invites',x=>x.usedBy===id); for(const x of inv) await store.update('invites',x.id,{usedBy:'удалён'});
    const ac=await store.scan('activity',x=>x.userId===id); for(const x of ac) await store.del('activity',x.id);
    const qs=await store.scan('ask',x=>x.userId===id); for(const q of qs){ for(const m of q.msgs||[]) if(m.img) await store.del('askimg',m.img); await store.del('ask',q.id); } if(qs.length) await askTouch();
    await TUTOR.removeOf(store,id);
    await TEACH.forget(store,id);   /* членство в группе преподавателя (lib/teacher) */
    const seen=await store.scan('rk3seen',x=>x.userId===id); for(const x of seen) await store.del('rk3seen',x.id);
    /* Наставник РК: память и журнал вопросов; в кодах на места — имя заменяется; оплаты остаются для учёта дохода, но без почты и без связи с человеком */
    try{ await store.del('ratelimit','rk3mem:'+id); }catch(e){}
    const ml=await store.scan('mmlog',x=>x.mk==='rk3mem:'+id||x.userId===id); for(const x of ml) await store.del('mmlog',x.id);
    const cs=await store.scan('rk3codes',x=>(x.users||[]).some(z=>z.id===id)||x.buyer===id);
    for(const c of cs) await store.update('rk3codes',c.id,{buyer:c.buyer===id?'удалён':c.buyer,users:(c.users||[]).map(z=>z.id===id?{id:'удалён',name:'удалён',at:z.at}:z)});
    const ps=await store.scan('payments',x=>x.userId===id); for(const x of ps) await store.update('payments',x.id,{userId:'удалён',email:''});
    await store.del('progress',id); await store.del('users',id); }

  /* ── бот: меню, /start, /rk3, /ask, /pause, /resume, /stop; любое непонятное сообщение в личке — меню ── */
  const SITE=()=>cfg.siteUrl||cfg.mainUrl+'/new/';
  const BOT_CMDS=[{command:'menu',description:'Меню: сайт, РК3, вопрос'},{command:'rk3',description:'Подготовка к РК3: мой доступ'},
    {command:'ask',description:'Задать вопрос'},{command:'login',description:'Войти на сайт'},{command:'pause',description:'Напоминания на паузу'},
    {command:'resume',description:'Снять напоминания с паузы'},{command:'stop',description:'Выключить напоминания'},{command:'help',description:'Что умеет бот'}];
  const ddmm=t=>{ const d=new Date(t+3*3600e3); return String(d.getUTCDate()).padStart(2,'0')+'.'+String(d.getUTCMonth()+1).padStart(2,'0')+'.'+d.getUTCFullYear(); };
  function botMenu(user,lead){ const r=user&&user.reminders||{}, t=now(), acc=!!(user&&user.rk3&&user.rk3.until>t);
    const kb=[[{text:'📐 Открыть сайт',url:SITE()},{text:'👤 Кабинет',url:SITE()+'#/cab'}],
      [{text:acc?'🎯 Подготовка к РК3':'🎯 Подготовка к РК3 — открыть доступ',url:SITE()+(acc?'#/ng/rk3':'#/ng/rk3/buy')}],
      [{text:'❓ Задать вопрос',url:SITE()+'#/ask'}]];
    if(user) kb.push([r.paused?{text:'🔔 Включить напоминания',callback_data:'resume'}:{text:'🔕 Напоминания на паузу',callback_data:'pause'}]);
    const head=lead||(user?'Привет, '+(user.name||'студент')+'! Что открыть?':'Это бот Начерта — сайта, который объясняет начерт и инжграф по шагам.');
    const body=user?head:head+'\n\nЧтобы бот напоминал о дедлайнах и вход был в одно касание — нажми /start.';
    return {text:body,reply_markup:{inline_keyboard:kb}}; }
  const HELP='Что умеет бот:\n'+
    '• /menu — сайт, кабинет, подготовка к РК3, вопрос\n'+
    '• /rk3 — твой доступ к подготовке к РК3 и куда ввести код\n'+
    '• /ask — задать вопрос автору (ответ придёт сюда и в кабинет)\n'+
    '• /login — ссылка для входа на сайт\n'+
    '• /pause, /resume, /stop — напоминания о дедлайнах\n\n'+
    'На сайте у каждой задачи есть Мармелад: кнопка «Спросить» — он разберёт твой шаг, покажет на чертеже и в 3D.';
  function rk3Status(user){ const t=now(), a=user&&user.rk3;
    if(a&&a.until>t) return botMenu(user,'🎯 Подготовка к РК3 открыта до '+ddmm(a.until)+'.\nВсе шаги, пробные билеты и Мармелад — на сайте. Аккаунт работает на одном телефоне и одном компьютере.');
    return botMenu(user,'🎯 Подготовка к РК3: шаг 1 открыт бесплатно, даже без входа.\nОстальные шаги, пробные билеты и Мармелад — с доступом: оплата по СБП на сайте или промокод от старосты (вводится там же).'); }

  /* ── бот: /start, /pause, /resume, /stop и кнопка «Пауза» ── */
  /* ответ на обновление возвращается действием {method, …} — Telegram выполнит его сам, из ответа на вебхук */
  async function onUpdate(u){ const msg=u.message, cb=u.callback_query, mcm=u.my_chat_member;
    const from=(msg&&msg.from)||(cb&&cb.from)||(mcm&&mcm.from); if(!from||!/^\d+$/.test(String(from.id))) return null;
    const ident=await store.get('identities','tg:'+from.id), user=ident?await store.get('users',ident.userId):null;
    const setR=async patch=>{ if(user) await store.update('users',user.id,{reminders:Object.assign({},user.reminders||{},patch)}); };
    if(mcm){ const st=mcm.new_chat_member&&mcm.new_chat_member.status; if(st==='kicked') await setR({canWrite:false}); if(st==='member') await setR({canWrite:true}); return null; }
    if(cb&&/^w_/.test(String(cb.data||''))) return botWaitConfirm(cb,String(cb.data).slice(2));
    if(cb){ if(user&&cb.data==='pause'){ await setR({paused:true}); return {method:'answerCallbackQuery',callback_query_id:cb.id,text:'Напоминания на паузе. Вернуть — /resume или в личном кабинете.'}; }
      if(user&&cb.data==='resume'){ await setR({paused:false,canWrite:true}); return {method:'answerCallbackQuery',callback_query_id:cb.id,text:'Напоминания снова включены.'}; }
      return {method:'answerCallbackQuery',callback_query_id:cb.id}; }
    const parts=String((msg&&msg.text)||'').trim().split(/\s+/), text=parts[0].replace(/@.*$/,'');
    if(text==='/start'&&/^l_/.test(parts[1]||'')) return linkTelegram(from,parts[1].slice(2));
    if(text==='/start'&&/^w_/.test(parts[1]||'')){ await setR({canWrite:true}); return botWaitStart(from,parts[1].slice(2)); }
    if((text==='/start'&&parts[1])||text==='/login'){ await setR({canWrite:true}); return botLoginLink(from,parts[1]); }
    const priv=!msg||!msg.chat||!msg.chat.type||msg.chat.type==='private';   /* в группах бот отвечает только на команды */
    if(text==='/help') return say(from.id,HELP,{reply_markup:botMenu(user).reply_markup});
    if(text==='/menu'||text==='/site') return say(from.id,botMenu(user).text,{reply_markup:botMenu(user).reply_markup});
    if(text==='/ask') return say(from.id,'Напиши вопрос на сайте — можно с фото чертежа. Ответ придёт сюда и в кабинет.',{reply_markup:{inline_keyboard:[[{text:'❓ Задать вопрос',url:SITE()+'#/ask'}]]}});
    if(text==='/rk3'&&!(user&&user.role==='admin'&&rk3)){ const m=rk3Status(user); return say(from.id,m.text,{reply_markup:m.reply_markup}); }
    if(!user){ if(text==='/start') return botLoginLink(from,null); if(!priv||!msg||!msg.text) return null; const m=botMenu(null); return say(from.id,m.text,{reply_markup:m.reply_markup}); }
    if(text==='/start'){ await setR({canWrite:true}); return botLoginLink(from,null); }
    if(text==='/pause'){ await setR({paused:true}); return say(from.id,'Напоминания на паузе. Вернуть — /resume.'); }
    if(text==='/resume'){ await setR({paused:false,canWrite:true}); return say(from.id,'Напоминания снова включены.'); }
    if(text==='/rk3'&&user.role==='admin'&&rk3) return say(from.id,await rk3.bot(parts,'tg:'+from.id+(user.name?' '+user.name:'')));
    /* владелец: «оплатил, а доступа нет» — перепроверить платежи в ЮKassa, выдать застрявшие, объяснить остальные (lib/pay → audit) */
    if(text==='/pays'&&user.role==='admin'&&payApi&&payApi.audit) return say(from.id,await payApi.audit(parts[1]));
    if(text==='/stop'){ await setR({enabled:false}); return say(from.id,'Напоминания выключены. Включить снова — в личном кабинете, раздел «Профиль».'); }
    if(!priv||!msg||!msg.text) return null;
    const m=botMenu(user,/^\//.test(text)?'Такой команды нет. Вот что есть:':'Я бот-навигатор и на вопросы по задачам здесь не отвечаю — это делает Мармелад на сайте (кнопка «Спросить» у задачи) или автор (/ask).');
    return say(from.id,m.text,{reply_markup:m.reply_markup}); }

  /* ── напоминания: запускается таймером каждые 15 минут ── */
  /* бот настраивается из облака: компьютер владельца может не видеть Telegram без VPN. Вебхук и команды — если ещё не те */
  async function ensureBot(){ if(!cfg.botToken||!cfg.webhookSecret||cfg.dev) return null;
    const url=cfg.tgHook||cfg.origin+'/api/tg/webhook', info=await o.bot.api('getWebhookInfo',{}).catch(()=>null);
    const cv=C.sha256(JSON.stringify(BOT_CMDS)).slice(0,12), cur=await store.get('config','botcmds2').catch(()=>null);
    if(!cur||cur.v!==cv){ const r=await o.bot.api('setMyCommands',{commands:BOT_CMDS}).catch(()=>null); if(r&&r.ok) await store.put('config',{id:'botcmds2',v:cv}); }
    /* режим опроса: вебхука быть не должно (иначе getUpdates — 409) */
    if(cfg.tgPull||cfg.tgBridge){ if(info&&info.ok&&info.result&&!info.result.url) return cfg.tgBridge?'bridge':'pull';
      const r=await o.bot.api('deleteWebhook',{drop_pending_updates:false}).catch(e=>({ok:false,description:e.message}));
      return r&&r.ok?'pull: вебхук снят':'fail: '+String((r&&r.description)||'нет ответа').slice(0,200); }
    if(info&&info.ok&&info.result&&info.result.url===url) return 'ok';
    const r=await o.bot.api('setWebhook',{url,secret_token:cfg.webhookSecret,allowed_updates:['message','callback_query','my_chat_member']}).catch(e=>({ok:false,description:e.message}));
    if(!r||!r.ok) log.error('вебхук бота не подключён',r&&r.description); return r&&r.ok?'set':'fail: '+String((r&&r.description)||'нет ответа').slice(0,200); }

  /* ── бот забирает обновления сам (getUpdates) ──
     Серверы Telegram то и дело не достают до Yandex Cloud: вебхук — «Connection timed out», бот молчит, вход и регистрация
     через Telegram встают. Опрос работает, только если сервер достаёт до Bot API: напрямую из Yandex Cloud — нет (04.12:
     UND_ERR_CONNECT_TIMEOUT), поэтому с посредником (TG_RELAY, relay/tg) включён вебхук через посредника, а опрос выключен:
     — таймер раз в минуту (index.remind с payload tgpull): длинный опрос ~55 с, бот отвечает сразу;
     — вкладка, которая ждёт «Да, войти» (POST /api/auth/tg/poll): короткий опрос — если таймер не запущен.
     Один опрашивающий за раз (замок в config/tgpull), номер следующего обновления — там же: обновление не обработается дважды. */
  const PULL_UPD=['message','callback_query','my_chat_member'];
  async function pullBot(ms){ if(!cfg.botToken||!cfg.tgPull||cfg.dev&&!o.pullInDev) return null;
    const t0=Date.now(), out={got:0}, me=C.token(8), cur=await store.get('config','tgpull').catch(()=>null), hold=Math.max(0,ms)+40e3;
    if(cur&&cur.until>t0) return {busy:true};
    const ok=cur?await store.update('config','tgpull',{until:t0+hold,by:me},{ifEq:{until:cur.until}}):await store.put('config',{id:'tgpull',until:t0+hold,by:me,off:0},{ifNotExists:true});
    if(!ok) return {busy:true};
    let off=(cur&&cur.off)||0, unhooked=false;
    try{ for(;;){ const left=ms-(Date.now()-t0), wait=Math.max(0,Math.min(25,Math.floor(left/1000)-3));
        const r=await o.bot.api('getUpdates',Object.assign({timeout:wait,allowed_updates:PULL_UPD},off?{offset:off}:{}),{ms:(wait+8)*1000});
        if(!r||!r.ok){ if(r&&r.error_code===409&&/webhook/i.test(String(r.description||''))&&!unhooked){ unhooked=true; await o.bot.api('deleteWebhook',{drop_pending_updates:false}); continue; }
          out.error=String((r&&r.description)||'нет ответа').slice(0,200); break; }
        for(const u of (Array.isArray(r.result)?r.result:[])){ if(!(u&&Number.isInteger(u.update_id))) continue; off=u.update_id+1; out.got++;
          await store.update('config','tgpull',{off});   /* сначала отметить: сбой посреди ответа не даст ответить дважды */
          try{ const act=await onUpdate(u); if(act&&act.method){ const b=Object.assign({},act); delete b.method; const s=await o.bot.api(act.method,b); if(s&&!s.ok) log.error('бот: ответ',act.method,s.description); } }
          catch(e){ log.error('бот: обновление',e&&e.message); } }
        if(Date.now()-t0+5e3>ms) break; } }
    finally{ await store.update('config','tgpull',{until:0},{ifEq:{by:me}}).catch(()=>null); }
    return out; }

  /* оплаты без уведомления ЮKassa — перепроверить (lib/pay → sweep). 04.12: раньше это стояло в самом конце remind — после Telegram
     (ensureBot, рассылка) и Штаба; когда они съедали 120 с функции, до перепроверки дело не доходило и оплаты не засчитывались. Теперь —
     первым делом в remind и в каждом минутном запуске бота (pullBot), отдельно от всего остального */
  async function sweepPay(){ try{ return payApi&&payApi.sweep?await payApi.sweep():0; }catch(e){ log.error('оплаты',e&&e.message); return -1; } }
  async function remScanDue(t){ try{ const cur=await store.get('config','remscan'), last=cur&&cur.last||0; if(t-last<45*60e3&&t>=last) return false;
      if(cur){ return !!(await store.update('config','remscan',{last:t,ver:(cur.ver||0)+1},{ifEq:{ver:cur.ver==null?null:cur.ver}})); }
      return !!(await store.put('config',{id:'remscan',last:t,ver:1},{ifNotExists:true})); }catch(e){ return true; } }
  async function remind(at){ const t=at||now(), out={sent:0,skipped:{}};
    out.pay=await sweepPay();
    try{ out.bot=await ensureBot(); }catch(e){ log.error('бот',e&&e.message); }
    const fl=await flagsRaw(), st=await settings();
    /* 15.12: полный Scan users шёл каждые 15 минут. Окно отправки — 3 часа от выбранного времени (REM.decide), поэтому хватает скана раз в 45 минут (замок config/remscan) */
    const users=await remScanDue(t)?await store.scan('users',u=>u.reminders&&u.reminders.enabled&&u.tgId&&!u.blocked):(out.skipped['скан раз в 45 мин']=1,[]);
    for(const u of users){ if(!FEAT.effective(fl,u.role).reminders){ out.skipped['функция выключена']=(out.skipped['функция выключена']||0)+1; continue; }
      const d=REM.decide(u.reminders,t); if(!d.send){ out.skipped[d.why]=(out.skipped[d.why]||0)+1; continue; }
      const p=await store.get('progress',u.id), data=(p&&p.data)||{}, J=k=>{ try{ return JSON.parse(data[k]||'null'); }catch(e){ return null; } };
      const evs=CAL.events(J('nch2_club_cal')||{},st.week1), today=d.date;
      const due=SRS.queue(J('nch2_rep')||{},CAL.toDay(today)).filter(x=>x.due).length;
      const text=REM.compose({events:evs,today,done:J('nch2_club_done')||{},dueCount:due,ii:J('nch2_club_ii')||{}});
      /* тема подошла к повтору, а сдачи на носу нет — вместо списка один вопрос (agent/fp/hook.js) */
      let hook=null, gaps=null; if(!(cfg.agent&&cfg.agent.fp===false)&&require('./agent/fp/wave').allowed(u,t)) try{ const FH=require('./agent/fp/hook'), done=J('nch2_club_done')||{}, D0=CAL.toDay(today), near=evs.filter(e=>e.kind!=='m'&&!done[e.id]&&e.day>=D0).map(e=>e.day-D0); gaps=await store.get('ag_ix',{h:'fp|'+u.id,r:'0'}); hook=FH.pick(gaps,t,{soon:near.length?Math.min(...near):null}); }catch(e){}
      if(!text&&!hook){ out.skipped['писать нечего']=(out.skipped['писать нечего']||0)+1; continue; }
      /* одно напоминание в день даже при параллельных запусках: сначала занять день, потом писать */
      if(!(await store.put('remsent',{id:u.id+':'+d.date,exp:t+3*DAY},{ifNotExists:true}))) continue;
      await store.update('users',u.id,{reminders:Object.assign({},u.reminders,{lastSent:d.date})});
      if(hook) await store.update('ag_ix',{h:'fp|'+u.id,r:'0'},{hk:require('./agent/fp/hook').mark(gaps,t)}).catch(()=>{});
      const r=await o.bot.send(u.tgId,hook?hook.text:text,{reply_markup:{inline_keyboard:[[hook?{text:'Ответить',url:SITE()+'#/ng3/lst'}:{text:'Открыть кабинет',url:SITE()+'#/cab'}],[{text:'Пауза',callback_data:'pause'}]]}});
      if(r&&r.ok) out.sent++; else if(r&&r.error_code===403) await store.update('users',u.id,{reminders:Object.assign({},u.reminders,{lastSent:d.date,canWrite:false})}); }
    /* сводка обращений раз в сутки — задача GitHub с меткой «обращения»: её разбирает и чинит ИИ-разработчик */
    try{ out.digest=await askDigest(t); }catch(e){ log.error('сводка обращений',e&&e.message); out.digest={error:String(e&&e.message||e).slice(0,200)}; }
    /* Штаб: эпики идут и без открытого ЛК — шаг планировщика каждые 15 минут */
    /* 12.12: шаг каждые 15 минут выключен — лишнее чтение базы; включается переменной HQ_TICK=on */
    if(process.env.HQ_TICK==='on'||o.hqTick) try{ out.hq=await hq.tick(); }catch(e){ log.error('штаб',e&&e.message); out.hq={error:String(e&&e.message||e).slice(0,200)}; }
    /* 12.12: уборка — полный Scan десятка таблиц; раньше шла каждые 15 минут (96 раз в сутки) и была главной статьёй расхода YDB.
       Теперь — раз в сутки на весь сервер (замок в config/maintain), таблицы лаборатории (хранятся 400 дней) — раз в 30 суток */
    try{ out.maintain=await maintainDaily(t); }catch(e){ log.error('уборка',e&&e.message); }
    return out; }
  async function maintainDaily(t){ const cur=await store.get('config','maintain').catch(()=>null), last=cur&&cur.last||0;
    if(t-last<DAY) return 'рано';
    const lab=!cur||!cur.labAt||t-cur.labAt>=30*DAY, set={last:t,ver:(cur&&cur.ver||0)+1}; if(lab) set.labAt=t;
    if(cur){ if(!(await store.update('config','maintain',set,{ifEq:{ver:cur.ver==null?null:cur.ver}}))) return 'занято'; }
    else if(!(await store.put('config',Object.assign({id:'maintain'},set),{ifNotExists:true}))) return 'занято';
    await maintain(t,{lab}); return lab?'готово (с лабораторией)':'готово'; }

  /* ── сводка обращений: вопросы с сайта, «не сходится с условием», вопросы, переданные наставником — раз в сутки одной задачей
     в GitHub (метка «обращения», не «цех» — Цех её не берёт). Без имён, групп и фото: только текст, страница и номер ветки.
     Ответы в Telegram и пульте — как были; сводка нужна, чтобы чинить сайт пачкой, а не по одному сообщению. */
  async function askDigest(t){ const hqe=cfg.hq||{}; if(!hqe.ghToken||!hqe.ghRepo||cfg.dev) return 'нет токена GitHub';
    const cur=await store.get('config','askdigest').catch(()=>null), last=cur&&cur.last||0;
    if(t-last<DAY) return 'рано';
    /* занять сутки до записи — параллельный таймер не создаст вторую задачу */
    if(cur){ if(!(await store.update('config','askdigest',{last:t,ver:(cur.ver||0)+1},{ifEq:{ver:cur.ver==null?null:cur.ver}}))) return 'занято'; }
    else if(!(await store.put('config',{id:'askdigest',last:t,ver:0},{ifNotExists:true}))) return 'занято';
    const since=last||t-DAY, th=await store.scan('ask',x=>(x.updatedAt||0)>=since), rows=[];
    /* репозиторий открытый: в задаче только счётчики и номера веток — тексты сообщений и вопросы наставнику читаются в пульте */
    for(const x of th.sort((a,b)=>a.createdAt-b.createdAt)){ const m=(x.msgs||[]).filter(m=>m.from==='u'&&m.ts>=since); if(!m.length) continue;
      const kind=x.kind==='cond'?'Не сходится с условием':x.kind==='tutor'?'Передал Мармелад':'Вопрос';
      rows.push('- '+kind+' · ветка `'+String(x.id).replace(/[^\w-]/g,'')+'`'+(x.closed?' (закрыта)':'')+' · сообщений: '+m.length+(m.some(z=>z.img)?' · с фото':'')); }
    if(rows.length) rows.unshift('### Обращения ('+rows.length+') — тексты в пульте');
    const bad=(await store.scan('mmlog',x=>x.src==='rk3'&&x.good===0&&x.q&&x.ts>=since)).sort((a,b)=>a.ts-b.ts).slice(0,30);
    if(bad.length) rows.push('### 👎 ответам Мармелада ('+bad.length+')\nТексты вопросов — в пульте (mmlog). Задачи: '+[...new Set(bad.map(x=>String(x.tid||'—').replace(/[^\w-]/g,'')))].join(', '));
    let lab=''; try{ lab=await labApi.digest(t); }catch(e){ log.error('лаборатория',e&&e.message); }
    if(!rows.length&&!/Итог: \*\*(?!Идёт набор)/.test(lab)) return 'нет новых';
    if(lab) rows.push('### Лаборатория обучения — учит ли агент (docs/LAB.md)\n'+lab);
    const r=await http('https://api.github.com/repos/'+hqe.ghRepo+'/issues',{method:'POST',headers:{authorization:'Bearer '+hqe.ghToken,accept:'application/vnd.github+json',
      'user-agent':'nachert-digest','x-github-api-version':'2022-11-28','content-type':'application/json'},
      body:JSON.stringify({title:'Обращения за '+ddmm(t)+' ('+rows.length+')',labels:['обращения'],
        body:'Новые сообщения с сайта за сутки. Разобрать: что чинится на сайте — починить; что нет — ответить в пульте.\n\n'+rows.join('\n\n---\n\n').slice(0,60000)})});
    if(!r.ok) throw new Error('GitHub '+r.status);
    return 'отправлено: '+rows.length; }

  /* уборка: просроченные сессии, ссылки, лимиты, старый журнал входов */
  async function maintain(at,opt){ const t=at||now(), withLab=!opt||opt.lab!==false;
    for(const [tb,f] of [['sessions',x=>x.expiresAt<t||x.lastSeen+IDLE_DAYS*DAY<t],['botlogin',x=>x.exp<t-DAY],['ratelimit',x=>x.exp<t],['remsent',x=>x.exp<t],['rk3seen',x=>x.exp<t],['activity',x=>x.ts<t-ACT_DAYS*DAY],['tutorlog',x=>x.ts<t-180*DAY],['lukamiss',x=>x.ts<t-LUKA.DAYS*DAY],['mmlog',x=>x.ts<t-MM.LOG_DAYS*DAY],['lab',x=>x.ts<t-LABS.KEEP_DAYS*DAY],['labtxt',x=>x.ts<t-LABS.KEEP_DAYS*DAY]]){ if(!withLab&&/^lab/.test(tb)) continue;
      const old=await store.scan(tb,f); for(const x of old) await store.del(tb,x.id); }
    const logs=await store.scan('loginlog',x=>x.ts<t-LOG_DAYS*DAY); for(const x of logs) await store.del('loginlog',{h:x.h,r:x.r}); }

  /* Штаб владельца (lib/hq, docs/HQ.md): диктовка → карта целей → ТЗ → исполнители. Только админ. */
  const hq=require('./hq').register(D,{store,now,http,fail,body,json:H.json,env:cfg.hq||{}});
  /* Лука (lib/luka, docs/LUKA.md): вопросы без заготовки и 👎 — для ежедневного дообучения заготовок */
  LUKA.register(R,{store,now,fail,body,json:H.json,limit,cfg:cfg.luka});
  /* Мармелад — старшая модель с фильтром честности ядра и самообучение (lib/mm, docs/MARMALADE.md) */
  /* Мармелад Pro (lib/pay, docs/PRO.md): подписка ЮKassa; доступ — только по проверенному платежу */
  /* Подготовка к РК3 — платная (lib/rk3, docs/RK3-PAID.md): задачи считает сервер, доступ — по коду или оплате */
  rk3=RK3.register(R,A,D,{store,now,http,fail,body,json:H.json,limit,session,maskIp,logAct,cfg:cfg.rk3,tutor:cfg.rk3tutor||{on:false},liveCfg:cfg.live||null,iamToken:o.iamToken,payOn:()=>!!(cfg.pay&&cfg.pay.on),recheck:id=>payApi&&payApi.recheck?payApi.recheck(id):false});
  payApi=PAY.register(R,A,D,{store,now,http,fail,body,json:H.json,limit,cfg:cfg.pay,rk3Grant:(u,P,pay)=>rk3.grant(u,P,pay),rk3Refund:(u,pay)=>rk3.refundPay(u,pay)});
  MM.register(R,D,{store,now,http,fail,body,json:H.json,limit,cfg:cfg.mm,A,session,iamToken:o.iamToken,isPro:u=>PAY.isPro(u,now())});
  /* Лаборатория обучения (lib/lab, docs/LAB.md): учебные события «Решу сам» и разбор экспериментов */
  labApi=LABS.register(R,D,{store,now,fail,body,json:H.json,limit,maskIp});
  /* Наставник — ИИ-агент на чертеже (lib/tutor, docs/TUTOR.md): студенту /api/tutor/*, владельцу /api/admin/tutor */
  TUTOR.register(A,D,{store,now,http,fail,body,json:H.json,limit,cfg:cfg.tutor,liveCfg:cfg.live||null,iamToken:o.iamToken,log,
    askCreate:async(u,q)=>(await askNew(u,Object.assign({kind:'tutor'},q))).id});
  /* Агент «Мармелад-2» (lib/agent/route.js): только с AGENT_V2 — иначе маршруты не регистрируются */
  const effHooks={};   /* метрики эффекта: режим РК группы студента (lib/teacher → blocked) — для исходов РКИ по задаче; панель регистрируется ниже */
  AGENT.register(R,A,{store,now,fail,body,json:H.json,limit,log,cfg:cfg.agent,iamToken:o.iamToken,models:o.agentModels,foreign:o.agentForeign,rk:uid=>effHooks.rk?effHooks.rk(uid):null});
  /* Мармелад — один вход студента POST /api/marmelad (lib/marmelad.js): маршрутизатор по месту вопроса (РК3/РК2 → ДЗ → лист → шторка → свободный);
     прежние входы (/api/rk3/ask, /api/tutor/chat, /api/mm/ask, /api/mm/sheet, /api/agent/turn|ask и их /rate) — обёртки над теми же ступенями */
  const authed=async req=>{ const S=await session(req); if(!S) fail(401,req.kicked&&rk3?rk3.kickMsg(req.kicked):'Нужно войти.',{login:true,kicked:!!req.kicked});
    if(!S.bearer&&!C.safeEqual(req.headers['x-csrf-token']||'',S.s.csrf)) fail(403,'Сессия устарела: обновите страницу.',{csrf:true});
    await limit('api',S.user.id,300,300); return S; };
  require('./marmelad').register(R,A,{body,fail,authed});
  /* Панель преподавателя (lib/teacher): без TEACHER_PANEL маршрутов нет. Режим РК (TEACHER_CTRL): студенту группы, где идёт контрольная,
     все ИИ-маршруты (TEACH.AI_ROUTES: наставники РК3 и ДЗ, Мармелад, агент, зрение) вежливо отказывают;
     гость (без входа) группы не имеет — ему не мешаем (остаточный риск в docs/agent/RISKS.md) */
  const teach=TEACH.register(R,A,D,{store,now,fail,body,json:H.json,limit,cfg:cfg.teacher||{}});
  if(teach) effHooks.rk=teach.blocked;
  /* «сначала сам» (группа преподавателя): признак уходит в ответе /api/agent/cfg — лишних запросов со страницы нет */
  if(teach&&A['GET /api/agent/cfg']){ const cfg0=A['GET /api/agent/cfg']; A['GET /api/agent/cfg']=async(req,S)=>{ const r=await cfg0(req,S);
    try{ if(r.statusCode===200&&await teach.own(S.user.id)) return H.json(200,Object.assign(JSON.parse(r.body),{own:1})); }catch(e){} return r; }; }
  if(teach&&teach.ctrlOn){
    const stop=b=>H.json(403,{error:teach.ctrlMsg(b),ctrl:true,until:b.to});
    for(const key of TEACH.AI_ROUTES){
      const r=R[key]; if(r) R[key]=async req=>{ const S=await session(req).catch(()=>null), b=S&&await teach.blocked(S.user.id); return b?stop(b):r(req); };
      const a=A[key]; if(a) A[key]=async(req,S)=>{ const b=await teach.blocked(S.user.id); return b?stop(b):a(req,S); }; }
  }

  /* ── маршрутизация ── */
  async function handle(req){ let res, cookie=null;
    try{
      const key=req.method+' '+req.path, isApi=req.path.startsWith('/api/');
      /* CORS: страница клуба на nachert1830.ru обращается к API на адресе функции; cookie не используются — токен в заголовке */
      if(isApi&&req.method==='OPTIONS'){ if(!cors(req)) fail(403,'Запрос с чужого сайта отклонён.');
        return finish({statusCode:204,headers:{'Access-Control-Allow-Methods':'GET, POST, PUT','Access-Control-Allow-Headers':'authorization, content-type, x-dev-key','Access-Control-Max-Age':'600'},body:''},null,req); }
      if(!isApi){ if(req.method!=='GET'&&req.method!=='HEAD') fail(405,'Метод не поддерживается.'); res=H.staticFile(req.path,req,cfg)||H.json(404,{error:'Не найдено.'}); return finish(res,null,req); }
      const mutating=!['GET','HEAD','OPTIONS'].includes(req.method);
      if(mutating&&key!=='POST /api/tg/webhook'&&key!=='POST /api/pay/yookassa'&&!sameOrigin(req)) fail(403,'Запрос с чужого сайта отклонён.');
      let h=R[key], r;
      if(h) r=await h(req);
      else if(A[key]||D[key]){ const S=await session(req); if(!S) fail(401,req.kicked&&rk3?rk3.kickMsg(req.kicked):'Нужно войти.',{login:true,kicked:!!req.kicked});
        if(mutating&&!S.bearer&&!C.safeEqual(req.headers['x-csrf-token']||'',S.s.csrf)) fail(403,'Сессия устарела: обновите страницу.',{csrf:true});
        await limit('api',S.user.id,300,300);
        if(D[key]&&S.user.role!=='admin') fail(403,'Только для админа.');
        r=await (A[key]||D[key])(req,S); }
      else fail(404,'Нет такого запроса.');
      if(r&&r.resp){ res=r.resp; cookie=r.cookie; } else res=r;
    }catch(e){ if(e instanceof HttpError){ res=H.json(e.status,Object.assign({error:e.message},e.extra||{}),e.status===429&&e.extra?{'Retry-After':String(e.extra.retry)}:{}); }
      else { log.error('ошибка',e&&e.stack||e); res=H.json(500,{error:'Что-то сломалось на сервере. Попробуйте позже.'}); } }
    return finish(res,cookie,req); }
  const cors=req=>{ const org=req.headers.origin; return org&&org!==cfg.origin&&cfg.fronts.includes(org)?org:null; };
  function finish(res,cookie,req){ res.headers=Object.assign(H.securityHeaders(cfg,false),res.headers||{});
    const org=req&&req.path.startsWith('/api/')&&cors(req);
    if(org){ Object.assign(res.headers,{'Access-Control-Allow-Origin':org,'Vary':'Origin','Access-Control-Expose-Headers':'Retry-After, Content-Disposition','Cross-Origin-Resource-Policy':'cross-origin'}); cookie=null; }
    if(cookie) res.multiValueHeaders={'Set-Cookie':[cookie]}; return res; }

  return {handle,remind,maintain,sweepPay,onUpdate,ensureBot,pullBot,ownerLink,DOCS_VERSION,_loginId:loginId};
}
module.exports={createApp,maskIp,DOCS_VERSION};
