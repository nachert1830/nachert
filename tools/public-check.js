/* Сторож открытого репозитория (07.12.2026): перед выгрузкой в nachert1830/site проверяет, что в дереве нет закрытого.
     node tools/public-check.js <папка>
   Нельзя: серверный код и документы (server/, docs/), пульты владельца (ceo/, lk/hq/, joke/), посредник бота (relay/),
   генератор задач РК3, ключи и токены, отчёты и планы (*.md кроме README и описания проверок, REPORT/PLAN/HANDOFF/NOTES).
   Найдено — код выхода 1, выгрузка не идёт. */
'use strict';
const fs = require('fs'), path = require('path');
const dir = process.argv[2];
if (!dir || !fs.existsSync(dir)) { console.error('укажи папку'); process.exit(2); }
const BAN_DIRS = ['server', 'docs', 'ceo', 'lk/hq', 'joke', 'relay', 'lab/photos', 'node_modules', '.claude', 'index.js'];
const OK_MD = new Set(['README.md', 'tests/README.md']);
const bad = [];
const SECRET = /(sk-[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AQVN[A-Za-z0-9_-]{20,}|y0_[A-Za-z0-9_-]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY|AKIA[0-9A-Z]{16}|xox[bp]-[0-9A-Za-z-]{10,})/;
const GEN = /function tanSolve\(|function figPar\(|const POOL2=|function sheet2\(/;
for (const d of BAN_DIRS) if (fs.existsSync(path.join(dir, d))) bad.push(d + '/ — закрытая папка');
(function walk(rel) {
  for (const e of fs.readdirSync(path.join(dir, rel || '.'), { withFileTypes: true })) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (r === '.git' || BAN_DIRS.includes(r)) continue;
    if (e.isDirectory()) { walk(r); continue; }
    if (/\.md$/i.test(r) && !OK_MD.has(r)) bad.push(r + ' — заметка/отчёт');
    if (!/\.(js|mjs|css|html|json)$/i.test(r) && /(^|\/)(REPORT|PLAN|HANDOFF|NOTES|SYSTEM)[^/]*$/i.test(r)) bad.push(r + ' — отчёт/план');
    if (/\.(js|mjs|html|json|css|yml|txt|py|sh)$/i.test(r) && fs.statSync(path.join(dir, r)).size < 8e6) {
      const t = fs.readFileSync(path.join(dir, r), 'utf8');
      if (SECRET.test(t)) bad.push(r + ' — похоже на ключ: ' + t.match(SECRET)[0].slice(0, 8) + '…');
      if (GEN.test(t)) bad.push(r + ' — генератор задач РК3');
    }
  }
})('');
if (bad.length) { console.error('В открытое нельзя (' + bad.length + '):\n  ' + bad.join('\n  ')); process.exit(1); }
console.log('открытый репозиторий: закрытого нет');
