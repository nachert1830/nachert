#!/usr/bin/env node
// Проверка формата экзамена exam.json. Печатает только числа и id записей, без текстов.
const path = require('path');
const { taskOf } = require('../../../server/lib/agent/sites');

const exam = require(path.join(__dirname, 'exam.json'));
const FIELDS = ['id', 'task', 'k', 'student', 'text', 'truth', 'why', 'kind', 'hard'];
const errors = {};
const bad = (code, id) => (errors[code] = errors[code] || []).push(id);

// Подписи точек: латинская буква (возможно с индексом), слитные «ABC», «A₁B₁». Штрихи проекций не учитываются.
const SUB = '₀₁₂₃₄₅';
const norm = (s) => s.replace(/[′″]/g, '').replace(/[0-5]/g, (d) => SUB[d]);
function labels(s) {
  const out = [];
  for (const m of s.replace(/[′″]/g, '').matchAll(/(?<![a-z])[A-Z][₀-₉0-9]?(?:[A-Z][₀-₉0-9]?)*(?![a-z])/g)) {
    for (const l of m[0].match(/[A-Z][₀-₉0-9]?/g)) out.push(norm(l));
  }
  return out;
}

const tasks = new Map();
function task(id) {
  if (!tasks.has(id)) {
    const C = /^dng[1-5]v([1-9]|[12]\d|30)$/.test(id) ? taskOf({ id }) : null;
    const q = C && C.q;
    if (!q) tasks.set(id, null);
    else {
      const corpus = [q.cond, ...q.steps.map((s) => [s.t, ...Object.values(s.x || {}).flat()].join(' '))].join(' ');
      tasks.set(id, { steps: q.steps.length, labels: new Set(labels(corpus)) });
    }
  }
  return tasks.get(id);
}

const ids = new Set();
const texts = new Set();
for (const [n, r] of exam.entries()) {
  const id = r.id || '#' + n;
  const keys = Object.keys(r);
  if (keys.length !== FIELDS.length || !FIELDS.every((f) => keys.includes(f))) bad('fields', id);
  if (!['id', 'task', 'student', 'text', 'why', 'kind'].every((f) => typeof r[f] === 'string' && r[f].trim())) bad('type', id);
  if (typeof r.truth !== 'boolean' || ![1, 2, 3].includes(r.hard) || !Number.isInteger(r.k)) bad('type', id);
  if (ids.has(r.id)) bad('dupId', id);
  ids.add(r.id);
  const text = String(r.text).toLowerCase().replace(/[^a-zа-яё0-9′″₀-₉⟂∥]+/g, ' ').trim();
  if (texts.has(text)) bad('dupText', id);
  texts.add(text);
  const sentences = String(r.text).split(/[.!?…]+(?:\s|$)/).filter((s) => s.trim()).length;
  if (sentences < 1 || sentences > 3) bad('length', id);
  const T = task(String(r.task));
  if (!T) { bad('noTask', id); continue; }
  if (r.k < 0 || r.k >= T.steps) bad('noStep', id);
  for (const l of labels(r.student + ' ' + r.text)) if (!T.labels.has(l)) { bad('label', id); break; }
}

const count = (f) => exam.reduce((m, r) => ((m[f(r)] = (m[f(r)] || 0) + 1), m), {});
const yes = exam.filter((r) => r.truth === true).length;
if (exam.length !== 240) bad('total', String(exam.length));
if (yes !== 120 || exam.length - yes !== 120) bad('balance', String(yes));
// Минимальные пары: p001a / p001b — одна реплика и шаг, одна запись верна, другая ложна.
const pairs = new Map();
for (const r of exam) {
  const p = String(r.id).slice(0, -1);
  pairs.set(p, [...(pairs.get(p) || []), r]);
}
for (const [p, v] of pairs) {
  const same = ['task', 'k', 'student', 'kind', 'hard'].every((f) => v[0] && v[1] && v[0][f] === v[1][f]);
  if (v.length !== 2 || !same || v[0].truth === v[1].truth) bad('pair', p);
}

console.log('записей', exam.length, 'верных', yes, 'ложных', exam.length - yes, 'пар', pairs.size);
console.log('по ДЗ', JSON.stringify(count((r) => r.task.split('v')[0])));
console.log('разных задач', new Set(exam.map((r) => r.task)).size, 'разных шагов', new Set(exam.map((r) => r.task + ':' + r.k)).size);
console.log('по видам', JSON.stringify(count((r) => r.kind)));
console.log('по сложности', JSON.stringify(count((r) => r.hard)));
const codes = Object.keys(errors);
for (const c of codes) console.log('ошибка', c, errors[c].length, errors[c].slice(0, 20).join(' '));
console.log(codes.length ? 'НЕ ПРОШЁЛ' : 'OK');
process.exit(codes.length ? 1 : 0);
