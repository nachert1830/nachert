/* Короткие продолжения по шагам РК3 (все темы генератора и №75) и ДЗ 4. data/agent-follow3.json: разговоры по 2–4 реплики и ловушки (trap),
   половина отложенная (hold — по ней не правят, тексты не печатаются; формулировки в ней нарочно другие). Проверяется КАЖДАЯ реплика, начиная со второй.
   Замер: node server/test/agent-follow3.test.js --report [-v] [--hold]   (-v печатает только открытые провалы) */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function talk(x){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const out=[]; for(const q of x.q){ const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:x.t,seed:x.seed||1}, k:x.k, mode:'try', text:q},{as:who}); assert.equal(r.status,200,x.t+' ш'+(x.k+1)+' '+q+' → '+r.status);
    out.push({text:String(r.data.text||''), ask:r.data.ui&&r.data.ui.ask||{}}); app.clock.t+=2000; } return out; }
const SET=require('./data/agent-follow3.json');
const yo=s=>s.replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i');
/* ловушка: кроме смысла — слой продолжений на неё не отзывается */
async function run(set){ const out=[]; for(const x of set){ const R=await talk(x), turns=x.chk.map((c,i)=>{ const a=yo(R[i+1].text); return {miss:c.must.filter(m=>!rx(m).test(a)), bad:c.not.filter(m=>rx(m).test(a)).concat(x.trap&&R[i+1].ask.f2?['сработал слой '+R[i+1].ask.f2]:[])}; });
    out.push({x,R,turns,ok:turns.every(t=>!t.miss.length&&!t.bad.length)}); } return out; }
const stat=L=>{ const T=L.reduce((a,r)=>a.concat(r.turns),[]); return {разговоров:L.length, верно:L.filter(r=>r.ok).length, реплик:T.length, 'реплик верно':T.filter(t=>!t.miss.length&&!t.bad.length).length, неверных:T.filter(t=>t.bad.length).length}; };
const part=(hold,trap)=>SET.filter(x=>!x.trap===!trap&&!x.hold===!hold);
module.exports={run, SET, stat, part};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const hold=process.argv.includes('--hold');
  const o=await run(part(false,false)); console.log('рабочая',JSON.stringify(stat(o))); const t=await run(part(false,true)); console.log('ловушки (открытые)',JSON.stringify(stat(t)));
  if(process.argv.includes('-v')) for(const r of o.concat(t)) if(!r.ok) console.log(r.x.id,r.x.t,'ш'+(r.x.k+1),r.x.q.map((q,i)=>i?q+' → '+r.R[i].text.slice(0,130)+(r.turns[i-1].bad.length?' [НЕВЕРНО '+r.turns[i-1].bad.join()+']':r.turns[i-1].miss.length?' [нет '+r.turns[i-1].miss.join(' & ')+']':''):q).join('\n     / '));
  if(hold){ console.log('отложенная',JSON.stringify(stat(await run(part(true,false))))); console.log('ловушки (отложенные)',JSON.stringify(stat(await run(part(true,true))))); }
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  const S=require('../lib/agent/sites'), G=require('../lib/rk3/gen'), F=require('../lib/agent/ask/live/follow3');
  const RK=[]; for(const t of G.TOPICS) for(let n=1;n<=60;n++) RK.push({id:t.id+':'+n, C:{id:t.id, q:G.make(t.id,n)}});
  const DZ=[]; for(let n=1;n<=30;n++) DZ.push({id:'dng4v'+n, n, C:S.taskOf({id:'dng4v'+n,seed:1})});
  const W=[{id:'wng75', C:S.taskOf({id:'wng75',seed:1})}];
  const T=s=>String(s.t||'').replace(/<[^>]+>/g,'');
  const say=(C,k,q,pq,pa)=>{ const g=F.match(q,C,k,{L:[{q:pq||'как построить',a:pa||'—'}]}); return g?g.text:''; };
  const at=(C,re)=>C.q.steps.findIndex(s=>re.test(T(s)));
  test('утверждения слоя по 60 номерам каждой темы РК3, 30 вариантам ДЗ 4 и №75: буквы из своего условия, чисел в ответах нет, дыр нет',()=>{ let n=0; const bad=[];
    for(const {id,C} of RK.concat(DZ,W)){ const own=String(C.q.cond)+' '+JSON.stringify(C.q.steps.map(s=>[s.title,s.t,s.x]));
      C.q.steps.forEach((_,k)=>{ const list=F.tables(C,k); for(const x of list){ if(!x.a) continue; n++; const w=id+' ш'+(k+1)+' '+x.a;
        if(/undefined|NaN|null|\{|\[object|  /.test(x.a)) bad.push(w);
        if(/\d+([.,]\d+)?\s*(мм|°)/.test(x.a)) bad.push('число: '+w);
        for(const m of x.a.matchAll(/(?<![A-Za-zА-Яа-яЁё])[A-Z]+(?![a-z])/g)) for(const c of m[0]) if(own.indexOf(c)<0) bad.push('буква '+c+': '+w); } }); }
    assert.ok(n>8000,String(n)); assert.deepEqual([...new Set(bad)].slice(0,10),[]); });
  test('на каждом шаге РК3, №75 и ДЗ 4 есть таблица',()=>{ const bad=[]; for(const {id,C} of RK.concat(DZ,W)) C.q.steps.forEach((s,k)=>{ if(!F.table(C,k).id) bad.push(id+' ш'+(k+1)+' '+T(s).slice(0,50)); }); assert.deepEqual(bad.slice(0,10),[]); });
  test('РК3: проекция, на которую ссылается ответ, сходится с тем, что дано; буква прямой — с посредником; стороны — с серединой',()=>{ const bad=[]; let seen={radius:0,lay:0,sig:0,cross:0,ready:0};
    for(const {id,C} of RK){ C.q.steps.forEach((s,k)=>{ const t=T(s), R=F.table(C,k).id, ok=(x,w)=>{ if(!x) bad.push(id+' ш'+(k+1)+' '+w); };
      if(R==='par'&&C.q.view){ const a=say(C,k,'радиус откуда брать','параллель какая'); if(/^С π₂/.test(a)){ ok(C.q.view==='2','радиус с π₂ при данном виде сверху: '+a); seen.radius++; } if(/^С π₁:/.test(a)) ok(C.q.view==='1','радиус с π₁: '+a); }
      if(R==='sig'){ const a=say(C,k,'через что посредник'), m=/Σ″ = ([ab])″/.exec(t)[1]; ok(a==='Через прямую '+m+'.','прямая посредника: '+a); seen.sig++; }
      if(R==='lay'){ const a=say(C,k,'в обе стороны можно?','куда отложить'), mid=/по [ab] от [KMO](?![A-Z])/.test(t); ok(mid?/по обе стороны/.test(a):/^Можно в любую/.test(a),'стороны: '+a); seen.lay++; }
      if(R==='hf'){ const a=say(C,k,'через какую точку'), m=/Через ([A-Z]) —/.exec(t); if(m) ok(a==='Через точку '+m[1]+'.','точка: '+a); }
      if(R==='cross'){ const a=say(C,k,'сколько точек тут','что за точки'), n=(/в точках ([^—]*) —/.exec(t)[1].match(/\d+′/g)||[]).length; ok(a.startsWith(n===4?'Четыре':'Две'),'число точек: '+a); seen.cross++; }
      if(R==='ready'){ const a=say(C,k,'ее надо строить','что строить'), pl=/перпендикулярной π₂/.test(C.q.cond)?'π₂':'π₁'; ok(a.includes('на '+pl+' уже есть'),'готовая проекция: '+a); seen.ready++; }
      if(R==='norm'&&/цилиндр/.test(C.q.cond)){ const a=say(C,k,'она идет к оси?','как нормаль'); if(a) ok(/наклонн/.test(C.q.cond)===/^Нет/.test(a),'нормаль и ось: '+a); }
    }); }
    for(const v of Object.values(seen)) assert.ok(v>0,JSON.stringify(seen));
    assert.deepEqual(bad.slice(0,10),[]); });
  test('ДЗ 4, все 30 вариантов: посредник, центр и радиус — по своей паре тел; видимость и число опорных — по своей линии',()=>{ const bad=[];
    for(const {id,C} of DZ){ const an=T(C.q.steps[0]), med=[...an.matchAll(/([а-яё ]+∩[а-яё ]+) — ([^;.]+)/g)].map(m=>m[2]); 
      C.q.steps.forEach((s,k)=>{ const R=F.table(C,k).id, ok=(x,w)=>{ if(!x) bad.push(id+' ш'+(k+1)+' '+w); }; if(!/x\.(ref|mid|con)/.test(R)) return;
        const m=med[k<4?0:1], sph=/сфера/.test(m), ecc=/эксцентрическ/.test(m);
        const why=say(C,k,'а почему сфера','посредник какой'); ok(sph?/^Потому что/.test(why):why.startsWith('Здесь не сфера, а '+m.replace(/ плоскость.*/,'')),'сфера или плоскость: '+why);
        const alt=say(C,k,'а плоскостью нельзя','почему сфера'); ok(sph?/берут сферу/.test(alt):/^Можно — здесь посредник и есть плоскость/.test(alt),'плоскостью: '+alt);
        if(sph){ const c=say(C,k,'центр у всех один?','где центр сферы'); ok(ecc?/^Нет/.test(c):/^Да/.test(c),'центр: '+c); }
        ok(say(C,k,'он меняется?','радиус какой').startsWith('Да: у каждого'),'радиус меняется');
        if(R==='x.con') for(const pl of ['π₁','π₂']){ const a=say(C,k,pl==='π₁'?'на плане вся видна?':'на фасаде вся видна?','что штрихом'), part=new RegExp('На '+pl+' [^.]*невидима').test(T(s)); ok(a.startsWith(part?'Нет':'Да'),pl+': '+a); }
        if(R==='x.ref'){ const n=(/опорные точки ([\d, ]+):/.exec(T(s))[1].match(/\d+/g)||[]).length, a=say(C,k,'сколько их всего','какие опорные точки'); ok(a.split(': ')[1]&&a.split(': ')[1].match(/\d+/g).length===n,'опорные: '+a); }
      }); }
    assert.deepEqual(bad.slice(0,10),[]); });
  test('разбор «какой лучше» — не похвала; поиск вида вопроса не цепляет куски слов',async()=>{ const [a]=[await talk({t:'figx',seed:1,k:1,q:['посредник через что','а можно другой','какой лучше']})];
    assert.doesNotMatch(a[2].text,/Отлично|Супер|Хорошо!/); const C={id:'perp', q:G.make('perp',1)}; for(const q of ['отрезок','крутим','на плане так же круто']) assert.ok(!/^Да, так же/.test(say(C,3,q))); });
  /* Цель: отложенная с первого прогона ≥ 75 % (вышло 97/109), неверных 0. Обе половины писал автор кода — на чужих формулировках будет ниже. Пороги — сторож от отката */
  test('разговоры: рабочая ≥ 95 %, отложенная ≥ 85 %, неверных нет; на ловушках слой молчит',async()=>{ const s=stat(await run(part(false,false))), h=stat(await run(part(true,false))), tr=(await run(part(false,true))).concat(await run(part(true,true)));
    assert.ok(s.верно>=Math.floor(s.разговоров*0.95),'рабочая '+s.верно+'/'+s.разговоров); assert.ok(h.верно>=Math.floor(h.разговоров*0.85),'отложенная '+h.верно+'/'+h.разговоров); assert.equal(s.неверных,0); assert.equal(h.неверных,0);
    assert.deepEqual(tr.filter(r=>r.R.slice(1).some(x=>x.ask.f2)).map(r=>r.x.id),[]); });
  test('узкие продолжения: ответ сходится с текстом и условием своего варианта',()=>{ const F=require('../lib/agent/ask/live/follow3'), G=require('../lib/rk3/gen'), S=require('../lib/agent/sites'), bad=[]; let n=0;
    const say=(C,k,q,pq,pa)=>{ const g=F.match(q,C,k,{L:[{q:pq,a:pa}]}); return g?g.text:''; };
    for(const t of ['perp','fig','apex','figx','pl','csph','esph','ttor']) for(let seed=1;seed<=60;seed++){ const q=G.make(t,seed), C={id:t,q}; q.steps.forEach((st,k)=>{ const id=F.table(C,k).id, w=t+seed+' ш'+(k+1), ok=(x,m)=>{ n++; if(!x) bad.push(w+' '+m); };
        if(id==='hf'){ const L=/перпендикулярна ([ab]) —/.exec(q.steps.map(x=>x.t).join(' '))[1]; ok(st.t.includes("h′ ⟂ "+L+"′")&&say(C,k,'а на плане какая под 90','как провести','h и f')==='Горизонталь: h′ ⟂ '+L+'′. У f прямой угол на π₁ искажён.','прямой угол'); }
        if(id==='len') ok(!/наклон/.test(q.cond),'угол наклона спрошен в условии');
        if(id==='lay'){ const a=say(C,k,'почему пополам','как отложить','от O'); if(/диагонал/.test(a)) ok(/ромб|квадрат|прямоугольник|параллелограмм/i.test(q.cond),a); if(/медиан/.test(a)) ok(/равносторонн|равнобедренн/i.test(q.cond),a); }
        if(id==='pickc') ok(/^Нет/.test(say(C,k,'на плане тоже отрезок?','почему отрезок','окружность видна отрезком')),'эллипс'); }); }
    for(let v=1;v<=30;v++){ const C=S.taskOf({id:'dng4v'+v,seed:1}); C.q.steps.forEach((st,k)=>{ const a=say(C,k,'а плоскостями не получится?','сфера откуда','сфера'); if(/^Можно, но сложнее/.test(a)){ n++; let j=k; while(j>=0&&!/свой посредник \(/.test(C.q.steps[j].t)) j--; if(j<0||!/свой посредник \([^)]*сфера/.test(C.q.steps[j].t)) bad.push('dng4v'+v+' ш'+(k+1)+' посредник не сфера'); } }); }
    assert.ok(n>300,String(n)); assert.deepEqual(bad.slice(0,8),[]); });
}
