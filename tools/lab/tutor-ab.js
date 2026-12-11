/* ═══ Разбор V4 e14-first — наставник «Сначала твоя версия», рандомизация по АККАУНТУ (lk/lib/lab.js → analysis e14-first; PREREG §8) ═══
   Данные — журнал наставника GET /api/admin/rk3/asklog (без текста вопросов): ts, tid, k, mode, cls, good, x14, ah, f14, out, outs.
   Ветвь x14 пишет сервер наставника (LAB.accArm по id аккаунта); ah — псевдоним аккаунта; lid лаборатории здесь нет и не нужен.
   Единица — эпизод (ah, tid, k): первый подходящий вопрос (строка с x14) по этому шагу в окне 09–12.12; кластер — аккаунт.
   out30 — у первого ответа эпизода out=1 (первая сверка того же варианта за 30 мин верна); нет — 0 (ITT); эпизоды, у которых 30 мин не
   прошли к срезу, не входят. down — доля 👎 среди оценённых ответов эпизода (строки того же ah, tid, k за 30 мин от первого; ограничитель);
   reask10 — ещё вопрос по тому же шагу за 10 мин; f14 — ответ «сначала твоя версия» отдан (только on). Аккаунт с разными x14 — отброшен.
   Разница долей (on − off), 95 % ДИ и p — кластерный бутстреп по аккаунтам (B = 10 000, seed 1); чувствительность — первый эпизод аккаунта.

   node tools/lab/tutor-ab.js asklog.json [--asof=ISO] [--blind | --guard] [--json] [--extp-out=p.json] [--B=10000]
   node tools/lab/tutor-ab.js --synth=out.json [--accounts=300] [--seed=1] [--null] */
'use strict';
const path=require('path'), fs=require('fs');
const LAB=require(path.join(__dirname,'..','..','lk','lib','lab.js'));
const CL=require('./cluster.js');
const ID='e14-first', MIN=60e3, DAY=864e5;

function episodes(rows,o){ o=o||{}; const X=LAB.byId(ID), t0=X.go?Date.parse(X.go):Date.parse(X.start+'T00:00:00Z'),   /* go — фактический старт (выпуск) */
    t1=Date.parse(X.stop+'T00:00:00Z')+DAY;
  const R=(rows||[]).filter(r=>r&&X.arms.indexOf(r.x14)>=0&&r.ah&&Number.isFinite(+r.ts)).map(r=>Object.assign({},r,{ts:+r.ts})).sort((a,b)=>a.ts-b.ts);
  const asof=o.asof||R.reduce((a,e)=>{ const v=(r=>r.ts)(e); return v>a?v:a; },0);
  const armOf=new Map(), bad=new Set(); for(const r of R){ const a=armOf.get(r.ah); if(a&&a!==r.x14) bad.add(r.ah); else armOf.set(r.ah,r.x14); }
  const E=new Map();
  for(const r of R){ if(bad.has(r.ah)||r.ts<t0||r.ts>=t1) continue; const key=r.ah+'|'+r.tid+'|'+(r.k==null?-1:r.k); if(E.has(key)) continue; E.set(key,r); }
  const U=[];
  for(const [key,f] of E){ const kk=f.k==null?-1:f.k, same=r=>r.ah===f.ah&&r.tid===f.tid&&(r.k==null?-1:r.k)===kk;
    const ep=R.filter(r=>same(r)&&r.ts>=f.ts&&r.ts<=f.ts+30*MIN), rated=ep.filter(r=>r.good===0||r.good===1);
    U.push({c:f.ah,arm:f.x14,a:f.x14==='on'?1:0,ts:f.ts,
      out30:f.ts+30*MIN>asof?null:(f.out===1?1:0),
      reask10:f.ts+10*MIN>asof?null:(R.some(r=>same(r)&&r.ts>f.ts&&r.ts<=f.ts+10*MIN)?1:0),
      f14:f.x14==='on'?(ep.some(r=>r.f14===1)?1:0):null,
      rated:rated.map(r=>r.good===0?1:0)}); }
  return {U,dropped:bad.size,asof}; }

function analyze(rows,o){ o=o||{}; const X=LAB.byId(ID), {U,dropped,asof}=episodes(rows,o);
  const acc=a=>new Set(U.filter(u=>u.arm===a).map(u=>u.c)).size;
  const out={id:ID,asof:new Date(asof).toISOString(),accountsDropped:dropped,episodes:{off:U.filter(u=>u.arm==='off').length,on:U.filter(u=>u.arm==='on').length},
    accounts:{off:acc('off'),on:acc('on')},minN:X.minN,metrics:[]};
  if(o.blind) return out;
  const B=o.B||10000, row=(m,L,role)=>{ const r=CL.boot(L,{B,seed:1}); return {metric:m,title:LAB.METRICS[m],role,boot:r,ready:Math.min(r.n0,r.n1)>=X.minN}; };
  /* down — по ответам (оценённым), кластер — аккаунт */
  const D=[]; U.forEach(u=>u.rated.forEach(y=>D.push({c:u.c,a:u.a,y})));
  const G=row('down',D,'ограничитель'); G.harm=Math.min(out.accounts.off,out.accounts.on)>=30&&G.boot.lo!=null&&G.boot.lo>0.10;
  if(o.guard){ out.metrics.push(G); return out; }
  const P=row('out30',U.filter(u=>u.out30!=null).map(u=>({c:u.c,a:u.a,y:u.out30})),'первичная'); P.first=CL.firstPer(U.filter(u=>u.out30!=null).map(u=>({c:u.c,a:u.a,y:u.out30})));
  out.metrics.push(P,G,row('reask10',U.filter(u=>u.reask10!=null).map(u=>({c:u.c,a:u.a,y:u.reask10})),'вторичная (описательно)'));
  const F=U.filter(u=>u.f14!=null); out.f14={n:F.length,k:F.filter(u=>u.f14).length};
  return out; }

function markdown(R){ const L=['## '+ID+' — по аккаунту (tools/lab/tutor-ab.js)','','Срез: '+R.asof+' · эпизодов: off '+R.episodes.off+', on '+R.episodes.on+
  ' · аккаунтов: off '+R.accounts.off+', on '+R.accounts.on+(R.accountsDropped?' · аккаунтов с разными ветвями отброшено: '+R.accountsDropped:''),''];
  if(!R.metrics.length){ L.push('_Слепой срез: исходы скрыты._'); return L.join('\n'); }
  L.push('| Метрика | Роль | off | on | Разница, п. п. [95 % ДИ, кластерный бутстреп] | p |','|---|---|---|---|---|---|');
  for(const m of R.metrics){ const b=m.boot; L.push('| `'+m.metric+'` '+m.title+' | '+m.role+' | '+b.k0+'/'+b.n0+' = '+CL.pct(b.p0)+' | '+b.k1+'/'+b.n1+' = '+CL.pct(b.p1)+' | '+
    CL.pp(b.d)+' ['+CL.pp(b.lo)+'; '+CL.pp(b.hi)+'] | '+CL.fp(b.p)+(m.ready?'':' (меньше minN — только описание)')+(m.harm?' · **ВРЕД: остановить on**':'')+' |'); }
  const P=R.metrics.find(m=>m.first); if(P) L.push('','Чувствительность: первый эпизод аккаунта — '+CL.pp(P.first.d)+' ['+CL.pp(P.first.lo)+'; '+CL.pp(P.first.hi)+'], p = '+CL.fp(P.first.p)+(P.first.test?' ('+P.first.test+')':'')+'.');
  if(R.f14) L.push('','Соблюдение: ответ «сначала твоя версия» отдан в '+R.f14.k+' из '+R.f14.n+' эпизодов ветви on.');
  return L.join('\n'); }

function synth(o){ o=o||{}; const N=o.accounts||300, seed=o.seed||1, r=CL.rng(seed*13+7), P=o.p||[0.40,0.50], T0=Date.parse('2026-12-09T06:00:00Z'), rows=[], TP=['perp','fig','apex','tsph','lsurf'];
  for(let i=0;i<N;i++){ const uid='user'+seed+'_'+i, a=LAB.accArm(uid,ID), ah=LAB.accAlias(uid), ne=1+Math.floor(r()*4);
    for(let e=0;e<ne;e++){ const ts=T0+Math.floor(r()*3*DAY), tid=TP[Math.floor(r()*TP.length)], k=Math.floor(r()*4), id=new Date(ts).toISOString()+'#'+('00000'+i.toString(16)).slice(-6);
      const y=r()<0.8?(r()<P[a==='on'?1:0]?1:0):undefined;
      rows.push({ts,tid,k,mode:'try',cls:'how',x14:a,ah,f14:a==='on'?1:undefined,out:y,outs:y!=null?600:undefined,good:r()<0.3?(r()<0.15?0:1):undefined,id});
      if(r()<(a==='on'?0.7:0.3)) rows.push({ts:ts+3*MIN,tid,k,mode:'try',cls:'open',x14:a,ah,good:r()<0.3?(r()<0.15?0:1):undefined}); } }
  return rows.sort((p,q)=>p.ts-q.ts).map(x=>{ const z={}; Object.keys(x).forEach(k=>{ if(x[k]!==undefined) z[k]=x[k]; }); return z; }); }

if(require.main===module){ const A=process.argv.slice(2), arg=(k,d)=>{ const a=A.find(x=>x.startsWith('--'+k+'=')); return a?a.slice(k.length+3):d; }, has=k=>A.includes('--'+k);
  const sy=arg('synth',null); if(sy){ const rows=synth({accounts:+arg('accounts','300'),seed:+arg('seed','1'),p:has('null')?[0.45,0.45]:undefined});
    fs.writeFileSync(sy,JSON.stringify(rows)+'\n'); console.log('записано строк журнала: '+rows.length+' → '+sy); process.exit(0); }
  const file=A.find(x=>!x.startsWith('--')); if(!file){ console.error('Использование: node tools/lab/tutor-ab.js asklog.json [--asof=ISO] [--blind|--guard] [--json] [--extp-out=p.json] | --synth=файл'); process.exit(2); }
  const asof=arg('asof',null), R=analyze(CL.readRows(file),{asof:asof?Date.parse(asof):null,blind:has('blind'),guard:has('guard'),B:+arg('B','10000')});
  const xo=arg('extp-out',null); if(xo&&!has('blind')&&!has('guard')){ const m=R.metrics.find(x=>x.metric==='out30'); fs.writeFileSync(xo,JSON.stringify({'e14-first.out30':m&&m.boot.p},null,1)+'\n'); }
  console.log(has('json')?JSON.stringify(R,null,1):markdown(R)); }
module.exports={episodes,analyze,markdown,synth,ID};
