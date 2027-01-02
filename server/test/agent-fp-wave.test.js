/* «Лист ожидания» (server/lib/agent/fp/wave.js): жребий стабилен, доля честная, сравнение считает только наблюдения после открытия */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), V=require('../lib/agent/fp/wave');
const T0=V.PLAN[0].at, DAY=864e5, ids=[...Array(4000)].map((_,i)=>'u'+i);
test('доля: до начала никому, дальше — как в плане, ступени только растут, открытое не закрывается',()=>{
  assert.equal(ids.filter(i=>V.open(i,T0-1)).length,0); const n=ids.filter(i=>V.open(i,T0+1)).length/ids.length*100; assert.ok(Math.abs(n-V.share(T0+1))<2.5,String(n));
  V.PLAN.forEach((x,i)=>{ if(i) assert.ok(x.at>V.PLAN[i-1].at&&(x.share>=V.PLAN[i-1].share||x.share===0)); });
  const P=[{at:10,share:25},{at:20,share:60},{at:30,share:0}]; for(const i of ids) if(V.open(i,10,P)) assert.ok(V.open(i,20,P)); assert.equal(ids.filter(i=>V.open(i,30,P)).length,0); });
test('сравнение: плечи по жребию, старые наблюдения не в счёт, при 0 и 100 % сравнивать не с кем',()=>{
  const studs=ids.slice(0,400).map(id=>({id,arm:'on',lv:null,dv:null,obs:[{m:'lc',f:'dz',t:T0-DAY,v:1},{m:'lc',f:'dz',t:T0+DAY,v:V.open(id,T0+1)?0.2:0.5}]})), r=V.compare(studs,T0+2*DAY);
  assert.equal(r.share,V.share(T0+1)); assert.equal(r.n.on+r.n.ctl,400); assert.ok(r.n.on>60&&r.n.ctl>200); assert.ok(Math.abs(r.all.lc.on.m-.2)<1e-6&&Math.abs(r.all.lc.ctl.m-.5)<1e-6,JSON.stringify(r.all.lc));
  assert.ok(!/"u\d/.test(JSON.stringify(r)),'без id'); for(const s of [0,100]) assert.equal(V.compare(studs,50,[{at:1,share:s}]),null); assert.equal(V.compare(studs,T0-1),null); });
