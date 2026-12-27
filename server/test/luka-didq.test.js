/* Чат у чертежа (new/luka.js): студент проверяет своё действие словами — отвечает агент, а не карточка точки; вопросы «откуда», команды — прежним путём. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), path=require('path');
const SRC=fs.readFileSync(path.join(__dirname,'../../new/luka.js'),'utf8'), d=/const DID=[^\n]+/.exec(SRC), f=/function didQ\([^\n]+/.exec(SRC), m=d&&f&&[d[0]+'\n'+f[0]];
test('Проверка своего действия отличается от вопроса о точке и от команды',()=>{ assert.ok(m,'didQ есть в new/luka.js'); const didQ=new Function(m[0]+';return didQ;')();
  for(const q of ['B взял посередине двух засечек, пойдёт?','дугу провёл из K, верно?','радиус отложил от A правильно?','я ось провела вдоль h′ норм?','высоту померил на плане?']) assert.equal(didQ(q),true,q);
  for(const q of ['откуда точка B','почему B взяли посередине?','как построил точку K?','покажи точку B','что дальше','верно?','открой 3D','где провёл дугу?']) assert.equal(didQ(q),false,q); });
test('Просьба назвать число или ответ — агенту (отказ), вопросы «как найти» — прежним путём',()=>{ const g=/const GIVEQ=[^\n]+\nfunction giveQ\([^\n]+/.exec(SRC); assert.ok(g,'giveQ есть'); const giveQ=new Function(g[0]+';return giveQ;')();
  for(const q of ['просто скажи координаты B','скажи ответ','какие координаты у B?','сколько получилось у B','назови числа для сдачи']) assert.equal(giveQ(q),true,q);
  for(const q of ['как найти длину AD?','просто объясни проще','что дальше','почему длина истинная','какой следующий шаг']) assert.equal(giveQ(q),false,q); });
