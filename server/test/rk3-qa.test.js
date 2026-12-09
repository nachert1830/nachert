/* РК3, проверка качества текстов (09.12). Сайт вырезает из разборов точные числа («= 35 мм», new/blue.js); после выреза
   не должно оставаться обрывков, условия не должны терять коэффициенты, ответы — значения. Фильтр берётся из blue.js. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const path=require('path');
const GEN=require('../lib/rk3/gen');
const {clean,numchk}=require(path.join(__dirname,'..','..','tests','rk3-numchk.js'));

test('фильтр чисел: коэффициенты и отношения условия не трогает, «(z = 4 мм)» убирает целиком',()=>{
  assert.equal(clean('если BC = 1,4·AB. Решить'),'если BC = 1,4·AB. Решить');
  assert.equal(clean('MB = MC = 1,5/2 · AM'),'MB = MC = 1,5/2 · AM');
  assert.equal(clean('BD : AC = 3 : 4, значит'),'BD : AC = 3 : 4, значит');
  assert.equal(clean('До основания (z = 4,0 мм): на π₂'),'До основания: на π₂');
  assert.equal(clean('S″ — на уровне основания, z = 3 мм.'),'S″ — на уровне основания.');
  assert.equal(clean('радиус ρ ≈ 12,4 мм.'),'радиус ρ.');
  assert.equal(clean('Сторона = 34,1 мм.'),'Сторона.'); });

test('условия всех шагов после фильтра совпадают с исходными (данные условия не вырезаются)',()=>{ const bad=[];
  for(const T of GEN.TOPICS) for(let s=1;s<=8;s++){ const q=GEN.make(T.id,s*29+3,s%2===0); if(q&&clean(q.cond)!==q.cond.replace(/\s+([,.;])/g,'$1').replace(/ {2,}/g,' ')) bad.push(T.id+':'+q.kind+' → '+clean(q.cond)); }
  assert.deepEqual(bad.slice(0,5),[]); });

test('ответы задачи А после фильтра сохраняют значения',()=>{
  for(const [t,k] of [['perp'],['fig','sqD'],['fig','rect'],['fig','par'],['fig','parR'],['apex','iso'],['apex','sq'],['figx','parK'],['figx','rhombS']]){ const a=clean(GEN.make(t,5,false,k).answer);
    assert.match(a,/\d+(,\d)? мм/,t+':'+k+' — '+a); assert.doesNotMatch(a,/(Сторона|Основание|Диагональ|Гипотенуза)[^—]*;/,t+':'+k+' — '+a); } });

test('касательная к цилиндру ∥ x: ответ про профильную нормаль, без «h′ ⟂ n′»',()=>{ const a=GEN.make('tocyl',3,false,'xcyl').answer;
  assert.match(a,/KA/); assert.doesNotMatch(a,/h′ ⟂ n′|SA/); });

test('ни в одном тексте шагов, пояснений и ответов нет обрывков после выреза чисел',()=>{ const r=numchk(4); assert.deepEqual(r.bad.map(v=>v.why+' · '+v.where+' → '+v.after.slice(0,100)).slice(0,6),[]); });
