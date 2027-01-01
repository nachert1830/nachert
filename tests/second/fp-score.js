'use strict';

// Список строится по всем 30 вариантам P6 до добавления шума, без привязки к билетам.
// При отборе пар и иных ошибок генератор исключает неразличимые с верным замером.
const near = require('./fp-near.json');
const labels = {
  ok: 'Верное решение', single: 'Одна ошибка', other: 'Вне списка', double: 'Две ошибки',
  near: 'Ответ ok при почти неизменных замерах'
};

function score(cases, judge) {
  const rows = Object.fromEntries(Object.keys(labels).map(key =>
    [key, { correct:0, unsure:0, wrong:0, missed:0, total:0 }]));
  for (const { task, variant, values, truth } of cases) {
    const codes = truth.split('+');
    const group = truth === 'ok' || truth === 'other' ? truth : codes.length > 1 ? 'double' : 'single';
    const answer = judge({ task, variant, values:{ ...values } });
    const kind = answer?.kind;
    let row = rows[group];
    if (kind === 'ok' && group === 'single' && near[truth]?.includes(Number(variant))) {
      row = rows.near;
      row.correct++;
    } else if (kind === 'ok') {
      if (group === 'ok') row.correct++;
      else row.missed++;
    } else if (kind === 'guess') {
      // Судья называет один код. При двух ошибках достаточно найти одну настоящую.
      if ((group === 'single' || group === 'double') && codes.includes(answer.code)) row.correct++;
      else row.wrong++;
    } else if (kind === 'ask' || kind === 'unknown') {
      row.unsure++;
    } else {
      throw new TypeError('Неизвестный вид ответа судьи');
    }
    row.total++;
  }
  console.table(Object.entries(rows).map(([key, r]) => ({
    'Случай':labels[key], 'Верно':r.correct, 'Не знаю / нужен замер':r.unsure,
    'Чужая ошибка':r.wrong, 'Пропущено':r.missed, 'Всего':r.total
  })));
  return rows;
}

module.exports = { score };
