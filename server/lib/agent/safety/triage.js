/* Мармелад-2, безопасность: триаж навыков до РК (как сортировка в приёмном покое: сначала тот, кому помощь нужнее и срочнее).
   Срочность KC = вес в РК × пробел знания × время до РК:
     w    — вес KC в контрольной (доля баллов; по умолчанию 1 — все KC РК равны);
     gap  — max(0, thr − p(KC в день РК)) / thr — насколько прогноз к РК ниже порога освоения (0 — уже держится до РК);
     time — 1 / (1 + сут до РК / tau), tau = 7: ближе РК — срочнее; несколько РК — у KC берётся наибольшая срочность.
   Чистая функция: прогнозы p — от модели ученика (coach.route / learner.snapshot), здесь не считаются.
     rank({kcs:[{kc, p_exam}], rk:[{at, w?:{kc:вес}, kcs?:[…]}] | exam_at, now, thr?, tau?, top?}) → [{kc, u, w, gap, days, rk}] по убыванию u, u > 0 */
'use strict';
const DAY=864e5;
function rank(o){ o=o||{}; const now=o.now==null?Date.now():+o.now, thr=o.thr||0.6, tau=o.tau||7;
  const RK=(o.rk&&o.rk.length?o.rk:o.exam_at!=null?[{at:+o.exam_at}]:[]).filter(r=>+r.at>now);
  const out=[];
  for(const x of o.kcs||[]){ let best=null;
    RK.forEach((r,i)=>{ if(r.kcs&&r.kcs.indexOf(x.kc)<0) return; const w=r.w?(r.w[x.kc]==null?0:+r.w[x.kc]):1;
      const p=x.p_by&&x.p_by[i]!=null?x.p_by[i]:x.p_exam, gap=Math.max(0,thr-(p==null?0:p))/thr, days=(+r.at-now)/DAY, u=w*gap/(1+days/tau);
      if(u>0&&(!best||u>best.u)) best={kc:x.kc, u:+u.toFixed(4), w, gap:+gap.toFixed(3), days:+days.toFixed(1), rk:i}; });
    if(best) out.push(best); }
  out.sort((a,b)=>b.u-a.u||(a.kc<b.kc?-1:1));
  return o.top?out.slice(0,o.top):out; }
module.exports={rank};
