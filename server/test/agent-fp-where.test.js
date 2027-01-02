/* «Поиск прокола» (server/lib/agent/fp/where.js): ошибка, которой нет в списке, всё равно находится — по месту на листе */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const J=require('../lib/agent/fp'), W=require('../lib/agent/fp/where'), B=require('../lib/agent/fp/book');
const each=f=>{ for(const dz in W.MAP) for(const t in W.MAP[dz]) for(let n=1;n<=30;n++) if(J.tasksOf(dz,n).includes(t)) f(dz,t,n,J.task(dz,t,n)); };
/* студент честно отвечает: проверка не сходится, если его ошибка из тех, что она ловит; общая — если сломано одно из её мест */
function run(dz,t,n,bad){ const ans=[]; for(let i=0;i<12;i++){ const r=W.walk(dz,t,n,ans); assert.ok(r,dz+' '+t+' '+n); if(r.kind!=='check') return {r,ans}; const x=W.list(dz,t).find(y=>y.id===r.id); ans.push([r.id,bad===x.id||x.over&&x.over.includes(bad)?0:1]); } assert.fail('не кончается'); }

test('у каждой известной ошибки ДЗ 1, 2, 3, 5 есть ровно одно место, и тема у места настоящая',()=>{ each((dz,t,n,T)=>{ const L=W.list(dz,t);
  for(const x of L){ assert.ok(B.known(x.topic),dz+t+x.id); (x.at||[]).forEach(c=>assert.ok(T.errs[c],dz+' '+t+' '+x.id+' '+c)); (x.over||[]).forEach(id=>assert.ok(L.some(y=>y.id===id))); }
  for(const c in T.errs) assert.equal(L.filter(x=>!x.over&&W.catches(T,x).includes(c)).length,1,dz+' '+t+' '+c); });
  for(const dz in W.MAP) for(const t in J.SETS[dz].TASKS) assert.ok(W.has(dz,t),dz+' '+t); assert.equal(W.has('ng4','a11'),false); assert.equal(W.walk('ng3','constructor',1,[]),null); });

test('сломано любое место — путь приводит к нему; всё цело — так и сказано; касаний немного',()=>{ let max=0;
  each((dz,t,n)=>{ const v=J.SETS[dz].given(n); for(const x of W.list(dz,t).filter(x=>!x.over&&!(x.no&&x.no(v)))){ const {r,ans}=run(dz,t,n,x.id); assert.equal(r.kind,'place'); assert.equal(r.id,x.id,dz+' '+t+' '+n); assert.equal(r.step,x.k); max=Math.max(max,ans.length); }
    const ok=run(dz,t,n,null); assert.equal(ok.r.kind,'clear'); max=Math.max(max,ok.ans.length); });
  assert.ok(max<=6,String(max)); });

test('в текстах нет чисел ответа и пустых подстановок; «не знаю» — тоже место',()=>{ each((dz,t,n)=>{ const ans=[]; for(let i=0;i<12;i++){ const r=W.walk(dz,t,n,ans); if(r.kind!=='check') break; assert.doesNotMatch(r.text+r.how,/[{}]|undefined|\d+,\d/); ans.push([r.id,1]); } });
  const a=W.walk('ng3','c',5,[['d',-1]]); assert.equal(a.kind,'place'); assert.equal(a.hazy,true); });

test('ДЗ 3а: «три точки на одной прямой» — общая проверка: верный вид проходит всегда, чужая ось и чужие расстояния — нет',()=>{ const S=J.SETS.ng3, T=S.TASKS.a;
  const off=p=>{ const [a,b,c]=['A','B','C'].map(k=>p[k]), L=Math.max(Math.hypot(b[0]-a[0],b[1]-a[1]),Math.hypot(c[0]-b[0],c[1]-b[1]),Math.hypot(c[0]-a[0],c[1]-a[1])); return Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/L; };
  for(let n=1;n<=30;n++){ const v=S.given(n); assert.ok(off(T.run(v).view.p)<1e-6); for(const c of ['ax-front','ax-par','dist-y']) assert.ok(off(T.run(v,new Set([c])).view.p)>1.5,n+' '+c); } });

test('подделанный путь не проходит',()=>{ for(const a of [[['h',0]],[['line',2]],[['line',1],['d',1]],[['line',0],['d',0],['ax',1]],['x'],'line',[[]],Array(20).fill(['line',1])]) assert.equal(W.walk('ng3','a',5,a),null,JSON.stringify(a)); });
