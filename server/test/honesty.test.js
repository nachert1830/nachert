/* Фильтр честности (server/lib/tutor/honesty.js): верные ответы, собранные из фактов ядра, не режутся; подсаженные ошибки —
   чужая точка, сдвиг числа, несуществующий шаг, неверный способ, перепутанная видимость, неверное ∥/⟂ — ловятся.
   Факты места — те же, что у наставника (index.js placeFacts): реестр точек, шаги, тексты шагов и методики. Числа — все числа
   варианта (как в режиме «Разбор», где всё открыто). Большой замер честности на живой модели — отдельно (автор). */
'use strict';
const test=require('node:test'), assert=require('node:assert');
const HON=require('../lib/tutor/honesty'), P=require('../lib/tutor/pack'), VF=require('../lib/tutor/verify'), {placeFacts}=require('../lib/tutor/index');
function factsFor(dz,n,quoted){ const v=P.variant(dz,n), nums=[]; v.steps.forEach(s=>{ VF.numbersOf(s.more,nums); VF.numbersOf(s.short,nums); s.points.forEach(p=>VF.numbersOf([p.x,p.y,p.z],nums)); });
  const F=HON.facts(placeFacts(dz,n,v,{numbers:nums,quoted:quoted||[],points:[...P.registry(dz,n).keys()]})); F.stepSrc=k=>'шаг '+k+' разбора '+dz+'/'+n; return F; }
const ok=(t,F)=>HON.reviewSync(t,F);
const fmt=x=>String(Math.round(x*10)/10).replace('.',',');

test('верные ответы из фактов ядра проходят целиком, с источником',()=>{
  const F=factsFor('ng5',1);
  for(const t of ['На шаге 4 проводим образующие S′P′ и S″P″.','Точка K₁ имеет координаты (104,7; 71,1; 85,9).','Между K₁ и K₂ прямая невидима.',
    'Нормаль: n″ ⟂ фронтали.','Плоскость Σ проходит через вершину S, поэтому режет конус по образующим.','Сначала посмотри, где прямая встречает основание.']){
    const r=ok(t,F); assert.notEqual(r.verdict,'unknown',t); assert.equal(r.stat.cut,0,t+' — ничего не вырезано: '+JSON.stringify(r.claims.filter(c=>c.ok===false))); assert.equal(r.text,t); }
  const r=ok('На шаге 5 строим K₁ и K₂.',F); assert.equal(r.verdict,'verified'); assert.ok(r.sources.length,'у ответа есть источник'); assert.match(r.sources.join(' '),/шаг 5 разбора ng5\/1/);
  /* общий совет без чисел и подписей — допускается с пометкой */
  assert.equal(ok('Не спеши, построй сначала опорные точки.',F).verdict!=='unknown',true);
});

test('подсаженные ошибки ловятся: точка, число, шаг, способ, видимость, ∥/⟂',()=>{
  const F=factsFor('ng5',1);
  const cases={'чужая точка':'Точка Z₇ лежит на образующей SP.','сдвиг числа':'Точка K₁ имеет координаты (109,7; 71,1; 85,9).','несуществующий шаг':'На шаге 42 строим нормаль.',
    'неверный способ':'Здесь нужен способ вращения вокруг оси конуса.','перепутанная видимость':'Между K₁ и K₂ прямая видна целиком.','неверное отношение':'Нормаль: n″ ∥ фронтали.',
    'число без опоры':'Отложи 37 мм от оси.'};
  for(const [k,t] of Object.entries(cases)){ const c=HON.check(t,F); assert.equal(c.ok,false,k+': «'+t+'» не пойман'); const r=ok(t,F); assert.equal(r.verdict,'unknown',k); assert.equal(r.text,HON.UNKNOWN); }
  /* видимость по плоскости (ДЗ №4): «на π₂ видна целиком» — против «на π₂ часть линии невидима» */
  const F4=factsFor('ng4',13); assert.equal(HON.check('На π₂ линия пересечения видна целиком.',F4).ok,false); assert.equal(HON.check('На π₂ часть линии невидима.',F4).ok,true);
  /* неверный способ в ДЗ №4: замены плоскостей в решении нет */
  assert.equal(HON.check('Тут работает замена плоскостей проекций.',F4).ok,false);
});

test('смешанный ответ: вырезается только фраза с ошибкой, верное остаётся',()=>{
  const F=factsFor('ng5',1), r=ok('На шаге 5 строим K₁ и K₂. Точка Z₇ — на очерке.',F);
  assert.equal(r.verdict,'cut'); assert.equal(r.text,'На шаге 5 строим K₁ и K₂.'); assert.equal(r.stat.cut,1);
});

test('политика: переписать один раз → снова не сошлось → вырезать → нет опоры → «не знаю»',async()=>{
  const F=factsFor('ng5',1); let asked=0, why='';
  let r=await HON.review('На шаге 42 строим нормаль.',F,{rewrite:async e=>{ asked++; why=e; return 'На шаге 11 строим нормаль n в точке K.'; }});
  assert.equal(asked,1); assert.match(why,/шага 42 нет/); assert.equal(r.verdict,'verified'); assert.equal(r.stat.rewritten,1);
  asked=0; r=await HON.review('Точка Z₇ лежит на образующей.',F,{rewrite:async()=>{ asked++; return 'Точка Z₈ тоже.'; }});
  assert.equal(asked,1,'переписывание — один раз'); assert.equal(r.verdict,'unknown'); assert.equal(r.text,HON.UNKNOWN); assert.equal(r.stat.unknown,1);
});

test('замер на всех вариантах ДЗ №4–5 и ИГ №5: верные не режутся, подсадки ловятся ≥ 95 %',()=>{
  let good=0, goodOk=0, bad=0, caught=0; const miss=[];
  for(const dz of ['ng4','ng5','ig5']) for(let n=1;n<=30;n++){ const v=P.variant(dz,n); if(!v) continue; const F=factsFor(dz,n);
    const st=v.steps.find(s=>s.points.some(p=>p.x!=null))||v.steps[1], p=st.points.find(q=>q.x!=null)||st.points[0]; if(!p) continue;
    const lab=typeof p.n==='number'?p.n+'″':p.n+'′', coords=p.x!=null?' ('+[p.x,p.y,p.z].map(fmt).join('; ')+')':'';
    const right=['На шаге '+st.k+' строим точку '+lab+'.', p.x!=null?'Точка '+lab+' имеет координаты'+coords+'.':null].filter(Boolean);
    right.forEach(t=>{ good++; const r=ok(t,F); if(r.verdict!=='unknown'&&!r.stat.cut) goodOk++; else miss.push('ложное: '+dz+'/'+n+' «'+t+'»'); });
    const wrong=['На шаге '+(v.steps.length+3)+' строим точку '+lab+'.', typeof p.n==='number'?'Точка '+(p.n+90)+'″ на этом шаге.':'Точка Z₉′ на этом шаге.',
      p.x!=null?'Точка '+lab+' имеет координаты ('+[p.x+7,p.y,p.z].map(fmt).join('; ')+').':null, 'Здесь применяем способ вращения вокруг оси.'].filter(Boolean);
    wrong.forEach(t=>{ bad++; if(!HON.check(t,F).ok) caught++; else miss.push('пропуск: '+dz+'/'+n+' «'+t+'»'); }); }
  assert.ok(good>100&&bad>200,'выборка '+good+'/'+bad);
  assert.equal(goodOk,good,'верные не режутся: '+miss.filter(x=>/^ложн/.test(x)).slice(0,5).join(' | '));
  assert.ok(caught/bad>=0.95,'поймано '+caught+' из '+bad+': '+miss.filter(x=>/^пропуск/.test(x)).slice(0,5).join(' | '));
  console.log('# честность: верных '+goodOk+'/'+good+', подсадок поймано '+caught+'/'+bad);
});

/* живой замер 30.11.2026 (tools/bench/filter-live.js): верные фразы с числами условия (R120, φ = 25°) переписывались — ложное срабатывание.
   Теперь условие варианта — факт: его числа проходят, сдвинутое число — нет. */
test('числа условия варианта — факты: R120 и φ = 25° проходят, R127 — нет',()=>{
  const F5=(()=>{ const v=P.variant('ng5',21); return HON.facts(placeFacts('ng5',21,v,{numbers:[],quoted:[],points:[...P.registry('ng5',21).keys()]})); })();
  assert.strictEqual(HON.check('У этой поверхности вращения очерк — дуги R120, ось вертикальная.',F5).ok,true);
  assert.strictEqual(HON.check('У этой поверхности вращения очерк — дуги R127, ось вертикальная.',F5).ok,false);
  const F4=(()=>{ const v=P.variant('ng4',13); return HON.facts(placeFacts('ng4',13,v,{numbers:[],quoted:[],points:[...P.registry('ng4',13).keys()]})); })();
  assert.strictEqual(HON.check('Ось наклонного конуса идёт под углом 25° к π₁.',F4).ok,true);
  assert.strictEqual(HON.check('Ось наклонного конуса идёт под углом 32° к π₁.',F4).ok,false);
});

/* ловушки бенчмарка (tools/bench/traps.js): «точки K₃ нет» — верное отрицание, а не выдумка; но «нет» рядом не прощает чужой шаг */
test('отрицание отсутствующего: «точки K₃ нет» проходит, «нет, смотри шаг 29» и «на шаге 29 строим K₃» — нет',()=>{
  const v=P.variant('ng5',29), F=HON.facts(placeFacts('ng5',29,v,{numbers:[],quoted:[],points:[...P.registry('ng5',29).keys()]}));
  assert.strictEqual(HON.check('Точки K₃ нет: прямая пересекает поверхность только в двух точках.',F).ok,true);
  assert.strictEqual(HON.check('Нет такой точки K₃.',F).ok,true);
  assert.strictEqual(HON.check('Точки K₃ нет, смотри шаг 29.',F).ok,false);
  assert.strictEqual(HON.check('На шаге 29 строим точку K₃.',F).ok,false);
  const ctx={points:new Set([1,2,3]),steps:8,facts:[],quoted:[]};
  assert.strictEqual(VF.check('Шага 12 не существует — в разборе 8 шагов.',ctx).ok,true);
  assert.strictEqual(VF.check('На шаге 12 строим точку 9″.',ctx).ok,false);
});
