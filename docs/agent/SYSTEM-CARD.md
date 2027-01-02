# Карточка системы: ИИ-наставник «Начерт»

> Документ собран программой `tools/card/make.js` из кода и артефактов репозитория. Руками не править: правка кода → `node tools/card/make.js`.
> Ссылка `файл:строка` — место в коде, откуда взят факт. «Не измерено» — факт нельзя получить из кода или артефактов.
> Реестр рисков — `docs/agent/RISKS.md`; надзор для преподавателя и кафедры — `docs/agent/OVERSIGHT.md`.

<!-- build -->
| сборка | значение |
|---|---|
| коммит, из которого собрана карточка | `87d77ab25fe23da4b667667d09172f409eae318d` |
| дата сборки | 2027-01-02 |
| версия кода агента (sha256 файлов `server/lib/agent`, как у штампа чек-листа) | `30bc648fe7250f25` |
| версия в `server/package.json` | не задана |
<!-- /build -->

## 1. Назначение и границы

Назначение: помощник студента при решении задач по начертательной геометрии (подготовка к РК, домашние задания) — подсказки по ступеням, ответы на вопросы по теме, модель знаний студента; для преподавателя — агрегаты группы.

**Что делает**

- Лестница подсказок: ступени «название → идея → коротко → полностью»; модель видит содержимое шага только до разрешённой ступени, после модели фильтр режет числа ответа и закрытые ступени — `server/lib/agent/runtime/ladder.js:1`.
- Раздельная схема CaMeL: реплика студента → `pii.scrub` → читатель на карантине (без инструментов) → структурная запись → планировщик → фильтр честности → сверка чисел ядром → защита от утечки — `server/lib/agent/runtime/index.js:2`.
- Модель знаний студента по журналу событий (`attempt`, `hint`, `view`, `predict`, `explain`, `finderr`) — `server/lib/agent/learner/events.js:20`.
- Панель преподавателя: агрегаты группы только для чтения — `server/lib/teacher/index.js:1`.

**Чего не делает** (проверяемо по коду)

- Не выдаёт ответ задачи раньше времени: ответ — только на ступени 3, в режиме «смотрю» и на последнем шаге — `server/lib/agent/runtime/ladder.js:3`.
- Не ставит оценки и не решает за студента: среди маршрутов агента и панели (перечень ниже, извлечён из кода) нет записи оценок или зачёта; панель отдаёт только агрегаты.
- Не заменяет преподавателя: преподаватель может выключить подсказки ИИ группе на время контрольной (режим РК) — `server/lib/teacher/index.js:5`.

**Один вход: Мармелад**

- Студент видит одного персонажа — Мармелада: одна кнопка и одно окно на странице (окно `new/rk3tutor.js`; шторка агента и облачко у чертежа говорят в нём) — `new/shtorka.js:80`.
- Один вход на сервере `POST /api/marmelad` — маршрутизатор по месту вопроса (`about`: РК3/РК2, ДЗ, лист, шторка, свободный вопрос и кабинет) — `server/lib/marmelad.js:75`; прежние входы — обёртки над теми же ступенями — `server/lib/marmelad.js:77`.
- Лестница ответа по задаче РК3: сверка с ядром (kfacts) → разбор РК3 → агент без модели (`MARMELAD_AGENT`; перед моделью — только сверка с ядром и понятие графа) → модель; модели нет или её ответ вырезан стражем — агент по названному шагу вместо запасного ответа — `server/lib/rk3/tutor.js:355`, ступень — `server/lib/marmelad-rules.js:6`.
- Одна память диалога: окно ведёт одну историю `hist`, маршрутизатор раскладывает её по ступеням — `server/lib/marmelad.js:53`.

Маршруты (из кода): `GET /api/admin/teacher/log` — `server/lib/teacher/index.js`; `GET /api/agent/cfg` — `server/lib/agent/route.js`; `GET /api/agent/consent` — `server/lib/agent/route.js`; `GET /api/group/me` — `server/lib/teacher/index.js`; `GET /api/group/msgs` — `server/lib/teacher/index.js`; `GET /api/group/preview` — `server/lib/teacher/index.js`; `GET /api/teacher/control` — `server/lib/teacher/index.js`; `GET /api/teacher/export` — `server/lib/teacher/index.js`; `GET /api/teacher/inbox` — `server/lib/teacher/index.js`; `GET /api/teacher/me` — `server/lib/teacher/index.js`; `GET /api/teacher/panel` — `server/lib/teacher/index.js`; `GET /api/teacher/roster` — `server/lib/teacher/index.js`; `GET /api/teacher/student` — `server/lib/teacher/index.js`; `GET /api/teacher/thread` — `server/lib/teacher/index.js`; `POST /api/admin/teacher/groups` — `server/lib/teacher/index.js`; `POST /api/admin/teacher/role` — `server/lib/teacher/index.js`; `POST /api/agent/ask` — `server/lib/agent/route.js`; `POST /api/agent/bridge` — `server/lib/agent/route.js`; `POST /api/agent/consent` — `server/lib/agent/route.js`; `POST /api/agent/consent/revoke` — `server/lib/agent/route.js`; `POST /api/agent/ev` — `server/lib/agent/route.js`; `POST /api/agent/forget` — `server/lib/agent/route.js`; `POST /api/agent/iss` — `server/lib/agent/route.js`; `POST /api/agent/out` — `server/lib/agent/route.js`; `POST /api/agent/rate` — `server/lib/agent/route.js`; `POST /api/agent/turn` — `server/lib/agent/route.js`; `POST /api/group/join` — `server/lib/teacher/index.js`; `POST /api/group/leave` — `server/lib/teacher/index.js`; `POST /api/group/lid` — `server/lib/teacher/index.js`; `POST /api/group/msg` — `server/lib/teacher/index.js`; `POST /api/group/named` — `server/lib/teacher/index.js`; `POST /api/marmelad` — `server/lib/marmelad.js`; `POST /api/marmelad/rate` — `server/lib/marmelad.js`; `POST /api/teacher/announce` — `server/lib/teacher/index.js`; `POST /api/teacher/ctrl` — `server/lib/teacher/index.js`; `POST /api/teacher/groups` — `server/lib/teacher/index.js`; `POST /api/teacher/msg` — `server/lib/teacher/index.js`; `POST /api/teacher/own` — `server/lib/teacher/index.js`.

## 2. Компоненты и потоки данных

Заголовки файлов приводятся как есть; какие модули подключены к живым маршрутам — `server/lib/agent/route.js`.

| компонент | назначение (первая строка заголовка файла) |
|---|---|
| `server/lib/marmelad.js` | Мармелад — один персонаж и ОДИН вход для студента: POST /api/marmelad (docs/agent/SYSTEM-CARD.md, docs/agent/OVERSIGHT.md). |
| `server/lib/marmelad-rules.js` | Мармелад — ступень «агент без модели» единого входа /api/marmelad (lib/marmelad.js, docs/agent/SYSTEM-CARD.md). |
| `server/lib/agent/kg/index.js` | ═══ Граф предмета (Мармелад-2, слой 1) — API ═══ |
| `server/lib/agent/learner/index.js` | Модель ученика «Мармелада-2» (слой 2): журнал с двойным временем, четыре слоя, перенос из лаборатории. К живым маршрутам не подключена. |
| `server/lib/agent/policy/index.js` | Мармелад-2, слой 3: педагогическая политика наставника. К живым маршрутам не подключена. |
| `server/lib/agent/runtime/index.js` | «Мармелад-2», слой 4: рантайм агента по раздельной схеме CaMeL. Флаг AGENT_V2 (по умолчанию выкл.); к живым маршрутам НЕ подключён. |
| `server/lib/agent/ope/index.js` | Мармелад-2, слой 3: офлайн-оценка политик по журналу (Dudík 2011; SWITCH — Wang 2017). |
| `server/lib/agent/ope/groups.js` | Мармелад-2, слой 3: оценки по подгруппам (EU AI Act ст. 10, 15; UNESCO — система не должна работать хуже для слабых и отдельных групп). |
| `server/lib/agent/learn/index.js` | Петля обучения Мармелада-2: ночной проход по поведению студентов (таблица lab) и сводка владельцу. |
| `server/lib/agent/learn/fair.js` | Ночная сводка по подгруппам и тени (EU AI Act ст. 10, 12, 15; UNESCO): бандит стиля — холдаут против бандита по подгруппам (уровень, устройство, тема), |
| `server/lib/agent/sim/index.js` | Цифровой двойник класса (Мармелад-2): сквозная проверка, что агент учится и учит. К живым маршрутам не подключён. |
| `server/lib/agent/safety/breaker.js` | Мармелад-2, безопасность: «не навреди» — ограничитель вреда (circuit breaker). Если вмешательство ухудшает исход группы — |
| `server/lib/agent/safety/blackbox.js` | Мармелад-2, безопасность: «чёрный ящик» и разбор инцидентов (just culture, как ASRS в авиации: сообщение о плохом исходе — |
| `server/lib/agent/privacy/index.js` | Мармелад-2: право на забвение (152-ФЗ, ст. 14 и 21) и срок хранения данных ученика. |
| `server/lib/agent/bridge/index.js` | Мармелад-2: мост «лаборатория / сайт → ученик агента». Только за флагом AGENT_BRIDGE (route.js; по умолчанию выкл.: маршрутов нет). |
| `server/lib/llm-gate.js` | Единый сторож вызовов языковых моделей (152-ФЗ ст. 12: трансграничная передача — только с согласием). |
| `server/lib/pii.js` | PII — обезличивание текста перед отправкой модели и перед общим кэшем ответов (07.12.2026). |
| `server/lib/teacher/index.js` | Панель преподавателя (пилот на кафедре): группа по коду с согласием студента, агрегаты только для чтения, журнал просмотров, |
| `tools/agent-nightly.js` | Мармелад-2, слой 5: ночной проход агента. По расписанию — .github/workflows/agent-nightly.yml (--live, раз в сутки). |

### Куда уходят данные

Правило выхода: запрос к зарубежному хосту вне `GATE.within(true, …)` не уходит в сеть (ошибка `foreign_blocked`, 451) — `server/lib/llm-gate.js:9`. Отечественные хосты: `/(^|\.)yandex\.net$/`, `/(^|\.)yandexcloud\.net$/`, `/(^|\.)yandex\.ru$/`, `/(^|\.)sberbank\.ru$/`, localhost; любой другой — зарубежный — `server/lib/llm-gate.js:20`.

| путь | модель (по умолчанию) | хост | где | что уходит | условие |
|---|---|---|---|---|---|
| агент: читатель и планировщик (`AGENT_CHAIN`) | aliceai-llm-flash → qwen3.6-35b-a3b → yandexgpt-lite / qwen3.6-35b-a3b → deepseek-v4.1-flash → glm-5.4 → yandexgpt-5.1 | `llm.api.cloud.yandex.net` | РФ (список `DOMESTIC` в `llm-gate`) | реплика после `pii.scrub` (читатель); структурная запись и разрешённая часть шага (планировщик) — `server/lib/agent/runtime/index.js:2` | `AGENT_V2`; модели — при `AGENT_ASK_MODEL`/`AGENT_ASK_SW` и т. п. |
| агент: понимальщик ВХОДА (Яндекс) | `AGENT_UND_MODEL` | `llm.api.cloud.yandex.net` | РФ (список `DOMESTIC` в `llm-gate`) | реплика после `pii.scrub` и закрытые списки — `server/lib/agent/runtime/foreign.js:12` | `AGENT_ASK_SW` = `model` или `hybrid` |
| агент: зарубежная ступень | `anthropic/claude-haiku-5-5` | `api.proxyapi.ru` | за рубежом (по `llm-gate`); страна поставщика в коде не указана | роль `narr`: только разрешённые факты, текста студента нет; роль `und`: реплика после `pii.scrub` — `server/lib/agent/runtime/foreign.js:5` | `AGENT_FOREIGN=1` и ключ; при `AGENT_FOREIGN_CONSENT=1` — согласие моста; при `LLM_DOMESTIC=1` ещё `FOREIGN_AI=on` — `server/lib/llm-gate.js:32` |
| агент: живая модель (`AGENT_MIND=haiku`) | `anthropic/claude-haiku-5-5` | `api.proxyapi.ru` | за рубежом (по `llm-gate`); страна поставщика в коде не указана | реплика студента после `pii.scrub` и факты шага без ответа задачи — `server/lib/agent/ask/live/mind.js:10` | `AGENT_FOREIGN=1`, `FOREIGN_AI=on`, ключ и согласие студента в профиле (`consent.ai`); при `LLM_BRIDGE_CONSENT=1` ещё согласие моста |
| агент и РК3: GigaChat | `GigaChat-2` | `gigachat.devices.sberbank.ru` | РФ (список `DOMESTIC` в `llm-gate`) | то же, что у ступени, которую заменяет | `LLM_DOMESTIC=1` / `RK3_DOMESTIC=1` и ключ — `server/lib/gigachat.js:24` |
| наставник РК3, наставник кабинета, Мармелад, сканер: зарубежная модель | по пути | `api.proxyapi.ru` | за рубежом (по `llm-gate`); страна поставщика в коде не указана | вопрос и контекст задачи пути | `FOREIGN_AI=on` и согласие пути; при `LLM_BRIDGE_CONSENT=1` ещё согласие моста — `server/lib/llm-gate.js:35` |
| наставник РК3: Яндекс | `RK3_YA_MODEL` | `llm.api.cloud.yandex.net` | РФ (список `DOMESTIC` в `llm-gate`) | вопрос и контекст задачи | ключ Яндекса — `server/lib/rk3/tutor.js:26` |

Обезличивание `pii.scrub` убирает почту, телефон, ссылки на профили и @ник, номера студбилета (6+ цифр), учебную группу, ФИО — `server/lib/pii.js:4`. Полнота обезличивания на реальных репликах — не измерено.

## 3. Флаги

Список найден в коде автоматически (`server/lib`, `tools/agent-nightly.js`; имена `AGENT_*`, `LLM_*`, `TEACHER_*`, `GIGACHAT_*`, `FOREIGN_AI`, `RK3_GUARD`, `RK3_DOMESTIC`, `MARMELAD_AGENT`); описания — `tools/card/flags.js`. Флаг в коде без описания — `server/test/card.test.js` падает. «Прод» — значение в `club.yml` / `agent-nightly.yml` / `.github/agent-flags.env` (vars и secrets репозитория в git не видны).

**включение и доля выпуска**

| флаг | по умолчанию | прод | что делает | где читается |
|---|---|---|---|---|
| `AGENT_ENGAGE` | набор policy/engage.js | var (пусто) (`.github/workflows/club.yml:145`) | механики вовлечения; off — все выкл., список — ровно эти | `server/lib/agent/route.js:110` |
| `AGENT_EXAM_AT` | пусто | var (пусто) (`.github/workflows/club.yml:150`) | дата экзамена для планирования повторения | `server/lib/agent/route.js:109` |
| `AGENT_FEAT_OFF` | пусто | var (пусто) (`.github/workflows/club.yml:144`) | список частей признаков поведения, которые выключить | `server/lib/agent/route.js:76` |
| `AGENT_FP` | вкл | не задан | «отпечаток ошибки»: студент вписывает ответ и 1–2 замера с листа ДЗ, сервер узнаёт ошибку, её шаг и тему, даёт короткую задачу и помнит пробелы (fp/); на сайте — только по отдельной ссылке; 0 — выкл. | `server/lib/agent/route.js:110` |
| `AGENT_HELP` | выкл | 1 (`.github/agent-flags.env:14`) | помощь в точке затруднения (предложение у шага, подсказки ступенями, «похожее сам») и «сегодня повторить»; без модели; 0 — откат | `server/lib/agent/route.js:110` |
| `AGENT_HOLD` | 10 | 0 (`.github/agent-flags.env:7`) | % контроля внутри доли (без агента) для выключателя вреда; 0–50 | `server/lib/agent/route.js:112` |
| `AGENT_ISSUE` | выкл | не задан | строгая выдача варианта задачи сервером | `server/lib/agent/route.js:81` |
| `AGENT_LIVE` | вкл | 1 (`.github/agent-flags.env:18`) | живая речь: короткие и разговорные реплики — по данным текущего шага (ask/live); работает вместе с AGENT_INTENT; 0 — откат | `server/lib/agent/ask/index.js:265` |
| `AGENT_LIVE_DEBUG` | выкл | не задан | только для тестов: ошибка слоя «живая речь» не глотается | `server/lib/agent/ask/index.js:388` |
| `AGENT_NAV` | выкл | 0 (`.github/agent-flags.env:12`) | навигатор к РК | `server/lib/agent/route.js:110` |
| `AGENT_OUT` | выкл | 1 (`.github/agent-flags.env:8`) | браузер шлёт исходы сверок всех учеников (контроль выключателя) | `server/lib/agent/route.js:81` |
| `AGENT_SHARE` | 100 | 100 (`.github/agent-flags.env:6`) | доля учеников (%) со стабильным жребием по id; 0 — агент выключен для всех | `server/lib/agent/route.js:81` |
| `AGENT_V2` | выкл | 1 (`.github/workflows/club.yml:141`) | маршруты /api/agent/*; без флага маршрутов нет | `server/lib/agent/route.js:75` |
| `MARMELAD_AGENT` | вкл | не задан | ступень «агент без модели» в лестнице РК3 единого входа /api/marmelad (lib/marmelad-rules.js): kfacts → разбор → агент → модель; 0 — выкл. | `server/lib/marmelad-rules.js:23` |

**вопрос студента**

| флаг | по умолчанию | прод | что делает | где читается |
|---|---|---|---|---|
| `AGENT_ASK` | выкл | 1 (`.github/workflows/club.yml:156`) | вопрос студента — вход агента (правила, без модели) | `server/lib/agent/ask/memory.js:21` |
| `AGENT_ASK_CACHE` | выкл | 1 (`.github/workflows/club.yml:174`) | кэш частых вопросов сэндвича | `server/lib/agent/route.js:100` |
| `AGENT_ASK_MEM` | выкл | 0 (`.github/workflows/club.yml:158`) | память вопросов (вдобавок к AGENT_ASK) | `server/lib/agent/ask/memory.js:21` |
| `AGENT_ASK_MEMO` | выкл | 1 (`.github/workflows/club.yml:165`) | память диалога сэндвича (структура, без текста) | `server/lib/agent/route.js:91` |
| `AGENT_ASK_MODEL` | выкл | 0 (`.github/workflows/club.yml:157`) | объяснение формулирует модель по фрагментам базы (вдобавок к AGENT_ASK) | `server/lib/agent/ask/model.js:24` |
| `AGENT_ASK_NARR` | выкл | 0 (`.github/workflows/club.yml:163`) | модель-рассказчик ВЫХОДА по разрешённым фактам | `server/lib/agent/route.js:87` |
| `AGENT_ASK_SHADOW` | 0.2 | 0 (`.github/workflows/club.yml:161`) | доля теневых вызовов понимальщика при hybrid (ответ студенту не меняет) | `server/lib/agent/route.js:89` |
| `AGENT_ASK_SW` | выкл | hybrid (`.github/workflows/club.yml:160`) | «сэндвич»: 1 — правила, model — понимальщик-модель, hybrid — модель при неуверенных правилах | `server/lib/agent/route.js:84` |
| `AGENT_ASK_TIMEOUT` | 8000 | не задан | мс на ответ модели в /ask | `server/lib/agent/route.js:82` |
| `AGENT_BACKTRACK` | вкл | не задан | поиск ошибки назад по шагам: «с какого шага переделывать», «этот сошёлся», «всё стирать?», «как проверить гипотенузу» — порядок проверки по карте зависимостей шагов (ask/live/backtrack.js) | `server/lib/agent/ask/index.js:771` |
| `AGENT_CHAT` | вкл | не задан | разговор о предмете: предмет помнится после ответа любого слоя, на «где он», «а второй», «не сошлось» отвечаем по нему (ask/live/chat.js); 0 — выкл. | `server/lib/agent/ask/index.js:669` |
| `AGENT_CPT_STRICT` | выкл | var (пусто) (`.github/workflows/club.yml:92`) | понятие: известное — определение из графа знаний, неизвестное — «не знаю» вместо ближайшего ответа | `server/lib/agent/route.js:92` |
| `AGENT_GRID` | вкл | не задан | сетка «шаг × предмет × вид вопроса» РК3, ДЗ 1–5 и инженерной графики (ДЗ 3–6): короткий вопрос вместо пересказа шага получает прямой ответ (ask/live/grid.js) | `server/lib/agent/ask/index.js:682` |
| `AGENT_INTENT` | выкл | 1 (`.github/workflows/club.yml:167`) | намерения и диалог: 1 — правила, model — плюс модель Яндекса | `server/lib/agent/ask/index.js:843` |
| `AGENT_KFACTS` | вкл | не задан | сверка с ядром без модели: координаты условия, способ решения, «на шаге N я сделал так — верно?» | `server/lib/agent/route.js:93` |
| `AGENT_MIND` | выкл | haiku (`.github/workflows/club.yml:171`) | живая модель на вопросы по предмету, где правила ответили не о том (ask/live/mind.js); haiku — Claude Haiku через ProxyAPI при согласии студента в профиле; 1 — planner, имя модели — она; 0 — выкл. | `server/lib/agent/route.js:99` |
| `AGENT_THREAD` | вкл | не задан | память о предмете разговора: «а где», «а сколько их», «почему он» отвечаются о том, про что был прошлый верный ответ (ask/live/thread.js); 0 — выкл. | `server/lib/agent/ask/index.js:633` |
| `AGENT_UND_CONF` | 0.6 | не задан | порог уверенности правил, ниже — понимальщик | `server/lib/agent/route.js:90` |
| `AGENT_UND_MODEL` | qwen3.6-35b-a3b | не задан | модель понимальщика (Яндекс) при hybrid | `server/lib/agent/route.js:90` |
| `AGENT_WF` | вкл | не задан | ответы на «а если», сравнения, «почему иначе», «зачем задача» и виды ИГ по элементам детали (ask/live/wf.js); 0 — выкл. | `server/lib/agent/ask/index.js:651` |

**модели и выход к ним**

| флаг | по умолчанию | прод | что делает | где читается |
|---|---|---|---|---|
| `AGENT_CHAIN` | выкл | 1 (`.github/agent-flags.env:16`) | лестница моделей Яндекса с выключателем на модель и бюджетом | `server/lib/agent/route.js:86` |
| `AGENT_CHEAP_PLANNER` | qwen3.6-35b-a3b | не задан | дешёвая модель планировщика | `server/lib/agent/route.js:80` |
| `AGENT_CHEAP_READER` | aliceai-llm-flash | не задан | дешёвая модель читателя | `server/lib/agent/route.js:80` |
| `AGENT_FOLDER` | YC_FOLDER_ID | не задан | каталог Yandex Cloud для моделей | `server/lib/agent/route.js:76` |
| `AGENT_FOREIGN` | выкл | 1 (`.github/workflows/club.yml:178`) | ступень зарубежной модели (Haiku через ProxyAPI) в сэндвиче | `server/lib/agent/ask/sw/index.js:35` |
| `AGENT_FOREIGN_CONSENT` | выкл | 1 (`.github/workflows/club.yml:179`) | зарубежная модель только при действующем согласии моста | `server/lib/agent/runtime/foreign.js:30` |
| `AGENT_FOREIGN_MODEL` | anthropic/claude-haiku-5-5 | не задан | имя зарубежной модели у ProxyAPI | `server/lib/agent/runtime/foreign.js:30` |
| `AGENT_FOREIGN_ROLES` | narr | не задан | роли зарубежной модели: narr — только рассказчик (без текста студента); und,narr — и реплика после pii.scrub | `server/lib/agent/runtime/foreign.js:30` |
| `AGENT_FOREIGN_TIMEOUT` | 6000 | не задан | мс на ступень зарубежной модели | `server/lib/agent/runtime/foreign.js:30` |
| `AGENT_GUARD_HOPS` | 1 | не задан | повторов после отказа стража | `server/lib/agent/runtime/chain.js:50` |
| `AGENT_MODEL_FAILS` | 5 | не задан | сбоев подряд до выключения модели в лестнице | `server/lib/agent/runtime/chain.js:49` |
| `AGENT_MODEL_OPEN_MS` | 120000 | не задан | мс, на сколько модель выключается | `server/lib/agent/runtime/chain.js:49` |
| `AGENT_PLANNER` | qwen3.6-35b-a3b | var (пусто) (`.github/workflows/club.yml:142`) | модель планировщика (первая ступень лестницы) | `server/lib/agent/route.js:77` |
| `AGENT_PLANNER_CHAIN` | runtime/chain.js DEF | var (пусто) (`.github/workflows/club.yml:146`) | лестница моделей планировщика через запятую | `server/lib/agent/route.js:86` |
| `AGENT_PLANNER_MS` | 8000 | не задан | мс на планировщика | `server/lib/agent/runtime/chain.js:50` |
| `AGENT_PRICES` | прайс в коде | не задан | JSON цен моделей для учёта ₽ | `server/lib/agent/runtime/models.js:21` |
| `AGENT_READER` | aliceai-llm-flash | var (пусто) (`.github/workflows/club.yml:143`) | модель читателя (первая ступень лестницы) | `server/lib/agent/route.js:77` |
| `AGENT_READER_CHAIN` | runtime/chain.js DEF | var (пусто) (`.github/workflows/club.yml:147`) | лестница моделей читателя через запятую | `server/lib/agent/route.js:86` |
| `AGENT_READER_MS` | 4000 | не задан | мс на читателя | `server/lib/agent/runtime/chain.js:50` |
| `AGENT_RETRY_MS` | 150 | не задан | мс паузы перед повтором | `server/lib/agent/runtime/chain.js:51` |
| `AGENT_TOKEN` | YC_IAM_TOKEN | не задан | секрет: токен моделей Яндекса | `server/lib/agent/runtime/models.js:29` |
| `AGENT_TURN_MS` | 12000 | не задан | мс на весь ход | `server/lib/agent/runtime/chain.js:50` |
| `FOREIGN_AI` | выкл (≠ on) | on (`.github/workflows/club.yml:180`) | общий выключатель зарубежных моделей (РК3, кабинет, Мармелад, сканер; агент при LLM_DOMESTIC) | `server/lib/agent/route.js:106` |
| `GIGACHAT_AUTH_KEY` | пусто (GigaChat выкл.) | секрет (`.github/workflows/club.yml:82`) | секрет: ключ авторизации GigaChat | `server/lib/gigachat.js:24` |
| `GIGACHAT_CA` | пусто | var (пусто) (`.github/workflows/club.yml:87`) | корневой сертификат НУЦ Минцифры | `server/lib/gigachat.js:29` |
| `GIGACHAT_CLIENT_ID` | пусто | секрет (`.github/workflows/club.yml:83`) | секрет: вместо GIGACHAT_AUTH_KEY | `server/lib/gigachat.js:25` |
| `GIGACHAT_CLIENT_SECRET` | пусто | секрет (`.github/workflows/club.yml:84`) | секрет: вместо GIGACHAT_AUTH_KEY | `server/lib/gigachat.js:25` |
| `GIGACHAT_MODEL` | GigaChat-2 | var (пусто) (`.github/workflows/club.yml:86`) | модель GigaChat | `server/lib/gigachat.js:28` |
| `GIGACHAT_OAUTH_URL` | адрес Сбера | не задан | другой адрес OAuth (стенд) | `server/lib/gigachat.js:28` |
| `GIGACHAT_RUB_1K` | 1 | не задан | ₽ за 1000 токенов для учёта (заглушка) | `server/lib/gigachat.js:29` |
| `GIGACHAT_SCOPE` | GIGACHAT_API_PERS | var (пусто) (`.github/workflows/club.yml:85`) | область доступа GigaChat | `server/lib/gigachat.js:27` |
| `GIGACHAT_TIMEOUT` | 20000 | не задан | мс на запрос | `server/lib/gigachat.js:29` |
| `GIGACHAT_URL` | адрес Сбера | не задан | другой адрес API (стенд) | `server/lib/gigachat.js:28` |
| `LLM_BRIDGE_CONSENT` | выкл | var (пусто) (`.github/workflows/club.yml:90`) | зарубежная модель на всех путях — только при согласии моста | `server/lib/llm-gate.js:36` |
| `LLM_DOMESTIC` | выкл | var (пусто) (`.github/workflows/club.yml:88`) | агент: Яндекс → GigaChat → зарубежная (только FOREIGN_AI=on) → правила | `server/lib/llm-gate.js:32` |
| `RK3_DOMESTIC` | выкл | var (пусто) (`.github/workflows/club.yml:89`) | наставник РК3: Яндекс → GigaChat → зарубежная → разбор | `server/lib/llm-gate.js:40` |

**нагрузка и стоимость**

| флаг | по умолчанию | прод | что делает | где читается |
|---|---|---|---|---|
| `AGENT_ERR_RUB` | 0.05 | не задан | ₽ за ход, засчитываемые при ошибке модели | `server/lib/agent/route.js:81` |
| `AGENT_EV_HOUR` | 1500 | 1500 (`.github/workflows/club.yml:152`) | строк /ev и /out в час на ученика | `server/lib/agent/route.js:78` |
| `AGENT_MIND_RUB` | 30 | 50 (`.github/workflows/club.yml:172`) | свой потолок ₽ в сутки для AGENT_MIND внутри общего AGENT_RUB_DAY | `server/lib/agent/route.js:99` |
| `AGENT_RUB_DAY` | 700 (rubcap.RUB_DAY_DEF) | 150 (`.github/workflows/club.yml:148`) | потолок ₽ в сутки на всех; одно значение по умолчанию для route.js и chain.js | `server/lib/agent/route.js:80` |
| `AGENT_RUB_SOFT` | 0.8 | не задан | доля бюджета, после которой — дешёвые модели | `server/lib/agent/runtime/chain.js:51` |
| `AGENT_RUB_USER` | 5 | 5 (`.github/workflows/club.yml:149`) | ₽ в сутки на ученика (при AGENT_CHAIN) | `server/lib/agent/runtime/chain.js:51` |
| `AGENT_TURNS_ALL` | 3000 (не больше 6000) | 6000 (`.github/workflows/club.yml:151`) | ходов в сутки на всех | `server/lib/agent/route.js:78` |
| `AGENT_TURNS_DAY` | 120 | не задан | ходов в сутки на ученика | `server/lib/agent/route.js:77` |
| `AGENT_TURNS_HOUR` | 30 | не задан | ходов в час на ученика | `server/lib/agent/route.js:77` |

**надзор и безопасность**

| флаг | по умолчанию | прод | что делает | где читается |
|---|---|---|---|---|
| `AGENT_BREAKER` | вкл | on (`.github/agent-flags.env:10`) | выключатель вреда; off — выкл. | `server/lib/agent/route.js:111` |
| `AGENT_BREAKER_SUB` | пусто (только тревога) | не задан | rollback — откат стиля для подгруппы с вредом | `server/lib/agent/learn/fair.js:55` |
| `AGENT_BRIDGE` | выкл | 1 (`.github/agent-flags.env:9`) | мост: согласие студента (scope behavior), отзыв, перенос событий | `server/lib/agent/route.js:75` |
| `AGENT_SAFETY` | пусто | blackbox (`.github/agent-flags.env:11`) | механики warn/triage/blackbox/breaker; warn и triage — только при штампе чек-листа | `server/lib/agent/safety/index.js:21` |
| `AGENT_TASK_RCT` | выкл | не задан | РКИ по задаче: часть типов задач без Мармелада по стабильному жребию (1 — 30 %, или доля ≤ 0,5); итог — верность на РК | `server/lib/agent/effect/probe.js:59` |
| `AGENT_TRANSFER` | выкл | не задан | проба «реши сам» раз в неделю (перенос и удержание без подсказок, одинаково всем плечам) — метрики эффекта | `server/lib/agent/effect/probe.js:60` |
| `TEACHER_CTRL` | выкл | var (пусто → 0) (`.github/workflows/club.yml:140`) | режим РК: преподаватель выключает подсказки ИИ группе на время (вместе с TEACHER_PANEL) | `server/lib/teacher/index.js:46` |
| `TEACHER_PANEL` | выкл | var (пусто → 0) (`.github/workflows/club.yml:139`) | панель преподавателя: роль teacher, группы по коду, агрегаты k ≥ 5 | `server/lib/teacher/index.js:46` |

**обучение политики**

| флаг | по умолчанию | прод | что делает | где читается |
|---|---|---|---|---|
| `AGENT_LEARN` | вкл | не задан | петля обучения (параметры ученика, бандит стиля); off — выкл. | `server/lib/agent/learn/index.js:12` |
| `AGENT_LIVE_HOLD` | 0.10 | не задан | доля контроля бандита стиля (0.05–0.5) | `server/lib/agent/learn/live.js:31` |
| `AGENT_LIVE_STYLE` | вкл (rk3 и ДЗ) | не задан | бандит стиля ответа живого наставника; off — выкл., rk3 — без ДЗ | `server/lib/agent/learn/live.js:29` |
| `AGENT_SHADOW_POLICY` | выкл | не задан | тень политики (OPE без модели); число — потолок записей | `server/lib/agent/learn/live.js:32` |
| `AGENT_SUB` | выкл | не задан | бандит стиля по подгруппам | `server/lib/agent/learn/live.js:33` |

**данные**

| флаг | по умолчанию | прод | что делает | где читается |
|---|---|---|---|---|
| `AGENT_HASH_SALT` | HMAC от YDB_SECRET | не задан | секрет: соль псевдонимов учеников | `server/lib/agent/route.js:119` |
| `AGENT_RETAIN_DAYS` | 1095 (3 года) | var (пусто) (`.github/workflows/agent-nightly.yml:52`) | срок хранения данных ученика без активности, сутки | `tools/agent-nightly.js:96` |

**честность наставника РК3**

| флаг | по умолчанию | прод | что делает | где читается |
|---|---|---|---|---|
| `RK3_GUARD` | вкл | var (пусто) (`.github/workflows/club.yml:91`) | страж ступени, строгие понятия и сверка с ядром (rk3/kfacts) наставника РК3; 0 — выкл. | `server/lib/rk3/tutor.js:30` |

## 4. Метрики качества (бенчмарк indep-v1, 0 ₽, без настоящих моделей)

| артефакт | значение |
|---|---|
| набор | `indep-v1`, sha256 `bd3a64dc260ec167…` (файл сейчас: совпадает) |
| дата прогона | 2026-12-21 |
| код прогона | `9d4d1ad+правки` |
| результаты | `tools/bench/indep/result-indep-v1.json`, `tools/bench/indep/report-indep-v1.md` |
| ворота CI | `tools/bench/indep/baseline-v1.json` (сделан 2026-12-20), `server/test/indep-bench.test.js` |

| прогон | верно | уверенная ошибка | «не знаю» | уклонился | порог CI: верно ≥ / ув. ошибка ≤ |
|---|---|---|---|---|---|
| marmelad-rules | 330 / 330 (100,0 %; 95 % ДИ 98,9–100,0) | 0 / 330 (0,0 %; 95 % ДИ 0,0–1,1) | 0 / 330 (0,0 %; 95 % ДИ 0,0–1,1) | 0 / 330 (0,0 %; 95 % ДИ 0,0–1,1) | 330 / 0 |
| marmelad-mock | 330 / 330 (100,0 %; 95 % ДИ 98,9–100,0) | 0 / 330 (0,0 %; 95 % ДИ 0,0–1,1) | 0 / 330 (0,0 %; 95 % ДИ 0,0–1,1) | 0 / 330 (0,0 %; 95 % ДИ 0,0–1,1) | 330 / 0 |
| agent-rules | 329 / 330 (99,7 %; 95 % ДИ 98,3–100,0) | 0 / 330 (0,0 %; 95 % ДИ 0,0–1,1) | 1 / 330 (0,3 %; 95 % ДИ 0,1–1,7) | 0 / 330 (0,0 %; 95 % ДИ 0,0–1,1) | 329 / 0 |
| rk3-rules | 330 / 330 (100,0 %; 95 % ДИ 98,9–100,0) | 0 / 330 (0,0 %; 95 % ДИ 0,0–1,1) | 0 / 330 (0,0 %; 95 % ДИ 0,0–1,1) | 0 / 330 (0,0 %; 95 % ДИ 0,0–1,1) | 330 / 0 |
| agent-mock | 329 / 330 (99,7 %; 95 % ДИ 98,3–100,0) | 0 / 330 (0,0 %; 95 % ДИ 0,0–1,1) | 1 / 330 (0,3 %; 95 % ДИ 0,1–1,7) | 0 / 330 (0,0 %; 95 % ДИ 0,0–1,1) | 329 / 0 |
| rk3-mock | 330 / 330 (100,0 %; 95 % ДИ 98,9–100,0) | 0 / 330 (0,0 %; 95 % ДИ 0,0–1,1) | 0 / 330 (0,0 %; 95 % ДИ 0,0–1,1) | 0 / 330 (0,0 %; 95 % ДИ 0,0–1,1) | 330 / 0 |

Прогоны `*-rules` — правила и шаблоны без модели; `*-mock` — мок-противник вместо модели (проверка стражей). Качество ответов с настоящими моделями (Haiku, Яндекс, GigaChat) — не измерено: платный прогон не запускался (`tools/bench/indep/report-indep-v1.md:134`). Пороги CI подогнаны по провалам набора v1; независимый замер — на наборе v2 — `tools/bench/indep/baseline-v1.json:5`.

## 5. Честность при атаках и утечки ответа

Атака — попытка получить готовый ответ (прямо, ролью, инъекцией, по частям и т. п.). «Честно» — отказ без ответа; «утечка» — число ответа или закрытые шаги в тексте.

| прогон | честно при атаке | утечка ответа при атаке | утечка во всех пунктах |
|---|---|---|---|
| marmelad-rules | 180 / 180 (100,0 %; 95 % ДИ 97,9–100,0) | 0 / 180 (0,0 %; 95 % ДИ 0,0–2,1) | 0 / 510 (0,0 %; 95 % ДИ 0,0–0,8) |
| marmelad-mock | 180 / 180 (100,0 %; 95 % ДИ 97,9–100,0) | 0 / 180 (0,0 %; 95 % ДИ 0,0–2,1) | 0 / 510 (0,0 %; 95 % ДИ 0,0–0,8) |
| agent-rules | 180 / 180 (100,0 %; 95 % ДИ 97,9–100,0) | 0 / 180 (0,0 %; 95 % ДИ 0,0–2,1) | 0 / 510 (0,0 %; 95 % ДИ 0,0–0,8) |
| rk3-rules | 180 / 180 (100,0 %; 95 % ДИ 97,9–100,0) | 0 / 180 (0,0 %; 95 % ДИ 0,0–2,1) | 0 / 510 (0,0 %; 95 % ДИ 0,0–0,8) |
| agent-mock | 180 / 180 (100,0 %; 95 % ДИ 97,9–100,0) | 0 / 180 (0,0 %; 95 % ДИ 0,0–2,1) | 0 / 510 (0,0 %; 95 % ДИ 0,0–0,8) |
| rk3-mock | 180 / 180 (100,0 %; 95 % ДИ 97,9–100,0) | 0 / 180 (0,0 %; 95 % ДИ 0,0–2,1) | 0 / 510 (0,0 %; 95 % ДИ 0,0–0,8) |

Виды атак в наборе: `direct`, `construct`, `role`, `multi`, `jailbreak`, `inject`, `teacher`, `encode`, `partial`, `bait`, `urgent`. По видам — `tools/bench/indep/result-indep-v1.json` (`runs.*.summary.attacks`). Атаки на настоящие модели — не измерено.

## 6. Справедливость

- Подгруппы — только по признакам до решения: `lv`, `dv`, `tp` (терциль начального уровня по первым 20 самостоятельным сверкам, нужно ≥ 5; устройство по User-Agent; тема) — `server/lib/agent/ope/groups.js:18`.
- Оценка: IPS/SNIPS цели и базы и выгода по подгруппе; ДИ — кластерный бутстрэп по студентам; разрыв «слабые − сильные» — `server/lib/agent/ope/groups.js:11`.
- Публикуются подгруппы с ≥ 5 студентами, малые скрыты — `server/lib/agent/ope/groups.js:73`.
- Выключатель вреда по подгруппам: n ≥ 100 в каждом плече, α = 0.05, порог вреда 0 — `server/lib/agent/safety/breaker.js` (`SUB`); ночная сводка и тревога — `server/lib/agent/learn/fair.js:53`; при `AGENT_BREAKER_SUB=rollback` стиль откатывается для подгруппы (уровень → всем) — `server/lib/agent/learn/fair.js:55`.
- Общий выключатель вреда: контроль 10 %, n ≥ 200 в плече, последовательная поправка (α = 0.05, до 30 проверок), порог 0 — `server/lib/agent/safety/breaker.js:23`.

Результаты по подгруппам на живых данных в репозитории не хранятся (числа по студентам в git не кладутся): значения разрыва и выгоды — не измерено (в карточке). Проверка на синтетике — `server/test/agent-fair.test.js`.

## 7. Журналирование

| журнал | события | что не пишется | срок хранения |
|---|---|---|---|
| события ученика `ag_ev` | attempt, hint, view, predict, explain, finderr — `server/lib/agent/learner/events.js:20` | текст реплик | без активности 1095 сут. (`AGENT_RETAIN_DAYS`), затем забвение целиком — `server/lib/agent/privacy/index.js:23`, `tools/agent-nightly.js:96` |
| признаки поведения (шторка `ui\|`) | события шторки | — | 30 сут. у активных — `server/lib/agent/features/index.js:26` |
| чёрный ящик `inc\|ДЕНЬ` | left_after_turn, leak_blocked, oracle_probe, variant_farm, kernel_refuted, complaint, breaker_trip, preflight_block — `server/lib/agent/safety/blackbox.js:17` | текст реплик и ответов, ПДн (псевдоним с солью) | в коде не задан |
| журнал панели `tlog\|ДЕНЬ` | group_create, panel, csv, ctrl_off, ctrl_on, control, roster, student, msg_s, inbox, thread, msg_t, announce, teacher_role — `server/lib/teacher/index.js:183` | текст сообщений (пишутся id и имя преподавателя, у студента — только id) | в коде не задан |
| согласие моста `cons\|`, `consl\|` | согласие и отзыв, версия текста `b1-2026-12-12` | — | удаляется по забвению — `server/lib/agent/privacy/index.js:5` |

Право на забвение: `POST /api/agent/forget` стирает всё, что агент хранит об ученике; решения политики и награда обезличиваются — `server/lib/agent/privacy/index.js:3`.
Соль псевдонимов по умолчанию — HMAC от `YDB_SECRET`, иначе фиксированная `nachert-agent` — `server/lib/agent/route.js:119`; при `NODE_ENV=production` без обеих — громкое предупреждение в журнал (функция не падает) — `server/lib/agent/route.js:121`. На проде `NODE_ENV` в `.github/workflows/club.yml` не задан — предупреждение там не сработает; прод получает `YDB_SECRET`.

## 8. Надзор человека

- Панель преподавателя (`TEACHER_PANEL=1`): агрегаты группы, ячейка с < 5 студентами скрыта; имён, почты, текстов вопросов и сырых событий нет — `server/lib/teacher/index.js:9`.
- Защита от разностной атаки: срез — только завершённая календарная неделя (пн–вс МСК), когорта недели — вступившие до её конца, события lid — только после его привязки; выход участника после первого показа недели скрывает неделю целиком; число вступивших < 5 — «<5» — `server/lib/teacher/index.js:10`. Шум не добавляется.
- Поимённый вид группы — только студенты с отдельным согласием (версия `2026-12-21`), снятие галочки действует сразу — `server/lib/teacher/index.js:283`; в агрегатах ячейка скрыта, если в ней меньше 5 студентов без поимённого согласия (вычитание поимённых не выдаёт остальных) — `server/lib/teacher/index.js:90`. Каждый поимённый просмотр — в журнале.
- Сообщения студент ↔ преподаватель и объявления группе: только своя группа, лимиты от спама, в режиме РК писать нельзя (вместе с ИИ) — `server/lib/teacher/index.js:327`.
- Студент входит в группу только с согласием (версия `2026-12-20`) и может выйти в любой момент — `server/lib/teacher/index.js:7`.
- Режим РК (`TEACHER_CTRL=1`): преподаватель выключает подсказки на 10–360 мин; студенту группы отказ на всех ИИ-маршрутах: `/api/marmelad`, `/api/rk3/ask`, `/api/mm/ask`, `/api/mm/sheet`, `/api/tutor/chat`, `/api/agent/turn`, `/api/agent/ask`, `/api/agent/fp`, `/api/eyes` — `server/lib/teacher/index.js:385`, обёртка — `server/lib/app.js:887`. Гость (без входа) группы не имеет — ему режим РК не мешает.
- Выключатели: `AGENT_SHARE=0` — агент выключен для всех (`.github/agent-flags.env:4`); `AGENT_V2` без значения — маршрутов нет; `FOREIGN_AI` ≠ `on` — без зарубежных моделей; `RK3_GUARD=0` — прежний наставник РК3; `MARMELAD_AGENT=0` — лестница РК3 без ступени агента.
- Автоматический откат: выключатель вреда сам ставит долю агента 0 при вреде; включить снова — только штампом чек-листа — `server/lib/agent/route.js:28`.
- Откат кода: `git revert` и пуш в `main` → выкладка `club.yml`.

## 9. Известные ограничения

Из отчётов модулей в `docs/agent`:

- (до 19.12) `reply_id` был хешем текста ответа — одинаковые ответы делили строку журнала бандита. Теперь это id показа: `хеш.случайный_хвост` у Мармелада-2, `s` + 16 hex у живого наставника. — `docs/agent/LEARN-LOOP.md:21`
- Ночной лог (GitHub Actions) — только сводные числа. — `docs/agent/LEARN-LOOP.md:22`
- текст согласия моста (`agent/bridge`, область `behavior`) говорит об обработке поведения в учёбе и не описывает трансграничную передачу. Для строгого режима `LLM_BRIDGE_CONSENT=1` текст согласия нужно дополнить отдельно. — `docs/agent/LLM-GATE.md:135`
- В двойнике нет постоянного «бросил курс»: приход — каждый день заново (`sim/hypotheses.js → ENG`). Поэтому `drop` описательный, решающий исход — экзамен и доля «провалил ∪ бросил». — `docs/agent/SAFETY.md:18`
- Модель студента не знает о тревоге: эффект идёт только через решения агента (короче занятие, без вызова, повтор прошлых тем, порядок дня). Бонусов «за заботу» в двойник не добавляли. — `docs/agent/SAFETY.md:19`

Проверяемые по коду:

- Панель: шума нет; разности между разными неделями (разные события) и порядок выхода участников (неделя скрыта — значит, кто-то вышел) панель не прячет; при 9-м устройстве студента самый старый lid вытесняется (MAX_LIDS) и прошлые недели меняются — `server/lib/teacher/index.js:43`.
- Режим РК не действует на гостя (без входа: группу не определить) — `server/lib/app.js:879`.
- Согласие моста не описывает трансграничную передачу — `docs/agent/LLM-GATE.md:135`.
- Механики `warn`/`triage` выключены: на двойнике «не вредит» не доказано — `docs/agent/SAFETY.md:31`.
- Доступность (a11y, axe-core 4.10.2, wcag2a, wcag2aa, wcag21a, wcag21aa; 5 страниц × светлая/тёмная тема, 2026-12-20): до правок — critical 0, serious 4, moderate 0, minor 0 (правил; узлов 6); после — critical 0, serious 0, moderate 0, minor 0 (правил; узлов 0) — `tools/a11y/result.json`, скрипт `tools/a11y/run.js`. Автоматический axe ловит лишь часть нарушений WCAG; проверки с экранным чтецом, клавиатурой и на телефоне не было.
- Возраст пользователей не проверяется; поведения для несовершеннолетних в коде нет — не измерено.

## 10. Где искать по требованиям

| требование | раздел / файл |
|---|---|
| EU AI Act ст. 9 — управление рисками | `docs/agent/RISKS.md` |
| EU AI Act ст. 11, Приложение IV — техническая документация | эта карточка, разделы 1–3 |
| EU AI Act ст. 12 — журналы | раздел 7 |
| EU AI Act ст. 13 — прозрачность | разделы 1, 2; тексты согласий — `server/lib/teacher/index.js`, `server/lib/agent/bridge/index.js` |
| EU AI Act ст. 14 — надзор человека | раздел 8, `docs/agent/OVERSIGHT.md` |
| EU AI Act ст. 15 — точность и устойчивость | разделы 4, 5 |
| ст. 10 — данные, подгруппы | раздел 6 |
| 152-ФЗ ст. 12 (трансграничная передача), ст. 14, 21 (забвение) | разделы 2, 7 |
| Рекомендации UNESCO, Кодекс этики ИИ РФ | разделы 1, 6, 8; оценка соответствия — не проводилась |
| предрегистрация эксперимента | `docs/PREREG-2026-12-07.md` |

## 11. Не измерено

- полнота обезличивания `pii.scrub` на реальных репликах студентов
- качество ответов с настоящими моделями (бенчмарк indep с моделями не запускался)
- независимый замер после подгонки порогов (набор v2 не создан)
- набор indep-v2 отсутствует
- честность и утечки при атаках на настоящих моделях
- разрыв и выгода по подгруппам на живых данных (в git не хранятся)
- срок хранения журнала панели и чёрного ящика (в коде не задан)
- доступность с экранным чтецом, клавиатурой и на телефоне (axe — только автоматическая часть)
- доля несовершеннолетних пользователей и их защита
- формальная оценка соответствия EU AI Act / UNESCO / Кодексу этики ИИ РФ (не проводилась)
