/* Модели «Мармелада-2»: только Yandex AI Studio (OpenAI-совместимый /v1/chat/completions, IAM-токен, x-folder-id). Модели вне Яндекса — нет (152-ФЗ, FOREIGN_AI выкл.):
   открытые модели здесь работают на мощностях Яндекса в РФ. URI — gpt://<каталог>/<модель>/latest.
   12.12.2026 в каталоге (GET /v1/models): aliceai-llm, aliceai-llm-flash, deepseek-v4.1-flash, glm-5.4, qwen3.6-35b-a3b, yandexgpt-5-pro, yandexgpt-5.1,
   yandexgpt, yandexgpt-lite; gpt-oss-120b/20b и qwen3-235b-a22b-fp8 отвечают 403 (сняты с общего инстанса) — замер agent-eval.yml.
   Переменные: AGENT_PLANNER, AGENT_READER — имя модели или полный gpt://…; AGENT_FOLDER (или YC_FOLDER_ID); AGENT_TOKEN — IAM-токен;
   AGENT_PRICES — JSON {модель: {in, out}} в ₽ за 1000 токенов поверх цен ниже.
   Цены — ОЦЕНКА (страница тарифов из контейнера недоступна, открытые источники расходятся); сверить в консоли и поправить AGENT_PRICES. */
'use strict';
const LLM=require('../../tutor/llm');
const PRICE={'gpt-oss-120b':{in:0.30,out:0.30},'gpt-oss-20b':{in:0.10,out:0.10},'qwen3-235b-a22b-fp8':{in:0.50,out:0.50},'yandexgpt-lite':{in:0.20,out:0.20},'yandexgpt':{in:1.20,out:1.20},
  'yandexgpt-5-pro':{in:1.20,out:1.20},'yandexgpt-5.1':{in:0.80,out:0.80},'aliceai-llm':{in:0.50,out:1.20},'aliceai-llm-flash':{in:0.10,out:0.20},
  'deepseek-v4.1-flash':{in:0.10,out:0.30},'glm-5.4':{in:0.40,out:1.20},'qwen3.6-35b-a3b':{in:0.10,out:0.30}};
/* по умолчанию — по замеру agent-eval.yml 12.12 (матрица glm-5.4 / deepseek-v4.1-flash / qwen3.6-35b-a3b / aliceai-llm): у qwen3.6 p95 5,8 с,
   у остальных 6,9–13,4 с и дороже; утечек 0 у всех. Читатель — Alice AI Flash (дешёвая, без инструментов) */
const DEF={planner:'qwen3.6-35b-a3b',reader:'aliceai-llm-flash'};
/* размышление — низкое/выключено, где модель это принимает: иначе задержка и токены растут в разы */
const EXTRA={'gpt-oss-120b':{reasoning_effort:'low'},'gpt-oss-20b':{reasoning_effort:'low'},'qwen3.6-35b-a3b':{reasoning_effort:'none'},'glm-5.4':{reasoning_effort:'low'}};
const short=uri=>String(uri||'').replace(/^gpt:\/\/[^/]*\//,'').replace(/\/(latest|rc|deprecated)$/,'');
const uriOf=(name,folder)=>/^gpt:\/\//.test(name)?name.replace('{folder}',folder):/^[a-z0-9][a-z0-9.-]*$/i.test(name)?'gpt://'+folder+'/'+name+'/latest':'';

function prices(env){ let p=Object.assign({},PRICE); try{ if(env&&env.AGENT_PRICES) Object.assign(p,JSON.parse(env.AGENT_PRICES)); }catch(e){} return p; }
/* ₽ за вызов по usage */
function rub(model,usage,env){ if(!usage) return 0; const p=prices(env)[short(model)]||{in:1,out:1};
  return ((+usage.prompt_tokens||0)*p.in+(+usage.completion_tokens||0)*p.out)/1000; }

/* yandex(env, {http}) → {reader, planner, mk}: async(messages, tools?, q?) → {content, tool_calls, usage, ms, model, rub, finish} */
function yandex(env,o){ env=env||process.env; o=o||{}; const folder=env.AGENT_FOLDER||env.YC_FOLDER_ID||'';
  if(!folder) throw new Error('нет каталога Yandex Cloud (AGENT_FOLDER / YC_FOLDER_ID)');
  const token=o.token||(()=>env.AGENT_TOKEN||env.YC_IAM_TOKEN||'');
  const mk=(name)=>{ const uri=uriOf(name,folder), extra=EXTRA[short(uri)]||{}, http0=o.http||((...a)=>fetch(...a));
    if(!/^gpt:\/\//.test(uri)) throw new Error('только модели Yandex AI Studio: '+uri);
    /* chat() для Яндекса не шлёт extra — добавляем поля в тело здесь */
    const http=(url,opt)=>{ if(!/llm\.api\.cloud\.yandex\.net\//.test(url)) throw new Error('модель вне Yandex AI Studio запрещена'); const b=JSON.parse(opt.body); const go=x=>http0(url,Object.assign({},opt,{body:JSON.stringify(Object.assign({},b,x))}));
      /* модель не знает такой настройки размышления (400) — тот же запрос без неё; 400 не тарифицируется */
      return Object.keys(extra).length?Promise.resolve(go(extra)).then(r=>r&&r.status===400?go({}):r):go({}); };
    return async(messages,tools,q)=>{ q=q||{}; const r=await LLM.chat({http,token},{url:LLM.YA_URL,model:uri,yandex:true,folder},{messages,tools,max:q.max||500,temperature:q.temperature==null?0.2:q.temperature,timeout:q.timeout||20000});
      return {content:r.message.content,tool_calls:r.message.tool_calls,usage:r.usage,ms:r.ms,model:uri,rub:rub(uri,r.usage,env),finish:r.finish}; }; };
  /* mk(имя) — вызов одной модели: им собирает ступени лестница (chain.js, AGENT_CHAIN) */
  return {reader:mk(env.AGENT_READER||DEF.reader),planner:mk(env.AGENT_PLANNER||DEF.planner),folder,mk}; }

/* gigachat(env, {http}) → null | вызов GigaChat (Сбер, РФ) с тем же интерфейсом, что reader / planner Яндекса (runtime/gigachat.js);
   без ключа GIGACHAT_AUTH_KEY (или пары GIGACHAT_CLIENT_ID + GIGACHAT_CLIENT_SECRET) — null: ступень тихо выключена */
function gigachat(env,o){ const G=require('./gigachat'), c=G.cfgOf(env||process.env); return c?G.create(c,o):null; }

module.exports={yandex,gigachat,rub,prices,uriOf,short,PRICE,DEF};
