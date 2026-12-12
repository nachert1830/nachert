/* Мармелад-2: таблицы агента в хранилище (memory / YDB) и индексы вместо полных сканов.
   Таблицы (создаются идемпотентно в server/tools/deploy.js, ключ — как в COMPOSITE из lib/store/memory.js):
     ag_ev      (h, r)  журнал событий ученика: h = sid, r = время#случайное (learner/events.js)
     ag_dec     id      решения политики; ag_cell id — счётчики апостериоров; ag_cfg id — ρ, счётчики
     ag_dlink   id      связь решения с учеником (decision_id); ag_rw id — заявки награды (идемпотентность)
     ag_mem     id      правила памяти опыта; ag_mem_log (h, r) — журнал переходов: h = 'u|' + правило и 'd|' + день, r = номер записи
     ag_snap    (h, r)  снимки свёртки модели ученика: h = sid, r = 'meta' | 'p.<поколение>.<часть>' (learner/snap.js)
     ag_ix      (h, r)  индексы:
       'pend|ДЕНЬ'  r = время36|id  — решение ждёт награды (удаляется при награде или окончательном пропуске);
       'rew|ДЕНЬ'   r = время36|id  — решение с наградой: копия полей журнала для OPE (день — время награды);
       'sid|УЧЕНИК' r = время36|id  — решения ученика (для credit 'last');
       'mem|СОСТОЯНИЕ' r = id правила.
       'lact|ДЕНЬ'  r = sid — ученик был активен (ночная свёртка снимков; срок хранения privacy/retain разбирает корзину и удаляет её; forget).
       'epl|УЧЕНИК' r = '0' — счётчик ходов строки «в прошлом семестре» (coach); ag_cfg 'seen|УЧЕНИК' — последняя активность, 'late|УЧЕНИК' — поздние события (снимки).
   Ночной проход читает только окна по дням (query по h), а не всю таблицу: стоимость — O(дней + записей в окне). */
'use strict';
const DAY=864e5;
const IX='ag_ix';
const TABLES=['ag_ev','ag_dec','ag_cell','ag_cfg','ag_dlink','ag_rw','ag_mem','ag_mem_log','ag_ix','ag_snap'];
const day=t=>new Date(Math.max(0,+t||0)).toISOString().slice(0,10).replace(/-/g,'');
const t36=t=>Math.max(0,Math.round(+t||0)).toString(36).padStart(9,'0');
/* дни от from до to включительно (не больше max, по умолчанию 400) */
function days(from,to,max){ const out=[], a=Math.floor(from/DAY), b=Math.floor(to/DAY), lim=max||400;
  for(let d=Math.max(a,b-lim+1);d<=b;d++) out.push(day(d*DAY)); return out; }
async function window(store,prefix,from,to){ const out=[]; if(!(to>=from)) return out;
  for(const d of days(from,to)) (await store.query(IX,prefix+'|'+d)).forEach(x=>out.push(x));
  return out; }

const ix={
  /* решение ждёт награды */
  pend:(store,d)=>store.put(IX,{h:'pend|'+day(d.ts), r:t36(d.ts)+'|'+d.id, id:d.id, ts:d.ts}),
  unpend:(store,d)=>store.del(IX,{h:'pend|'+day(d.ts), r:t36(d.ts)+'|'+d.id}),
  pending:(store,from,to)=>window(store,'pend',from,to),
  /* решение получило награду: поля журнала для OPE и памяти (без текста ученика) */
  rewKey:d=>({h:'rew|'+day(d.rts), r:t36(d.rts)+'|'+d.id}),
  rewarded:(store,from,to)=>window(store,'rew',from,to),
  rew:(store,d,extra)=>store.put(IX,Object.assign({h:'rew|'+day(d.rts), r:t36(d.rts)+'|'+d.id, id:d.id, ts:d.ts, rts:d.rts, ctx:d.ctx, action:d.action, p:d.p, rw:d.r, cands:d.cands},extra||{})),   /* rw — награда (r — ключ сортировки) */
  /* решения ученика */
  sid:(store,l,ts)=>store.put(IX,{h:'sid|'+l.sid, r:t36(ts)+'|'+l.id, id:l.id, ts, kc:l.kc||[]}),
  bySid:(store,sid)=>store.query(IX,'sid|'+sid),
  /* состояние правила памяти */
  mem:(store,id,state)=>store.put(IX,{h:'mem|'+state, r:id, id}),
  unmem:(store,id,state)=>store.del(IX,{h:'mem|'+state, r:id}),
  memIds:async(store,state)=>(await store.query(IX,'mem|'+state)).map(x=>x.id)
};

/* индексы по готовым таблицам (снимок, перенос со старого формата): ag_dec, ag_dlink, ag_mem, ag_mem_log без (h, r) */
async function reindex(store,snap){ const links=new Map((snap.ag_dlink||[]).map(l=>[l.id,l])), decs=new Map((snap.ag_dec||[]).map(d=>[d.id,d]));
  for(const d of decs.values()){ if(d.r==null) await ix.pend(store,d); else { const l=links.get(d.id); await ix.rew(store,Object.assign({rts:d.ts},d),l?{sid:l.sid, rules:l.rules||[]}:{}); } }
  for(const l of links.values()){ const d=decs.get(l.id); await ix.sid(store,l,d?d.ts:l.t||0); }
  for(const m of snap.ag_mem||[]) await ix.mem(store,m.id,m.state);
  for(const x of snap.ag_mem_log||[]) for(const h of logKeys(x)) await store.put('ag_mem_log',Object.assign({},x,{h, r:x.id})); }
/* журнал памяти: одна запись — две строки (по правилу и по дню) */
const logKeys=x=>['u|'+x.rule,'d|'+day(x.at)];

module.exports={TABLES, IX, DAY, day, days, t36, window, ix, reindex, logKeys};
