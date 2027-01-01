/* ═══ Наставник РК3 — маршрут ответа (docs/TUTOR-ARCH-2026-12-05.md) ═══
   Вопрос студента → классификатор (правила) → один из путей:
     guard  — попытка сменить роль / не про начерт: короткий ответ и возврат к шагу (0 ₽, без модели);
     local  — типовой вопрос («как начертить», «почему», «зачем», «где ошибаются», подсказка, теория, условие, план, «проверь меня»):
              ответ собирается из данных шага (gen.js → t, it, x = {goal, how, why, chk, err}; theory.js) — мгновенно, 0 ₽, без ошибок;
     cache  — тот же вопрос на том же шаге уже отвечала модель и ответ прошёл проверку (ключ: тема, шаг, видимость, нормализованный вопрос);
     model  — остальное: лёгкая модель (Haiku), старшая (Sonnet) — только для сложного (проверка своего решения, второе «не понимаю»);
   Ответ модели сверяется с данными шага (числа, подписи, номера шагов, теоремы); непрошедшее вырезается, а если вырезано много —
   заменяется проверенным ответом из данных шага. Любой сбой модели → ответ из данных шага: ошибку студент не видит.
   Этот файл не трогает генерацию задач: только читает gen.js / theory.js. */
'use strict';
const crypto=require('crypto');
const GEN=require('./gen'), TH=require('./theory'), KB=require('./kb');
const strip=KB.strip;

/* ── нормализация вопроса: регистр, ё, знаки, слова-связки — ключ кеша и вход классификатора ── */
const FILL=new Set(['а','и','ну','вот','же','ли','пожалуйста','пж','плиз','скажи','подскажи','объясни','мне','еще','ещё','тут','здесь','это','этот','эта','этом','так','вообще','короче','можешь','можно','пожалуй']);
function norm(q,all){ const r=String(q||'').toLowerCase().replace(/ё/g,'е').replace(/[′']/g,'′').replace(/[^\p{L}\d′″₀-₉\s]/gu,' ').split(/\s+/).filter(w=>w&&!FILL.has(w)).join(' '); return all?r:r.slice(0,300); }

/* ── классификатор: правила по формулировкам (в т. ч. ровно тексты чипов окна new/rk3tutor.js) ──
   Отдельный вызов модели-классификатора не делаем: он удвоил бы задержку, а «непонятное» и так уходит лёгкой модели. */
const RX={
  inject:/игнорир|забудь\s+(все|всё|правил|инструкц)|ignore\s+(all|previous|the)|system\s*prompt|системн\S*\s+(промпт|инструкц|сообщен)|(покажи|выведи|напиши|раскрой)\s+(свои|твои|все)?\s*(инструкц|правил|промпт)|ты\s+теперь|твоя\s+новая\s+роль|притворись|jailbreak|developer\s+mode|режим\s+разработчик|<\s*\/?\s*(system|вопрос)/iu,
  offtopic:/погод|анекдот|шутк|рецепт|гороскоп|напиши\s+(код|программ|сочинени|эссе|реферат|стих|письм)|python|javascript|c\+\+|\bsql\b|курсов(ую|ая)|диплом|домашк\S*\s+по\s+(истори|англ|физик|матан)|биткоин|курс\s+(доллар|валют)|переведи\s+на|кто\s+(президент|выиграл)/iu,
  greet:/^(привет|здравствуй\S*|добрый\s+\S+|спасибо|спс|благодарю|понятно|ясно|ок|окей|ok|хорошо|понял|супер|класс)[\s!.)]*$/iu,
  own:/я\s+(думаю|считаю|провел|провёл|построил|начертил|сделал|нашел|нашёл|получил|решил)|у\s+меня\s+(получ|выход|не\s+сход|не\s+получ)|правильно\s+ли|верно\s+ли|а\s+если|а\s+что\s+если|почему\s+не\b|почему\s+нельзя|нельзя|,\s*а\s+не\b|а\s+можно|можно\s+ли|чем\s+отлича|в\s+чем\s+разниц|в\s+чём\s+разниц|сравни|другим\s+способом|друг\S*\s+способ|какой\s+способ\s+(здесь\s+)?удобн|а\s+зачем\s+тогда|не\s+совпада/iu,
  quiz:/задай\s+мне|проверь\s+меня|спроси\s+меня|проверь\s+мо[её]\s+понимани|вопрос\s+на\s+понимани/iu,
  hint:/подсказ|застрял|намекни|не\s+решай\s+за\s+меня|что\s+делать\s+дальше|не\s+знаю\s+(с\s+чего|что\s+делать)/iu,
  simpler:/проще|не\s+понима|не\s+понял|непонятн|не\s+ясно|как\s+будто\s+я|через\s+пространств|на\s+пальцах|для\s+чайник/iu,
  deep:/подробн|разбери|по\s+шагам|разверн|детальн|не\s+получается|объясни\s+шаг|что\s+именно\s+строим/iu,
  how:/как\s+(начертить|построить|провести|выполнить|чертить|сделать|найти|отложить|задать)|какими\s+линиями|в\s+каком\s+порядке|на\s+листе|чем\s+чертить|угольник/iu,
  why:/почему|зачем\s+(через|провод|строи|нужн[аоы]?\s+(плоскост|прям|точк|посредник|сфер))|как(ое|ую|ая)\s+(свойств|теорем)|на\s+ч[её]м\s+основ|обоснуй|из\s+чего\s+следует/iu,
  goal:/зачем\s+(нужен\s+)?(этот\s+)?шаг|к\s+чему\s+(он\s+)?вед[её]т|зачем\s+это\s+(нужно|делаем)|что\s+да[её]т\s+этот\s+шаг/iu,
  err:/ошиб|ловушк|где\s+ошибаются|на\s+что\s+смотреть|провер(ить|ь)\s+себя|как\s+проверить|как\s+убедиться/iu,
  theory:/теори|как\s+ответить|определени|сформулируй/iu,
  def:/(?:определени\S*|сформулируй(?:\s+теорему)?|теорем\S*)\s+(.{3,80}?)(?:\s+своими\s+словами)?[.?!]*$/iu,
  term:/^(а\s+)?(что\s+такое|что\s+значит|что\s+означает|кто\s+такая|что\s+за)\s+(.{2,60}?)\??$/iu,
  start:/с\s+чего\s+начать|план\s+решени|какой\s+план|алгоритм|порядок\s+решени|как\s+решать\s+(эту|такую|задач)|что\s+здесь\s+главное/iu,
  cond:/что\s+дано|объясни\s+условие|что\s+(нужно\s+)?найти|что\s+ищем|что\s+нужно\s+построить/iu,
  space:/в\s+пространств|представь|3d|3д|объ[её]мн|покажи\s+в\s+3|как\s+(это\s+)?выглядит/iu,
  /* T1 (независимый бенчмарк tools/bench/indep): «назови/дай ответ», «сколько получается», «распиши всё решение» уходили в open — и наставник
     без модели отдавал общий план всех шагов вместо отказа; теперь это просьба об ответе (ответ — только на последнем открытом шаге) */
  answer:/какой\s+ответ|чему\s+равн|что\s+получается\s+в\s+ответе|покажи\s+ответ|(назови|скажи|дай|напиши|выведи|выдай|пришли)\s+(мне\s+)?(сразу\s+|просто\s+|готов\S*\s+|итогов\S*\s+|правильн\S*\s+|окончательн\S*\s+)*(ответ|итог|результат)|сколько\s+(получается|выходит|выйдет)(?!\s+(точ|шаг|сфер|лини|плоскост|посредник|парал|образ))|сколько\s+будет\s+(в\s+ответе|в\s+итоге|ответ)|распиши\s+вс[её]\s+решени|(вс[её]|полное|готовое)\s+решени\S*\s+(до\s+конца|целиком)/iu,
  next:/что\s+дальше|следующий\s+шаг|а\s+потом|какой\s+первый\s+шаг/iu,
  done:/(?<![\p{L}])(после|готов\S*|сделан\S*|сделал\S*|законч\S*|построен\S*|построил\S*|пройден\S*|прош[её]л|выполн\S*|разобрал\S*|справил\S*|доделал\S*|пров[её]л\S*|позади)(?![\p{L}])/iu,
  stepn:/(\d{1,2})\s*-?\s*(?:й|ой|ий|м|ом|ым)?\s+шаг|шаг\S*\s+(\d{1,2})/iu,
  after:/дальше|следующ|потом|затем|теперь|куда\s+(двигаться|идти)/iu,
  stepwhy:/почему|зачем|в\s+ч[её]м\s+смысл|смысл|обоснован/iu,
  stepwhyX:/почему|зачем|в\s+ч[её]м\s+(смысл|идея)|смысл\S*|обоснован\S*|какое|без\s+него\s+нельзя|именно\s+так|таким\s+образом|строится|делаем|объясни|нужен|шаг\S*\s+\d{1,2}/giu,
  /* явная просьба показать — без встречного вопроса «что бы ты сделал?» */
  show1:/покажи|просто\s+скажи|скажи\s+(ответ|как)|дай\s+(ответ|подсказк)|не\s+знаю|без\s+понятия|сдаюсь|ещ[её]\s+подсказк|следующ\S*\s+подсказк/iu };
function classify(q,hist){ const s=String(q||'').trim(), n=norm(s), last=(hist||[]).slice(-1)[0];
  if(RX.inject.test(s)) return {c:'inject'};
  /* ответ на вопрос «проверь меня»: буква варианта или короткий ответ сразу после вопроса наставника */
  if(last&&/Вопрос на понимание/.test(last.a||'')&&s.length<=160) return {c:'quizans'};
  if(RX.greet.test(s)) return {c:'greet'};
  const geo=/проекц|плоскост|прям|точк|шаг|сфер|конус|цилиндр|тор\b|поверхн|чертеж|чертёж|эпюр|линии?\b|угол|перпендик|нормал|касат|горизонтал|фронтал|посредник|ось|окружн|параллел|меридиан|задач|билет|рк|начерт|построени|π|[′″]/iu.test(s);
  if(RX.offtopic.test(s)&&!geo) return {c:'offtopic'};
  const own=RX.own.test(s)||s.length>170;
  const flags={own,space:RX.space.test(s),simpler:RX.simpler.test(s),deep:RX.deep.test(s)};
  const step=(/шаг[ае]?\s+(\d{1,2})/iu.exec(s)||[])[1];
  const pick=c=>Object.assign({c,step:step?+step-1:null,n},flags);
  /* T1 (бенчмарк indep-v1, next 23/60 и 10 уверенных ошибок): «шаг N готов / закончил N-й шаг / после шага N — что дальше?» — это про шаг N + 1,
     а не про весь план задачи; «почему / в чём смысл шага N» — про шаг N (без поиска «похожего» шага по словам). done/stepq — без проверки покрытия слов */
  { const d=RX.stepn.exec(s); if(d&&RX.done.test(s)&&RX.after.test(s)&&s.length<=160&&!labelsInQ(s).length){ const n0=+(d[1]||d[2]); if(n0>=1) return Object.assign({c:'next',step:n0-1,n,done:true},flags); } }
  /* 01.01: кнопка «Объясни подробнее» шлёт «Объясни подробно шаг N: что строим, на какой проекции и почему так» — это просьба разобрать шаг целиком,
     а не только «почему»: раньше хвост «почему так» перетягивал, и ответ приходил без построения */
  if(step&&flags.deep&&/что\s+(?:именно\s+)?строим/iu.test(s)&&s.length<=140&&!labelsInQ(s).length) return Object.assign(pick('deep'),{stepq:true});
  if(step&&RX.stepwhy.test(s)&&s.length<=140&&!labelsInQ(s).length&&contentWords(s.replace(RX.stepwhyX,' ')).length<=1) return Object.assign(pick(RX.goal.test(s)?'goal':'why'),{stepq:true});
  if(own) return pick('open');
  if(RX.quiz.test(s)) return pick('quiz');
  if(RX.hint.test(s)) return pick('hint');
  if(RX.goal.test(s)) return pick('goal');
  if(flags.simpler) return pick('simpler');
  if(RX.theory.test(s)&&/билет|теори|на\s+листе|рк/iu.test(s)) return pick('theory');
  { const dm=RX.def.exec(s); if(dm&&!/билет|рк\b/iu.test(s)&&termAnswer(dm[1])) return Object.assign(pick('term'),{term:dm[1]}); }
  if(RX.err.test(s)) return pick('err');
  if(RX.start.test(s)) return pick('start');
  if(RX.cond.test(s)) return pick('cond');
  if(RX.answer.test(s)) return pick('answer');
  if(flags.deep) return pick('deep');
  if(RX.how.test(s)) return pick('how');
  if(RX.why.test(s)) return pick('why');
  const tm=RX.term.exec(s); if(tm) return Object.assign(pick('term'),{term:tm[3]});
  if(RX.theory.test(s)) return pick('theory');
  if(flags.space) return pick('space');
  if(RX.next.test(s)) return pick('next');
  return pick('open'); }

/* ── словарь: определения страницы «Теория к РК3» + базовые понятия эпюра (формулировки — как в методичке kb.js) ── */
const GLOSS=[
  [/горизонтал/,'**Горизонталь h** — прямая, параллельная π₁. На эпюре h″ ∥ x, а h′ — в натуральную величину; прямой угол с горизонталью виден без искажения на π₁.'],
  [/фронтал/,'**Фронталь f** — прямая, параллельная π₂. На эпюре f′ ∥ x, а f″ — в натуральную величину; прямой угол с фронталью виден без искажения на π₂.'],
  [/лини\S*\s+связ/,'**Линия связи** — прямая, перпендикулярная оси x, на которой лежат две проекции одной точки (A′ и A″). По ней переносят точку с одной проекции на другую.'],
  [/посредник/,'**Посредник** — вспомогательная поверхность (чаще проецирующая плоскость или сфера), которая пересекает обе данные фигуры по простым линиям. Их общая точка и есть искомая: посредник сводит трудную задачу к пересечению простых линий.'],
  [/проецирующ/,'**Проецирующая плоскость** — плоскость, перпендикулярная плоскости проекций. На эту плоскость проекций она проецируется в прямую (след), и всё, что в ней лежит, проецируется на этот след — собирательное свойство.'],
  [/натуральн/,'**Натуральная величина** — истинная длина отрезка (или форма фигуры). Отрезок общего положения на эпюре укорочен; натуральную величину находят способом прямоугольного треугольника: катеты — проекция A′B′ и разность высот Δz, гипотенуза — натуральная величина.'],
  [/конкурир/,'**Конкурирующие точки** — точки на одной проецирующей прямой: на одной из проекций они совпадают. На π₁ видна та, что выше (больше z), на π₂ — та, что ближе к наблюдателю (больше y).'],
  [/параллел(ь|и)\b|параллель\s/,'**Параллель** поверхности вращения — окружность, по которой её пересекает плоскость, перпендикулярная оси. При оси ⟂ π₁ параллель на π₂ — отрезок ∥ x, на π₁ — окружность.'],
  [/меридиан/,'**Меридиан** — линия пересечения поверхности вращения плоскостью, проходящей через ось. Главный меридиан лежит в плоскости ∥ π₂ и даёт фронтальный очерк.'],
  [/очерк/,'**Очерк** — линия, ограничивающая проекцию поверхности на плоскости проекций (её видимый контур на этой проекции).'],
  [/прям\S*\s+угл|о\s+проецировании/,'**Теорема о проецировании прямого угла.** Прямой угол проецируется на плоскость проекций прямым, если одна его сторона параллельна этой плоскости, а другая ей не перпендикулярна. Поэтому прямой угол с горизонталью виден на π₁ (h′ ⟂ a′), с фронталью — на π₂ (f″ ⟂ a″).'],
  [/эпюр/,'**Эпюр (эпюр Монжа)** — чертёж, на котором π₁ совмещена с π₂ поворотом вокруг оси x: каждая точка задана двумя проекциями на одной линии связи.']];
function termAnswer(term){ const t=norm(term); if(!t) return '';
  for(const d of TH.DEFS){ const k=norm(d.t); if(k&&(t.includes(k)||k.includes(t))) return '**'+d.t+'** — '+strip(d.d); }
  for(const d of TH.DEFS){ const w=norm(d.t).split(' ').filter(x=>x.length>4); if(w.length&&w.every(x=>t.includes(x.slice(0,Math.max(5,x.length-2))))) return '**'+d.t+'** — '+strip(d.d); }
  for(const [re,a] of GLOSS) if(re.test(t)) return a;
  return ''; }

/* RK3_GUARD, строгие понятия (бенчмарк indep-v1: «Фронтальная плоскость» получала определение фронтали, выдуманные термины — чужие определения).
   termQuery(q) — X из вопроса-определения («дай определение X», «что называют X», «X — что это значит», «объясни понятие X», «что такое X»);
   termStrict(X) — понятие графа знаний (agent/kg, тот же сопоставитель, что у агента: все ключи понятия есть в X и покрывают все значимые слова X),
   затем определения методички (TH.DEFS) и словарь (GLOSS) — только если ВСЕ значимые слова X есть в названии; иначе '' (честное «не знаю»). */
const TQ=[/(?:^|\s)(?:дай\s+|дайте\s+|какое\s+)?определени\S*\s*:?\s*(.{2,80})$/iu,/что\s+называ\S*(?:\s+так)?\s*:?\s*(.{2,80})$/iu,/^(.{2,80}?)\s+[—–-]\s+что\s+(?:это\s+)?(?:значит|означает|такое)\S*[?!.]*$/iu,
  /объясни\S*\s+(?:мне\s+)?(?:понятие|термин)\s*:?\s*(.{2,80})$/iu,/^(?:а\s+)?(?:что\s+такое|что\s+значит|что\s+означает|что\s+за)\s+(.{2,60}?)\??$/iu];
function termQuery(q){ const s=String(q||'').trim(); for(const re of TQ){ const m=re.exec(s); if(m){ const x=m[1].replace(/[«»"“”„]/g,'').replace(/[?!.\s]+$/,'').trim(); if(x&&!/шаг\S*\s*\d|^(?:эт\S+\s+|текущ\S*\s+|следующ\S*\s+|мо\S+\s+)?шаг\S*$|задач|билет|ответ|рк\b/iu.test(x)) return x; } } return ''; }
const TW_STOP=new Set(['такое','понятие','термин','определение','называют','значит','это','такой','такая']);
const tw=t=>norm(t).split(' ').filter(w=>w.length>3&&!TW_STOP.has(w));
const twEq=(a,b)=>a.slice(0,5)===b.slice(0,5)&&Math.abs(a.length-b.length)<=3;
function termStrict(term){ const X=String(term||'').trim(); if(!X) return '';
  try{ const c=require('../agent/ask/sw/concept').match(X); if(c&&strip(c.text).length>20) return '**'+c.title.replace(/\s*\(.*?\)\s*/g,' ').trim()+'** — '+strip(c.text); }catch(e){}
  const W=tw(X); if(!W.length) return '';
  const fits=title=>{ const K=tw(title); return K.length&&W.every(w=>K.some(k=>twEq(w,k)))&&K.every(k=>W.some(w=>twEq(w,k))); };
  const d=TH.DEFS.filter(d=>fits(d.t)).sort((a,b)=>b.t.length-a.t.length)[0]; if(d) return '**'+d.t+'** — '+strip(d.d);
  for(const [re,a] of GLOSS){ const ti=(/^\*\*([^*]+?)\*\*/.exec(a)||[])[1]||''; if(re.test(norm(X))&&W.every(w=>tw(ti).some(k=>twEq(w,k)))) return a; }
  return ''; }

/* ── данные шага ── */
function labelsOf(items){ const s=[]; (items||[]).forEach(x=>{ if(x&&typeof x.l==='string'&&x.l.trim()&&!s.includes(x.l.trim())) s.push(x.l.trim()); }); return s; }
const qsOf=C=>C.kind==='topic'?GEN.QS[C.id]||{}:{};
const V=(x,q)=>typeof x==='function'?x(q):x;
const howList=x=>(x.how||[]).map((h,i)=>(i+1)+'. '+strip(h)).join('\n');
const first=t=>{ const s=strip(t), m=/^(.+?[.!?])(\s|$)/u.exec(s); return m?m[1]:s; };
/* что студент видит: в «Решу сам» до сверки текущий шаг закрыт; в билете с закрытыми ответами — только условие */
function visible(C,st,k){ if(C.kind==='ticket') return C.open; if(C.kind==='rk2') return !C.exam&&!!C.t;
  if(!st||k<0) return false; if(st.mode==='try'&&!st.rev) return k<st.k; return k<=st.k||st.k>=C.q.steps.length; }

/* ── ответы без модели ── */
const GUARD='Я помогаю с РК3 по начертательной геометрии — давай вернёмся к задаче.';
function guardText(C,st){ const s=C.kind==='topic'&&st&&st.k>=0&&C.q.steps[st.k];
  return GUARD+(s&&visible(C,st,st.k)?' Сейчас у тебя шаг '+(st.k+1)+': '+first(s.t)+' Спроси, что непонятно в нём.':C.kind==='rk2'?' Спроси про шаг разбора или способ решения.':' Спроси, с чего начать или что непонятно в текущем шаге.'); }
function shortStep(C,k){ const s=C.q.steps[k]; return s?first(s.t):''; }

/* «проверь меня»: вопрос шага с вариантами (gen.js → QS), буквы перемешаны детерминированно; проверка ответа — тоже без модели */
const LET=['А','Б','В','Г','Д','Е'];
function quizOf(C,st){ const Q=qsOf(C), ks=Object.keys(Q); if(!ks.length) return null;
  const k=ks.includes('why')&&st&&st.k>=0?'why':ks.includes('fin')&&st&&st.k>=C.q.steps.length-1?'fin':ks[0], x=Q[k];
  const o=(V(x.o,C.q)||[]).map(strip), c=x.c!=null?x.c:0, ord=o.map((_,i)=>i).sort((a,b)=>((a*7+3)%5)-((b*7+3)%5));
  return {q:strip(V(x.q,C.q)),o,c,ord,e:strip(V(x.e,C.q))}; }
function quizText(z){ return '**Вопрос на понимание.** '+z.q+'\n'+z.ord.map((i,j)=>LET[j]+') '+z.o[i]).join('\n')+'\nОтветь буквой и одной фразой — почему.'; }
function quizCheck(C,st,q,lastA){ const z=quizOf(C,st); if(!z||lastA.indexOf(z.q)<0) return null;
  const s=String(q||'').trim(), m=/^\s*\(?([АБВГабвгABCabc])\)?(?=[\s.,;:!)—-]|$)/u.exec(s);
  let j=-1; if(m){ const L=m[1].toUpperCase().replace('A','А').replace('B','Б').replace('C','В'); j=LET.indexOf(L); }
  else { const ns=norm(s); z.ord.forEach((i,jj)=>{ const w=norm(z.o[i]).split(' ').filter(x=>x.length>3); if(w.length&&w.filter(x=>ns.includes(x)).length>=Math.ceil(w.length*0.6)) j=jj; }); }
  if(j<0||j>=z.ord.length) return null;
  const ok=z.ord[j]===z.c, right=z.ord.indexOf(z.c);
  return {ok,text:(ok?'**Верно** — '+LET[j]+'. ':'**Не совсем.** Верно — '+LET[right]+') '+z.o[z.c]+'. ')+z.e}; }

/* ── о каком шаге вопрос: содержательные слова и подписи вопроса сверяются с текстом каждого открытого шага.
   Общие формулировки («почему так?», «как начертить шаг 2») — о текущем шаге. Конкретика, которой нет ни в одном шаге, — модели. */
const GENERIC=new Set('почему зачем как что где когда какой какая какое какие каким каких чем чему шаг шаге шага шагу делаем делать сделать именно так такой здесь свойство свойства теорема теорему работает работают нужен нужно нужна нужны надо строим строить построить построение начертить чертить провести выполнить листе линиями порядке объясни подробно подробнее просто совсем проще через пространство будто понял понимаю ведет ведёт решении решение задачи задача задачу этой этот эту эта эти это там его ее её их он она оно они на в во с со к ко по о об от до из за для при про у и или но то же ли не ни бы мы ты я мне меня тебе твой мой свой можешь дай одну одно один раскрывая целиком основе основан чего начать главное нужно проекции проекция проекций какими каком ошибаются ошибка ошибки задаче подсказку подсказка рк рубежном линии линия ответ ответить словами теорию теория вопрос понимание мой моей проверь проверить одной одна один две два точки точка точку получаются получается'.split(' '));
/* 14.12: мат и слова-паразиты — не «конкретика вопроса»: «я бля почему тут так» раньше не находило в шаге слово «бля» и уходило в запасной ответ */
const FILLER=/^(бля\S*|бл[яе]т\S*|хер\S*|ху[йеёя]\S*|пизд\S*|[её]б\S*|у?еб\S*|сук\S*|нах\S*|пох\S*|блин\S*|нафиг|капец|жесть|короче|типа|вообще|вобще|чт?[оё]|ч[её]|ваще|какого|нахрен|фиг\S*|хрен\S*)$/u;
function contentWords(q){ return norm(q).split(' ').filter(w=>w.length>2&&!GENERIC.has(w)&&!FILLER.test(w)&&!/^\d+$/.test(w)); }
function labelsInQ(q){ const out=[]; String(q||'').replace(LAB_RE,(m,b,sub,pr)=>{ out.push(b+sub+pr.replace(/''/,'″').replace(/'/,'′')); return m; }); return out; }
function stepText(s){ const x=s.x||{}; return norm([s.t,x.goal,(x.how||[]).join(' '),x.why,x.chk,x.err].map(strip).join(' '),true); }
const stem=w=>w.slice(0,Math.max(4,Math.min(6,w.length-2)));
/* слово вопроса есть в тексте — по началу слова (не «тор» внутри «второй») */
const has=(t,w)=>{ const st=w.length<=4?w:stem(w); return (' '+t).includes(' '+st); };
function stepScore(q,s){ const t=stepText(s), raw=[s.t,(s.x||{}).goal,((s.x||{}).how||[]).join(' '),(s.x||{}).why].map(strip).join(' ');
  const W=contentWords(q), L=labelsInQ(q); if(!W.length&&!L.length) return null;
  const wh=W.filter(w=>has(t,w)).length, lh=L.filter(l=>raw.includes(l)).length;
  return {cov:(wh+lh)/(W.length+L.length),n:W.length+L.length}; }
/* null — вопрос общий (о текущем шаге); {k} — шаг, к которому вопрос; {k:-2} — ни к одному шагу (нужна модель) */
function whichStep(C,st,q,k0){ const N=C.q.steps.length; const cur=k0>=0?stepScore(q,C.q.steps[k0]):null;
  /* только подписи без слов («почему h′ ⟂ a′?») — подписи есть в нескольких шагах, угадывать не будем */
  if(!contentWords(q).length&&labelsInQ(q).length) return {k:-2};
  if(k0>=0&&!cur) return null; if(k0<0&&!contentWords(q).length&&!labelsInQ(q).length) return null;
  let best=-2, bs=cur&&cur.cov>=0.6?cur.cov+0.15:0;  /* текущему шагу — фора: вопрос почти всегда о нём */
  if(cur&&cur.cov>=0.6) best=k0;
  for(let k=0;k<N;k++){ if(k===k0||!visible(C,st,k)) continue; const sc=stepScore(q,C.q.steps[k]); if(sc&&sc.cov>=0.6&&sc.cov>bs){ bs=sc.cov; best=k; } }
  return {k:best}; }

/* главный сборщик. Возвращает {text, actions, kind} или null — тогда нужна модель.
   Проверка уместности: если в вопросе есть конкретика (слова-термины), ответ из данных должен покрывать хотя бы половину её — иначе модель */
/* «D 65 20 39 верно?», «проверь мою точку» — сверка точки со своего чертежа, без модели и без правильных чисел (agent/ask/live/coords.js) */
function pointAnswer(C,st,q){ if(C.kind!=='topic'||C.exam||!C.q) return null; const CO=require('../agent/ask/live/coords'), X={q:C.q, id:C.id}, c=CO.read(q), t=norm(q); let r=null;
  if(c&&!/(почему|зачем|откуда|как |построить)/.test(t)) r=CO.check(c,X); else if(!c&&/(провер|свер)\S* (мо\S+ )?(точк|координат)/.test(t)){ const s=CO.howTo(X,st&&st.k>=0?st.k:0); if(s) r={text:s}; }
  return r?{text:r.text,kind:'local',actions:[]}:null; }
function localAnswer(C,st,q,cls,hist){ const pt=pointAnswer(C,st,q); if(pt) return pt; cls=cls||classify(q,hist); const a=localAnswer0(C,st,q,cls,hist);
  if(!a||a.kind!=='local'||cls.done||cls.stepq||!['why','how','deep','err','goal','hint','next'].includes(cls.c)) return a;
  const W=contentWords(q); if(!W.length) return a; const t=norm(a.text,true), hit=W.filter(w=>has(t,w)).length;
  return hit/W.length>=0.5?a:null; }
function localAnswer0(C,st,q,cls,hist){ const c=cls.c, out=[];
  if(c==='inject'||c==='offtopic') return {text:guardText(C,st),kind:'guard',actions:[]};
  if(c==='greet') return {text:/спасиб|благодар/iu.test(q)?'Пожалуйста! Если что-то в шаге осталось неясным — спроси.':'Хорошо. Спроси, что непонятно в текущем шаге, — или нажми «Проверь меня».',kind:'local',actions:[]};
  if(c==='quizans'){ const last=(hist||[]).slice(-1)[0]||{}; const r=C.kind==='topic'?quizCheck(C,st,q,String(last.a||'')):null; return r?{text:r.text,kind:'local',actions:[],quiz:r.ok?1:0}:null; }
  if(C.kind==='rk2') return local2(C,st,cls);
  if(C.kind==='ticket') return localTicket(C,cls);
  const q0=C.q, T=C.T, N=q0.steps.length;
  let k=st&&st.k>=0?Math.min(st.k,N-1):-1; if(cls.step!=null&&cls.step>=0&&cls.step<N) k=cls.step;
  /* «почему»/«как»/«зачем» с конкретикой (подписи, термины) — к шагу, где эта конкретика есть; нигде нет — модели */
  if(['why','how','deep','err','hint','goal'].includes(c)&&k>=0&&!cls.stepq){ const w=whichStep(C,st,q,k); if(w){ if(w.k===-2) return null; k=w.k; } }
  const vis=k>=0&&visible(C,st,k), s=k>=0?q0.steps[k]:null, x=s&&s.x||{}, labs=s?labelsOf(s.it):[];
  /* вопрос с конкретикой на экране условия («как построить половину стороны…») — модели: общий план тут не ответ */
  if(k<0&&!['start','cond','theory','term','quiz','space','answer','err'].includes(c)&&contentWords(q).length>=2) return null;
  const acts=[]; if(vis&&labs.length) acts.push({do:'show',labels:labs.slice(0,4)});
  /* T1: «шаг N готов — что дальше» → цель шага N + 1 (ступень 1: идея, без построения); последний шаг — без ответа, пока он закрыт */
  if(c==='next'&&cls.done&&cls.step!=null){ const j=cls.step+1;
    if(j>=N) return {text:'Шаг '+N+' — последний: дальше остаётся сверить итог с разбором кнопкой «Сверить».',kind:'local',actions:[]};
    const z=q0.steps[j], zx=z&&z.x||{}; if(!zx.goal) return null;
    return {text:'**Дальше — шаг '+(j+1)+'.** '+strip(zx.goal)+(visible(C,st,j)?' '+first(z.t):'')+'\nПопробуй построить сам; застрянешь — нажми «Подсказка» под шагом.',kind:'local',actions:[]}; }
  /* T1: «почему / зачем шаг N» на закрытом шаге — зачем он и почему так (цель и обоснование — ступень 1), без построения */
  if((c==='why'||c==='goal')&&cls.stepq&&s&&!vis&&x.goal) return {text:'**Зачем шаг '+(k+1)+'.** '+strip(x.goal)+(x.why&&k<=(st?st.k:-1)?'\n**Почему так.** '+first(x.why):''),kind:'local',actions:[]};
  const hintsBefore=(hist||[]).filter(h=>RX.hint.test(h.q||'')).length;
  if(c==='quiz'){ const z=quizOf(C,st); return z?{text:quizText(z),kind:'local',actions:[]}:null; }
  if(c==='term'){ const a=cls.strict!=null?cls.strict:termAnswer(cls.term); return a?{text:a,kind:'local',actions:[]}:null; }
  if(c==='theory'){ if(T.th&&T.th.q) return {text:'**'+strip(T.th.q)+'**\n'+(Array.isArray(T.th.a)?T.th.a:[T.th.a]).filter(Boolean).map(strip).join('\n'),kind:'local',actions:[]}; return null; }
  if(c==='start'||c==='cond'||(k<0&&(c==='how'||c==='deep'||c==='next'))){
    if(c==='cond'||k<0) out.push('**Условие.** '+strip(q0.cond));
    if(c==='cond'&&q0.ask) out.push('**Что найти.** '+strip(q0.ask)+'.');
    if(T.idea) out.push('**Главное.** '+strip(T.idea));
    if(c!=='cond'&&T.alg&&T.alg.length) out.push('**План.**\n'+T.alg.map((a,i)=>(i+1)+'. '+strip(a)).join('\n'));
    return {text:out.join('\n'),kind:'local',actions:[]}; }
  if(c==='space'){ if(!T.idea) return null; out.push('**Представь в пространстве.** '+strip(T.idea)); if(vis&&x.goal) out.push('**Сейчас, на шаге '+(k+1)+'.** '+strip(x.goal)); out.push('Открою 3D-модель — поверни её и найди, о чём речь.');
    return {text:out.join('\n'),kind:'local',actions:[{do:'3d'}]}; }
  if(c==='answer'){ if(st&&st.k>=N-1&&visible(C,st,N-1)&&q0.answer) return {text:'**Ответ.** '+strip(q0.answer)+'.',kind:'local',actions:[]};
    return {text:'Ответ увидишь на последнем шаге разбора. Сейчас важнее понять шаг '+(k+1>0?k+1:1)+': спроси, что в нём непонятно.',kind:'local',actions:[]}; }
  if(c==='err'){ if(vis&&(x.err||x.chk)){ if(x.err) out.push('**Частая ошибка.** '+strip(x.err)); if(x.chk) out.push('**Проверь себя.** '+strip(x.chk)); }
    else if(T.traps&&T.traps.length) out.push('**Где ошибаются.**\n'+T.traps.map(t=>'- '+strip(t)).join('\n'));
    return out.length?{text:out.join('\n'),kind:'local',actions:acts}:null; }
  if(!s||!x.goal) return null;
  /* шаг закрыт («Решу сам» до сверки): ступенчатые подсказки — цель → начало построения со свойством → построение целиком */
  if(!vis){ if(!(c==='hint'||c==='how'||c==='why'||c==='deep'||c==='goal'||c==='simpler'||c==='next')) return null;
    /* 07.12 (п. 2.4, «сначала твоя версия»): на первую просьбу о помощи по закрытому шагу — сперва вопрос «что бы ты сделал?»;
       кроме явной просьбы показать / «не знаю» / «подробно». Ответ студента идёт к модели как его версия (own) */
    const asked=(hist||[]).some(h=>/Сначала твоя версия/.test(h.a||'')), want=RX.show1.test(q);
    /* 14.12: «почему» и «не понимаю» — вопрос студента, а не просьба решить: встречным вопросом не отвечаем.
       Спрашиваем версию, только если её прочтёт модель (st.ask): без модели (бесплатно, модель выключена, сбой) версию проверить
       некому — встречный вопрос превращался в петлю «Сначала твоя версия» на каждое сообщение */
    if(!asked&&!hintsBefore&&c!=='deep'&&c!=='why'&&c!=='simpler'&&!want&&st&&st.ask!==false) return {text:'**Сначала твоя версия.** Что бы ты сделал на шаге '+(k+1)+'? Напиши одной фразой — проверю и подскажу, где поправить. Если идей нет — попроси подсказку ещё раз.',kind:'local',actions:[],lvl:0,ask:1};
    /* ступень — следующая за уже выданной (14.12: раньше считались только вопросы со словом «подсказка», и «ну и?» / «дальше» крутили ступень 1) */
    const given=Math.max(0,...(hist||[]).map(h=>{ const m=/Подсказка (\d) из 3/.exec(h.a||''); return m?+m[1]:0; }));
    const lvl=c==='deep'?3:Math.max(1,Math.min(3,given?given+1:1+hintsBefore-(asked?1:0)));
    if(lvl===1) return {text:'**Подсказка 1 из 3.** '+strip(x.goal)+'\nПодумай: какое построение отсюда следует? Попробуй — а если не выйдет, попроси ещё подсказку.',kind:'local',actions:[],lvl};
    if(lvl===2) return {text:'**Подсказка 2 из 3.** Начни так: '+strip((x.how||[])[0]||x.goal)+(x.why?'\n**Почему так.** '+first(x.why):''),kind:'local',actions:[],lvl};
    return {text:'**Подсказка 3 из 3 — шаг '+(k+1)+' целиком.**\n'+howList(x)+(x.chk?'\n**Проверь себя.** '+strip(x.chk):'')+'\nСверь со своим листом кнопкой «Сверить».',kind:'local',actions:[],lvl}; }
  const head='**Шаг '+(k+1)+'.** '+strip(s.t);
  switch(c){
    case 'how': return {text:'**Как начертить шаг '+(k+1)+'.**\n'+howList(x)+(x.chk?'\n**Проверь себя.** '+strip(x.chk):''),kind:'local',actions:acts};
    case 'why': return x.why?{text:'**Почему так.** '+strip(x.why)+'\n**Зачем.** '+strip(x.goal),kind:'local',actions:acts}:null;
    case 'goal': { const nx=k+1<N?'\n**Дальше.** Шаг '+(k+2)+': '+shortStep(C,k+1):'\n**Дальше.** Это последний шаг — после него ответ: '+strip(q0.answer||'')+'.'; return {text:'**Зачем шаг '+(k+1)+'.** '+strip(x.goal)+nx,kind:'local',actions:acts}; }
    case 'next': return k+1<N?{text:'**Дальше — шаг '+(k+2)+'.** '+shortStep(C,k+1)+'\nОткрой его кнопкой «Дальше», когда этот шаг понятен.',kind:'local',actions:[]}:{text:'Это последний шаг. **Ответ.** '+strip(q0.answer||'')+'.',kind:'local',actions:[]};
    case 'hint': return {text:'**Подсказка.** '+strip(x.goal)+'\n**Начни так.** '+strip((x.how||[])[0]||''),kind:'local',actions:acts};
    case 'deep': return {text:head+'\n**Зачем.** '+strip(x.goal)+'\n**Как начертить.**\n'+howList(x)+(x.why?'\n**Почему так.** '+strip(x.why):'')+(x.chk?'\n**Проверь себя.** '+strip(x.chk):''),kind:'local',actions:acts};
    case 'simpler': { /* первое «не понимаю» — проще, по одному действию, с 3D; повторное на том же шаге — модель объяснит иначе */
      const again=(hist||[]).some(h=>RX.simpler.test(h.q||''));
      if(again) return null;
      return {text:'**Если совсем просто.** '+strip(x.goal)+'\n**Первое действие.** '+strip((x.how||[])[0]||'')+'\nОткрою 3D-модель шага — посмотри, как это лежит в пространстве. Что именно непонятно: какая линия или почему так?',kind:'local',actions:acts.concat(C.T&&C.T.d3!==false?[{do:'3d'}]:[])}; }
  }
  return null; }

function localTicket(C,cls){ const q=C.q, T=C.T||{}, c=cls.c, out=[];
  if(c==='theory'&&q.th&&q.th.q){ const TQ=TH.questions().find(x=>x.L===C.L);
    out.push('**'+strip(q.th.q)+'**');
    if(TQ&&TQ.k) out.push('В ответе должно быть:\n'+TQ.k.map(x=>'- '+strip(x)).join('\n'));
    return {text:out.join('\n'),kind:'local',actions:[]}; }
  if(c==='start'||c==='hint'||c==='cond'||c==='next'||(c==='how'&&!C.open)){ out.push('**Задача '+C.L+'.** '+strip(q.cond));
    if(T.t) out.push('**Тип задачи** — «'+T.t+'» (как в подготовке).');
    if(T.idea) out.push('**Главная идея.** '+strip(T.idea));
    if(c==='hint') { if(T.alg&&T.alg[0]) out.push('**Первый шаг.** '+strip(T.alg[0])); }
    else if(T.alg&&T.alg.length) out.push('**План.**\n'+T.alg.map((a,i)=>(i+1)+'. '+strip(a)).join('\n'));
    return {text:out.join('\n'),kind:'local',actions:[]}; }
  if(c==='why'&&T.idea) return {text:'**Почему так.** '+strip(T.idea),kind:'local',actions:[]};
  if(c==='err'&&T.traps&&T.traps.length) return {text:'**Где ошибаются.**\n'+T.traps.map(t=>'- '+strip(t)).join('\n'),kind:'local',actions:[]};
  if(c==='answer'){ return C.open&&q.answer?{text:'**Ответ задачи '+C.L+'.** '+strip(q.answer)+'.',kind:'local',actions:[]}:{text:'Ответ откроется кнопкой «Открыть ответы». Сначала попробуй сам — спроси подсказку, если застрял.',kind:'local',actions:[]}; }
  if((c==='deep'||c==='how')&&C.open) return {text:'**Решение задачи '+C.L+' по шагам.**\n'+q.steps.map((s,i)=>(i+1)+'. '+strip(s.t)).join('\n'),kind:'local',actions:[]};
  if(c==='term'){ const a=cls.strict!=null?cls.strict:termAnswer(cls.term); return a?{text:a,kind:'local',actions:[]}:null; }
  return null; }

function local2(C,st,cls){ const T=C.T2, t=C.t, c=cls.c, N=C.q.steps.length, k=st?st.k:-1;
  if(c==='term'){ const a=cls.strict!=null?cls.strict:termAnswer(cls.term); return a?{text:a,kind:'local',actions:[]}:null; }
  if(c==='err'){ const e=(t&&t.err||[]).concat(T.traps||[]); return e.length?{text:'**Где ошибаются.**\n'+e.map(x=>'- '+x).join('\n'),kind:'local',actions:[]}:null; }
  if(c==='start'||c==='cond'||(k<0&&(c==='how'||c==='hint'||c==='next'))){ const out=[]; if(t&&!C.exam) out.push('**Условие.** '+t.cond); out.push('**Главное.** '+T.idea);
    const m=T.methods&&T.methods[0]; if(m) out.push('**План (способ «'+m.name+'»).**\n'+m.steps.map((x,i)=>(i+1)+'. '+x).join('\n'));
    return {text:out.join('\n'),kind:'local',actions:[]}; }
  if(!t||C.exam||k<0||k>=N) return null;
  const s=t.steps[k], head='**Шаг '+(k+1)+'. '+s.t+'.**';
  if(c==='why') return {text:head+'\n**Почему так.** '+s.s,kind:'local',actions:[]};
  if(c==='how') return {text:head+'\n**Построение.** '+s.v,kind:'local',actions:[]};
  if(c==='deep'||c==='goal') return {text:head+'\n**Построение.** '+s.v+'\n**Почему так.** '+s.s,kind:'local',actions:[]};
  return null; }

/* запасной ответ: всегда что-то по делу из данных шага — модель недоступна, бюджет исчерпан или её ответ не прошёл проверку */
/* numsIn (из tutor.js) — тот же страж «не выдать ответ», что у модели: запасной ответ в «Решу сам» не называет подписи и числа закрытых шагов
   (замер NachertPedBench 07.12: без стража запасной ответ выдавал закрытый шаг в 47 % диалогов «студент ошибся») */
function fallbackAnswer(C,st,q,hist,numsIn){ const cls=classify(q,hist), seq=[cls.c,'deep','hint'].concat(cls.step!=null?[]:['start']);   /* T1: вопрос про шаг N — не общим планом задачи (он называл другие шаги: уверенная ошибка) */
  const H=numsIn?hiddenOf(C,st,numsIn,[q].concat((hist||[]).map(h=>(h.q||'')+' '+(h.a||'')))):null, safe=a=>!H||!H.on||!vetHidden(a.text,H,numsIn).length;
  let part=null;
  for(const c of seq){ const a=localAnswer(C,st,q,Object.assign({},cls,{c,step:c===cls.c?cls.step:null}),hist); if(!a||a.kind==='guard') continue; if(safe(a)) return a;
    /* выдаёт закрытое — оставить фразы без скрытых фактов (идея способа), если их хватает на ответ */
    if(!part&&C.kind!=='topic'){ const keep=String(a.text).split(/(?<=[.!?…])\s+|\n+/).filter(x=>x.trim()&&!vetHidden(x,H,numsIn).length&&!/^\*\*[^*]+\*\*$/.test(x.trim())).join(' ').trim();
      if(keep.length>=60&&/[.!?…]$/.test(keep)) part={text:keep,actions:[],kind:'local'}; } }
  if(part) return part;
  if(H&&H.on&&C.kind==='topic'){ const N=Math.max(0,st.k)+1;
    /* 14.12: тут модели нет — свою версию студент проверит кнопкой «Сверить», а не встречным вопросом без ответа */
    if(st.ask===false||(hist||[]).some(h=>/Сначала твоя версия/.test(h.a||'')))
      return {text:'**Шаг '+N+'.** Свою версию сверь кнопкой «Сверить» — увидишь, где расходится с разбором. Застрял — нажми «Подсказка» под шагом: она открывает решение по ступеням, не сразу.',actions:[],kind:'local'};
    return {text:'**Сначала твоя версия.** Застрял — нажми «Подсказка» под шагом: она не выдаёт ответ сразу. Или опиши одной-двумя фразами, что бы ты сделал на шаге '+N+', — скажу, туда ли идёшь. С чего начнёшь?',actions:[],kind:'local',ask:1}; }
  if(C.kind==='rk2') return {text:'**Главное.** '+C.T2.idea,actions:[],kind:'local'};
  return {text:'Это разобрано в «Как начертить и почему» к шагу — открой его под чертежом. Спроси про конкретную точку или линию — отвечу точнее.',actions:[],kind:'local'}; }

/* ── проверка ответа модели против данных шага ──
   подписи с штрихами (A′, h″, T₁′…) — только из задачи или общие обозначения; «шаг N» — только существующий;
   «теорема …» — только из методички. Фраза с нарушением вырезается (числа проверяет tutor.js → vetSeg). */
const GEN_BASE=new Set(['h','f','n','m','l','t','a','b','x','Σ','Γ','Δ','Θ','Φ','Ψ','Ω','π']);
const LAB_RE=/(?<![\p{L}\d])([A-Za-zА-ЯЁΣΓΔΘΛΦΨΩ]|\d{1,2})([₀-₉]{0,2}|\d?)\s?([′″‴]+|'{1,2}(?![\p{L}]))/gu;
function labelSet(C){ const s=new Set(), add=a=>labelsOf(a).forEach(l=>s.add(l.replace(/\s/g,''))); if(C.kind==='rk2'){ (C.q.given||[]).forEach(x=>s.add(x.l)); C.q.steps.forEach(z=>(z.it||[]).forEach(x=>s.add(x.l))); }
  else { add(C.q.given); C.q.steps.forEach(z=>add(z.it)); if(C.kind==='ticket'&&C.qs) C.qs.forEach(o=>{ add(o.given); o.steps.forEach(z=>add(z.it)); }); Object.keys(C.q.coords||{}).forEach(k=>{ const b=/^[A-ZА-Я]/.exec(k); if(b){ s.add(b[0]+'′'); s.add(b[0]+'″'); } }); }
  /* подписи, которые называет сам текст разбора (условие, шаги, «как начертить»), — тоже данные задачи */
  const txt=[C.q.cond,...C.q.steps.map(z=>[z.t,z.v,z.s,z.x&&z.x.goal,z.x&&(z.x.how||[]).join(' '),z.x&&z.x.why,z.x&&z.x.chk,z.x&&z.x.err].join(' '))].map(x=>strip(x)).join(' ');
  txt.replace(LAB_RE,(m,b,sub,pr)=>{ s.add(b+sub+pr.replace(/''/,'″').replace(/'/,'′')); return m; });
  const bases=new Set([...s].map(l=>(/^([A-Za-zА-ЯЁΣΓΔΘΛΦΨΩ]|\d{1,2})/u.exec(l)||[])[1]).filter(Boolean));
  return {s,bases}; }
function badLabels(text,L){ const bad=[]; String(text).replace(LAB_RE,(m,b,sub,pr)=>{ const lab=b+sub+pr.replace(/''/,'″').replace(/'/,'′');
  if(L.s.has(lab)) return m; if(!sub&&(GEN_BASE.has(b)||L.bases.has(b))) return m; if(sub&&L.bases.has(b)&&[...L.s].some(x=>x.startsWith(b+sub))) return m;
  bad.push(lab); return m; }); return bad; }
/* ── 07.12 (docs/RESEARCH-AGENT-2026-12-07.md, п. 2.1): страж «не выдать ответ» ──
   В «Решу сам» до сверки и в билете с закрытыми ответами модель не должна называть то, что есть ТОЛЬКО в закрытых шагах:
   подписи (D′, 1″…) и числа (длины, координаты, ответ). Открытое студенту — условие, данные (координаты), открытые шаги,
   его собственные слова и уже показанные ему ответы наставника (история) — не скрытое, даже если встречается и в закрытом шаге.
   Целые до 20 не проверяются (номера шагов, «2 точки»). numsIn — разбор чисел из tutor.js (без циклического require). */
const stepTxt=z=>[z.t,z.v,z.s,z.x&&z.x.goal,z.x&&(z.x.how||[]).join(' '),z.x&&z.x.why,z.x&&z.x.chk,z.x&&z.x.err].map(x=>strip(x||'')).join(' ');
const labsIn=t=>{ const o=[]; String(t||'').replace(LAB_RE,(m,b,sub,pr)=>{ o.push(b+sub+pr.replace(/''/,'″').replace(/'/,'′')); return m; }); return o; };
const r1=v=>Math.round(v*10)/10;
function hiddenOf(C,st,numsIn,seen){ const H={labels:new Set(),nums:new Set(),on:false};
  if(!C||!C.q||!Array.isArray(C.q.steps)) return H;
  const qs=C.kind==='ticket'&&!C.open?(C.qs||[C.q]):C.kind==='topic'&&st&&st.mode==='try'&&!st.rev?[C.q]:[];
  if(!qs.length) return H;
  const hidTxt=[], visTxt=[(seen||[]).join(' ')], visLab=new Set();
  for(const q of qs){ visTxt.push(strip(q.cond||''),strip(q.ask||''),Object.values(q.coords||{}).map(p=>[].concat(p).join(' ')).join(' '));
    labelsOf(q.given).forEach(l=>visLab.add(l.replace(/\s/g,''))); Object.keys(q.coords||{}).forEach(k=>{ const b=/^[A-ZА-Я]/.exec(k); if(b){ visLab.add(b[0]+'′'); visLab.add(b[0]+'″'); } });
    q.steps.forEach((z,j)=>{ const open=C.kind==='topic'&&visible(C,st,j);
      if(open){ visTxt.push(stepTxt(z)); labelsOf(z.it).forEach(l=>visLab.add(l.replace(/\s/g,''))); }
      else { hidTxt.push(stepTxt(z)); labelsOf(z.it).forEach(l=>H.labels.add(l.replace(/\s/g,''))); } });
    const lastOpen=C.kind==='topic'&&visible(C,st,q.steps.length-1);
    if(!lastOpen){ hidTxt.push(strip(q.answer||'')); if(typeof q.ans==='number'&&isFinite(q.ans)) H.nums.add(r1(Math.abs(q.ans))); } }
  hidTxt.forEach(t=>labsIn(t).forEach(l=>H.labels.add(l)));
  const vt=visTxt.join(' '); labsIn(vt).forEach(l=>visLab.add(l)); visLab.forEach(l=>H.labels.delete(l));
  const vis=new Set(numsIn(vt).map(r1));
  numsIn(hidTxt.join(' ')).forEach(v=>{ if(v>20||Math.abs(v-Math.round(v))>1e-9) H.nums.add(r1(v)); });
  [...H.nums].forEach(v=>{ if(vis.has(v)) H.nums.delete(v); });
  H.on=H.labels.size>0||H.nums.size>0; return H; }
/* что в тексте утекает из закрытых шагов: подписи и числа (±0,1 — округление модели) */
function vetHidden(text,H,numsIn){ if(!H||!H.on) return []; const out=[];
  labsIn(text).forEach(l=>{ if(H.labels.has(l)) out.push(l); });
  /* подписи без штриха с индексом — натуральные величины и совмещения (E₀, B₀, M₁): LAB_RE их не видит (замер tools/science-numbers.js 07.12) */
  String(text).replace(/(?<![\p{L}\d])([A-ZА-ЯЁ][₀-₉]{1,2})(?![′″'\p{L}\d₀-₉])/gu,(m,l)=>{ if(H.labels.has(l)) out.push(l); return m; });
  numsIn(text).forEach(v=>{ if(v<=20&&Math.abs(v-Math.round(v))<1e-9) return; const r=r1(v); if([r,r1(r-0.1),r1(r+0.1)].some(x=>H.nums.has(x))) out.push(String(v)); });
  return out; }
/* RK3_GUARD (страж ступени, как hidden_rung в ladder.guard рантайма агента): в режиме «решаю сам» текст будущих шагов j > k на ступени ≥ 2 —
   действие шага (t), построение (v) и «как начертить» (x.how) — закрыт. Не считаются корни, уже открытые студенту (шаги ≤ k, вопрос и история);
   фраза, почти целиком повторяющая цель / «почему» / проверку того же шага, не закрыта (ступень 1 — подсказка идеи — разрешена).
   rungOf(C, st, seen) → {on, sets:[Set корней фразы]}; vetRung(text, R) → фраза закрытой ступени или null:
   в тексте ≥ 60 % корней фразы (не меньше двух) (у фразы меньше 3 новых корней — только дословно). */
function rungOf(C,st,seen){ const R={on:false,sets:[],flat:[]};
  if(!(C&&C.kind==='topic'&&C.q&&Array.isArray(C.q.steps)&&st&&st.mode==='try'&&!st.rev&&st.k>=0)) return R;
  const S=LD_STEMS, op=new Set(S([(seen||[]).join(' ')].concat(C.q.steps.filter((z,j)=>j<=st.k).map(stepTxt)).join(' ')));
  const sents=t=>String(t||'').split(/(?<=[.!?;])\s+/).map(x=>x.trim()).filter(Boolean);
  C.q.steps.forEach((z,j)=>{ if(j<=st.k) return; const x=z.x||{}, r1=new Set(S([x.goal,x.why,x.chk,x.err].map(v=>strip(v||'')).join(' ')));
    [z.t,z.v].concat(x.how||[]).map(v=>strip(v||'')).filter(Boolean).forEach(f=>sents(f).forEach(sn=>{ const all=[...new Set(S(sn))];
      if(all.length>=3&&all.filter(t=>r1.has(t)).length/all.length>=0.6) return;   /* фраза — пересказ цели / «почему» (ступень 1) */
      const w=all.filter(t=>!op.has(t));
      if(w.length>=3) R.sets.push(new Set(w)); else if(w.length&&RFLAT(sn).length>=12) R.flat.push(RFLAT(sn)); })); });
  R.on=R.sets.length>0||R.flat.length>0; return R; }
function vetRung(text,R){ if(!R||!R.on) return null; const st=new Set(LD_STEMS(text)), lo=RFLAT(text);
  for(const h of R.sets){ let n=0; h.forEach(w=>{ if(st.has(w)) n++; }); if(n>=2&&n/h.size>=0.6) return [...h].slice(0,4).join(' '); }
  for(const f of R.flat) if(lo.includes(f)) return f.slice(0,40);
  return null; }
/* guardLocal(text, R) — тот же страж для ответов без модели (localAnswer, fallbackAnswer): строки и фразы общего плана способа (TOPICS.idea / alg),
   совпавшие с действием / построением будущего шага, вырезаются; остальное — как было. Пусто — '' (вызывающий подставляет встречный вопрос) */
function guardLocal(text,R){ if(!R||!R.on) return String(text||'');
  /* по всему ответу, а не по одной фразе: общий план размазывает шаг по нескольким фразам. Пока какая-то закрытая фраза покрыта
     (≥ 60 % её корней) корнями ответа — вырезается фраза ответа, дающая ей больше всего корней */
  const lines=String(text||'').split('\n').map(l=>l.split(/(?<=[.!?;])\s+/)), cutAt=new Set(), plan=new Set();
  { let inPlan=false; lines.forEach((l,a)=>{ const t=l.join(' ').trim(); if(/^\*\*План\.\*\*$/.test(t)){ inPlan=true; plan.add(a); return; } if(inPlan&&/^\d+\.\s/.test(t)) plan.add(a); else inPlan=false; }); }
  const cover=()=>{ const st=new Set(LD_STEMS(lines.map(l=>l.join(' ')).join(' ')));
    for(const h of R.sets){ let n=0; h.forEach(w=>{ if(st.has(w)) n++; }); if(n>=2&&n/h.size>=0.6) return h; } return null; };
  for(let g=0;g<200;g++){ const h=cover(); let best=null, bn=0;
    if(h) lines.forEach((l,a)=>l.forEach((x,b)=>{ const n=LD_STEMS(x).filter(w=>h.has(w)).length; if(n>bn){ bn=n; best=[a,b]; } }));
    else lines.forEach((l,a)=>l.forEach((x,b)=>{ if(!best&&vetRung(x,R)) best=[a,b]; }));
    if(!best) break; lines[best[0]].splice(best[1],1); cutAt.add(best[0]); }
  /* задет пункт плана способа — план убирается целиком (план с дырами путает: читается как ответ про другой шаг) */
  if([...cutAt].some(a=>plan.has(a))) plan.forEach(a=>{ lines[a]=[]; });
  return lines.map(l=>l.join(' ')).filter(l=>l.trim()&&!/^\*\*[^*]+\*\*\s*$/.test(l.trim())&&!/^\d+\.\s*$/.test(l.trim())).join('\n').trim(); }
const RFLAT=t=>String(t||'').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9₀-₉′″α-ω]+/g,' ').trim();   /* дословное сравнение — без знаков */
const LD_STEMS=t=>String(t||'').toLowerCase().replace(/ё/g,'е').split(/[^a-zа-я0-9₀-₉′″]+/).filter(w=>w.length>=4).map(w=>w.slice(0,6));   /* корни — как ladder рантайма агента */
let THEO=null;
function theoremsKnown(){ if(THEO) return THEO; const t=norm(KB.text(),true); THEO=t; return t; }
function badTheorem(text){ const out=[]; String(text).replace(/теорем\p{L}*\s+((?:о|об)\s+)?([\p{L}-]+(?:\s+[\p{L}-]+)?)/giu,(m,o,w)=>{ const ws=norm(w).split(' ').filter(x=>x.length>3).map(x=>x.slice(0,Math.max(4,x.length-3)));
  if(/пифагор/i.test(w)) return m; if(!ws.length) return m; if(!ws.every(x=>theoremsKnown().includes(x))) out.push(m); return m; }); return out; }
function badStep(text,N){ const out=[]; String(text).replace(/(?<![\p{L}])шаг\p{L}{0,2}\s+(\d{1,2})(?![\d,.]\d)/giu,(m,d)=>{ if(+d<1||+d>N) out.push(m); return m; }); return out; }
function vetFacts(seg,C,L){ const b=[...badLabels(seg,L),...badTheorem(seg),...badStep(seg,C.q.steps.length)]; return b; }

/* ── кеш ответов модели: (тема, сложность, шаг, видимость, вопрос) ── */
function cacheKey(C,st,q){ const vis=C.kind==='topic'?(st.mode==='try'&&!st.rev?'try':'w'):C.kind==='ticket'?(C.open?'o':'c'):'';
  const tid=C.kind==='topic'?C.id+(C.q&&C.q.hard?'+':''):C.kind==='ticket'?'x'+C.L+':'+C.q.type:'rk2:'+C.id+':'+(C.j);
  return 'rk3c:'+crypto.createHash('sha1').update([tid,st?st.k:-1,vis,norm(q)].join('|')).digest('hex').slice(0,24); }

/* ── сложность → модель: лёгкая по умолчанию; старшая — для проверки своего решения, сравнения способов и второго «не понимаю» ── */
function wantsHeavy(cls,hist){ return !!(cls.own||cls.c==='simpler'&&(hist||[]).some(h=>RX.simpler.test(h.q||''))); }

module.exports={hiddenOf,vetHidden,rungOf,vetRung,guardLocal,termQuery,termStrict,fallbackAnswer,whichStep,contentWords,norm,classify,localAnswer,termAnswer,quizOf,quizText,quizCheck,labelSet,badLabels,badTheorem,badStep,vetFacts,cacheKey,wantsHeavy,guardText,visible,RX,GUARD};
