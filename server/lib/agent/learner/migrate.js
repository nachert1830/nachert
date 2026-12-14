/* Модель ученика — перенос истории из лаборатории (только чтение; форматы — server/lib/lab/index.js → clean, clean2; lk/lib/lab.js → EVENTS).
   Строка таблицы lab {id, lid, ts, e, ...} → событие модели (events.js) или null. sid = 'lab:' + lid.
   Исход (ok) — только где его сверил сайт: res с числом с листа (src ≠ 0), gs, dzq pick, dzt, expl, pred, dzchk;
   prov 'kernel', check_id = 'lab:' + id строки (проверка сайтом, не сервером-ядром: owner решает, доверять ли — opt.trust).
   Самоотчёт (self, res src = 0, wbr, chk) — prov 'self', исход только в claim: освоение по нему не двигается.
   Переходы по шагам (stp с m), открытия (open, next, wbs, dzs) — view; reveal — hint глубины full; stp без m (V5 «Сверить») — view с assist h.
   ref по контракту графа: 'rk3:<тема>:<шаг>' | 'dz:<ngN.тема | ngN>:<шаг>' | 'wb:<ngN | igN>:<шаг>'; вне контракта — 'site:<раздел.id>:<шаг>'
   (qmatrix вернёт [] — событие останется в журнале без KC). Целая задача — шаг 'ans'. */
'use strict';
const dzRef=(t,k)=>'dz:'+String(t).replace(':','.')+':'+(k==null?'ans':k);
const solRef=(t,k)=>'site:'+String(t).replace(':','.')+':'+(k==null?'ans':k);
const siteRef=(sec,id,k)=>'site:'+sec+'.'+String(id).replace(/:/g,'.')+':'+(k==null?'ans':k);
const as=h=>Math.max(0,Math.min(3,h|0));
/* тема РК3 или задача сайта (wng68, dng1v7 — server/lib/agent/sites.js): ref шага (k с 0 у сайта, с 1 у РК3 — как в браузере) или всей задачи */
const SITE=/^(?:w(?:ng|ig)\d{1,3}|d(?:ng|ig)\d[v]\d{1,3})$/;
const rkRef=(t,k)=>SITE.test(String(t))?require('../sites').refOf(String(t),k):'rk3:'+t+':'+(k==null?'ans':k);

/* одна строка lab → событие или null. opt.trust: 'kernel' (по умолчанию) | 'browser' (prov browser-kernel — живой приём /api/agent/ev) | 'self' — считать ли сверку сайта проверкой ядра */
function fromLab(row,opt){ opt=opt||{}; if(!row||!row.lid||!Number.isFinite(row.ts)) return null;
  const base={sid:opt.sid||'lab:'+row.lid,t:row.ts}, trust=opt.trust||'kernel', cid=(opt.cid||'lab:')+row.id;   /* opt.sid, opt.cid — живой приём: ученик = аккаунт */
  const out=(ref,kind,o)=>Object.assign({},base,{ref,kind,assist:0,prov:'kernel'},o||{});
  const checked=(ref,kind,ok,o)=>trust==='kernel'||trust==='browser'?out(ref,kind,Object.assign({ok:ok?1:0,check_id:cid},trust==='browser'?{prov:'browser-kernel'}:{},o||{}))
    :out(ref,kind,Object.assign({prov:'self',claim:ok?1:0},o||{}));
  const self=(ref,ok,o)=>out(ref,'attempt',Object.assign({prov:'self',claim:ok?1:0},o||{}));
  const x=row;
  switch(x.e){
    case 'res': { const ref=rkRef(x.t), h=as(x.h);
      return x.src===0?self(ref,x.ok,{assist:h}):checked(ref,'attempt',x.ok,{assist:h}); }
    case 'osr': return checked(rkRef(x.t),'attempt',x.ok);
    case 'pred': return checked(rkRef(x.t,x.k),'predict',x.ok);
    case 'expl': return x.a?null:checked(rkRef(x.t,x.k),'explain',x.ok);
    case 'gs': return checked(siteRef(x.sec,x.id,x.k),'predict',x.ok);
    case 'dzq': return x.a==='pick'?checked(dzRef(x.t,x.k),'predict',x.ok):null;
    case 'dzt': return checked(dzRef(x.t,x.k),'attempt',x.ok);
    case 'dzchk': return checked('dz:'+x.d+(x.n?'.'+x.n:'')+':ans','attempt',x.ok);
    case 'chk': return self('rk3:'+x.t+':ans',x.ok);
    case 'wbr': return self('wb:'+x.c+x.n+':ans',x.r===2,{assist:x.r===1?Math.max(1,as(x.h)):0});
    case 'self': return self(siteRef(x.sec,x.id),x.ok);
    case 'stp': {
      if(!x.m) return out('rk3:'+x.t+':'+x.k,'view',{prov:'self',assist:as(x.h)});
      const ref=x.m==='dz'?dzRef(x.t,x.k):x.m==='sol'?solRef(x.t,x.k):'rk3:'+x.t+':'+x.k;
      return out(ref,'view',{prov:'self'}); }
    case 'reveal': return x.sec?out(siteRef(x.sec,x.id),'hint',{prov:'self',assist:3})
      :(x.t?out('rk3:'+x.t+':ans','hint',{prov:'self',assist:3}):null);
    case 'open': case 'next': return out(siteRef(x.sec,x.id),'view',{prov:'self'});
    case 'wbs': return out('wb:'+x.c+x.n+':ans','view',{prov:'self'});
    case 'dzs': return out('dz:'+x.d+'.'+x.n+':ans','view',{prov:'self'});
    case 'watch': return x.t?out('rk3:'+x.t+':ans','view',{prov:'self'}):null;
    default: return null; } }

/* все строки → события по времени; recorded_at = ts строки (тогда сервер о нём узнал) */
function fromLabRows(rows,opt){ return (rows||[]).map(r=>{ const e=fromLab(r,opt); return e&&{ev:e,recorded_at:r.ts}; }).filter(Boolean)
  .sort((a,b)=>a.ev.t-b.ev.t); }

module.exports={fromLab,fromLabRows};
