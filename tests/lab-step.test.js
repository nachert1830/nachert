/* new/lab.js → LABC.step (поведение по шагам, решение владельца 08.12): stp при каждом переходе, s — секунды на прошлом шаге, fin — раз на вариант.
   node --test tests/lab-step.test.js */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), path=require('path'), vm=require('vm');
function load(){ const ls={}; let now=Date.parse('2026-12-09T10:00:00Z');
  const D=class extends Date{ constructor(...a){ super(...(a.length?a:[now])); } static now(){ return now; } };
  const ctx={self:{},location:{hash:'#/',protocol:'https:',hostname:'nachert1830.ru'},navigator:{},localStorage:{getItem:k=>k in ls?ls[k]:null,setItem:(k,v)=>{ ls[k]=String(v); }},
    document:{addEventListener(){},getElementById:()=>null,head:{appendChild(){}}},addEventListener(){},setTimeout:()=>1,setInterval:()=>0,crypto:{getRandomValues:a=>a.fill(7)},
    Date:D,Math,JSON,String,Number,Object,Array,RegExp,Uint8Array};
  ctx.self.LAB=require('../lk/lib/lab.js'); vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname,'..','new','lab.js'),'utf8'),ctx);
  return {C:ctx.self.LABC,tick:s=>{ now+=s*1000; }}; }
test('stp при переходе, без повторов; s — секунды на прошлом шаге (потолок 900); fin — на последнем шаге один раз', ()=>{
  const {C,tick}=load(), seen=[]; C.onStep((x,p)=>seen.push([x.k,p&&p.k]));
  const o=(k,extra)=>Object.assign({t:'ng3:x9',sd:'v1',k,n:3,m:'dz',h:0},extra||{});
  assert.equal(C.step(o(0)),true); assert.equal(C.step(o(0)),false,'перерисовка того же шага — не пишется');
  tick(42); C.step(o(1)); tick(5000); C.step(o(2)); C.step(o(1)); C.step(o(2));
  const J=v=>JSON.parse(JSON.stringify(v)), st=J(C.sent.filter(x=>x.e==="stp")); assert.deepEqual(st.map(x=>x.k),[0,1,2,1,2]);
  assert.equal(st[0].s,undefined); assert.equal(st[1].s,42); assert.equal(st[2].s,900);
  assert.deepEqual(J(C.sent.filter(x=>x.e==="fin").map(x=>[x.t,x.n,x.m])),[['ng3:x9',3,'dz']],'fin — один раз на вариант');
  assert.equal(seen.length,5); assert.equal(C.cur().k,2);
  C.step({t:'perp',sd:'a',k:-1,n:5,m:'watch'}); C.step({t:'perp',sd:'a',k:0,n:5,m:''}); C.step({t:'perp',sd:'a',k:5,n:5,m:'try'});
  assert.equal(C.sent.filter(x=>x.e==='stp').length,5,'условие (k = −1), чужой режим, k ≥ n — не пишутся');
  C.step({t:'perp',sd:'a',k:0,n:5,m:'try',h:2}); assert.equal(C.sent.at(-1).h,2); assert.equal(C.sent.at(-1).s,undefined,'другой вариант — без s');
});
test('хуки на месте: РК3 (оба режима) и подготовка к ДЗ — одна строка, через LABC.step', ()=>{
  const html=fs.readFileSync(path.join(__dirname,'..','new','index.html'),'utf8'), pdz=fs.readFileSync(path.join(__dirname,'..','new','prepdz.js'),'utf8');
  assert.equal((html.match(/LABC\.step\(/g)||[]).length,1); assert.match(html,/LABC\.step\(\{t:id,sd:\(CUR\.seed>>>0\)\.toString\(36\),k:CUR\.k,n:N\(\),m:CUR\.mode==='try'\?'try'/);
  assert.equal((pdz.match(/LABC\.step\(/g)||[]).length,1); assert.match(pdz,/m:'dz'/);
});
