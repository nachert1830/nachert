/* Провод Мармелада (механика без вёрстки): браузер → сервер агента (server/lib/agent/route.js, docs/agent/UI-CONTRACT.md).
   1. Исходы «Решу сам» (AGW.res из addRes, new/index.html): число v и seed варианта — сервер сверяет ответ ядром (prov kernel), флаг ok браузера
      тогда не читается; у построений — объекты с листа o (rk3/check.js). Без текста и ПДн: тема, шаг, число, подсказки, источник.
      Куда: плечо 'on' (агент есть) — /api/agent/ev; контроль (вне доли, holdout) — /api/agent/out. Один исход — один раз.
   2. Только если сервер включил: GET /api/agent/cfg → {out:1, agent:0|1} (плечо не отдаётся). Нет входа, нет связи, 404 (AGENT_V2 выкл.), out:0 — ни одного запроса больше.
      Конфиг спрашивается один раз на вкладку и только когда есть что слать.
   3. Тонкий API для шторки (дизайн — владельца): window.Marmelad.open/close/act/recall/pos/offer/conf/step/vis/idle/rul(…) → события ag_*
      (только плечу 'on' и только при out:1); where({t,seed,k,state}) — где студент (ответ /ev несёт ui); turn({…}) → /api/agent/turn; onUi(cb) — подписка на ui.
      Согласие на хранение поведения (мост): consent() → статус, agree(ver), revoke() — только при bridge:1.
   AGENT_TRANSFER: cfg.xfer — проба «реши сам» раз в неделю (одинаково всем плечам); Marmelad.probe() → {t, seed, text} | null.
   AGENT_ASK (T6): cfg.ask — шторка принимает вопросы; Marmelad.canAsk() (синхронно), here() — где студент; ask(p, {text|topic, where}) → ход /turn
      (старый чат new/mm/engine.js перенаправляет сюда вопрос по задаче). Без ask:1 — null, всё как раньше.
   AGENT_HELP: cfg.help — помощь в точке затруднения и память (new/agent-help.js + .css): файл грузится только тогда, когда студент на задаче или на
      странице РК3 и сервер включил help; Marmelad.help(b) → /api/agent/help, today() → /api/agent/today. Предложения сервера идут ему, а не шторке.
   Модуль без DOM: create({fetch, api, tok, defer}) — то же в node-тестах (server/test/agent-wire.test.js). */
(function(root){
'use strict';
var KINDS={res:1, osr:1}, T=/^[a-z0-9]{1,12}$/, MAXQ=200;
function num(x){ return typeof x==='number'&&isFinite(x); }
/* проба «реши сам» (AGENT_TRANSFER, server/lib/agent/effect/probe.js): {t, seed, text} — одинаково всем плечам; вёрстка карточки — владельца */
function xferOf(x){ return x&&typeof x==='object'&&T.test(String(x.t||''))&&Number.isInteger(x.seed)&&x.seed>=1&&x.seed<=99999?{t:String(x.t), seed:x.seed, text:typeof x.text==='string'?x.text.slice(0,300):''}:null; }
function seedOf(o){ var s=o&&o.seed; if(typeof s==='string'&&/^[0-9a-z]+$/.test(s)) s=parseInt(s,36); return Number.isInteger(s)&&s>=1&&s<=99999?s:null; }
/* объекты построения: только числа (нормаль, направления следов, точки) — ничего лишнего не уходит */
function objOf(o){ if(!o||typeof o!=='object') return null; var r={}, n=0, ok=function(a,d){ return Array.isArray(a)&&a.length===d&&a.every(num); };
  if(ok(o.n,3)){ r.n=o.n.slice(); n++; }
  if(ok(o.h,2)&&ok(o.f,2)){ r.h=o.h.slice(); r.f=o.f.slice(); n++; }
  if(Array.isArray(o.pts)&&o.pts.length&&o.pts.length<=60&&o.pts.every(function(p){ return ok(p,3); })){ r.pts=o.pts.map(function(p){ return p.slice(); }); n++; }
  return n?r:null; }

/* исход addRes → строки контракта /ev, /out (чистая функция). id — тема, ok — «сошлось», hints — подсказок,
   o: {seed|sd, v?, b? (объекты построения), x? (трудная), k?, c? (уверенность 1–3), src? (0 — по пунктам, 1 — число, 2 — пробный РК3), osr? (повтор через ≥ 7 сут)} */
function rows(id,ok,hints,o){ o=o||{}; if(!T.test(String(id||''))) return [];
  var h=Math.max(0,Math.min(3,hints|0)), r={e:'res', t:String(id), ok:!!ok, h:h, src:o.src===0?0:1};
  /* вариант задачи — только для задачи темы (в пробном РК3 seed — билета, сервер собрал бы не ту задачу) */
  var seed=o.src===2?null:seedOf(o.seed!=null?o:{seed:o.sd});
  if(seed!=null){ r.seed=seed; if(o.x) r.hard=true;
    if(num(o.v)) r.v=o.v; else { var b=objOf(o.b); if(b) r.o=b; } }
  if(Number.isInteger(o.k)&&o.k>=0&&o.k<=30) r.k=o.k;
  if(Number.isInteger(o.c)&&o.c>=1&&o.c<=3) r.c=o.c;
  var out=[r];
  /* отсроченная попытка: верно без подсказок; с подсказками — «неверно» без числа (сервер не засчитает) */
  if(o.osr){ var s={e:'osr', t:r.t, ok:!!ok&&!h}; if(!h&&r.seed!=null){ s.seed=r.seed; if(r.hard) s.hard=true; if('v' in r) s.v=r.v; if(r.o) s.o=r.o; } out.push(s); }
  return out; }

/* пошаговые решения сайта вне РК3 (server/lib/agent/sites.js): тетрадь НГ/ИГ — wng68, wig7; ДЗ — dng1v7, dig3v12; seed всегда 1.
   Берутся только те, что покрыты пакетом Мармелада (диапазоны = sites.list()): остальные агент не ведёт — тишина, всё как раньше.
   L — {dz, n} (вариант ДЗ) или {task} (задача тетради: номер НГ или 'ig'+номер) из new/luka.js (контекст плеера) → t или null. */
var WB_NG=[68,89], WB_IG=[7,11], DZ_V=[1,30], DZ_NG=/^ng[1-5]$/, DZ_IG=/^ig[3-6]$/;
function inR(n,r){ return /^\d{1,3}$/.test(String(n))&&+n>=r[0]&&+n<=r[1]; }
function siteT(L){ if(!L||typeof L!=='object') return null;
  if(L.dz){ var d=String(L.dz); return (DZ_NG.test(d)||DZ_IG.test(d))&&inR(L.n,DZ_V)?'d'+d+'v'+(+L.n):null; }
  var m=/^(ig)?(\d{1,3})$/.exec(String(L.task==null?'':L.task)); if(!m) return null;
  return m[1]?(inR(m[2],WB_IG)?'wig'+(+m[2]):null):(inR(m[2],WB_NG)?'wng'+(+m[2]):null); }
/* итог «Решаю сам» в тетради (самооценка): r 2 — решил сам, 1 — с подсказкой, 0 — не смог → строки /ev (как wbr в лаборатории: ok — только «решил сам», подсказки — в h; src 0 — заявление студента, не проверка) */
function rateRows(t,r,hints){ if(!T.test(String(t||''))||!(r===0||r===1||r===2)) return [];
  return [{e:'res', t:String(t), ok:r===2, h:r===2?0:Math.max(1,Math.min(3,hints|0)), src:0}]; }

function create(D){ D=D||{};
  var F=D.fetch, api=D.api||function(){ return ''; }, tok=D.tok||function(){ return ''; }, defer=D.defer||function(f){ setTimeout(f,1500); };
  var cfg=null, cfgP=null, qOut=[], qEv=[], at=null, here=null, subs=[], timer=0, sent=0, down=0, cfgAt=0;
  function base(){ var a=String(api()||'').replace(/\/$/,''), t=String(tok()||''); return a&&/^[A-Za-z0-9_-]{20,64}$/.test(t)?{a:a, t:t}:null; }
  function req(method,path,body,keep){ var b=base(); if(!b||!F) return Promise.resolve(null); sent++;
    var h={authorization:'Bearer '+b.t}; if(body!==undefined) h['content-type']='application/json';
    return Promise.resolve().then(function(){ return F(b.a+path,{method:method, headers:h, body:body===undefined?undefined:JSON.stringify(body), credentials:'omit', cache:'no-store', keepalive:!!keep}); })
      .then(function(r){ down=!r||r.status>=500?1:0; if(!r||!r.ok) return null; return r.json().catch(function(){ return null; }); }).catch(function(){ down=1; return null; }); }
  /* конфиг: один раз; без входа — даже не спрашиваем. Сервер не ответил (холодный старт, метро) — спросим ещё, но не чаще раза в минуту */
  /* cfg.own — «сначала сам»: группа преподавателя (server/lib/teacher). Помнится на устройстве, страница ДЗ узнаёт о смене событием */
  function ownSet(on){ try{ var was=localStorage.getItem('nch_own')==='1'; if(was===!!on) return; if(on) localStorage.setItem('nch_own','1'); else localStorage.removeItem('nch_own'); window.dispatchEvent(new Event('nch-own')); }catch(e){} }
  var TALK={t:null, L:[]};
  function conf(){ if(cfg&&cfg.ok===0&&Date.now()-cfgAt>6e4) cfg=cfgP=null; if(cfg) return Promise.resolve(cfg); if(cfgP) return cfgP; if(!base()) return Promise.resolve({out:0, agent:0, bridge:0, ask:0});
    cfgP=req('GET','/api/agent/cfg').then(function(d){ cfgAt=Date.now(); ownSet(d&&d.own===1); cfg=d&&typeof d==='object'?{out:d.out===1?1:0, agent:d.agent===1?1:0, ok:1, bridge:d.bridge===1?1:0, ask:d.ask===1&&d.agent===1?1:0, lead:d.lead===1&&d.ask===1&&d.agent===1?1:0, xfer:xferOf(d.xfer), help:d.help===1&&d.agent===1&&d.out===1?1:0, hush:num(d.hush)?d.hush:0}:{out:0, agent:0, ok:0, bridge:0, ask:0, xfer:null, help:0, hush:0}; return cfg; });
    return cfgP; }
  /* помощь у шага (agent-help.js): где студент, исход, предложение сервера; включена — предложение показывает она одна */
  function toHelp(type,x){ if(D.help) conf().then(function(c){ if(c.help===1) D.help(type,x,c); }); }
  function emitUi(ui){ if(!ui) return; if(ui.state==='offer'&&D.help&&cfg&&cfg.help===1){ D.help('offer',ui.offer,cfg); return; } subs.slice().forEach(function(cb){ try{ cb(ui); }catch(e){} }); }
  function plan(){ if(timer) return; timer=1; defer(function(){ timer=0; flush(); }); }
  function flush(keep){ return conf().then(function(c){
      var on=c.agent===1, out=c.out===1, P=[];
      /* исходы: без out — выбросить (ничего не уходит); с out — плечу 'on' в /ev, остальным в /out */
      var oq=qOut, eq=on?qEv:[]; qOut=[]; qEv=[]; if(!out){ oq=[]; eq=[]; at=null; }   /* без out — ни исходов, ни событий шторки */
      if(on&&(oq.length||eq.length||at)){ var ev=oq.concat(eq);
        for(var i=0;i<ev.length||(i===0&&at);i+=50){ var body={ev:ev.slice(i,i+50)}; if(at&&i===0) body.at=at;
          P.push(req('POST','/api/agent/ev',body,keep).then(function(d){ if(d&&d.ui) emitUi(d.ui); return d; })); if(!ev.length) break; } at=null; }
      else if(oq.length) for(var j=0;j<oq.length;j+=50) P.push(req('POST','/api/agent/out',{ev:oq.slice(j,j+50)},keep));
      return Promise.all(P); }); }
  function push(q,x){ q.push(x); if(q.length>MAXQ) q.splice(0,q.length-MAXQ); plan(); }
  /* исход из addRes */
  function res(id,ok,hints,o){ var R=rows(id,ok,hints,o); if(!R.length) return 0; var q=Date.now().toString(36)+Math.floor(Math.random()*1679616).toString(36);   /* q — номер попытки: ретрай той же пачки сервер склеивает, новая попытка с тем же ответом — отдельная */
    /* не сошлось: вместе с исходом говорим, где студент, — иначе сервер не может предложить помощь (раньше at был пуст) */
    if(!ok&&here&&here.t===R[0].t) at={t:here.t, seed:here.seed, k:here.k};
    R.forEach(function(r,i){ r.q=q+i; push(qOut,r); }); toHelp('res',{t:R[0].t, seed:R[0].seed, ok:!!ok}); return R.length; }
  /* событие шторки: общие поля t, seed, k; did — к какому ходу */
  function ev(e,p,f){ p=p||{}; var x={e:e, t:p.t, seed:p.seed, k:p.k}; if(p.did) x.did=String(p.did); for(var k in f) if(f[k]!==undefined) x[k]=f[k];
    if(!T.test(String(x.t||''))||!Number.isInteger(x.seed)||!Number.isInteger(x.k)) return 0; push(qEv,x); return 1; }
  var M={
    open:function(p,src,full){ return ev('ag_open',p,{src:src==='offer'?'offer':'self', full:full?1:0}); },
    close:function(p,ms,from){ return ev('ag_close',p,{ms:Math.round(ms||0), from:from}); },
    offer:function(p,a,mo){ return ev('ag_offer',p,{a:a, mo:mo}); },
    act:function(p,act,a){ return ev('ag_act',p,{act:act, a:a==='no'?'no':'go'}); },
    conf:function(p,c){ return ev('ag_conf',p,{c:c}); },
    recall:function(p,pick,ms){ return ev('ag_recall',p,{pick:pick, ms:ms==null?undefined:Math.round(ms)}); },
    vis:function(p,ms,why){ return ev('ag_vis',p,{ms:Math.round(ms||0), why:why}); },
    idle:function(p,ms){ return ev('ag_idle',p,{ms:Math.round(ms||0)}); },
    step:function(p,from){ return ev('ag_step',p,{from:from}); },
    pos:function(p,from,to,ms,att){ return ev('ag_pos',p,{from:from, to:to, ms:ms==null?undefined:Math.round(ms), att:att==null?undefined:(att?1:0)}); },
    rul:function(p,w){ return ev('ag_rul',p,{w:w}); },
    /* вопрос студента (AGENT_ASK): только структура — источник (text | voice | btn), длина, тема кнопки уточнения; сам текст — в turn({text}), не в /ev */
    ask:function(p,src,n,tp){
      /* T6: ask(p, {text?, topic?, where?, attempted?, src?}) — сам вопрос: событие ag_ask (структура) + ход /turn; только при ask:1 (AGENT_ASK), иначе null */
      if(src&&typeof src==='object'){ var q=src, text=typeof q.text==='string'?q.text.trim().slice(0,1500):'', top=typeof q.topic==='string'?q.topic:null;
        if(!p||!T.test(String(p.t||''))||!Number.isInteger(p.seed)||!Number.isInteger(p.k)||(!text&&!top)) return Promise.resolve(null);
        return conf().then(function(c){ if(c.ask!==1) return null;
          ev('ag_ask',p,{src:top&&!text?'btn':q.src==='voice'?'voice':'text', n:text?text.length:undefined, tp:top||undefined});
          var b={task:{id:p.t, seed:p.seed}, k:p.k, mode:p.mode==='watch'?'watch':'try'}; if(p.hard===true) b.task.hard=true;
          if(text) b.text=text; if(top) b.topic=top; if(typeof q.where==='string') b.where=q.where.slice(0,48); if(q.attempted===true) b.attempted=true;
          /* разговор с наставником-моделью: последние реплики этой задачи шлёт страница — память сервера между ходами не гарантирована */
          if(c.lead===1&&text){ if(TALK.t!==p.t){ TALK.t=p.t; TALK.L=[]; } if(TALK.L.length) b.hist=TALK.L.slice(-8);
            return M.turn(b).then(function(r){ var x=r&&r.ui, t=x&&typeof x.text==='string'?x.text.trim():''; if(t&&TALK.t===p.t){ TALK.L.push({r:'u',t:text.slice(0,400)},{r:'a',t:t.slice(0,400),m:x.lead&&x.lead.move||null}); if(TALK.L.length>8) TALK.L.splice(0,TALK.L.length-8); } return r; }); }
          return M.turn(b); }); }
      return ev('ag_ask',p,{src:src==='voice'||src==='btn'?src:'text', n:Number.isInteger(n)&&n>=1?Math.min(n,1500):undefined, tp:typeof tp==='string'?tp:undefined}); },
    /* где студент сейчас: следующий /ev несёт at, сервер отвечает ui (предложение в один из 4 моментов или тишина) */
    where:function(p){ if(p===null){ here=null; toHelp('where',null); return 1; }   /* ушёл с задачи: шаг неизвестен, вопросы по задаче не уходят */
      if(!p||!T.test(String(p.t||''))||!Number.isInteger(p.seed)||!Number.isInteger(p.k)) return 0; at={t:p.t, seed:p.seed, k:p.k}; if(p.state&&p.state!=='offer') at.state=p.state;   /* непоказанное предложение прошлого шага — не «шторка открыта»: иначе агент молчал до перезагрузки */
      here={t:p.t, seed:p.seed, k:p.k, hard:p.hard===true, mode:p.mode==='watch'?'watch':'try'}; issue(here); plan(); toHelp('where',M.here()); return 1; },
    /* AGENT_ASK (T6): принимает ли шторка свободные вопросы — синхронно по уже полученному конфигу (до ответа /cfg — false, конфиг спрашивается) */
    probe:function(){ return conf().then(function(c){ return c.xfer?{t:c.xfer.t, seed:c.xfer.seed, text:c.xfer.text}:null; }); },   /* проба «реши сам» недели или null; исход уходит обычным res с этим seed */
    /* наставник-модель ведёт разговор сам: любой вопрос у шага идёт ему, а не заготовкам (new/luka.js) */
    leads:function(){ return !!cfg&&cfg.lead===1; },
    canAsk:function(){ if(!cfg){ conf(); return false; } return cfg.ask===1; },
    /* где студент сейчас (последний where) — для старого чата: вопрос по задаче уходит в шторку */
    here:function(){ return here?{t:here.t, seed:here.seed, k:here.k, hard:here.hard, mode:here.mode}:null; },
    /* ход агента: {task:{id, seed, hard?}, k, mode, text?, act?, offer?, topic?, attempted?} → ответ сервера; ui — подписчикам (topic — кнопка уточнения ui.choices) */
    turn:function(b){ return conf().then(function(c){ if(c.agent!==1) return null; return req('POST','/api/marmelad',Object.assign({about:'agent'},b)).then(function(d){ if(d&&d.ui) emitUi(d.ui); return d; }); }); },
    /* 👍/👎 ответу модели (AGENT_ASK_MODEL; только если в ответе ui.ask.rate) — в кэш выученного агента */
    rate:function(did,good){ return conf().then(function(c){ if(c.agent!==1||typeof did!=='string') return null; return req('POST','/api/marmelad/rate',{about:'agent', decision_id:did, good:good===true}); }); },
    /* шторка (new/shtorka.js): включён ли агент — {agent, ask, bridge}; без входа / 404 / out:0 — нули, запрос конфига тот же (один на вкладку) */
    cfg:function(){ return conf().then(function(c){ return {agent:c.out===1&&c.agent===1?1:0, ask:c.out===1&&c.ask===1?1:0, bridge:c.out===1&&c.bridge===1?1:0}; }); },
    /* помощь у шага и память (AGENT_HELP): ответ сервера или null (выключено, нет связи) */
    help:function(b){ return conf().then(function(c){ return c.help===1?req('POST','/api/agent/help',b):null; }); },
    up:function(){ return !down; },   /* последний запрос дошёл: без связи помощь не предлагаем */
    today:function(d){ return conf().then(function(c){ return c.help===1?req('GET','/api/agent/today'+(d?'?d='+d:'')):null; }); }   /* d — одно ДЗ: ng1, ig3 */,
    onUi:function(cb){ if(typeof cb==='function') subs.push(cb); return function(){ subs=subs.filter(function(x){ return x!==cb; }); }; },
    consent:function(){ return conf().then(function(c){ return c.bridge?req('GET','/api/agent/consent'):null; }); },
    agree:function(ver,lid){ return conf().then(function(c){ return c.bridge?req('POST','/api/agent/consent',{ver:ver, scope:'behavior', lid:lid}):null; }); },
    revoke:function(){ return conf().then(function(c){ return c.bridge?req('POST','/api/agent/consent/revoke',{}):null; }); },
    forget:function(){ return conf().then(function(c){ return c.ok?req('POST','/api/agent/forget',{confirm:true}):null; }); }
  };
  /* выдача варианта: сервер запоминает (t, seed), которые студент увидел; «проверено ядром» — только по выданному (AGENT_ISSUE). Раз на вариант, без ответа */
  var issued={};
  function issue(h){ var key=h.t+'|'+h.seed+(h.hard?'h':''); if(issued[key]) return; issued[key]=1; conf().then(function(c){ if(c.out!==1) return; var b={t:h.t, seed:h.seed}; if(h.hard) b.hard=true; return req('POST','/api/agent/iss',b); }).catch(function(){}); }
  function pushRows(R){ R.forEach(function(r){ push(qOut,r); }); return R.length; }
  return {logged:function(){ return !!base(); }, res:res, push:pushRows, flush:flush, conf:conf, M:M, stats:function(){ return {sent:sent, out:qOut.length, ev:qEv.length}; }}; }

if(typeof module!=='undefined'&&module.exports) module.exports={create:create, rows:rows, objOf:objOf, seedOf:seedOf, siteT:siteT, rateRows:rateRows};
if(root&&root.document){
  /* файл помощи: один раз и только по делу — первая задача или страница РК3 вошедшего при включённом help */
  var HV=2, HQ=null, help=function(type,x,c){ if(root.AGH) return root.AGH.on(type,x,c); if(HQ){ HQ.push([type,x,c]); return; } HQ=[[type,x,c]];
    var d=root.document, l=d.createElement('link'), s=d.createElement('script'); l.rel='stylesheet'; l.href='agent-help.css?v='+HV; s.src='agent-help.js?v='+HV; s.async=true;
    s.onload=function(){ var q=HQ||[]; HQ=[]; if(root.AGH) q.forEach(function(a){ root.AGH.on(a[0],a[1],a[2]); }); }; s.onerror=function(){ HQ=null; };
    d.head.appendChild(l); d.head.appendChild(s); };
  var W=create({help:help, fetch:root.fetch&&root.fetch.bind(root), api:function(){ return root.CLUB_API||''; },
    tok:function(){ try{ var v=root.localStorage.getItem('lk_tok'); try{ return JSON.parse(v)||v||''; }catch(_){ return v||''; } }catch(e){ return ''; } }});
  /* rate(t, r, hints): самооценка задачи сайта → очередь исходов (сервер пишет её как заявление студента, не как проверку) */
  root.AGW={res:W.res, flush:W.flush, site:siteT, rate:function(t,r,h){ return W.push(rateRows(t,r,h)); }};
  root.Marmelad=W.M;
  /* страница РК3 и страница одного ДЗ: «что получается, что повторить сегодня» */
  var hub=function(){ if(/^#\/(ng\/rk3|(ng|ig)\d)$/.test(root.location.hash||'')&&W.logged()) W.conf().then(function(c){ if(c.help===1) help('hub',null,c); }); };
  try{ root.addEventListener('hashchange',hub); if(root.document.readyState==='complete') hub(); else root.addEventListener('load',hub); }catch(e){}
  /* уходит со страницы — дослать очередь (keepalive) */
  try{ root.addEventListener('pagehide',function(){ W.flush(true); }); }catch(e){}
}
})(typeof window!=='undefined'?window:null);
