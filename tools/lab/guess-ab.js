/* ═══ Разбор «угадывания шага как способа навигации» (08.12, решение владельца): i2-guess (защитная проверка), e18-think U1 (ГЛАВНОЕ),
   e20-why «Почему не так» (ЗАПАСНОЕ). Определения — поле analysis записей lk/lib/lab.js; объёмы — docs/lab/BETS-SPEC.md §9. ═══
   i2-guess — студент; триггер — первый шаг пошагового решения (stp m = sol | dz); gfin — fin того же решения за 2 ч (on − off, Ньюкомб),
             next_s, back48, rk3try (lk/lib/ab.js → METRICS); правило отката — gfin on − off ≤ −10 п. п. и верхняя граница < 0.
   e18-think — среди i2 = on; триггер — первое open (B0); единица — угадывание gs за 72 ч, кластер — студент (бутстреп); семья U1, m = 1.
   e20-why — среди i2 = on; рандомизация по моменту ошибки (LAB.stepArm(lid, e20-why, sec, id, k)); единица — неверное угадывание; исход —
             следующее угадывание того же приёма (sk) за 72 ч, иначе следующего шага того же решения; кластер — студент; семья e20, m = 1.
   node tools/lab/guess-ab.js lab.json [--asof=ISO] [--blind | --guard] [--json] [--B=10000]
   node tools/lab/guess-ab.js --synth=out.jsonl [--students=900] [--seed=1] [--null] */
'use strict';
const path=require('path'), fs=require('fs');
const LAB=require(path.join(__dirname,'..','..','lk','lib','lab.js'));
const AB=require(path.join(__dirname,'..','..','lk','lib','ab.js'));
const CL=require('./cluster.js');
const MIN=60e3, HOUR=3600e3, DAY=864e5;
const win=x=>[x.go?Date.parse(x.go):Date.parse(x.start+'T00:00:00Z'),Date.parse(x.stop+'T00:00:00Z')+DAY];
const isSolStp=x=>x.e==='stp'&&(x.m==='sol'||x.m==='dz');
function group(rows){ const by=new Map();
  for(const r of rows){ if(!r||!LAB.okLid(r.lid)) continue; const ts=typeof r.ts==='string'?Date.parse(r.ts):+r.ts; if(!Number.isFinite(ts)) continue;
    const x=Object.assign({},r,{ts}); let L=by.get(x.lid); if(!L) by.set(x.lid,L=[]); L.push(x); }
  for(const L of by.values()) L.sort((a,b)=>a.ts-b.ts); return by; }
/* ветвь — по формуле; запись с другой ветвью — студент отброшен */
const armOk=(lid,L,id)=>{ const a=LAB.arm(lid,id); return L.every(e=>!e.arms||e.arms[id]==null||e.arms[id]===a)?a:null; };
const inExp=(L,id)=>L.some(e=>e.arms&&e.arms[id]!=null);

function analyze(rows,o){ o=o||{}; const by=group(rows), asof=o.asof||rows.map(r=>+r.ts||0).reduce((a,b)=>Math.max(a,b),0), B=o.B||10000;
  const X2=LAB.byId('i2-guess'), X18=LAB.byId('e18-think'), X20=LAB.byId('e20-why'), [a0,a1]=win(X2), [b0,b1]=win(X18), [c0,c1]=win(X20);
  const g={off:[],on:[]}, u18=[], u20=[], cnt={i2:{off:0,on:0},e18:{off:0,on:0},e20:{off:0,on:0}}, mism={i2:0,e18:0,e20:0};
  for(const [lid,L] of by){
    /* i2: защитная проверка */
    if(inExp(L,X2.id)){ const a=armOk(lid,L,X2.id); if(!a){ mism.i2++; continue; } cnt.i2[a]++;
      const F=L.find(x=>isSolStp(x)&&x.ts>=a0&&x.ts<a1);
      if(F){ const r={gfin:F.ts+2*HOUR>asof?null:(L.some(x=>x.e==='fin'&&x.t===F.t&&String(x.sd)===String(F.sd)&&x.ts>=F.ts&&x.ts<=F.ts+2*HOUR)?1:0)};
        const O=L.find(x=>x.e==='open'&&x.ts>=F.ts-MIN); ['next_s','back48','rk3try'].forEach(m=>{ r[m]=O?AB.METRICS[m].f(L,O,asof):null; }); g[a].push(r); }
      if(a!=='on') continue; }
    else continue;
    /* e18: угадывания за 72 ч после первого open */
    if(inExp(L,X18.id)){ const a=armOk(lid,L,X18.id); if(!a) mism.e18++; else { const T=L.find(x=>x.e==='open'&&x.sec&&x.ts>=b0&&x.ts<b1);
      if(T&&T.ts+72*HOUR<=asof){ cnt.e18[a]++; L.filter(x=>x.e==='gs'&&x.ts>=T.ts&&x.ts<=T.ts+72*HOUR).forEach(x=>u18.push({c:lid,a:a==='on'?1:0,y:x.ok?1:0})); } } }
    /* e20: неверное угадывание → следующее того же приёма, иначе следующий шаг того же решения */
    /* e20 — монета на каждую ошибку: ветвь — LAB.stepArm(lid, e20-why, sec, id, k); sa сервера сверяется с формулой */
    { const seen={off:0,on:0};
      L.forEach((w,i)=>{ if(w.e!=='gs'||w.ok||w.ts<c0||w.ts>=c1||w.ts+72*HOUR>asof) return; const a=LAB.stepArm(lid,X20.id,w.sec,w.tid??w.id,w.k);
        if(w.sa!=null&&w.sa!==a){ mism.e20++; return; } const rest=L.slice(i+1).filter(x=>x.e==='gs'&&x.ts<=w.ts+72*HOUR);
        const n=(w.sk&&rest.find(x=>x.sk===w.sk))||rest.find(x=>x.sec===w.sec&&(x.tid??x.id)===(w.tid??w.id)&&x.k>w.k); if(!n) return; seen[a]=1;
        u20.push({c:lid,a:a==='on'?1:0,y:n.ok?1:0,same:!!(w.sk&&n.sk===w.sk)}); }); cnt.e20.off+=seen.off; cnt.e20.on+=seen.on; }
  }
  const out={asof:new Date(asof).toISOString(),students:cnt,armMismatch:mism,units:{i2:{off:g.off.length,on:g.on.length},e18:{off:u18.filter(u=>!u.a).length,on:u18.filter(u=>u.a).length},
    e20:{off:u20.filter(u=>!u.a).length,on:u20.filter(u=>u.a).length}},i2:[],e18:null,e20:null};
  if(o.blind) return out;
  const bin=m=>{ const v1=g.on.map(r=>r[m]).filter(v=>v!=null), v0=g.off.map(r=>r[m]).filter(v=>v!=null), k1=v1.reduce((s,v)=>s+v,0), k0=v0.reduce((s,v)=>s+v,0);
    const r={metric:m,title:LAB.METRICS[m]||m,n0:v0.length,k0,n1:v1.length,k1,p0:v0.length?k0/v0.length:null,p1:v1.length?k1/v1.length:null};
    if(v0.length&&v1.length){ Object.assign(r,AB.stat.newcombe(k1,v1.length,k0,v0.length)); const P=AB.stat.pBin(k1,v1.length,k0,v0.length); r.p=P.p; r.test=P.test; } return r; };
  out.i2=(o.guard?['gfin','next_s']:['gfin','next_s','back48','rk3try']).map(bin);
  const G=out.i2[0]; out.i2rollback=G.d!=null&&G.n0>=30&&G.d<=-0.10&&G.hi<0;
  if(o.guard) return out;
  out.e18=Object.assign({metric:'gacc72',family:'U1, m = 1'},CL.boot(u18,{B,seed:1})); out.e18.pHolm=out.e18.p;
  /* 19.12: правило решения e18 — «меньше minN студентов с угадываниями в ветви — только описание, без вывода» (lk/lib/lab.js) */
  { const st=a=>new Set(u18.filter(u=>u.a===a).map(u=>u.c)).size; out.e18.students={off:st(0),on:st(1)}; out.e18.few=Math.min(st(0),st(1))<(X18.minN||0); }
  out.e20=Object.assign({metric:'gnext',family:'e20, m = 1'},CL.boot(u20,{B,seed:1})); out.e20.pHolm=out.e20.p;
  /* 19.12: e20-why на hold (строка «почему» не выводилась, WHY_UI=false в new/guess.js) — монеты считаются, но ветвь on ничего не видела: это A/A-проверка шума, не эффект */
  out.e20.hold=!!X20.hold;
  out.e20same=CL.boot(u20.filter(u=>u.same),{B:Math.min(B,2000),seed:1});
  return out; }

function markdown(R){ const L=['# Угадывание шага как способ навигации (срез '+R.asof+')',''];
  L.push('Студентов: i2 off '+R.students.i2.off+' / on '+R.students.i2.on+' · e18 (среди i2 on, с триггером) off '+R.students.e18.off+' / on '+R.students.e18.on+
    ' · e20 (студентов с ошибкой этой ветви и исходом) off '+R.students.e20.off+' / on '+R.students.e20.on,
    'Единиц: угадываний e18 off '+R.units.e18.off+' / on '+R.units.e18.on+' · неверных угадываний e20 off '+R.units.e20.off+' / on '+R.units.e20.on+
    (R.armMismatch.i2+R.armMismatch.e18+R.armMismatch.e20?' · отброшено с чужой ветвью: '+JSON.stringify(R.armMismatch):''),'');
  if(R.blind||!R.i2.length){ L.push('_Слепой срез: исходы скрыты._'); return L.join('\n'); }
  L.push('## i2-guess — защитная проверка (on − off)','','| Метрика | off | on | Разница, п. п. [95 % ДИ] | p |','|---|---|---|---|---|');
  R.i2.forEach(m=>L.push('| `'+m.metric+'` '+m.title+' | '+m.k0+'/'+m.n0+' = '+CL.pct(m.p0)+' | '+m.k1+'/'+m.n1+' = '+CL.pct(m.p1)+' | '+CL.pp(m.d)+' ['+CL.pp(m.lo)+'; '+CL.pp(m.hi)+'] | '+CL.fp(m.p)+' |'));
  L.push('','Откат на «Дальше»: **'+(R.i2rollback?'ДА — правило сработало':'нет')+'**','');
  for(const [k,t] of [['e18','e18-think U1 «Сначала подумай» — ГЛАВНОЕ'],['e20','e20-why «Почему не так» — ЗАПАСНОЕ']]){ const m=R[k]; if(!m) continue;
    L.push('## '+t,'','`'+m.metric+'`: off '+m.k0+'/'+m.n0+' = '+CL.pct(m.p0)+' · on '+m.k1+'/'+m.n1+' = '+CL.pct(m.p1)+' · разница '+CL.pp(m.d)+' ['+CL.pp(m.lo)+'; '+CL.pp(m.hi)+
      '] · p = '+CL.fp(m.p)+' (семья '+m.family+'; кластерный бутстреп по '+m.clusters+' студентам)'+
      (m.few?' — **мало данных**: студентов с угадываниями off '+m.students.off+' / on '+m.students.on+' < minN, только описание, без вывода':'')+
      (m.hold?' — **hold: экран не включался, ветвь on ничего не видела — это A/A-проверка шума, не эффект**':''),''); }
  if(R.e20same) L.push('e20, только тот же приём: '+CL.pp(R.e20same.d)+' ['+CL.pp(R.e20same.lo)+'; '+CL.pp(R.e20same.hi)+'], проб '+(R.e20same.n0+R.e20same.n1));
  return L.join('\n'); }

/* синтетика с известными эффектами — проверка разбора */
function synth(o){ o=o||{}; const N=o.students||900, r=CL.rng((o.seed||1)*131+7), T0=Date.parse('2026-12-09T08:00:00Z'), rows=[], AB_='abcdefghijklmnopqrstuvwxyz0123456789';
  const E=Object.assign({fin:[0.6,0.58],acc:[0.55,0.62],why:[0.5,0.58]},o.eff||{}), SK=['hf','svz','vrash','nv','zam'];
  for(let i=0;i<N;i++){ const R=CL.rng(i*7919+(o.seed||1)*104729+11); let lid=''; for(let j=0;j<16;j++) lid+=AB_[Math.floor(R()*36)];
    const arms={'i2-guess':LAB.arm(lid,'i2-guess'),'e18-think':LAB.arm(lid,'e18-think')}, put=(e,ts,f)=>rows.push(Object.assign({lid,e,ts,arms},f||{}));
    const on=arms['i2-guess']==='on', t0=T0+Math.floor(r()*2*DAY), wrong=new Map();
    for(let s=0;s<3;s++){ const ts=t0+s*5*HOUR, id=String(i%30+s), t='tasks:'+id, sd='q'+i+s; put('open',ts,{sec:'tasks',id}); put('stp',ts+1000,{t,sd,k:0,n:4,m:'sol',h:0});
      for(let k=1;k<4;k++){ if(on){ const sk=SK[(i+k)%5]; let p=E.acc[arms['e18-think']==='on'?1:0]; if(wrong.has(sk)) p=E.why[wrong.get(sk)==='on'?1:0];
          const ok=r()<p?1:0, ea=ok?undefined:LAB.stepArm(lid,'e20-why','tasks',id,k); put('gs',ts+k*30e3,Object.assign({sec:'tasks',id,k,ok,ms:4000,sk},ea?{sa:ea}:{})); if(!ok) wrong.set(sk,ea); else wrong.delete(sk); }
        put('stp',ts+k*30e3+500,{t,sd,k,n:4,m:'sol',h:0}); }
      if(r()<E.fin[on?1:0]) put('fin',ts+2*MIN,{t,sd,n:4,m:'sol'}); } }
  return rows; }

if(require.main===module){ const A=process.argv.slice(2), arg=(k,d)=>{ const a=A.find(x=>x.startsWith('--'+k+'=')); return a?a.slice(k.length+3):d; }, has=k=>A.includes('--'+k);
  const sy=arg('synth',null); if(sy){ const rows=synth({students:+arg('students','900'),seed:+arg('seed','1'),eff:has('null')?{fin:[.6,.6],acc:[.55,.55],why:[.5,.5]}:undefined});
    fs.writeFileSync(sy,rows.map(x=>JSON.stringify(x)).join('\n')+'\n'); console.log('записано событий: '+rows.length+' → '+sy); process.exit(0); }
  const file=A.find(x=>!x.startsWith('--')); if(!file){ console.error('Использование: node tools/lab/guess-ab.js lab.json [--asof=ISO] [--blind | --guard] [--json] | --synth=файл'); process.exit(2); }
  const asof=arg('asof',null), R=analyze(CL.readRows(file),{asof:asof?Date.parse(asof):null,blind:has('blind'),guard:has('guard'),B:+arg('B','10000')});
  console.log(has('json')?JSON.stringify(R,null,1):markdown(R)); }
module.exports={analyze,markdown,synth};
