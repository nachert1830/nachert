# Отчёт сессии «Мармелад»

Промпт — `docs/SESSION-MARMALADE.md`. Ветка `claude/nifty-volta-vmlwdm` (влита `claude/kind-pascal-si9t3o`). Отчёт обновляется по ходу.

## План

1. Желе «Мармелад» — `new/jelly.js`: тело мармелада + свечение ауры, упругость, `size:'mini'`, reduced-motion, тёмная тема.
2. Один агент: мини-Мармелад у чертежа вместо пингвина, общий движок `new/brain.js`, действия, короткая память.
3. Ядро знаний охвата: пакеты ng4/ng5/ig5/ig6 (`--check`), пакеты тетради `wb-ng.json`/`wb-ig.json`, словарь, заготовки,
   `tools/kb-report.js`.
4. Фильтр честности: общий `server/lib/tutor/honesty.js` (+ браузерная копия), источники, политика, журнал, тесты.
5. Бенчмарк: `tools/bench/make.js`, `run.js`, `geo-bench.json`.
6. Методики (если останется время).

## Исходное состояние (замер в начале)

- `node tests/new-copy.js` — «ошибок нет».
- `cd server && node --test` — 145 из 145.
