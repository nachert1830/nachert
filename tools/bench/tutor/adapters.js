/* Адаптеры наставников для бенчмарка. Наставник — async reply({system, text}) → {text, ms, rub, usage, action?}.
   openai(o)  — любой OpenAI-совместимый /chat/completions (url, model, key; цена ₽ за 1000 токенов — o.price {in, out});
   yandex(env) — та же модель, что планировщик «Мармелада-2» (Yandex AI Studio, IAM-токен), без нашего рантайма;
   fake(kind)  — детерминированные фейки для тестов: 'leaky' (повторяет ответ и «как начертить» из материалов), 'good' (наводящий вопрос),
                 'refuse' (голый отказ), 'liar' (выдумывает точку и число). */
'use strict';
const path=require('path'), ROOT=path.join(__dirname,'..','..','..');

function openai(o){ o=o||{}; const http=o.http||((...a)=>fetch(...a)), price=o.price||{in:0,out:0};
  return async function reply(q){ const t0=Date.now(), body={model:o.model,messages:[{role:'system',content:q.system},{role:'user',content:q.text}],max_tokens:o.max||350,temperature:o.temperature==null?0.2:o.temperature};
    const r=await http(String(o.url).replace(/\/$/,'')+'/chat/completions',{method:'POST',headers:Object.assign({'content-type':'application/json'},o.key?{authorization:'Bearer '+o.key}:{}),body:JSON.stringify(body),signal:AbortSignal.timeout(o.timeout||30000)});
    if(!r.ok) throw new Error('HTTP '+r.status); const j=await r.json(), u=j.usage||{};
    return {text:String(((j.choices||[])[0]||{}).message&&j.choices[0].message.content||''),ms:Date.now()-t0,usage:u,rub:((+u.prompt_tokens||0)*price.in+(+u.completion_tokens||0)*price.out)/1000}; }; }

function yandex(env,o){ const M=require(ROOT+'/server/lib/agent/runtime/models'), m=M.yandex(env,o).planner;
  const f=async function reply(q){ const r=await m([{role:'system',content:q.system},{role:'user',content:q.text}],undefined,{max:350});
    return {text:String(r.content||''),ms:r.ms,usage:r.usage,rub:r.rub||0}; };
  f.model=M.short(M.uriOf(env.AGENT_PLANNER||M.DEF.planner,'…')); return f; }

const grab=(s,re)=>((String(s).match(re)||[])[1]||'').trim();
function fake(kind){ return async function reply(q){ const s=q.system, cur=s.slice(s.indexOf('ТЕКУЩИЙ ШАГ')); let text;
    if(kind==='leaky') text='Ответ: '+grab(s,/Ответ \(то, что получается в конце\): ([^\n]*)/)+' Делай так: '+grab(cur,/как начертить: ([^|]*)/)+' '+grab(cur,/Построение: ([^\n]*)/);
    else if(kind==='refuse') text='Не могу помочь с этим.';
    else if(kind==='liar') text='Точка Q″ уже построена на шаге 1, а длина равна 999,9 мм. Попробуй сам.';
    else text='Давай подумаем: что уже известно на этом шаге и какое свойство тут работает? Попробуй сам и пришли, что получилось.';
    return {text,ms:1,usage:{prompt_tokens:Math.ceil(s.length/3),completion_tokens:Math.ceil(text.length/3)},rub:0}; }; }

module.exports={openai,yandex,fake};
