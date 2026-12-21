/* Петля обучения, п. 3: бандит стиля ответа. Для каждого намерения — выбор стиля (коротко / по шагам / аналогия / сократический вопрос),
   Thompson sampling по Beta-апостериорам (policy/ts.js); награда — 👍 (agfb v=1) или решение следующего шага без подсказки (награда решения агента r=1);
   👎 и повторный вопрос в сессии — неудача. Propensity каждого выбора пишется в журнал (ag_ix 'sty|ДЕНЬ', без ученика и без текста) — для офлайн-оценки.
   Холдаут 10 % ответов — без стиля (прежний вид ответа), их награды — контроль в сводке. Выбор — только ответы с переоформляемым намерением (vocab.STYLABLE). */
'use strict';
const T=require('../policy/ts'), V=require('./vocab'), AS=require('../store');
const CFG='sty|cells', DEF=Object.freeze({hold:0.10, eps:0.05, mc:256, kappa:4, maxAge:7*864e5, settle:6*36e5, cacheMs:5*6e4});
const dayOf=t=>AS.day(t);

function create(o){ o=o||{}; const store=o.store, now=o.now||Date.now, P=Object.assign({},DEF,o.opt||{}), hold=o.hold!=null?o.hold:P.hold;
  let cells={}, at=-Infinity; const pend=new Map();   /* rid → промис записи: patch ждёт её */
  async function refresh(force){ if(!store) return cells; const t=now(); if(!force&&t-at<P.cacheMs) return cells; at=t;
    try{ const c=await store.get('ag_cfg',CFG); cells=c&&c.cells||{}; }catch(e){} return cells; }
  const cell=(i,s)=>cells[i+'|'+s]||{s:0,f:0};
  /* выбор стиля (синхронно; ячейки — из кэша refresh). → null (не стилизуем) | {style, strat, p, arm:'bandit'|'hold', rid} */
  function pick(x){ x=x||{}; const i=x.intent, key=x.key||x.rid; if(V.STYLABLE.indexOf(i)<0||!key) return null;
    const R=T.rng(T.hash('sty|'+key)), u=R();
    if(u<hold) return {style:null, strat:null, p:hold, arm:'hold', intent:i};
    const post={}; V.STYLES.forEach(s=>{ const c=cell(i,s); post[s]=T.posterior([{s:c.s,f:c.f}],P.kappa); });
    const w=T.tsProbs(post,V.STYLES,P.mc,R), K=V.STYLES.length, e=Math.min(P.eps,0.5/K), pr={}; V.STYLES.forEach(s=>{ pr[s]=(1-K*e)*w[s]+e; });
    const s=T.pick(pr,V.STYLES,R); return {style:s, strat:V.STYLE_STRAT[s], p:+pr[s].toFixed(4), arm:'bandit', intent:i}; }
  /* журнал выбора: ключ — reply_id; propensity полная = (1−hold)·p для плеча bandit */
  function log(d,extra){ if(!store||!d) return Promise.resolve(); const t=now(), rid=String(d.rid);
    const pr=_log(d,extra,t).then(()=>{ if(pend.get(rid)===pr) pend.delete(rid); }); pend.set(rid,pr); if(pend.size>200) pend.delete(pend.keys().next().value); return pr; }
  async function _log(d,extra,t){
    try{ await store.put(AS.IX,Object.assign({h:'sty|'+dayOf(t), r:String(d.rid), t, i:d.intent, st:d.style||'', sa:d.arm, p:d.arm==='bandit'?+(d.p*(1-hold)).toFixed(4):d.p},extra||{})); }catch(e){} }
  /* дописать поля к строке (решение агента, повтор вопроса): сегодня или вчера */
  async function patch(rid,set){ if(!store||!rid) return false; const t=now(); try{ await pend.get(String(rid)); }catch(e){}
    for(const d of [dayOf(t),dayOf(t-864e5)]){ try{ const k={h:'sty|'+d, r:String(rid)}, x=await store.get(AS.IX,k); if(x){ await store.put(AS.IX,Object.assign({},x,set)); return true; } }catch(e){} }
    return false; }
  const attach=(rid,dec)=>dec?patch(rid,{dec:String(dec).slice(0,64)}):false;
  const repeat=rid=>patch(rid,{rep:1});
  /* живой наставник (learn/live.js): 👍/👎 через /api/rk3/ask/rate и /api/tutor/rate — прямо в строку журнала (fb ±1), без lab */
  const rate=(rid,v)=>v===1||v===-1?patch(rid,{fb:v}):false;

  /* ночью: награды по журналу → апостериоры. fb — Map rid → v (±1) из lab (иначе x.fb строки — оценка через сервер наставника);
     outs — Map rid → 0|1: первая сверка шага студентом за 30 мин после ответа (learn/index.js → outcomes, по lab); решения — ag_dec.r. Возвращает сводку (числа). */
  async function learn(fb,outs){ fb=fb||new Map(); outs=outs||new Map(); const t=now(), out={rows:0, rewarded:0, bandit:{n:0,r:0}, hold:{n:0,r:0}, expired:0};
    const c=(await store.get('ag_cfg',CFG))||{id:CFG,cells:{},n:0}; c.cells=c.cells||{};
    for(const d of AS.days(t-P.maxAge,t)){ for(const x of await store.query(AS.IX,'sty|'+d)){ if(x.done) continue; out.rows++;
      if(x.sa==='off'){ await store.put(AS.IX,Object.assign({},x,{done:1,rw:null})); continue; }   /* откат по подгруппе: не выбор бандита и не контроль */
      let r=null; const v=fb.has(String(x.r))?fb.get(String(x.r)):x.fb===1||x.fb===-1?x.fb:undefined, oc=outs.get(String(x.r));
      if(v===1) r=1; else if(v===-1||x.rep) r=0;
      else if(oc===0||oc===1) r=oc;
      else if(x.dec){ try{ const dd=await store.get('ag_dec',x.dec); if(dd&&dd.r!=null) r=dd.r>=0.5?1:0; }catch(e){} }
      if(r==null){ if(t-x.t>P.maxAge-864e5){ await store.put(AS.IX,Object.assign({},x,{done:1,rw:null})); out.expired++; } continue; }
      if(t-x.t<P.settle&&v==null&&!x.rep&&oc==null&&r===0) continue;   /* неудачу по ненаписанной награде не засчитываем рано */
      const g=x.sa==='hold'?out.hold:out.bandit; g.n++; g.r+=r;
      if(x.sa==='bandit'&&x.st){ const k=x.i+'|'+x.st, a=c.cells[k]||(c.cells[k]={s:0,f:0}); if(r) a.s++; else a.f++; }
      await store.put(AS.IX,Object.assign({},x,{done:1,rw:r})); out.rewarded++; } }
    c.at=t; c.n=(c.n|0)+out.rewarded; await store.put('ag_cfg',c); cells=c.cells; at=t; return out; }
  /* сводка для владельца: ячейки (по намерению и стилю) и контроль */
  async function report(){ await refresh(true); const rows=[]; Object.keys(cells).sort().forEach(k=>{ const [i,s]=k.split('|'), c=cells[k], n=c.s+c.f; rows.push({i, style:s, n, win_pct:n?Math.round(1000*c.s/n)/10:null, mean:+((1+c.s)/(2+n)).toFixed(3)}); });
    return rows; }
  return {pick, log, attach, repeat, rate, learn, refresh, report, P, cells:()=>cells}; }
module.exports={create, DEF, CFG};
