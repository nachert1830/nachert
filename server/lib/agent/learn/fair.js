/* Ночная сводка по подгруппам и тени (EU AI Act ст. 10, 12, 15; UNESCO): бандит стиля — холдаут против бандита по подгруппам (уровень, устройство, тема),
   тень политики — OPE «политика агента против текущего поведения», выключатель вреда по подгруппам. Только числа, без текста и ПДн.
     night({store, now, rows (lab), hold?, env?, B?}) → {style, shadow, breaker, alarm} и запись ag_cfg 'fair|last' + ag_ix 'fair|ДЕНЬ' (история);
     text(r) — строка для открытого журнала Actions: «ok» / «тревога» и агрегаты подгрупп с ≥ 5 студентами (малые скрыты).
   Единица бутстрэпа — студент (lid лаборатории; связь показа со студентом — событие agint {rid} того же lid). Показ без agint — свой кластер.
   Исходы студента до конца выжигания уровня (первые 20 сверок — ope/groups.js) в оценку по уровню не идут: группа не знает исхода.
   AGENT_BREAKER_SUB: '' — только тревога (по умолчанию); rollback — откат стиля для подгруппы (ag_cfg 'brksub|style'; уровень → всем). */
'use strict';
const AS=require('../store'), G=require('../ope/groups'), OPE=require('../ope'), BRK=require('../safety/breaker'), LIVE=require('./live');
const DAY=864e5, LAST='fair|last';

/* показы бандита стиля с наградой (rw 0|1) → логи для ope/groups.sub */
async function styleLogs(store,rows,now,days,hold){ const lidOf=new Map(), lv=G.levels(rows), tc=G.terciles(lv);
  for(const r of rows||[]) if(r&&r.e==='agint'&&r.rid&&r.lid&&!lidOf.has(String(r.rid))) lidOf.set(String(r.rid),String(r.lid));
  const out=[]; for(const d of AS.days(now-(days||30)*DAY,now)) for(const x of await store.query(AS.IX,'sty|'+d)){
    if(!(x.rw===0||x.rw===1)||x.sa==='off'||!(x.p>0)) continue; const lid=lidOf.get(String(x.r)), L=lid?lv.get(lid):null;
    /* уровень — только если показ после выжигания (иначе исход мог войти в определение уровня) */
    const lvl=L&&x.t>L.until?tc.get(lid):'na';
    out.push({u:lid||'r:'+x.r, g:{lv:lvl, dv:x.dv||'na', tp:x.tp||'na'}, action:x.sa==='hold'?'hold':(x.st||'bandit'), propensity:+x.p, reward:x.rw}); }
  out.cuts=tc.cuts; return out; }
/* бандит («всегда стиль бандита») против холдаута («всегда прежний вид»): веса 1/(1−hold) и 1/hold */
const styleTarget=hold=>(a,l)=>a==='hold'?0:Math.min(1,l.propensity/(1-hold));
const styleBase=()=>(a)=>a==='hold'?1:0;

/* тень: строки 'shp|ДЕНЬ' + исход показа (learn/index.outcomes по rid) → OPE π_агента против текущего (детерминированного) поведения */
async function shadowRows(store,now,days){ const xs=[]; for(const d of AS.days(now-(days||30)*DAY,now)) for(const x of await store.query(AS.IX,'shp|'+d)) xs.push(x); return xs; }
function shadowOpe(xs,outs,opt){ opt=opt||{}; const L=[], agree={n:0, s:0}, rung={}; let N=0;
  for(const x of xs){ N++; const pc={}; (x.cands||[]).forEach(c=>{ pc[c.a]=c.p; }); agree.n++; agree.s+=pc[x.cur]||0; rung[x.rung|0]=(rung[x.rung|0]||0)+1;
    const y=outs.get(String(x.r)); if(y!==0&&y!==1) continue;
    /* журнал — текущее поведение: действие x.cur с propensity 1 (детерминированно); cands журнала — только оно (поддержка проверяется точно) */
    L.push({ctx:{md:x.md, hu:x.hu, pc}, action:x.cur, propensity:1, reward:y, cands:[{action:x.cur, p:1}]}); }
  const acts=[...new Set([].concat(...xs.map(x=>(x.cands||[]).map(c=>c.a))))];
  const r={rows:N, rewarded:L.length, overlap:agree.n?+(agree.s/agree.n).toFixed(4):null, rung};
  if(L.length){ const pi=(a,c)=>c.pc[a]||0;
    const e=OPE.evaluate(L,pi,{actions:acts, key:c=>c.md+'|'+c.hu, B:opt.B||300, seed:5});
    r.current={v:+(L.reduce((s,l)=>s+l.reward,0)/L.length).toFixed(4)};
    r.ips=e.ips; r.snips=e.snips; r.dm=e.dm; r.dr=e.dr; r.ess=e.ess; r.unsupported=e.unsupported; r.warnings=(e.warnings||[]).map(w=>w.code); }
  r.limits='текущее поведение детерминированно (propensity 1): IPS/SNIPS учитывают только массу политики на текущем действии (overlap), '
    +'ценность прочих действий из этого журнала не идентифицируема (DM/DR — экстраполяция модели награды на действия, которых в журнале нет)';
  return r; }

async function night(o){ o=o||{}; const store=o.store, now=o.now||Date.now(), env=o.env||process.env, rows=o.rows||[], B=o.B||500;
  const lc=LIVE.fromEnv(env)||{}, hold=o.hold||lc.hold||0.10, out={at:now};
  try{ const L=await styleLogs(store,rows,now,o.days||30,hold), s=G.sub(L,{target:styleTarget(hold), base:styleBase(), B, seed:3});
    out.style=Object.assign(s,{cuts:L.cuts});
    /* тревога по подгруппам: ДИ с поправкой Бонферрони на число подгрупп с n ≥ 100 (односторонний α = 0,05/m → двусторонний 0,1/m) */
    const m=s.groups.filter(g=>g.dim!=='*'&&g.students>=BRK.SUB.minN).length;
    const s2=m?G.sub(L,{target:styleTarget(hold), base:styleBase(), B, seed:3, alpha:0.1/m}):s;
    out.style.breaker=BRK.subAlarms(s2.groups); }
  catch(e){ out.style={error:String(e.message).slice(0,100)}; }
  try{ const xs=await shadowRows(store,now,o.days||30); if(xs.length) out.shadow=shadowOpe(xs,require('./index').outcomes(rows),{B:Math.min(B,300)}); }
  catch(e){ out.shadow={error:String(e.message).slice(0,100)}; }
  const al=(out.style&&out.style.breaker&&out.style.breaker.alarms)||[]; out.alarm=al.length>0;
  /* откат — только с AGENT_BREAKER_SUB=rollback: подгруппы бандита стиля; уровень на запросе неизвестен → '*' (стиль всем выключен) */
  if(out.alarm&&/^rollback$/i.test(String(env.AGENT_BREAKER_SUB||'').trim())){ const off=[...new Set(al.map(a=>/^lv:/.test(a.key)?'*':a.key))];
    try{ const prev=await store.get('ag_cfg','brksub|style'), all=[...new Set(((prev&&prev.off)||[]).concat(off))];
      await store.put('ag_cfg',{id:'brksub|style', off:all, at:now, why:al.map(a=>a.key+' Δ='+a.d+' [≤ '+a.hi+']').join('; ').slice(0,300)}); out.rollback=all; }catch(e){ out.rollback_error=String(e.message).slice(0,100); } }
  try{ await store.put('ag_cfg',Object.assign({id:LAST},out)); await store.put(AS.IX,Object.assign({h:'fair|'+AS.day(now), r:String(now), t:now},out)); }catch(e){}
  return out; }

/* открытый журнал: ok/тревога и агрегаты без малых подгрупп; ключи подгрупп в тревоге — только если в них ≥ 5 студентов (n ≥ 100 и так) */
function text(r){ if(!r) return 'Подгруппы: нет данных.'; const st=r.style||{};
  const head=r.alarm?'ТРЕВОГА: вред в подгруппе ('+st.breaker.alarms.map(a=>a.key).join(', ')+')'+(r.rollback?' — стиль откатан':' — только тревога (AGENT_BREAKER_SUB)'):'ok';
  const sh=r.shadow&&r.shadow.rows?'; тень политики: записей '+r.shadow.rows+', с исходом '+r.shadow.rewarded+', совпадение с текущим '+(r.shadow.overlap==null?'—':r.shadow.overlap):'';
  return 'Подгруппы: '+head+'. '+(st.error?'стиль: ошибка':G.publicText(st,'Бандит стиля против холдаута'))+sh; }

/* для /api/admin/agent/canary и /api/admin/insights */
async function last(store){ try{ return await store.get('ag_cfg',LAST); }catch(e){ return null; } }
module.exports={night, text, last, styleLogs, styleTarget, styleBase, shadowOpe, shadowRows};
