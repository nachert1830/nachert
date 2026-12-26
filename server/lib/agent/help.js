/* Помощь в точке затруднения и память студента (флаг AGENT_HELP=1; без него маршрутов нет, /cfg не отдаёт help — браузер ведёт себя как раньше).
   Без модели и без ₽: всё собирается из задачи ядра (rk3/tutor, sites.js), графа и модели ученика. Готовый ответ задачи не отдаётся никогда:
   каждая ступень проходит лестницу доступа (runtime/ladder: permit + guard) в режиме «решу сам».
     POST /api/agent/help {t, seed, hard?, k, a?}
       a: 'hint' (по умолчанию) + rung 1..3 → {rung, of, text, how?, chk?, err?} — наводящий вопрос → идея → подробно;
       a: 'walk' → {steps:[{k, title, chk}]} — после расхождения: что сверить по шагам, чтобы найти, где разошлось;
       a: 'like' → {like:{t, seed, k, title, hash?}|null} — похожее: тот же шаг на другом варианте;
       a: 'check' + res:[{k, ok}] + w: 'walk'|'like'|'due' → {n, days, title} — итог в модель ученика, когда повторить;
       a: 'hush' + days 0..7 → {hush} — «не предлагай»: дата, до которой агент сам не выходит (настройка студента, без истории отказов).
     GET /api/agent/today → {n, good:[…], due:{title, …задача}|null, more, soon:{title, days}|null, first:{…задача}|null, hush}.
   Самопроверка по чертежу (темы без числа, «Сошлось / Есть расхождения»): итог идёт в модель ученика как browser-kernel (вес ½) с rc:1 —
   модель помнит, что не вышло, а в награду политики такой исход не попадает (experience/reward.js). Тест — server/test/agent-help.test.js. */
'use strict';
const crypto=require('crypto');
const L=require('./runtime/ladder'), KG=require('./kg'), X=require('./runtime/excerpt'), ST=require('./sites'), T=require('./policy/ts');
const {IX}=require('./store');
const DAY=864e5, HELP_TTL=2*DAY, OF=3;
const strip=L.strip;
/* итоги измерений (« = 23,7 мм», «: 31,7 мм») студент снимает с чертежа сам: числа из подсказки убраны, построение остаётся */
const NUMS=/\s*\((?:≈\s*)?[^()\s]{0,8}\s*[=≈]\s*[−-]?\d+(?:[.,]\d+)?\s*(?:мм|°)\)|(?:\s*[=≈]|:)\s*(?:≈\s*)?[−-]?\d+(?:[.,]\d+)?\s*(?:мм|°)/g;
const XYZ=/\s*\(\s*[−-]?\d+(?:[.,]\d+)?\s*;[^)]*\)/g;   /* координаты готовых точек */
const nonum=t=>strip(t).replace(NUMS,'').replace(XYZ,'').replace(/\s+([.,;:])/g,'$1');

/* шаги РК3 по смыслу (goal из rk3/explain.js): [что за шаг, название для студента, наводящий вопрос]. Остальное (задачи сайта) — по KC, BANK ниже */
const STEPS=[
  [/лежат в одной плоскости — Γ/,'Плоскость, перпендикулярная прямой','Где лежат все прямые, перпендикулярные данной и проходящие через точку? Какими двумя прямыми уровня эту плоскость задать?'],
  [/^Ищем точку, где прямая/,'Вспомогательная плоскость Σ','Точку встречи прямой с плоскостью сразу не видно. Какую вспомогательную плоскость провести через прямую — и какую линию она вырежет в Γ?'],
  [/^Прямая 12 лежит/,'Точка встречи прямой с плоскостью','Две прямые лежат в одной плоскости Σ. Где они встречаются и на какой проекции это видно первым?'],
  [/обе его проекции короче/,'Натуральная длина отрезка','Проекции отрезка короче его самого. Из каких двух катетов складывается настоящая длина и откуда взять каждый?'],
  [/сколько откладывать по/,'Отложить отрезок на прямой','По a′ настоящую длину откладывать нельзя: проекция укорочена. На какой линии прямоугольного треугольника её откладывают и как вернуться на a′?'],
  [/^(?:Вершина C — на|Четвёртая вершина)/,'Последняя вершина','Какое свойство фигуры даёт последнюю вершину: параллельные стороны или диагонали? Сохраняется ли оно на проекциях?'],
  [/^Проекция найденной точки на другом виде/,'Вторая проекция точки линии','Точка лежит на параллели второй поверхности. Откуда взять радиус этой параллели и где она видна окружностью?'],
  [/^Добавляем промежуточные точки/,'Промежуточные точки и видимость','Между какими опорными точками кривая ещё неясна? Где меняется видимость?'],
  [/^Первая линия, по которой|^Вторая линия: параллель/,'Параллель на уровне Γ','По какой окружности плоскость Γ режет эту поверхность? На каком виде снять её радиус?'],
  [/^Общие точки двух параллелей/,'Общие точки параллелей','Две окружности лежат в одной плоскости Γ. Где они встречаются и на какой проекции это видно?'],
  [/^Фронтальные проекции найденных/,'Точки на π₂','Все эти точки лежат в плоскости Γ. Чем она стала на π₂?'],
  [/^Остальные уровни/,'Остальные уровни','Между какими уровнями линия ещё неясна? Что повторяется на каждом новом уровне?'],
  [/^Нормаль цилиндра вращения/,'Нормаль к цилиндру','Нормаль цилиндра вращения идёт к оси. В какой плоскости она лежит и на какой проекции видна без искажения?'],
  [/прямая входит в цилиндр/,'Посредник вдоль образующих','Какая плоскость режет цилиндр по прямым, а не по кривой? Чему она должна быть параллельна?'],
  [/^След покажет/,'След плоскости на основании','Какие две точки плоскости Σ лежат в плоскости основания? Что даст прямая через них?'],
  [/^Сечение цилиндра плоскостью Σ/,'Сечение цилиндра по образующим','Где след пересекает окружность основания? Как из этих точек пойдут образующие?'],
  [/^Прямая a и обе образующие/,'Точки входа и выхода','Прямая и образующие лежат в одной плоскости. На какой проекции их точки встречи видны первыми?'],
  [/^Нужна точка на второй поверхности/,'Точка на торе','Какая параллель тора проходит через эту точку и откуда снять её радиус?'],
  [/^Параллель на π₁ вырождается/,'Глубина параллели','Параллель на π₁ — отрезок. На каком расстоянии от π₂ он стоит и откуда это расстояние взять?'],
  [/^Все вершины есть/,'Обвести фигуру','Какие вершины уже есть на обеих проекциях? Проверь каждую пару: стоят ли они на одной линии связи?'],
  [/Ось тора ⟂ π₂, поэтому/,'Вторая проекция точки','Параллели этого тора видны окружностями на π₂. Через какую параллель проходит A и на каком расстоянии от π₂ она стоит?'],
  [/^У точки A пока одна проекция/,'Вторая проекция точки','Точка лежит на поверхности. Какая окружность поверхности проходит через неё и откуда снять её радиус?'],
  [/^Нужна вторая проекция A/,'Вторая проекция точки','Параллели здесь нет. Какая прямая поверхности проходит через A и как она расположена на π₁?'],
  [/^Нормаль к сфере/,'Нормаль к сфере','Какая линия сферы всегда перпендикулярна касательной плоскости в этой точке?'],
  [/вертикальному цилиндру/,'Нормаль к цилиндру','Как расположена нормаль к вертикальной стенке и через что она пройдёт на π₁?'],
  [/горизонтально-проецирующая/,'Касательная плоскость к цилиндру','Вдоль какой прямой плоскость касается цилиндра? Во что эта плоскость превращается на π₁?'],
  [/^Касательная плоскость — две прямые/,'Касательная плоскость: h и f','Плоскость перпендикулярна нормали. На какой проекции прямой угол с нормалью виден у горизонтали, а на какой — у фронтали?'],
  [/^Задаём касательную плоскость двумя|^Плоскость задаём двумя/,'Касательная плоскость','Вдоль какой прямой плоскость касается поверхности? Какая ещё прямая касается её в конце этой образующей?'],
  [/^Строим горизонталь h и фронталь f|^Нормаль построим по признаку/,'h и f касательной плоскости','Все горизонтали одной плоскости параллельны. Какая горизонталь уже построена и через какую точку провести фронталь?'],
  [/^Нормаль — прямая/,'Нормаль к плоскости','Плоскость уже задана горизонталью и фронталью. К какой их проекции строят прямой угол на π₁, а к какой на π₂?'],
  [/острой вершиной/,'Центр образующей дуги','Где у этого тора центр дуги очерка: с той же стороны оси, что и точка, или с другой?'],
  [/центр S образующей/,'Центр образующей окружности','Нормаль тора идёт через центр образующей окружности. Как найти этот центр в меридиане точки A?'],
  [/^Нормаль n = SA/,'Нормаль к тору','Две точки нормали уже есть. Какие — и на обеих ли проекциях?'],
  [/через прямую a и вершину S/,'Посредник через вершину','Какая плоскость режет конус по прямым, а не по кривой? Через какую точку конуса она должна пройти?'],
  [/^Находим след Σ/,'След плоскости на основании','Две прямые плоскости Σ встречают плоскость основания. Где — и что даст прямая через эти точки?'],
  [/^Сечение конуса плоскостью Σ/,'Сечение конуса по образующим','Где след пересекает окружность основания? С какой точкой конуса соединить эти точки?'],
  [/^Искомые точки — где прямая|^a и сечение лежат|^Точки входа и выхода — где/,'Точки входа и выхода','Прямая и сечение лежат в одной плоскости. На какой проекции их общие точки видны первыми?'],
  [/^Определяем видимость/,'Видимость прямой','Какой участок прямой внутри тела? А снаружи — что ближе к наблюдателю: прямая или поверхность?'],
  [/фронтально-проецирующую плоскость Σ/,'Посредник через прямую','Какую плоскость провести через прямую, чтобы одна проекция сечения была готова сразу?'],
  [/^Ищем точки входа и выхода/,'Посредник через прямую','Параллели этого тора параллельны π₂. Какой проецирующей плоскостью заключить прямую, чтобы сечение строилось по ним?'],
  [/^Строим сечение по точкам|^Каждая точка сечения лежит/,'Точки сечения по параллелям','Точка сечения лежит на параллели поверхности. Откуда снять радиус этой параллели и где она видна окружностью?'],
  [/^Соединяем точки — получаем|^Кривая сечения/,'Кривая сечения','В каком порядке соединять точки, чтобы кривая вышла плавной? Где она касается очерка?'],
  [/^Одна проекция линии уже готова/,'Готовая проекция линии','Какая из поверхностей проецируется в линию? Где тогда лежит вся линия пересечения на этой проекции?'],
  [/^Находим опорные точки второй/,'Опорные точки','Какие точки на готовой проекции крайние: верхняя, нижняя, на очерках? На какой линии второй поверхности лежит каждая?'],
  [/^Остальные точки — тем же/,'Промежуточные точки','Через какую линию второй поверхности проходит каждая из оставшихся точек?'],
  [/^Выбираем посредник/,'Выбор посредника','Какая плоскость режет обе поверхности по окружностям? Как она стоит относительно осей?'],
  [/^Опорные точки: высшая/,'Опорные точки','Где линия выше всего и ниже всего? Какие точки лежат на очерках?'],
  [/^Каждый уровень/,'Точки на плоскости уровня','Плоскость уровня режет обе поверхности по окружностям. Где они видны без искажения и где их общие точки?'],
  [/^Соединяем точки и определяем видимость/,'Линия и видимость','Какие участки линии лежат сразу на видимых частях обеих поверхностей? На каком очерке видимость меняется?'],
  [/^Проверяем условие способа|^Сначала — условия теоремы/,'Подходит ли способ','Какое условие должны выполнять оси поверхностей, чтобы этот способ работал?'],
  [/общую вписанную сферу/,'Общая вписанная сфера','Как проверить, что одна сфера касается обеих поверхностей? Что для этого опустить из точки пересечения осей?'],
  [/^Опорные точки — пересечения очерков/,'Опорные точки на очерках','В какой плоскости лежат очерки на π₂ у каждой из поверхностей? Какие точки линии видны из этого сразу?'],
  [/^Строим фронтальную проекцию линии/,'Две прямые вместо кривой','На что распадается линия пересечения по теореме Монжа? Какие опорные точки соединить на π₂?'],
  [/^Фронтальная проекция готова/,'Точки горизонтальной проекции','Точка лежит на поверхности. Какая её параллель даст вторую проекцию?'],
  [/^Горизонтальная проекция — по точкам|^Остальные точки на π₁/,'Линия на π₁ и видимость','Какая часть линии на π₁ закрыта сверху? Где проходит граница видимости?'],
  [/^Наименьшая сфера/,'Наименьшая сфера','Сфера меньше этой одну из поверхностей уже не достанет. Для каждой поверхности представь вписанную сферу — какая из двух больше? Почему нужна именно она?'],
  [/^Наибольшая сфера|^Наибольшая/,'Наибольшая сфера','Какая опорная точка дальше всех от O? Что будет со сферой ещё большего радиуса?'],
  [/^Промежуточная сфера|^Ещё \d+ сфер/,'Сфера-посредник','Между какими двумя радиусами брать сферу-посредник и где её центр?'],
  [/по котор(?:ой|ым) (?:та же )?сфера/,'Окружности на сфере','По какой линии сфера режет поверхность вращения, если её центр на оси? Как эта линия видна на π₂?'],
  [/^Точки линии на сфере|^Точка линии — пересечение/,'Точки линии','Две окружности лежат на одной сфере. Где их общие точки видны на π₂?'],
  [/^Точки на сфере Rmin/,'Точки на наименьшей сфере','Наименьшая сфера касается одной поверхности по окружности. Где эта окружность встречает вторую поверхность?'],
  [/^Соединяем точки на π₂/,'Линия на π₂','В каком порядке соединять точки, чтобы линия вышла плавной? Через какие опорные она обязана пройти?'],
  [/^Переносим точку/,'Точка на π₁ по параллели','У какой из поверхностей параллель видна на π₁ окружностью? Откуда взять её радиус?'],
  [/^Выбираем одну окружность|^Ещё окружности тора/,'Окружность тора','Какие окружности тора видны на π₂ отрезками? Через какую точку пройдут прямые, если эти отрезки продлить?'],
  [/^Центр сферы O₁/,'Центр сферы','Сфера проходит через окружность тора, а её центр — на оси второй поверхности. Где он на перпендикуляре к окружности?'],
  [/^Сфера из O₁/,'Сфера-посредник','Центр сферы уже есть. До какой точки взять радиус, чтобы окружность тора легла на сферу?']];

/* наводящие вопросы по KC: вопрос, а не утверждение. Порядок — от частного к общему: берётся первый подходящий, сперва из того, чего не было на прошлом шаге */
const BANK=[
  [['concept:teorema-monzha'],'Есть ли сфера, которой касаются обе поверхности? Что тогда можно сказать о линии их пересечения?'],
  [['concept:teorema-proecirovanii-pryamogo-ugla'],'Какая сторона прямого угла параллельна плоскости проекций? На какой проекции угол тогда виден прямым?'],
  [['concept:kasatelnaya-ploskost-konusu-cilindru','concept:kasatelnaya-ploskost-naklonnomu-cilindru','concept:kasatelnaya-ploskost-cilindru-osyu-x'],'Вдоль какой линии плоскость касается этой поверхности? Какая прямая точно лежит в плоскости?'],
  [['concept:kasatelnaya-ploskost'],'Какие две прямые через эту точку точно касаются поверхности? Двух хватит, чтобы задать плоскость.'],
  [['concept:normal-poverhnosti-vrascheniya'],'Какую прямую обязательно пересекает нормаль поверхности вращения?'],
  [['concept:proekciya-kasatelnoy'],'К чему перпендикулярна касательная к окружности в её точке?'],
  [['concept:normal','concept:normal-poverhnosti'],'Нормаль перпендикулярна касательной плоскости. С какими прямыми этой плоскости прямой угол виден без искажения?'],
  [['method:geo/perpendicular'],'Какие две прямые плоскости уже построены или легко строятся? Где с каждой из них прямой угол виден без искажения?'],
  [['method:geo/linePlane'],'Прямая встречает плоскость в одной точке. Какую вспомогательную плоскость провести через прямую, чтобы эту точку найти?'],
  [['method:geo/lineSurface','concept:tochki-vhoda-vyhoda'],'Какую плоскость провести через прямую, чтобы она рассекла поверхность по простой линии?'],
  [['method:sposob-pryamougolnogo-treugolnika','method:geo/segment','concept:naturalnaya-velichina'],'Проекция отрезка общего положения короче его самого. Из каких двух катетов складывается настоящая длина?'],
  [['concept:soosnye-poverhnosti','concept:soosnye-poverhnosti-vrascheniya'],'По какой линии сфера пересекает поверхность вращения, если центр сферы на её оси? Как эта линия видна на проекциях?'],
  [['method:geo/replace'],'Как поставить новую плоскость проекций, чтобы фигура стала видна без искажения? Какое расстояние при этом сохраняется?'],
  [['method:geo/rotate'],'Вокруг какой прямой поворачиваем и какие точки при этом стоят на месте?'],
  [['method:geo/nvTriangle'],'На какой проекции треугольник виден без искажения? Чего для этого не хватает его плоскости?'],
  [['method:geo/traces','concept:sled-ploskosti'],'Где высота точки равна нулю, а где глубина? На какой проекции это видно сразу?'],
  [['concept:posrednik'],'Какую вспомогательную поверхность взять, чтобы обе данные она пересекала по простым линиям — прямым или окружностям?'],
  [['concept:ploskost-urovnya'],'Как плоскость уровня рассекает каждую из поверхностей? Где это сечение видно без искажения?'],
  [['concept:opornye-tochki'],'Какие точки линии видны сразу, без посредников: крайние, на очерках, на рёбрах?'],
  [['method:geo/section','concept:sechenie'],'Какие рёбра и поверхности режет плоскость? Сколько общих точек это даёт?'],
  [['method:how/vis','concept:vidimost-linii-peresecheniya','concept:konkuriruyuschie-tochki'],'Какая из двух точек на одном луче ближе к наблюдателю? На каком виде это видно?'],
  [['concept:ellips','concept:parabola','concept:giperbola'],'Какие точки этой кривой крайние? По ним и начнём — а какие между ними нужны?'],
  [['concept:razrez','concept:sekuschaya-ploskost'],'Где проходит секущая плоскость? Что попало в неё, а что видно за ней?'],
  [['concept:skvoznoe-otverstie'],'Где отверстие входит в тело и где выходит? Какие линии оно даёт на этом виде?'],
  [['concept:shtrihovka'],'Что именно рассекла плоскость? Где проходит граница этой области?'],
  [['method:how/P','concept:parallel'],'Через точку поверхности вращения проходит окружность. На каком виде она видна кругом и где снять её радиус?'],
  [['concept:meridian'],'Какой меридиан виден без искажения и что из искомого на нём лежит?'],
  [['method:how/edge'],'На каком ребре лежит точка? Какую координату с него можно взять сразу?'],
  [['concept:sobiratelnoe-svoystvo','concept:vyrozhdennaya-proekciya','method:how/T','method:how/L'],'Какая поверхность или плоскость видна на одной из проекций просто линией? Где на ней обязана лежать точка?'],
  [['method:geo/twoPlanes','concept:liniya-peresecheniya-poverhnostey'],'Точка общей линии лежит сразу на обеих поверхностях. Какие общие точки у них уже есть?'],
  [['method:geo/twoLines'],'Эти прямые пересекаются, параллельны или скрещиваются? Что говорит линия связи под точкой их встречи?'],
  [['method:geo/plane'],'Какими двумя прямыми задана плоскость? Каких проекций этих прямых ещё не хватает?'],
  [['method:geo/pointInPlane'],'Точка лежит в плоскости, если лежит на прямой этой плоскости. Через какую прямую её провести?'],
  [['concept:tochka-poverhnosti'],'Точка лежит на поверхности, если лежит на её линии. Какую простую линию через неё провести?'],
  [['concept:obrazuyuschaya'],'Через какие две точки проходит образующая? Есть ли у них обе проекции?'],
  [['concept:gorizontal'],'Как расположена фронтальная проекция горизонтали? Что из этого следует для горизонтальной?'],
  [['concept:frontal'],'Как расположена горизонтальная проекция фронтали? Что из этого следует для фронтальной?'],
  [['concept:ocherk','concept:vidimost'],'Где линия касается очерка? Что меняется в этой точке?'],
  [['concept:vid-sleva','concept:glavnyy-vid','concept:proekcionnaya-svyaz'],'Какой размер общий у этих двух видов: высота, ширина или глубина? Откуда его перенести?'],
  [['concept:shtrihovaya-liniya'],'Что закрыто от взгляда на этом виде и какой линией это показывают?'],
  [['op:arc'],'Где центр этой окружности и откуда взять её радиус?'],
  [['op:link','concept:liniya-svyazi','concept:proekciya-tochki'],'Одна проекция точки уже есть. На какой прямой обязана лежать вторая?'],
  [['op:meet'],'Какие две построенные линии здесь пересекаются и что это за точка?'],
  [['op:line'],'Через какие две построенные точки пройдёт эта прямая?']];
const up=t=>/^[а-яё]/.test(t||'')?t.charAt(0).toUpperCase()+t.slice(1):t||'';   /* латиница — обозначения: h″ и H″ — разные вещи */
const COMMON='Что на этом шаге уже известно, что нужно получить и какое правило их связывает?';

/* названия KC для студента: у узлов графа названия — для инженера */
const NAMES={'method:geo/perpendicular':'Перпендикуляр к плоскости','method:geo/plane':'Плоскость через h и f','method:geo/segment':'Натуральная длина отрезка','method:geo/twoPlanes':'Пересечение плоскостей',
  'method:geo/twoLines':'Взаимное положение прямых','method:geo/section':'Сечение поверхности','method:geo/linePlane':'Прямая и плоскость: точка встречи','method:geo/lineSurface':'Прямая и поверхность: точки встречи',
  'method:geo/rotate':'Способ вращения','method:geo/replace':'Замена плоскостей проекций','method:how/T':'Точка на вертикальной грани','method:how/L':'Точка на грани','method:how/P':'Точка через параллель','method:how/vis':'Смена видимости',
  'concept:posrednik':'Вспомогательная поверхность','concept:normal':'Нормаль к плоскости','concept:parallel':'Параллель поверхности','concept:meridian':'Меридиан поверхности','concept:obrazuyuschaya':'Образующая поверхности'};
/* общее для каждого шага — в «что повторить» не показываем: студенту это ничего не говорит */
const DULL=/^op:|^concept:(liniya-svyazi|proekciya-tochki|os-proekciy|frontalnaya-ploskost|gorizontalnaya-ploskost|profilnaya-ploskost|osnovnaya-nadpis|razmernaya-vynosnaya-linii|shtrihovaya-liniya|glavnyy-vid|vid-sleva|proekcionnaya-svyaz|konus|cilindr|sfera|prizma|piramida|tor|vidimost|ocherk|poverhnost-vrascheniya|kinds)$/;
const nameOf=id=>NAMES[id]||(KG.node(id)||{}).title||id;

/* шаг графа; у тем без типов шагов (tocyl, monge) — по номеру: 'rk3:tocyl:2' граф тоже знает */
const refAt=(C,k)=>C.site?ST.stepRef(C.site.t,k):X.refOf(C,k)||'rk3:'+C.id+':'+(k+1);
const kcsAt=(C,k)=>k<0||!C.q.steps[k]?[]:KG.qmatrix(refAt(C,k));
/* наводящий вопрос шага и остаток идеи: у задач сайта вопрос часто уже стоит в тексте идеи */
const stepOf=C=>k=>{ if(C.site) return null; const g=strip((C.q.steps[k].x||{}).goal); return STEPS.find(([rx])=>rx.test(g))||null; };
function question(C,k){ const goal=nonum((C.q.steps[k].x||{}).goal), own=stepOf(C)(k); if(own) return {q:own[2], idea:goal};
  const S=goal.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g)||[], i=S.findIndex(s=>/\?\s*$/.test(s));
  if(i>=0&&i<=2) return {q:S.slice(i&&S[i-1].length<120?i-1:i,i+1).join('').trim(), idea:(up(S.filter((_,j)=>j>i||j<i-1||(j===i-1&&S[i-1].length>=120)).join('').trim())||goal)};
  const now=kcsAt(C,k), was=new Set(kcsAt(C,k-1)), pick=L0=>{ const b=BANK.find(([ids])=>ids.some(id=>L0.includes(id))); return b&&b[1]; };
  return {q:pick(now.filter(x=>!was.has(x)&&!/^op:/.test(x)))||pick(now)||COMMON, idea:goal}; }

/* одна ступень: только то, что пропускает лестница; числа-ответ и чужие шаги вырезаются вместе с фразой */
function rung(C,k,r){ const s=C.q.steps[k], x=s.x||{}, names=kcsAt(C,k).map(nameOf), Q=question(C,k);
  const P=L.permit(C,k,r,{names,mode:'try'}), cut=t=>L.guard(nonum(t),P,{opened:[Q.q,r>=2?Q.idea:'']}).text;
  if(r===1){ const own=L.guard(Q.q,P,{opened:[]}).text; return {text:own||COMMON}; }
  if(r===2) return {text:cut(Q.idea)};
  const all=(x.how||[]).filter(t=>!/^Точки шага:/.test(strip(t))&&strip(t).search(XYZ)<0).map(nonum).filter(Boolean), chk0=all.filter(t=>/^Проверь себя:/i.test(t)).map(t=>t.replace(/^Проверь себя:\s*/i,'')), how=all.filter(t=>!/^Проверь себя:/i.test(t)).map(cut).filter(Boolean);
  const chk=up(cut(x.chk||chk0.join(' '))), short=C.site?cut(s.t):'';
  return {text:short||(how.length?'':cut(s.t)), how, chk}; }
/* сколько ступеней есть у шага (пустые после стража — пропускаем) и сама ступень не ниже r */
const full=(o)=>!!(o.text||(o.how&&o.how.length));
function hint(C,k,r,err){ const L0=[1,2,3].map(i=>rung(C,k,i)), have=[1,2,3].filter(i=>full(L0[i-1])), at=have.find(i=>i>=r)||have[have.length-1], o=Object.assign({rung:at, of:have.length, n:have.indexOf(at)+1, last:at===have[have.length-1]},L0[at-1]);
  const e=C.q.steps[k].x&&C.q.steps[k].x.err; if(err&&e&&at===1){ const P=L.permit(C,k,3,{mode:'try'}), t=L.guard(nonum(e),P,{}).text; if(t) o.err=t; }
  return o; }

const titleOf=(C,k)=>{ const s=C.q.steps[k], own=stepOf(C)(k); if(own) return own[1]; if(s.title) return String(s.title).slice(0,90);
  const kc=kcsAt(C,k), was=new Set(kcsAt(C,k-1)), good=kc.filter(x=>!DULL.test(x)&&/^method:/.test(x)), own2=good.find(x=>!was.has(x))||good[0]||kc.find(x=>!DULL.test(x)); return own2?nameOf(own2):'Шаг '+(k+1); };
/* после расхождения: что сверить на каждом шаге (чертёж уже открыт целиком) — без чисел ответа */
function walk(C){ return C.q.steps.map((s,k)=>{ const x=s.x||{}, P=L.permit(C,k,3,{mode:'try'}); return {k, title:titleOf(C,k), chk:L.guard(nonum(x.chk),P,{}).text}; }).filter(x=>x.chk); }

module.exports={STEPS,refAt,nonum,BANK,COMMON,NAMES,DULL,nameOf,question,rung,hint,walk,titleOf,kcsAt,OF};

/* ── похожее и повторение ── */
const taskC=t=>require('../rk3/tutor').taskOf(t);
const cOf=(t,seed,hard)=>{ try{ return ST.isSite(t)?ST.taskOf({id:t}):taskC({id:t,seed,hard:!!hard,k:0,mode:'try'}); }catch(e){ return null; } };
const jac=(a,b)=>{ const B=new Set(b), n=a.filter(x=>B.has(x)).length; return n/((a.length+b.length-n)||1); };
/* адрес задачи сайта */
function hashOf(t){ const p=ST.parse(t); return !p?null:p.kind==='dz'?'#/'+p.d+'/'+p.n:p.d==='wb-ng'?'#/ng/tasks/'+p.n:'#/ig/wb/'+p.n; }
/* шаги решений сайта, где строить нечего: «построй сам» на них не зовёт */
const NODO=/^(Дано|Анализ|Идея|Смотрим|Готовый лист|Размеры|Обводка|Доказательство|Стираем|Возвращаем)/;
function like(C,k,salt){ const kc=kcsAt(C,k); if(!kc.length||(C.site&&NODO.test(C.q.steps[k].title||''))) return null;
  if(C.site){ const p=ST.parse(C.site.t), tl=C.q.steps[k].title; let best=null;
    if(p.kind==='dz') for(let i=1;i<30;i++){ const n=(+p.n+i-1)%30+1, t='d'+p.d+'v'+n, D=ST.taskOf({id:t}); if(!D) continue;
      const j=D.q.steps.findIndex((s,m)=>s.title===tl&&ST.stepOk(t,m)); if(j>=0) return {t, seed:1, k:j, title:titleOf(D,j), hash:hashOf(t)}; }
    else for(const x of ST.list()){ if(x.t===C.site.t||x.t.slice(0,3)!==C.site.t.slice(0,3)) continue; const D=ST.taskOf({id:x.t}); if(!D) continue;
      D.q.steps.forEach((s,m)=>{ const v=jac(kc,ST.kcsAt(x.t,m)); if(v>=0.5&&(!best||v>best.v)) best={v, t:x.t, seed:1, k:m, title:titleOf(D,m), hash:hashOf(x.t)}; }); }
    if(best) delete best.v; return best; }
  const type=titleOf(C,k);
  for(let i=0;i<8;i++){ const seed=1+T.hash([salt,C.id,C.q.seed,k,i].join('|'))%99999; if(seed===C.q.seed) continue; const D=cOf(C.id,seed); if(D&&D.q.steps[k]&&titleOf(D,k)===type) return {t:C.id, seed, k, title:type}; }
  return null; }

/* ref исхода → задача и шаг (k null — итог всей задачи) */
function parseRef(ref,salt){ const m=/^rk3:([a-z0-9]{1,12}):(.+)$/.exec(ref);
  if(m){ const C=cOf(m[1],1+T.hash(salt+'|'+ref)%99999); if(!C) return null; const k=m[2]==='ans'?null:C.q.steps.findIndex((_,i)=>refAt(C,i)===ref); return k===-1?null:{C,k}; }
  const d=/^(dz|wb):((?:ng|ig)\d+)\.?(\d*):(ans|\d+)$/.exec(ref); if(!d) return null; const C=ST.taskOf({id:d[1]==='dz'?'d'+d[2]+'v'+d[3]:'w'+d[2]}), k=d[4]==='ans'?null:+d[4]-1; return C&&(k==null||C.q.steps[k])?{C,k}:null; }
const topicTitle=C=>C.site?C.site.title:((require('../rk3/gen').TOPICS.find(t=>t.id===C.id)||{}).t||'');
/* сводка дня по модели ученика. «Повторить» — шаг, который студент уже строил: срок подошёл, когда шанс вспомнить его понятия (FSRS) в среднем
   ниже 90 %; впереди — где не вышло, затем самое слабое. «Получается» — построенное без подсказок. Названия — шагов, а не узлов графа */
function today(S,view,now,salt,d){ const fs=require('./learner/model').fsrsR, D=now/DAY, kc=view.kc, avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
  const seen=Object.entries(S.lm||{}).filter(([r])=>d?r.startsWith('dz:'+d+'.'):/^(rk3|dz|wb):/.test(r)).map(([ref,m])=>{ const all=KG.qmatrix(ref).filter(id=>S.kc[id]&&S.kc[id].fs), L0=all.filter(id=>!DULL.test(id)), ids=L0.length?L0:all; if(!ids.length) return null;
      const st=avg(ids.map(id=>S.kc[id].fs.s)); return {ref, m, step:!/:ans$/.test(ref), R:avg(ids.map(id=>fs(S.kc[id].fs,D))), p:avg(ids.map(id=>kc[id].p)), at:Math.max(...ids.map(id=>S.kc[id].fs.last))*DAY+st*DAY}; }).filter(Boolean);
  const n=d?seen.length:Object.keys(kc).filter(id=>kc[id].n>0).length;   /* d — память об одном ДЗ: только его шаги */
  const name=x=>{ const q=parseRef(x.ref,salt); return q?(q.k==null?topicTitle(q.C):titleOf(q.C,q.k)):null; };
  const steps=seen.filter(x=>x.step), pool=steps.length?steps:seen, byNeed=(a,b)=>(a.m.ok|0)-(b.m.ok|0)||a.p-b.p||b.m.t-a.m.t, dueL=pool.filter(x=>x.R<0.9).sort(byNeed); let due=null;
  for(const x of dueL.slice(0,8)){ const q=parseRef(x.ref,salt); if(!q) continue; const {C}=q, k=q.k==null?C.q.steps.findIndex((_,i)=>kcsAt(C,i).length>0):q.k; if(k<0) continue;
    due=C.site?like(C,k,salt)||{t:C.id, seed:1, k, title:titleOf(C,k), hash:hashOf(C.id)}:{t:C.id, seed:C.q.seed, k, title:titleOf(C,k)}; break; }
  const good=[...new Set(seen.filter(x=>x.m.ok&&!(x.m.assist|0)).sort((a,b)=>(a.step?1:0)-(b.step?1:0)||b.m.t-a.m.t).map(name).filter(t=>t&&!(due&&due.title===t)))].slice(0,2);
  const next=pool.filter(x=>x.R>=0.9).sort((a,b)=>a.at-b.at)[0], sn=next&&name(next);
  return {n, good, due, more:Math.max(0,dueL.length-1), soon:sn?{title:sn, days:Math.max(1,Math.ceil((next.at-now)/DAY))}:null}; }
/* честный первый шаг ДЗ: шаг-построение на случайном варианте */
function firstOf(d,salt){ for(let i=0;i<6;i++){ const t='d'+d+'v'+(1+T.hash([salt,d,i].join('|'))%30), C=cOf(t,1); if(!C) continue; const k=C.q.steps.findIndex((_,m)=>like(C,m,salt)); if(k>=0) return {t, seed:1, k, title:titleOf(C,k), hash:hashOf(t)}; } return null; }
Object.assign(module.exports,{like,parseRef,today,hashOf,cOf,firstOf});

/* ── сервер ── */
const hid=(sid,t,seed)=>'aghlp|'+sid+'|'+t+'|'+seed;
function create(deps){ const {store,now}=deps, H=sid=>({h:'hush|'+sid, r:'0'});
  return {
    /* сколько агент подсказал на этом варианте: исход с подсказкой — лечение, а не измерение (assist) */
    async helped(sid,x){ if(!x||(x.e!=='res'&&x.e!=='osr')||!x.t||x.seed==null&&!ST.isSite(x.t)) return 0; try{ const r=await store.get('ratelimit',hid(sid,x.t,x.seed==null?1:x.seed)); return r?r.r|0:0; }catch(e){ return 0; } },
    async mark(sid,t,seed,r){ try{ const id=hid(sid,t,seed), c=await store.get('ratelimit',id); if(!c||(c.r|0)<r) await store.put('ratelimit',{id, r, exp:now()+HELP_TTL}); }catch(e){} },
    async hush(sid){ try{ const r=await store.get(IX,H(sid)); return r&&r.until>now()?r.until:0; }catch(e){ return 0; } },
    async setHush(sid,days){ const until=days>0?now()+days*DAY:0; if(until) await store.put(IX,Object.assign(H(sid),{until})); else await store.del(IX,H(sid)); return until; } }; }
/* самопроверка по чертежу → исход модели ученика (вес ½, не награда) */
const selfOk=(e,cid)=>e&&e.kind==='attempt'&&e.prov==='self'&&e.claim!=null?Object.assign({},e,{prov:'browser-kernel', ok:e.claim, rc:1, check_id:'hp:'+cid}):e;

function register(A,ctx){ const {get,gate,fail,body,json,limit,now,SID,store,touch}=ctx, H=create({store,now});
  const sidOf=S=>{ const sid=String(S.user.id); if(!SID.test(sid)) fail(400,'Нет id.'); return sid; };
  A['POST /api/agent/help']=async(req,S)=>{ const sid=sidOf(S); await gate(sid); await limit('aghp',sid,240,3600);
    const b=body(req)||{}, a=b.a==null?'hint':String(b.a);
    if(a==='hush'){ if(!(Number.isInteger(b.days)&&b.days>=0&&b.days<=7)) fail(400,'days 0..7'); return json(200,{ok:true, hush:await H.setHush(sid,b.days)}); }
    const t=String(b.t||''); if(!/^[a-z0-9]{1,12}$/.test(t)||!Number.isInteger(b.seed)||b.seed<1||b.seed>99999||!Number.isInteger(b.k)||b.k<0||b.k>40) fail(400,'Нужны t, seed и k.');
    const C=cOf(t,b.seed,b.hard===true); if(!C||C.kind!=='topic') fail(404,'Нет такой задачи.');
    const k=Math.min(b.k,C.q.steps.length-1), ok=!C.site||ST.stepOk(t,k); if(!ok) fail(404,'На этом шаге подсказать нечего.');
    if(a==='hint'){ const r=Number.isInteger(b.rung)?Math.max(1,Math.min(OF,b.rung)):1, o=hint(C,k,r,b.err===1); await H.mark(sid,t,b.seed,o.rung);
      if(o.rung>=2) await get().learner.record({sid, ref:refAt(C,k), kind:'hint', t:now(), prov:'self', assist:o.rung}).catch(()=>{});   /* след «видел разбор» — не чаще раза в день на KC (learner/model) */
      return json(200,Object.assign({ok:true, k, title:titleOf(C,k), like:like(C,k,sid)?1:0},o)); }
    if(a==='walk') return json(200,{ok:true, steps:C.site?[]:walk(C)});
    if(a==='like'){ const q=like(C,k,sid+'|'+new Date(now()).toISOString().slice(0,13)); if(q) await touch(sid,{t:q.t, seed:q.seed}); return json(200,{ok:true, like:q}); }
    if(a==='check'){ const w=['walk','like','due'].includes(b.w)?b.w:null, res=Array.isArray(b.res)?b.res.slice(0,20):null; if(!w||!res) fail(400,'Нужны w и res.');
      const n0=now(), seen=new Set(), as=w==='walk'?0:await H.helped(sid,{e:'res', t, seed:b.seed}), kcs=new Set(); let n=0, bad=null;
      for(const x of res){ if(!x||!Number.isInteger(x.k)||x.k<0||x.k>=C.q.steps.length||typeof x.ok!=='boolean'||seen.has(x.k)) continue; seen.add(x.k); if(C.site&&!ST.stepOk(t,x.k)) continue;
        const ref=refAt(C,x.k); const cid=crypto.createHash('sha256').update([sid,t,b.seed,x.k,w].join('|')).digest('hex').slice(0,20);
        /* один итог шага на вариант: повтор запроса память не накручивает */
        if(!await store.put('ratelimit',{id:'agcid|'+sid+'|hp:'+cid, exp:n0+14*DAY},{ifNotExists:true}).catch(()=>true)) continue;
        try{ await get().learner.record({sid, ref, kind:'attempt', ok:x.ok?1:0, t:n0, check_id:'hp:'+cid, prov:'browser-kernel', rc:1, assist:as}); n++; kcsAt(C,x.k).forEach(q=>kcs.add(q)); if(!x.ok) bad=x.k; }catch(e){} }
      const v=(await get().learner.state(sid)).kc, ds=[...kcs].filter(q=>!DULL.test(q)&&v[q]&&v[q].stab>0).map(q=>v[q].last+v[q].stab*DAY-n0);
      return json(200,{ok:true, n, days:ds.length?Math.max(1,Math.round(Math.min(...ds)/DAY)):null, title:titleOf(C,bad!=null?bad:k)}); }
    fail(400,'Нет такого действия.'); };
  A['GET /api/agent/today']=async(req,S)=>{ const sid=sidOf(S); await gate(sid); await limit('agtd',sid,120,3600); const n0=now(), LR=get().learner, day=Math.floor(n0/DAY), d=String((req.query||{}).d||''); if(d&&!/^(ng|ig)\d$/.test(d)) fail(400,'Нет такого ДЗ.');
    const sn=await LR.snapshot(sid), o=today(sn.S,await LR.state(sid),n0,sid+'|'+day,d); if(o.due&&!o.due.hash) await touch(sid,{t:o.due.t, seed:o.due.seed});
    if(!o.n&&d){ const f=firstOf(d,sid+'|'+day); if(f) o.first=f; }
    else if(!o.n){ const seed=1+T.hash(sid+'|first|'+day)%99999, C=cOf('perp',seed); if(C){ o.first={t:'perp', seed, k:0, title:titleOf(C,0)}; await touch(sid,{t:'perp', seed}); } }
    o.hush=await H.hush(sid); return json(200,Object.assign({ok:true},o)); };
  return H; }
Object.assign(module.exports,{create,register,selfOk});
