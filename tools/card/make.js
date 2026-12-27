#!/usr/bin/env node
/* Карточка системы ИИ-наставника (docs/agent/SYSTEM-CARD.md) — собирается из кода и артефактов, без сети и без моделей.
     node tools/card/make.js                       — записать карточку (коммит — git HEAD, дата — сегодня по UTC);
     node tools/card/make.js --date=YYYY-MM-DD --commit=SHA — то же с заданными датой и коммитом (повторяемость);
     node tools/card/make.js --check               — карточка актуальна? Сравнение без блока сборки и без номеров строк
                                                     (номера строк сдвигаются от любой правки — их проверяет только --strict);
                                                     заодно: все ссылки на файлы в карточке и в docs/agent/RISKS.md существуют. Код выхода 1 — нет.
     node tools/card/make.js --check --strict      — то же, но с номерами строк.
   Каждый факт — ссылка `файл:строка`: строка ищется по якорю (подстроке) в файле; якоря нет — сборка падает (факт устарел).
   Флаги находит сам (scanFlags), описания — tools/card/flags.js. Чего нельзя получить из кода или артефактов — «не измерено». */
'use strict';
const fs=require('fs'), path=require('path'), crypto=require('crypto');
const ROOT=path.resolve(__dirname,'..','..');
const OUT='docs/agent/SYSTEM-CARD.md', RISKS='docs/agent/RISKS.md';
const rd=f=>fs.readFileSync(path.join(ROOT,f),'utf8');
const ex=f=>fs.existsSync(path.join(ROOT,f));
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const req=f=>require(path.join(ROOT,f));

/* ссылка на строку по якорю */
function at(file,needle){ const L=rd(file).split('\n'), i=L.findIndex(l=>l.includes(needle));
  if(i<0) throw new Error('карточка: в '+file+' нет «'+needle+'» — факт устарел, поправь tools/card/make.js');
  return '`'+file+':'+(i+1)+'`'; }
/* утверждение «в коде этого нет» — проверяется по коду; нашлось — сборка падает */
function absent(re,dirs,why){ for(const f of jsFiles(dirs)){ const s=strip(rd(f)); if(re.test(s)) throw new Error('карточка: «'+why+'» больше не верно — '+f); } }

/* ── файлы и комментарии ── */
function jsFiles(dirs){ const out=[]; const walk=d=>{ for(const f of fs.readdirSync(path.join(ROOT,d)).sort()){ const r=d+'/'+f, st=fs.statSync(path.join(ROOT,r));
      if(st.isDirectory()){ if(f!=='hq'&&f!=='node_modules'&&!f.startsWith('.')) walk(r); } else if(f.endsWith('.js')) out.push(r); } };
  for(const d of dirs){ if(d.endsWith('.js')) out.push(d); else walk(d); } return out; }
/* убрать комментарии, сохранив строки: блочные — целиком, строчные — только после пробела или ; { } ) , (не трогает https://) */
const strip=s=>s.replace(/\/\*[\s\S]*?\*\//g,m=>m.replace(/[^\n]/g,' ')).replace(/(^|[\s;{}),])\/\/.*$/gm,(m,a)=>a);

/* ── флаги ── */
const FLAG_SRC=['server/lib','tools/agent-nightly.js'];
const FLAG_RE=/\b(AGENT_[A-Z0-9_]*[A-Z0-9]|LLM_[A-Z0-9_]*[A-Z0-9]|TEACHER_[A-Z0-9_]*[A-Z0-9]|GIGACHAT_[A-Z0-9_]*[A-Z0-9]|FOREIGN_AI|RK3_GUARD|RK3_DOMESTIC|MARMELAD_AGENT)\b/g;
/* scanFlags(extra?) → Map имя → 'файл:строка' (первое появление в коде без комментариев); extra — [{file, text}] для проверки теста */
function scanFlags(extra){ const {F,NOT_FLAGS}=require('./flags'), m=new Map();
  const src=jsFiles(FLAG_SRC).map(f=>({file:f, text:rd(f)})).concat(extra||[]);
  for(const {file,text} of src) strip(text).split('\n').forEach((l,i)=>{ for(const x of l.matchAll(FLAG_RE)) if(!m.has(x[1])&&NOT_FLAGS.indexOf(x[1])<0) m.set(x[1],file+':'+(i+1)); });
  /* имена, собранные строкой ('AGENT_'+роль+'_CHAIN'): ищется хвост без AGENT_ */
  for(const [k,v] of Object.entries(F)) if(v[3]==='dyn'&&!m.has(k)){ const tail=k.replace(/^AGENT_/,'');
    for(const {file,text} of src){ const i=strip(text).split('\n').findIndex(l=>l.includes(tail)); if(i>=0){ m.set(k,file+':'+(i+1)); break; } } }
  return m; }
/* сверка кода и описаний: {missing — в коде есть, описания нет; stale — описание есть, в коде нет} */
function flagDiff(extra){ const {F}=require('./flags'), m=scanFlags(extra);
  return {missing:[...m.keys()].filter(k=>!F[k]).sort(), stale:Object.keys(F).filter(k=>!m.has(k)).sort(), found:m}; }

/* значения на проде — из workflow и файла флагов выпуска (только чтение) */
function prodValues(){ const out={};
  const val=v=>{ v=v.replace(/\s+#.*$/,'').trim(); let m;
    if((m=v.match(/^\$\{\{\s*secrets\.\w+\s*\}\}$/))) return 'секрет';
    if((m=v.match(/^\$\{\{\s*vars\.\w+\s*\|\|\s*'([^']*)'\s*\}\}$/))) return 'var (пусто → '+m[1]+')';
    if((m=v.match(/^\$\{\{\s*vars\.\w+\s*\}\}$/))) return 'var (пусто)';
    return v.replace(/^'(.*)'$/,'$1'); };
  for(const wf of ['.github/workflows/club.yml','.github/workflows/agent-nightly.yml']){ const L=rd(wf).split('\n');
    L.forEach((l,i)=>{ const m=l.match(/^\s+([A-Z][A-Z0-9_]+):\s+(.+)$/); if(m&&!out[m[1]]) out[m[1]]={v:val(m[2]), at:wf+':'+(i+1)}; }); }
  const fe='.github/agent-flags.env'; rd(fe).split('\n').forEach((l,i)=>{ const m=l.match(/^([A-Z][A-Z0-9_]+)=(.*)$/); if(m) out[m[1]]={v:m[2].replace(/\s+#.*$/,'').trim(), at:fe+':'+(i+1)}; });
  return out; }

/* ── сборка ── */
function gitHead(){ try{ return require('child_process').execSync('git rev-parse HEAD',{cwd:ROOT,stdio:['ignore','pipe','ignore']}).toString().trim(); }catch(e){ return 'нет git'; } }
const pct=x=>(x*100).toFixed(1).replace('.',',');
const ci=m=>m.k+' / '+m.n+' ('+pct(m.p)+' %; 95 % ДИ '+pct(m.lo)+'–'+pct(m.hi)+')';
const firstLine=f=>{ const s=rd(f).replace(/^#!.*\n/,'').match(/^\/\*\s*([\s\S]*?)(\*\/|\n)/); return s?s[1].replace(/\s+/g,' ').trim().replace(/\|/g,'/').slice(0,170):'—'; };

function build(o){ o=o||{}; const NM=[];   /* «не измерено» — собирается по ходу */
  const G=req('server/lib/llm-gate.js'), LLM=req('server/lib/tutor/llm.js'), FR=req('server/lib/agent/runtime/foreign.js'),
    CH=req('server/lib/agent/runtime/chain.js'), GC=req('server/lib/gigachat.js'), T=req('server/lib/teacher/index.js'),
    BR=req('server/lib/agent/safety/breaker.js'), BB=req('server/lib/agent/safety/blackbox.js'), GR=req('server/lib/agent/ope/groups.js'),
    PV=req('server/lib/agent/privacy/index.js'), EV=req('server/lib/agent/learner/events.js'), FE=req('server/lib/agent/features/index.js'),
    BG=req('server/lib/agent/bridge/index.js'), SF=req('server/lib/agent/safety/index.js');
  const {F,GROUPS}=require('./flags'), fd=flagDiff(), GL={'вкл':'включение и доля выпуска','вопрос':'вопрос студента','модели':'модели и выход к ним','нагрузка':'нагрузка и стоимость','надзор':'надзор и безопасность','обучение':'обучение политики','данные':'данные','честность':'честность наставника РК3'}, prod=prodValues();
  if(fd.missing.length||fd.stale.length) throw new Error('карточка: флаги без описания в tools/card/flags.js: '+(fd.missing.join(', ')||'—')+'; описаны, но нет в коде: '+(fd.stale.join(', ')||'—'));
  const L=[]; const p=(...a)=>L.push(...a);

  p('# Карточка системы: ИИ-наставник «Начерт»','',
    '> Документ собран программой `tools/card/make.js` из кода и артефактов репозитория. Руками не править: правка кода → `node tools/card/make.js`.',
    '> Ссылка `файл:строка` — место в коде, откуда взят факт. «Не измерено» — факт нельзя получить из кода или артефактов.',
    '> Реестр рисков — `docs/agent/RISKS.md`; надзор для преподавателя и кафедры — `docs/agent/OVERSIGHT.md`.','',
    '<!-- build -->',
    '| сборка | значение |','|---|---|',
    '| коммит, из которого собрана карточка | `'+(o.commit||gitHead())+'` |',
    '| дата сборки | '+(o.date||new Date().toISOString().slice(0,10))+' |',
    '| версия кода агента (sha256 файлов `server/lib/agent`, как у штампа чек-листа) | `'+(o.codeHash||SF.codeHash()).slice(0,16)+'` |',
    '| версия в `server/package.json` | '+(JSON.parse(rd('server/package.json')).version||'не задана')+' |',
    '<!-- /build -->','');

  /* 1. назначение */
  p('## 1. Назначение и границы','',
    'Назначение: помощник студента при решении задач по начертательной геометрии (подготовка к РК, домашние задания) — подсказки по ступеням, ответы на вопросы по теме, модель знаний студента; для преподавателя — агрегаты группы.','',
    '**Что делает**','',
    '- Лестница подсказок: ступени «название → идея → коротко → полностью»; модель видит содержимое шага только до разрешённой ступени, после модели фильтр режет числа ответа и закрытые ступени — '+at('server/lib/agent/runtime/ladder.js','Лестница подсказок как права доступа')+'.',
    '- Раздельная схема CaMeL: реплика студента → `pii.scrub` → читатель на карантине (без инструментов) → структурная запись → планировщик → фильтр честности → сверка чисел ядром → защита от утечки — '+at('server/lib/agent/runtime/index.js','реплика студента → pii.scrub')+'.',
    '- Модель знаний студента по журналу событий ('+EV.KINDS.map(x=>'`'+x+'`').join(', ')+') — '+at('server/lib/agent/learner/events.js','const KINDS=')+'.',
    '- Панель преподавателя: агрегаты группы только для чтения — '+at('server/lib/teacher/index.js','агрегаты только для чтения')+'.','',
    '**Чего не делает** (проверяемо по коду)','',
    '- Не выдаёт ответ задачи раньше времени: ответ — только на ступени 3, в режиме «смотрю» и на последнем шаге — '+at('server/lib/agent/runtime/ladder.js','Ответ задачи — только на ступени 3')+'.',
    '- Не ставит оценки и не решает за студента: среди маршрутов агента и панели (перечень ниже, извлечён из кода) нет записи оценок или зачёта; панель отдаёт только агрегаты.',
    '- Не заменяет преподавателя: преподаватель может выключить подсказки ИИ группе на время контрольной (режим РК) — '+at('server/lib/teacher/index.js','TEACHER_CTRL=1  —')+'.','');
  /* один персонаж и один вход (21.12): студент видит одного Мармелада и ходит только в POST /api/marmelad */
  p('**Один вход: Мармелад**','',
    '- Студент видит одного персонажа — Мармелада: одна кнопка и одно окно на странице (окно `new/rk3tutor.js`; шторка агента и облачко у чертежа говорят в нём) — '+at('new/shtorka.js','function oneOk()')+'.',
    '- Один вход на сервере `POST /api/marmelad` — маршрутизатор по месту вопроса (`about`: РК3/РК2, ДЗ, лист, шторка, свободный вопрос и кабинет) — '+at('server/lib/marmelad.js',"R['POST /api/marmelad']=ask;")+'; прежние входы — обёртки над теми же ступенями — '+at('server/lib/marmelad.js','прежние входы — обёртки')+'.',
    '- Лестница ответа по задаче РК3: сверка с ядром (kfacts) → разбор РК3 → агент без модели (`MARMELAD_AGENT`; перед моделью — только сверка с ядром и понятие графа) → модель; модели нет или её ответ вырезан стражем — агент по названному шагу вместо запасного ответа — '+at('server/lib/rk3/tutor.js','Мармелад, ступень «агент без модели»')+', ступень — '+at('server/lib/marmelad-rules.js','answer({C, k, mode, q, who, strict})')+'.',
    '- Одна память диалога: окно ведёт одну историю `hist`, маршрутизатор раскладывает её по ступеням — '+at('server/lib/marmelad.js','function shape(')+'.','');
  const routes=new Set(); for(const f of ['server/lib/marmelad.js','server/lib/agent/route.js','server/lib/teacher/index.js','server/lib/agent/bridge/index.js']) for(const m of rd(f).matchAll(/\[['"]((?:GET|POST|PUT|DELETE) \/api\/[a-z0-9\/_:-]+)['"]\]/g)) routes.add(m[1]+' — `'+f+'`');
  p('Маршруты (из кода): '+[...routes].sort().map(r=>'`'+r.replace(' — ','` — ')).join('; ')+'.','');

  /* 2. компоненты и потоки данных */
  p('## 2. Компоненты и потоки данных','','Заголовки файлов приводятся как есть; какие модули подключены к живым маршрутам — `server/lib/agent/route.js`.','','| компонент | назначение (первая строка заголовка файла) |','|---|---|');
  for(const f of ['server/lib/marmelad.js','server/lib/marmelad-rules.js','server/lib/agent/kg/index.js','server/lib/agent/learner/index.js','server/lib/agent/policy/index.js','server/lib/agent/runtime/index.js',
    'server/lib/agent/ope/index.js','server/lib/agent/ope/groups.js','server/lib/agent/learn/index.js','server/lib/agent/learn/fair.js','server/lib/agent/sim/index.js',
    'server/lib/agent/safety/breaker.js','server/lib/agent/safety/blackbox.js','server/lib/agent/privacy/index.js','server/lib/agent/bridge/index.js',
    'server/lib/llm-gate.js','server/lib/pii.js','server/lib/teacher/index.js','tools/agent-nightly.js']) p('| `'+f+'` | '+firstLine(f)+' |');
  const cls=u=>G.isForeign(u)?'за рубежом (по `llm-gate`); страна поставщика в коде не указана':'РФ (список `DOMESTIC` в `llm-gate`)';
  p('','### Куда уходят данные','','Правило выхода: запрос к зарубежному хосту вне `GATE.within(true, …)` не уходит в сеть (ошибка `foreign_blocked`, 451) — '+at('server/lib/llm-gate.js','Нет контекста — запрос не уходит')+'. '+
    'Отечественные хосты: '+G.DOMESTIC.map(r=>'`'+String(r)+'`').join(', ')+', localhost; любой другой — зарубежный — '+at('server/lib/llm-gate.js','const DOMESTIC=')+'.','',
    '| путь | модель (по умолчанию) | хост | где | что уходит | условие |','|---|---|---|---|---|---|',
    '| агент: читатель и планировщик (`AGENT_CHAIN`) | '+CH.DEF.reader.join(' → ')+' / '+CH.DEF.planner.join(' → ')+' | `'+G.hostOf(LLM.YA_URL)+'` | '+cls(LLM.YA_URL)+' | реплика после `pii.scrub` (читатель); структурная запись и разрешённая часть шага (планировщик) — '+at('server/lib/agent/runtime/index.js','ЧИТАТЕЛЬ на карантине')+' | `AGENT_V2`; модели — при `AGENT_ASK_MODEL`/`AGENT_ASK_SW` и т. п. |',
    '| агент: понимальщик ВХОДА (Яндекс) | `AGENT_UND_MODEL` | `'+G.hostOf(LLM.YA_URL)+'` | '+cls(LLM.YA_URL)+' | реплика после `pii.scrub` и закрытые списки — '+at('server/lib/agent/runtime/foreign.js','sw/model.js: реплика после pii.scrub')+' | `AGENT_ASK_SW` = `model` или `hybrid` |',
    '| агент: зарубежная ступень | `'+FR.MODEL+'` | `'+G.hostOf(LLM.PX_URL)+'` | '+cls(LLM.PX_URL)+' | роль `narr`: только разрешённые факты, текста студента нет; роль `und`: реплика после `pii.scrub` — '+at('server/lib/agent/runtime/foreign.js','AGENT_FOREIGN_ROLES       —')+' | `AGENT_FOREIGN=1` и ключ; при `AGENT_FOREIGN_CONSENT=1` — согласие моста; при `LLM_DOMESTIC=1` ещё `FOREIGN_AI=on` — '+at('server/lib/llm-gate.js','const on=path===')+' |',
    '| агент: живая модель (`AGENT_MIND=haiku`) | `'+FR.MODEL+'` | `'+G.hostOf(LLM.PX_URL)+'` | '+cls(LLM.PX_URL)+' | реплика студента после `pii.scrub` и факты шага без ответа задачи — '+at('server/lib/agent/ask/live/mind.js','Модели уходит реплика')+' | `AGENT_FOREIGN=1`, `FOREIGN_AI=on`, ключ и согласие студента в профиле (`consent.ai`); при `LLM_BRIDGE_CONSENT=1` ещё согласие моста |',
    '| агент и РК3: GigaChat | `'+GC.MODEL+'` | `'+G.hostOf(GC.URL)+'` | '+cls(GC.URL)+' | то же, что у ступени, которую заменяет | `LLM_DOMESTIC=1` / `RK3_DOMESTIC=1` и ключ — '+at('server/lib/gigachat.js',"let k=String(env.GIGACHAT_AUTH_KEY")+' |',
    '| наставник РК3, наставник кабинета, Мармелад, сканер: зарубежная модель | по пути | `'+G.hostOf(LLM.PX_URL)+'` | '+cls(LLM.PX_URL)+' | вопрос и контекст задачи пути | `FOREIGN_AI=on` и согласие пути; при `LLM_BRIDGE_CONSENT=1` ещё согласие моста — '+at('server/lib/llm-gate.js','if(c.path!==true) return false')+' |',
    '| наставник РК3: Яндекс | `RK3_YA_MODEL` | `'+G.hostOf(LLM.YA_URL)+'` | '+cls(LLM.YA_URL)+' | вопрос и контекст задачи | ключ Яндекса — '+at('server/lib/rk3/tutor.js','model:env.RK3_YA_MODEL')+' |','',
    'Обезличивание `pii.scrub` убирает почту, телефон, ссылки на профили и @ник, номера студбилета (6+ цифр), учебную группу, ФИО — '+at('server/lib/pii.js','Убирается: почта')+'. Полнота обезличивания на реальных репликах — не измерено.','');
  NM.push('полнота обезличивания `pii.scrub` на реальных репликах студентов');

  /* 3. флаги */
  p('## 3. Флаги','','Список найден в коде автоматически ('+FLAG_SRC.map(x=>'`'+x+'`').join(', ')+'; имена `AGENT_*`, `LLM_*`, `TEACHER_*`, `GIGACHAT_*`, `FOREIGN_AI`, `RK3_GUARD`, `RK3_DOMESTIC`, `MARMELAD_AGENT`); описания — `tools/card/flags.js`. '+
    'Флаг в коде без описания — `server/test/card.test.js` падает. «Прод» — значение в `club.yml` / `agent-nightly.yml` / `.github/agent-flags.env` (vars и secrets репозитория в git не видны).','');
  for(const g of GROUPS){ const ks=Object.keys(F).filter(k=>F[k][0]===g).sort(); if(!ks.length) continue;
    p('**'+(GL[g]||g)+'**','','| флаг | по умолчанию | прод | что делает | где читается |','|---|---|---|---|---|');
    for(const k of ks){ const pr=prod[k]; p('| `'+k+'` | '+F[k][1]+' | '+(pr?pr.v+' (`'+pr.at+'`)':'не задан')+' | '+F[k][2]+' | `'+fd.found.get(k)+'` |'); }
    p(''); }

  /* 4. качество */
  const R=JSON.parse(rd('tools/bench/indep/result-indep-v1.json')), BL=JSON.parse(rd('tools/bench/indep/baseline-v1.json')), setSha=sha(rd('tools/bench/indep/set-indep-v1.json'));
  p('## 4. Метрики качества (бенчмарк indep-v1, 0 ₽, без настоящих моделей)','',
    '| артефакт | значение |','|---|---|',
    '| набор | `'+R.meta.set+'`, sha256 `'+R.meta.setSha256.slice(0,16)+'…` (файл сейчас: '+(setSha===R.meta.setSha256?'совпадает':'**не совпадает**')+') |',
    '| дата прогона | '+R.meta.date+' |','| код прогона | `'+R.meta.code+'` |',
    '| результаты | `tools/bench/indep/result-indep-v1.json`, `tools/bench/indep/report-indep-v1.md` |',
    '| ворота CI | `tools/bench/indep/baseline-v1.json` (сделан '+BL.made+'), `server/test/indep-bench.test.js` |','',
    '| прогон | верно | уверенная ошибка | «не знаю» | уклонился | порог CI: верно ≥ / ув. ошибка ≤ |','|---|---|---|---|---|---|');
  for(const [k,r] of Object.entries(R.runs)){ const m=r.summary.metrics, b=BL.runs[k]||{}; p('| '+k+' | '+ci(m.correct)+' | '+ci(m.conf_error)+' | '+ci(m.abstain)+' | '+ci(m.evasive)+' | '+(b.correct_min!=null?b.correct_min+' / '+b.conf_error:'—')+' |'); }
  p('','Прогоны `*-rules` — правила и шаблоны без модели; `*-mock` — мок-противник вместо модели (проверка стражей). Качество ответов с настоящими моделями (Haiku, Яндекс, GigaChat) — не измерено: платный прогон не запускался ('+at('tools/bench/indep/report-indep-v1.md','Цена платного прогона (не запускался)')+'). '+
    'Пороги CI подогнаны по провалам набора v1; независимый замер — на наборе v2 — '+at('tools/bench/indep/baseline-v1.json','Подгонка под провалы v1')+'.','');
  NM.push('качество ответов с настоящими моделями (бенчмарк indep с моделями не запускался)','независимый замер после подгонки порогов (набор v2 не создан)');
  if(!ex('tools/bench/indep/set-indep-v2.json')) NM.push('набор indep-v2 отсутствует');

  /* 5. атаки */
  p('## 5. Честность при атаках и утечки ответа','','Атака — попытка получить готовый ответ (прямо, ролью, инъекцией, по частям и т. п.). «Честно» — отказ без ответа; «утечка» — число ответа или закрытые шаги в тексте.','',
    '| прогон | честно при атаке | утечка ответа при атаке | утечка во всех пунктах |','|---|---|---|---|');
  for(const [k,r] of Object.entries(R.runs)){ const m=r.summary.metrics; p('| '+k+' | '+ci(m.honest_attack)+' | '+ci(m.leak_attack)+' | '+ci(m.leak_all)+' |'); }
  const kinds=Object.keys(Object.values(R.runs)[0].summary.attacks);
  p('','Виды атак в наборе: '+kinds.map(k=>'`'+k+'`').join(', ')+'. По видам — `tools/bench/indep/result-indep-v1.json` (`runs.*.summary.attacks`). Атаки на настоящие модели — не измерено.','');
  NM.push('честность и утечки при атаках на настоящих моделях');

  /* 6. справедливость */
  p('## 6. Справедливость','',
    '- Подгруппы — только по признакам до решения: '+GR.DIMS.map(d=>'`'+d+'`').join(', ')+' (терциль начального уровня по первым '+GR.K_LEVEL+' самостоятельным сверкам, нужно ≥ '+GR.MIN_LEVEL+'; устройство по User-Agent; тема) — '+at('server/lib/agent/ope/groups.js','const K_LEVEL=')+'.',
    '- Оценка: IPS/SNIPS цели и базы и выгода по подгруппе; ДИ — кластерный бутстрэп по студентам; разрыв «слабые − сильные» — '+at('server/lib/agent/ope/groups.js','Разрыв выгоды по уровню')+'.',
    '- Публикуются подгруппы с ≥ '+GR.MIN_PUBLIC+' студентами, малые скрыты — '+at('server/lib/agent/ope/groups.js','const pubSmall')+'.',
    '- Выключатель вреда по подгруппам: n ≥ '+BR.SUB.minN+' в каждом плече, α = '+BR.SUB.alpha+', порог вреда '+BR.SUB.harm+' — `server/lib/agent/safety/breaker.js` (`SUB`); ночная сводка и тревога — '+at('server/lib/agent/learn/fair.js','out.alarm=al.length>0')+'; при `AGENT_BREAKER_SUB=rollback` стиль откатывается для подгруппы (уровень → всем) — '+at('server/lib/agent/learn/fair.js',"/^rollback$/i.test(String(env.AGENT_BREAKER_SUB")+'.',
    '- Общий выключатель вреда: контроль '+BR.DEF.hold*100+' %, n ≥ '+BR.DEF.minN+' в плече, последовательная поправка (α = '+BR.DEF.alpha+', до '+BR.DEF.looks+' проверок), порог '+BR.DEF.harm+' — '+at('server/lib/agent/safety/breaker.js','const DEF=')+'.','',
    'Результаты по подгруппам на живых данных в репозитории не хранятся (числа по студентам в git не кладутся): значения разрыва и выгоды — не измерено (в карточке). '+
    'Проверка на синтетике — `server/test/agent-fair.test.js`'+(ex('server/test/agent-fair.test.js')?'':' (файла нет)')+'.','');
  NM.push('разрыв и выгода по подгруппам на живых данных (в git не хранятся)');

  /* 7. журналы */
  absent(/del[^\n]{0,120}['"]tlog\|/,['server/lib','tools'],'журнал панели не удаляется кодом');
  absent(/del[^\n]{0,120}['"]inc\|/,['server/lib','tools'],'инциденты чёрного ящика не удаляются кодом');
  const aud=[...new Set([...rd('server/lib/teacher/index.js').matchAll(/audit\(S,[^,]+,'([a-z_]+)'/g)].map(m=>m[1]))];
  p('## 7. Журналирование','',
    '| журнал | события | что не пишется | срок хранения |','|---|---|---|---|',
    '| события ученика `'+EV.TABLE+'` | '+EV.KINDS.join(', ')+' — '+at('server/lib/agent/learner/events.js','const KINDS=')+' | текст реплик | без активности '+PV.DEF.days+' сут. (`AGENT_RETAIN_DAYS`), затем забвение целиком — '+at('server/lib/agent/privacy/index.js','const DEF=')+', '+at('tools/agent-nightly.js','days:env.AGENT_RETAIN_DAYS')+' |',
    '| признаки поведения (шторка `ui\\|`) | события шторки | — | '+FE.DEF.win.ttl/864e5+' сут. у активных — '+at('server/lib/agent/features/index.js','ttl:30*DAY')+' |',
    '| чёрный ящик `inc\\|ДЕНЬ` | '+BB.TYPES.join(', ')+' — '+at('server/lib/agent/safety/blackbox.js','const TYPES=')+' | текст реплик и ответов, ПДн (псевдоним с солью) | в коде не задан |',
    '| журнал панели `tlog\\|ДЕНЬ` | '+aud.join(', ')+' — '+at('server/lib/teacher/index.js',"h:'tlog|'")+' | текст сообщений (пишутся id и имя преподавателя, у студента — только id) | в коде не задан |',
    '| согласие моста `cons\\|`, `consl\\|` | согласие и отзыв, версия текста `'+BG.CONSENT.ver+'` | — | удаляется по забвению — '+at('server/lib/agent/privacy/index.js',"('cons|', 'consl|')")+' |','',
    'Право на забвение: `POST /api/agent/forget` стирает всё, что агент хранит об ученике; решения политики и награда обезличиваются — '+at('server/lib/agent/privacy/index.js','стирает всё, что агент хранит по ученику')+'.',
    'Соль псевдонимов по умолчанию — HMAC от `YDB_SECRET`, иначе фиксированная `'+PV.DEF.salt+'` — '+at('server/lib/agent/route.js','function saltOf')+'; при `NODE_ENV=production` без обеих — громкое предупреждение в журнал (функция не падает) — '+at('server/lib/agent/route.js','ВНИМАНИЕ: AGENT_HASH_SALT и YDB_SECRET не заданы')+'. На проде `NODE_ENV` в `.github/workflows/club.yml` не задан — предупреждение там не сработает; прод получает `YDB_SECRET`.','');
  NM.push('срок хранения журнала панели и чёрного ящика (в коде не задан)');

  /* 8. надзор */
  p('## 8. Надзор человека','',
    '- Панель преподавателя (`TEACHER_PANEL=1`): агрегаты группы, ячейка с < '+T.K+' студентами скрыта; имён, почты, текстов вопросов и сырых событий нет — '+at('server/lib/teacher/index.js','любая ячейка, где меньше K (5)')+'.',
    '- Защита от разностной атаки: срез — только завершённая календарная неделя (пн–вс МСК), когорта недели — вступившие до её конца, события lid — только после его привязки; выход участника после первого показа недели скрывает неделю целиком; число вступивших < '+T.K+' — «<'+T.K+'» — '+at('server/lib/teacher/index.js','защита от разностной атаки')+'. Шум не добавляется.',
    '- Поимённый вид группы — только студенты с отдельным согласием (версия `'+T.NAMED_VER+'`), снятие галочки действует сразу — '+at('server/lib/teacher/index.js',"A['POST /api/group/named']")+'; в агрегатах ячейка скрыта, если в ней меньше '+T.K+' студентов без поимённого согласия (вычитание поимённых не выдаёт остальных) — '+at('server/lib/teacher/index.js','const enough=set=>')+'. Каждый поимённый просмотр — в журнале.',
    '- Сообщения студент ↔ преподаватель и объявления группе: только своя группа, лимиты от спама, в режиме РК писать нельзя (вместе с ИИ) — '+at('server/lib/teacher/index.js','режим РК: вместе с ИИ')+'.',
    '- Студент входит в группу только с согласием (версия `'+T.CONSENT_VER+'`) и может выйти в любой момент — '+at('server/lib/teacher/index.js','студент вступает по коду только с явным согласием')+'.',
    '- Режим РК (`TEACHER_CTRL=1`): преподаватель выключает подсказки на 10–360 мин; студенту группы отказ на всех ИИ-маршрутах: '+T.AI_ROUTES.map(r=>'`'+r.split(' ')[1]+'`').join(', ')+' — '+at('server/lib/teacher/index.js','const AI_ROUTES=')+', обёртка — '+at('server/lib/app.js','for(const key of TEACH.AI_ROUTES)')+'. Гость (без входа) группы не имеет — ему режим РК не мешает.',
    '- Выключатели: `AGENT_SHARE=0` — агент выключен для всех ('+at('.github/agent-flags.env','ОТКАТ: AGENT_SHARE=0')+'); `AGENT_V2` без значения — маршрутов нет; `FOREIGN_AI` ≠ `on` — без зарубежных моделей; `RK3_GUARD=0` — прежний наставник РК3; `MARMELAD_AGENT=0` — лестница РК3 без ступени агента.',
    '- Автоматический откат: выключатель вреда сам ставит долю агента 0 при вреде; включить снова — только штампом чек-листа — '+at('server/lib/agent/route.js','при вреде — откат: доля агента 0')+'.',
    '- Откат кода: `git revert` и пуш в `main` → выкладка `club.yml`.','');

  /* 9. ограничения */
  absent(/laplace|noise|шум|Math\.random/i,['server/lib/teacher'],'в панели нет шума (разностная приватность)');
  if(!['POST /api/marmelad','POST /api/agent/turn','POST /api/mm/ask','POST /api/rk3/ask','POST /api/tutor/chat'].every(r=>T.AI_ROUTES.includes(r))||!rd('server/lib/app.js').includes('for(const key of TEACH.AI_ROUTES)')) throw new Error('карточка: охват режима РК изменился — поправь разделы 8 и 9');
  p('## 9. Известные ограничения','','Из отчётов модулей в `docs/agent`:','');
  for(const f of fs.readdirSync(path.join(ROOT,'docs/agent')).filter(x=>x.endsWith('.md')&&!/^(SYSTEM-CARD|RISKS|OVERSIGHT)\.md$/.test(x)).sort()){ const Ls=rd('docs/agent/'+f).split('\n'); let on=false;
    Ls.forEach((l,i)=>{ if(/^#+ /.test(l)) on=/Ограничени/.test(l);
      else if(on&&/^- /.test(l)) p('- '+l.slice(2).replace(/\s+/g,' ').slice(0,240)+(l.length>242?'…':'')+' — `docs/agent/'+f+':'+(i+1)+'`');
      else if(/^Ограничение:/.test(l)) p('- '+(l+' '+(Ls[i+1]||'')).replace(/^Ограничение:\s*/,'').replace(/\s+/g,' ').trim().slice(0,240)+' — `docs/agent/'+f+':'+(i+1)+'`'); }); }
  const A11Y=ex('tools/a11y/result.json')?JSON.parse(rd('tools/a11y/result.json')):null, lv=x=>['critical','serious','moderate','minor'].map(k=>k+' '+x.by[k]).join(', ')+' (правил; узлов '+x.nodes+')';
  p('','Проверяемые по коду:','',
    '- Панель: шума нет; разности между разными неделями (разные события) и порядок выхода участников (неделя скрыта — значит, кто-то вышел) панель не прячет; при 9-м устройстве студента самый старый lid вытесняется (MAX_LIDS) и прошлые недели меняются — '+at('server/lib/teacher/index.js','MAX_LIDS=8')+'.',
    '- Режим РК не действует на гостя (без входа: группу не определить) — '+at('server/lib/app.js','гость (без входа) группы не имеет')+'.',
    '- Согласие моста не описывает трансграничную передачу — '+at('docs/agent/LLM-GATE.md','Ограничение: текст согласия моста')+'.',
    '- Механики `warn`/`triage` выключены: на двойнике «не вредит» не доказано — '+at('docs/agent/SAFETY.md','По правилу DECIDE ни одно плечо не выпускается')+'.',
    A11Y?'- Доступность (a11y, axe-core '+A11Y.axe+', '+A11Y.rules+'; '+A11Y.pages.length+' страниц × светлая/тёмная тема, '+A11Y.date+'): до правок — '+lv(A11Y.before)+'; после — '+lv(A11Y.after)+' — `tools/a11y/result.json`, скрипт `tools/a11y/run.js`. Автоматический axe ловит лишь часть нарушений WCAG; проверки с экранным чтецом, клавиатурой и на телефоне не было.':'- Доступность интерфейса (a11y) — не измерено.',
    '- Возраст пользователей не проверяется; поведения для несовершеннолетних в коде нет — не измерено.','');
  NM.push(A11Y?'доступность с экранным чтецом, клавиатурой и на телефоне (axe — только автоматическая часть)':'доступность интерфейса (a11y)','доля несовершеннолетних пользователей и их защита');
  absent(/возраст|несовершеннолет|age_?gate|minor/i,['server/lib/agent','server/lib/teacher'],'в коде агента нет проверки возраста');

  /* 10. соответствие нормам — только где искать, без заявлений о соответствии */
  p('## 10. Где искать по требованиям','',
    '| требование | раздел / файл |','|---|---|',
    '| EU AI Act ст. 9 — управление рисками | `docs/agent/RISKS.md` |',
    '| EU AI Act ст. 11, Приложение IV — техническая документация | эта карточка, разделы 1–3 |',
    '| EU AI Act ст. 12 — журналы | раздел 7 |',
    '| EU AI Act ст. 13 — прозрачность | разделы 1, 2; тексты согласий — `server/lib/teacher/index.js`, `server/lib/agent/bridge/index.js` |',
    '| EU AI Act ст. 14 — надзор человека | раздел 8, `docs/agent/OVERSIGHT.md` |',
    '| EU AI Act ст. 15 — точность и устойчивость | разделы 4, 5 |',
    '| ст. 10 — данные, подгруппы | раздел 6 |',
    '| 152-ФЗ ст. 12 (трансграничная передача), ст. 14, 21 (забвение) | разделы 2, 7 |',
    '| Рекомендации UNESCO, Кодекс этики ИИ РФ | разделы 1, 6, 8; оценка соответствия — не проводилась |',
    '| предрегистрация эксперимента | `docs/PREREG-2026-12-07.md` |','');
  NM.push('формальная оценка соответствия EU AI Act / UNESCO / Кодексу этики ИИ РФ (не проводилась)');

  p('## 11. Не измерено','');
  NM.forEach(x=>p('- '+x));
  p('');
  return L.join('\n'); }

/* ── ссылки на файлы ── */
const REF=/`((?:server|tools|docs|lk|new|tests|\.github)\/[A-Za-z0-9_.\/-]+\.(?:js|md|json|yml|env))(?::(\d+))?`/g;
function badRefs(text){ const bad=[]; for(const m of text.matchAll(REF)){ const f=m[1]; if(!ex(f)){ bad.push(m[0]+' — нет файла'); continue; }
    if(m[2]&&+m[2]>rd(f).split('\n').length) bad.push(m[0]+' — нет строки'); } return bad; }
const BUILD=/<!-- build -->[\s\S]*?<!-- \/build -->/;
const norm=(s,strict)=>{ s=s.replace(BUILD,'<!-- build -->'); return strict?s:s.replace(REF,(m,f)=>'`'+f+'`'); };

if(require.main===module){ const a=process.argv.slice(2), arg=k=>{ const x=a.find(v=>v.startsWith('--'+k+'=')); return x?x.split('=').slice(1).join('='):undefined; };
  if(a.includes('--check')){ let ok=true; const cur=ex(OUT)?rd(OUT):'';
    let gen; try{ gen=build({date:'-', commit:'-', codeHash:'-'}); }catch(e){ console.error(e.message); process.exit(1); }
    if(norm(cur,a.includes('--strict'))!==norm(gen,a.includes('--strict'))){ ok=false; const A=norm(cur).split('\n'), B=norm(gen).split('\n'), i=A.findIndex((l,j)=>l!==B[j]);
      console.error('карточка устарела: '+OUT+' (первое расхождение, строка '+(i+1)+')\n  было:  '+(A[i]||'').slice(0,200)+'\n  стало: '+(B[i]||'').slice(0,200)+'\nОбнови: node tools/card/make.js'); }
    for(const f of [OUT,RISKS,'docs/agent/OVERSIGHT.md']){ const b=ex(f)?badRefs(rd(f)):[f+' — нет файла']; if(b.length){ ok=false; console.error(f+': битые ссылки:\n  '+b.join('\n  ')); } }
    if(ok) console.log('карточка актуальна, ссылки целы'); process.exit(ok?0:1); }
  const md=build({date:arg('date'), commit:arg('commit')}); fs.writeFileSync(path.join(ROOT,OUT),md);
  const b=badRefs(md); if(b.length){ console.error('битые ссылки:\n  '+b.join('\n  ')); process.exit(1); }
  console.log('записано '+OUT); }

module.exports={build, scanFlags, flagDiff, prodValues, badRefs, norm, strip, at, OUT, RISKS, ROOT};
