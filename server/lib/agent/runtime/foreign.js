/* H (13.12, решение владельца): зарубежная модель агента — Claude Haiku 5.5 через ProxyAPI — первая ступень ВХОДА (понимальщик) и ВЫХОДА
   (рассказчик) сэндвича. Порядок каждой роли: Haiku → модель Яндекса (как раньше) → правила / шаблон; ответ есть всегда.
   Отдельный путь агента: общий выключатель FOREIGN_AI (tutor/llm.pxKey) НЕ смотрится и не меняется — остальные функции сайта прежние.
     AGENT_FOREIGN=1           — включить ступень Haiku (по умолчанию '0'; без ключа PROXYAPI_KEY — выкл.);
     AGENT_FOREIGN_ROLES       — какие роли отдать Haiku: 'narr' (по умолчанию) — только рассказчик ВЫХОДА: ему уходят одни разрешённые факты, текста
                                 студента нет; 'und,narr' — ещё и понимальщик ВХОДА (ему уходит реплика студента после pii.scrub — за рубеж, решение владельца);
     AGENT_FOREIGN_CONSENT=1   — ступень Haiku только для ученика с действующим согласием моста (bridge.consented); по умолчанию '0' —
                                 согласия оформляет владелец, проверки в коде нет;
     AGENT_FOREIGN_TIMEOUT     — мс на ступень Haiku вместе с повтором (по умолчанию 6000);
     AGENT_FOREIGN_MODEL       — другая модель ProxyAPI (по умолчанию anthropic/claude-haiku-5-5);
     TUTOR_RATE                — курс ₽ за $ ProxyAPI (как в tutor/llm.js, по умолчанию 110).
   Что уходит модели — решают вызывающие (sw/model.js: реплика после pii.scrub и закрытые списки; sw/narr.js: только разрешённые факты, CaMeL).
   Повтор: один, на 429 / 5xx / сбой сети; таймаут не повторяется (ждать дольше — хуже, чем следующая ступень). Ошибка — Error с code
   (nokey | timeout | net | http429 | http5xx | http4xx | http402) и rub = 0: вызывающий идёт на следующую ступень.
   ₽ — по фактическим токенам ответа (usage): cost_rub ProxyAPI, если прислан, иначе прайс tutor/llm.PRICES × курс; кэш промпта
   (cache_control, только системная часть) — чтение по цене кэша, запись — ×1,25 цены входа. */
'use strict';
const LLM=require('../../tutor/llm');
const ON=/^(1|on|true|yes)$/i, MODEL='anthropic/claude-haiku-5-5';
/* у Haiku 5.5 размышление по умолчанию включено (effort medium) — для анкеты и пересказа оно лишнее (задержка, токены): выключаем, как наставник РК3;
   temperature у Haiku 5.5 — только по умолчанию (иное значение — 400), поэтому поле из тела убирается */
const EXTRA={thinking:{type:'disabled'}};

/* rolesOf(v) → {und, narr}: пусто / неизвестное → только рассказчик (безопасный выбор: реплика студента за рубеж не уходит) */
function rolesOf(v){ const a=String(v==null?'':v).toLowerCase().split(/[\s,;+|]+/).filter(Boolean), r={und:a.indexOf('und')>=0, narr:a.indexOf('narr')>=0};
  return r.und||r.narr?r:{und:false, narr:true}; }

/* cfgOf(env) → null | {model, roles {und, narr}, consent, timeout, rate, key: () → ключ} (ключ — функцией: при сериализации конфигурации не попадает в JSON) */
function cfgOf(env){ env=env||{}; const k=String(env.PROXYAPI_KEY||''); if(!ON.test(String(env.AGENT_FOREIGN||''))||!k) return null;
  return {model:env.AGENT_FOREIGN_MODEL||MODEL, roles:rolesOf(env.AGENT_FOREIGN_ROLES), consent:ON.test(String(env.AGENT_FOREIGN_CONSENT||'')), timeout:Math.max(1000,+env.AGENT_FOREIGN_TIMEOUT||6000),
    rate:+env.TUTOR_RATE||110, key:()=>k}; }

/* rub(model, usage, rate) — ₽ за вызов, без округления вверх (копейки на сотнях вызовов в день иначе завышают итог на десятки процентов) */
function rub(model,usage,rate){ if(!usage) return 0; if(usage.cost_rub!=null&&isFinite(+usage.cost_rub)) return +usage.cost_rub;
  const p=LLM.PRICES[LLM.pxModel(model)]||LLM.PRICES[MODEL], T=LLM.tokens(usage), wr=+(usage.cache_creation_input_tokens||0);
  const usd=(Math.max(0,T.in-T.cached-wr)*p.in+T.cached*p.cache+wr*p.in*1.25+T.out*p.out)/1e6; return usd*(rate||110); }

/* create(cfg, {http, sleep}) → call(messages, tools, q {max, timeout, cache, cacheSplit}) → {content, usage, ms, model, rub, tries, cached}
   — тот же интерфейс, что у runtime/models.yandex (reader / planner) */
function create(cfg,o){ o=o||{}; const http0=o.http||((...a)=>fetch(...a)), sleep=o.sleep||(ms=>new Promise(r=>setTimeout(r,ms)));
  const call=async(messages,tools,q)=>{ q=q||{}; const key=cfg&&cfg.key&&cfg.key(); if(!key){ const e=new Error('нет ключа'); e.code='nokey'; e.rub=0; throw e; }
    const t0=Date.now(), budget=Math.max(1000,q.timeout||cfg.timeout||6000); let tries=0, last=null;
    for(;;){ tries++; let net=false;
      /* тело — как у наставника, но без temperature и с выключенным размышлением; адрес — только ProxyAPI */
      const http=(url,opt)=>{ if(url!==LLM.PX_URL) throw new Error('только ProxyAPI'); const b=JSON.parse(opt.body); delete b.temperature; Object.assign(b,EXTRA);
        return Promise.resolve(http0(url,Object.assign({},opt,{body:JSON.stringify(b)}))).catch(e=>{ if(!(e&&(e.name==='TimeoutError'||e.name==='AbortError'))) net=true; throw e; }); };
      const left=budget-(Date.now()-t0);
      try{ const r=await LLM.chat({http, key},{url:LLM.PX_URL, model:cfg.model},{messages, tools, max:q.max||300, timeout:left, cache:!!q.cache, cacheSplit:q.cacheSplit||0});
        const T=LLM.tokens(r.usage);
        return {content:r.message.content, tool_calls:r.message.tool_calls, usage:r.usage, ms:Date.now()-t0, model:cfg.model, rub:rub(cfg.model,r.usage,cfg.rate), tries, cached:T.cached}; }
      catch(e){ const up=e&&e.upstream|0;
        last=e&&e.status===451?'consent':up===429?'http429':up>=500?'http5xx':up===402||e.status===402?'http402':up>=400?'http4xx':net?'net':'timeout';
        /* один повтор: 429 / 5xx / сеть, и только если осталось время на ответ */
        const again=tries<2&&(last==='http429'||last==='http5xx'||last==='net')&&budget-(Date.now()-t0)>=Math.min(1500,budget/3);
        if(!again){ const x=new Error('Haiku: '+last); x.code=last; x.rub=0; x.tries=tries; throw x; }
        await sleep(last==='http429'?400:150); } } };
  call.model=cfg&&cfg.model||MODEL; return call; }

module.exports={cfgOf, rolesOf, create, rub, MODEL, EXTRA};
