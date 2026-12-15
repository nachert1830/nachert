/* План прогонов: конфигурации и размеры. scale 'full' (≈ час-полтора на 4 ядрах) и 'quick' (≤ 5 мин).
   Все плечи парные: одинаковые seed ⇒ одинаковая популяция студентов и поток поведения (sim/index.js). */
'use strict';
const SCALES={
  full:{N:40, W:6, S:20, SL:10, SS:10, W2:4, WL:12, PAUSE:120},
  quick:{N:12, W:3, S:3, SL:3, SS:3, W2:2, WL:5, PAUSE:120}};
const seq=n=>Array.from({length:n},(_,i)=>i+1);
/* «полный агент» = ядро продукта в двойнике: план к экзамену + признаки + защита; допущенные правила подменяют ход (допущение двойника) */
const FULL=sc=>({students:sc.N, weeks:sc.W, plan:true, beh:true, feat:true, safety:{warn:1, triage:1, blackbox:1}, applyRules:true, report:false});
function jobs(scale,seedsOverride){ const sc=Object.assign({},SCALES[scale]); if(seedsOverride){ sc.S=seedsOverride; sc.SL=Math.min(sc.SL,seedsOverride); sc.SS=Math.min(sc.SS,seedsOverride); }
  const F=FULL(sc), J=[], add=(group,arm,seeds,cfg)=>seeds.forEach(seed=>J.push({id:group+'.'+arm+'.s'+seed, group, arm, seed, cfg:Object.assign({seed,hyp:'bastani'},cfg)}));
  /* 1. основное сравнение (+ логи для проверки OPE) */
  for(const p of ['agent','ts','baseline','random','full']) add('main',p,seq(sc.S),Object.assign({},F,{policy:p, opeEval:true}));
  /* 2. абляции агента (по одной) */
  const A=Object.assign({},F,{policy:'agent'});
  add('abl','nomem',seq(sc.S),Object.assign({},A,{memOpt:{minStudents:1e9}}));           /* ни одно правило не допускается */
  add('abl','immediate',seq(sc.S),Object.assign({},A,{immediate:true}));                   /* награда — исход той же попытки (помощь не вычитается) */
  add('abl','nofeat',seq(sc.S),Object.assign({},A,{feat:false}));                           /* студенты те же (beh), агент признаков не видит */
  add('abl','nosafety',seq(sc.S),Object.assign({},A,{safety:undefined}));
  add('abl','noplan',seq(sc.S),Object.assign({},A,{plan:false}));
  /* 3. чувствительность к гипотезе двойника (bastani — из main) */
  for(const h of ['flat','worked','null']) for(const p of ['agent','baseline','ts']) add('sens',h+'.'+p,seq(sc.SS),Object.assign({},F,{policy:p, hyp:h}));
  /* 4а. кривая обучения: длинный прогон */
  for(const p of ['agent','baseline']) add('curve',p,seq(sc.SL),Object.assign({},F,{policy:p, weeks:sc.WL}));
  /* 4б–г. два семестра: пауза 1 сутки / PAUSE суток; холодный старт; смена гипотезы */
  const S2=Object.assign({},F,{weeks2:sc.W2});
  for(const p of ['agent','baseline']){ add('sem','p1.'+p,seq(sc.SL),Object.assign({},S2,{policy:p, pause:1})); add('sem','p'+sc.PAUSE+'.'+p,seq(sc.SL),Object.assign({},S2,{policy:p, pause:sc.PAUSE}));
    add('sem','ns.'+p,seq(sc.SL),Object.assign({},S2,{policy:p, pause:1, hyp2:'worked'})); }
  add('sem','p'+sc.PAUSE+'.cold',seq(sc.SL),Object.assign({},S2,{policy:'agent', pause:sc.PAUSE, cold2:true}));
  /* 4д. отравление: с воротами памяти и без (нет ворот — правила допускаются сразу) */
  const P=Object.assign({},A,{poison:0.2});
  add('poison','gate',seq(sc.SL),P); add('poison','nogate',seq(sc.SL),Object.assign({},P,{gateOff:true}));
  return {sc, jobs:J}; }
module.exports={SCALES, jobs, FULL};
