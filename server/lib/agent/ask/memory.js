/* Мармелад-2, T5: память и персонализация ответа на вопрос. Флаг AGENT_ASK_MEM (вдобавок к AGENT_ASK; по умолчанию выкл.:
   модуль не грузится, ответы — как в T4).
   1. Профиль (profile) — из модели ученика (learner: исходы, проверенные ядром; они пишутся и без согласия) и, при согласии, из сигналов вопросов:
        focus — самый слабый из уже встречавшихся KC шага (p < thr); forgot — по нему были успехи, но давно (≥ суток) и сейчас p < thr («подзабыл»);
        base  — освоенный KC (p ≥ thr) среди KC шага и их опор — опора объяснения («через то, что уже умеешь»);
        past  — последний эпизод ошибки ядра на KC шага (id ошибки → название из графа) — «в прошлый раз ты …»;
        doubt — слабый сигнал незнания KC из вопросов (не понял / не знаю / уточнение / 👎), только при согласии.
      Всё — коды и названия графа; текста студента здесь нет.
   2. Сигналы вопросов (note, rate) — ТОЛЬКО при действующем согласии (bridge/ → consented, scope behavior); без согласия ничего не пишется.
      Хранится только структура: ag_ix, h = 'amem|'+sid:
        r 'k|'+KC — {kc, n вопросов, lost «не понял шаг», unk «не знаю»/нет опоры, clar уточнение, up/down 👍/👎, t, exp};
        r 'd|'+decision_id — {kc, t, exp} — связь ответа с KC для 👍/👎.
      Текст вопроса и ответа не хранится никогда. Освоение KC (learner) сигналы не двигают: самоотчёт и текст не измерение.
   3. revoke(sid) — удалить все строки 'amem|'+sid (отзыв согласия; privacy/forget стирает их по префиксу). */
'use strict';
const LR=require('../learner');
const SM=require('../tools/smart');

const IX='ag_ix', DAY=864e5, TTL=365*DAY, DTTL=30*DAY;
const ID=/^[A-Za-z0-9_.:\/#@|-]{1,120}$/, DID=/^[A-Za-z0-9|._-]{1,64}$/;
const enabled=env=>/^(1|on|true|yes)$/i.test(String((env||process.env).AGENT_ASK_MEM||''))&&/^(1|on|true|yes)$/i.test(String((env||process.env).AGENT_ASK||''));
const lc=s=>String(s||'').replace(/^./,c=>c.toLowerCase());
const norm=s=>String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9]+/g,' ').trim();
/* первое предложение названия ошибки, не длиннее n знаков (по границе слова), без точки в конце; заготовки обозначений графа («…′») убираются */
/* T6: заготовка «…′» уходит вместе со знаком отношения при ней (⟂ ∥ ∩ ∈ =), висячий знак без обозначений с двух сторон — тоже;
   обрезанное «…» название — до последней границы фразы */
const OP='[⟂∥∩∈⊂=×]', LBL=/^(?=\S*[A-Za-zΑ-Ωα-ω0-9])[A-Za-zΑ-Ωα-ω0-9₀-₉′″‴']{1,8}[,.;:]?$/;
function tidy(t){ let s=String(t||'');
  const cut=/[^\s…]…\s*$/.test(s); if(cut){ s=s.replace(/\S*…\s*$/,''); const i=Math.max(s.lastIndexOf(','),s.lastIndexOf(';'),s.lastIndexOf(':'),s.lastIndexOf(' — '));
    if(i>40) s=s.slice(0,i); }
  s=s.replace(new RegExp('\\s*'+OP+'?\\s*\\S*…\\S*','g'),' ').replace(new RegExp('\\S*…\\S*\\s*'+OP+'?','g'),' ');
  const w=s.split(/\s+/).filter(Boolean); s=w.filter((x,i)=>!(new RegExp('^'+OP+'$').test(x)&&!(LBL.test(w[i-1]||'')&&LBL.test(w[i+1]||'')))).join(' ');
  return s.replace(/\s+([,.;:])/g,'$1').replace(/([,;:—])(\s*[,;:—])+/g,'$1').replace(/\s+/g,' ').trim(); }
function brief(t,n){ n=n||120; let s=tidy(t);
  s=(s.split(/[.!?](?=\s+[А-ЯЁA-Z«]|\s*$)/)[0]||'').trim().replace(/^[\s,;:—–⟂-]+/,'').replace(/[.!?\s]+$/,'');
  if(s.length>n){ s=s.slice(0,n); const i=s.lastIndexOf(' '); if(i>40) s=s.slice(0,i); s=s.replace(/[\s,;:—–-]+$/,''); }
  return /…/.test(String(t||''))&&!whole(s)?'':s; }
/* после вырезания заготовок фраза цела: ≥ 3 слов, нет висячих предлогов и союзов (иначе — общая строка без названия) */
const FW='на|по|от|в|во|и|или|с|к|над|под|через|до|для|из|у|где|строго';
const whole=s=>s.split(' ').length>=3&&!new RegExp('(^|\\s)('+FW+')(\\s+('+FW+')(\\s|$)|$)','i').test(s);

/* строки персонализации (шаблоны; только названия графа). do — действие планировщика, intent — намерение */
function lines(me,x){ x=x||{}; const L=[]; if(!me) return L;
  if(me.past&&(x.do==='explain'||x.intent==='lost')) L.push(me.past.title?'В прошлый раз здесь ты ошибся: '+lc(me.past.title)+'.':'В прошлый раз на этом шаге была ошибка — проверь его внимательнее.');
  if(x.do==='explain'){
    if(me.forgot&&me.focus&&me.base) L.push('«'+me.focus.title+'» ты уже проходил, но подзабыл — вспомни через «'+me.base.title+'»: это ты уже умеешь.');
    else if(me.base&&(me.focus||me.doubt>=1)) L.push('Опирайся на то, что ты уже умеешь: «'+me.base.title+'».'); }
  return L.slice(0,2); }


/* create({store, learner, kg, consent(sid) → bool, now}) */
function create(o){ o=o||{}; const store=o.store, learner=o.learner, kg=o.kg||require('../kg'), now=o.now||Date.now;
  if(!store) throw new Error('ask/memory: store');
  const consent=typeof o.consent==='function'?async sid=>{ try{ return !!(await o.consent(String(sid))); }catch(e){ return false; } }:async()=>false;
  const H=sid=>'amem|'+sid, title=id=>{ const n=kg.node(id); return n&&n.title?String(n.title):null; };

  /* KC, к которому относится вопрос: тема базы совпала с названием KC шага — он; иначе слабый KC шага (focus); иначе первый KC шага (как ctxOf) */
  function kcOf(F,topic,focus){ const L=(F&&F.kcs)||[]; if(!L.length) return null;
    const u=topic?SM.unit(topic):null, t=u?norm(u.title):'';
    const hit=t?L.find(n=>norm(n.title)===t):null; return hit?hit.id:focus||L[0].id; }

  async function signals(sid,ids){ const out={}; if(!sid||!await consent(sid)) return out;
    for(const x of await store.query(IX,H(sid))) if(/^k\|/.test(String(x.r))&&ids.indexOf(x.kc)>=0) out[x.kc]=x;
    return out; }
  const doubtOf=x=>x?(x.lost|0)+(x.unk|0)+(x.clar|0)*0.5+Math.max(0,(x.down|0)-(x.up|0)):0;

  /* profile(sid, F (runtime/excerpt.facts), {topic}) → {focus, forgot, base, past, doubt, kc} | null */
  async function profile(sid,F,op){ op=op||{}; if(!sid||!F||!learner) return null;
    const ids=(F.kcs||[]).map(n=>n.id), pre=[...new Set(ids.flatMap(id=>(kg.kcPrerequisites?kg.kcPrerequisites(id):[])||[]).concat((F.prerequisites||[]).map(n=>n.id)))];
    const {S,P,t}=await learner.snapshot(sid), T=t/DAY, thr=P.thr||0.8;
    const pOf=id=>S.kc[id]&&S.kc[id].n>0?LR.pKC(S,id,T,P):null;
    const seen=ids.map(id=>({id, p:pOf(id)})).filter(x=>x.p!=null).sort((a,b)=>a.p-b.p);
    const f=seen.find(x=>x.p<thr)||null, c=f?S.kc[f.id]:null;
    const forgot=!!(f&&c&&c.s>0&&c.last!=null&&t-c.last>=DAY);
    const base=[...new Set(ids.concat(pre))].filter(id=>!f||id!==f.id).map(id=>({id, p:pOf(id)})).filter(x=>x.p!=null&&x.p>=thr&&title(x.id))
      .sort((a,b)=>b.p-a.p)[0]||null;
    const own=new Set(ids), errs=new Set((kg.errorsOf&&F.ref?kg.errorsOf(F.ref):[])||[]);
    const ep=(S.ep||[]).filter(e=>e.t<=t&&((e.kc||[]).some(k=>own.has(k))||errs.has(e.err))&&title(e.err));
    const e=ep.length?ep.reduce((a,b)=>b.t>a.t?b:a):null;
    const kc=kcOf(F,op.topic,f&&f.id), sg=await signals(sid,ids), doubt=doubtOf(sg[kc]);
    return {kc, focus:f?{id:f.id, title:title(f.id)||f.id, p:Math.round(f.p*100)/100}:null, forgot,
      base:base?{id:base.id, title:title(base.id)}:null, past:e?{err:e.err, title:brief(title(e.err)), t:e.t}:null, doubt}; }

  /* note(sid, {kc, intent, do, decision_id}) → {saved} — сигнал вопроса; только при согласии, только структура */
  async function note(sid,x){ x=x||{}; if(!sid||!x.kc||!ID.test(String(x.kc))||!await consent(sid)) return {saved:false};
    if(x.intent==='off'||x.intent==='answer') return {saved:false};   /* не по курсу / просьба ответа — не сигнал о навыке */
    const t=now(), key={h:H(sid), r:'k|'+x.kc}, cur=(await store.get(IX,key))||{};
    const row=Object.assign(key,{kc:String(x.kc), n:(cur.n|0)+1, lost:(cur.lost|0)+(x.intent==='lost'?1:0),
      unk:(cur.unk|0)+(x.do==='unknown'?1:0), clar:(cur.clar|0)+(x.do==='clarify'?1:0), up:cur.up|0, down:cur.down|0, t, exp:t+TTL});
    await store.put(IX,row);
    if(x.decision_id&&DID.test(String(x.decision_id))) await store.put(IX,{h:H(sid), r:'d|'+x.decision_id, kc:String(x.kc), t, exp:t+DTTL});
    return {saved:true}; }

  /* rate(sid, decision_id, good) → {saved} — 👍/👎 ответа как сигнал по KC; только при согласии */
  async function rate(sid,did,good){ if(!sid||!DID.test(String(did||''))||!await consent(sid)) return {saved:false};
    const d=await store.get(IX,{h:H(sid), r:'d|'+did}); if(!d||!d.kc) return {saved:false};
    const key={h:H(sid), r:'k|'+d.kc}, cur=await store.get(IX,key); if(!cur) return {saved:false};
    await store.update(IX,key,good?{up:(cur.up|0)+1}:{down:(cur.down|0)+1}); await store.del(IX,{h:H(sid), r:'d|'+did});
    return {saved:true}; }

  async function revoke(sid){ let n=0; for(const x of await store.query(IX,H(String(sid)))){ try{ await store.del(IX,{h:x.h, r:x.r}); n++; }catch(e){} } return {deleted:n}; }
  async function dump(sid){ return store.query(IX,H(String(sid))); }

  return {profile, lines, note, rate, revoke, dump, kcOf, consent}; }

module.exports={create, enabled, brief, lines, tidy};
