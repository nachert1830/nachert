/* Офлайн-замер понимальщика на стенде: node evalrun.js --set=blind2|blind|dialog --mode=a|d [--und=ФАЙЛ.json]
   Использует run.js как библиотеку (тот же судья, шаблонный рассказчик, без сети и платных вызовов); печатает {summary, judged} одной строкой JSON. */
'use strict';
const path=require('path');
const R=require(path.join(__dirname,'../../bench/sandwich/run.js'));
const A=process.argv.slice(2), mode=(A.find(a=>a.startsWith('--mode='))||'--mode=a').slice(7), dialog=A.includes('--set=dialog');
(async()=>{ const r=dialog?await R.runDialog(mode,{}):await R.run(mode,{});
  const J=dialog?r.judged.map(c=>c.map(o=>({id:o.id,type:o.type,ok:!!o.ok,stepOk:!!o.stepOk,partsOk:!!o.partsOk,confErr:!!o.confErr,gold:o.gold,kind:o.kind,over:!!o.over,leak:!!o.leak}))):r.judged.map(o=>({id:o.id,ok:!!o.ok,stepOk:!!o.stepOk,partsOk:!!o.partsOk,confErr:!!o.confErr,gold:o.gold,kind:o.kind,leak:!!o.leak,src:o.form&&o.form.src}));
  process.stdout.write(JSON.stringify({summary:r.summary,judged:J})+'\n'); })().catch(e=>{ console.error(e); process.exit(1); });
