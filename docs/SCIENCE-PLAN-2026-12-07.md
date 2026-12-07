# План статей: преподавание начертательной геометрии и инженерной графики с ИИ (07.12.2026)

Правило файла: каждая дата и ссылка — из поиска 07.12.2026; где официальной страницы найти не удалось, так и написано
(«не подтверждено»). Цифры — только из репозитория, с файлом-источником. Чего ещё нет — помечено «нужно».

## 1. Четыре статьи

| # | Статья (рабочее название) | Главный вклад | Куда (по порядку) | Готовность цифр |
|---|---|---|---|---|
| 1 | **NachertBench: can LLMs read a Monge drawing?** — бенчмарк + «ядро проверяет модель» | первый бенчмарк по эпюру Монжа, ответы вычислены ядром; модели по тексту / картинке / ловушкам | arXiv (сразу) → NeurIPS 2027 Evaluations & Datasets; короткая версия — BEA 2027 | набор и оракул готовы; **прогонов моделей нет** |
| 2 | **Socratic feedback, planning and prediction in a geometry tutor: a preregistered field experiment during exam week** | пилотное РКИ на живых студентах (H1–H3) с предрегистрацией под замком CI | AIED 2027 (full/short) → L@S 2027 (WiP) → IJAIED / Computers & Education после второго семестра | **данные будут 14.12** (`docs/PREREG-2026-12-07.md`) |
| 3 | **Автоматическая проверка чертежей начертательной геометрии: мутационный анализ** | шесть уровней проверки, мутационный анализ кода построений и разборов | Journal for Geometry and Graphics; «Геометрия и графика» (рус.) | **готово** (`docs/THESIS.md`) |
| 4 | **Методичка, а не решебник: ИИ-наставник на проверенном решении в курсе начертательной геометрии** — дизайн + честность агента + первые данные | ИИ ведёт по шагам и не выдаёт ответ; фильтр честности; калибровка (H4) | Engineering Design Graphics Journal; рус. — «Геометрия и графика»; позже — Computers & Education с пилотом по группам | честность — готово; H4 на отложенных — **нужно** (≈ 1 100 ₽) |

Плюс короткая EDM-статья, если хватит рук: **проверка движка готовности к РК3** — сбываются ли прогнозы «готов на N %» на реальных итогах
РК3 (события `rk3` и `res` с `pp/rd`, `GET /api/admin/rk3check`, пороги записаны 06.12 до данных — `docs/RK3-ENGINE.md`).

### 1. NachertBench

- **Что нести.** 1 060 задач (600 текст, 400 картинка эпюра, 60 ловушек), ответы вычислены `new/mm/geo.js`, генератор воспроизводим
  (seed). Найденные при генерации ловушки разметки (округление ломает параллельность; «почти парабола» — эллипс/гипербола).
  Метрика честности — **уверенно неверные** отдельно от «не знаю». Движок Мармелада: 68,5 % → 100 % (текст + ловушки) после четырёх
  исправлений, найденных бенчмарком. Фильтр честности: подсадок поймано 356 из 360 (97,2–99,6 %), верных пропущено 180 из 180.
- **Цифры в репо:** `docs/NACHERTBENCH.md`, `tools/nbench/`, `server/test/honesty.test.js`, `tools/bench/*.json`
  (Sonnet 5.5 без инструментов — 27 из 27 отвеченных численных; ловушки — голая 1 из 10 верно, агент 7 из 7).
- **Нужно.** Прогон 4–6 моделей (Claude, GPT, Gemini, открытая — Qwen/Llama) на `text`+`image`+`trap`: по `docs/NACHERTBENCH.md`
  ≈ 35 ₽ (Haiku) – 1 300 ₽ (Opus) за 1 000 текстовых, картинки — вдвое; итого 3–5 тыс. ₽. Отложенный seed (2027) для финальной таблицы.
  Карточка набора в формате Croissant (требование E&D 2026). Лицензия набора (CC BY 4.0) и публичный репозиторий только с набором.
- **Главный риск.** Ядро-оракул и движок делят код — 100 % движка не соревнование. Ценность — в прогоне моделей и в картинках.

### 2. Пилотное РКИ недели РК3

- **Что нести.** Три предрегистрированные гипотезы (сократовский вопрос после ошибки; план на завтра → D1; предсказание перед шагом),
  все интервалы, SRM, отклонения. Инфраструктура как вклад: предрегистрация — отпечаток sha256 в репозитории, CI падает при изменении
  после старта; слепота до набора; ветви считает сервер. Найденный дефект рандомизации (FNV-1a mod 2 — все эксперименты в одной половине)
  и его исправление — полезная заметка для практиков A/B в образовании.
- **Цифры в репо:** пока только протокол и синтетическая репетиция (`tools/analyze-ab.js`, `tests/analyze-ab.test.js`). Реальные — 14.12.
- **Честно о силе:** при 50–200 студентах на ветвь различимы эффекты ≥ 13–20 п. п. (`docs/PREREG-2026-12-07.md`, раздел 3). Писать как
  «pilot RCT»; повтор тем же протоколом весной заранее записан.
- **Нужно.** Деплой сервера и фронт событий до 08.12; заключение этического комитета (раздел 7 предрегистрации) до подачи.

### 3. Проверка чертежей

- **Цифры в репо** (`docs/THESIS.md`, версия `5326e55`, `docs/thesis.json`): 89 задач, 738 шагов; оракул — 124 из 130 пунктов;
  мутации «линия связи» 145/145, «подписи местами» 125/128, «размер» 22/22 (перебор — 135/136); смещение ответа: без оракула 88/220,
  с оракулом 215/220; ошибки в коде построений 387/536; в коде разборов ДЗ № 2–3 — 33/33; разбор 149 непойманных мутантов по видам.
  Нормоконтроль ИГ: 26 из 26 подсаженных нарушений, лишних замечаний 0; волнистая линия ГОСТ 2.305: 58 из 58.
- **Нужно.** Сравнение с ручной проверкой преподавателем на выборке листов (время, пропуски) — иначе это статья об инструменте, а не
  об обучении. Для «Геометрии и графики» этого достаточно; для JGG — желательно.

### 4. ИИ-наставник на проверенном решении

- **Что нести.** Принцип «геометрию считает ядро, модель только говорит»; каскад ответа; режим «Наставник» (не выдаёт ответ первым);
  фильтр честности и его замеры; связь с Bastani 2025 (вред ИИ без ограничений) и Kestin 2025 (польза ИИ на заранее написанных решениях);
  методические приёмы с доказательствами (`docs/METHOD-RESEARCH.md`): 1 494 шага с идеей и «проверь себя», 64 статьи словаря.
- **Цифры в репо:** `docs/MARMALADE-PAPER.md`, `docs/PITCH-FACTS.md` (435 из 436 утверждений сверено; 0 уверенно неверных из 30;
  стоимость ≈ 2,4 ₽ за вопрос); H4 на 210 отложенных вопросах — после прогона.
- **Нужно для журнала уровня Computers & Education:** пилот по группам с исходом РК (`docs/PILOT.md`) и тест пространственного
  мышления до/после (PSVT:R или Mental Cutting Test) — это весна 2027.

## 2. Площадки и сроки

| Площадка | Срок подачи | Статус проверки | Что подаём |
|---|---|---|---|
| **arXiv** | без срока | — | №1 сразу после прогонов моделей (январь); №2 — после разбора (декабрь–январь) |
| **AIED 2027** (28-я, Аделаида, 18–23.07.2027) | аннотация 22.01.2027, статья 01.02.2027 | **не подтверждено**: даты с агрегатора beri.net; официальной страницы AIED 2027 не нашёл (у AIED 2026 статья — 02.02.2026) | №2 |
| **EDM 2027** (по агрегатору — тоже Аделаида, 18–23.07.2027) | аннотация 08.02.2027, статья 15.02(?); журнальный трек JEDM — 15.12.2026 и 15.01.2027 | **не подтверждено** (агрегатор, фрагмент обрезан) | короткая о движке готовности к РК3 |
| **L@S 2027** | не объявлен | **не найдено**; для ориентира: L@S 2025 — статьи 20.02.2025; L@S 2026 (Сеул) — WiP 14.04.2026 | №2 как WiP или инфраструктура лаборатории |
| **BEA 2027** (воркшоп ACL) | не объявлен | **не найдено**; BEA 2026 — 23.03.2026, длинные до 8 с., короткие до 4 с. | короткая версия №1 (фильтр честности / ловушки) |
| **NeurIPS 2027, Evaluations & Datasets** | не объявлен | **не найдено**; в 2026 трек переименован из D&B, аннотации 04.05.2026, статьи 06.05.2026, Croissant обязателен | №1 полная |
| **Journal for Geometry and Graphics** (ISGG, Heldermann) | постоянный приём | требования к авторам на сайте не нашёл — уточнить у редакции | №3 |
| **Engineering Design Graphics Journal** (ASEE EDGD) | постоянный приём (не подтверждено) | на странице подачи: 5–12 страниц, Word/RTF, APA | №4 |
| **Computers & Education**, **IJAIED** | постоянный приём (журналы) | спецвыпуска IJAIED по LLM-тьюторам на 2026–27 не нашёл | №2 расширенная (два семестра) |
| **«Геометрия и графика»** (ИНФРА-М, перечень ВАК, 05.01.01) | постоянный приём (не подтверждено) | официальные требования к авторам в поиске не нашёл | №3 и №4 по-русски |
| **ICGG** (ISGG, раз в два года) | ICGG 2026 прошла (Загреб, 3–7.08.2026, статьи до 26.02.2026); ICGG 2028 не объявлена | подтверждено по сайту ICGG 2026 | №3/№4 в 2028 |
| КОГРАФ (НГТУ), «Проблемы качества графической подготовки» (Пермь), GraphiCon | не найдено на 2027 | GraphiCon 2026 — СПб, 22–25.09.2026 | доклады по №3/№4 |

Порядок работ: 14.12 — срез РКИ → до 31.12 — прогоны моделей на NachertBench и H4 (ключ ProxyAPI, ≈ 4–6 тыс. ₽) →
январь — arXiv №1 → 22.01/01.02 — AIED (№2) → февраль — EDM (движок) → весна — журналы №3, №4 и повтор РКИ на РК1.

## 3. Ключевые работы для обзора (проверены поиском 07.12.2026, если не сказано иное)

**Пространственное мышление и инженерная графика**
1. Sorby S. A. (1999). Developing 3-D spatial visualization skills. *Engineering Design Graphics Journal*, 63(2). doi:10.18260/edgj.v63i2.126
2. Sorby S. A. (2009). Educational research in developing 3-D spatial skills for engineering students. *International Journal of Science Education*, 31(3), 459–480.
3. Sorby S., Veurink N., Streiner S. (2018). Does spatial skills instruction improve STEM outcomes? The answer is 'yes'. *Learning and Individual Differences*, 67, 209–222. doi:10.1016/j.lindif.2018.09.001
4. Uttal D. H., Meadow N. G., Tipton E., Hand L. L., Alden A. R., Warren C., Newcombe N. S. (2013). The malleability of spatial skills: A meta-analysis of training studies. *Psychological Bulletin*, 139(2), 352–402. doi:10.1037/a0028446 (g = 0,47, 217 исследований)
5. Seabra R. D., Santos E. T. (2013). Виртуальная реальность для преподавания начертательной геометрии первокурсникам-инженерам. *Journal for Geometry and Graphics*, 17(1) (точное название — сверить по журналу).

**Попытка до объяснения, предсказание, обратная связь**
6. Kapur M. (2008). Productive failure. *Cognition and Instruction*, 26(3), 379–424 (ссылка из `docs/METHOD-RESEARCH.md`).
7. Sinha T., Kapur M. (2021). When problem solving followed by instruction works: Evidence for productive failure. *Review of Educational Research*, 91(5), 761–798. doi:10.3102/00346543211019105 (g = 0,36 [0,20; 0,51])
8. Kornell N., Hays M. J., Bjork R. A. (2009). Unsuccessful retrieval attempts enhance subsequent learning. *JEP: Learning, Memory, and Cognition*, 35(4), 989–998. doi:10.1037/a0015729
9. Richland L. E., Kornell N., Kao L. S. (2009). The pretesting effect: Do unsuccessful retrieval attempts enhance learning? *JEP: Applied*, 15(3), 243–257. doi:10.1037/a0016496
10. Shute V. J. (2008). Focus on formative feedback. *Review of Educational Research*, 78(1), 153–189. doi:10.3102/0034654307313795
11. Wisniewski B., Zierer K., Hattie J. (2020). The power of feedback revisited: A meta-analysis of educational feedback research. *Frontiers in Psychology*, 10, 3087. doi:10.3389/fpsyg.2019.03087 (d = 0,48)
12. Gollwitzer P. M., Sheeran P. (2006). Implementation intentions and goal achievement: A meta-analysis of effects and processes. *Advances in Experimental Social Psychology*, 38, 69–119. doi:10.1016/S0065-2601(06)38002-1

**Интеллектуальные тьюторы**
13. VanLehn K. (2011). The relative effectiveness of human tutoring, intelligent tutoring systems, and other tutoring systems. *Educational Psychologist*, 46(4), 197–221 (ссылка из `docs/METHOD-RESEARCH.md`).
14. Kulik J. A., Fletcher J. D. (2016). Effectiveness of intelligent tutoring systems: A meta-analytic review. *Review of Educational Research*, 86(1), 42–78. doi:10.3102/0034654315581420 (медиана +0,66 SD, 50 оценок)

**РКИ ИИ-тьюторов на LLM, 2024–2026 (картина смешанная — это и есть позиция статей)**
15. Bastani H., Bastani O., Sungu A., Ge H., Kabakcı Ö., Mariman R. (2025). Generative AI without guardrails can harm learning: Evidence from high school mathematics. *PNAS*, 122(26), e2422633122.
16. Kestin G., Miller K., Klales A., Milbourne T., Ponti G. (2025). AI tutoring outperforms in-class active learning: an RCT introducing a novel research-based design in an authentic educational setting. *Scientific Reports*, 15, 17458. doi:10.1038/s41598-025-97652-6
17. Pardos Z. A., Bhandari S. (2024). ChatGPT-generated help produces learning gains equivalent to human tutor-authored help on mathematics skills. *PLOS ONE*, 19(5), e0304013.
18. Wang R. E., Ribeiro A. T., Robinson C. D., Loeb S., Demszky D. (2024). Tutor CoPilot: A human-AI approach for scaling real-time expertise. arXiv:2410.03017 (РКИ, 900 тьюторов, +4 п. п. освоения).
19. Oreopoulos P., Low N. (2026). One Click Away: AI Tutoring with Khanmigo in a Two-Year School Experiment. NBER Working Paper 35620 (+0,06–0,08 SD; узкое место — вовлечённость).
20. The Effects of Course-Integrated AI Tutoring on Student Performance and Engagement: A Randomized University Trial (2026). IZA Discussion Paper 18989 (2 379 студентов; −0,37 SD к итоговой оценке; полный список авторов в поиске не виден — корреспондирующий автор Jing Liu).
21. Fischer M., Rau H. A., Rilke R. M. (2025). AI Tutoring Enhances Student Learning Without Crowding Out Reading Effort. IZA DP 18338 / WZB SP II 2025-203 (334 студента, +0,23 SD).
22. Instructor-designed AI improves learning in a randomized trial across 19 universities (2026). arXiv:2611.19099 (7 200 студентов, 55 курсов, +0,26 SD на уровне курса; авторов в поиске не видел).
23. Jurenka I., Kunesch M. и др. (2024). Towards responsible development of generative AI for education: An evaluation-driven approach (LearnLM-Tutor). arXiv:2407.12687.

**Методы**
24. Newcombe R. G. (1998). Interval estimation for the difference between independent proportions: comparison of eleven methods. *Statistics in Medicine*, 17, 873–890 (реализация сверена с примером статьи в `server/test/lab.test.js`; библиографию поиском 07.12 не перепроверял).

Из `docs/MARMALADE-RESEARCH.md` (проверены там 30.11, сегодня не перепроверял): Blueprint2CAD (arXiv 2611.02433), SketchJudge (arXiv 2601.06944) —
соседние бенчмарки чтения чертежей для статьи №1.

## Источники проверки дат
- AIED 2027 и EDM 2027 — агрегатор beri.net (events/aied-2027, events/edm-2027); официальные страницы не найдены.
- AIED 2026 CFP — aied.aied-conference.cloud.edu.au/2026/call-for-paper; EDM 2026 — educationaldatamining.org/edm2026.
- L@S 2025/2026 — learningatscale.hosting.acm.org (las2025, las2026). BEA 2026 — второй CFP в рассылке corpora (mail-archive.com).
- NeurIPS 2026 E&D — neurips.cc/Conferences/2026/CallForEvaluationsDatasets и /Dates.
- ICGG 2026 — icgg2026.grad.hr. EDGJ — edgj.org/index.php/EDGJ/about/submissions. JGG — heldermann.de/JGG.
- Страницы с этих сайтов напрямую открыть из сессии не удалось (сеть закрыта), всё — по выдаче поиска.
