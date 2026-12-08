/* ═══ Качество данных лаборатории — ежедневно, СЛЕПО к исходам (решение владельца 08.12; docs/lab/BETS-SPEC.md §7) ═══
   Только объёмы, полнота и честность записи — ни одной доли «верно / дошёл / вернулся» по ветвям.
     1. объёмы stp (по режимам), fin, dzq, dzt по дням (МСК);
     2. студенты с dzq без единого stp m=dz (хук записи шагов не сработал);
     3. дубли (тот же lid, событие, время и поля); невозможные шаги (k ≥ n, k < 0);
     4. бот-подобные: > BOT_MIN событий stp за одну минуту у одного lid — их lid в списке на исключение (bots); webdriver сайт не шлёт сам (new/lab.js → quiet);
     5. SRM — ветви шага e16 (sa у dzq, 3 ветви) и ветви студента e15, e17 (хи-квадрат против равных долей; тревога при p < 0,001);
     6. доля шагов подготовки k < n − 1, где вопрос e16 не собрался (нет dzq при stp m=dz того же t, sd, k);
     7. записи с ветвью не по формуле (sa у dzq, srca у dzt, arms у e15/e17).
   node tools/lab/quality.js lab.json [--json] [--from=ISO] [--to=ISO]   (выгрузка — GET /api/admin/lab/export) */
'use strict';
const path=require('path');
const LAB=require(path.join(__dirname,'..','..','lk','lib','lab.js'));
const AB=require(path.join(__dirname,'..','..','lk','lib','ab.js'));
const CL=require('./cluster.js');
const MSK=3*3600e3, BOT_MIN=60;
const day=ts=>new Date(ts+MSK).toISOString().slice(0,10);

function check(rows,o){ o=o||{}; const from=o.from||0, to=o.to||Infinity;
  const R=rows.map(r=>Object.assign({},r,{ts:typeof r.ts==='string'?Date.parse(r.ts):+r.ts})).filter(r=>r&&LAB.okLid(r.lid)&&Number.isFinite(r.ts)&&r.ts>=from&&r.ts<to);
  const out={rows:R.length,days:{},noStp:0,dup:0,badK:0,bots:[],botRows:0,srm:{},missQ:{steps:0,noQ:0,share:null},armBad:{dzq:0,dzt:0,e15:0,e17:0}};
  /* 4. боты — сначала, их строки дальше не считаются */
  const perMin=new Map(); for(const r of R) if(r.e==='stp'){ const k=r.lid+'|'+Math.floor(r.ts/60e3); perMin.set(k,(perMin.get(k)||0)+1); }
  const bots=new Set(); for(const [k,n] of perMin) if(n>BOT_MIN) bots.add(k.split('|')[0]); out.bots=[...bots];
  const C=R.filter(r=>!bots.has(r.lid)); out.botRows=R.length-C.length;
  /* 1. объёмы по дням */
  for(const r of C){ const k=r.e==='stp'?(r.m?'stp_'+r.m:'stp_v5'):r.e; if(['stp_watch','stp_try','stp_dz','stp_v5','fin','dzq','dzt','dzstk','dzpl','dzout'].indexOf(k)<0) continue;
    const d=out.days[day(r.ts)]||(out.days[day(r.ts)]={}); d[k]=(d[k]||0)+1; }
  /* 3. дубли и невозможные шаги */
  const seen=new Set(); for(const r of C){ const o2=Object.assign({},r); delete o2.id; delete o2.arms; const key=JSON.stringify(o2); if(seen.has(key)) out.dup++; else seen.add(key);
    if(r.e==='stp'&&r.m&&(r.k<0||r.n==null||r.k>=r.n)) out.badK++; }
  /* 2. dzq без stp; 6. шаги без вопроса; 7. ветви */
  const by=new Map(); for(const r of C){ let L=by.get(r.lid); if(!L) by.set(r.lid,L=[]); L.push(r); }
  const stepCnt={none:0,next:0,why:0}, stu={'e15-dzstuck':{off:0,on:0},'e17-dzplan':{off:0,on:0}};
  for(const [lid,L] of by){ const stp=L.filter(x=>x.e==='stp'&&x.m==='dz'), q=L.filter(x=>x.e==='dzq');
    if(q.length&&!stp.length) out.noStp++;
    const qk=new Set(q.map(x=>x.t+'|'+x.sd+'|'+x.k)), sk=new Set();
    for(const s of stp){ if(s.k>=s.n-1) continue; const key=s.t+'|'+s.sd+'|'+s.k; if(sk.has(key)) continue; sk.add(key); out.missQ.steps++; if(!qk.has(key)) out.missQ.noQ++; }
    const sq=new Set(); for(const x of q){ if(x.a!=='show') continue; const key=x.t+'|'+x.sd+'|'+x.k; if(sq.has(key)) continue; sq.add(key);
      const a=LAB.stepArm(lid,'e16-dzq',x.t,x.sd,x.k); if(x.sa!=null&&x.sa!==a||x.q!==a) out.armBad.dzq++; else stepCnt[a]++; }
    for(const x of L) if(x.e==='dzt'&&x.srca!=null&&x.src_t!=null&&x.srca!==LAB.stepArm(lid,'e16-dzq',x.src_t,x.src_sd,x.src_k)) out.armBad.dzt++;
    for(const id of ['e15-dzstuck','e17-dzplan']){ const a=(L.find(x=>x.arms&&x.arms[id]!=null)||{arms:{}}).arms[id]; if(a==null) continue;
      if(a!==LAB.arm(lid,id)) out.armBad[id==='e15-dzstuck'?'e15':'e17']++; else stu[id][a]++; } }
  out.missQ.share=out.missQ.steps?out.missQ.noQ/out.missQ.steps:null;
  /* 5. SRM */
  const S=c=>{ const v=Object.values(c), r=AB.stat.srm(v); return {counts:c,chi2:r.chi2,p:r.p,alarm:r.p<0.001}; };
  out.srm['e16-dzq (шаги)']=S(stepCnt); out.srm['e15-dzstuck (студенты)']=S(stu['e15-dzstuck']); out.srm['e17-dzplan (студенты)']=S(stu['e17-dzplan']);
  return out; }

function markdown(Q){ const L=['# Качество данных лаборатории (слепо к исходам)','','Строк: '+Q.rows+' · бот-подобных lid (> '+BOT_MIN+' stp в минуту): '+Q.bots.length+' (строк '+Q.botRows+', исключены ниже)',''];
  const K=['stp_watch','stp_try','stp_dz','stp_v5','fin','dzq','dzt','dzstk','dzpl','dzout'];
  L.push('| День (МСК) | '+K.join(' | ')+' |','|---|'+K.map(()=>'---').join('|')+'|');
  Object.keys(Q.days).sort().forEach(d=>L.push('| '+d+' | '+K.map(k=>Q.days[d][k]||0).join(' | ')+' |')); L.push('');
  L.push('- студентов с dzq без stp m=dz: **'+Q.noStp+'**','- дублей: **'+Q.dup+'** · невозможных шагов (k ≥ n): **'+Q.badK+'**',
    '- шагов подготовки k < n − 1 без вопроса e16 (варианты не собрались или экран не показал): **'+Q.missQ.noQ+' из '+Q.missQ.steps+'** ('+CL.pct(Q.missQ.share)+')',
    '- ветвь не по формуле: dzq '+Q.armBad.dzq+', dzt '+Q.armBad.dzt+', e15 '+Q.armBad.e15+', e17 '+Q.armBad.e17,'');
  L.push('| SRM | ветви | χ² | p | |','|---|---|---|---|---|');
  Object.keys(Q.srm).forEach(k=>{ const s=Q.srm[k]; L.push('| '+k+' | '+Object.keys(s.counts).map(a=>a+' '+s.counts[a]).join(', ')+' | '+s.chi2.toFixed(2).replace('.',',')+' | '+CL.fp(s.p)+' | '+(s.alarm?'**ТРЕВОГА**':'')+' |'); });
  return L.join('\n'); }

if(require.main===module){ const A=process.argv.slice(2), arg=(k,d)=>{ const a=A.find(x=>x.startsWith('--'+k+'=')); return a?a.slice(k.length+3):d; };
  const file=A.find(x=>!x.startsWith('--')); if(!file){ console.error('Использование: node tools/lab/quality.js lab.json [--json] [--from=ISO] [--to=ISO]'); process.exit(2); }
  const f=arg('from',null), t=arg('to',null), Q=check(CL.readRows(file),{from:f?Date.parse(f):0,to:t?Date.parse(t):Infinity});
  console.log(A.includes('--json')?JSON.stringify(Q,null,1):markdown(Q)); }
module.exports={check,markdown,BOT_MIN};
