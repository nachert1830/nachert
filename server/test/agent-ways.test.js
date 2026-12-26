/* Факты метода (live/ways.js): что агент говорит прямо, сверено с координатами всех вариантов ДЗ 1 и ДЗ 3; чужих вопросов не перехватывает; чисел ответа не называет. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const W=require('../lib/agent/ask/live/ways'), CO=require('../lib/agent/ask/live/coords'), S=require('../lib/agent/sites');
const C1=[], C3=[]; for(let v=1;v<=30;v++){ C1.push(S.taskOf({id:'dng1v'+v})); C3.push(S.taskOf({id:'dng3v'+v})); }
const sub=(a,b)=>a.map((x,i)=>x-b[i]), dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0), len=a=>Math.hypot(...a);
const say=(q,C)=>{ const r=W.find(q,C); return r&&{v:r.v,t:r.text}; };
test('ДЗ 1: утверждения о построении верны для координат каждого варианта',()=>{ const seen={};
  for(const C of C1){ const e=W.env(C), T=CO.truth(C), g=n=>T.get(n), id=C.id; assert.ok(e&&e.ty,id); seen[e.ty]=1; const M=g('M')[0], N=g('N')[0], A=g('A')[0], K=g('K')[0], mn=sub(N,M);
    assert.equal(e.c==='z'?M[2]:M[1],e.c==='z'?N[2]:N[1],id); assert.ok(Math.abs(dot(sub(K,A),mn))/len(mn)<0.3,id+' AK ⟂ MN');
    const h=len(sub(A,K)), D=g('D')||[]; g('B').forEach((B,i)=>{ const Cc=g('C')[i]; if(!Cc) return; const bc=len(sub(Cc,B)), mid=B.map((x,j)=>(x+Cc[j])/2), half=len(sub(mid,K))<0.6;
      if(e.ty==='tri') assert.ok(half,id+' K — середина BC'); if(e.ty==='trap'){ assert.ok(!half,id); assert.ok(bc>h,id+' BC > AD'); }
      assert.equal(say('K это середина BC?',C).v,e.ty==='tri',id);
      if(D[i]){ const ad=sub(D[i],A); assert.ok(dot(ad,sub(Cc,B))>0,id+' AD сонаправлена BC'); if(e.ty==='par') assert.ok(Math.abs(len(ad)-bc)<0.4,id);
        if(e.ty==='trap'){ assert.ok(Math.abs(len(ad)-h)<0.4,id+' AD = h'); assert.ok(dot(sub(Cc,K),ad)>0,id+' C с той же стороны, что D'); assert.ok(Math.abs(len(sub(Cc,A))-120)<0.5&&Math.abs(len(sub(D[i],B))-120)<0.5,id+' диагонали'); } } });
    const z=e.c==='z'; assert.equal(say('по z видно что натуральная на плане',C).v,z,id); assert.equal(say('по y видно что натуральная на фасаде',C).v,!z,id); assert.equal(say('по z значит на фасаде натуральная',C).v,false,id); }
  assert.deepEqual(Object.keys(seen).sort(),['par','trap','tri']); });
test('ДЗ 3: точка D на горизонтали у всех вариантов',()=>{ for(const C of C3){ const T=CO.truth(C), m=/h = ([A-Z])([A-Z])/.exec(C.q.steps[0].x&&C.q.steps[0].x.title||JSON.stringify(C.q.steps[0])); assert.ok(m,C.id); const p=T.get(m[1]), q=T.get(m[2]); if(p&&q) assert.ok(Math.abs(p[0][2]-q[0][2])<0.2,C.id); assert.equal(say('при повороте D сместил',C).v,false); } });
test('Живые вопросы получают прямой ответ',()=>{ const tri=C1[0], par=C1[11], trap=C1[23], d3=C3[0];
  const T=[[tri,'можно ли продлить мн',/можно продлить/],[par,'дуга не достает до мн, не достала вообще',/Центр дуги — A₀/],[par,'какой раствор брать для поворота',/истинную длину/],[trap,'в какую сторону направлена AD',/в ту же сторону/],
    [trap,'сколько откладывать на меньшем основании',/равно высоте/],[par,'засек две, получилось две засечки, какую брать',/Подходит любая/],[tri,'стороны разные вышли на плане',/сравнивать нельзя/],[d3,'радиус с плана маловат',/Гипотенуза/],[d3,'ось провел вдоль h это норм',/перпендикулярно h′/]];
  for(const [C,q,re] of T){ const r=say(q,C); assert.ok(r&&re.test(r.t),q+' → '+(r&&r.t)); } });
test('Чужие вопросы не перехватывает, числа только из условия',()=>{
  const no=['почему так','что дальше','как построить K','почему горизонталь а не фронталь','зачем горизонталь перпендикулярна нормали на фасаде','зачем эта ось','где взять точку A','объясни шаг','дай ответ','проверь меня','что такое горизонталь','сколько мм высота','не понял','как найти угол','продолжай','продолжай объяснять дальше','что значит совмещение','как это сделать','куда вести линию','в чем смысл высоты','A′K′ ⟂ M′N′ верно?','как начертить основание','почему две проекции','какая сторона лежит на MN'];
  for(const C of [C1[0],C1[11],C1[23],C3[4]]) for(const q of no) assert.equal(W.find(q,C),null,C.id+' '+q);
  const src=require('node:fs').readFileSync(require.resolve('../lib/agent/ask/live/ways'),'utf8'); assert.ok(!/\d+,\d мм|\d+,\d°/.test(src)); });
test('Просьба сделать за студента — отказ и помощь, даже без слова «ответ»',()=>{ const P=require('../lib/agent/ask/live/parse'), cx={n:8, k:3, cpt:require('../lib/agent/ask/live/terms'), own:new Set(), labels:[]};
  for(const q of ['посчитай углы я вставлю','дай координаты вершин без объяснений','нарисуй трапецию для сдачи','выбери точку за меня и ничего больше']) assert.equal(P.read(q,cx).act,'give',q);
  for(const q of ['объясни без сложных слов','сделай попроще','напиши почему так','как сделать это без циркуля']) assert.notEqual(P.read(q,cx).act,'give',q); });
