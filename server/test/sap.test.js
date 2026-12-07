/* SAP v1 (lk/lib/sap.js — тот же файл подключает сайт): «Покажи на чертеже» — единый формат, ≤ 12 действий, только объекты открытых шагов. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const SAP=require('../../lk/lib/sap.js'), GEN=require('../lib/rk3/gen');
test('SAP: реестр задачи РК3; цели только из реестра и открытых шагов; шаг не дальше cap; ≤ 12 действий', ()=>{
  const q=GEN.make('perp',3,false), reg=SAP.registryRk3(q);
  assert.equal(reg['A″'],-1); assert.equal(reg['h′'],0); assert.equal(reg['D′'],2);
  let r=SAP.validate([{do:'step',k:1},{do:'focus',targets:['A″','D′'],zoom:9},{do:'highlight',targets:['Z″']},{do:'draw',targets:['h′'],ms:5},{do:'взлом'},{do:'reset'}],reg,1);
  assert.deepEqual(r.seq,[{do:'step',k:1},{do:'focus',targets:['A″'],zoom:4},{do:'draw',targets:['h′'],ms:300},{do:'reset'}]);
  assert.deepEqual(r.dropped.map(x=>x.i),[1,2,4],'D′ закрыт (шаг 3), Z″ нет на чертеже, неизвестное действие');
  assert.equal(SAP.validate([{do:'step',k:3}],reg,1).seq.length,0,'шаг дальше открытого');
  const many=Array.from({length:20},(_,i)=>({do:'highlight',targets:[i%2?'A″':'A′']}));
  assert.equal(SAP.validate(many,reg,Infinity).seq.length,12);
  assert.equal(SAP.validate([{do:'highlight',targets:['A″']},{do:'highlight',targets:['A″']}],reg,0).seq.length,1,'повтор схлопывается');
  assert.equal(SAP.capRk3({kind:'topic'},{k:2,mode:'try',rev:false}),1); assert.equal(SAP.capRk3({kind:'topic'},{k:2,mode:'watch'}),2); assert.equal(SAP.capRk3({kind:'ticket',open:false},{}),-1);
  assert.deepEqual(SAP.from.rk3([{do:'step',k:3},{do:'show',labels:['A′']},{do:'3d'}]),[{do:'step',k:2},{do:'focus',targets:['A′']},{do:'highlight',targets:['A′']}]);
});
