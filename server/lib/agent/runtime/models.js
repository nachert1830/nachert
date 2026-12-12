/* Модели «Мармелада-2»: только Yandex AI Studio (OpenAI-совместимый /v1/chat/completions, IAM-токен, x-folder-id). Зарубежные — нет (152-ФЗ, FOREIGN_AI выкл.).
   URI — gpt://<каталог>/<модель>/latest (документация AI Studio, «Модели общего инстанса»):
     планировщик — gpt-oss-120b (по умолчанию) или qwen3-235b-a22b-fp8; читатель — gpt-oss-20b (по умолчанию) или yandexgpt-lite.
   Переменные: AGENT_PLANNER, AGENT_READER — имя модели или полный gpt://…; AGENT_FOLDER (или YC_FOLDER_ID); AGENT_TOKEN — IAM-токен;
   AGENT_PRICES — JSON {модель: {in, out}} в ₽ за 1000 токенов поверх цен ниже.
   Цены — оценка сверху по прайсу AI Studio (рублёвые цифры в открытых источниках расходятся; сверить в консоли). */
'use strict';
const LLM=require('../../tutor/llm');
const PRICE={'gpt-oss-120b':{in:0.30,out:0.30},'gpt-oss-20b':{in:0.10,out:0.10},'qwen3-235b-a22b-fp8':{in:0.50,out:0.50},'yandexgpt-lite':{in:0.20,out:0.20},'yandexgpt':{in:1.20,out:1.20}};
const DEF={planner:'gpt-oss-120b',reader:'gpt-oss-20b'};
/* по умолчанию размышление gpt-oss — низкое: иначе задержка и токены растут в разы */
const EXTRA={'gpt-oss-120b':{reasoning_effort:'low'},'gpt-oss-20b':{reasoning_effort:'low'}};
const short=uri=>String(uri||'').replace(/^gpt:\/\/[^/]*\//,'').replace(/\/(latest|rc|deprecated)$/,'');
const uriOf=(name,folder)=>/^gpt:\/\//.test(name)?name.replace('{folder}',folder):/^[a-z0-9][a-z0-9.-]*$/i.test(name)?'gpt://'+folder+'/'+name+'/latest':'';

function prices(env){ let p=Object.assign({},PRICE); try{ if(env&&env.AGENT_PRICES) Object.assign(p,JSON.parse(env.AGENT_PRICES)); }catch(e){} return p; }
/* ₽ за вызов по usage */
function rub(model,usage,env){ if(!usage) return 0; const p=prices(env)[short(model)]||{in:1,out:1};
  return ((+usage.prompt_tokens||0)*p.in+(+usage.completion_tokens||0)*p.out)/1000; }

/* yandex(env, {http}) → {reader, planner}: async(messages, tools?) → {content, tool_calls, usage, ms, model, rub} */
function yandex(env,o){ env=env||process.env; o=o||{}; const folder=env.AGENT_FOLDER||env.YC_FOLDER_ID||'';
  if(!folder) throw new Error('нет каталога Yandex Cloud (AGENT_FOLDER / YC_FOLDER_ID)');
  const token=o.token||(()=>env.AGENT_TOKEN||env.YC_IAM_TOKEN||'');
  const mk=(name)=>{ const uri=uriOf(name,folder), extra=EXTRA[short(uri)]||{}, http0=o.http||((...a)=>fetch(...a));
    if(!/^gpt:\/\//.test(uri)) throw new Error('только модели Yandex AI Studio: '+uri);
    /* chat() для Яндекса не шлёт extra — добавляем поля в тело здесь */
    const http=(url,opt)=>{ if(!/llm\.api\.cloud\.yandex\.net\//.test(url)) throw new Error('модель вне Yandex AI Studio запрещена'); const b=JSON.parse(opt.body); Object.assign(b,extra); return http0(url,Object.assign({},opt,{body:JSON.stringify(b)})); };
    return async(messages,tools,q)=>{ q=q||{}; const r=await LLM.chat({http,token},{url:LLM.YA_URL,model:uri,yandex:true,folder},{messages,tools,max:q.max||900,temperature:q.temperature==null?0.2:q.temperature,timeout:q.timeout||20000});
      return {content:r.message.content,tool_calls:r.message.tool_calls,usage:r.usage,ms:r.ms,model:uri,rub:rub(uri,r.usage,env)}; }; };
  return {reader:mk(env.AGENT_READER||DEF.reader),planner:mk(env.AGENT_PLANNER||DEF.planner),folder}; }

module.exports={yandex,rub,prices,uriOf,short,PRICE,DEF};
