/* Мармелад — один персонаж и ОДИН вход для студента: POST /api/marmelad (docs/agent/SYSTEM-CARD.md, docs/agent/OVERSIGHT.md).
   Тело — то же, что у прежних входов, плюс about — где спрашивают (необязательно: без него угадывается по полям):
     about 'rk3' | 'rk2' — задача подготовки к РК3 / РК2 {id, seed, k, mode, ticket?, rk2?, q, hist, consent, stream}
         лестница: kfacts (сверка с ядром) → разбор РК3 (localAnswer) → агент без модели (lib/marmelad-rules.js) → модель (rk3/tutor.js)
     about 'dz'     — вариант ДЗ {dz, n, text, step, mode, photo?, ref?} — агент с инструментами на чертеже (lib/tutor), только вошедшим
     about 'sheet'  — фото листа ДЗ {dz, n, photo, ref} — проверка листа (lib/mm sheet), только вошедшим
     about 'agent'  — шторка у задачи {task, k, mode, text | act | offer | topic | pick} — агент (lib/agent/route, AGENT_V2; без флага — 404, как раньше)
     about 'free' | 'lk' — свободный вопрос с любой страницы и из кабинета {q, where, page, ctx:[{id}], hist, consent, stream} — lib/mm (модель с фильтром честности)
   Одна память диалога: окно Мармелада ведёт одну историю hist [{q, a}] (последние 4 хода) и шлёт её с каждым вопросом, в каком бы месте он ни был;
     маршрутизатор раскладывает её по ступеням (РК3 — hist, свободный вопрос — hist и prev = последний ход); у ДЗ и шторки своя серверная память хода.
   Одни стражи: режим РК (lib/teacher, AI_ROUTES — и этот вход, и прежние), «не выдать ответ» (ступени РК3: guardLocal / vetHidden / vetRung;
     агент: ladder.guard; модель: фильтр честности), лимиты и согласие — у ступени. Метрики: бандит стиля (agent/learn/live.js), журнал наставника,
     выключатель вреда и журнал исходов (/api/agent/ev, /api/agent/out) считаются в тех же ступенях — маршрутизатор их не трогает.
   POST /api/marmelad/rate {about, lid | id | decision_id, good} — 👍/👎 ответу (той ступени, что отвечала).
   Совместимость: прежние POST /api/rk3/ask, /api/tutor/chat, /api/mm/ask, /api/mm/sheet, /api/agent/turn, /api/agent/ask (и их /rate) остаются —
     обёртки над тем же маршрутизатором с заранее известным about: старые вкладки и кэш браузера не ломаются. */
'use strict';
const TK=require('../../new/mm/talk.js'), {readQ}=require('./mm');
const ABOUT=['rk3','rk2','dz','sheet','agent','free','lk'];
const SRV={rk3:'POST /api/rk3/ask', rk2:'POST /api/rk3/ask', free:'POST /api/mm/ask', lk:'POST /api/mm/ask',
  dz:'POST /api/tutor/chat', sheet:'POST /api/mm/sheet', agent:'POST /api/agent/turn'};
const RATE={rk3:'POST /api/rk3/ask/rate', rk2:'POST /api/rk3/ask/rate', free:'POST /api/mm/rate', lk:'POST /api/mm/rate', dz:'POST /api/tutor/rate', agent:'POST /api/agent/rate'};
const OLD={'POST /api/rk3/ask':'rk3', 'POST /api/mm/ask':'free', 'POST /api/tutor/chat':'dz', 'POST /api/mm/sheet':'sheet', 'POST /api/agent/turn':'agent', 'POST /api/agent/ask':'agent'};
const OLD_RATE={'POST /api/rk3/ask/rate':'rk3', 'POST /api/mm/rate':'free', 'POST /api/tutor/rate':'dz', 'POST /api/agent/rate':'agent'};
const BODY_MAX=3.6*1024*1024;

/* где спрашивают: явное about или по полям прежних входов */
function aboutOf(b){ const a=String(b&&b.about||'').toLowerCase(); if(ABOUT.includes(a)) return a;
  if(!b||typeof b!=='object') return 'free';
  if(b.task&&typeof b.task==='object') return 'agent';
  if(b.rk2!=null) return 'rk2';
  if(b.ticket||b.id!=null&&b.seed!=null) return 'rk3';
  if(b.dz!=null&&b.n!=null) return b.photo&&!b.text?'sheet':'dz';
  return 'free'; }
/* ═══ разговор в ступенях РК3/РК2 (язык реплик — new/mm/talk.js) ═══
   «Объясни нормально», «бля не вкурил» — реплика о прошлом ответе: ступень получает просьбу, которую понимает, каждый раз следующую:
   проще → почему так → что делать → где ошибаются («решаю сам» — «не понял»: своя лестница подсказок ступени); слова студента — в raw, для журнала.
   Ответ совпал с прошлым — ещё одна попытка другим способом, иначе честный вопрос; того же текста подряд нет. */
const RKASK=['не понял','почему так?','что делать на этом шаге?','где тут ошибаются?'];
const STUCK='Так я уже объяснял — повторять не буду. Напиши, на каком месте теряется мысль: какая точка, линия или слово непонятны? Начнём с него.', STUCK2='Давай по одному: назови точку или линию этого шага, про которую не понятно, откуда она взялась.';
const meta=q=>{ const r=readQ(q); return r.act&&!r.subj.length&&r.act!=='ack'&&(!r.soft||r.bare)?r:null; };
const tail=h=>{ let n=0; for(let i=h.length-1;i>=0&&meta(h[i].q);i--) n++; return n; };
function rkTalk(o){ const h=o.hist||[], m=meta(o.q); if(!m||!/^(dont_get|simpler|other)$/.test(m.act)) return o; return Object.assign({},o,{raw:o.q,q:RKASK[o.mode==='watch'?tail(h)%RKASK.length:0]}); }
/* run(тело, запрос) → ответ ступени; порция потока, равная прошлому ответу, студенту не уходит */
async function noRepeat(o,req,run){ const last=(o.hist||[]).slice(-1)[0], live=typeof req.sse==='function'; if(!last||!last.a||!o.q) return run(o,req);
  const part=r=>{ try{ const t=String(r&&r.body||''); if(/^event:/m.test(t)){ const d=t.split('\n\n').map(x=>/^event: done\ndata: ([\s\S]*)$/.exec(x)).filter(Boolean).pop(); return d?JSON.parse(d[1]):null; } return JSON.parse(t); }catch(e){ return null; } };
  const held=()=>{ let st=0; const Q=Object.assign({},req); if(live) Q.sse=ch=>{ if(!st){ const m=/^event: (delta|done)\ndata: ([\s\S]*?)\n\n$/.exec(ch); if(m){ let t=''; try{ const j=JSON.parse(m[2]); t=j.t||j.answer||''; }catch(e){} st=TK.same(t,last.a)?2:1; } } if(st!==2) req.sse(ch); }; return Q; };
  const r=await run(o,held()), j=part(r); if(!j||!j.answer||!TK.same(j.answer,last.a)) return r;
  const n=tail(o.hist||[]); for(let i=1;i<=2;i++){ let r2=null; try{ r2=await run(Object.assign({},o,{raw:o.raw||o.q,q:RKASK[(n+i)%RKASK.length]}),held()); }catch(e){ break; } const j2=part(r2); if(j2&&j2.answer&&!TK.same(j2.answer,last.a)) return r2; }
  const z=Object.assign({},j,{answer:TK.same(STUCK,last.a)?STUCK2:STUCK,actions:[],repeat:true}); if(!/^event:/m.test(String(r.body||''))) return Object.assign({},r,{body:JSON.stringify(z)});
  const ev=[['delta',{t:z.answer}],['done',z]].map(x=>'event: '+x[0]+'\ndata: '+JSON.stringify(x[1])+'\n\n'); if(live) ev.forEach(x=>req.sse(x)); return Object.assign({},r,{body:ev.join('')}); }
/* одна память диалога: hist [{q, a}] → формат ступени (РК3 — hist как есть, свободный вопрос — prev) */
function shape(b,about){ const o=Object.assign({},b); delete o.about;
  const h=Array.isArray(b.hist)?b.hist.filter(x=>x&&typeof x==='object'&&x.q&&x.a).slice(-4).map(x=>({q:String(x.q).slice(0,600), a:String(x.a).slice(0,900)})):[];
  if(about==='free'||about==='lk'){ if(!o.prev&&h.length) o.prev=h[h.length-1]; if(!o.q&&typeof o.text==='string') o.q=o.text; if(h.length) o.hist=h; else delete o.hist; }   /* история целиком: тема разговора — не всегда последний ход */
  else if(about==='rk3'||about==='rk2'){ o.hist=h; if(!o.q&&typeof o.text==='string') o.q=o.text; }
  else delete o.hist;
  return o; }

/* register(R, A, {body, fail, authed}) — вызывается после всех ступеней (rk3, mm, tutor, agent) и до обёртки режима РК (lib/teacher).
   authed(req) → S: сессия, как у входов «только вошедшим» в lib/app.js (401 без входа, CSRF для cookie, общий лимит api). */
function register(R,A,deps){ const {body,fail,authed}=deps;
  const inner={}, rate={};
  for(const k of Object.keys(OLD)) inner[k]={r:R[k]||null, a:A[k]||null};
  for(const k of Object.keys(OLD_RATE)) rate[k]={r:R[k]||null, a:A[k]||null};
  const call=async(h,req)=>{ if(h&&h.r) return h.r(req); if(h&&h.a){ const S=await authed(req); return h.a(req,S); } fail(404,'Нет такого запроса.'); };
  const withBody=(req,b)=>Object.assign({},req,{body:JSON.stringify(b)});
  /* единый вход: about → ступень; тело приводится к формату ступени (одна память диалога) */
  async function ask(req){ const b=body(req,BODY_MAX)||{}, about=aboutOf(b), key=SRV[about];
    const o=shape(b,about), rk=about==='rk3'||about==='rk2', run=(x,q)=>call(inner[key],withBody(q,x)), r=rk?await noRepeat(rkTalk(o),req,run):await run(o,req);
    if(r&&typeof r==='object'&&r.statusCode) r.headers=Object.assign({},r.headers||{},{'X-Marmelad':about});
    return r; }
  async function rateIt(req){ const b=body(req)||{}, about=ABOUT.includes(String(b.about))?String(b.about):b.decision_id?'agent':b.lid?'rk3':'free', key=RATE[about];
    const o=Object.assign({},b); delete o.about; return call(rate[key],withBody(req,o)); }
  R['POST /api/marmelad']=ask;
  R['POST /api/marmelad/rate']=rateIt;
  /* прежние входы — обёртки над тем же маршрутизатором (только если ступень зарегистрирована: без AGENT_V2 /api/agent/* нет, как раньше) */
  /* тело не перекладывается: прежний клиент шлёт ровно то, что ждёт ступень */
  for(const k of Object.keys(OLD)){ const h=inner[k]; if(!h.r&&!h.a) continue; delete A[k]; R[k]=req=>call(h,req); }
  for(const k of Object.keys(OLD_RATE)){ const h=rate[k]; if(!h.r&&!h.a) continue; delete A[k]; R[k]=req=>call(h,req); }
  return {aboutOf, shape}; }
module.exports={register, aboutOf, shape, rkTalk, noRepeat, ABOUT, SRV, OLD};
