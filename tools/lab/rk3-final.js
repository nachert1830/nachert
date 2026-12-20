#!/usr/bin/env node
/* ═══ Итог предрегистрированной недели РК3 (08–13.12.2026) — запуск только в Actions (.github/workflows/tlab-rk3.yml) ═══
   Читает выгрузку lab (tools/lab/rk3-export.js: JSONL во временном каталоге раннера; поле _old=1 — строка B0/gs со старым ключом,
   т. е. «выжившая» после перезаписи до исправления tid, docs/PREREG-2026-12-07.md §8, 12.12) и печатает ТОЛЬКО сводные числа:
   A. подтверждающий разбор ровно по протоколу: tools/analyze-ab.js (срез 14.12; m2 — срез 15.12), tools/lab/guess-ab.js (срез 16.12);
      чувствительность — то же без строк _old; SRM для i2-guess (веса 1:9) и e18-think.
   B. РАЗВЕДОЧНЫЙ (не предрегистрирован): «угадывание / предсказание шага → студент не досматривает решение, потому что понял, а не бросил».
      Рандомизированные сравнения (ITT, первый сеанс студента): e4-predict (РК3 «Смотрю», 50/50), i2-guess (решения вне РК3, 10/90),
      e18-think (вне РК3, 50/50). Исходы: дошёл до конца, глубина, время на шаге, что дальше (сам решал / другая задача / прочее / ушёл),
      вернулся к задаче, решил сам за 72 ч. Внутри ветви угадывания — связь «угадал → продолжил / бросил» (наблюдательно, не причинно).
   C. Карта трудности: точность угадывания по шагам (pred РК3, gs вне РК3 — только строки нового ключа) и по приёмам (sk).
   Группы < 5 студентов скрыты. Строк учеников, lid, текста — нет.
   node tools/lab/rk3-final.js lab.jsonl [--B=2000] */
'use strict';
const path=require('path');
const LAB=require(path.join(__dirname,'..','..','lk','lib','lab.js'));
const AB=require(path.join(__dirname,'..','..','lk','lib','ab.js'));
const CL=require('./cluster.js');
const GA=require('./guess-ab.js');
const MIN=60e3, HOUR=3600e3, DAY=864e5, MINN=5;
const A=process.argv.slice(2), arg=(k,d)=>{ const a=A.find(x=>x.startsWith('--'+k+'=')); return a?a.slice(k.length+3):d; };
const B=+arg('B','2000');
const say=(...s)=>console.log(s.join(' '));
const f1=v=>v==null||!Number.isFinite(v)?'—':(Math.round(v*1000)/10).toFixed(1)+'%';
const pp=v=>v==null||!Number.isFinite(v)?'—':((v>0?'+':'')+(Math.round(v*1000)/10).toFixed(1));
const fp=v=>v==null?'—':v<0.001?'<0.001':v.toFixed(3);
const fn=v=>v==null||!Number.isFinite(v)?'—':(Math.round(v*100)/100).toString();
/* скрыть клетки k/n с n < 5 в чужих markdown-таблицах */
const mask=s=>String(s).replace(/\b(\d+)\/(\d+)\b( = [\d.,]+ ?%?( \[[^\]]*\])?)?/g,(m,k,n)=>+n<MINN?'n<5':m);
const cut=s=>String(s).split('\n').filter(l=>l.length<400||/^\|/.test(l)).join('\n');   /* длинные абзацы гипотез — не в журнал */

/* ── данные ── */
const rows=CL.readRows(A.find(x=>!x.startsWith('--')));
const fresh=rows.filter(r=>!r._old);
const legacy=rows.filter(r=>r._old);
const tsOf=r=>typeof r.ts==='string'?Date.parse(r.ts):+r.ts;
say('# Итог недели РК3 — сводка (только агрегаты)');
say('строк:',rows.length,'· студентов:',new Set(rows.map(r=>r.lid)).size,'· строк B0/gs со старым ключом (выжившие после перезаписи):',legacy.length);
let fixTs=0;
{ const fx=fresh.filter(r=>r.e==='gs'||r.e==='open'||r.e==='self'||r.e==='reveal'&&r.sec||r.e==='next'&&r.sec).map(tsOf).filter(Number.isFinite).sort((a,b)=>a-b);
  fixTs=fx.length?fx[0]:0; say('первая строка B0/gs с новым ключом (исправление tid на сервере):',fx.length?new Date(fx[0]).toISOString():'нет');
  const gsF=fresh.filter(r=>r.e==='gs'), gsW=gsF.filter(r=>tsOf(r)<Date.parse('2026-12-13T00:00:00Z'));
  say('gs нового ключа: всего',gsF.length,'· в окне i2 (до 13.12 00:00Z):',gsW.length,'· студентов в окне:',new Set(gsW.map(r=>r.lid)).size); }
{ const ev={}; for(const r of rows){ ev[r.e]=(ev[r.e]||0)+1; } say('события:',Object.entries(ev).sort((a,b)=>b[1]-a[1]).map(([k,v])=>k+' '+v).join(', ')); }

/* ══ A. Подтверждающий разбор по протоколу ══ */
const T14=Date.parse('2026-12-14T00:00:00Z'), T15=Date.parse('2026-12-15T00:00:00Z'), T16=Date.parse('2026-12-16T00:00:00Z');
function confirm(R0,label){
  say('\n\n## A. '+label);
  const R=AB.analyzeAll(R0,{asof:T14});
  say(mask(cut(AB.markdown(Object.assign({},R,{m2:null})))));
  const R2=AB.analyzeAll(R0,{asof:T15});
  if(R2.m2&&R2.m2.length) say(mask(cut(AB.markdown({exps:[],m2:R2.m2,m2holm:R2.m2holm}))));
  const G=GA.analyze(R0,{asof:T16,B:Math.max(B,2000)});
  say('\n### guess-ab (i2-guess, e18-think; срез 16.12)\n'+mask(GA.markdown(G)));
  return {R,R2,G}; }
const main=confirm(rows,'Подтверждающий разбор (все строки, как в протоколе)');
confirm(fresh,'Чувствительность: без строк B0/gs со старым ключом');

/* SRM и охват i2-guess, e18-think (guess-ab его не печатает) */
{ const by=new Map(); for(const r of rows){ if(!r.arms||!LAB.okLid(r.lid)) continue; let s=by.get(r.lid); if(!s) by.set(r.lid,s={}); Object.assign(s,r.arms); }
  say('\n### SRM: i2-guess (ожидание 10/90) и e18-think (50/50) по студентам с ветвью в записях');
  for(const [id,w] of [['i2-guess',[1,9]],['e18-think',[1,1]],['e4-predict',[1,1]]]){ const X=LAB.byId(id), c={}; X.arms.forEach(a=>c[a]=0); let mis=0;
    for(const [lid,s] of by){ if(s[id]==null) continue; if(s[id]!==LAB.arm(lid,id)){ mis++; continue; } c[s[id]]++; }
    const n=X.arms.reduce((t,a)=>t+c[a],0), W=w.reduce((a,b)=>a+b,0); let chi=0; X.arms.forEach((a,i)=>{ const e=n*w[i]/W; if(e) chi+=(c[a]-e)**2/e; });
    const p=n?2*(1-AB.stat.normCdf(Math.sqrt(chi))):1;   /* χ² с 1 ст. св. = z² */
    say('-',id,X.arms.map(a=>a+' '+c[a]).join(' / '),'· χ² =',fn(chi),'· p =',fp(p),'· чужая ветвь:',mis); } }

/* ══ B. Разведочный анализ ══ */
const byLid=new Map();
for(const r0 of rows){ if(!r0||!LAB.okLid(r0.lid)) continue; const ts=tsOf(r0); if(!Number.isFinite(ts)) continue; const r=Object.assign({},r0,{ts}); if(r.tid==null&&r.id!=null) r.tid=r.id;
  let L=byLid.get(r.lid); if(!L) byLid.set(r.lid,L=[]); L.push(r); }
for(const L of byLid.values()) L.sort((a,b)=>a.ts-b.ts);
const armsOf=L=>{ const o={}; for(const e of L) if(e.arms) Object.assign(o,e.arms); return o; };
const armOk=(lid,L,id)=>{ const a=LAB.arm(lid,id); return L.every(e=>!e.arms||e.arms[id]==null||e.arms[id]===a)?a:null; };
const inExp=(L,id)=>L.some(e=>e.arms&&e.arms[id]!=null);
const TRY=x=>x.e==='start'||x.e==='res'||x.e==='chk'||x.e==='self'&&!x._old||x.e==='retry'||x.e==='stp'&&x.m==='try'||x.e==='rk3res';
const SELFOK=x=>(x.e==='res'&&x.ok&&!x.h)||(x.e==='fin'&&x.m==='try')||(x.e==='self'&&x.ok&&!x._old)||(x.e==='chk'&&x.ok);
const VIEW=x=>x.e==='stp'||x.e==='watch'||x.e==='open'&&!x._old||x.e==='fin';
/* «та же задача заново» (другой sd того же t) отдельно от «другой задачи» */
const viewKind=(after,t)=>after.some(x=>VIEW(x)&&x.t!==t&&!(x.e==='open'&&(x.sec+':'+x.tid)===t))?'other_task':'same_task';
/* один сеанс решения: F — первый stp (t, sd, m) */
function sess(L,F,asof){ if(F.ts+72*HOUR>asof) return null;
  const same=x=>x.t===F.t&&String(x.sd)===String(F.sd)&&x.m===F.m;
  const S=L.filter(x=>x.e==='stp'&&same(x)&&x.ts>=F.ts&&x.ts<=F.ts+2*HOUR);
  const fz=L.find(x=>x.e==='fin'&&same(x)&&x.ts>=F.ts&&x.ts<=F.ts+2*HOUR);
  const kmax=S.reduce((a,x)=>Math.max(a,x.k),0), n=F.n||1, last=Math.max(S[S.length-1].ts,fz?fz.ts:0);
  const secs=S.map(x=>x.s).filter(v=>v!=null&&v>=0);
  const after=L.filter(x=>x.ts>last&&x.ts<=last+30*MIN&&!(x.e==='stp'&&same(x))&&!(x.e==='fin'&&same(x))&&x.e!=='bhs'&&!x._old);
  const next=after.some(TRY)?'self_try':after.some(x=>VIEW(x))?viewKind(after,F.t):after.length?'other':'left';
  const back72=L.some(x=>x.e==='stp'&&x.t===F.t&&x.ts>last+30*MIN&&x.ts<=F.ts+72*HOUR);
  const self72=L.some(x=>SELFOK(x)&&x.ts>F.ts&&x.ts<=F.ts+72*HOUR);
  const try72=L.some(x=>TRY(x)&&x.ts>F.ts&&x.ts<=F.ts+72*HOUR);
  const ks=new Set(S.map(x=>x.k)), trans=[]; for(let j=0;j<Math.min(n-1,8);j++){ if(ks.has(j)) trans.push([j,ks.has(j+1)?1:0]); }
  /* ушёл на экране вопроса i2, не ответив: последний шаг не финальный, после него нет gs этой задачи (только сеансы после исправления ключа) */
  const lastStp=S[S.length-1], tid=String(F.t).split(':').slice(1).join(':');
  const qLeft=fz||lastStp.k>=n-1?null:(L.some(x=>x.e==='gs'&&!x._old&&x.tid===tid&&x.ts>=lastStp.ts&&x.ts<=lastStp.ts+30*MIN)?0:1);
  return {trans,qLeft,fin:fz?1:0,depth:n>1?Math.min(1,kmax/(n-1)):1,steps:new Set(S.map(x=>x.k)).size,n,secMed:secs.length?secs.sort((a,b)=>a-b)[Math.floor(secs.length/2)]:null,
    dur:(last-F.ts)/1000,next,nf_left:!fz&&next==='left'?1:0,nf_prod:!fz&&(next==='self_try'||next==='other_task'||next==='same_task')?1:0,nf_other:!fz&&next==='other_task'?1:0,back72:back72?1:0,self72:self72?1:0,try72:try72?1:0}; }
function binRow(name,v0,v1){ const n0=v0.length,n1=v1.length,k0=v0.reduce((s,v)=>s+v,0),k1=v1.reduce((s,v)=>s+v,0);
  if(n0<MINN||n1<MINN) return '| '+name+' | n<5 | n<5 | — | — |';
  const D=AB.stat.newcombe(k1,n1,k0,n0), P=AB.stat.pBin(k1,n1,k0,n0);
  return '| '+name+' | '+k0+'/'+n0+' = '+f1(k0/n0)+' | '+k1+'/'+n1+' = '+f1(k1/n1)+' | '+pp(D.d)+' ['+pp(D.lo)+'; '+pp(D.hi)+'] | '+fp(P.p)+(P.test?' '+P.test:'')+' |'; }
function numRow(name,v0,v1){ v0=v0.filter(v=>v!=null&&Number.isFinite(v)); v1=v1.filter(v=>v!=null&&Number.isFinite(v));
  if(v0.length<MINN||v1.length<MINN) return '| '+name+' | n<5 | n<5 | — | — |';
  const md=a=>{ const s=a.slice().sort((x,y)=>x-y); return s[Math.floor(s.length/2)]; }, mn=a=>a.reduce((s,v)=>s+v,0)/a.length, W=AB.stat.welch(v1,v0);
  return '| '+name+' | n='+v0.length+', ср. '+fn(mn(v0))+', мед. '+fn(md(v0))+' | n='+v1.length+', ср. '+fn(mn(v1))+', мед. '+fn(md(v1))+' | '+fn(W.d)+' ['+fn(W.lo)+'; '+fn(W.hi)+'] | '+fp(W.p)+' Уэлч |'; }
function compare(title,id,trig,asof,o){ o=o||{}; const X=LAB.byId(id), ctrl=X.control, tr=X.arms.find(a=>a!==ctrl), g={[ctrl]:[],[tr]:[]}, cnt={[ctrl]:0,[tr]:0}; let mis=0;
  const t0=X.go?Date.parse(X.go):Date.parse(X.start+'T00:00:00Z'), t1=Date.parse(X.stop+'T00:00:00Z')+DAY;
  for(const [lid,L] of byLid){ if(!inExp(L,id)) continue; if(o.filter&&!o.filter(L,lid)) continue; const a=armOk(lid,L,id); if(!a){ mis++; continue; } cnt[a]++;
    const F=L.find(x=>trig(x)&&x.ts>=Math.max(t0,o.from||0)&&x.ts<t1); if(!F) continue; const s=sess(L,F,asof); if(s){ s.t0=F.ts; g[a].push(s); } }
  say('\n### '+title);
  say('студентов с ветвью:',ctrl,cnt[ctrl],'/',tr,cnt[tr],'· с первым сеансом (окно 72 ч закрыто):',ctrl,g[ctrl].length,'/',tr,g[tr].length,(mis?'· чужая ветвь: '+mis:''));
  say('| Исход (первый сеанс, ITT) | '+ctrl+' | '+tr+' | Разница '+tr+' − '+ctrl+' [95% ДИ] | p |'); say('|---|---|---|---|---|');
  const b=m=>binRow(m.t,g[ctrl].map(s=>s[m.k]),g[tr].map(s=>s[m.k])), nm=m=>numRow(m.t,g[ctrl].map(s=>s[m.k]),g[tr].map(s=>s[m.k]));
  [['fin','дошёл до последнего шага за 2 ч'],['nf_left','не дошёл и ушёл (нет действий 30 мин)'],['nf_prod','не дошёл и сразу занялся делом (решал сам / другая задача / та же заново)'],['nf_other','  из них: открыл ДРУГУЮ задачу'],
   ['back72','вернулся к той же задаче (30 мин–72 ч)'],['try72','пробовал решать сам за 72 ч'],['self72','решил сам верно за 72 ч']].forEach(([k,t])=>say(b({k,t})));
  [['depth','глубина: доля пройденных шагов'],['steps','шагов открыто'],['secMed','медиана секунд на шаге'],['dur','длительность сеанса, с']].forEach(([k,t])=>say(nm({k,t})));
  { const H=a=>{ const by={}; g[a].forEach(s=>s.trans.forEach(([j,y])=>{ (by[j]=by[j]||[]).push(y); })); return by; }, h0=H(ctrl), h1=H(tr);
    say('- переход к следующему шагу (доля): '+[0,1,2,3,4,5,6].map(j=>{ const a0=h0[j]||[], a1=h1[j]||[]; if(a0.length<MINN||a1.length<MINN) return 'k'+j+'→'+(j+1)+': n<5';
      return 'k'+j+'→'+(j+1)+': '+ctrl+' '+f1(a0.reduce((x,y)=>x+y,0)/a0.length)+' (n='+a0.length+') / '+tr+' '+f1(a1.reduce((x,y)=>x+y,0)/a1.length)+' (n='+a1.length+')'; }).join('; ')); }
  if(o.fixTs){ const q=a=>g[a].filter(s=>s.t0>=o.fixTs&&s.qLeft!=null); const Q1=q(tr), Q0=q(ctrl);
    say('- сеансы после исправления ключа (gs виден), не дошли: '+tr+' '+Q1.length+', из них ушли с экрана вопроса, не ответив: '+(Q1.length<MINN?'n<5':Q1.filter(s=>s.qLeft).length+' ('+f1(Q1.filter(s=>s.qLeft).length/Q1.length)+')')+
      ' [у '+ctrl+' вопроса нет; не дошли '+Q0.length+']'); }
  for(const a of [ctrl,tr]){ const nf=g[a].filter(s=>!s.fin), c={self_try:0,other_task:0,same_task:0,other:0,left:0}; nf.forEach(s=>c[s.next]++);
    say('- '+a+': не дошли '+nf.length+' — дальше за 30 мин: '+(nf.length<MINN?'n<5':Object.entries(c).map(([k,v])=>k+' '+v+' ('+f1(v/nf.length)+')').join(', '))+' [условно на пост-рандомизационном исходе — описательно]'); }
  return g; }
say('\n\n## B. РАЗВЕДОЧНЫЙ анализ (не предрегистрирован): угадывание шага и досматривание');
const isW=x=>x.e==='stp'&&x.m==='watch', isSol=x=>x.e==='stp'&&(x.m==='sol'||x.m==='dz');
const m2from=(()=>{ const s=rows.filter(r=>r.e==='stp'&&r.m!=null).map(tsOf).filter(Number.isFinite); return s.reduce((a,b)=>Math.min(a,b),Infinity)===Infinity?0:s.reduce((a,b)=>Math.min(a,b),Infinity); })();
compare('e4-predict — РК3 «Смотрю»: «Что строим дальше?» перед шагами 2,4,6 (predict) vs «Дальше» (next)','e4-predict',isW,T16,{from:m2from});
compare('i2-guess — решения вне РК3: «Что строим дальше?» на каждом шаге (on, 90%) vs «Дальше» (off, 10%)','i2-guess',isSol,T16,{fixTs});
compare('i2-guess — только сеансы после исправления ключа 12.12 (видны gs и B0)','i2-guess',isSol,T16,{from:fixTs,fixTs});
compare('e18-think — вне РК3: «Сначала подумай» перед решением (on) vs нет (off); все студенты i2','e18-think',isSol,T16);
compare('e18-think — только среди i2 = on','e18-think',isSol,T16,{filter:(L,lid)=>LAB.arm(lid,'i2-guess')==='on'});

/* Внутри ветви угадывания: угадал / не угадал → продолжил смотреть, дошёл до конца, что дальше (наблюдательно) */
function within(title,units){ say('\n### '+title);
  const bc=CL.boot(units.filter(u=>!u.last).map(u=>({c:u.c,a:u.ok,y:u.cont})),{B,seed:1}), bf=CL.boot(units.map(u=>({c:u.c,a:u.ok,y:u.fin})),{B,seed:1});
  say('угадываний:',units.length,'· студентов:',new Set(units.map(u=>u.c)).size,'· верно:',f1(units.filter(u=>u.ok).length/(units.length||1)));
  if(bc.clusters<MINN){ say('n<5'); return; }
  say('- (открытый шаг не последний) P(продолжил к следующему шагу | неверно) = '+f1(bc.p0)+' (n='+bc.n0+'), | верно = '+f1(bc.p1)+' (n='+bc.n1+'); разница '+pp(bc.d)+' ['+pp(bc.lo)+'; '+pp(bc.hi)+'] p='+fp(bc.p)+' (кластерный бутстреп)');
  say('- P(дошёл до конца решения | неверно) = '+f1(bf.p0)+', | верно = '+f1(bf.p1)+'; разница '+pp(bf.d)+' ['+pp(bf.lo)+'; '+pp(bf.hi)+'] p='+fp(bf.p));
  const stop=units.filter(u=>!u.cont&&!u.last), by={0:{},1:{}}; stop.forEach(u=>{ by[u.ok][u.next]=(by[u.ok][u.next]||0)+1; });
  for(const ok of [1,0]){ const tot=Object.values(by[ok]).reduce((s,v)=>s+v,0);
    say('- остановились после '+(ok?'ВЕРНОГО':'НЕВЕРНОГО')+' угадывания (не последний шаг): '+tot+' — дальше: '+(tot<MINN?'n<5':Object.entries(by[ok]).map(([k,v])=>k+' '+v+' ('+f1(v/tot)+')').join(', '))); }
  /* точность по ходу: порядковый номер угадывания у студента */
  const ord={}; const seen=new Map(); units.forEach(u=>{ const i=(seen.get(u.c)||0)+1; seen.set(u.c,i); const b=i===1?'1':i<=5?'2–5':i<=15?'6–15':'16+'; (ord[b]=ord[b]||[]).push(u); });
  say('- точность по порядку угадывания у студента: '+['1','2–5','6–15','16+'].map(b=>{ const U=ord[b]||[]; const st=new Set(U.map(u=>u.c)).size; return b+': '+(st<MINN?'n<5':f1(U.filter(u=>u.ok).length/U.length)+' ('+U.length+')'); }).join('; '));
  { const bk=[[0,2000,'<2 с'],[2000,5000,'2–5 с'],[5000,10000,'5–10 с'],[10000,1e12,'≥10 с']], W=units.filter(u=>u.ms!=null);
    if(W.length) say('- точность по времени на выбор: '+bk.map(([a,b,l])=>{ const U=W.filter(u=>u.ms>=a&&u.ms<b), st=new Set(U.map(u=>u.c)).size; return l+': '+(st<MINN?'n<5':f1(U.filter(u=>u.ok).length/U.length)+' ('+U.length+' угад., '+st+' студ.)'); }).join('; ')+' [случайно — 33%]'); }
  const ms=units.map(u=>u.ms).filter(v=>v!=null).sort((a,b)=>a-b); if(ms.length>=MINN) say('- время до выбора: медиана '+fn(ms[Math.floor(ms.length/2)]/1000)+' с; <3 с: '+f1(ms.filter(v=>v<3000).length/ms.length));
}
const miss={e4:0,i2:0};
function nextAfter(L,ts,same,t){ const after=L.filter(x=>x.ts>ts&&x.ts<=ts+30*MIN&&!same(x)&&x.e!=='bhs'&&!x._old);
  return after.some(TRY)?'self_try':after.some(VIEW)?viewKind(after,t):after.length?'other':'left'; }
{ const U=[];
  for(const [lid,L] of byLid){ if(armOk(lid,L,'e4-predict')!=='predict') continue;
    L.forEach(p=>{ if(p.e!=='pred'||p.ts>=T14) return; const same=x=>(x.e==='stp'||x.e==='fin'||x.e==='pred'||x.e==='pred_skip')&&x.t===p.t&&String(x.sd)===String(p.sd);
      /* открытый после ответа шаг — первый stp того же варианта после pred (k в pred и stp могут различаться на 1) */
      const R=L.find(x=>x.e==='stp'&&x.m==='watch'&&x.t===p.t&&String(x.sd)===String(p.sd)&&x.ts>=p.ts-2e3&&x.ts<=p.ts+120e3); if(!R){ miss.e4++; return; }
      const cont=L.some(x=>x.e==='stp'&&x.m==='watch'&&x.t===p.t&&String(x.sd)===String(p.sd)&&x.k>R.k&&x.ts>R.ts&&x.ts<=R.ts+30*MIN)?1:0;
      const fin=L.some(x=>x.e==='fin'&&x.m==='watch'&&x.t===p.t&&String(x.sd)===String(p.sd)&&x.ts>=p.ts&&x.ts<=p.ts+2*HOUR)?1:0;
      const lastTs=L.filter(x=>same(x)&&x.ts>=R.ts&&x.ts<=R.ts+30*MIN).reduce((a,x)=>Math.max(a,x.ts),R.ts);
      U.push({c:lid,ok:p.ok?1:0,cont,fin,last:R.k>=R.n-1,next:cont?null:nextAfter(L,lastTs,same,p.t)}); }); }
  within('Внутри e4 predict (РК3): угадал / не угадал (наблюдательно)',U); say('- pred без открытого шага за 2 мин (не вошли):',miss.e4); }
{ const U=[];
  for(const [lid,L] of byLid){ if(armOk(lid,L,'i2-guess')!=='on') continue;
    L.forEach(g=>{ if(g.e!=='gs'||g._old||g.ts>=Date.parse('2026-12-13T00:00:00Z')) return; const t=g.sec+':'+g.tid;
      const same=x=>(x.e==='stp'||x.e==='fin')&&x.t===t||x.e==='gs'&&x.sec===g.sec&&x.tid===g.tid;
      /* открытый после выбора шаг — первый stp этой задачи после gs: у плеера gs.k = stp.k − 1, у подготовки к ДЗ gs.k = stp.k */
      const R=L.find(x=>x.e==='stp'&&x.t===t&&x.ts>=g.ts-2e3&&x.ts<=g.ts+60e3); if(!R){ miss.i2++; return; }
      const cont=L.some(x=>x.e==='stp'&&x.t===t&&String(x.sd)===String(R.sd)&&x.k>R.k&&x.ts>R.ts&&x.ts<=R.ts+30*MIN)?1:0;
      const fin=L.some(x=>x.e==='fin'&&x.t===t&&String(x.sd)===String(R.sd)&&x.ts>=g.ts&&x.ts<=g.ts+2*HOUR)?1:0;
      const lastTs=L.filter(x=>same(x)&&x.ts>=R.ts&&x.ts<=R.ts+30*MIN).reduce((a,x)=>Math.max(a,x.ts),R.ts);
      U.push({c:lid,ok:g.ok?1:0,cont,fin,ms:g.ms,last:R.k>=R.n-1,next:cont?null:nextAfter(L,lastTs,same,t)}); }); }
  within('Внутри i2 on (вне РК3, только gs нового ключа): угадал / не угадал (наблюдательно)',U); say('- gs без открытого шага за 60 с (не вошли):',miss.i2); }

/* ══ C. Карта трудности ══ */
say('\n\n## C. Карта трудности (первое угадывание студента на шаге; шагов с ≥ 10 студентами; угадывание случайно — 33%)');
function map(title,units,key){ const m=new Map(); for(const u of units){ const k=key(u); if(k==null) continue; let s=m.get(k); if(!s) m.set(k,s=new Map()); if(!s.has(u.c)) s.set(u.c,u.ok); }
  const R=[...m].map(([k,s])=>{ const n=s.size, kk=[...s.values()].filter(Boolean).length, w=AB.stat.wilson(kk,n); return {k,n,kk,p:kk/n,lo:w.lo,hi:w.hi}; }).filter(r=>r.n>=10).sort((a,b)=>a.p-b.p||b.n-a.n);
  say('\n### '+title+' — шагов с n ≥ 10: '+R.length);
  if(!R.length) return; say('| # | Шаг | Студентов | Верно | 95% ДИ Уилсона |'); say('|---|---|---|---|---|');
  R.slice(0,10).forEach((r,i)=>say('| '+(i+1)+' | `'+r.k+'` | '+r.n+' | '+r.kk+' ('+f1(r.p)+') | '+f1(r.lo)+'–'+f1(r.hi)+' |'));
  const all=R.reduce((s,r)=>[s[0]+r.kk,s[1]+r.n],[0,0]); say('по всем шагам карты: '+f1(all[0]/all[1])+' ('+all[1]+' студенто-шагов)'); }
{ const P=[], G=[];
  for(const [lid,L] of byLid) for(const x of L){ if(x.e==='pred'&&x.ts<T14) P.push({c:lid,ok:x.ok?1:0,t:x.t,k:x.k}); if(x.e==='gs'&&!x._old) G.push({c:lid,ok:x.ok?1:0,t:x.sec+':'+x.tid,k:x.k,sk:x.sk}); }
  say('pred (РК3):',P.length,'· gs нового ключа:',G.length);
  map('РК3 «Смотрю», e4 predict — тема:шаг (k — номер открываемого шага)',P,u=>u.t+' · k'+u.k);
  map('вне РК3, i2 — раздел:задача · шаг',G,u=>u.t+' · k'+u.k);
  map('вне РК3, i2 — по приёму (sk)',G,u=>u.sk||null); }
say('\nготово');
