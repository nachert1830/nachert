/* Подача ответа по стилю (server/lib/agent/learn/present.js): ни один стиль не теряет фраз ответа модели — только порядок и оформление. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {present,allSents}=require('../lib/agent/learn/present'), LIVE=require('../lib/agent/learn/live');
const STYLES=['short','steps','analogy','socratic'];
const ANS=[
  'Через точку A проводим горизонталь h. Её фронтальная проекция параллельна оси x. Затем строим фронталь f. Плоскость задана двумя прямыми, т. е. h и f пересекаются в A. Разобрать подробнее?',
  'Горизонталь — прямая, параллельная плоскости П1.',
  '**Почему так.** Точка K лежит на прямой a, значит её проекции на проекциях прямой.\nСначала найди K₂ на a₂. Потом проведи линию связи до a₁!',
  'Порядок такой:\n1. Строим h через A.\n2. Строим f через A.\n- Сверь с условием.',
  'Здесь нужна вспомогательная плоскость… Возьми горизонтально-проецирующую! Она даст две точки пересечения?  Соедини их.'];
const flat=t=>String(t).replace(/\*\*/g,'').replace(/^\s*\d{1,2}[.)]\s+/gm,'').replace(/\s+/g,' ');
test('каждый стиль: все фразы исходного ответа присутствуют в итоговом тексте (кроме оформления)',()=>{
  for(const a of ANS) for(const st of STYLES) for(const ctx of [{},{labels:['A','B']},{example:'h₁ ∥ x, f₂ ∥ x.'}]){
    const out=present(a,st,ctx,'s0123456789abcdef'), F=flat(out);
    for(const s of allSents(a)) assert.ok(F.includes(flat(s).replace(/^[-•–]\s+/,'').trim()),st+': потеряна фраза «'+s+'»\n'+out);
    assert.ok(out.length>=a.trim().length-4,st+': текст не короче исходного'); assert.doesNotMatch(out.replace(a,''),/\d{2,}/,'новых чисел нет'); } });
test('подача: short — главная фраза + «Пояснение», steps — нумерация, analogy — + пример, socratic — + «Проверь себя»; неизвестный стиль и пусто — как есть',()=>{
  const a=ANS[0];
  const sh=present(a,'short',{},'x'); assert.match(sh,/^\*\*Через точку A проводим горизонталь h\.\*\*\n\nПояснение:\nЕё фронтальная/);
  const sp=present(a,'steps',{},'x'); assert.match(sp,/\n1\. Через точку A/); assert.match(sp,/\n5\. Разобрать подробнее\?$/);
  assert.equal(present(ANS[3],'steps',{},'x'),ANS[3],'уже список — без изменений');
  assert.match(present(a,'analogy',{example:'h₁ ∥ x.'},'x'),/\*\*Пример\.\*\* h₁ ∥ x\.$/); assert.match(present(a,'analogy',{labels:['A','B']},'x'),/найди A, B/);
  assert.ok(present(a,'socratic',{},'x').startsWith(a)); assert.match(present(a,'socratic',{},'x'),/\n\nПроверь себя: .+\?$/);
  assert.equal(present(ANS[1],'short',{},'x'),ANS[1],'одна фраза — как есть'); assert.equal(present(a,'zzz',{},'x'),a); assert.equal(present('','short'),'');
  assert.equal(present(a,'socratic',{},'s1'),present(a,'socratic',{},'s1'),'детерминирован по id показа'); });
test('live.apply: холдаут и без стиля — бит-в-бит; плечо bandit — present',()=>{
  const L=LIVE.create({styler:{pick:()=>null,refresh:async()=>{},log:async()=>{},rate:async()=>true,repeat:async()=>{}}}), a=ANS[0];
  assert.equal(L.apply({rid:'s1',pick:{arm:'hold',style:null}},a),a); assert.equal(L.apply(null,a),a);
  for(const st of STYLES) assert.equal(L.apply({rid:'s1',pick:{arm:'bandit',style:st,strat:'x'}},a),present(a,st,{},'s1')); });
