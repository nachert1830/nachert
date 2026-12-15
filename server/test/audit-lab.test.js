/* Аудит п.8: /api/lab/ev — квота именно событий (lid и IP/24); /api/lab/rk3fit — один полный Scan на параллельные запросы (замок в config). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const {memoryStore}=require('../lib/store/memory');
const LAB=require('../lib/lab');
const lidOf=i=>require('crypto').createHash('sha256').update('s'+i).digest('hex').replace(/[^a-z0-9]/g,'').slice(0,16);
const T1=Date.parse('2026-12-08T10:00:00Z');

test('события одного lid ограничены (LIM_EV_LID в час), не только число запросов',async()=>{
  const c=club(); c.clock.t=T1; const lid=lidOf(7), ev=Array.from({length:20},()=>({e:'start',t:'perp'})); let ok=0, last=0;
  for(let i=0;i<120;i++){ const r=await c.call('POST','/api/lab/ev',{lid,ev},{ip:'10.5.5.5'}); last=r.status; if(r.status===200) ok++; else break; }
  assert.equal(last,429); assert.ok(ok*20<=LAB.LIM_EV_LID&&ok*20>LAB.LIM_EV_LID-40,'принято событий '+ok*20); });
test('события одной сети /24 ограничены (LIM_EV_IP) при разных lid',async()=>{
  const c=club(); c.clock.t=T1; const ev=Array.from({length:20},()=>({e:'start',t:'perp'})); let sent=0, last=0;
  for(let i=0;i<LAB.LIM_EV_IP/20+30;i++){ const r=await c.call('POST','/api/lab/ev',{lid:lidOf(1000+i),ev},{ip:'10.6.7.'+(i%250+1)}); last=r.status; if(r.status===200) sent+=20; else break; }
  assert.equal(last,429); assert.ok(sent<=LAB.LIM_EV_IP,'принято '+sent); });
test('rk3fit: параллельные запросы — один полный Scan lab',async()=>{
  const st=memoryStore(null), n={lab:0}, o=Object.assign({},st); o.scan=async(t,f)=>{ if(t==='lab'){ n.lab++; await new Promise(r=>setTimeout(r,20)); } return st.scan(t,f); };
  const c=club({store:o}); c.clock.t=T1;
  const rs=await Promise.all(Array.from({length:6},()=>c.call('GET','/api/lab/rk3fit'))); assert.ok(rs.every(r=>r.status===200)); assert.equal(n.lab,1,'Scan lab: '+n.lab);
  await c.call('GET','/api/lab/rk3fit'); assert.equal(n.lab,1,'повтор в пределах 6 ч — из кэша'); });
