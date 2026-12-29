/* ═══ Лаборатория обучения — сервер (docs/LAB.md) ═══
   POST /api/lab/ev  {lid, ev:[{e, t, ok, h, k}]} — учебные события из «Решу сам» РК3 (без входа, без имени, без IP в записи).
       e: start — начато «Решу сам»; res — сверка (ok, h = подсказок); osr — та же тема через 7+ дней (ok — сошлось без подсказок);
          nudge / nudge_ok / nudge_no / nudge_off — предложение наставника показано / принято / «не сейчас» / «не предлагать».
       Ветви считает сервер (lk/lib/lab.js → arms) по анонимному id браузера и записывает их в событие: браузеру не верим.
   GET  /api/lab/rk3fit — параметры движка РК3, подогнанные по событиям всех студентов (без входа; только числа модели).
   GET  /api/admin/rk3check — проверка движка РК3 на всех: сбываются ли его прогнозы (попытки и итог РК3; lk/lib/rk3engine.js → check).
       e: rk3 — после РК3 студент отметил решённые задачи (a, b, v) и прогноз движка на этот день (pa, pb, pv, rd).
   GET  /api/admin/lab — разбор каждого эксперимента по предрегистрации (до набора minN разница скрыта).
   GET  /api/admin/rk3/asklog — журнал наставника РК3 без текста вопросов (путь, вырезано, страж, 👍/👎) — для разбора недели.
   GET  /api/admin/lab/export — строки таблицы lab (JSON-массив) для tools/analyze-ab.js; волна 07.12 разбирается там (docs/PREREG-2026-12-07.md).
       e (07.12): fail {t, sd, kind num|self, fb, src, k} · retry {t, sd, ok, n} · reveal {t, sd} · visit {pg} · plan/plan_no/plan_back {t} · plan_ok {t, w}
          · watch/watch_end {t, sd} · pred {t, sd, k, ok} · pred_skip {t, sd, k}; у start/res — номер варианта sd.
       e (тетради и ДЗ, 08.12, без ветвей): wbs {c, n, m} · wbr {c, n, r, h} · dzs {d, n, m} · dzchk {d, n, ok, m}.
       e (поведение, 08.12): stp {t, sd, k, n, m watch|try|dz, h, s} — переход на шаг; fin {t, sd, n, m} — дошёл до последнего (t у dz — ngN:тема).
       e (B0, 08.12, весь сайт): open {sec, id} · next {sec, id} · reveal {sec, id} · self {sec, id, ok}; sec — tasks|rk2|surf|check|dz|prep|ig|rk3.
       e (i2-guess, 08.12): gs {sec, id, k, ok, ms, sk}; stp/fin с m = sol — пошаговое решение вне РК3 (t = раздел:id).
       e (ставки BETS, 08.12, подготовка к ДЗ): dzstk {t, sd, k, sig, a} · dzq {t, sd, k, q, a, ok} (+ sa — ветвь шага e16) · dzpl {t, a} · dzout {t, sd, k} · dzt {t, sd, k, sk, ok, kind, src_t, src_sd, src_k} (+ srca — ветвь первого знакомства).
       e (волна W1–W6): stuck {t, sd, k, sig errors|back|gaming, a show|go|no|off} · gap {t, sd, k} · back {t, sd, k, a} · bank {n, a, t?} · aar {n, a, t?}.
   digest() — тот же разбор текстом для ежедневной задачи «обращения»: ИИ-разработчик видит не только жалобы, но и что учит.
   Таблица lab, хранится 400 дней (уборка — app.js → maintain). */
'use strict';
const crypto=require('crypto');
const LAB=require('../../../lk/lib/lab.js');
const GEN=require('../rk3/gen');
const ENG=require('../../../lk/lib/rk3engine.js');
const DAY=864e5, KEEP_DAYS=400, BATCH=20, LIM_IP=3000, LIM_LID=600, LIM_EV_LID=1500, LIM_EV_IP=20000;   /* LIM_EV_*: событий (не запросов) в час на lid и на сеть /24 */
const VISIT_PG=['rk3','dz','ng','ig','home','x'];

const clamp=(v,a,b)=>Number.isFinite(+v)?Math.max(a,Math.min(b,Math.round(+v))):null;
/* событие из браузера → запись: только известные поля и значения */
function clean(x){ if(!x||typeof x!=='object') return null; const e=String(x.e||''); if(LAB.EVENTS.indexOf(e)<0) return null;
  const w2=clean2(e,x); if(w2!==undefined) return w2;
  /* rk3 — после РК3: решил ли задачи А, Б, В (a, b, v) и прогноз движка на этот день по журналу до него (pa, pb, pv, rd — 0–100) */
  if(e==='rk3'){ const o={e}; ['a','b','v'].forEach(k=>{ o[k]=x[k]?1:0; }); for(const k of ['pa','pb','pv','rd']){ const v=clamp(x[k],0,100); if(v==null) return null; o[k]=v; } return o; }
  /* волна 07.12 (docs/PREREG-2026-12-07.md, приложение Б): заход на сайт — только раздел; остальное — тема РК3 и номер варианта sd */
  if(e==='visit') return {e,pg:VISIT_PG.indexOf(x.pg)>=0?x.pg:'x'};
  /* волна W1–W6 (07.12, вечер): показ (a=show, по умолчанию) или нажатие студента (a = go | no | off) приёма; bank (страница РК3) и aar (итог пробного РК3) — без одной темы:
     n — сколько ошибок в блоке, t — тема, только если нажата тренировка по ней */
  const a=/^(go|no|off)$/.test(x.a)?x.a:'show';
  if(e==='bank'||e==='aar'){ const o={e,a}, n=clamp(x.n,0,99); if(n!=null) o.n=n; const tt=String(x.t||''); if(tt&&GEN.TOP(tt)) o.t=tt; return o; }
  const t=String(x.t||''); if(!GEN.TOP(t)) return null;
  const o={e,t}; const sd=String(x.sd==null?'':x.sd); if(/^[a-z0-9]{1,12}$/.test(sd)) o.sd=sd;
  if(e==='stuck'||e==='gap'||e==='back'){ const k=clamp(x.k,-1,40); if(x.k!=null&&k!=null) o.k=k; if(e!=='gap') o.a=a;
    if(e==='stuck'&&/^(errors|back|gaming)$/.test(x.sig)) o.sig=x.sig; return o; }
  if(e==='fail'){ if(!/^(num|self)$/.test(x.kind)) return null; o.kind=x.kind; o.fb=/^(plain|socratic)$/.test(x.fb)?x.fb:'plain'; o.src=/^(kb|llm|none)$/.test(x.src)?x.src:'none';
    if(x.k!=null&&clamp(x.k,-1,40)!=null) o.k=clamp(x.k,-1,40); return o; }
  if(e==='retry'){ o.ok=x.ok?1:0; o.n=clamp(x.n,1,9)||1; return o; }
  if(e==='plan_ok'){ o.w=clamp(x.w,1,3)||1; return o; }
  if(e==='pred'||e==='pred_skip'){ if(clamp(x.k,0,40)==null) return null; o.k=clamp(x.k,0,40); if(e==='pred') o.ok=x.ok?1:0; return o; }
  if(['reveal','plan','plan_no','plan_back','watch','watch_end'].indexOf(e)>=0) return o; if(e==='res'||e==='osr') o.ok=x.ok?1:0; if(e==='res') o.h=clamp(x.h,0,20)||0; if(x.k!=null&&clamp(x.k,-1,40)!=null) o.k=clamp(x.k,-1,40);
  /* движок РК3 (lk/lib/rk3engine.js): трудная ли задача, секунд на решение, чем сверено (0 — по пунктам, 1 — числом, 2 — пробный РК3) */
  if(e==='res'){ if(x.x!=null) o.x=x.x?1:0; const sec=clamp(x.s,0,7200); if(x.s!=null&&sec!=null) o.s=sec; const src=clamp(x.src,0,2); if(x.src!=null&&src!=null) o.src=src;
    /* проверка движка: прогноз до попытки (pp, 0–100), готовность в этот момент (rd), шаг выбран кнопкой движка (pk) */
    for(const k of ['pp','rd']){ const v=clamp(x[k],0,100); if(x[k]!=null&&v!=null) o[k]=v; } if(x.pk!=null) o.pk=x.pk?1:0; }
  return o; }

/* волна 2 (08.12; docs/lab/WAVE2-SPEC.md): события волны 2 → запись только с известными полями; undefined — не событие волны 2 */
const FEAT=LAB.FEATURES, top=t=>{ t=String(t==null?'':t); return GEN.TOP(t)?t:null; }, sdOf=v=>{ const s=String(v==null?'':v); return /^[a-z0-9]{1,12}$/.test(s)?s:null; };
/* темы подготовки к ДЗ: ngN (1–5) или igN (2–6) и тема из PREP (prep/plans.js, id навыка) — для stp/fin с m='dz' */
const PREPT=/^(ng[1-5]|ig[2-6]):[a-z0-9_-]{1,24}$/, MODES=/^(watch|try|dz|sol)$/, STP_CAP=900;
/* m = sol (08.12, i2-guess): пошаговые решения вне РК3 и подготовки — t = раздел:id (разборы НГ, РК2, поверхности, ИГ, ДЗ) */
/* часть задания («а», «б»…) у пошагового решения из нескольких частей: k и n — внутри части */
const partNo=v=>Number.isInteger(v)&&v>=1&&v<=9?v:0;
const SOLT=/^(tasks|rk2|surf|ig|dz|check):[a-z0-9_.\/-]{1,40}$/;
const topS=t=>{ t=String(t==null?'':t); return GEN.TOP(t)||PREPT.test(t)||SOLT.test(t)?t:null; };
/* B0 — замер на всём сайте (08.12; new/b0.js): open / next / reveal / self — раздел и id задачи, без текста; reveal без sec — прежний H1 */
const B0SEC=/^(tasks|rk2|surf|check|dz|prep|ig|rk3)$/, B0ID=/^[a-z0-9_.:\/-]{1,40}$/;
/* строка выгрузки: без ключа строки; у старых строк B0/gs ключом стал id задачи (до 11.12) — он уходит в tid */
const exportRow=x=>{ const o=Object.assign({},x); if(o.tid==null&&o.id!=null&&String(o.id).indexOf('#')<0) o.tid=o.id; delete o.id; return o; };
function cleanB0(e,x){ if(!B0SEC.test(x.sec)) return null; const id=String(x.id==null?'':x.id); if(!B0ID.test(id)) return null;
  const o={e,sec:x.sec,id}; if(e==='self') o.ok=x.ok?1:0; return o; }
/* петля обучения агента (15.12; server/lib/agent/learn): события окна Мармелада и поведения на шагах — только структура, без текста вопроса и без ПД.
   agq {t, i, n, ch} · agfb {t, i, rid, v 1|-1, r} · agint {i, rid, st, sg} · agsug {i, rid} · bhs {t, sd, k, n, m, tf, s, hq, rp, o} */
const LV=require('../agent/learn/vocab'), ST=/^[a-z]{2,10}$/;
function cleanLearn(e,x){ const o={e}; let refv=String(x.t==null?'':x.t), i=String(x.i==null?'':x.i);
  if(e!=='bhs'){ if(!LV.REF.test(refv)) refv=''; if(LV.INTENTS.indexOf(i)<0) i=''; }   /* чужое — отбрасываем поле, не событие */
  if(e==='bhs'){ const t=topS(x.t), sd=sdOf(x.sd), k=clamp(x.k,0,40), n=clamp(x.n,1,41); if(!t||!sd||k==null||x.k==null||n==null||x.n==null||k>=n||!MODES.test(x.m)) return null;
    const hq=String(x.hq==null?'':x.hq), oc=String(x.o==null?'':x.o); if(!/^[0-3]{0,8}$/.test(hq)||!/^(adv|leave|give|self|done)$/.test(oc)) return null;
    Object.assign(o,{t,sd,k,n,m:x.m,hq,o:oc,rp:clamp(x.rp,0,20)||0}); const tf=clamp(x.tf,0,STP_CAP), s=clamp(x.s,0,STP_CAP); if(x.tf!=null&&tf!=null) o.tf=tf; if(x.s!=null&&s!=null) o.s=s; return o; }
  if(refv) o.t=refv; if(i) o.i=i;
  if(e==='agq'){ const n=clamp(x.n,0,2000); if(n==null||x.n==null) return null; o.n=n; o.ch=x.ch?1:0; return o; }
  const rid=String(x.rid==null?'':x.rid); if(rid&&!LV.RID.test(rid)) return null; if(rid) o.rid=rid;
  if(e==='agfb'){ if(x.v!==1&&x.v!==-1) return null; o.v=x.v; const r=String(x.r==null?'':x.r); if(r&&LV.REASONS.indexOf(r)<0) return null; o.r=r; return o; }
  if(e==='agint'){ const st=String(x.st==null?'':x.st); if(st&&!ST.test(st)) return null; if(st) o.st=st; o.sg=clamp(x.sg,0,3)||0; if(!rid) return null; return o; }
  if(e==='agsug'){ if(!rid) return null; return o; }
  return null; }
function clean2(e,x){
  if(e==='agq'||e==='agfb'||e==='agint'||e==='agsug'||e==='bhs') return cleanLearn(e,x);
  if(e==='open'||e==='next'||e==='self'||e==='reveal'&&x.sec!=null) return cleanB0(e,x);
  /* i2-guess: gs {sec, id, k, ok, ms, sk} — угадывание «Что строим дальше?»; k — угадываемый шаг, ms — до выбора (потолок 10 мин), sk — приём */
  if(e==='gs'){ if(!/^(tasks|rk2|surf|prep|ig|dz|check)$/.test(x.sec)) return null; const id=String(x.id==null?'':x.id), k=clamp(x.k,0,40); if(!B0ID.test(id)||k==null||x.k==null) return null;
    const o={e,sec:x.sec,id,k,ok:x.ok?1:0}; const ms=clamp(x.ms,0,600000); if(x.ms!=null&&ms!=null) o.ms=ms; if(/^[a-z]{2,8}$/.test(x.sk)) o.sk=x.sk; return o; }
  /* подача через наставника (решение владельца 08.12; docs/lab/WAVE2-SPEC.md): a = show — кнопка наставника загорелась, go — нажата, no — отказ.
     У expl, conf, rk3res событие с таким a — свечение/нажатие/отказ (без ответа); без a — ответ, как раньше */
  const A3=/^(show|go|no)$/.test(x.a)?x.a:null;
  if(A3&&e==='rk3res') return {e,a:A3};
  if(A3&&e==='conf'){ const o={e,a:A3}, t=top(x.t); if(t) o.t=t; if(/^[abv]$/.test(x.L)) o.L=x.L; return o; }
  if(A3&&e==='expl'){ const t=top(x.t), sd=sdOf(x.sd), k=clamp(x.k,0,40); if(!t||!sd||k==null||x.k==null) return null; return {e,t,sd,k,a:A3}; }
  /* W0: r — какие задачи решил (буквы a, b, v; порядок и повторы сервер правит), n — сколько (= длине r), g — группа без ФИО, d — дата РК3 группы */
  if(e==='rk3res'){ const r=String(x.r==null?'':x.r); if(!/^[abv]{0,3}$/.test(r)) return null; const rr=['a','b','v'].filter(c=>r.indexOf(c)>=0).join('');
    const n=clamp(x.n,0,3); if(n==null||n!==rr.length) return null;
    const g=String(x.g==null?'':x.g).trim().toUpperCase(); if(g&&!/^[0-9A-ZА-ЯЁ]{1,6}(-[0-9A-ZА-ЯЁ]{1,6}){0,2}$/.test(g)||g.length>12) return null;
    const d=String(x.d==null?'':x.d); if(d&&!/^2026-12-(0[1-9]|[12]\d|3[01])$/.test(d)) return null;
    return {e,r:rr,n,g,d}; }
  /* F1: свечение наставника (a=show), нажатие — режим начат (a=go), отказ (a=no) «Примера с пропусками»; k — показано шагов */
  if(e==='fade'){ const t=top(x.t); if(!t) return null; const o={e,t,a:A3||'show'}; const sd=sdOf(x.sd); if(sd) o.sd=sd; const k=clamp(x.k,0,40); if(x.k!=null&&k!=null) o.k=k; return o; }
  /* V5: «Сверить» шага k в «Решу сам»; h — ступень подсказки на шаге (0–2); ks=1 — ключевой шаг V5 (ветвь sa дописывает сервер в POST) */
  /* поведение по шагам (решение владельца 08.12, docs/lab/BETS-SPEC.md): stp с полем m — переход на шаг k из n, у всех, незаметно.
     m: watch — «Смотрю» РК3, try — «Решу сам» РК3, dz — подготовка к ДЗ (t = ngN:тема | igN:тема); h — открытых подсказок в варианте;
     s — секунд на предыдущем шаге (потолок STP_CAP). fin {t, sd, n, m} — дошёл до последнего шага. stp без m — прежний «Сверить» V5 */
  if(e==='stp'&&MODES.test(x.m)){ const t=topS(x.t), sd=sdOf(x.sd), k=clamp(x.k,0,40), n=clamp(x.n,1,41); if(!t||!sd||k==null||x.k==null||n==null||x.n==null||k>=n) return null;
    if(x.m==='dz'?!PREPT.test(t):x.m==='sol'?!SOLT.test(t):t!==top(t)) return null;
    const o={e,t,sd,k,n,m:x.m,h:clamp(x.h,0,40)||0}; const s=clamp(x.s,0,STP_CAP); if(x.s!=null&&s!=null) o.s=s; const p=x.m==='sol'?partNo(x.p):0; if(p) o.p=p; return o; }
  if(e==='fin'){ const t=topS(x.t), sd=sdOf(x.sd), n=clamp(x.n,1,41); if(!t||!sd||n==null||x.n==null||!MODES.test(x.m)) return null;
    if(x.m==='dz'?!PREPT.test(t):x.m==='sol'?!SOLT.test(t):t!==top(t)) return null; const o={e,t,sd,n,m:x.m}, p=x.m==='sol'?partNo(x.p):0; if(p) o.p=p; return o; }
  if(e==='stp'){ const t=top(x.t), sd=sdOf(x.sd), k=clamp(x.k,0,40); if(!t||!sd||k==null||x.k==null) return null; const o={e,t,sd,k,h:clamp(x.h,0,2)||0}; if(x.ks===1||x.ks===true) o.ks=1; return o; }
  /* ставки BETS (08.12; docs/lab/BETS-SPEC.md) — только подготовка к ДЗ (t = ngN:тема | igN:тема). a — что произошло (сигнал / показ / нажатие / отказ) */
  if(e==='dzstk'||e==='dzq'||e==='dzout'){ const t=PREPT.test(String(x.t))?String(x.t):null, sd=sdOf(x.sd), k=clamp(x.k,0,40); if(!t||!sd||k==null||x.k==null) return null;
    const o={e,t,sd,k}; if(e==='dzout') return o;
    if(e==='dzstk'){ if(!/^(idle|back)$/.test(x.sig)) return null; o.sig=x.sig; o.a=/^(sig|show|go|no)$/.test(x.a)?x.a:'sig'; return o; }
    if(!/^(none|next|why)$/.test(x.q)) return null; o.q=x.q; o.a=/^(show|pick|skip)$/.test(x.a)?x.a:'show'; if(o.a==='pick') o.ok=x.ok?1:0; return o; }
  /* e16, тест-проба «Что здесь строим?»: sk — приём (lk/lib/priyom.js, свой приём шага s:… в пробы не идёт); kind meet | delay;
     src_t, src_sd, src_k — шаг первого знакомства с приёмом (по нему сервер считает srca — ветвь, браузеру не верим) */
  /* kind end — «Проверь себя» на последнем шаге варианта: шаг k ЭТОГО варианта (ветвь — его же stepArm, src не нужен; sk — если есть) */
  if(e==='dzt'){ const t=PREPT.test(String(x.t))?String(x.t):null, sd=sdOf(x.sd), k=clamp(x.k,0,40), sk=String(x.sk==null?'':x.sk);
    if(!t||!sd||k==null||x.k==null||!/^(meet|delay|end)$/.test(x.kind)||!(x.kind==='end'&&!sk||/^[a-z]{2,8}$/.test(sk))) return null;
    const o={e,t,sd,k,kind:x.kind,ok:x.ok?1:0}; if(sk) o.sk=sk; if(x.kind==='end'){ o.src_t=t; o.src_sd=sd; o.src_k=k; return o; } const st=PREPT.test(String(x.src_t))?String(x.src_t):null, ss=sdOf(x.src_sd), sk2=clamp(x.src_k,0,40);
    if(st&&ss&&sk2!=null&&x.src_k!=null){ o.src_t=st; o.src_sd=ss; o.src_k=sk2; } return o; }
  if(e==='dzpl'){ const t=PREPT.test(String(x.t))?String(x.t):null; if(!t) return null; return {e,t,a:/^(show|go|no)$/.test(x.a)?x.a:'show'}; }
  /* итоговая сверка по пунктам: m — 0/1 по пунктам (= шагам), '' — задача с ответом числом; ok — сошлось */
  if(e==='chk'){ const t=top(x.t), sd=sdOf(x.sd), m=String(x.m==null?'':x.m); if(!t||!sd||!/^[01]{0,40}$/.test(m)) return null; return {e,t,sd,m,ok:x.ok?1:0}; }
  if(e==='expl'){ const t=top(x.t), sd=sdOf(x.sd), k=clamp(x.k,0,40); if(!t||!sd||k==null||x.k==null) return null; return {e,t,sd,k,ok:x.ok?1:0}; }
  /* F2: уверенность 1–3 до сверки задачи пробного РК3 (L — a | b | v) */
  if(e==='conf'){ const t=top(x.t), c=clamp(x.c,1,3); if(!t||c==null||x.c==null||!/^[abv]$/.test(x.L)) return null; return {e,t,L:x.L,c}; }
  /* V1: инжа — пробный билет РК2, нормоконтроль, карточка ДЗ (описательно) */
  if(e==='rkg_start'||e==='rkg_done'){ if(!/^(mix|ng|ig)$/.test(x.mode)) return null; const o={e,mode:x.mode}; if(e==='rkg_done'){ const pc=clamp(x.pc,0,100); if(pc==null) return null; o.pc=pc; } return o; }
  if(e==='ig_nk'){ const type=String(x.type==null?'':x.type); if(!/^[a-z0-9_-]{1,16}$/i.test(type)) return null; return {e,type,ok:x.ok?1:0}; }
  if(e==='dzc'){ const d=String(x.d==null?'':x.d); if(!/^(ng|ig)\d{1,2}$/.test(d)) return null; const o={e,d}, n=clamp(x.n,1,99); if(x.n!=null&&n!=null) o.n=n; return o; }
  /* тетради и ДЗ (08.12, инструмент без ветвей; docs/lab/WAVE2-SPEC.md «Тетради и ДЗ»): c — предмет, n — номер задачи тетради / вариант ДЗ */
  if(e==='wbs'||e==='wbr'){ if(!/^(ng|ig)$/.test(x.c)) return null; const n=clamp(x.n,1,99); if(n==null||x.n==null) return null; const o={e,c:x.c,n};
    if(e==='wbs'){ o.m=x.m==='try'?'try':'watch'; return o; }
    const r=clamp(x.r,0,2); if(r==null||x.r==null) return null; o.r=r; o.h=clamp(x.h,0,40)||0; return o; }
  if(e==='dzs'||e==='dzchk'){ const d=String(x.d==null?'':x.d); if(!/^(ng|ig)\d{1,2}$/.test(d)) return null; const n=x.n==null?null:clamp(x.n,1,99); if(e==='dzs'&&n==null) return null;
    const o={e,d}; if(n!=null) o.n=n;   /* dzchk без n — «Сверь свой лист» со своими числами, вариант не выбран */
    if(e==='dzs'){ o.m=x.m==='try'?'try':'watch'; return o; }
    const m=String(x.m==null?'':x.m); if(!/^[01]{0,40}$/.test(m)) return null; o.ok=x.ok?1:0; o.m=m; return o; }
  /* V6–V7: использование функции; опрос после РК3 — готовность 1–5 и что помогло (текст «что мешало» — отдельно, без lid: POST /api/lab/svytext) */
  if(e==='use'){ return FEAT.indexOf(x.f)>=0?{e,f:x.f}:null; }
  if(e==='svy'){ const r=clamp(x.r,1,5); if(r==null||x.r==null) return null; const h=x.h==='none'||FEAT.indexOf(x.h)>=0?x.h:null; if(!h) return null; return {e,r,h}; }
  return undefined; }

function register(R,D,deps){ const {store,now,fail,body,json,limit,maskIp}=deps;
  async function load(t){ return store.scan('lab',x=>x.ts>t-KEEP_DAYS*DAY); }

  R['POST /api/lab/ev']=async req=>{ const b=body(req)||{}, lid=String(b.lid||'');
    if(!LAB.okLid(lid)) fail(400,'Нет id.');
    const list=(Array.isArray(b.ev)?b.ev:[]).slice(0,BATCH).map(clean).filter(Boolean);
    if(!list.length) fail(400,'Нет событий.');
    /* 07.12: общежитие или вуз за одним NAT — 600 в час на IP мало; 3000 на IP и отдельно 600 в час на анонимный id браузера */
    await limit('lab',maskIp(req.ip)||'?',LIM_IP,3600); await limit('labid',lid,LIM_LID,3600);
    /* 15.12: считаем события, а не запросы — пачка до 20 событий раньше стоила одну единицу лимита */
    { const t0=now(), w=Math.floor(t0/3600e3), exp=(w+2)*3600e3, add=async(k,max)=>{ if(typeof store.incr!=='function') return; const c=await store.incr('ratelimit',k+':'+w,'n',list.length,{exp}); if(c>max) fail(429,'Слишком много событий. Подождите немного.',{retry:Math.ceil(((w+1)*3600e3-t0)/1000)}); };
      await add('labevid:'+lid,LIM_EV_LID); await add('labevip:'+(maskIp(req.ip)||'?'),LIM_EV_IP); }
    const t=now(), arms=LAB.arms(lid,t);
    /* вне экспериментов события не храним: лаборатория — не слежка. Исключение (волна 2): события измерения W0, V6–V7 — до LAB.MEASURE.until */
    const keep=Object.keys(arms).length?list:list.filter(x=>LAB.measuring(x.e,t));
    if(!keep.length) return json(200,{ok:true,arms});
    /* V5: ветвь ключевого шага считает сервер (браузеру не верим) — sa у stp с ks=1, пока e12-explain идёт */
    const X12=LAB.byId('e12-explain'), on12=X12&&LAB.active(X12,t);
    /* ставка e16-dzq (по шагу): ветвь шага считает сервер — sa у dzq, пока e16 идёт */
    const X16=LAB.byId('e16-dzq'), on16=X16&&LAB.active(X16,t), X20=LAB.byId('e20-why'), on20=X20&&LAB.active(X20,t);   /* e20 — монета на каждую ошибку угадывания */
    let i=0; for(const x of keep){ if(x.e==='stp'&&x.ks&&on12) x.sa=LAB.stepArm(lid,X12.id,x.t,x.sd,x.k); if(x.e==='dzq'&&on16) x.sa=LAB.stepArm(lid,X16.id,x.t,x.sd,x.k); if(x.e==='gs'&&!x.ok&&on20) x.sa=LAB.stepArm(lid,X20.id,x.sec,x.id,x.k); if(x.e==='dzt'&&X16&&x.src_t) x.srca=LAB.stepArm(lid,X16.id,x.src_t,x.src_sd,x.src_k);
      /* 11.12: id задачи (B0, gs) хранится в tid — раньше поле id события затирало ключ строки, и события одной задачи от разных студентов перезаписывали друг друга */
      const r=Object.assign({},x); if(r.id!=null){ r.tid=r.id; delete r.id; }
      await store.put('lab',Object.assign(r,{id:new Date(t).toISOString()+'#'+crypto.randomBytes(3).toString('hex')+(i++),lid,ts:t,arms})); }
    return json(200,{ok:true,arms}); };

  /* сводка владельцу «Что делают студенты» (петля обучения, server/lib/agent/learn): только агрегаты — воронки РК3, где застревают, намерения и 👍/👎 по намерениям и стилям,
     принятые ночью параметры ученика и их метрики; группы меньше 5 студентов скрыты. ?days= (1–90, по умолчанию 30) */
  D['GET /api/admin/insights']=async req=>{ const q=req.query||{}, days=Math.max(1,Math.min(90,+q.days||30));
    return json(200,await require('../agent/learn').insights({store, now:now(), days})); };

  /* движок РК3 учится на всех: параметры, подогнанные по анонимным «res» всех студентов (lk/lib/rk3engine.js → fit).
     Мало данных или подгонка не лучше стартовых — params: null, сайт работает на стартовых. Считается не чаще раза в 6 часов. */
  let FIT=null;
  /* замок подгонки (config/lab_rk3fit_lock, 2 мин): параллельные запросы при просроченном кэше не делают каждый свой полный Scan — считает один, остальные ждут итог */
  async function fitLock(t,c){ try{ const L=await store.get('config','lab_rk3fit_lock'); if(L&&L.until>t) return false;
      if(L) return !!(await store.update('config','lab_rk3fit_lock',{until:t+120e3,ver:(L.ver||0)+1},{ifEq:{ver:L.ver==null?null:L.ver}}));
      return !!(await store.put('config',{id:'lab_rk3fit_lock',until:t+120e3,ver:1},{ifNotExists:true})); }catch(e){ return true; } }
  async function waitFit(t){ for(let i=0;i<8;i++){ await new Promise(r=>setTimeout(r,i<3?50:200)); let c=null; try{ c=await store.get('config','lab_rk3fit'); }catch(e){} if(c&&c.body&&c.at>=t) return {at:c.at,body:c.body}; } return null; }
  R['GET /api/lab/rk3fit']=async()=>{ const t=now();
    /* 11.12: подгонка — полный Scan таблицы lab; кэш был только в памяти экземпляра функции, а их много и они короткоживущие —
       почти каждый заход студента (раз в сутки на браузер) читал всю таблицу, и расход рос вместе с таблицей. Теперь итог
       хранится в config (одна строка на всех): полный Scan — не чаще раза в 6 ч на весь сервер */
    if(!FIT||t-FIT.at>6*3600e3){ let c=null; try{ c=await store.get('config','lab_rk3fit'); }catch(e){}
      if(c&&c.body&&t-c.at<=6*3600e3) FIT={at:c.at,body:c.body};
      else if(!await fitLock(t,c)){ if(FIT) return json(200,FIT.body,{'Cache-Control':'public, max-age=3600'}); const w=await waitFit(t); if(w) FIT=w; else return json(200,{v:1,at:t,params:null,n:0,students:0,why:'считается'},{'Cache-Control':'no-store'}); }
      else { let r; try{ r=ENG.fit((await load(t)).filter(x=>x.e==='res')); }catch(e){ r={params:null,why:'ошибка подгонки'}; }
        FIT={at:t,body:{v:1,at:t,params:r.params||null,n:r.n||0,students:r.students||0,why:r.why||''}};
        try{ await store.put('config',{id:'lab_rk3fit',at:t,body:FIT.body}); }catch(e){} } }
    return json(200,FIT.body,{'Cache-Control':'public, max-age=3600'}); };

  D['GET /api/admin/lab']=async()=>{ const t=now(), ev=await load(t);
    return json(200,{exps:LAB.EXPS.map(x=>LAB.analyze(x,ev,t)),events:ev.length,rk3:ENG.check(ev)}); };
  /* выгрузка строк для разбора tools/analyze-ab.js (docs/PREREG-2026-12-07.md): только владельцу; ?from=&to= — мс, по умолчанию всё за 400 дней.
     В строках нет имени и IP — только анонимный lid, ветви и учебные поля (clean). */
  D['GET /api/admin/lab/export']=async req=>{ const t=now(), q=req.query||{}, from=+q.from||0, to=+q.to||Infinity;
    /* 11.12: ?page=<cursor> (первая — page=1) — одна страница таблицы {rows, next}: целиком таблица за неделю больше времени шлюза (504).
       Страница — порядок хранения, не время; from/to фильтруют внутри страницы. Без page — как раньше */
    if(q.page!==undefined&&store.scanPage){ const P=await store.scanPage('lab',q.page==='1'?null:q.page,q.limit), lo=t-KEEP_DAYS*DAY;
      const rows=P.items.filter(x=>x.ts>lo&&x.ts>=from&&x.ts<to).map(x=>{ return exportRow(x); });
      return json(200,{rows,next:P.next}); }
    const rows=(await load(t)).filter(x=>x.ts>=from&&x.ts<to).sort((a,b)=>a.ts-b.ts).map(x=>{ return exportRow(x); });
    return json(200,rows); };
  /* 07.12: журнал наставника РК3 для разбора недели (docs/HISTORIC-PRODUCT-2026-12-07.md §9) — без текста вопроса и без ключа ученика:
     путь ответа, вырезано фраз, из них стражем «не выдать ответ» (hid), 👍/👎, режим и шаг, цена, время */
  D['GET /api/admin/rk3/asklog']=async req=>{ const q=req.query||{}, from=+q.from||0, to=+q.to||Infinity, F=['ts','tid','k','mode','via','cls','cut','hid','hon','len','paid','ms','good','model','kop','d3','error','status','x14','ah','f14','out','outs'];   /* волна 2, V4 e14-first: ветвь, псевдоним аккаунта, соблюдение, исход */
    const rows=(await store.scan('mmlog',x=>x.src==='rk3'&&x.ts>=from&&x.ts<to)).sort((a,b)=>a.ts-b.ts).map(x=>{ const o={}; F.forEach(k=>{ if(x[k]!==undefined) o[k]=x[k]; }); return o; });
    return json(200,rows); };
  /* волна 2, V7: «Что мешало?» — короткий текст опроса после РК3. Без lid, без IP, отдельная таблица labtxt (те же 400 дней);
     виден только владельцу, в выгрузку lab не входит, в git не кладётся (docs/WEEK-MAX-2026-12-07.md §3). */
  R['POST /api/lab/svytext']=async req=>{ const b=body(req)||{}, t=now();
    const x=require('../pii').scrub(String(b.x||'')).replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim().slice(0,300);
    if(x.length<2) fail(400,'Пусто.'); if(!LAB.measuring('svy',t)) return json(200,{ok:true});
    await limit('labtxt',maskIp(req.ip)||'?',20,3600);
    await store.put('labtxt',{id:new Date(t).toISOString()+'#'+crypto.randomBytes(3).toString('hex'),ts:t,x}); return json(200,{ok:true}); };
  D['GET /api/admin/lab/svytext']=async()=>{ const t=now(); return json(200,(await store.scan('labtxt',y=>y.ts>t-KEEP_DAYS*DAY)).sort((a,b)=>a.ts-b.ts).map(y=>({ts:y.ts,x:y.x}))); };
  /* проверка движка на всех: сбываются ли прогнозы (по порогам, записанным 06.12 до данных) */
  D['GET /api/admin/rk3check']=async()=>{ const t=now(); return json(200,ENG.check(await load(t))); };

  return {
    /* текст для ежедневной задачи: только эксперименты, которые уже идут */
    async digest(t){ const live=LAB.EXPS.filter(x=>LAB.active(x,t)); if(!live.length) return '';
      const ev=await load(t), r=ENG.check(ev);
      return live.map(x=>LAB.report(LAB.analyze(x,ev,t))).concat(r.attempts.n||r.exam.n?[ENG.checkReport(r)]:[]).join('\n\n'); },
    KEEP_DAYS }; }

module.exports={register,clean,KEEP_DAYS,LIM_IP,LIM_LID,LIM_EV_LID,LIM_EV_IP};
