/* ═══ Разбор V5 e12-explain — рандомизация по ШАГУ (lk/lib/lab.js → analysis e12-explain; docs/PREREG-2026-12-07.md §8) ═══
   Единица — ключевой шаг варианта (lid, t, sd, k): первое событие stp с ks=1 этого варианта в окне 09–12.12. Ветвь — LAB.stepArm;
   поле sa, которое пишет сервер, сверяется с формулой (не совпало — запись отброшена и посчитана). Кластер — студент (lid).
   nx1 — следующий шаг верен с первой попытки: первое stp того же t, sd с номером k+1 — h=0, и в итоговой сверке chk того же варианта
     m[k+1] = '1' (m пусто — задача с ответом числом — chk ok=1); нет stp k+1 или chk за 2 ч — 0 (ITT).
   nx_h0 — stp k+1 с h=0 за 2 ч; fin_ok — chk ok=1 за 2 ч; quit_s — нет stp k+1 за 30 мин (ограничитель); expl_ok — верный ответ (только on).
   Разница долей (on − off), 95 % ДИ и p — кластерный бутстреп по студентам (B = 10 000, seed 1), tools/lab/cluster.js.
   Чувствительность: (1) первый ключевой шаг каждого студента — z / Фишер; (2) только студенты с ключевыми шагами обеих ветвей.
   Логистическая модель со случайным свободным членом студента (GLMM) — в плане §8, код допишется к разбору 14.12.

   node tools/lab/step-ab.js lab.json [--asof=2026-12-14T00:00:00Z] [--blind | --guard] [--json] [--extp-out=p.json] [--B=10000]
   node tools/lab/step-ab.js --synth=out.jsonl [--students=400] [--seed=1] [--null]
   --extp-out — записать {"e12-explain.nx1": p} для tools/analyze-ab.js --extp (Холм WAVE3). */
'use strict';
const path=require('path'), fs=require('fs');
const LAB=require(path.join(__dirname,'..','..','lk','lib','lab.js'));
const CL=require('./cluster.js');
const ID='e12-explain', MIN=60e3, HOUR=3600e3, DAY=864e5;

function units(rows,o){ o=o||{}; const X=LAB.byId(ID), t0=X.go?Date.parse(X.go):Date.parse(X.start+'T00:00:00Z'),   /* go — фактический старт (выпуск) */
    t1=Date.parse(X.stop+'T00:00:00Z')+DAY;
  const asof=o.asof||rows.reduce((a,e)=>{ const v=(r=>+r.ts||0)(e); return v>a?v:a; },0), by=new Map(); let mism=0;
  for(const r of rows){ if(!r||!LAB.okLid(r.lid)||!Number.isFinite(+r.ts)) continue; if(r.e==='stp'&&r.m!=null) continue;   /* stp с m — переход на шаг (поведение, 08.12), не «Сверить» V5 */ const x=Object.assign({},r,{ts:+r.ts}); let L=by.get(x.lid); if(!L) by.set(x.lid,L=[]); L.push(x); }
  const U=[];
  for(const [lid,L] of by){ L.sort((a,b)=>a.ts-b.ts); const seen=new Set();
    for(const s of L){ if(s.e!=='stp'||!s.ks||s.ts<t0||s.ts>=t1) continue; const key=s.t+'|'+s.sd; if(seen.has(key)) continue; seen.add(key);
      const a=LAB.stepArm(lid,ID,s.t,s.sd,s.k); if(s.sa!=null&&s.sa!==a){ mism++; continue; }
      const same=x=>x.t===s.t&&String(x.sd)===String(s.sd)&&x.ts>=s.ts;
      const nx=L.find(x=>x.e==='stp'&&same(x)&&x.k===s.k+1&&x.ts<=s.ts+2*HOUR), ck=L.find(x=>x.e==='chk'&&same(x)&&x.ts<=s.ts+2*HOUR);
      const ex=L.find(x=>x.e==='expl'&&x.a==null&&same(x)&&x.k===s.k&&x.ts<=s.ts+2*HOUR);   /* ответ; expl с a — свечение наставника */
      const item=ck?(ck.m===''||ck.m==null?!!ck.ok:String(ck.m)[s.k+1]==='1'):false;
      const u={c:lid,arm:a,a:a==='on'?1:0,ts:s.ts,t:s.t,k:s.k,
        nx1:s.ts+2*HOUR>asof?null:(nx&&!nx.h&&item?1:0),
        nx_h0:s.ts+2*HOUR>asof?null:(nx&&!nx.h?1:0),
        fin_ok:s.ts+2*HOUR>asof?null:(ck&&ck.ok?1:0),
        quit_s:s.ts+30*MIN>asof?null:(L.find(x=>x.e==='stp'&&same(x)&&x.k===s.k+1&&x.ts<=s.ts+30*MIN)?0:1),
        expl_ok:a==='on'&&ex?(ex.ok?1:0):null};
      U.push(u); } }
  return {U,mism,asof}; }

function analyze(rows,o){ o=o||{}; const X=LAB.byId(ID), {U,mism,asof}=units(rows,o);
  const stud=a=>new Set(U.filter(u=>u.arm===a).map(u=>u.c)).size;
  const out={id:ID,asof:new Date(asof).toISOString(),armMismatch:mism,steps:{off:U.filter(u=>u.arm==='off').length,on:U.filter(u=>u.arm==='on').length},
    students:{off:stud('off'),on:stud('on')},minN:X.minN,metrics:[]};
  if(o.blind) return out;
  const names=o.guard?['quit_s']:['nx1','nx_h0','fin_ok','quit_s'];
  for(const m of names){ const L=U.filter(u=>u[m]!=null).map(u=>({c:u.c,a:u.a,y:u[m]})), r=CL.boot(L,{B:o.B||10000,seed:1});
    const row={metric:m,title:LAB.METRICS[m],role:m===X.primary?'первичная':m==='quit_s'?'ограничитель':'вторичная',boot:r,
      ready:Math.min(r.n0,r.n1)>=X.minN};
    if(m===X.primary&&!o.guard){ row.first=CL.firstPer(L); const both=new Set([...new Set(L.filter(u=>u.a).map(u=>u.c))].filter(c=>L.some(u=>u.c===c&&!u.a)));
      row.both=CL.boot(L.filter(u=>both.has(u.c)),{B:o.B||10000,seed:1}); }
    if(o.guard){ row.harm=Math.min(out.students.off,out.students.on)>=30&&r.lo!=null&&r.lo>0.10; }
    out.metrics.push(row); }
  if(!o.guard){ const E=U.filter(u=>u.expl_ok!=null); out.expl={n:E.length,k:E.filter(u=>u.expl_ok).length}; }
  return out; }

function markdown(R){ const L=['## '+ID+' — по шагу (tools/lab/step-ab.js)','','Срез: '+R.asof+' · ключевых шагов: off '+R.steps.off+', on '+R.steps.on+
  ' · студентов: off '+R.students.off+', on '+R.students.on+(R.armMismatch?' · записей с ветвью не по формуле отброшено: '+R.armMismatch:''),''];
  if(!R.metrics.length){ L.push('_Слепой срез: исходы скрыты._'); return L.join('\n'); }
  L.push('| Метрика | Роль | off | on | Разница, п. п. [95 % ДИ, кластерный бутстреп] | p |','|---|---|---|---|---|---|');
  for(const m of R.metrics){ const b=m.boot; L.push('| `'+m.metric+'` '+m.title+' | '+m.role+' | '+b.k0+'/'+b.n0+' = '+CL.pct(b.p0)+' | '+b.k1+'/'+b.n1+' = '+CL.pct(b.p1)+' | '+
    CL.pp(b.d)+' ['+CL.pp(b.lo)+'; '+CL.pp(b.hi)+'] | '+CL.fp(b.p)+(m.ready?'':' (меньше minN — только описание)')+(m.harm?' · **ВРЕД: остановить on**':'')+' |'); }
  const P=R.metrics.find(m=>m.first); if(P){ L.push('','Чувствительность: первый ключевой шаг студента — '+CL.pp(P.first.d)+' ['+CL.pp(P.first.lo)+'; '+CL.pp(P.first.hi)+'], p = '+CL.fp(P.first.p)+
    (P.first.test?' ('+P.first.test+')':'')+'; студенты с шагами обеих ветвей ('+P.both.clusters+') — '+CL.pp(P.both.d)+' ['+CL.pp(P.both.lo)+'; '+CL.pp(P.both.hi)+'], p = '+CL.fp(P.both.p)+'.'); }
  if(R.expl) L.push('','Верных ответов на «Почему так?» (on, описательно): '+R.expl.k+' из '+R.expl.n+'.');
  return L.join('\n'); }

/* синтетика: студенты решают варианты; на ключевом шаге ветвь по формуле; nx1 с вероятностью p[ветвь] */
function synth(o){ o=o||{}; const N=o.students||400, seed=o.seed||1, r=CL.rng(seed*97+3), P=o.p||[0.45,0.55], T0=Date.parse('2026-12-09T06:00:00Z'), rows=[], TP=['perp','fig','apex','tsph'];
  const AL='abcdefghijklmnopqrstuvwxyz0123456789';
  for(let i=0;i<N;i++){ let lid=''; const q=CL.rng(i*7919+seed*31+1); for(let j=0;j<16;j++) lid+=AL[Math.floor(q()*36)];
    const nv=1+Math.floor(r()*4);
    for(let v=0;v<nv;v++){ const t=TP[Math.floor(r()*TP.length)], sd='s'+i+'v'+v, k=1+Math.floor(r()*2), N_=k+3, ts=T0+Math.floor(r()*3*DAY), a=LAB.stepArm(lid,ID,t,sd,k);
      const put=(e,dt,f)=>rows.push(Object.assign({lid,e,ts:ts+dt,arms:{}},f));
      for(let s=0;s<=k;s++) put('stp',s*2*MIN,{t,sd,k:s,h:0,ks:s===k?1:undefined,sa:s===k?a:undefined});
      if(a==='on') put('expl',k*2*MIN+20e3,{t,sd,k,ok:r()<0.7?1:0});
      if(r()<0.1) continue;   /* бросил вариант */
      const good=r()<P[a==='on'?1:0];
      put('stp',(k+1)*2*MIN,{t,sd,k:k+1,h:good?0:(r()<0.5?1:0)});
      for(let s=k+2;s<N_;s++) put('stp',s*2*MIN,{t,sd,k:s,h:0});
      const m=Array.from({length:N_},(_,j)=>j===k+1?(good?'1':(r()<0.5?'1':'0')):'1').join('');
      put('chk',N_*2*MIN,{t,sd,m,ok:m.indexOf('0')<0?1:0}); } }
  return rows.map(x=>{ const y={}; Object.keys(x).forEach(k=>{ if(x[k]!==undefined) y[k]=x[k]; }); return y; }); }

if(require.main===module){ const A=process.argv.slice(2), arg=(k,d)=>{ const a=A.find(x=>x.startsWith('--'+k+'=')); return a?a.slice(k.length+3):d; }, has=k=>A.includes('--'+k);
  const sy=arg('synth',null); if(sy){ const rows=synth({students:+arg('students','400'),seed:+arg('seed','1'),p:has('null')?[0.5,0.5]:undefined});
    fs.writeFileSync(sy,rows.map(x=>JSON.stringify(x)).join('\n')+'\n'); console.log('записано событий: '+rows.length+' → '+sy); process.exit(0); }
  const file=A.find(x=>!x.startsWith('--')); if(!file){ console.error('Использование: node tools/lab/step-ab.js lab.json [--asof=ISO] [--blind|--guard] [--json] [--extp-out=p.json] | --synth=файл'); process.exit(2); }
  const asof=arg('asof',null), R=analyze(CL.readRows(file),{asof:asof?Date.parse(asof):null,blind:has('blind'),guard:has('guard'),B:+arg('B','10000')});
  const xo=arg('extp-out',null); if(xo&&!has('blind')&&!has('guard')){ const m=R.metrics.find(x=>x.metric==='nx1'); fs.writeFileSync(xo,JSON.stringify({'e12-explain.nx1':m&&m.boot.p},null,1)+'\n'); }
  console.log(has('json')?JSON.stringify(R,null,1):markdown(R)); }
module.exports={units,analyze,markdown,synth,ID};
