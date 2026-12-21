#!/usr/bin/env node
/* Метрики эффекта (server/lib/agent/effect) на цифровом двойнике класса (server/lib/agent/sim/effect.js): без сети и без моделей.
     node tools/agent/effect-power.js [--n 100] [--reps 300] [--json]
   Печатает: (1) ложные срабатывания при нулевом эффекте — по 95 % ДИ каждой метрики и по правилу плана (docs/agent/EFFECT-PLAN.md:
   Бонферрони по первичным, минимальная выборка); (2) мощность при подсаженном эффекте (истинные Δ — по большому классу) для holdout 50 % и 10 %
   и РКИ по задаче 30 % / 50 %. */
'use strict';
const SM=require('../../server/lib/agent/sim/effect');
const A={}; for(let i=2;i<process.argv.length;i++){ const k=process.argv[i]; if(k.startsWith('--')){ const v=process.argv[i+1]; if(v&&!v.startsWith('--')){ A[k.slice(2)]=v; i++; } else A[k.slice(2)]=true; } }
const n=+A.n||100, reps=+A.reps||300, out={n, reps, rows:[]};
const EFF={small:{learn:0.15, xfer:0.2, ret:0.25}, medium:{learn:0.3, xfer:0.4, ret:0.5}};
for(const [name,eff] of [['нулевой',{}]].concat(Object.entries(EFF))){
  const tr=name==='нулевой'?null:SM.trial({n:3000, hold:50, p:0.3, eff, seed:99});
  for(const [hold,p] of [[50,0.3],[10,0.3],[10,0.5]]){ if(name==='нулевой'&&hold===10&&p===0.5) continue;
    const r=SM.power({n, hold, p, eff, seed:name==='нулевой'?7:5},reps);
    out.rows.push({eff:name, hold, p, truth:tr&&Object.fromEntries(Object.entries(tr.d).map(([k,v])=>[k,v&&v.d])), r}); } }
if(A.json){ console.log(JSON.stringify(out,null,1)); process.exit(0); }
const pc=x=>x==null?'—':Math.round(x*100)+'%';
for(const x of out.rows){ console.log('\nэффект '+x.eff+', holdout '+x.hold+' %, РКИ по задаче '+Math.round(x.p*100)+' %, '+n+' учеников, повторов '+reps);
  if(x.truth) console.log('  истинные Δ: '+Object.entries(x.truth).map(([k,v])=>k+' '+(v==null?'—':v.toFixed(3))).join(', '));
  console.log('  95 % ДИ исключает 0 в сторону пользы / вреда: '+SM.METRICS.map(m=>{ const a=x.r[m]; return m+' '+(a?pc(a.pos)+'/'+pc(a.neg):'—'); }).join(', '));
  console.log('  по плану (Бонферрони, мин. выборка): '+Object.entries(x.r.plan).map(([m,a])=>m+' '+pc(a.yes)+(a.bad?' (вред '+pc(a.bad)+')':'')+(a.ready<1?' [набрано '+pc(a.ready)+']':'')).join(', ')+'; хоть одно срабатывание — '+pc(x.r.fam)); }
