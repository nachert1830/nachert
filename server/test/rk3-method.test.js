/* Методика РК3 (server/lib/rk3/gen.js), критика 05.12: каждый шаг разбора — одно построение на чертеже (у шага есть что рисовать),
   и всё, что текст шага называет по имени проекции (O′, C″, S″, O₁″, E₁″…), уже подписано на чертеже к этому шагу. Ни NaN/undefined в текстах. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const GEN=require('../lib/rk3/gen');
const strip=s=>String(s||'').replace(/<[^>]+>/g,'');
const SEEDS=+process.env.RK3_SEEDS||30;
for(const T of GEN.TOPICS) test('РК3 · '+T.id+': шаги рисуют, подписи = текст',()=>{ const bad=[];
  for(let seed=1;seed<=SEEDS;seed++) for(const hard of [false,true]){ const q=GEN.make(T.id,seed,hard); assert.ok(q,'нет задачи '+T.id+' '+seed);
    const labs=new Set(), add=L=>(L||[]).forEach(x=>{ if(x.l) labs.add(strip(x.l).replace(/\s/g,'')); });
    add(q.given);
    [q.cond,q.answer].forEach(t=>{ if(/NaN|undefined|Infinity|\[object/.test(strip(t))) bad.push(seed+': '+strip(t).slice(0,80)); });
    q.steps.forEach((s,k)=>{ add(s.it); const t=strip(s.t);
      if(!s.it||!s.it.length) bad.push(seed+(hard?'h':'')+' шаг '+(k+1)+': ничего не рисует');
      if(/NaN|undefined|Infinity|\[object/.test(t)) bad.push(seed+' шаг '+(k+1)+': '+t.slice(0,80));
      (t.match(/(?<![A-Za-zА-Яа-я])[A-ZА-Я0-9][₀-₉0-9]?[′″‴]/g)||[]).forEach(tk=>{ if(!labs.has(tk)) bad.push(seed+(hard?'h':'')+' шаг '+(k+1)+': «'+tk+'» в тексте, на чертеже нет'); }); }); }
  assert.deepEqual(bad.slice(0,8),[]); });
