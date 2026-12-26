/* «Проверь мою точку»: студент прислал x, y, z — сошлось или нет, без правильных чисел в ответе. Все варианты ДЗ 1–5 и все темы РК3. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const CO=require('../lib/agent/ask/live/coords'), S=require('../lib/agent/sites'), G=require('../lib/rk3/gen');
const tasks=()=>{ const L=[]; for(let d=1;d<=5;d++) for(let v=1;v<=30;v++){ const id='dng'+d+'v'+v, C=S.taskOf({id}); if(C) L.push([id,C]); } for(const t of G.TOPICS) for(const seed of [4211,17,905]){ const id=t.id||t; L.push([id+':'+seed,{id, q:G.make(id,seed)}]); } return L; };
test('Запись точки — любая: скобки, пробелы, «к1», x= y= z=',()=>{
  for(const [q,p,v] of [['S(29; 121; 101) верно?','S',[29,121,101]],['к1 вышла 105 71 86 норм?','K₁',[105,71,86]],['K₂ = (79,1; 84,4; 66)','K₂',[79.1,84.4,66]],['у меня S x=40 y=90 z=70 норм','S',[40,90,70]],['точка D 65, 20, 39','D',[65,20,39]],['A(95,25,25)','A',[95,25,25]],['K x=10 z=20','K',[10,null,20]]]){ const c=CO.read(q,[]); assert.deepEqual(c&&[c.p,c.v],[p,v],q); }
  for(const q of ['на 2 шаге что делать','формат 210 297','как поделить 100 на 3','AB = 60 мм это верно?','в шаге 3 радиус 40','почему 30 градусов','h=40 а сторона 60']) assert.equal(CO.read(q,[]),null,q); });
test('Верная точка сходится, сдвинутая — нет, правильных чисел в ответе нет',()=>{ let n=0, dz=new Set();
  for(const [id,C] of tasks()) for(const [p,A] of CO.truth(C)){ if(!p) continue; const a=A[0], g=CO.truth(C).given.has(p); n++; dz.add(id);
      const ok=CO.check({p,v:g?a:a.map(x=>Math.round(x))},C); assert.equal(ok&&ok.v,true,id+' '+p+' верная: '+JSON.stringify(a)+' '+(ok&&ok.text));
      for(const i of [0,1,2]){ const w=a.slice(); w[i]+=33.3; const r=CO.check({p,v:w},C); assert.ok(r&&r.v!==true,id+' '+p+' сдвиг '+i); if(r.v===false&&!/названа|местами/.test(r.text)) assert.match(r.text,new RegExp('(^|[^a-z])'+'xyz'[i]+'(?![a-z])'));
        if(!g) for(const x of a) if(!Number.isInteger(x)) assert.ok(!r.text.includes(String(Math.round(x*10)/10).replace('.',',')),id+' '+p+' выдано число: '+r.text); } }
  assert.ok(n>400&&dz.size>=140,'точек '+n+', задач '+dz.size); console.log('точек',n,'задач',dz.size); });
test('Перепутал y и z — так и сказано; малая неточность отличается от ошибки',()=>{ const C=S.taskOf({id:'dng5v1'}), a=CO.truth(C).get('K₁')[0];
  assert.match(CO.check({p:'K₁',v:[a[0],a[2],a[1]]},C).text,/местами y и z/); assert.match(CO.check({p:'K₁',v:[a[0],a[1],a[2]+4]},C).text,/неточность/); assert.match(CO.check({p:'K₁',v:[a[0],a[1]+25,a[2]]},C).text,/ошибка в построении/); });
test('РК3: та же сверка через /api/marmelad (about rk3) — без модели',()=>{ const RT=require('../lib/rk3/tutor-route'), T=require('../lib/rk3/tutor'), C=T.taskOf({id:'perp', seed:4211, k:0, mode:'try'}), a=CO.truth({id:'perp', q:C.q}).get('D')[0];
  const ask=q=>{ const r=RT.localAnswer(C,{k:0},q,null,[]); return r&&r.kind==='local'?r.text:''; };
  assert.match(ask('D '+a.map(x=>Math.round(x)).join(' ')+' верно?'),/^Да, верно/); assert.match(ask('D '+Math.round(a[0])+' 70 '+Math.round(a[2])+' норм?'),/не сходится y/); assert.match(ask('Проверь мою точку'),/Сними линейкой/);
  assert.ok(!/Сними линейкой|сходится/.test(ask('почему D 65 20 39'))); });
