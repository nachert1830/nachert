/* Наставник без модели — поиск по смыслу (new/mm/smart.js): нормализация, поиск, порог уверенности, длина ответа.
   Юниты — база ядра сервера (server/lib/mm/kb.json — то же, что знает браузер). Полный замер на сайте — node tools/bench/mm/run.js. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), path=require('path');
const S=require(path.join(__dirname,'..','..','new','mm','smart.js'));
const KB=require('../lib/mm/kb.json');
const X=S.index(KB.units.map(u=>Object.assign({},u,{dz:(/^dz:((?:ng|ig)\d)/.exec(u.id)||[])[1]||null})));
const top=(q,o)=>{ const r=S.decide(X,q,o); return r.decision==='answer'?r.top.id:r.decision; };

test('нормализация: жаргон, опечатки, раскладка, словоформы',()=>{
  assert.match(S.norm('как найти натуралку',X),/натуральная величина/);
  assert.match(S.norm('лнн',X),/линия наибольшего наклона/);
  assert.match(S.norm('что писать в штампе',X),/основная надпись/);
  assert.match(S.norm('где прямая протыкает π1',X),/след прямой/);
  assert.match(S.norm('дз2 по инжиграфу',X),/дз 2/); assert.match(S.norm('дз2 по инжиграфу',X),/(^|\s)иг(\s|$)/);
  assert.match(S.norm('што такое горизантоль',X),/что такое горизонталь/);
  assert.deepEqual(S.stems(S.norm('конкурирущие точки',X)),S.stems('конкурирующие точки'));
  assert.equal(S.norm('rjyrehbhe.obt njxrb',X),'конкурирующие точки');
  /* обычные слова не «исправляются» в термины */
  assert.match(S.norm('как понять',X),/понять/); assert.match(S.norm('напиши сочинение',X),/сочинение/);
  assert.equal(S.stem('плоскостей'),S.stem('плоскости')); assert.equal(S.stem('проекций'),S.stem('проекция'));
  assert.equal(S.norm('A(10;20;30)',X),'a 10 20 30');   /* данные задачи — не раскладка */
});

test('поиск: тема@1 по формулировкам студентов',()=>{
  const cases=[['что такое эпюр',/^gl:Эпюр/],['что такое линия связи',/^gl:Линия связи/],['конкурирующие точки зачем',/^gl:Конкурирующие точки/],
    ['как найти натуралку отрезка',/^geo:segment/],['способ замены плоскостей проекций',/(Способ замены|geo:replace)/],['что такое разрез',/^gl:Разрез$/],
    ['как определить видимость',/^gl:Видимость/],['точка лежит в п1 что это значит',/^th:106/],['частые ошибки дз 4',/^dz:ng4:err/],['что спрашивают на защите дз 5',/^dz:ng5:def/],
    ['как сменить вариант',/^site:variant/],['кто ты',/^site:who/],['как найти точку пересечения прямой и плоскости',/^geo:linePlane/]];
  cases.forEach(([q,re])=>assert.match(top(q),re,q));
});

test('контекст страницы: «тут», «это дз», «на защите» — ДЗ открытой страницы',()=>{
  assert.equal(top('какие ошибки тут обычно',{where:'#/ng4'}),'dz:ng4:err');
  assert.equal(top('что спросят на защите',{where:'#/ig5/7'}),'dz:ig5:def');
  assert.match(top('как это решать',{where:'#/ng3'}),/^dz:ng3/);
  /* без страницы ДЗ то же «как это решать» — уточнение, а не ДЗ №1 наугад */
  assert.notEqual(top('как это решать',{where:'#/'}),'dz:ng1');
});

test('порог: неясное — уточнить (2–3 варианта), чужое — «не знаю», «скажи ответ» — нет',()=>{
  ['как найти','помоги','а дальше что','как построить','точка','плоскость'].forEach(q=>assert.equal(S.decide(X,q).decision,'clarify',q));
  const c=S.decide(X,'точка'); assert.ok(c.alts.length>=2&&c.alts.length<=3,'кнопок 2–3');
  ['сколько стоит биткоин','какая погода в москве','как приготовить борщ','напиши сочинение про лето','сколько будет 2+2','как сдать матан'].forEach(q=>assert.equal(S.decide(X,q).decision,'unknown',q));
  const ch=S.decide(X,'скажи ответ к дз 3 вариант 5'); assert.equal(ch.decision,'unknown'); assert.equal(ch.intent.cheat,1);
});

test('коротко: 1–3 предложения, не длиннее ~300 знаков',()=>{
  const long='Первое предложение про эпюр. Второе — про линии связи и оси. Третье поясняет, зачем это нужно. Четвёртое уже лишнее. Пятое тем более.';
  const b=S.brief(long); assert.ok(S.sentences(b).length<=3); assert.ok(!/Четвёртое/.test(b));
  const huge=('слово '.repeat(200)).trim(); assert.ok(S.brief(huge).length<=330);
  assert.equal(S.brief('Коротко.'),'Коротко.');
});
