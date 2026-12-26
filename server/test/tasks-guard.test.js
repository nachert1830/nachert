'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), {check}=require('../../tools/tasks/guard');
const A=(...f)=>f.map(x=>({s:'A',f:x}));
test('защита задач: свои файлы проходят, чужие — нет',()=>{
  assert.deepEqual(check('[S1] Пример кабинета',A('lk/teacher/demo.js','lk/tests/teacher-demo.test.js')),[]);
  assert.deepEqual(check('[S2] Понятия',A('server/lib/mm/aliases.json','server/test/mm-aliases.test.js')),[]);
  assert.deepEqual(check('[P1] ДЗ 3',A('tests/second/ng3.js','docs/tasks/reports/ng3.md')),[]);
  assert.equal(check('[S1] x',A('new/index.html')).length,1); assert.equal(check('[P1] x',A('dz/ng/3/solver.js')).length,1);
  assert.equal(check('[P1] x',A('tests/second/site-answers.json')).length,1,'ответы сайта править нельзя');
  assert.equal(check('[S1] x',A('.github/workflows/club.yml')).length,1); });
test('защита задач: без кода, выгрузки студентов, удаление теста',()=>{
  assert.equal(check('Пример кабинета',A('lk/teacher/demo.js')).length,1);
  assert.match(check('[P4] x',A('tests/second/lab-dump.json'))[0],/нельзя/);
  assert.match(check('[P5] x',[{s:'D',f:'server/test/second-a.test.js'}])[0],/удалён/); });
