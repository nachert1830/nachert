/* копия записи в памяти (lib/store/memory.js) — по тем же правилам, что JSON туда и обратно */
'use strict';
const test=require('node:test'), assert=require('node:assert');
const {memoryStore}=require('../lib/store/memory');
test('хранилище в памяти: копия как у JSON, наружу не отдаёт свою запись',async()=>{ const s=memoryStore(), x={id:'a',n:1.5,z:-0,bad:NaN,inf:Infinity,u:undefined,f(){},nil:null,s:'я',b:false,d:new Date(0),l:[1,undefined,()=>1,[{q:undefined,w:2}]],o:{m:new Map([[1,2]]),p:Object.create(null)}};
  await s.put('t',x); const g=await s.get('t','a'); assert.deepStrictEqual(g,JSON.parse(JSON.stringify(x))); g.l.push(9); x.o.k=1; assert.deepStrictEqual((await s.get('t','a')).l.length,4); assert.equal((await s.get('t','a')).o.k,undefined); });
