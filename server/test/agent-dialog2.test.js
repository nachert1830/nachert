/* Приёмка разговора на других вариантах: [задача, шаг, реплики, что обязано быть в последнем ответе]. «» — ловушка: «да / нет» в последнем ответе быть не должно.
   Предмет — из прошлых реплик, утверждение — из последней (live/index.carry). Моделей нет. */
'use strict';
process.env.TALK_NO_TEST='1';
const test=require('node:test'), assert=require('node:assert/strict');
const {talk}=require('./agent-dialog.test'), SET=require('./data/agent-dialog2.json');
let once=null; const all=()=>once||(once=(async()=>{ const out=[]; for(const [t,k,turns,want] of SET){ const A=await talk({id:t,t,k:k-1,seed:1,turns:turns.map(q=>({q}))}); out.push({at:t+' ш'+k+' '+turns.join(' / '), want, a:A[A.length-1]}); } return out; })());
const YN=/^(да|нет)(?![а-яё])/i;
test('приёмка: последняя реплика понята через прошлые — не меньше 93 %',async()=>{ const L=(await all()).filter(x=>x.want), bad=L.filter(x=>!new RegExp(x.want,'i').test(x.a)); assert.ok(bad.length<=L.length*0.07,bad.map(x=>x.at+' → '+x.a.slice(0,90)).join('\n')); });
test('ложных «да» и «нет» нет: обратный вердикт и ловушки',async()=>{ const bad=(await all()).filter(x=>{ const m=YN.exec(x.a); if(!m) return false; if(!x.want) return true; const w=/^\^(Да|Нет)/.exec(x.want); return !!w&&w[1].toLowerCase()!==m[1].toLowerCase()&&!new RegExp(x.want,'i').test(x.a); }); assert.deepEqual(bad.map(x=>x.at+' → '+x.a.slice(0,90)),[]); });
