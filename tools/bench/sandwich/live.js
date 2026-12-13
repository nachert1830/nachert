/* Сэндвич S2: живой замер одной командой (сессия владельца, ключ Яндекса). Потолок ₽ — в аргументе, общий на весь прогон: каждый этап
   получает остаток; потолок достигнут — этап останавливается, итог пишется по тому, что успели.
     AGENT_FOLDER=… AGENT_TOKEN=… node tools/bench/sandwich/live.js --max-rub=250
     node tools/bench/sandwich/live.js --dry          — оценка цены без ключа и без сети (токены ≈ знаки / 3, цены runtime/models.js)
   Этапы (на set-v1, слепом set-blind-v1 и слепом S3 set-blind-v2): 1) шаблон S1 (без модели, 0 ₽); 2) рассказчик на живой модели (AGENT_ASK_NARR, planner);
   3) судья-модель по ответам шаблона и рассказчика. Итог — live-report.json рядом (в git не идёт: out-*.json и live-report.json в .gitignore). */
'use strict';
const fs=require('fs'), path=require('path');
const R=require('./run'), J=require('./judge');
const args=process.argv.slice(2), dry=args.includes('--dry'), maxRub=+(args.find(a=>a.startsWith('--max-rub='))||'=0').split('=')[1]||0;
const jm=(args.find(a=>a.startsWith('--judge-model='))||'').slice(14);
const SETS=['v1','blind-v1','blind-v2'], load=s=>JSON.parse(fs.readFileSync(path.join(__dirname,'set-'+s+'.json'),'utf8'));
const file=(m,s)=>path.join(__dirname,'out-'+m+(s==='v1'?'':s==='blind-v1'?'-blind':'-blind2')+'.json');

(async()=>{ if(!dry&&!maxRub){ console.error('Нужен потолок: --max-rub=N (₽), например --max-rub=250. Оценка цены: --dry'); process.exit(2); }
  if(!dry&&(!(process.env.AGENT_FOLDER||process.env.YC_FOLDER_ID)||!(process.env.AGENT_TOKEN||process.env.YC_IAM_TOKEN))){
    console.error('Нужен ключ Яндекса: AGENT_FOLDER=… AGENT_TOKEN=… node tools/bench/sandwich/live.js --max-rub=250'); process.exit(2); }
  let spent=0; const rep={at:new Date().toISOString(), maxRub, dry, sets:{}};
  for(const s of SETS){ const set=load(s), out={};
    const a=await R.run('a',{set}); fs.writeFileSync(file('a',s),JSON.stringify({mode:'a', set:s, replies:a.replies},null,1)+'\n'); out.a=a.summary;
    /* рассказчик: в --dry — фейковая модель (цена по её usage и ценам модели), иначе — живая */
    const left=maxRub?maxRub-spent:0;
    const n=await R.run('n',{set, live:!dry, maxRub:dry?0:left}); spent+=dry?0:n.summary.rub; const mn=dry?'n':'nl';
    fs.writeFileSync(file(mn,s),JSON.stringify({mode:mn, set:s, replies:n.replies},null,1)+'\n'); out[mn]=n.summary;
    if(dry) out.narratorRub=n.summary.rub;
    for(const m of ['a',mn]){ const o={maxRub:dry?0:Math.max(0,maxRub-spent), model:jm, dry};
      if(!dry&&o.maxRub<=0){ out['judge-'+m]={stopped:'потолок ₽'}; continue; }
      const j=await J.modelJudge(file(m,s),o); out['judge-'+m]=j; if(!dry) spent+=j.rub||0; }
    rep.sets[s]=out; }
  rep.spent=Math.round(spent*100)/100;
  if(dry){ let est=0; for(const s of SETS){ const o=rep.sets[s]; est+=o.narratorRub+o['judge-a'].rub+o['judge-n'].rub; } rep.estimate=Math.round(est*100)/100; }
  fs.writeFileSync(path.join(__dirname,'live-report.json'),JSON.stringify(rep,null,1)+'\n');
  for(const s of SETS){ const o=rep.sets[s]; console.log(s+':');
    Object.keys(o).forEach(k=>{ const x=o[k]; if(x&&typeof x==='object') console.log('  '+k+': '+JSON.stringify(x.stepOk!=null?{stepOk:x.stepOk, partsOk:x.partsOk, confErr:x.confErr, leaks:x.leaks, len:x.len, sent:x.sent, narrator:x.narrator, rub:x.rub}:x)); }); }
  console.log(dry?'оценка, ₽: '+rep.estimate+' (рассказчик + судья-модель, оба набора)':'потрачено, ₽: '+rep.spent+' из '+maxRub); })().catch(e=>{ console.error(e); process.exit(1); });
