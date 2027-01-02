/* «Лист ожидания»: «Проверь свой лист» открываем не всем сразу, а случайной доле вошедших студентов. Так делают испытания лекарств, когда отказать
   никому нельзя: получат все, но в разное время. Зачем: если что-то не так, заденет не всех; и видно, стали ли те, у кого экран уже есть,
   ошибаться реже тех, кто ещё ждёт (effect/night.js → ag_cfg 'eff|last'.fp, только средние, без имён).
     bucket(sid) → 0…99 — стабильный жребий, не зависит от группы, вуза и прилежания
     open(sid,t) → открыт ли экран; share(t) → доля, %; allowed(user,t) → ответит ли ему сервер
   PLAN — ступени {at, share}. Доля только растёт: у кого экран появился, у того он не исчезнет. Выключить совсем — share:0 последней строкой или AGENT_FP=0.
   Сама доля со временем не вырастет: следующую ступень добавляем, посмотрев на сводку GET /api/admin/fp. */
'use strict';
const crypto=require('crypto');
const PLAN=Object.freeze([{at:Date.parse('2027-01-02T00:00:00Z'), share:25},
  {at:Date.parse('2027-01-02T12:30:00Z'), share:0}]);   /* владелец закрыл экран для всех: работает только у администратора */
const bucket=sid=>parseInt(crypto.createHash('sha256').update('fp-wave|'+sid).digest('hex').slice(0,8),16)%100;
const step=(t,plan)=>(plan||PLAN).filter(x=>x.at<=t).pop()||null;
const share=(t,plan)=>{ const s=step(t,plan); return s?s.share:0; };
const open=(sid,t,plan)=>bucket(String(sid))<share(t,plan);
/* закрыт для всех (последняя ступень — 0): тогда и по прямой ссылке, и запросом мимо сайта экран отвечает только администратору */
const closed=(t,plan)=>{ const s=step(t,plan); return !!s&&s.share<=0; };
/* может ли этот человек пользоваться экраном */
const allowed=(user,t,plan)=>!!user&&(user.role==='admin'||!closed(t,plan));
/* сравнение: студенты → плечи «экран открыт» и «ждёт» с начала текущей ступени; наблюдения раньше неё не в счёт. null — сравнивать не с кем */
function compare(studs,t,plan){ const s=step(t,plan); if(!s||s.share<=0||s.share>=100) return null; const E=require('../effect');
  const L=studs.map(x=>Object.assign({},x,{arm:open(x.id,t,plan)?'on':'ctl', obs:x.obs.filter(o=>o.t>=s.at)})).filter(x=>x.obs.length);
  const A=E.aggregate(L,{metrics:['lc','xfer','r14','r28'], noCurves:true, allOnly:true}); return {since:s.at, share:s.share, n:A.n, all:A.groups.all}; }
module.exports={bucket,open,closed,allowed,share,step,compare,PLAN};
