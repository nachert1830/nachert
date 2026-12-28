/* Ложная посылка, приёмка: буквы без слова «точка», виды деталей (ДЗ 1), треугольник без D; и ни одна буква задачи не объявлена лишней. */
'use strict';
const test=require('node:test'), assert=require('node:assert');
const S=require('../lib/agent/sites'), T=require('../lib/rk3/tutor'), P=require('../lib/agent/ask/live/premise'), F=require('../lib/agent/ask/live/facts'), Y=require('../lib/agent/ask/live/say');
const C=id=>S.isSite(id)?S.taskOf({id,seed:1}):T.taskOf({id,seed:1});
const YES=[['dng1v3',4,'где D?','Точки D'],['dng1v6',6,'где вершина D','Вершины D'],['dng1v6',6,'как построить параллелограмм','Параллелограмма'],['dng2v14',3,'где S?','Точки S'],['dng2v14',3,'S это что','Точки S'],['dng2v28',3,'зачем S','Точки S'],['dig6v8',4,'где прямая MN','Прямой MN'],['dig3v3',3,'где точка S','Точки S'],['dng5v20',2,'где S','Точки S'],['perp',1,'где EF','Отрезка EF']];
const NO=[['dng1v23',4,'где D?'],['dng2v4',3,'где S?'],['dng1v7',4,'из A₀ веду под 45 градусов?'],['dng1v6',4,'как построить треугольник'],['dng2v14',3,'где EF?'],['dng2v14',3,'как построить точку на призме'],['dig3v3',3,'где конус'],['dng5v7',2,'где S?'],['dng2v28',3,'где В?']];
test('посылка: буквы и фигуры, которых в задаче нет', ()=>{ for(const [id,k,q,w] of YES){ const r=P.match(q,C(id),k); assert.ok(r&&r.text.startsWith(w+' в твоей задаче нет.'),id+' «'+q+'» → '+(r&&r.text)); } });
test('посылка молчит, когда предмет в задаче есть или вопрос о другом', ()=>{ for(const [id,k,q] of NO){ const r=P.match(q,C(id),k); assert.equal(r,null,id+' «'+q+'» → '+(r&&r.text)); } });
test('«где X?» о букве из условия или шагов — никогда не «в задаче нет»', ()=>{ for(const x of S.list()){ const c=C(x.t); if(!c||!c.q) continue; const L=new Set((String(c.q.cond).replace(/<[^>]+>/g,' ').match(/(?<![A-Za-z])[A-Z](?=\s?\()/g)||[]).concat(F.of(c).steps.flatMap(s=>s.objs).filter(l=>/^[A-Z][′″]?$/.test(l)).map(l=>l[0])));
  for(const l of L){ if(l==='D'&&/^dng1/.test(x.t)&&/треугольник/.test(c.q.cond)) continue; if(l==='D'&&x.t==='dng3v25') continue; const r=P.match('где '+l+'?',c,2); assert.equal(r,null,x.t+' '+l+' → '+(r&&r.text)); } } });
test('«ты строишь на этом шаге» — только про то, что в шаге названо и не дано условием', ()=>{ for(const [id,j,l] of [['dig6v8',4,'MN'],['fig',2,'MN'],['dng5v20',2,'MN'],['dng5v7',1,'S'],['dng2v13',1,'S'],['dng1v6',6,'D']]){ const fx=F.of(C(id)); assert.doesNotMatch(Y.step(fx,j,'what',0,{k:j,l,seed:1}).text,/ты строишь на этом шаге/,id+' '+l); }
  assert.match(Y.step(F.of(C('dng2v4')),5,'what',0,{k:5,l:'S',seed:1}).text,/^S ты строишь на этом шаге/); });
test('ДЗ 3, вращение: верный рассказ про радиус ⟂ h′ не подменяется ответом про замену', ()=>{ const PH=require('../lib/agent/ask/live/phase');
  const ok='Да, верно, так и делают. Новая точка — на прямой, перпендикулярной горизонтальной проекции оси, на расстоянии радиуса от центра.';
  assert.equal(PH.fix(C('dng3v21'),12,'отложил R от центра по перпендикуляру к горизонтали, верно?',ok),null);
  assert.match(PH.fix(C('dng3v21'),6,'ось x14 перпендикулярна h?','Да, верно. x₁₄ ⟂ h′: ось перпендикулярна горизонтали на π₁.'),/^Нет, на этом шаге не так/); });
