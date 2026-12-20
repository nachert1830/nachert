/* GigaChat (Сбер, РФ) — российская модель рядом с Yandex AI Studio (runtime/models.js). Ступень при LLM_DOMESTIC=1 / RK3_DOMESTIC=1:
   порядок наставника РК3 и агента — Яндекс → GigaChat → правила / шаблон (llm-gate.js, rk3/tutor.js, ask/sw).
   Доступ — OAuth 2.0 client credentials:
     POST https://ngw.devices.sberbank.ru:9443/api/v2/oauth  (Authorization: Basic <ключ авторизации>, RqUID: uuid, тело scope=<scope>)
       → {access_token, expires_at (мс)}; токен живёт ~30 мин, берём новый за минуту до конца;
     POST https://gigachat.devices.sberbank.ru/api/v1/chat/completions (Authorization: Bearer <токен>) — OpenAI-подобный ответ choices / usage.
   Переменные (ключи — ТОЛЬКО секретами Actions → Lockbox, server/tools/deploy.js):
     GIGACHAT_AUTH_KEY      — секрет: «ключ авторизации» из личного кабинета (base64 от client_id:client_secret);
     GIGACHAT_CLIENT_ID + GIGACHAT_CLIENT_SECRET — то же парой (секреты), если ключа авторизации нет;
     GIGACHAT_SCOPE         — GIGACHAT_API_PERS (по умолчанию, физлицо) | GIGACHAT_API_B2B | GIGACHAT_API_CORP;
     GIGACHAT_MODEL         — модель (по умолчанию GigaChat-2; сверить с GET /api/v1/models);
     GIGACHAT_CA            — корневой сертификат НУЦ Минцифры (Russian Trusted Root CA) — PEM текстом или base64 от PEM; без него —
                              системное доверие Node (или NODE_EXTRA_CA_CERTS); сертификат добавляется к стандартным корням;
     GIGACHAT_RUB_1K        — ₽ за 1000 токенов для бюджета дня (заглушка 1 ₽ — сверить с тарифом и задать);
     GIGACHAT_TIMEOUT       — мс на запрос (по умолчанию 20000); GIGACHAT_OAUTH_URL, GIGACHAT_URL — другие адреса (стенд).
   Без ключа — тихо выключен: cfgOf(env) → null, ступень пропускается. Запросы — через единый выход llm-gate.http (хосты *.sberbank.ru — российские). */
'use strict';
const crypto=require('crypto');
const GATE=require('./llm-gate');
const OAUTH_URL='https://ngw.devices.sberbank.ru:9443/api/v2/oauth', URL_='https://gigachat.devices.sberbank.ru/api/v1/chat/completions', MODEL='GigaChat-2';
const SCOPES=['GIGACHAT_API_PERS','GIGACHAT_API_B2B','GIGACHAT_API_CORP'];

/* cfgOf(env) → null | {model, scope, oauthUrl, url, timeout, rub1k, ca, key: () → ключ авторизации} (ключ — функцией: в JSON конфигурации не попадает) */
function cfgOf(env){ env=env||{}; let k=String(env.GIGACHAT_AUTH_KEY||'').trim();
  if(!k&&env.GIGACHAT_CLIENT_ID&&env.GIGACHAT_CLIENT_SECRET) k=Buffer.from(String(env.GIGACHAT_CLIENT_ID).trim()+':'+String(env.GIGACHAT_CLIENT_SECRET).trim()).toString('base64');
  if(!k) return null;
  const scope=SCOPES.indexOf(String(env.GIGACHAT_SCOPE||'').trim())>=0?String(env.GIGACHAT_SCOPE).trim():SCOPES[0];
  return {model:String(env.GIGACHAT_MODEL||MODEL).trim(), scope, oauthUrl:env.GIGACHAT_OAUTH_URL||OAUTH_URL, url:env.GIGACHAT_URL||URL_,
    timeout:Math.max(2000,+env.GIGACHAT_TIMEOUT||20000), rub1k:+env.GIGACHAT_RUB_1K>0?+env.GIGACHAT_RUB_1K:1, ca:caOf(env.GIGACHAT_CA), key:()=>k}; }
/* сертификат: PEM как есть или base64 от PEM (в переменных функции Yandex Cloud переводы строк неудобны) */
function caOf(v){ v=String(v||'').trim(); if(!v) return ''; if(/-----BEGIN CERTIFICATE-----/.test(v)) return v;
  try{ const t=Buffer.from(v,'base64').toString('utf8'); return /-----BEGIN CERTIFICATE-----/.test(t)?t:''; }catch(e){ return ''; } }

/* fetch-совместимый вызов через https с доп. корневым сертификатом (fetch Node не принимает ca на запрос) */
function caFetch(ca){ const https=require('https'), tls=require('tls'), cas=tls.rootCertificates.concat([ca]);
  return (url,opt)=>new Promise((res,rej)=>{ opt=opt||{}; const u=new URL(url);
    const rq=https.request({method:opt.method||'GET', hostname:u.hostname, port:u.port||443, path:u.pathname+u.search, headers:opt.headers||{}, ca:cas},r=>{
      const ch=[]; r.on('data',d=>ch.push(d)); r.on('end',()=>{ const t=Buffer.concat(ch).toString('utf8');
        res({ok:r.statusCode>=200&&r.statusCode<300, status:r.statusCode, headers:{get:k=>r.headers[String(k).toLowerCase()]||null}, text:async()=>t, json:async()=>JSON.parse(t)}); }); });
    rq.on('error',rej); if(opt.signal){ if(opt.signal.aborted){ rq.destroy(); return rej(Object.assign(new Error('timeout'),{name:'TimeoutError'})); }
      opt.signal.addEventListener('abort',()=>{ rq.destroy(Object.assign(new Error('timeout'),{name:'TimeoutError'})); }); }
    if(opt.body) rq.write(opt.body); rq.end(); }); }

const fail=(code,msg,status)=>{ const e=new Error('GigaChat: '+msg); e.code=code; e.rub=0; if(status) e.status=status; return e; };

/* create(cfg, {http, now, uuid}) → call(messages, tools?, q {max, temperature, timeout}) → {content, tool_calls:[], usage, ms, model, rub, finish}
   — тот же интерфейс, что у runtime/models.yandex (reader / planner). Инструменты не передаются (нашим ролям не нужны). */
function create(cfg,o){ o=o||{}; const now=o.now||Date.now, uuid=o.uuid||(()=>crypto.randomUUID());
  const base=o.http||(cfg&&cfg.ca?caFetch(cfg.ca):null), http=GATE.http(base);
  let tok=null, exp=0, pending=null;
  async function token(timeout){ if(tok&&now()<exp-60000) return tok; if(pending) return pending;
    pending=(async()=>{ let r;
      try{ r=await http(cfg.oauthUrl,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded',accept:'application/json',rquid:uuid(),authorization:'Basic '+cfg.key()},
        body:'scope='+encodeURIComponent(cfg.scope),signal:AbortSignal.timeout(Math.max(1000,timeout))}); }
      catch(e){ throw fail(e&&e.name==='TimeoutError'?'timeout':'net','нет токена ('+String(e&&e.message||e).slice(0,80)+')'); }
      const t=await r.text(); let j=null; try{ j=JSON.parse(t); }catch(e){}
      if(!r.ok||!j||!j.access_token) throw fail(r.status===401?'auth':'oauth','OAuth ответил '+r.status,r.status);
      tok=j.access_token; exp=+j.expires_at>1e12?+j.expires_at:+j.expires_at>0?+j.expires_at*1000:now()+29*60000; return tok; })();
    try{ return await pending; } finally{ pending=null; } }
  const call=async(messages,tools,q)=>{ q=q||{}; if(!cfg||!cfg.key||!cfg.key()) throw fail('nokey','нет ключа');
    const t0=Date.now(), budget=Math.max(1000,q.timeout||cfg.timeout), t=await token(budget);
    const body={model:cfg.model, messages:(messages||[]).map(m=>({role:m.role, content:typeof m.content==='string'?m.content:Array.isArray(m.content)?m.content.map(p=>p&&p.text||'').join(''):String(m.content||'')})),
      temperature:q.temperature==null?0.3:Math.max(0.01,+q.temperature), max_tokens:q.max||500, stream:false};
    let r; try{ r=await http(cfg.url,{method:'POST',headers:{'content-type':'application/json',accept:'application/json',authorization:'Bearer '+t},body:JSON.stringify(body),
      signal:AbortSignal.timeout(Math.max(1000,budget-(Date.now()-t0)))}); }
    catch(e){ throw fail(e&&e.name==='TimeoutError'?'timeout':'net',String(e&&e.message||e).slice(0,80)); }
    const tx=await r.text(); let j=null; try{ j=JSON.parse(tx); }catch(e){}
    if(r.status===401){ tok=null; exp=0; }
    if(!r.ok) throw fail(r.status===429?'http429':r.status>=500?'http5xx':'http4xx','ответил '+r.status,r.status);
    const c=j&&j.choices&&j.choices[0]||{}, content=String(c.message&&c.message.content||'').replace(/<think>[\s\S]*?(<\/think>|$)/g,'').trim(), usage=j&&j.usage||null;
    const rub=usage?((+usage.prompt_tokens||0)+(+usage.completion_tokens||0))*cfg.rub1k/1000:0;
    return {content, tool_calls:[], usage, ms:Date.now()-t0, model:'gigachat:'+cfg.model, rub, finish:c.finish_reason||null}; };
  call.model='gigachat:'+(cfg&&cfg.model||MODEL); return call; }

module.exports={cfgOf, create, caOf, OAUTH_URL, URL:URL_, MODEL, SCOPES};
