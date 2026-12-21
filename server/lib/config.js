/* Настройки из переменных окружения (в Yandex Cloud — переменные функции и секреты Lockbox; список — lk/DEPLOY.md).
   Боевой режим без обязательных настроек не запускается: лучше отказ, чем вход без проверки подписи. */
'use strict';
/* списки — через запятую или пробел (в переменных функции Yandex Cloud запятая разделяет сами переменные) */
const list=s=>String(s||'').split(/[\s,;]+/).map(x=>x.trim()).filter(Boolean);
function fromEnv(env){ env=env||process.env;
  const cfg={
    dev:false,
    origin:(env.ORIGIN||'').replace(/\/$/,''),
    botToken:env.TG_BOT_TOKEN||'',
    botName:env.TG_BOT_NAME||'',
    webhookSecret:env.TG_WEBHOOK_SECRET||'',
    /* бот сам забирает обновления (getUpdates) вместо вебхука — так работает сейчас (05.12). TG_PULL=off — вебхук
       (через посредника, если задан TG_WEBHOOK_URL) */
    tgPull:env.TG_PULL!=='off',
    /* посредник (relay/tg, Cloudflare Worker): Yandex Cloud и Telegram друг до друга не достают (проверено 04.12: вебхук —
       «Connection timed out», getUpdates из облака — UND_ERR_CONNECT_TIMEOUT). TG_API — адрес Bot API через посредника,
       TG_WEBHOOK_URL — куда Telegram шлёт обновления (посредник пересылает их на /api/tg/webhook) */
    tgApi:(env.TG_API||'https://api.telegram.org').replace(/\/$/,''),
    tgHook:env.TG_WEBHOOK_URL||'',
    /* TG_MODE=bridge — сообщения бота забирает мост (relay/amvera): вебхук не ставить, иначе мосту getUpdates — 409 */
    tgBridge:env.TG_MODE==='bridge',
    adminTg:list(env.ADMIN_TG_IDS),
    ydb:{endpoint:env.YDB_DOCAPI_ENDPOINT||'',accessKeyId:env.YDB_KEY_ID||'',secretAccessKey:env.YDB_SECRET||'',prefix:env.YDB_TABLE_PREFIX||'club_'},
    mainUrl:(env.MAIN_URL||'https://nachert1830.ru').replace(/\/$/,''),
    siteUrl:(env.SITE_URL||'').replace(/\/?$/,'/').replace(/^\/$/,''),   /* сайт для кнопок бота; пусто — MAIN_URL + /new/ */
    week1:env.CLUB_WEEK1||'',
    /* Яндекс ID: ClientID — в переменной функции, Client secret — в Lockbox. Владелец по логину Яндекса (логин не хранится) */
    yandex:{clientId:env.YANDEX_CLIENT_ID||'',secret:env.YANDEX_CLIENT_SECRET||''},
    adminYa:list(env.ADMIN_YA_LOGINS).map(x=>x.toLowerCase()),
    /* сайты, с которых открывают клуб (nachert1830.ru/lk/), и куда ведут ссылки входа */
    fronts:list(env.FRONT_ORIGINS),
    frontUrl:env.FRONT_URL||'',
    /* регистрация открыта всем (вход по почте или Яндекс ID создаёт аккаунт); OPEN_SIGNUP=off — только по приглашениям */
    openSignup:env.OPEN_SIGNUP!=='off',
    /* вход и регистрация через Telegram в кабинете (кнопка «Telegram» рядом с Яндекс ID и почтой); TG_LOGIN=off — спрятать кнопку */
    tgLoginOn:env.TG_LOGIN!=='off',
    /* Штаб владельца: модели через ProxyAPI, задачи кода — Issues в GitHub (токен с правами issues и contents) */
    hq:{key:env.PROXYAPI_KEY||'',ghToken:env.GH_HQ_TOKEN||'',ghRepo:env.GH_REPO||'nachert1830/nachert'},
    /* Наставник — ИИ-агент на чертеже (docs/TUTOR.md): модели через ProxyAPI, без согласия — российская модель TUTOR_RU_MODEL */
    tutor:require('./tutor').fromEnv(env),
    luka:require('./luka').fromEnv(env),
    /* Мармелад: старшая модель (Haiku) для вопросов, на которые браузер не знает ответа (docs/MARMALADE.md) */
    mm:require('./mm').fromEnv(env),
    /* Мармелад Pro: подписка через ЮKassa (docs/PRO.md) */
    pay:require('./pay').fromEnv(env),
    /* Подготовка к РК3 по начерту — платная: цены, срок доступа, контакт для покупки кода (docs/RK3-PAID.md) */
    rk3:require('./rk3').fromEnv(env),
    /* репетитор РК3 (lib/rk3/tutor.js, docs/RK3-TUTOR.md): RK3_TUTOR_MODEL, RK3_ASK_DAY, RK3_ASK_GUEST, RK3_ASK_RUB; RK3_TUTOR=off — выключить */
    rk3tutor:require('./rk3/tutor').fromEnv(env),
    /* 19.12: петля обучения на живом наставнике (lib/agent/learn/live.js): бандит стиля ответа /api/rk3/ask и /api/tutor/chat.
       По умолчанию вкл.; AGENT_LIVE_STYLE=off — выкл. (ответы бит-в-бит прежние), =rk3 — без ДЗ; AGENT_LEARN=off выключает и это */
    live:require('./agent/learn/live').fromEnv(env),
    /* агент «Мармелад-2» (lib/agent/route.js): AGENT_V2=1 — включить /api/agent/*; без флага маршрутов нет */
    agent:require('./agent/route').fromEnv(env),
    /* панель преподавателя (lib/teacher): TEACHER_PANEL=1 — роль teacher, группы по коду, /api/teacher/*; TEACHER_CTRL=1 — режим РК. По умолчанию выкл. */
    teacher:require('./teacher').fromEnv(env),
    /* официальный вход Telegram работает только на сайте, указанном у @BotFather (/setdomain) */
    tgLogin:{url:'https://oauth.telegram.org/auth',origins:list(env.TG_LOGIN_ORIGINS||'https://nachert1830.ru,http://nachert1830.ru')}
  };
  cfg.secure=/^https:\/\//.test(cfg.origin);
  cfg.fronts=[cfg.origin].concat(cfg.fronts.map(x=>x.replace(/\/$/,''))).filter((x,i,a)=>x&&a.indexOf(x)===i);
  cfg.frontUrl=cfg.frontUrl||cfg.origin+'/';
  const miss=[];
  if(!cfg.secure) miss.push('ORIGIN (https://…)');
  if(!cfg.ydb.endpoint||!cfg.ydb.accessKeyId||!cfg.ydb.secretAccessKey) miss.push('YDB_DOCAPI_ENDPOINT / YDB_KEY_ID / YDB_SECRET');
  if(!cfg.botToken||!cfg.botName) miss.push('TG_BOT_TOKEN и TG_BOT_NAME — вход через бота');
  if(!cfg.webhookSecret) miss.push('TG_WEBHOOK_SECRET');
  if(cfg.yandex.clientId&&!cfg.yandex.secret) miss.push('YANDEX_CLIENT_SECRET');
  /* http:// — только пока у сайта на GitHub Pages нет сертификата для своего домена */
  if(cfg.fronts.some(x=>!/^https?:\/\/[a-z0-9.-]+(:\d+)?$/.test(x))) miss.push('FRONT_ORIGINS (адрес сайта без пути)');
  if(!cfg.fronts.some(f=>cfg.frontUrl.startsWith(f+'/'))) miss.push('FRONT_URL (адрес на одном из FRONT_ORIGINS)');
  if(miss.length) throw new Error('Не заданы настройки: '+miss.join(', '));
  return cfg; }
module.exports={fromEnv,list};
