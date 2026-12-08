/* ═══ Разбор A/B-экспериментов Лаборатории обучения по предрегистрации docs/PREREG-2026-12-07.md ═══
   Читает события в формате таблицы lab (server/lib/lab/index.js): JSONL или JSON-массив строк вида
     {lid, e, ts, arms:{<id эксперимента>:<ветвь>}, t, sd, ok, h, kind, ...}
   и выдаёт таблицу метрик по ветвям: доли с 95 % интервалом Уилсона, разница с контролем (95 % ДИ Ньюкомба),
   p-value (z-тест двух долей; точный тест Фишера при малых ожидаемых), поправка Холма на подтверждающее семейство,
   проверка соотношения ветвей (SRM). Непрерывные метрики — среднее, разница, ДИ и p по Уэлчу.
   Единица наблюдения — студент (анонимный lid), одно наблюдение на студента по каждой метрике (первый триггер).

   node tools/analyze-ab.js events.jsonl [--exp=e2-socratic] [--json] [--blind | --guard] [--asof=2026-12-14T00:00:00Z]
   node tools/analyze-ab.js --power [--p0=0.2,0.3,0.4,0.5] [--n=100,200,400] [--alpha=0.05] [--power=0.8]
   node tools/analyze-ab.js --synth=out.jsonl [--students=800] [--seed=1] [--null] [--no-mock]   — синтетические данные для проверки
     (по умолчанию с пробным РК3 — для метрики mockfix72; --no-mock — прежний набор без него; с волной 2 — --no-w2 без неё)
   --extp=p.json — p внешних разборов волны 2 для Холма WAVE3: {"e12-explain.nx1": p, "e14-first.out30": p}
     (tools/lab/step-ab.js и tools/lab/tutor-ab.js печатают их с --json); без файла в поправке стоит 1 (m = 6 всегда).

   m2 (поправка 08.12, решение владельца): поведенческие главные метрики e1–e9 по записи шагов (stp, fin) — отдельный раздел отчёта,
     семейство Холма M2; окно — с выпуска записи stp (первое stp с полем m в данных; --m2from=ISO — вручную). Сверка остаётся вторичной.
   --blind  — промежуточный взгляд: только число студентов по ветвям и SRM, без исходов (правило предрегистрации, раздел 6); у m2 — только объёмы.
   --guard  — промежуточный взгляд на вред: только метрики-ограничители (abandon, watch_done) и SRM; первичные скрыты.
   Поправка Холма — по трём семействам отдельно: H1–H3 (FAMILY, 4 проверки), волна W1–W6 (WAVE2) и волна 2 (WAVE3, 6 первичных, с 09.12).
   e1-nudge разбирается функцией LAB.analyze (lk/lib/lab.js) — со слепотой до minN, как записано в его предрегистрации.
   Без зависимостей; Node ≥ 18. */
'use strict';
const fs=require('fs'), path=require('path');
const AB=require(path.join(__dirname,'..','lk','lib','ab.js'));   /* ядро разбора (то же считает #/me в браузере) */
const {EXPS,FAMILY,WAVE2,WAVE3,METRICS,TRIGGER,analyzeAll,analyzeExp,armOf,synth,normalize,markdown,powerTable,stat,mskDay}=AB;

function readEvents(file){ const raw=fs.readFileSync(file,'utf8').trim(); if(!raw) return [];
  if(raw[0]==='[') return JSON.parse(raw);
  return raw.split(/\r?\n/).filter(s=>s.trim()).map((s,i)=>{ try{ return JSON.parse(s); }catch(e){ throw new Error('строка '+(i+1)+': не JSON'); } }); }

/* ── CLI ── */
if(require.main===module){ const A=process.argv.slice(2), arg=(k,d)=>{ const a=A.find(x=>x.startsWith('--'+k+'=')); return a?a.slice(k.length+3):d; }, has=k=>A.includes('--'+k);
  if(has('power')){ const p0s=String(arg('p0','0.2,0.3,0.4,0.5')).split(',').map(Number), ns=String(arg('n','100,200,400')).split(',').map(Number), pw=+arg('power','0.8');
    const alphas=String(arg('alpha','0.05,0.0125')).split(',').map(Number);
    for(const al of alphas){ console.log('\nМДЭ (абсолютный прирост доли), α = '+al+' двусторонний, мощность '+pw+':\n'); console.log(powerTable(p0s,ns,al,pw)); } process.exit(0); }
  const sy=arg('synth',null); if(sy){ const rows=synth({students:+arg('students','800'),seed:+arg('seed','1'),eff:has('null')?{fix:[.35,.35],next:[.45,.45],d1:[.25,.25],solo:[.2,.2],mockfix:[.35,.35]}:undefined,mock:!has('no-mock'),
      w2:!has('no-w2'),w2eff:has('null')?{fade:[.2,.2],topics:[1,1],aar:[.4,.4],conf:[.4,.4]}:undefined});
    fs.writeFileSync(sy,rows.map(x=>JSON.stringify(x)).join('\n')+'\n'); console.log('записано событий: '+rows.length+' → '+sy); process.exit(0); }
  const file=A.find(x=>!x.startsWith('--')); if(!file){ console.error('Использование: node tools/analyze-ab.js events.jsonl [--exp=id] [--json] [--blind] [--asof=ISO] | --power | --synth=файл'); process.exit(2); }
  const xp=arg('extp',null), extP=xp?JSON.parse(fs.readFileSync(xp,'utf8')):null;
  const asof=arg('asof',null), m2f=arg('m2from',null), R=analyzeAll(readEvents(file),{exp:arg('exp',null),blind:has('blind'),guard:has('guard'),asof:asof?Date.parse(asof):null,extP,m2from:m2f?Date.parse(m2f):null});
  console.log(has('json')?JSON.stringify(R,null,1):markdown(R)); }

module.exports={EXPS,FAMILY,WAVE2,WAVE3,METRICS,TRIGGER,analyzeAll,analyzeExp,armOf,synth,readEvents,normalize,markdown,stat,mskDay};
