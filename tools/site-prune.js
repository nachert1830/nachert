/* Чистка витрины перед публикацией (07.12.2026): в открытый nachert1830/site попадает только то, что загружает сайт.
     node tools/site-prune.js <папка сборки> [--check]
   Убирается: заметки, отчёты, планы и README (*.md), скрипты сборки и обучения (*.py), код посредника Telegram (relay/,
   работает не на сайте), служебные файлы (.gitignore, *.toml, *.yml), папка для фото листов (lab/photos).
   Лицензии шрифтов и библиотек (LICENSE*, *-LICENSE.txt, README.txt у vendor) остаются — их требуют сами лицензии.
   --check — ничего не удалять, только проверить; найдено лишнее — код выхода 1 (так же проверяет сборка в pages.yml). */
'use strict';
const fs = require('fs'), path = require('path');
const dir = process.argv[2], CHECK = process.argv.includes('--check');
if (!dir || !fs.existsSync(dir)) { console.error('укажи папку сборки'); process.exit(2); }
const DROP_DIRS = ['relay', 'lab/photos'];
const keepLicense = rel => /(^|\/)(LICENSE[^/]*|[^/]*-LICENSE\.txt|README\.txt)$/i.test(rel);
const dropFile = rel => !keepLicense(rel) && (
  /^new\/fp-[a-z-]*demo\.html$/.test(rel) ||   /* примеры «Проверь свой лист»: раздел закрыт */
  /\.(md|py|toml|ya?ml)$/i.test(rel) || /(^|\/)\.gitignore$/.test(rel) ||
  /* REPORT/PLAN/… — только не код: prep/plans.js, lab/dz/report2.js — части сайта (07.12: plans.js был ошибочно убран) */
  (!/\.(js|mjs|css|html|json|png|jpg|svg|woff2?)$/i.test(rel) && /(^|\/)(REPORT|PLAN|HANDOFF|SYSTEM|NOTES)[^/]*$/i.test(rel)));
const found = [];
for (const d of DROP_DIRS) if (fs.existsSync(path.join(dir, d))) found.push(d + '/');
(function walk(rel) {
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (r === '.git' || DROP_DIRS.includes(r)) continue;
    if (e.isDirectory()) walk(r); else if (dropFile(r)) found.push(r);
  }
})('');
if (CHECK) {
  if (found.length) { console.error('в витрине лишнее (' + found.length + '):\n  ' + found.join('\n  ')); process.exit(1); }
  console.log('витрина: лишнего нет'); process.exit(0);
}
for (const f of found) fs.rmSync(path.join(dir, f), { recursive: true, force: true });
console.log('витрина: убрано ' + found.length + (found.length ? ':\n  ' + found.join('\n  ') : ''));
