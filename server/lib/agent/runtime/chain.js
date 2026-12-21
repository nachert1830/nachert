/* «Мармелад-2»: лестница моделей (антихрупкость). Флаг AGENT_CHAIN (по умолчанию выкл. — как раньше: одна модель на роль).
   Запрос роли идёт по ступеням: модель упала, молчит, вернула мусор или не прошла проверку — следующая ступень. Последняя ступень
   (шаблоны у планировщика, правила у читателя) — у вызывающего: лестница может только «стать проще», но не упасть.
     AGENT_PLANNER_CHAIN, AGENT_READER_CHAIN — имена через запятую (по умолчанию DEF ниже; «шаблоны» / «правила» в списке — не модели, пропускаются).
     На ступень: таймаут (планировщик 8 с, читатель 4 с; AGENT_PLANNER_MS / AGENT_READER_MS), 1 повтор только на 429 / 5xx / сеть.
     Выключатель на модель: AGENT_MODEL_FAILS ошибок подряд (5) или доля ошибок > 30 % за 5 мин (от 10 вызовов) → модель открыта на 2 мин,
       затем одна пробная заявка (half-open): успех — закрыт, ошибка — снова открыт. Считаются только сбои доступности и мусор
       (timeout, 5xx, 429, net, 4xx, bad_json, bad_out); «guard» — нет: провокация студента не должна выключать модель.
       Состояние — в памяти процесса + store (ag_ix 'mdl|модель'), чтобы холодный старт не начинал с мёртвой модели.
     Проверка ответа (q.check у вызова, без второй модели): вызывающий возвращает причину ('bad_json' | 'bad_out' | 'guard') или null.
       Пустой, обрезанный (finish = length) или не по-русски (если q.ru) — 'bad_out' здесь же. 'guard' — мягкий провал: не больше
       AGENT_GUARD_HOPS (1) переходов; если ниже никто не ответил — отдаётся первый такой черновик (фильтры после модели его режут, как раньше).
     Бюджет: AGENT_RUB_DAY (700 ₽/сутки на всех — rubcap.RUB_DAY_DEF, одно значение с route.js), AGENT_RUB_USER (5 ₽/сутки на студента). От 80 % (AGENT_RUB_SOFT) любого из двух —
       ступени по возрастанию цены; от 100 % — ни одной модели (шаблоны / правила). Счёт — rub() из models.js, store.incr 'ratelimit'.
     Срок хода: AGENT_TURN_MS (12 с) на все вызовы хода; модель, упавшая в этом ходе, до конца хода не вызывается.
   Журнал хода (trace.ladder) — без текста студента: роль, какая ступень ответила, почему ушли с предыдущих, мс, ₽.
   create({env, mk: имя → async(messages, tools, q) → {content, tool_calls, usage, ms, model, rub, finish}, store?, now? (часы выключателя и бюджета), clock? (мс хода, по умолчанию Date.now), wait?})
     → {enabled, names:{planner, reader}, turn(sid) → {planner, reader, log(), budget}, state(model), _reset()} */
'use strict';
const M=require('./models');
const DEF=Object.freeze({planner:['qwen3.6-35b-a3b','deepseek-v4.1-flash','glm-5.4','yandexgpt-5.1'], reader:['aliceai-llm-flash','qwen3.6-35b-a3b','yandexgpt-lite']});
const TAIL=/^(шаблоны|templates|правила|rules|без модели|none)$/i;
const REASONS=Object.freeze(['timeout','5xx','429','net','4xx','bad_json','bad_out','guard','budget','open','deadline']);
const HEALTH=new Set(['timeout','5xx','429','net','4xx','bad_json','bad_out']);
const RETRY=new Set(['5xx','429','net']);
const SOFT=new Set(['guard']);
const on=v=>/^(1|on|true|yes)$/i.test(String(v==null?'':v).trim());
const num=(v,d)=>Number.isFinite(+v)&&String(v).trim()!==''?+v:d;
const DAYMS=864e5, UNIT=1e4;   /* бюджет в 1/10000 ₽: счётчик целый */

function names(env,role){ const raw=env['AGENT_'+role.toUpperCase()+'_CHAIN'], one=env['AGENT_'+role.toUpperCase()];
  let a=String(raw||'').split(',').map(s=>s.trim()).filter(Boolean); if(!a.length) a=DEF[role].slice();
  /* старая переменная одной модели (AGENT_PLANNER / AGENT_READER) — первая ступень, если её нет в списке */
  if(!raw&&one&&!a.includes(String(one).trim())) a.unshift(String(one).trim());
  a=a.filter(n=>!TAIL.test(n)); return a.filter((n,i)=>a.indexOf(n)===i); }

/* причина сбоя по исключению: ModelError (tutor/llm.js) несёт upstream-статус; таймаут лестницы — code 'timeout' */
function why(e){ if(!e) return 'net'; if(e.code==='timeout') return 'timeout'; const u=+e.upstream||0;
  if(u===429) return '429'; if(u>=500) return '5xx'; if(u>=400) return '4xx';
  if(+e.status===504) return /вовремя|timeout/i.test(String(e.message||''))?'timeout':'net';
  if(+e.status===429) return '429'; if(+e.status>=500&&+e.status!==503) return '5xx'; return 'net'; }

/* ответ «по-русски»: доля кириллицы среди букв ≥ 50 % (JSON читателя этой проверки не проходит — у него своя) */
function russian(s){ const L=String(s||'').match(/\p{L}/gu)||[]; if(L.length<8) return true; const c=L.filter(x=>/[а-яё]/i.test(x)).length; return c/L.length>=0.5; }
function badOut(r,q){ const t=String(r&&r.content||'').trim(), calls=r&&r.tool_calls&&r.tool_calls.length;
  if(calls) return null; if(!t) return 'bad_out'; if(r.finish==='length') return 'bad_out'; if(q&&q.ru&&!russian(t)) return 'bad_out'; return null; }

function create(o){ o=o||{}; const env=o.env||process.env, now=o.now||Date.now, clk=o.clock||Date.now, store=o.store||null, wait=o.wait||(ms=>new Promise(r=>setTimeout(r,ms)));
  const P={fails:num(env.AGENT_MODEL_FAILS,5), rate:0.3, win:5*60e3, minWin:10, open:num(env.AGENT_MODEL_OPEN_MS,120e3),
    ms:{planner:num(env.AGENT_PLANNER_MS,8000), reader:num(env.AGENT_READER_MS,4000)}, turnMs:num(env.AGENT_TURN_MS,12000), hops:num(env.AGENT_GUARD_HOPS,1),
    day:num(env.AGENT_RUB_DAY,require('./rubcap').RUB_DAY_DEF), user:num(env.AGENT_RUB_USER,5), soft:num(env.AGENT_RUB_SOFT,0.8), backoff:num(env.AGENT_RETRY_MS,150)};
  const N={planner:names(env,'planner'), reader:names(env,'reader')};
  const fns={}; const fn=name=>fns[name]||(fns[name]=o.mk(name));
  const price=n=>{ const p=M.prices(env)[M.short(n)]||{in:1,out:1}; return p.in+p.out; };

  /* ---- выключатель на модель ---- */
  const B=new Map(); const st=m=>B.get(m)||(B.set(m,{state:'closed',until:0,fails:0,win:[],probe:false}),B.get(m));
  const key=m=>({h:'mdl|'+m, r:'0'});
  async function persist(m,x){ if(!store) return; try{ await store.put('ag_ix',Object.assign(key(m),{state:x.state==='closed'?'closed':'open',until:x.until,at:now()})); }catch(e){} }
  let synced=-Infinity;
  async function sync(){ const t=now(); if(!store||t-synced<30e3) return; synced=t;
    const all=[...new Set(N.planner.concat(N.reader))];
    await Promise.all(all.map(async m=>{ let r=null; try{ r=await store.get('ag_ix',key(m)); }catch(e){ return; }
      const x=st(m); if(r&&r.state==='open'&&r.until>t&&x.state==='closed'){ x.state='open'; x.until=r.until; } })); }
  /* можно ли звать модель сейчас: closed — да; open — нет до until; после until — одна пробная (half) */
  function allow(m){ const x=st(m), t=now(); if(x.state==='closed') return true;
    if(x.state==='open'&&t>=x.until){ x.state='half'; x.probe=false; }
    if(x.state==='half'&&!x.probe){ x.probe=true; return true; } return false; }
  function result(m,ok){ const x=st(m), t=now(); x.win.push({t,ok}); x.win=x.win.filter(w=>w.t>t-P.win);
    if(ok){ const was=x.state; x.fails=0; if(was!=='closed'){ x.state='closed'; x.probe=false; x.until=0; x.win=[{t,ok}]; persist(m,x); } return; }
    x.fails++; const bad=x.win.filter(w=>!w.ok).length;
    if(x.state==='half'||x.fails>=P.fails||(x.win.length>=P.minWin&&bad/x.win.length>P.rate)){ x.state='open'; x.until=t+P.open; x.probe=false; x.fails=0; persist(m,x); } }

  /* ---- бюджет ---- */
  /* сутки — по Москве, как у потолка ₽ (rubcap.js): раньше у лестницы сутки шли по UTC и счётчики сбрасывались в разное время (03:00 МСК против 00:00) */
  const dayOf=t=>new Date(t+3*3600e3).toISOString().slice(0,10).replace(/-/g,'');
  const kDay=t=>'agrub|'+dayOf(t), kUser=(sid,t)=>'agrubu|'+sid+'|'+dayOf(t);
  async function spent(sid){ if(!store) return {day:0,user:0}; const t=now(); let a=null,b=null;
    try{ [a,b]=await Promise.all([store.get('ratelimit',kDay(t)),sid?store.get('ratelimit',kUser(sid,t)):null]); }catch(e){}
    return {day:(a&&+a.n||0)/UNIT, user:(b&&+b.n||0)/UNIT}; }
  async function charge(sid,rub){ if(!store||!(rub>0)) return; const t=now(), u=Math.max(1,Math.round(rub*UNIT)), exp=(Math.floor(t/DAYMS)+2)*DAYMS;
    try{ await store.incr('ratelimit',kDay(t),'n',u,{exp}); if(sid) await store.incr('ratelimit',kUser(sid,t),'n',u,{exp}); }catch(e){} }

  /* ---- ход ---- */
  async function turn(sid){ await sync(); const t0=clk(), S=await spent(sid), frac=Math.max(P.day>0?S.day/P.day:0,P.user>0?S.user/P.user:0);
    const mode=frac>=1?'off':frac>=P.soft?'cheap':'normal', dead=new Set(), log=[];
    const order=role=>{ const a=N[role].slice(); return mode==='cheap'?a.sort((x,y)=>price(x)-price(y)):a; };
    /* один вызов роли по лестнице: → ответ модели + {rung, model}; все ступени не смогли — исключение code 'exhausted' */
    async function call(role,msgs,tools,q){ q=q||{}; const L=order(role), rec={role,ok:null,rung:null,skip:[],ms:0,rub:0}; log.push(rec);
      let soft=null, hops=0; const c0=clk();
      const fin=(r,i,m)=>{ rec.ok=m; rec.rung=i; rec.ms=clk()-c0; return Object.assign({},r,{rung:i,chain_model:m}); };
      if(mode==='off'){ rec.skip.push({m:'*',why:'budget'}); rec.ms=0; const e=new Error('бюджет моделей исчерпан'); e.code='exhausted'; e.why='budget'; throw e; }
      for(let i=0;i<L.length;i++){ const m=L[i];
        if(dead.has(m)){ rec.skip.push({m,why:'dead'}); continue; }
        if(!allow(m)){ rec.skip.push({m,why:'open'}); continue; }
        let left=P.turnMs-(clk()-t0); if(left<500){ rec.skip.push({m,why:'deadline'}); break; }
        let r=null, w=null;
        for(let a=0;a<2;a++){ const lim=Math.min(P.ms[role]||8000,left);
          try{ r=await race(fn(m)(msgs,tools,Object.assign({},q,{timeout:lim,check:undefined})),lim); w=null; }
          catch(e){ r=null; w=why(e); }
          if(r){ rec.rub+=+r.rub||0; await charge(sid,+r.rub||0); }
          /* таймаут / 5xx / сеть: ответа со счётом нет, но провайдер мог принять запрос — списываем оценку по входным токенам (≈ 3 знака на токен), чтобы трата не ушла мимо счётчика */
          else if(w==='timeout'||w==='5xx'||w==='net'){ const est=M.rub(m,{prompt_tokens:Math.ceil(JSON.stringify(msgs).length/3),completion_tokens:0},env)||0; rec.rub+=est; await charge(sid,est); }
          if(!w||!RETRY.has(w)||a===1) break;
          left=P.turnMs-(clk()-t0); if(left<1000) break; await wait(w==='429'?2*P.backoff:P.backoff); }
        if(!w&&r){ w=badOut(r,q); if(!w&&typeof q.check==='function'){ try{ w=q.check(r)||null; }catch(e){ w='bad_out'; } } }
        if(!w){ result(m,true); return fin(r,i,m); }
        rec.skip.push({m,why:w}); if(HEALTH.has(w)){ result(m,false); dead.add(m); } else if(r) result(m,true);
        if(SOFT.has(w)){ if(!soft) soft={r,i,m}; if(++hops>P.hops) break; } }
      if(soft){ rec.soft=1; return fin(soft.r,soft.i,soft.m); }
      rec.ms=clk()-c0; const e=new Error('все ступени '+role+' не ответили'); e.code='exhausted'; e.why=(rec.skip[rec.skip.length-1]||{}).why||'none'; throw e; }
    const wrap=role=>{ const f=(msgs,tools,q)=>call(role,msgs,tools,q); f.model='chain:'+role; return f; };
    return {planner:wrap('planner'), reader:wrap('reader'), budget:{mode,day:+S.day.toFixed(2),user:+S.user.toFixed(2)},
      /* для журнала: ступень (0 — первая модель; -1 — ни одна, ответили шаблоны/правила), причины ухода, мс, ₽ */
      log:()=>log.map(x=>({role:x.role, rung:x.rung==null?-1:x.rung, model:x.ok?M.short(x.ok):null, skip:x.skip.map(s=>s.why), ms:x.ms, rub:+x.rub.toFixed(4), soft:x.soft||undefined}))}; }
  /* учёт вне лестницы (вопросы студента: ask/*, их модели идут мимо ступеней): уровень по тем же правилам AGENT_RUB_DAY / AGENT_RUB_USER и списание в те же счётчики */
  const acct={ async mode(sid){ const S=await spent(sid), frac=Math.max(P.day>0?S.day/P.day:0,P.user>0?S.user/P.user:0); return frac>=1?'off':frac>=P.soft?'cheap':'normal'; }, charge:(sid,rub)=>charge(sid,rub) };
  return {enabled:on(env.AGENT_CHAIN), names:N, P, turn, acct, state:m=>Object.assign({},st(m)), _reset:()=>{ B.clear(); synced=-Infinity; }}; }

/* таймаут ступени: модель не ответила за ms — исключение code 'timeout' (сам запрос к модели обрывает её таймаут q.timeout) */
function race(p,ms){ let tm; return Promise.race([p,new Promise((_,rej)=>{ tm=setTimeout(()=>{ const e=new Error('ступень не ответила за '+ms+' мс'); e.code='timeout'; rej(e); },ms); })]).finally(()=>clearTimeout(tm)); }

/* сводка по журналу ходов: доля ответов по ступеням и причины ухода (для канарейки) */
function summary(rows){ const out={planner:{n:0,by:{},why:{}}, reader:{n:0,by:{},why:{}}};
  for(const x of rows||[]) for(const l of x&&x.lad||[]){ const R=out[l.role]; if(!R) continue; R.n++; const k=l.rung<0?'tail':String(l.rung); R.by[k]=(R.by[k]||0)+1;
    for(const w of l.skip||[]) R.why[w]=(R.why[w]||0)+1; }
  for(const R of Object.values(out)) R.share=Object.fromEntries(Object.entries(R.by).map(([k,v])=>[k,+(v/Math.max(1,R.n)).toFixed(4)]));
  return out; }

module.exports={create, names, why, russian, badOut, summary, race, DEF, REASONS};
