/* Наставник: вызовы моделей. ProxyAPI — OpenAI-совместимый /chat/completions (инструменты — tools / tool_calls);
   российская модель — Yandex AI Studio (тот же формат, IAM-токен функции, без инструментов).
   Цена — по usage ответа: $ за млн токенов (прайс Anthropic) × курс ProxyAPI (TUTOR_RATE, по умолчанию 110 ₽). */
'use strict';
const GATE=require('../llm-gate');   /* единый выход к моделям: зарубежный адрес — только внутри GATE.within(true) */
const PX_URL='https://api.proxyapi.ru/v1/chat/completions', YA_URL='https://llm.api.cloud.yandex.net/v1/chat/completions';
const PRICES={'anthropic/claude-sonnet-5-5':{in:2,out:10,cache:0.10},'anthropic/claude-haiku-5-5':{in:0.10,out:0.50,cache:0.01},
  'anthropic/claude-opus-5-5':{in:4,out:20,cache:0.20}};
/* имя Claude для ProxyAPI — версия через дефис (anthropic/claude-sonnet-5-5), как в server/lib/eyes.js */
const pxModel=m=>/^anthropic\/claude-/.test(m||'')?m.replace(/(\d)\.(\d)/g,'$1-$2'):m;

/* кэш промпта Anthropic (cache_control у системных частей) — если ProxyAPI его не примет (400), повторяем без кэша и больше не шлём */
let NO_CACHE=false;
const cacheParts=(msgs,split)=>msgs.map((m,i)=>{ if(i!==0||m.role!=='system'||typeof m.content!=='string') return m; const a=m.content.slice(0,split), b=m.content.slice(split);
  const parts=[{type:'text',text:a,cache_control:{type:'ephemeral'}}]; if(b.trim()) parts.push({type:'text',text:b,cache_control:{type:'ephemeral'}}); return {role:'system',content:parts}; });

class ModelError extends Error{ constructor(msg,status,upstream){ super(msg); this.status=status||502; this.upstream=upstream||0; } }

/* копейки за вызов */
/* копейки за вызов: если ProxyAPI прислал фактическую цену (usage.cost_rub) — берём её, иначе считаем по прайсу */
function kopecks(model,usage,rate){ if(!usage) return 0; if(usage.cost_rub!=null&&isFinite(+usage.cost_rub)) return Math.round(+usage.cost_rub*100); const p=PRICES[model]||(/yandex|gpt:\/\//.test(model)?{in:0.6,out:0.6,cache:0.6}:{in:2,out:10,cache:0.1});
  const inTok=+usage.prompt_tokens||0, outTok=+usage.completion_tokens||0;
  const cached=+((usage.prompt_tokens_details&&usage.prompt_tokens_details.cached_tokens)||usage.cache_read_input_tokens||0);
  const usd=((inTok-cached)*p.in+cached*p.cache+outTok*p.out)/1e6; return Math.ceil(usd*(rate||110)*100); }

/* chat(o, m, q): o={http, key, token()}; m={url, model, yandex, folder}; q={messages, tools, max, timeout, temperature}
   → {message:{content, tool_calls}, usage, ms, finish} */
async function chat(o,m,q){ const http=GATE.http(o.http), yandex=!!m.yandex;
  const key=yandex?(o.token&&o.token()):o.key; if(!key) throw new ModelError('Модель не настроена: нет ключа.',503);
  const cache=!!q.cache&&!yandex&&!NO_CACHE&&/^anthropic\//.test(m.model||'');
  const body={model:yandex?m.model:pxModel(m.model),messages:cache?cacheParts(q.messages,q.cacheSplit||0):q.messages,temperature:q.temperature==null?0.3:q.temperature};
  if(yandex) body.max_tokens=q.max||1200; else body.max_completion_tokens=q.max||1200;
  /* q.effort — глубина размышления модели (low | medium | high); без него — как решит модель */
  if(q.effort&&!yandex) body.reasoning_effort=q.effort;
  /* q.extra — дополнительные поля запроса как есть (наставник РК3: выключить размышление лёгкой модели) */
  if(q.extra&&!yandex) Object.assign(body,q.extra);
  if(q.tools&&q.tools.length){ body.tools=q.tools; body.tool_choice=q.toolChoice||'auto'; }
  const headers={'content-type':'application/json',authorization:'Bearer '+key}; if(yandex&&m.folder) headers['x-folder-id']=m.folder;
  const t0=Date.now(); let r;
  try{ r=await http(m.url||(yandex?YA_URL:PX_URL),{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(Math.max(3000,q.timeout||25000))}); }
  catch(e){ if(e&&e.code==='foreign_blocked') throw new ModelError(e.message,451); throw new ModelError('Модель не ответила вовремя'+(e&&e.name==='TimeoutError'?'':': '+String(e&&e.message||e).slice(0,120)),504); }
  const t=await r.text(); let j=null; try{ j=JSON.parse(t); }catch(e){}
  if(!r.ok&&cache&&r.status===400){ NO_CACHE=true; return chat(o,m,Object.assign({},q,{cache:false})); }
  if(!r.ok){ const why=j&&(j.error?j.error.message||j.error:j.detail||j.message);
    throw new ModelError('Модель '+body.model+' ответила '+r.status+(why?': '+String(typeof why==='string'?why:JSON.stringify(why)).slice(0,200):''),r.status===402?402:502,r.status); }
  const c=j&&j.choices&&j.choices[0]||{}, msg=c.message||{}, raw=msg.content;
  const content=(typeof raw==='string'?raw:Array.isArray(raw)?raw.map(p=>p&&p.text||'').join(''):'').replace(/<think>[\s\S]*?(<\/think>|$)/g,'').trim();
  const calls=(Array.isArray(msg.tool_calls)?msg.tool_calls:[]).filter(x=>x&&x.function&&x.function.name);
  return {message:{content,tool_calls:calls},usage:j&&j.usage||null,ms:Date.now()-t0,finish:c.finish_reason||null,model:body.model}; }

/* chatStream(o, m, q, onText): тот же вызов, но потоком (stream: true, SSE ProxyAPI / OpenAI-совместимый). onText(весь текст на сейчас)
   вызывается по мере генерации. Сервер без потока (обычный JSON) тоже понимается — один кусок. Таймаут обрывает ожидание:
   если что-то уже пришло — возвращается то, что есть (finish: 'timeout'), иначе ошибка 504.
   usage в потоке может не прийти — тогда токены оцениваются по длине (≈ 3 символа на токен), чтобы бюджет дня считался. */
async function chatStream(o,m,q,onText){ const http=GATE.http(o.http), key=o.key; if(!key) throw new ModelError('Модель не настроена: нет ключа.',503);
  const cache=!!q.cache&&!NO_CACHE&&/^anthropic\//.test(m.model||'');
  const body={model:pxModel(m.model),messages:cache?cacheParts(q.messages,q.cacheSplit||0):q.messages,temperature:q.temperature==null?0.3:q.temperature,max_completion_tokens:q.max||1200,stream:true};
  if(q.effort) body.reasoning_effort=q.effort; if(q.extra) Object.assign(body,q.extra);
  const headers={'content-type':'application/json',authorization:'Bearer '+key,accept:'text/event-stream'}, t0=Date.now();
  const ctl=new AbortController(), tm=setTimeout(()=>ctl.abort(),Math.max(3000,q.timeout||25000)); let r, acc='', usage=null, finish=null, late=false;
  const est=()=>({prompt_tokens:Math.ceil(JSON.stringify(q.messages).length/3),completion_tokens:Math.ceil(acc.length/3),estimated:true});
  const piece=t=>{ if(!t) return; acc+=t; try{ onText&&onText(acc); }catch(e){} };
  const line=l=>{ l=l.trim(); if(!l.startsWith('data:')) return; const d=l.slice(5).trim(); if(!d||d==='[DONE]') return; let j=null; try{ j=JSON.parse(d); }catch(e){ return; }
    const c=j.choices&&j.choices[0]||{}; piece(c.delta&&typeof c.delta.content==='string'?c.delta.content:c.message&&typeof c.message.content==='string'?c.message.content:''); if(c.finish_reason) finish=c.finish_reason; if(j.usage) usage=j.usage; };
  try{ r=await http(m.url||PX_URL,{method:'POST',headers,body:JSON.stringify(body),signal:ctl.signal});
    if(!r.ok&&cache&&r.status===400){ clearTimeout(tm); NO_CACHE=true; return chatStream(o,m,Object.assign({},q,{cache:false}),onText); }
    if(!r.ok){ const t=await r.text(); let j=null; try{ j=JSON.parse(t); }catch(e){} const why=j&&(j.error?j.error.message||j.error:j.detail||j.message);
      throw new ModelError('Модель '+body.model+' ответила '+r.status+(why?': '+String(typeof why==='string'?why:JSON.stringify(why)).slice(0,200):''),r.status===402?402:502,r.status); }
    const ct=String(r.headers&&r.headers.get&&r.headers.get('content-type')||'');
    if(r.body&&typeof r.body.getReader==='function'&&/event-stream/.test(ct)){ const rd=r.body.getReader(), dec=new TextDecoder(); let buf='';
      for(;;){ const x=await rd.read(); if(x.done) break; buf+=dec.decode(x.value,{stream:true}); let i; while((i=buf.indexOf('\n'))>=0){ line(buf.slice(0,i)); buf=buf.slice(i+1); } } if(buf) line(buf); }
    else { const t=await r.text(); if(/^\s*data:/m.test(t)&&!/^\s*\{/.test(t)) t.split('\n').forEach(line);
      else { let j=null; try{ j=JSON.parse(t); }catch(e){} const c=j&&j.choices&&j.choices[0]||{}, raw=c.message&&c.message.content; piece(typeof raw==='string'?raw:Array.isArray(raw)?raw.map(p=>p&&p.text||'').join(''):''); usage=j&&j.usage||null; finish=c.finish_reason||null; } } }
  catch(e){ if(e instanceof ModelError) throw e; if(e&&e.code==='foreign_blocked') throw new ModelError(e.message,451); if(ctl.signal.aborted){ late=true; if(!acc) throw new ModelError('Модель не ответила вовремя',504); finish='timeout'; }
    else throw new ModelError('Модель не ответила: '+String(e&&e.message||e).slice(0,120),504); }
  finally{ clearTimeout(tm); }
  const content=acc.replace(/<think>[\s\S]*?(<\/think>|$)/g,'').trim();
  return {message:{content,tool_calls:[]},usage:usage||est(),ms:Date.now()-t0,finish:late?'timeout':finish,model:body.model}; }

/* токены вызова для журнала: вход, выход, из кэша */
function tokens(usage){ if(!usage) return {in:0,out:0,cached:0}; return {in:+usage.prompt_tokens||0,out:+usage.completion_tokens||0,
  cached:+((usage.prompt_tokens_details&&usage.prompt_tokens_details.cached_tokens)||usage.cache_read_input_tokens||0)}; }

/* 08.12, решение владельца: зарубежные модели (Claude через ProxyAPI) выключены — вопросы студентов за границу не уходят
   (без уведомления РКН о трансграничной передаче). Включить обратно — переменная FOREIGN_AI=on. */
const pxKey=env=>env&&env.FOREIGN_AI==='on'?(env.PROXYAPI_KEY||''):'';
module.exports={pxKey,chat,chatStream,kopecks,tokens,pxModel,ModelError,PX_URL,YA_URL,PRICES,_noCache:v=>{ if(v!=null) NO_CACHE=!!v; return NO_CACHE; }};
