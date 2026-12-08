/* Аудит методики РК3 (08.12): ошибки в текстах шагов, ответах и теории, найденные методистом, — чтобы не вернулись.
   Геометрию проверяет tests/rk3.js, подписи и «шаг рисует» — rk3-method.test.js; здесь — смысл формулировок. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const GEN=require('../lib/rk3/gen'), TH=require('../lib/rk3/theory'), XE=require('../lib/rk3/explain');
const strip=s=>String(s||'').replace(/<[^>]+>/g,'');
const SEEDS=+process.env.RK3_SEEDS||30;
const each=(id,fn,kind)=>{ for(let s=1;s<=SEEDS;s++) for(const h of [false,true]){ const q=GEN.make(id,s,h,kind); if(q) fn(q,s,h); } };

test('РК3 аудит · фигура со стороной на прямой: D не «по линии связи от C», а пересечением AD ∥ a и CD ∥ AB',()=>{
  for(const kind of ['sqS','rect']) each('fig',q=>{ if(q.kind!==kind) return; const t=strip(q.steps[q.steps.length-1].t);
    assert.ok(!/по линии связи от C/.test(t),kind+': '+t); assert.match(t,/через C — прямая ∥ AB/,kind+': '+t); },kind); });

test('РК3 аудит · натуральная высота берётся из шага 4 (прошлого), а не «из шага 1»',()=>{
  for(const kind of ['eq','iso']) each('fig',q=>{ q.steps.forEach(st=>assert.ok(!/из шага 1/.test(strip(st.t)),kind+': '+strip(st.t))); },kind); });

test('РК3 аудит · вершина на другой прямой, квадрат: AK — половина диагонали, не «высота»',()=>{
  each('apex',q=>{ if(q.kind!=='sq') return; assert.ok(!/высота AK/.test(strip(q.answer)),strip(q.answer)); assert.match(strip(q.answer),/половина диагонали AK/); },'sq'); });

test('РК3 аудит · прямая и поверхность: «плоскость режет сферу/тор», без «режет сфера»',()=>{
  each('lsurf',q=>q.steps.forEach(st=>assert.ok(!/режет (сфера|полусфера|конус вращения|цилиндр вращения) /.test(strip(st.t)),strip(st.t)))); });

test('РК3 аудит · сферы с постоянным центром: «больший» — только когда вписанных сфер две',()=>{
  each('csph',q=>q.steps.forEach(st=>{ const t=strip(st.t), m=/перпендикуляры на очерки — ([^;]*);( больший)?/.exec(t); if(!m) return;
    assert.equal(!!m[2],(m[1].match(/мм/g)||[]).length>1,t); })); });

test('РК3 аудит · сферы с переменным центром: центр сферы — O₁ (C — центр тора); кривая на π₂ не «касается очерков»',()=>{
  const T=GEN.TOP('esph'); assert.ok(!/центром C\b|Центр C |Если <b>C —/.test(T.idea),T.idea);
  each('esph',q=>q.steps.forEach(st=>{ const x=st.x||{}; const all=[x.goal,...(x.how||[]),x.why,x.chk,x.err].map(strip).join(' ');
    assert.ok(!/(?<!не )касается (здесь )?очерков/.test(all),all.slice(0,200)); assert.ok(!/на π₁ проходит через центр тора/.test(all),all.slice(0,200)); })); });

test('РК3 аудит · теория: нормаль поверхности вращения бывает параллельна оси не «только у плоскости»',()=>{
  const d=TH.DEFS.find(x=>x.t==='Нормаль поверхности вращения'); assert.ok(d); assert.ok(!/только у плоскости/.test(d.d),d.d); assert.match(d.d,/тора/); });
