/* Живая речь: то, что нашла независимая проверка (tests/second/questions-open.json) — понятия, другой шаг без слова «шаг», «задано условием» только по делу. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const T=require('../lib/agent/ask/live/terms'), P=require('../lib/agent/ask/live/parse'), A=require('../lib/agent/ask/live/alias');
const title=x=>(T.find(x)||{}).title;
test('Понятия, которых не было в словаре, узнаются живыми словами',()=>{
  assert.equal(title('двугранный'),'Двугранный угол'); assert.equal(title('угол между плоскостями'),'Двугранный угол');
  assert.equal(title('совместили плоскость'),'Совмещение плоскости'); assert.equal(title('след вращения'),'След плоскости вращения');
  for(const d of T.DEFS) assert.equal(T.byId(d.id).text,d.text); });
test('Живое название — только целой фразой: похожее не выдаётся за совпадение',()=>{
  const J=require('../lib/mm/aliases.json'), id=Object.keys(J).find(k=>k.startsWith('gl:')), x=J[id].say[0];
  assert.equal(A.find(x).id,id); assert.equal(A.byId(id).id,id); assert.equal(A.find(x+' и ещё что-то'),null); });
const cx={n:8, k:4, cpt:T, own:new Set(), labels:[]};
test('Другой шаг без слова «шаг»; «на втором виде» — не шаг',()=>{
  const j=q=>{ const r=P.read(q,cx); return r.named?r.j:null; };
  assert.equal(j('а на втором какая ось была'),1); assert.equal(j('напомни шаг три куда откладывать'),2); assert.equal(j('назад на второй если засечек две это плохо'),1);
  assert.equal(j('как это выглядит на втором виде'),null); assert.equal(j('что на первом листе рисовать'),null); });
