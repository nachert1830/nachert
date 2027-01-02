/* Мармелад-2: право на забвение (152-ФЗ, ст. 14 и 21) и срок хранения данных ученика.
     forget(store, sid, {now?, salt?, sweep? true, learners?, features?}) → {deleted, stripped, by:{таблица: n}}
       стирает всё, что агент хранит по ученику: журнал (ag_ev), снимки и счётчик поздних (ag_snap, ag_cfg 'late|'), отметку активности
       ('seen|', 'lact|ДЕНЬ'), связи решений (ag_dlink) и их индексы ('sid|'), события шторки и признаки ('ui|'), согласие и его журнал
       ('cons|', 'consl|'), связи моста ('bsid|', 'blid|', 'bkey|', 'bpos|'), счётчик строк эпизодов ('epl|'), память вопросов ('amem|'), шаги рантайма ('stp|'), память диалога ('dlg|' + псевдоним, ask/sw/memo.js)
       и псевдоним ученика в отметках варианта ('vac|', 'sus|' — sha256(соль|sid), runtime/ledger.js).
       Обезличивается (поле sid убирается, строка остаётся): индекс награды 'rew|ДЕНЬ' — решения политики и награда нужны OPE и памяти опыта
       как статистика многих учеников; сами решения (ag_dec), ячейки (ag_cell), заявки (ag_rw) и правила памяти опыта (ag_mem, ag_mem_log)
       sid не содержат и остаются.
       sweep — после адресного удаления пройти все таблицы агента (scanPage) и удалить / обезличить всё, где sid или псевдоним — целый
       токен ключа или значения (защита от ключей, которых этот модуль не знает). Удаление редкое — полный проход допустим.
       learners / features — экземпляры процесса: их кэши по ученику сбрасываются (drop).
     touch(store, sid, t) — отметка последней активности ('seen|' + sid в ag_cfg): по ней работает срок хранения.
     retain(store, {now, days, back?}) → {forgot, lact} — ученики без активности дольше days суток забываются целиком (forget).
       Без сканов: читаются корзины индекса активности 'lact|ДЕНЬ' (r = sid; learner пишет раз в день) за дни (now − days − back, now − days];
       ученик из корзины, чья последняя активность ('seen|' + sid) старше срока, забывается; корзина после разбора удаляется
       (кто был активен позже — есть в более свежих корзинах). back — сколько суток догонять пропущенные ночи (DEF.lactBack).
       Срок — параметр (AGENT_RETAIN_DAYS, по умолчанию DEF.days). */
'use strict';
const crypto=require('crypto');
const AS=require('../store'), SN=require('../learner/snap');
const IX=AS.IX, DAY=864e5;
const DEF=Object.freeze({days:3*365, lactBack:30, salt:require('../runtime/ledger').DEF.salt});
/* обезличиваются (поле убирается), а не удаляются: статистика многих учеников */
const STRIP_H=/^(rew)\|/;
/* ключи ag_ix по ученику: h = префикс + sid */
const BY_SID=['sid','ui','cons','consl','bsid','bkey','bpos','epl','boss','cold','rcp','amem','efw','xfr','efk','hush','fp','card'];   /* amem — память вопросов (ask/memory.js, T5); efw, xfr, efk — метрики эффекта (effect/probe.js); fp — «Мои пробелы» (fp/book.js); card — медкарта наставника (ask/lead.js) */

/* тот же псевдоним, что у учёта варианта (runtime/ledger.js; соль — AGENT_HASH_SALT) */
const alias=(sid,salt)=>'a_'+crypto.createHash('sha256').update(String(salt||DEF.salt)+'|'+String(sid)).digest('hex').slice(0,12);
const toks=s=>String(s).split(/[|]/);
/* значение содержит sid (или псевдоним) целым токеном */
function hit(v,ids){ if(v==null) return false;
  if(typeof v==='string') return ids.has(v)||toks(v).some(t=>ids.has(t))||(v.indexOf('#')>0&&ids.has(v.split('#')[0]));
  if(Array.isArray(v)) return v.some(x=>hit(x,ids));
  if(typeof v==='object') return Object.keys(v).some(k=>hit(v[k],ids));
  return false; }
/* убрать вхождения из значения: поле-строка → undefined, массив — без них, объект — рекурсивно */
function strip(v,ids){ if(typeof v==='string') return hit(v,ids)?undefined:v;
  if(Array.isArray(v)) return v.filter(x=>!hit(x,ids)).map(x=>strip(x,ids));
  if(v&&typeof v==='object'){ const o={}; Object.keys(v).forEach(k=>{ const x=strip(v[k],ids); if(x!==undefined) o[k]=x; }); return o; }
  return v; }
const keyOf=(t,x)=>AS_COMPOSITE.has(t)?{h:x.h, r:x.r}:x.id;
const AS_COMPOSITE=new Set(['ag_ev','ag_mem_log','ag_ix','ag_snap']);

async function forget(store,sid,o){ o=o||{}; sid=String(sid); if(!sid) throw new Error('forget: sid');
  const by={}, n=t=>{ by[t]=(by[t]||0)+1; }; let deleted=0, stripped=0;
  const del=async(t,key)=>{ try{ await store.del(t,key); deleted++; n(t); }catch(e){} };
  /* 1. журнал ученика и снимки */
  for(const x of await store.query('ag_ev',sid)) await del('ag_ev',{h:x.h, r:x.r});
  deleted+=await SN.drop(store,sid); by.ag_snap=(by.ag_snap||0)+1;
  await del('ag_cfg','late|'+sid); await del('ag_cfg','seen|'+sid);
  /* 2. связи решений: ag_dlink по индексу 'sid|'; индекс награды 'rew|' — обезличить */
  for(const l of await store.query(IX,'sid|'+sid)){ const d=await store.get('ag_dec',l.id), L=await store.get('ag_dlink',l.id);
    if(L&&String(L.sid)===sid) await del('ag_dlink',l.id);
    if(d&&d.rts!=null){ const k=AS.ix.rewKey(d), row=await store.get(IX,k); if(row&&row.sid!=null&&String(row.sid)===sid){ await store.update(IX,k,{sid:undefined}); stripped++; } } }
  /* 3. мост: связь браузера с учеником (blid|lid) — по обратной связи */
  for(const b of await store.query(IX,'bsid|'+sid)){ const L=await store.get(IX,{h:'blid|'+b.lid, r:'0'}); if(L&&String(L.sid)===sid) await del(IX,{h:'blid|'+b.lid, r:'0'}); }
  /* 4. все строки ag_ix с h = префикс|sid */
  for(const p of BY_SID) for(const x of await store.query(IX,p+'|'+sid)) await del(IX,{h:x.h, r:x.r});
  /* память диалога сэндвича (ask/sw/memo.js, S4): 'dlg|' + псевдоним ученика */
  for(const x of await store.query(IX,'dlg|'+alias(sid,o.salt))) await del(IX,{h:x.h, r:x.r});
  /* 5. индекс активности по дням */
  const now=o.now!=null?o.now:Date.now();
  /* полный проход ниже их и так найдёт; без него — по дням (у retain старые корзины уже разобраны: lactDays 0) */
  const lb=o.sweep!==false?0:o.lactDays!=null?o.lactDays:DEF.days+DEF.lactBack;
  if(lb>0) for(const d of AS.days(now-lb*DAY,now,lb+1)){ const k={h:'lact|'+d, r:sid}; if(await store.get(IX,k)) await del(IX,k); }
  /* 6. полный проход: ключи, которых адресное удаление не знает (шаги рантайма 'stp|sid|…', псевдоним в 'vac|' / 'sus|') */
  /* отметки ученика в общей статистике ошибок (coach/engage.js → createNorm: 'nrm|KC', r 'u|метка[|ошибка]'); счётчики n — статистика, остаются */
  const nu=require('../coach/engage').hash((o.salt||'nrm')+'|'+sid).toString(36), isNrm=x=>/^nrm\|/.test(String(x.h))&&String(x.r).split('|')[0]==='u'&&String(x.r).split('|')[1]===nu;
  if(o.sweep!==false){ const ids=new Set([sid,alias(sid,o.salt)]);
    for(const t of AS.TABLES){ let cur=null;
      do{ let page; try{ page=await store.scanPage(t,cur,1000); }catch(e){ break; } cur=page.next;
        for(const x of page.items){ if(t===IX&&isNrm(x)){ await del(t,{h:x.h, r:x.r}); continue; }
          if(!hit(x,ids)) continue;
          const keyHit=hit(x.id,ids)||hit(x.h,ids)||hit(x.r,ids);
          if(keyHit||!(t===IX&&STRIP_H.test(String(x.h))||['ag_dec','ag_cell','ag_rw','ag_mem','ag_mem_log','ag_cfg'].indexOf(t)>=0)){ await del(t,keyOf(t,x)); continue; }
          /* обезличить: поля с вхождением — убрать / отфильтровать */
          const set={}; Object.keys(x).forEach(f=>{ if(f==='id'||f==='h'||f==='r'||!hit(x[f],ids)) return; set[f]=strip(x[f],ids); });
          if(Object.keys(set).length){ await store.update(t,keyOf(t,x),set); stripped++; n(t+':strip'); } } }
      while(cur); } }
  for(const L of o.learners||[]) if(L&&typeof L.drop==='function') L.drop(sid);
  for(const F of o.features||[]) if(F&&typeof F.drop==='function') F.drop(sid);
  return {deleted, stripped, by}; }

const touch=(store,sid,t)=>store.put('ag_cfg',{id:'seen|'+sid, sid:String(sid), t});

/* срок хранения: забыть учеников без активности дольше days суток (корзины индекса активности по дням, без сканов) */
async function retain(store,o){ o=o||{}; const now=o.now!=null?o.now:Date.now(), days=o.days!=null?+o.days:DEF.days, back=o.back!=null?+o.back:DEF.lactBack;
  if(!(days>0)) throw new Error('retain: days > 0'); const out={forgot:0, lact:0}, cut=now-days*DAY, done=new Set();
  for(const d of AS.days(cut-back*DAY,cut,back+1)){ const rows=await store.query(IX,'lact|'+d);
    for(const x of rows){ const sid=String(x.r); if(!done.has(sid)){ done.add(sid); const s=await store.get('ag_cfg','seen|'+sid);
        if(!s||+s.t<cut){ await forget(store,sid,Object.assign({},o,{now, sweep:o.sweep===true, lactDays:0})); out.forgot++; } }
      await store.del(IX,{h:x.h, r:x.r}).catch(()=>{}); out.lact++; } }
  return out; }

module.exports={DEF, forget, touch, retain, alias, hit};
