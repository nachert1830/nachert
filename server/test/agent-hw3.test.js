/* Домашние ДЗ 1, 2, 3, 5: буквы и плоскости — своего варианта, и уточнения вдогонку (live/hw3.js). Моделей нет. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const S=require('../lib/agent/sites'), HW=require('../lib/agent/ask/live/hw'), {run}=require('./agent-hw.test.js');
const task=id=>S.taskOf({id,seed:1}), all=(d,f)=>{ for(let v=1;v<=30;v++){ const C=task('dng'+d+'v'+v); C.q.steps.forEach((s,k)=>f(C,s,k,'dng'+d+'v'+v+' ш'+(k+1))); } };
const said=(C,k)=>JSON.stringify(HW.roleOf(C,k),(a,b)=>b instanceof RegExp?undefined:b)||'';
test('ДЗ 2: след γ — на той проекции, что в разборе, и на шаге вершины тоже',()=>{ let n=0; all(2,(C,s,k,id)=>{ const m=/γ ⟂ (π[₁₂])/.exec(s.t)||/^Вершина A = EF ∩ μ/.test(s.title)&&/γ ⟂ (π[₁₂])/.exec(C.q.steps[k-1].t); if(!m||!/EF/.test(s.title)) return; n++;
  const t=HW.match('по следу почему',C,k,null); assert.ok(t&&t.text.includes('γ ⟂ '+m[1]),id+' '+(t&&t.text)); }); assert.ok(n>=30); });
test('ДЗ 3: центр, истинный вид и точки оси — с буквами своего варианта',()=>{ all(3,(C,s,k,id)=>{
  if(/^Истинный вид/.test(s.title)){ const tri=/Треугольник (\S+)/.exec(s.t)[1], t=HW.match('что измерять',C,k,null).text; assert.ok(t.includes(tri),id+' '+t); }
  if(/^Центр и радиус/.test(s.title)){ const t=HW.match('радиус какой',C,k,null).text; assert.ok(/O₁′/.test(t)&&t.includes(/точки (\S)/.exec(s.title)[1]+'′'),id+' '+t); }
  if(/^Горизонталь h = /.test(s.title)&&/пересечения с/.test(s.t)){ const p=/пересечения с (\S)″(\S)″/.exec(s.t), t=said(C,k); assert.ok(t.includes(p[1]+'′'+p[2]+'′'),id); } }); });
test('ДЗ 5: точка касания K₁ или K₂ — та, что в разборе',()=>{ all(5,(C,s,k,id)=>{ if(!/^Нормаль через центр|^Касательная t₁|^Касательная t₂/.test(s.title)) return; const K=/K([₁₂])[′ ]/.exec(s.t)[1], bad=K==='₁'?'K₂':'K₁'; assert.ok(!said(C,k).includes(bad),id); }); });
test('в паспорте шага нет пустых мест',()=>{ for(const d of [1,2,3,5]) all(d,(C,s,k,id)=>{ const t=said(C,k); assert.ok(!/undefined|NaN|null[′″]/.test(t),id+' '+t.slice(0,120)); }); });
const Q=[['dng1v14',1,['а если за отрезком'],'лежит между M и N'],['dng1v27',4,['какую точку брать'],'со стороны D₀'],['dng1v14',3,['а0 с другой стороны можно?'],'^Да'],['dng1v24',6,['какая сторона натуральная'],'BC и AD'],['dng1v12',2,['откуда брать второй катет'],'π₁|глубин'],
  ['dng2v6',5,['а почему не ⟂ π1'],'фронталь'],['dng2v13',4,['l где лежит на фасаде','а на плане'],'E′F′'],['dng2v13',6,['это ребро призмы?'],'^Да'],['dng2v17',6,['точку D где брать','а подальше можно'],'^Да'],
  ['dng3v21',11,['b тоже крутить?'],'^Нет, B и D'],['dng3v21',6,['ab тут в натуральную?','а sc'],'^Нет'],['dng3v21',19,['это уже ответ?'],'ψ'],['dng3v10',19,['почему из 180 вычитаем'],'тупым'],['dng3v21',2,['у меня треугольник вышел а не отрезок'],'ошибка'],
  ['dng5v20',7,['касательная плоскость касается по образующей?'],'^Да'],['dng5v5',8,['плоскость касается только в K?'],'^Нет'],['dng5v24',1,['радиус где взять','с плана?'],'^Нет'],['dng5v11',3,['точек две всегда?'],'не всегда'],['dng5v24',6,['зачем продолжать за ось'],'K₂′']];
test('уточнения вдогонку',async()=>{ const o=await run(Q.map(([t,k,q,m],i)=>({id:'q'+i,t,k,q,must:[m],not:[]}))); assert.deepEqual(o.filter(r=>!new RegExp(Q[o.indexOf(r)][3]).test(r.a)).map(r=>r.x.t+' '+r.x.q.join(' / ')+' → '+r.a.slice(0,140)),[]); });
