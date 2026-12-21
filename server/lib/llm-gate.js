/* Единый сторож вызовов языковых моделей (152-ФЗ ст. 12: трансграничная передача — только с согласием).
   Две части:
     1. Решение — foreignAllowed({env, path, consent}) → bool: можно ли этому ходу уйти к зарубежной модели.
        Нужны ВСЕ условия: выключатель пути включён, у студента есть согласие пути, а при LLM_BRIDGE_CONSENT=1 — ещё и действующее
        согласие моста (agent/bridge: запись с текущей версией текста, не отозвана). У агента (path 'agent') согласие пути И ЕСТЬ согласие моста.
          path 'agent' — выключатель AGENT_FOREIGN (runtime/foreign.cfgOf); при LLM_DOMESTIC=1 — ещё и FOREIGN_AI=on;
          прочие пути (rk3, tutor, mm, eyes) — FOREIGN_AI=on (как tutor/llm.pxKey).
     2. Выход — http(base, {domestic}) оборачивает fetch клиента модели. Запрос к зарубежному хосту проходит, только если код выполняется
        внутри within(true, fn) — его ставит путь, получивший foreignAllowed → true. Нет контекста — запрос не уходит (ошибка code
        'foreign_blocked', status 451), сеть не трогается. Так забытый путь закрыт по умолчанию.
        Через http(...) ходят все клиенты моделей: tutor/llm.chat и chatStream (ProxyAPI и Яндекс — наставники РК3 и ДЗ, чат mm,
        Haiku агента через runtime/foreign), eyes.ask (сканер), models рантайма агента (Яндекс), lib/gigachat.js (GigaChat).
   Зарубежным считается всё, что не российский адрес из списка DOMESTIC (Yandex Cloud, GigaChat) и не localhost: неизвестный хост закрыт.
   Счётчики stats() — для тестов и журнала. */
'use strict';
const {AsyncLocalStorage}=require('async_hooks');
const ALS=new AsyncLocalStorage();
const ON=/^(1|on|true|yes)$/i;
/* российские адреса моделей: Yandex AI Studio / Foundation Models, GigaChat (Сбер) */
const DOMESTIC=[/(^|\.)yandex\.net$/, /(^|\.)yandexcloud\.net$/, /(^|\.)yandex\.ru$/, /(^|\.)sberbank\.ru$/];
const LOCAL=/^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|::1)$/;
/* известные зарубежные адреса (для отчёта и тестов; закрыто и всё прочее неизвестное) */
const FOREIGN_KNOWN=['api.proxyapi.ru','openrouter.ai','api.anthropic.com','api.openai.com','generativelanguage.googleapis.com','api.mistral.ai','api.groq.com','api.deepseek.com'];

function hostOf(url){ try{ return new URL(String(url)).hostname.toLowerCase(); }catch(e){ return ''; } }
/* isForeign(url, extra?) — extra: доп. российские хосты (EYES_FOREIGN=0 у своего адреса сканера) */
function isForeign(url,extra){ const h=hostOf(url); if(!h) return true; if(LOCAL.test(h)) return false;
  if(DOMESTIC.some(r=>r.test(h))) return false; if((extra||[]).some(x=>String(x).toLowerCase()===h)) return false; return true; }

/* foreignAllowed({env, path, consent:{path, bridge}}) — решение по флагам и согласиям (без сети) */
function foreignAllowed(o){ o=o||{}; const env=o.env||{}, c=o.consent||{}, path=o.path||'';
  const on=path==='agent'?ON.test(String(env.AGENT_FOREIGN||''))&&(!ON.test(String(env.LLM_DOMESTIC||''))||env.FOREIGN_AI==='on'):env.FOREIGN_AI==='on';
  if(!on) return false;
  if(path==='agent') return c.bridge===true;   /* у агента согласие пути — согласие моста */
  if(c.path!==true) return false;
  if(ON.test(String(env.LLM_BRIDGE_CONSENT||''))&&c.bridge!==true) return false;
  return true; }
/* bridgeNeeded(env) — нужна ли проверка согласия моста на путях, кроме агента (чтобы не читать базу зря) */
const bridgeNeeded=env=>ON.test(String((env||{}).LLM_BRIDGE_CONSENT||''));
const domestic=env=>ON.test(String((env||{}).LLM_DOMESTIC||''))||ON.test(String((env||{}).RK3_DOMESTIC||''));

/* envOf(env) — нужная сторожу часть окружения (кладётся в конфигурацию пути: ключей в ней нет) */
const envOf=env=>{ env=env||{}; const o={}; ['FOREIGN_AI','AGENT_FOREIGN','LLM_BRIDGE_CONSENT','LLM_DOMESTIC','RK3_DOMESTIC'].forEach(k=>{ if(env[k]!=null) o[k]=String(env[k]); }); return o; };
/* bridge(store, sid) → bool: действующее согласие моста (ver = текущая версия текста, scope behavior, не отозвано); ошибка — «нет» */
async function bridge(store,sid){ if(!store||!sid) return false; try{ return await require('./agent/bridge').consented(store,String(sid)); }catch(e){ return false; } }

const S={blocked:0, passed:0, domestic:0, last:null};
/* within(ok, fn) — выполнить fn, разрешив (ok=true) или запретив зарубежные запросы во всём, что fn вызовет (и асинхронно тоже) */
function within(ok,fn){ return ALS.run({foreign:ok===true},fn); }
const allowedNow=()=>{ const s=ALS.getStore(); return !!(s&&s.foreign===true); };
/* http(base, {domestic:[хосты]}) → fetch-совместимая функция с проверкой на выходе */
function http(base,opt){ const b=base||((...a)=>fetch(...a)), extra=opt&&opt.domestic||[];
  if(b.__gated) return b;
  const g=function(url,init){ if(isForeign(url,extra)){ if(!allowedNow()){ S.blocked++; S.last=hostOf(url);
        const e=new Error('Зарубежная модель недоступна: нет согласия студента или выключено.'); e.code='foreign_blocked'; e.status=451; e.name='ForeignBlocked';
        return Promise.reject(e); }
      S.passed++; }
    else S.domestic++;
    return b(url,init); };
  g.__gated=true; return g; }
function stats(){ return Object.assign({},S); }
function reset(){ S.blocked=0; S.passed=0; S.domestic=0; S.last=null; }

module.exports={envOf, foreignAllowed, bridgeNeeded, domestic, bridge, within, allowedNow, http, isForeign, hostOf, stats, reset, DOMESTIC, FOREIGN_KNOWN};
