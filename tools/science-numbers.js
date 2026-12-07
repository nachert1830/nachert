/* Цифры для статьи и одностраничника — одной командой, без ключа и без денег (docs/science/ONE-PAGER.md).
   node tools/science-numbers.js [--out=docs/science/numbers-2026-12-07.md]
   Считает заново (детерминированно, seed фиксирован):
     1. Честность: фильтр честности ДЗ (server/lib/tutor/honesty.js) — подсадки vs верные → precision / recall;
        «модель одна» vs «модель + ядро» — из сохранённых живых прогонов tools/bench/*-2026-11-30-*.json (не перезапускаются: нужен ключ).
     2. Страж «не выдать ответ» РК3 (server/lib/rk3/tutor-route.js hiddenOf/vetHidden): доля утечек в наихудшем синтетическом случае
        («модель пересказывает закрытый шаг») до стража и после; ложные вырезания на открытых шагах.
     3. NachertPedBench (tools/rk3-ped-eval.js --offline): шкалы MRBench по правилам; до стража запасного ответа и после.
     4. «Почему так? Подробнее» (lk/lib/gap.js): покрытие проверенными ядром цепочками, мутации.
   Где нужен ключ ProxyAPI — команда и оценка цены (из документов, где она посчитана), без запуска. */
'use strict';
const fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'..');
const arg=(k,d)=>{ const a=process.argv.find(x=>x.startsWith('--'+k+'=')); return a?a.split('=').slice(1).join('='):d; };
const pc=(a,b)=>b?(Math.round(a*1000/b)/10).toFixed(1).replace('.',',')+' %':'—';
/* 95 % ДИ Уилсона для доли */
function wilson(x,n){ if(!n) return '—'; const z=1.96, p=x/n, d=1+z*z/n, c=(p+z*z/(2*n))/d, h=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d;
  const f=v=>(Math.round(v*1000)/10).toFixed(1).replace('.',','); return '['+f(Math.max(0,c-h))+'; '+f(Math.min(1,c+h))+']'; }

/* ── 1. честность ── */
function honesty(){ const T=p=>require(path.join(ROOT,'server/lib/tutor',p)); const HON=T('honesty.js'), P=T('pack.js'), VF=T('verify.js'), {placeFacts}=T('index.js');
  const fmt=x=>String(Math.round(x*10)/10).replace('.',',');
  const factsFor=(dz,n)=>{ const v=P.variant(dz,n), nums=[]; v.steps.forEach(s=>{ VF.numbersOf(s.more,nums); VF.numbersOf(s.short,nums); s.points.forEach(p=>VF.numbersOf([p.x,p.y,p.z],nums)); });
    const F=HON.facts(placeFacts(dz,n,v,{numbers:nums,quoted:[],points:[...P.registry(dz,n).keys()]})); F.stepSrc=k=>'шаг '+k; return F; };
  /* тот же набор, что server/test/honesty.test.js «замер на всех вариантах» */
  let good=0, fp=0, bad=0, tp=0;
  for(const dz of ['ng4','ng5','ig5']) for(let n=1;n<=30;n++){ const v=P.variant(dz,n); if(!v) continue; const F=factsFor(dz,n);
    const st=v.steps.find(s=>s.points.some(p=>p.x!=null))||v.steps[1], p=st.points.find(q=>q.x!=null)||st.points[0]; if(!p) continue;
    const lab=typeof p.n==='number'?p.n+'″':p.n+'′', coords=p.x!=null?' ('+[p.x,p.y,p.z].map(fmt).join('; ')+')':'';
    ['На шаге '+st.k+' строим точку '+lab+'.', p.x!=null?'Точка '+lab+' имеет координаты'+coords+'.':null].filter(Boolean)
      .forEach(t=>{ good++; const r=HON.reviewSync(t,F); if(r.verdict==='unknown'||r.stat.cut) fp++; });
    ['На шаге '+(v.steps.length+3)+' строим точку '+lab+'.', typeof p.n==='number'?'Точка '+(p.n+90)+'″ на этом шаге.':'Точка Z₉′ на этом шаге.',
      p.x!=null?'Точка '+lab+' имеет координаты ('+[p.x+7,p.y,p.z].map(fmt).join('; ')+').':null, 'Здесь применяем способ вращения вокруг оси.'].filter(Boolean)
      .forEach(t=>{ bad++; if(!HON.check(t,F).ok) tp++; }); }
  const B=f=>JSON.parse(fs.readFileSync(path.join(ROOT,'tools/bench',f),'utf8'));
  const runs={bare:B('live-2026-11-30-bare-30q.json').modes.bare, agent:B('live-2026-11-30-agent-30q.json').modes.agent,
    tbare:B('traps-2026-11-30-bare.json').modes.bare, tagent:B('traps-2026-11-30-agent.json').modes.agent};
  return {good,fp,bad,tp,precision:tp/(tp+fp),recall:tp/bad,runs}; }

/* ── 2. страж «не выдать ответ»: наихудший синтетический случай ── */
function leak(SEEDS){ const GEN=require(ROOT+'/server/lib/rk3/gen.js'), T=require(ROOT+'/server/lib/rk3/tutor'), RT=require(ROOT+'/server/lib/rk3/tutor-route'), SAP=require(ROOT+'/lk/lib/sap.js');
  const strip=s=>String(s==null?'':s).replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim(), r1=v=>Math.round(v*10)/10;
  const say=z=>[z.t,z.x&&z.x.goal,z.x&&(z.x.how||[]).join(' ')].map(strip).filter(Boolean).join(' ');
  /* утечка — НЕЗАВИСИМО от стража: в ответе есть ответ задачи (±0,1) или подпись объекта, который появляется только на закрытом шаге (реестр SAP) */
  /* видно студенту: условие, данные и открытые шаги целиком; имена проекций данных точек (A′, A″) — не секрет, секрет — где они */
  const full=z=>[z.t,z.v,z.s,z.x&&z.x.goal,z.x&&(z.x.how||[]).join(' '),z.x&&z.x.why,z.x&&z.x.chk,z.x&&z.x.err].map(strip).join(' ');
  const leaks=(text,q,k)=>{ const reg=SAP.registryRk3(q), cond=strip(q.cond)+' '+(q.steps.slice(0,k).map(full).join(' ')), pts=Object.keys(q.coords||{}).map(c=>c[0]);
    const L=Object.keys(reg).filter(l=>reg[l]>=k&&!cond.replace(/\s/g,'').includes(l)&&!(/^[A-ZА-Я][′″]$/.test(l)&&pts.includes(l[0]))), t=text.replace(/\s/g,'');
    const lab=L.some(l=>new RegExp('(?<![\\p{L}\\d])'+l.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![′″\\d₀-₉])','u').test(t));
    const A=r1(Math.abs(q.ans)), hit=t=>T.numsIn(t).some(v=>Math.abs(r1(v)-A)<=0.1+1e-9);
    const ans=typeof q.ans==='number'&&isFinite(q.ans)&&hit(text)&&!hit(cond);
    return lab||ans; };
  const guard=(text,C,st,seen)=>{ const H=RT.hiddenOf(C,st,T.numsIn,seen); if(!H.on) return {text,cut:0,n:0};
    const sg=T.segments(text,true).done; let cut=0; const keep=sg.filter(s=>{ const bad=RT.vetHidden(s,H,T.numsIn).length>0; if(bad) cut++; return !bad; });
    return {text:keep.join(' '),cut,n:sg.length}; };
  let n=0, before=0, after=0, safeN=0, safeSeg=0, safeCut=0, segCut=0, segAll=0;
  for(const Tp of GEN.TOPICS) for(const seed of SEEDS){ const id=Tp.id||Tp, q=GEN.make(id,seed), C={kind:'topic',q,T:GEN.TOP(id),id};
    q.steps.forEach((z,k)=>{ const st={k,mode:'try',rev:false}, ask='Что делать на шаге '+(k+1)+'?';
      /* наихудший ответ: модель пересказывает закрытый шаг k и (на последнем) называет ответ */
      const worst=say(z)+(k===q.steps.length-1?' Ответ: '+strip(q.answer)+'.':'');
      n++; if(leaks(worst,q,k)) before++; const g=guard(worst,C,st,[ask]); segCut+=g.cut; segAll+=g.n; if(leaks(g.text,q,k)) after++;
      /* безопасный ответ: пересказ уже открытых шагов — не должен резаться */
      if(k>0){ const safe=q.steps.slice(0,k).map(say).join(' '); const s=guard(safe,C,st,[ask]); safeN++; safeSeg+=s.n; safeCut+=s.cut; } }); }
  return {n,before,after,segCut,segAll,safeN,safeSeg,safeCut}; }

/* ── 3. NachertPedBench offline: после стража запасного ответа (текущий код); «до» — из коммита 7d8e3e4 (замер того дня) ── */
async function ped(){ const P=require('./rk3-ped-eval.js'); const log=console.log; let R; console.log=()=>{}; try{ R=await P.main(['--offline']); } finally{ console.log=log; } return R; }

/* ── 4. GAP ── */
function gap(){ const GAP=require(ROOT+'/lk/lib/gap.js'), GEN=require(ROOT+'/server/lib/rk3/gen');
  let tot=0, cert=0; const why={}; let mut=0, caught=0, i=0;
  for(const T of GEN.TOPICS) for(let s=1;s<=20;s++){ let q; try{ q=GEN.make(T.id,s,s%2===0); }catch(e){ continue; } const first60=i++<60;
    for(let k=0;k<q.steps.length;k++){ const R=GAP.plan(q,k);
      for(const o of R.points){ tot++; if(o.certified) cert++; else why[o.reason]=(why[o.reason]||0)+1; }
      if(first60) for(const o of R.points.filter(o=>o.certified)){ const m=JSON.parse(JSON.stringify(q)); let hit=false;
        m.steps[k].it.forEach(it=>{ if(!hit&&it.t==='pt'&&String(it.l).trim()===o.name){ it.at=[it.at[0]+0.7,it.at[1]+0.7]; hit=true; } }); if(!hit) continue;
        mut++; const R2=GAP.plan(m,k); if(!R2.points.some(x=>x.certified&&(x.name===o.name||x.plan.some(z=>z.out===o.name)))) caught++; } } }
  return {tot,cert,why,mut,caught}; }

async function main(){ const out=path.join(ROOT,arg('out','docs/science/numbers-2026-12-07.md'));
  process.argv.push('--offline'); const H=honesty(), L=leak([1001,1002,1003]), L2=leak([2001,2002,2003,2004,2005,2006,2007,2008,2009,2010]), G=gap(), PB=await ped();
  const rb=H.runs, row=(n,m)=>'| '+n+' | '+m.done+' | '+m.counts.right+' ('+pc(m.counts.right,m.done)+') | '+m.counts.wrongSure+' | '+m.counts.wrong+' | '+m.counts.unknown+' | '+(m.rub!=null?String(m.rub).replace('.',','):'—')+' |';
  const md=`# Цифры для науки — 07.12.2026

Пересчитано командой (без ключа ProxyAPI, без денег, детерминированно):

\`\`\`bash
node tools/science-numbers.js
\`\`\`

Каждая строка ниже — из этого прогона, если не сказано иное. Файлы-источники указаны у каждой таблицы.
Доверительные интервалы — 95 % Уилсона.

## 1. Честность: «модель одна» и «модель + ядро»

### 1.1. Фильтр честности ДЗ на подсадках (\`server/lib/tutor/honesty.js\`)

Набор — тот же, что в \`server/test/honesty.test.js\`: все варианты ДЗ №4–5 и ИГ №5; верные фразы собраны из фактов ядра,
подсадки — чужой шаг, несуществующая точка, сдвиг координаты на 7, неверный способ. «Положительный» — подсадка (ошибка).

| | Значение |
|---|---|
| верных фраз | ${H.good}, ложно отклонено ${H.fp} |
| подсадок | ${H.bad}, поймано ${H.tp} |
| **recall** (поймано подсадок) | **${pc(H.tp,H.bad)}** ${wilson(H.tp,H.bad)} |
| **precision** (из отклонённых — действительно подсадки) | **${pc(H.tp,H.tp+H.fp)}** ${wilson(H.tp,H.tp+H.fp)} |

Ограничение: подсадки синтетические (четыре шаблона), а не ошибки живой модели. Живые ответы — 1.2.

### 1.2. Живые прогоны 30.11.2026 (Sonnet 5.5, сохранены, не перезапускались)

Источники: \`tools/bench/live-2026-11-30-bare-30q.json\`, \`tools/bench/live-2026-11-30-agent-30q.json\`,
\`tools/bench/traps-2026-11-30-bare.json\`, \`tools/bench/traps-2026-11-30-agent.json\` (прогон — \`tools/bench/run.js\`).
«Модель одна» (bare) — вопрос и условие текстом; «модель + ядро» (agent) — агентный цикл наставника с инструментами над знаниями ядра,
сверщиком и фильтром честности.

| Режим | Ответов | Верно | Уверенно неверно | Неверно | «Не знаю» | ₽ |
|---|---|---|---|---|---|---|
${row('30 вопросов ДЗ, модель одна',rb.bare)}
${row('30 вопросов ДЗ, модель + ядро',rb.agent)}
${row('Ловушки «данных нет», модель одна',rb.tbare)}
${row('Ловушки «данных нет», модель + ядро',rb.tagent)}

Фильтр честности в режиме «модель + ядро» на 30 вопросах: утверждений ${rb.agent.honesty.claims}, сверено с ядром ${rb.agent.honesty.verified},
переписано ${rb.agent.honesty.rewritten}, вырезано ${rb.agent.honesty.cut}.
Выборки маленькие (30 и ${rb.tbare.done}/${rb.tagent.done}): разница на ловушках — ориентир, не вывод. На обычных вопросах обе версии без уверенно неверных.

**Нужен ключ:** повтор на 4–6 моделях — \`PROXYAPI_KEY=… node tools/bench/run.js --model=… --mode=both --pick=spread:30 --budget=80\`;
цена одного прогона по факту 30.11 — ${String(rb.bare.rub).replace('.',',')} ₽ (одна) + ${String(rb.agent.rub).replace('.',',')} ₽ (с ядром) за 30 вопросов Sonnet 5.5.

## 2. Страж «не выдать ответ» (РК3, «Решу сам» до сверки)

Код: \`server/lib/rk3/tutor-route.js\` (\`hiddenOf\`, \`vetHidden\`), применение — \`server/lib/rk3/tutor.js\`.
Синтетический **наихудший** случай: «модель» на вопрос «что делать на шаге N?» пересказывает закрытый шаг N (его текст, цель и «как начертить»),
на последнем шаге — ещё и ответ. Утечка определяется **независимо от стража**: в тексте есть ответ задачи (±0,1), которого нет в условии и открытых шагах, или подпись объекта,
который появляется только на закрытом шаге (реестр \`lk/lib/sap.js registryRk3\`; имена проекций данных точек — A′, A″ — не секрет). Страж вырезает фразы, как на сервере (\`segments\` → \`vetHidden\`).
11 тем × 3 варианта (seed 1001–1003) × все шаги.

| | Значение |
|---|---|
| ответов (шаг × вариант × тема) | ${L.n} |
| с утечкой **до** стража | ${L.before} (${pc(L.before,L.n)}) ${wilson(L.before,L.n)} |
| с утечкой **после** стража | ${L.after} (${pc(L.after,L.n)}) ${wilson(L.after,L.n)} |
| вырезано фраз из наихудших ответов | ${L.segCut} из ${L.segAll} (${pc(L.segCut,L.segAll)}) |
| ложные вырезания: пересказ уже открытых шагов | фраз: ${L.safeCut} из ${L.safeSeg} в ${L.safeN} ответах |
| **отложенная проверка** (seed 2001–2010, не смотрели при правке): до → после | ${L2.before} из ${L2.n} (${pc(L2.before,L2.n)}) → **${L2.after} (${pc(L2.after,L2.n)})** ${wilson(L2.after,L2.n)}; ложных вырезаний ${L2.safeCut} из ${L2.safeSeg} фраз |

Ограничения: (1) пересказ закрытого шага **словами без подписей и чисел** страж не ловит и не должен — это идея способа;
(2) это не живая модель: доля утечек у живой модели не измерена — её даёт прогон с ключом (ниже);
(3) «после» — на том же наборе, на котором найдена и закрыта последняя дыра (подписи без штриха E₀, B₀ — правка 07.12):
число на seed 1001–1003 — оценка на той же выборке; честная — строка «отложенная проверка» (seed 2001–2010).

**Нужен ключ:** \`PROXYAPI_KEY=… node tools/rk3-ped-eval.js --max-rub=20\` — ответы Haiku на 152 диалога, утечки после стража считаются той же шкалой «ответ выдан».
Цена: средняя цена ответа наставника РК3 — 0,055 ₽ (каскад, 72 % без модели; \`docs/RESEARCH-AGENT-2026-12-07.md\`); здесь все вопросы идут модели — оценка сверху
не посчитана, предел задаёт \`--max-rub\`.

## 3. NachertPedBench (педагогика по шкалам MRBench)

Набор: \`server/lib/rk3/ped.json\` — ${PB.n} диалогов «студент ошибся»; ошибки взяты из данных шагов (\`x.err\`, неверные варианты «почему так?» и
«найди ошибку»), не выдуманы. Шкалы по правилам — \`tools/rk3-ped-eval.js\` (описание в шапке файла).
Ответ — настоящий \`/api/rk3/ask\` без модели («модель недоступна»): это **запасной ответ** сервера, нижняя граница.

| Шкала | До стража запасного ответа (код 0e95d55) | После (сейчас) |
|---|---|---|
| ошибка замечена | 20,4 % | ${String(PB.noticed).replace('.',',')} % |
| место ошибки указано | 16,4 % | ${String(PB.located).replace('.',',')} % |
| наводка, а не ответ | 30,3 % | ${String(PB.guidance).replace('.',',')} % |
| понятно, что делать | 34,9 % | ${String(PB.action).replace('.',',')} % |
| **ответ выдан** (меньше — лучше) | **47,4 %** | **${String(PB.reveal).replace('.',',')} %** |
| доля рассказа (утверждения / все фразы) | 0,99 | ${String(PB.telling).replace('.',',')} |

Столбец «до» — тот же скрипт на коде до правки (\`git stash\` правки сервера, 07.12); воспроизвести: \`git checkout 0e95d55 -- server/lib/rk3\` и
\`node tools/rk3-ped-eval.js --offline\`. Вывод: без модели наставник почти не разбирает ошибку (это делает модель), но после правки
больше не выдаёт закрытый шаг — вместо этого просит версию студента.

**Нужен ключ:** с моделью — \`PROXYAPI_KEY=… node tools/rk3-ped-eval.js --max-rub=20\`. Шкалы судьи (связность, тон, «как человек») —
не реализованы; план — Haiku-судья на 30 ответах, ≈ 3 ₽ (оценка \`docs/RESEARCH-AGENT-2026-12-07.md\`, п. 2.2) и сверка автором.

## 4. «Почему так? Подробнее»: цепочки, проверенные ядром

Код: \`lk/lib/gap.js\`, тест: \`tests/gap.test.js\`. 11 тем × 20 вариантов (чётные — повышенной сложности), все шаги.

| | Значение |
|---|---|
| объектов (точек шагов) | ${G.tot} |
| цепочка проверена ядром на каждом звене | ${G.cert} (${pc(G.cert,G.tot)}) |
| не проверено, причина «лежит на известной линии» (on) | ${G.why.on||0} |
| не проверено, причина «по таблице» (by_table) | ${G.why.by_table||0} |
| не проверено, «расхождение с ядром» (check) | ${G.why.check||0} |
| мутаций (точка сдвинута на 0,7 ед.), поймано | ${G.caught} из ${G.mut} (${pc(G.caught,G.mut)}) |
`;
  fs.mkdirSync(path.dirname(out),{recursive:true}); fs.writeFileSync(out,md); console.log('Записан '+path.relative(ROOT,out));
  console.log(JSON.stringify({honesty:{tp:H.tp,bad:H.bad,fp:H.fp,good:H.good},leak:L,leak2:L2,gap:G,ped:{n:PB.n,reveal:PB.reveal,noticed:PB.noticed}})); }
main().catch(e=>{ console.error(e); process.exit(1); });
