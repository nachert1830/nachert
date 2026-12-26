'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const weekReport=require('../teacher/week-report');
const avail=['2026-09-21','2026-09-14','2026-09-07'];
const panel=(index,topics)=>({group:{gid:'g1'},week:avail[index],avail,topics});
const topic=(topic,v)=>({topic,dropShare:{v},correct:{v},checks:{v:10}});

test('Отчёт печатает до трёх тем по убыванию доли незавершённых разборов',()=>{
  const hidden=topic('скрыто',1);
  hidden.dropShare.hidden=true;
  const p=panel(1,[topic('А',.1),hidden,topic('Б',.8),topic('В',.3),topic('Г',.7)]);
  assert.deepEqual(weekReport(p).hard.map(t=>t.topic),['Б','Г','В']);
  assert.deepEqual(weekReport(panel(1,[hidden,topic('Д',0)])).hard,[]);
});

test('Рост доли верных сверок считается только по открытым данным соседних недель одной группы',()=>{
  const p=panel(1,[topic('А',.7),topic('Б',.8),topic('В',1),topic('Г',1),topic('Д',1)]);
  const prev=panel(2,[topic('Б',.6),topic('А',.6),topic('В',.1),topic('Г',.2),topic('Д',0)]);
  prev.topics[2].correct.hidden=true;
  p.topics[3].correct.hidden=true;
  prev.topics[4].checks.v=0;
  assert.deepEqual(weekReport(p,prev).best,{topic:'Б',from:.6,to:.8,points:20});
  assert.equal(weekReport(p,{...prev,week:avail[0]}).best,null);
  assert.equal(weekReport(p,{...prev,group:{gid:'g2'}}).best,null);
  assert.equal(weekReport(p,{...prev,changed:true}).best,null);
  assert.deepEqual(weekReport({...p,changed:true},prev),{hard:[],best:null,previous:null});
  assert.equal(weekReport(prev).previous,undefined);
});
