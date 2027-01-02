/* Контрольные замеры листа (lib/agent/fp/control) и маршрут преподавателя. Числа здесь не записаны: сверяем с расчётом ng*.js. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const CTL=require('../lib/agent/fp/control'), FP=require('../lib/agent/fp');
const ALL=Array.from({length:30},(_,i)=>i+1), DZ=['ng1','ng2','ng3','ng5'];
const SHEETS=Object.fromEntries(DZ.map(dz=>[dz,CTL.sheet(dz,ALL)]));
const run=(dz,n,task,e)=>FP.SETS[dz].TASKS[task].run(FP.SETS[dz].given(n),new Set(e||[])).m;
/* все замеры всех вариантов */
const each=f=>{ for(const dz of DZ) for(const r of SHEETS[dz]) for(const x of r.items) f(dz,r,x); };

test('на всех 30 вариантах есть 1–3 замера с названием, местом, числом и допуском; у ДЗ 4 и инж. графики — null',()=>{
  for(const dz of DZ){ assert.equal(SHEETS[dz].length,30,dz);
    for(const r of SHEETS[dz]){ assert.ok(r.items.length>=1&&r.items.length<=3,dz+' '+r.variant);
      for(const x of r.items){ assert.ok(x.title&&x.what&&!x.what.includes('\n')); assert.ok(x.value>=0&&x.value<300&&x.finds.length); assert.equal(x.tol,x.unit==='°'?2:1.5); } } }
  for(const dz of ['ng4','ig3','ig6','','__proto__']) assert.equal(CTL.sheet(dz,[1]),null,dz);
  assert.deepEqual(CTL.sheet('ng3',[0,31]),[]);
});

test('верный лист проходит на всех вариантах — и при другом верном выборе построения',()=>{
  each((dz,r,x)=>{ const E=FP.SETS[dz].TASKS[x.task].errs, free=new Set(Object.values(E).map(e=>e.also).filter(a=>a&&a[0]==='@'));
    for(const e of [[],...[...free].map(f=>[f])]){ const got=run(dz,r.variant,x.task,e)[x.id];
      assert.ok(Math.abs(got-x.value)<=x.tol,[dz,r.variant,x.task,x.id,e].join(' ')); } });
});

test('каждая ошибка из finds выводит свой замер за допуск (во всех своих формах)',()=>{
  each((dz,r,x)=>{ const E=FP.SETS[dz].TASKS[x.task].errs;
    for(const c of x.finds) for(const e of [[c]].concat(E[c].also?[[c,E[c].also]]:[]))
      assert.ok(Math.abs(run(dz,r.variant,x.task,e)[x.id]-x.value)>x.tol,[dz,r.variant,x.task,x.id,e].join(' ')); });
});

test('величины, зависящие от выбора студента, в замеры не попадают',()=>{
  each((dz,r,x)=>{ assert.ok(!(dz==='ng3'&&(x.id==='R'||x.id==='AT'))); assert.ok(!(dz==='ng5'&&/[12]$/.test(x.task))); });
});

test('share посчитан честно: пойманные без повторов на все известные ошибки варианта',()=>{
  for(const dz of DZ) for(const r of SHEETS[dz]){ const S=FP.SETS[dz], tasks=S.tasksOf?S.tasksOf(r.variant):Object.keys(S.TASKS);
    /* знаменатель считаем отдельно от control.js: все ошибки с числом; ДЗ 5 — две нормали это одна, а ошибки точки K уже есть в пересечении */
    const all=new Set(); for(const t of tasks){ const norm=dz==='ng5'&&/[12]$/.test(t), base=norm?S.TASKS[t.slice(0,-1)].errs:{};
      for(const [c,e] of Object.entries(S.TASKS[t].errs)) if(e.num!==false&&!base[c]) all.add((norm?t.slice(0,-1)+'n':t)+':'+c); }
    const got=new Set(); r.items.forEach(x=>x.finds.forEach(c=>got.add(x.task+':'+c)));
    for(const k of got) assert.ok(all.has(k),k);
    assert.equal(r.total,all.size); assert.equal(r.caught,got.size); assert.equal(r.share,got.size/all.size); }
});

const URL_='/api/teacher/control?dz=ng3&from=1&to=30';
async function setup(teacher){ const c=club({cfg:Object.assign({openSignup:true},teacher?{teacher}:{})}); await c.owner(); return c; }
const user=async(c,who,id)=>{ await c.yandex({id,first_name:who},{who}); return (await c.call('GET','/api/me',undefined,{as:who})).data.user.id; };

test('маршрут: преподавателю — числа и запись в журнале, студенту и гостю — отказ',async()=>{
  const c=await setup({panel:true,ctrl:false,k:5}), tid=await user(c,'tch','9001'); await user(c,'stu','9002');
  assert.equal((await c.call('POST','/api/admin/teacher/role',{id:tid},{as:'owner'})).status,200);
  const r=await c.call('GET',URL_,undefined,{as:'tch'});
  assert.equal(r.status,200,JSON.stringify(r.data)); assert.deepEqual(r.data.rows,SHEETS.ng3);
  const part=await c.call('GET','/api/teacher/control?dz=ng1&from=29&to=99',undefined,{as:'tch'});
  assert.deepEqual(part.data.rows.map(x=>x.variant),[29,30]);
  assert.equal((await c.call('GET','/api/teacher/control?dz=ng4',undefined,{as:'tch'})).status,400);
  for(const as of ['stu','nobody']){ const no=await c.call('GET',URL_,undefined,{as});
    assert.equal(no.status,as==='stu'?403:401,as); assert.equal(no.data.rows,undefined); }
  const log=(await c.call('GET','/api/admin/teacher/log',undefined,{as:'owner'})).data.log.filter(x=>x.what==='control');
  assert.deepEqual(log.map(x=>[x.who,x.a.dz,x.a.from,x.a.to]).sort((a,b)=>a[1]<b[1]?-1:1),[[tid,'ng1',29,30],[tid,'ng3',1,30]]);   /* часы стоят: порядок записей не задан */
});

test('при выключенной панели маршрута нет',async()=>{
  for(const t of [undefined,{panel:false,ctrl:true}]){ const c=await setup(t);
    const none=await c.call('GET','/api/nonexistent-route',undefined,{as:'owner'}), r=await c.call('GET',URL_,undefined,{as:'owner'});
    assert.equal(r.status,404); assert.deepEqual(r.data,none.data); }
});
