/* ═══ Разбор ставок подготовки к ДЗ (08.12, решение владельца): e16-dzq — ГЛАВНОЕ «Угадай шаг» и ЗАПАСНОЕ «Объясни шаг»; e15-dzstuck, e17-dzplan ═══
   Определения — поле analysis каждой записи (lk/lib/lab.js), объёмы и прогнозы — docs/lab/BETS-SPEC.md.
   e16 — единица тест-проба dzt. ГЛАВНАЯ — end («Проверь себя» в конце варианта, одна на шаг; ветвь — шага этого варианта): probe_next
         (next − none) — семья GUESS, m = 1; probe_why (why − none) — EXPLAIN, m = 1; чувствительность — внутри варианта. Вторичная — meet
         (перенос: первая на приём; ветвь — первого годного шага приёма, meet — другой навык и ≥ 1 ч). srca сервера сверяется с LAB.stepArm,
         шаг пробы должен быть годным (dzq a=show) и раньше пробы; кластер студент. delay не делается. Вторичные по шагу: fin_next, fin_why,
         quit30 (ограничитель), nxt_s (описательно).
   e15 — единица вариант (первый сигнал dzstk a=sig на вариант), кластер студент; adv10, fin2h, leave2 (ограничитель).
   e17 — единица студент (первый fin m=dz); ret2, ret2any (ограничитель), fin48; z-тест / Фишер, ДИ Ньюкомба.
   Холм: BETS, m = 2 — e15.adv10, e17.ret2 (нет p — в поправке 1).

   node tools/lab/bets-ab.js lab.json [--asof=ISO] [--blind | --guard] [--json] [--B=10000]
   node tools/lab/bets-ab.js --synth=out.jsonl [--students=600] [--seed=1] [--null]
   --blind — только объёмы по ветвям (промежуточно); --guard — только ограничители (leave2, quit30, ret2any). */
'use strict';
const path=require('path'), fs=require('fs');
const LAB=require(path.join(__dirname,'..','..','lk','lib','lab.js'));
const AB=require(path.join(__dirname,'..','..','lk','lib','ab.js'));
const CL=require('./cluster.js');
const MIN=60e3, HOUR=3600e3, DAY=864e5, MSK=3*HOUR;
const mskDay=ts=>Math.floor((ts+MSK)/DAY), mskDayEnd=d=>(d+1)*DAY-MSK;
const IDS=['e15-dzstuck','e16-dzq','e17-dzplan'], BETS=[['e15-dzstuck','adv10'],['e17-dzplan','ret2']], SOLO={GUESS:['e16-dzq','probe_next'],EXPLAIN:['e16-dzq','probe_why']};
const GUARD={'e15-dzstuck':['leave2'],'e16-dzq':['quit30'],'e17-dzplan':['ret2any']};   /* ограничители */
const win=x=>[x.go?Date.parse(x.go):Date.parse(x.start+'T00:00:00Z'),Date.parse(x.stop+'T00:00:00Z')+DAY];
const isStp=x=>x.e==='stp'&&x.m!=null, same=(a,b)=>a.t===b.t&&String(a.sd)===String(b.sd);

function group(rows){ const by=new Map();
  for(const r of rows){ if(!r||!LAB.okLid(r.lid)) continue; const ts=typeof r.ts==='string'?Date.parse(r.ts):+r.ts; if(!Number.isFinite(ts)) continue;
    const x=Object.assign({},r,{ts}); let L=by.get(x.lid); if(!L) by.set(x.lid,L=[]); L.push(x); }
  for(const L of by.values()) L.sort((a,b)=>a.ts-b.ts); return by; }
/* ветвь студента: по формуле; запись с другой ветвью — студент отброшен и посчитан */
function armOk(lid,L,id){ const a=LAB.arm(lid,id); return L.every(e=>!e.arms||e.arms[id]==null||e.arms[id]===a)?a:null; }

function e15(by,asof){ const X=LAB.byId('e15-dzstuck'), [t0,t1]=win(X), U=[], seen={off:new Set(),on:new Set()}; let mism=0;
  for(const [lid,L] of by){ const a=armOk(lid,L,X.id); if(!a){ if(L.some(e=>e.arms&&e.arms[X.id]!=null)) mism++; continue; } const got=new Set();
    for(const s of L){ if(s.e!=='dzstk'||s.a!=='sig'||s.ts<t0||s.ts>=t1) continue; const key=s.t+'|'+s.sd; if(got.has(key)) continue; got.add(key); seen[a].add(lid);
      const adv=s.ts+10*MIN>asof?null:(L.some(x=>isStp(x)&&x.m==='dz'&&same(x,s)&&x.k>s.k&&x.ts>s.ts&&x.ts<=s.ts+10*MIN)?1:0);
      const fin=s.ts+2*HOUR>asof?null:(L.some(x=>x.e==='fin'&&same(x,s)&&x.ts>=s.ts&&x.ts<=s.ts+2*HOUR)?1:0);
      const lv=s.ts+2*MIN>asof?null:(L.some(x=>x.e==='dzout'&&same(x,s)&&x.ts>=s.ts&&x.ts<=s.ts+2*MIN)?1:0);
      U.push({c:lid,arm:a,a:a==='on'?1:0,adv10:adv,fin2h:fin,leave2:lv}); } }
  return {U,mism,students:{off:seen.off.size,on:seen.on.size}}; }

function e16(by,asof){ const X=LAB.byId('e16-dzq'), [t0,t1]=win(X), U=[], st={none:new Set(),next:new Set(),why:new Set()}; let mism=0;
  for(const [lid,L] of by){ const got=new Set();
    for(const s of L){ if(s.e!=='dzq'||s.a!=='show'||s.ts<t0||s.ts>=t1) continue; const key=s.t+'|'+s.sd+'|'+s.k; if(got.has(key)) continue; got.add(key);
      const a=LAB.stepArm(lid,X.id,s.t,s.sd,s.k); if(s.sa!=null&&s.sa!==a||s.q!==a){ mism++; continue; } st[a].add(lid);
      const fin=s.ts+2*HOUR>asof?null:(L.some(x=>x.e==='fin'&&x.m==='dz'&&same(x,s)&&x.ts>=s.ts&&x.ts<=s.ts+2*HOUR)?1:0);
      const quit=s.ts+30*MIN>asof?null:(L.some(x=>x.ts>s.ts&&x.ts<=s.ts+30*MIN&&same(x,s)&&(isStp(x)&&x.k>s.k||x.e==='fin'))?0:1);
      const n2=L.find(x=>isStp(x)&&same(x,s)&&x.ts>s.ts&&x.k===s.k+2&&x.s!=null);
      U.push({c:lid,arm:a,fin,quit30:quit,nxt_s:n2?n2.s:null}); } }
  /* тест-пробы: первая по каждому приёму у студента; ветвь — шага первого знакомства */
  const P=[], bad={mism:0,nosrc:0,meet:0};
  for(const [lid,L] of by){ const got=new Set();
    for(const s of L){ if(s.e!=='dzt'||s.ts<t0||s.ts>=t1+2*DAY||s.kind==='delay') continue;
      const key=s.kind==='end'?'end|'+s.t+'|'+s.sd+'|'+s.k:'meet|'+s.sk; if(got.has(key)) continue; got.add(key);   /* end — одна на шаг, meet — одна на приём */
      if(s.src_t==null){ bad.nosrc++; continue; }
      const a=LAB.stepArm(lid,X.id,s.src_t,s.src_sd,s.src_k); if(s.srca!=null&&s.srca!==a){ bad.mism++; continue; }
      const src=L.find(x=>x.e==='dzq'&&x.a==='show'&&x.t===s.src_t&&String(x.sd)===String(s.src_sd)&&x.k===s.src_k&&x.ts<=s.ts&&x.ts>=t0&&x.ts<t1);
      if(!src){ bad.nosrc++; continue; }
      if(s.kind==='meet'&&(s.ts-src.ts<HOUR||s.t===s.src_t)){ bad.meet++; continue; }
      P.push({c:lid,arm:a,y:s.ok?1:0,kind:s.kind,v:s.t+'|'+s.sd}); } }
  return {U,P,bad,mism,students:{none:st.none.size,next:st.next.size,why:st.why.size}}; }

function e17(by,asof){ const X=LAB.byId('e17-dzplan'), [t0,t1]=win(X), U=[]; let mism=0;
  for(const [lid,L] of by){ const a=armOk(lid,L,X.id); if(!a){ if(L.some(e=>e.arms&&e.arms[X.id]!=null)) mism++; continue; }
    const F=L.find(x=>x.e==='fin'&&x.m==='dz'&&x.ts>=t0&&x.ts<t1); if(!F) continue; const d=mskDay(F.ts), closed=mskDayEnd(d+1)<=asof;
    U.push({c:lid,arm:a,a:a==='on'?1:0,
      ret2:closed?(L.filter(x=>isStp(x)&&mskDay(x.ts)===d+1).length>=2?1:0):null,
      ret2any:closed?(L.some(x=>mskDay(x.ts)===d+1)?1:0):null,
      fin48:F.ts+48*HOUR>asof?null:(L.some(x=>x.e==='fin'&&x.m==='dz'&&x.t!==F.t&&x.ts>F.ts&&x.ts<=F.ts+48*HOUR)?1:0)}); }
  return {U,mism}; }

const cnt=(U,arms)=>Object.fromEntries(arms.map(a=>[a,U.filter(u=>u.arm===a).length]));
function bin(U,m,isT,isC,o){ const L=U.filter(u=>u[m]!=null&&(isT(u)||isC(u))).map(u=>({c:u.c,a:isT(u)?1:0,y:u[m]}));
  return Object.assign({metric:m,title:LAB.METRICS[m]||m},CL.boot(L,{B:o.B,seed:1})); }
function plain(U,m){ const L=U.filter(u=>u[m]!=null), n1=L.filter(u=>u.a).length, k1=L.filter(u=>u.a&&u[m]).length, n0=L.length-n1, k0=L.filter(u=>!u.a&&u[m]).length;
  const r={metric:m,title:LAB.METRICS[m]||m,n0,k0,n1,k1,p0:n0?k0/n0:null,p1:n1?k1/n1:null,d:null,lo:null,hi:null,p:null};
  if(n0&&n1){ const D=AB.stat.newcombe(k1,n1,k0,n0), P=AB.stat.pBin(k1,n1,k0,n0); Object.assign(r,{d:D.d,lo:D.lo,hi:D.hi,p:P.p,test:P.test}); } return r; }

function analyze(rows,o){ o=o||{}; const by=group(rows), asof=o.asof||rows.reduce((a,e)=>{ const v=(r=>+r.ts||0)(e); return v>a?v:a; },0);
  const A=e15(by,asof), Q=e16(by,asof), P=e17(by,asof), out={asof:new Date(asof).toISOString(),blind:!!o.blind,guard:!!o.guard,exps:[]};
  const pick=(id,ms)=>o.guard?ms.filter(m=>GUARD[id].indexOf(m.metric)>=0):ms;
  const r15={id:'e15-dzstuck',unit:'вариант',students:A.students,units:cnt(A.U,['off','on']),armMismatch:A.mism,metrics:[]};
  const r16={id:'e16-dzq',unit:'тест-проба: end — главная (ветвь шага), meet — перенос (ветвь первого знакомства); вторичные — годный шаг',students:Q.students,units:cnt(Q.U,['none','next','why']),
    probes:cnt(Q.P,['none','next','why']),probesDropped:Q.bad,armMismatch:Q.mism,metrics:[]};
  const r17={id:'e17-dzplan',unit:'студент',units:cnt(P.U,['off','on']),armMismatch:P.mism,metrics:[]};
  if(!o.blind){ const T=u=>u.arm==='on', C=u=>u.arm==='off', N=u=>u.arm==='none';
    r15.metrics=pick('e15-dzstuck',['adv10','fin2h','leave2'].map(m=>Object.assign(bin(A.U,m,T,C,o),{role:m==='adv10'?'главная':m==='leave2'?'ограничитель':'вторичная'})));
    r15.firstPer=o.guard?null:CL.firstPer(A.U.filter(u=>u.adv10!=null).map(u=>({c:u.c,a:u.a,y:u.adv10})));
    const PB=(kind,arm,m,role,fam)=>Object.assign(CL.boot(Q.P.filter(u=>u.kind===kind&&(u.arm===arm||u.arm==='none')).map(u=>({c:u.c,a:u.arm===arm?1:0,y:u.y})),{B:o.B,seed:1}),
      {metric:m,title:LAB.METRICS[m],role,contrast:arm+' − none'},fam?{family:fam}:{});
    const pn=PB('end','next','probe_next','ГЛАВНОЕ «Угадай шаг»','GUESS, m = 1'), pw=PB('end','why','probe_why','ЗАПАСНОЕ «Объясни шаг»','EXPLAIN, m = 1');
    pn.pHolm=pn.p; pw.pHolm=pw.p;   /* семьи из одной проверки: поправка не меняет p */
    r16.metrics=pick('e16-dzq',[pn,pw,PB('meet','next','probe_next_meet','вторичная (перенос)'),PB('meet','why','probe_why_meet','вторичная (перенос)'),
      Object.assign(bin(Q.U,'fin',u=>u.arm==='next',N,o),{metric:'fin_next',title:LAB.METRICS.fin_next,role:'вторичная',contrast:'next − none'}),
      Object.assign(bin(Q.U,'fin',u=>u.arm==='why',N,o),{metric:'fin_why',title:LAB.METRICS.fin_why,role:'вторичная',contrast:'why − none'}),
      Object.assign(bin(Q.U,'quit30',u=>u.arm==='next',N,o),{role:'ограничитель',contrast:'next − none'}),
      Object.assign(bin(Q.U,'quit30',u=>u.arm==='why',N,o),{role:'ограничитель',contrast:'why − none'})]);
    if(!o.guard){ const mean=a=>{ const v=Q.U.filter(u=>u.arm===a&&u.nxt_s!=null).map(u=>u.nxt_s); return {n:v.length,mean:v.length?v.reduce((s,x)=>s+x,0)/v.length:null}; };
      r16.nxt_s={none:mean('none'),next:mean('next'),why:mean('why')};
      /* чувствительность: только meet / только delay (описательно) */
      /* чувствительность: end только в вариантах, где есть пробы обеих сравниваемых ветвей (внутри варианта) */
      const within=arm=>{ const E=Q.P.filter(u=>u.kind==='end'&&(u.arm===arm||u.arm==='none')), V=new Map(); E.forEach(u=>{ const g=V.get(u.c+'|'+u.v)||new Set(); g.add(u.arm); V.set(u.c+'|'+u.v,g); });
        return CL.boot(E.filter(u=>V.get(u.c+'|'+u.v).size===2).map(u=>({c:u.c,a:u.arm===arm?1:0,y:u.y})),{B:Math.min(o.B||10000,2000),seed:1}); };
      r16.within={next:within('next'),why:within('why')}; }
    r17.metrics=pick('e17-dzplan',['ret2','ret2any','fin48'].map(m=>Object.assign(plain(P.U,m),{role:m==='ret2'?'главная':m==='ret2any'?'ограничитель':'вторичная'})));
    if(!o.guard){ const ps=BETS.map(([id,m])=>{ const r=[r15,r16,r17].find(x=>x.id===id), c=r.metrics.find(z=>z.metric===m&&z.role==='главная'); return c&&c.p!=null?c.p:1; });
      const adj=AB.stat.holm(ps); BETS.forEach(([id,m],i)=>{ const r=[r15,r16,r17].find(x=>x.id===id), c=r.metrics.find(z=>z.metric===m&&z.role==='главная'); if(c) c.pHolm=adj[i]; }); } }
  out.exps=[r15,r16,r17]; return out; }

function markdown(R){ const L=['# Ставки BETS — подготовка к ДЗ (срез '+R.asof+')',''];
  for(const r of R.exps){ L.push('## '+r.id+' · единица — '+r.unit,'', 'единиц: '+Object.keys(r.units).map(a=>a+' '+r.units[a]).join(', ')+
      (r.students?' · студентов: '+Object.keys(r.students).map(a=>a+' '+r.students[a]).join(', '):'')+(r.armMismatch?' · отброшено с чужой ветвью: '+r.armMismatch:''),'');
    if(r.probes) L.push('тест-проб (end — по ветви шага, meet — первого знакомства): '+Object.keys(r.probes).map(a=>a+' '+r.probes[a]).join(', ')+
      ' · отброшено: без шага знакомства '+r.probesDropped.nosrc+', чужая ветвь '+r.probesDropped.mism+', meet не по правилу '+r.probesDropped.meet,'');
    if(R.blind){ L.push('_Слепой срез: исходы скрыты._',''); continue; }
    L.push('| Метрика | Роль | Сравнение | контроль | лечение | Разница, п. п. [95 % ДИ] | p | p (Холм; семья) |','|---|---|---|---|---|---|---|---|');
    for(const m of r.metrics) L.push('| `'+m.metric+'` '+m.title+' | '+m.role+' | '+(m.contrast||'on − off')+' | '+m.k0+'/'+m.n0+' = '+CL.pct(m.p0)+' | '+m.k1+'/'+m.n1+' = '+CL.pct(m.p1)+
      ' | '+CL.pp(m.d)+' ['+CL.pp(m.lo)+'; '+CL.pp(m.hi)+'] | '+CL.fp(m.p)+(m.test?' ('+m.test+')':'')+' | '+(m.pHolm!=null?CL.fp(m.pHolm)+' ('+(m.family||'BETS, m = 2')+')':'')+' |');
    if(r.within) L.push('','Внутри варианта (чувствительность, end): '+['next','why'].map(a=>a+' − none '+CL.pp(r.within[a].d)+' ['+CL.pp(r.within[a].lo)+'; '+CL.pp(r.within[a].hi)+'], p = '+CL.fp(r.within[a].p)+' (проб '+(r.within[a].n0+r.within[a].n1)+')').join(' · '));
    if(r.nxt_s) L.push('','Секунд на следующем шаге (описательно): '+Object.keys(r.nxt_s).map(a=>a+' '+(r.nxt_s[a].mean==null?'—':Math.round(r.nxt_s[a].mean))+' (n='+r.nxt_s[a].n+')').join(', '));
    L.push(''); }
  return L.join('\n'); }

/* ── синтетика: студенты подготовки к ДЗ с известными эффектами (для проверки разбора) ── */
function synth(o){ o=o||{}; const N=o.students||600, r=CL.rng((o.seed||1)*97+3), T0=Date.parse('2026-12-09T08:00:00Z'), rows=[];
  const E=Object.assign({adv:[0.55,0.7],fin:[0.65,0.78],ret:[0.2,0.32]},o.eff||{}), AB_='abcdefghijklmnopqrstuvwxyz0123456789';
  for(let i=0;i<N;i++){ const R=CL.rng(i*7919+(o.seed||1)*104729+17); let lid=''; for(let j=0;j<16;j++) lid+=AB_[Math.floor(R()*36)];
    const arms={'e15-dzstuck':LAB.arm(lid,'e15-dzstuck'),'e17-dzplan':LAB.arm(lid,'e17-dzplan')}, put=(e,ts,f)=>rows.push(Object.assign({lid,e,ts,arms},f||{})), ts0=T0+Math.floor(r()*3*DAY), t='ng'+(1+i%5)+':x'+(i%7), sd='s'+i, n=4;
    let ts=ts0, k=0; put('stp',ts,{t,sd,k:0,n,m:'dz',h:0});
    /* e16: годные шаги 0..n−2, ветвь по шагу; вероятность дойти до конца — по ветви */
    let quit=false;
    for(k=0;k<n-1&&!quit;k++){ const a=LAB.stepArm(lid,'e16-dzq',t,sd,k); put('dzq',ts+1000,{t,sd,k,q:a,a:'show',sa:a});
      if(k===1&&arms['e15-dzstuck']){ put('dzstk',ts+90e3,{t,sd,k,sig:'idle',a:'sig'}); const on=arms['e15-dzstuck']==='on'; if(on) put('dzstk',ts+91e3,{t,sd,k,sig:'idle',a:'show'});
        if(r()>E.adv[on?1:0]){ if(r()<0.3) put('dzout',ts+100e3,{t,sd,k}); quit=true; break; } ts+=3*MIN; }
      const pf=Math.pow(E.fin[a==='none'?0:1],1/(n-1)); if(r()>pf){ quit=true; break; }
      ts+=40e3; put('stp',ts,{t,sd,k:k+1,n,m:'dz',h:0,s:40}); }
    /* тест-проба по приёму шага 0 (знакомство — шаг 0 этого варианта): через 2–30 ч в другом навыке; верно — по ветви знакомства */
    if(r()<(E.pprobe||0.6)){ const a0=LAB.stepArm(lid,'e16-dzq',t,sd,0), u=ts0+(2+Math.floor(r()*28))*HOUR, pk=E.probe||{none:0.5,next:0.62,why:0.56};
      put('dzt',u,{t:'ng'+(1+(i+1)%5)+':y'+(i%3),sd:'p'+i,k:1,sk:'hf',kind:'meet',ok:r()<pk[a0]?1:0,src_t:t,src_sd:sd,src_k:0,srca:a0}); }
    if(!quit){ put('fin',ts,{t,sd,n,m:'dz'});
      /* «Проверь себя»: 2 пробы по годным шагам этого варианта (один из ветви с вопросом, один из none — если есть) */
      const pe=E.end||{none:0.7,next:0.8,why:0.75}, el=[0,1,2].map(kk=>({kk,a:LAB.stepArm(lid,'e16-dzq',t,sd,kk)}));
      [el.find(x=>x.a!=='none'),el.find(x=>x.a==='none')].filter(Boolean).forEach((x,j)=>put('dzt',ts+(j+1)*5000,{t,sd,k:x.kk,kind:'end',ok:r()<pe[x.a]?1:0,src_t:t,src_sd:sd,src_k:x.kk,srca:x.a})); const on=arms['e17-dzplan']==='on'; if(on) put('dzpl',ts+1000,{t,a:'show'});
      if(r()<E.ret[on?1:0]){ const d=mskDay(ts)+1, u=mskDayEnd(d)-10*HOUR; put('stp',u,{t,sd:'r'+i,k:0,n,m:'dz',h:0}); put('stp',u+MIN,{t,sd:'r'+i,k:1,n,m:'dz',h:0,s:60}); } } }
  return rows; }

if(require.main===module){ const A=process.argv.slice(2), arg=(k,d)=>{ const a=A.find(x=>x.startsWith('--'+k+'=')); return a?a.slice(k.length+3):d; }, has=k=>A.includes('--'+k);
  const sy=arg('synth',null); if(sy){ const rows=synth({students:+arg('students','600'),seed:+arg('seed','1'),eff:has('null')?{adv:[.6,.6],fin:[.7,.7],ret:[.2,.2],probe:{none:.5,next:.5,why:.5},end:{none:.7,next:.7,why:.7}}:undefined});
    fs.writeFileSync(sy,rows.map(x=>JSON.stringify(x)).join('\n')+'\n'); console.log('записано событий: '+rows.length+' → '+sy); process.exit(0); }
  const file=A.find(x=>!x.startsWith('--')); if(!file){ console.error('Использование: node tools/lab/bets-ab.js lab.json [--asof=ISO] [--blind | --guard] [--json] | --synth=файл'); process.exit(2); }
  const asof=arg('asof',null), R=analyze(CL.readRows(file),{asof:asof?Date.parse(asof):null,blind:has('blind'),guard:has('guard'),B:+arg('B','10000')});
  console.log(has('json')?JSON.stringify(R,null,1):markdown(R)); }

module.exports={analyze,markdown,synth,IDS,BETS,SOLO,GUARD};
