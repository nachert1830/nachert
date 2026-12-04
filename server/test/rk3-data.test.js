/* Данные условия РК3 — только целые миллиметры (05.12, автор: «никому не нужны такие точности» — в таблице были 5,1; 36,6; 103,8).
   Координаты точек, концы прямых, центры, оси, размеры поверхностей — целые; неизвестная координата точки A (её находят
   построением) — null, в таблице «—». 11 тем × 60 задач × обычная/сложная + 40 пробных билетов. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const GEN=require('../lib/rk3/gen');
const N=+process.env.RK3_SEEDS||60, isI=v=>v==null||typeof v!=='number'||Math.abs(v-Math.round(v))<1e-9;
function bad(q){ const out=[]; Object.entries(q.coords||{}).concat(q.sizes||[]).forEach(([k,v])=>{ const a=Array.isArray(v)?v:[v]; if(!a.every(isI)) out.push(k+' = '+JSON.stringify(a)); }); return out; }
for(const T of GEN.TOPICS) test('РК3 · '+T.id+': данные условия — целые мм',()=>{ const B=[];
  for(let i=1;i<=N;i++) for(const h of [false,true]){ const q=GEN.make(T.id,i*37+11,h); assert.ok(q,'нет задачи '+T.id+' '+i); bad(q).forEach(x=>B.push(i+': '+x));
    /* у точки A на поверхности неизвестна ровно одна координата — та, которую строят */
    if(q.view&&q.coords&&q.coords.A){ const nul=q.coords.A.filter(v=>v==null).length; if(nul!==1) B.push(i+': у A неизвестных координат '+nul); } }
  assert.deepEqual(B.slice(0,8),[]); });
test('РК3 · пробный билет: данные — целые мм',()=>{ const B=[]; for(let s=1;s<=40;s++) GEN.ticket(s).forEach(q=>bad(q).forEach(x=>B.push(s+' '+q.L+': '+x))); assert.deepEqual(B.slice(0,8),[]); });
