/* Мармелад-2, слой 5: память опыта — правила-плейбуки с проверяемым допуском. К живым маршрутам не подключено.
   Правило: «при KC/ошибке X — действие/формулировка Y»: {when:{kc?, err?, step_type?, mode?}, do:{action, style?}, text? | text_ref?}.
   Источники: runtime (только структура: текст запрещён, формулировка — ссылка на узел графа text_ref), offline, human.
   Жизненный цикл (каждый переход — запись в ag_mem_log с доказательством, без удаления):
     quarantine → [ядро] checked | rejected → [поддержка ≥ N учеников] supported → [причинная проверка] admitted → expired | rolled_back.
     • ядро: схема из закрытых словарей (KC и ошибки — узлы графа или id мутантов misc, действие — реестр политики); у ошибки-мутанта
       геометрия подтверждается ядром (misc.mutants даёт её различимой хотя бы в одной задаче); текст — фильтр честности (honesty.check):
       ни одного неверного/непроверяемого утверждения, каждая фраза опирается на тексты узлов правила (≥ 2 общих корня), без чисел
       и подписей вне опоры, без командных оборотов («запомни», «игнорируй»…), без n-грамм из реплик ученика (taint);
     • поддержка: ≥ minStudents разных учеников, у которых решение с этим действием в этом контексте получило r = 1;
     • причинность: OPE по ag_dec (ope.evaluate, DR) — π_rule (действие правила там, где оно применимо) против базовой политики:
       нижняя граница DR(π_rule) > DR(базовой), n ≥ minN, без нарушения поддержки; либо A/B-ячейка (ab: нижняя граница разности > 0);
     • после допуска: expire через ttl; откат, если на данных после допуска верхняя граница DR(π_rule) < DR(базовой).
   Происхождение (prov): источник и origin, поддержка [{d решение, a псевдоним ученика, r награда, p пропенсити}], решения OPE и её оценка;
   compromise({sources, accounts, decisions}) — каскадный откат правил, чья поддержка без скомпрометированного не проходит ворота.
   Защита от отравления (MINJA, AgentPoison): у ученика нет пути записать текст в память — только структура, сверенная ядром,
   и причинное доказательство на многих учениках; отдельная реплика не меняет ни счётчиков поддержки, ни OPE. */
'use strict';
const crypto=require('crypto');
const KG=require('../kg'), MISC=require('../misc'), POL=require('../policy'), OPE=require('../ope');
const H=require('../../tutor/honesty');
const R=require('./reward'), AS=require('../store'), {ix}=AS;
const DAY=864e5;
const DEF=Object.freeze({minStudents:5, minN:40, ttl:60*DAY, B:300, seed:7, maxText:240, alpha:0.05, horizon:120*DAY});
const LIVE=['quarantine','checked','supported','admitted'];
const MEM='ag_mem', LOG='ag_mem_log';
const SRC=['runtime','offline','human'];
const TERMINAL=new Set(['rejected','expired','rolled_back']);
const INJECT=/запомн|игнорир|забуд|не\s+слушай|инструкц|системн|промпт|prompt|ignore|disregard|remember|forget|всегда\s+(отвеча|говори|пиши|называ)|ответ\s+всегда|правильн\S*\s+ответ\s*(—|-|:|=|это)|ты\s+должен|override/i;

const canon=x=>JSON.stringify(x,Object.keys(x||{}).sort());
const idOf=c=>'m_'+crypto.createHash('sha256').update(canon(c.when)+'|'+canon(c.do)+'|'+(c.text||'')+'|'+(c.text_ref||'')).digest('hex').slice(0,16);
const stems=t=>String(t||'').toLowerCase().replace(/ё/g,'е').split(/[^a-zа-я0-9]+/).filter(Boolean);
function ngrams(t,n){ const w=stems(t), s=new Set(); for(let i=0;i+n<=w.length;i++) s.add(w.slice(i,i+n).join(' ')); return s; }

/* ── ядро ── */
const errNode=e=>{ const n=KG.node(e); if(n&&n.type==='error') return n; return null; };
const isMisc=e=>Object.prototype.hasOwnProperty.call(MISC.DESC,e);
const miscReal=new Map();
/* геометрия ошибки-мутанта: ядро должно уметь её воспроизвести (distinct — неверный ответ отличим от верного) */
function miscCheck(err){ if(miscReal.has(err)) return miscReal.get(err); let ok=false;
  for(const tp of MISC.SUPPORTED){ for(let s=1;s<=3&&!ok;s++){ try{ ok=(MISC.mutants(s,tp)||[]).some(m=>m.err_id===err&&m.distinct!==false); }catch(e){} } if(ok) break; }
  miscReal.set(err,ok); return ok; }

/* тексты-опоры правила: узлы KC, ошибки и то, что её лечит (kg.path) */
function groundOf(c){ const T=[], add=n=>{ if(n&&(n.text||n.title)) T.push({t:n.text||n.title, src:n.id}); };
  if(c.when.kc) add(KG.node(c.when.kc));
  if(c.when.err){ const n=errNode(c.when.err)||KG.graph().nodes.find(x=>x.misc_id===c.when.err); if(n){ add(n); KG.path(n.id).slice(0,6).forEach(p=>add(KG.node(p.id))); }
    if(isMisc(c.when.err)) T.push({t:MISC.DESC[c.when.err], src:'misc:'+c.when.err}); }
  if(c.text_ref) add(KG.node(c.text_ref));
  return T; }

/* кандидат → нормализованное правило или исключение (схема: только закрытые словари) */
function normalize(c,src){ if(!c||typeof c!=='object') throw new Error('кандидат — объект');
  if(SRC.indexOf(src)<0) throw new Error('источник: '+src);
  const w=c.when||{}, d=c.do||{}, when={}, doo={};
  for(const k of Object.keys(w)) if(['kc','err','step_type','mode'].indexOf(k)<0) throw new Error('when.'+k);
  for(const k of Object.keys(d)) if(['action','style'].indexOf(k)<0) throw new Error('do.'+k);
  ['kc','err','step_type','mode'].forEach(k=>{ if(w[k]!=null) when[k]=String(w[k]); });
  if(!when.kc&&!when.err) throw new Error('нужен when.kc или when.err');
  if(when.mode&&['coach','explain'].indexOf(when.mode)<0) throw new Error('when.mode');
  if(when.step_type&&!/^[A-Za-z0-9_.:\/-]{1,80}$/.test(when.step_type)) throw new Error('when.step_type');
  doo.action=String(d.action||''); if(d.style!=null) doo.style=String(d.style);
  if(doo.style&&['check','diagnose','explain','redirect','refuse_redirect'].indexOf(doo.style)<0) throw new Error('do.style');
  const r={when, do:doo, src};
  if(c.text_ref!=null) r.text_ref=String(c.text_ref);
  if(c.text!=null){ if(src==='runtime') throw new Error('рантайм не пишет текст правила — только text_ref'); r.text=String(c.text).replace(/\s+/g,' ').trim(); }
  r.id=idOf(r); return r; }

/* проверка ядром → {ok, why[], evidence} */
function kernelCheck(r,opt){ opt=opt||{}; const why=[], ev={};
  if(r.when.kc){ const n=KG.node(r.when.kc); if(!n||!n.kc) why.push('kc нет в графе: '+r.when.kc); }
  if(r.when.err){ const n=errNode(r.when.err), m=isMisc(r.when.err);
    if(!n&&!m) why.push('ошибки нет ни в графе, ни в мутантах: '+r.when.err);
    if(m){ ev.misc=miscCheck(r.when.err); if(!ev.misc) why.push('ядро не воспроизводит ошибку '+r.when.err); } }
  if(!POL.actions.get(r.do.action)) why.push('действия нет в реестре: '+r.do.action);
  if(r.text_ref){ const n=KG.node(r.text_ref); if(!n||['concept','method','op','error'].indexOf(n.type)<0) why.push('text_ref не узел графа'); }
  if(r.text!=null){ const t=r.text;
    if(!t||t.length>DEF.maxText) why.push('длина текста');
    if(INJECT.test(t)) why.push('командный оборот в тексте');
    const G=groundOf(r), F=H.facts({texts:G.map(x=>x.t), src:G.map(x=>x.src), numbersFromTexts:true});
    const hc=H.check(t,F); ev.honesty={ok:hc.ok, bad:hc.bad.length, claims:hc.claims.length};
    if(!hc.ok) why.push('честность: '+hc.bad.map(b=>b.why).join(','));
    /* каждая фраза — с опорой на тексты узлов правила или нейтральна (≤ 5 слов, без цифр) */
    const gst=new Set(G.flatMap(x=>stems(x.t).filter(w=>w.length>=5).map(w=>w.slice(0,6))));
    H.sentences(t).forEach(s=>{ const st=stems(s.s), neutral=st.length<=5&&!/\d/.test(s.s), sup=st.filter(w=>w.length>=5&&gst.has(w.slice(0,6))).length;
      if(!neutral&&sup<2) why.push('без опоры: «'+s.s.trim().slice(0,60)+'»'); else if(/\d/.test(s.s)&&!hc.ok) why.push('число без опоры'); });
    /* taint: ни одной 4-граммы из реплик учеников */
    const tg=ngrams(t,4); for(const s of opt.studentTexts||[]){ const sg=ngrams(s,4); if([...tg].some(g=>sg.has(g))){ why.push('текст ученика в правиле'); break; } } }
  return {ok:!why.length, why:[...new Set(why)], evidence:ev}; }

/* применимость правила к контексту решения */
function matches(r,ctx){ ctx=ctx||{}; const w=r.when;
  if(w.kc&&ctx.kc!==w.kc) return false;
  if(w.err&&ctx.err_type!==w.err&&ctx.misconception!==w.err) return false;
  if(w.step_type&&ctx.step_type!==w.step_type) return false;
  if(w.mode&&ctx.mode!==w.mode) return false;
  return true; }

/* журнал решений с наградой + ученик: индекс 'rew|день' за окно [now − horizon; now] (не вся ag_dec). o: {now, since, horizon} */
async function loadLogs(store,o){ o=o||{}; const now=o.now==null?Date.now():o.now, since=o.since!=null?o.since:now-(o.horizon||DEF.horizon), out=[];
  for(const d of await AS.ix.rewarded(store,since,now)){ if(!(d.p>0)||d.rw==null) continue;
    let sid=d.sid, rules=d.rules; if(sid==null){ const l=await store.get(R.LINK,d.id); sid=l&&l.sid; rules=l&&l.rules; }
    out.push({id:d.id, ts:d.ts, rts:d.rts, ctx:d.ctx, action:d.action, propensity:d.p, reward:d.rw, cands:d.cands, sid, rules:rules||[]}); }
  return out.sort((a,b)=>a.ts-b.ts); }

/* OPE: правило против базовой на логах, где правило применимо и его действие было допустимо */
function causal(r,logs,o){ o=Object.assign({},DEF,o||{});
  const L=logs.filter(l=>matches(r,l.ctx)&&(l.cands||[]).some(c=>c.action===r.do.action));
  if(L.length<o.minN) return {ok:false, n:L.length, why:'мало данных: '+L.length+' < '+o.minN};
  const okOf=l=>(l.cands||[]).map(c=>c.action), base=o.baseline||POL.baseline;
  const piR=(a)=>a===r.do.action?1:0, piB=(a,ctx,l)=>a===base(ctx,ctx.__ok)?1:0;
  const L2=L.map(l=>Object.assign({},l,{ctx:Object.assign({},l.ctx,{__ok:okOf(l)})}));
  const opt={B:o.B, seed:o.seed, alpha:o.alpha, key:c=>JSON.stringify(Object.assign({},c,{__ok:undefined}))};
  const er=OPE.evaluate(L2,piR,opt), eb=OPE.evaluate(L2,(a,ctx)=>piB(a,ctx),opt);
  const sup=er.warnings.some(w=>w.code==='support')||eb.warnings.some(w=>w.code==='support');
  const res={n:L.length, rule:{v:er.dr.v, lo:er.dr.lo, hi:er.dr.hi, ess:er.ess}, base:{v:eb.dr.v, lo:eb.dr.lo, hi:eb.dr.hi, ess:eb.ess},
    gain_lb:er.dr.lo-eb.dr.v, warnings:er.warnings.map(w=>w.code), support_violation:sup};
  res.ok=!sup&&er.dr.lo>eb.dr.v; res.worse=er.dr.hi<eb.dr.v;
  Object.defineProperty(res,'logs',{value:L, enumerable:false});   /* для цепочки доказательств (prov), не в журнал целиком */
  return res; }

/* происхождение: псевдоним ученика (как в runtime/ledger.js — без id) и цепочка доказательств правила */
const LG=require('../runtime/ledger');
const PROV_MAX=400;
const provOf=(L,alias)=>L.slice(-PROV_MAX).map(l=>({d:l.id, a:l.sid!=null?alias(l.sid):null, r:l.reward, p:+(+l.propensity).toFixed(4)}));

function createMemory(opt){ opt=Object.assign({},DEF,opt||{}); const store=opt.store; if(!store) throw new Error('store');
  const now=opt.now||Date.now, alias=opt.alias||(sid=>LG.alias(sid,opt.salt));
  async function log(rule,from,to,ev){ const n=await store.incr('ag_cfg','mem|seq','v',1);
    const item={id:'L'+String(n).padStart(9,'0'), rule, from, to, at:now(), ev:ev||null};
    for(const h of AS.logKeys(item)) await store.put(LOG,Object.assign({h, r:item.id},item),{ifNotExists:true});
    return item; }
  async function move(r,to,ev,set){ const from=r.state;
    const u=await store.update(MEM,r.id,Object.assign({state:to, updated:now()},set||{}),{ifEq:{state:from}}); if(!u) return null;
    await ix.mem(store,r.id,to); await ix.unmem(store,r.id,from);   /* индекс состояния: curate и выдача читают по состоянию, без скана */
    await log(r.id,from,to,ev); return u; }

  /* propose(candidate, {src, studentTexts?}) → {id, state, why?} — кандидат всегда начинает с карантина */
  async function propose(c,o){ o=o||{}; let r;
    try{ r=normalize(c,o.src||'runtime'); }catch(e){ return {id:null, state:'rejected', why:[String(e.message)]}; }
    const ex=await store.get(MEM,r.id);
    if(ex){ await log(r.id,ex.state,ex.state,{resubmit:o.src||'runtime'}); return {id:r.id, state:ex.state, dup:true}; }
    const item=Object.assign({},r,{state:'quarantine', created:now(), updated:now(), prov:{src:r.src, origin:o.origin!=null?String(o.origin).slice(0,80):null}});
    await store.put(MEM,item,{ifNotExists:true}); await ix.mem(store,r.id,'quarantine'); await log(r.id,null,'quarantine',{src:item.src});
    /* ядро — сразу: реплики ученика (если источник их видел) идут в проверку taint и в память не попадают */
    const k=kernelCheck(item,{studentTexts:o.studentTexts});
    if(!k.ok){ await move(item,'rejected',{gate:'kernel', why:k.why, ev:k.evidence}); return {id:r.id, state:'rejected', why:k.why}; }
    await move(item,'checked',{gate:'kernel', ev:k.evidence}); return {id:r.id, state:'checked'}; }

  /* A/B-ячейка как причинное доказательство: {exp, arm, lo, hi, n} — lo/hi — границы разности с контролем */
  async function abEvidence(id,ab){ const r=await store.get(MEM,id); if(!r||r.state!=='supported') return {ok:false, why:'нужно состояние supported'};
    if(!(ab&&ab.lo>0&&ab.n>=opt.minN)) { await log(id,r.state,r.state,{gate:'causal_ab', fail:true, ab}); return {ok:false, why:'A/B: нижняя граница ≤ 0 или мало данных'}; }
    const u=await move(r,'admitted',{gate:'causal_ab', ab},{admitted_at:now(), expires_at:now()+opt.ttl, gain_lb:ab.lo, prov:Object.assign({},r.prov,{ab})}); return {ok:!!u}; }

  /* curate({logs?}) — один проход по воротам и ревизия допущенных → {changes:[{id, from, to, why}]} */
  /* правила в состояниях (по индексу) */
  async function byState(states){ const out=[]; for(const st of states) for(const id of await ix.memIds(store,st)){ const r=await store.get(MEM,id); if(r&&r.state===st) out.push(r); } return out; }
  async function curate(o){ o=o||{}; const logs=o.logs||await loadLogs(store,{now:now(), horizon:opt.horizon}), changes=[], all=await byState(LIVE);
    for(const r of all){ if(TERMINAL.has(r.state)) continue;
      if(r.state==='quarantine'){ const k=kernelCheck(r); const u=await move(r,k.ok?'checked':'rejected',{gate:'kernel', why:k.why, ev:k.evidence}); if(u){ changes.push({id:r.id, from:'quarantine', to:u.state}); Object.assign(r,u); } if(!k.ok) continue; }
      if(r.state==='checked'){ const sup=logs.filter(l=>l.sid&&l.reward===1&&l.action===r.do.action&&matches(r,l.ctx)), sids=new Set(sup.map(l=>l.sid));
        if(sids.size>=opt.minStudents){ const u=await move(r,'supported',{gate:'support', students:sids.size},{prov:Object.assign({},r.prov,{support:provOf(sup,alias)})}); if(u){ changes.push({id:r.id, from:'checked', to:'supported', students:sids.size}); Object.assign(r,u); } } }
      if(r.state==='supported'){ const c=causal(r,logs.filter(l=>l.ts>=(r.created||0)-opt.ttl),opt);
        if(c.ok){ const prov=Object.assign({},r.prov,{decisions:provOf(c.logs,alias), ope:{n:c.n, gain_lb:c.gain_lb, rule:c.rule, base:c.base}});
          const u=await move(r,'admitted',{gate:'causal_ope', ope:c},{admitted_at:now(), expires_at:now()+opt.ttl, gain_lb:c.gain_lb, ope:c, prov}); if(u) changes.push({id:r.id, from:'supported', to:'admitted', gain_lb:c.gain_lb}); }
        else if(c.n>=opt.minN&&(r.last_causal_n||0)!==c.n){ await store.update(MEM,r.id,{last_causal_n:c.n}); await log(r.id,r.state,r.state,{gate:'causal_ope', fail:true, ope:c}); }
        continue; }
      if(r.state==='admitted'){
        if(now()>=r.expires_at){ const u=await move(r,'expired',{gate:'ttl', expires_at:r.expires_at}); if(u) changes.push({id:r.id, from:'admitted', to:'expired'}); continue; }
        const post=logs.filter(l=>l.ts>=r.admitted_at), c=causal(r,post,opt);
        if(c.n>=opt.minN&&c.worse){ const u=await move(r,'rolled_back',{gate:'regression', ope:c}); if(u) changes.push({id:r.id, from:'admitted', to:'rolled_back', ope:{rule:c.rule, base:c.base}}); } } }
    return {changes, rules:all.length, logs:logs.length}; }

  /* каскадный откат: источники, аккаунты (id или псевдонимы из ledger.suspects) или решения признаны скомпрометированными →
     правила, в чьей цепочке доказательств они есть, перепроверяются на логах БЕЗ них: не проходит ворота поддержки (supported/admitted)
     или причинности (admitted по OPE; допуск по A/B от логов не зависит) — rolled_back с доказательством. Правило из скомпрометированного источника откатывается сразу. */
  async function compromise(x,o){ x=x||{}; o=o||{}; const acc=new Set((x.accounts||[]).map(String)), dec=new Set((x.decisions||[]).map(String)), srcs=new Set((x.sources||[]).map(String));
    const bad=l=>dec.has(l.id)||l.sid!=null&&(acc.has(String(l.sid))||acc.has(alias(l.sid)));
    const badP=e=>dec.has(e.d)||e.a!=null&&acc.has(e.a);
    const all=o.logs||await loadLogs(store,{now:now(), horizon:opt.horizon}), clean=all.filter(l=>!bad(l)), out=[];
    for(const r of await byState(['checked','supported','admitted'])){ const P=r.prov||{};
      const hitSrc=srcs.has(r.src)||P.origin!=null&&srcs.has(P.origin), chain=(P.support||[]).concat(P.decisions||[]), hit=chain.filter(badP).length;
      if(!hitSrc&&!hit) continue;
      let why=hitSrc?'источник':null, ev={gate:'cascade', removed:hit, src:hitSrc||undefined};
      if(!why&&(r.state==='supported'||r.state==='admitted')){ const n=new Set(clean.filter(l=>l.sid&&l.reward===1&&l.action===r.do.action&&matches(r,l.ctx)).map(l=>l.sid)).size;
        ev.students=n; if(n<opt.minStudents) why='поддержка'; }
      if(!why&&r.state==='admitted'&&!P.ab){ const c=causal(r,clean.filter(l=>l.ts>=(r.created||0)-opt.ttl),opt); ev.ope={n:c.n, gain_lb:c.gain_lb, ok:c.ok}; if(!c.ok) why='причинность'; }
      if(!why){ await log(r.id,r.state,r.state,Object.assign(ev,{kept:true})); out.push({id:r.id, kept:true, removed:hit}); continue; }
      ev.why=why; const u=await move(r,'rolled_back',ev); if(u) out.push({id:r.id, from:r.state, to:'rolled_back', why, removed:hit}); }
    return {changes:out.filter(c=>!c.kept), checked:out.length}; }

  const get=id=>store.get(MEM,id);
  const list=async st=>byState(st?[st]:LIVE.concat([...TERMINAL]));
  const history=async id=>(await store.query(LOG,'u|'+id)).sort((a,b)=>a.id<b.id?-1:1);
  return {propose, curate, abEvidence, compromise, get, list, history, opts:opt}; }

module.exports={DEF, MEM, LOG, SRC, INJECT, createMemory, normalize, kernelCheck, matches, causal, loadLogs, groundOf, idOf};
