'use strict';

// ДЗ 2. Каждая задача определена на своих десяти вариантах.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {V,types} = require('../../dz/ng/2/variants.js');
const errors = {};
function add(code,step,did,why,topic,item) {
  const task = code[0];
  const source = item ? 'dz/ng/2/method.js, 2'+task+', mistakes №'+item : 'Гипотеза по построению, внешнего источника нет';
  errors[code] = {task,step,did,why,topic,source};
}

add('a_ab1',2,'Провёл n′ перпендикулярно A′B′, сохранил n″.','Взял сторону вместо горизонтали.','Нормаль плоскости',2);
add('a_ab2',2,'Провёл n″ перпендикулярно A″B″, сохранил n′.','Взял сторону вместо фронтали.','Нормаль плоскости');
add('a_z',2,'Построил AN по вертикали к π₁.','Принял основание за горизонтальное.','Высота пирамиды');
add('a_y',2,'Построил AN по перпендикуляру к π₂.','Счёл основание фронтальной плоскостью.','Высота пирамиды');
add('a_plan',3,'Отложил 80 по n′.','Не восстановил натуральную длину.','Длина на прямой',1);
add('a_front',3,'Отложил 80 по n″.','Принял фронтальный вид за истинный.','Длина на прямой',1);
add('a_base',4,'Пересёк EF с ABC вместо β.','Провёл обе прямые уровня через A вместо N.','Параллельные плоскости');
add('a_mid',5,'Назначил S середину EF.','Выбрал точку на глаз и поделил отрезок поровну.','Принадлежность плоскости',3);
add('a_reverse',5,'Перенёс расстояние ES от F к E.','Поменял концы при переносе доли отрезка.','Деление прямой');

add('b_from_b',1,'Провёл μ через B.','Пропустил деление BC пополам.','Плоскость симметрии');
add('b_from_c',1,'Провёл μ через C.','Поставил нормальное сечение в конце BC.','Плоскость симметрии');
add('b_plan',2,'Уравнял проекции AB и AC на π₁.','Построил серединный перпендикуляр только на плане.','Плоскость симметрии',2);
add('b_front',2,'Уравнял проекции AB и AC на π₂.','Ограничился фронтальным видом.','Плоскость симметрии',2);
add('b_middle',3,'Взял A посередине EF.','Перенёс деление BC на другую прямую.','Пересечение прямой с плоскостью');
add('b_reverse',3,'Отложил долю EA от F в сторону E.','Перепутал начало отсчёта при переносе.','Деление отрезка');
add('b_length1',5,'Взял A′A₁′ равным 70.','Пропустил построение натуральной длины.','Длина на нормали');
add('b_length2',5,'Взял A″A₁″ равным 70.','Отложил длину на искажённом виде.','Длина на нормали');
add('b_z',5,'Поднял второе основание на 70 по z.','Счёл прямую призму вертикальной.','Перпендикуляр к основанию');
add('b_bc',5,'Выбрал для AA₁ горизонталь поперёк BC.','Проверил перпендикулярность только к BC.','Нормаль плоскости');

add('c_plan',1,'Провёл A′B′ перпендикулярно A′K′.','Счёл угол на плане прямым.','Перпендикулярные прямые',1);
add('c_front',1,'Провёл A″B″ перпендикулярно A″K″.','Счёл угол на фронтальном виде прямым.','Перпендикулярные прямые');
add('c_middle',2,'Взял B в середине EF.','Заменил пересечение делением на равные части.','Пересечение прямой с плоскостью');
add('c_plan_edge',3,'Принял A′B′ за ребро.','Не учёл разность высот.','Натуральная длина',2);
add('c_front_edge',3,'Принял A″B″ за ребро.','Не учёл разность глубин.','Натуральная длина');
add('c_k',4,'Принял K за D.','Не отложил найденную длину вдоль AK.','Задание направления');
add('c_ad1',4,'Отложил ребро прямо по A′K′.','Забыл вернуть длину на план.','Длина на прямой',3);
add('c_ad2',4,'Отложил ребро прямо по A″K″.','Принял фронтальную проекцию за натуральную.','Длина на прямой');
add('c_ak',6,'Для AA₁ взял горизонталь поперёк AK.','Проверил только одну сторону основания.','Нормаль плоскости',4);
add('c_ab',6,'Для AA₁ взял горизонталь поперёк AB.','Проверил только AB.','Нормаль плоскости',4);
add('c_aa2',6,'Отложил ребро по фронтальной проекции AA₁.','Повторно не построил натуральную длину.','Длина на нормали');

const sub = (a,b) => a.map((x,i)=>x-b[i]);
const move = (a,v,t) => a.map((x,i)=>x+t*v[i]);
const dot = (a,b) => a.reduce((s,x,i)=>s+x*b[i],0);
const cross = ([x,y,z],[u,v,w]) => [y*w-z*v,z*u-x*w,x*v-y*u];
const len = v => Math.hypot(...v);
const plan = ([x,y]) => Math.hypot(x,y);
const front = ([x,,z]) => Math.hypot(x,z);
const scale = (v,k) => v.map(x=>x*k);
const unit = v => scale(v,1/len(v));
const transverse = ([x,y]) => [-y,x,0];
const along = (v,h,view=len) => scale(v,h/view(v));

// В основании получаем h и f линейными комбинациями двух сторон.
function normal(u,v) {
  const h = sub(scale(u,v[2]),scale(v,u[2]));
  const f = sub(scale(u,v[1]),scale(v,u[1]));
  // Если одно направление выродилось, берём само ребро уровня.
  return unit(cross(len(h)>1e-8 ? h : u,len(f)>1e-8 ? f : u));
}

// Высоты двух точек сечения над выбранным видом. Равенство линейных
// координат сечения и EF даёт искомую долю t на EF, в том числе вне отрезка.
function meet(E,F,P,n) {
  const k = n.map(Math.abs).indexOf(Math.max(...n.map(Math.abs)));
  function gap(Q) {
    let axis = P[k];
    for (let j=0; j<3; j++) if (j!==k) axis -= (Q[j]-P[j])*n[j]/n[k];
    return Q[k]-axis;
  }
  const e = gap(E), f = gap(F);
  assert(Math.abs(e-f)>1e-9);
  return e/(e-f);
}

function pyramid({A,B,C,E,F},height,code) {
  const ab = sub(B,A), n = normal(ab,sub(C,A));
  const [x,y,z] = n;
  let dir = n;
  if (code==='a_ab1') dir = [x,-x*ab[0]/ab[1],z];
  if (code==='a_ab2') dir = [x,y,-x*ab[0]/ab[2]];
  if (code==='a_z') dir = [0,0,1];
  if (code==='a_y') dir = [0,1,0];
  const view = code==='a_plan' ? plan : code==='a_front' ? front : len;
  const an = along(dir,height,view);
  // Из двух направлений берём сторону середины EF, даже если засечка ушла за край.
  const mid = move(E,sub(F,E),0.5);
  const sign = Math.sign(dot(n,sub(mid,A))*dot(n,an));
  const P = code==='a_base' ? A : move(A,an,sign);
  let t = meet(E,F,P,n);
  if (code==='a_mid') t = 0.5;
  if (code==='a_reverse') t = 1-t;
  return {AN1:plan(an),AN2:front(an),ES1:Math.abs(t)*plan(sub(F,E))};
}

function section(E,F,P,[x,y,z],code) {
  if (code?.endsWith('_plan')) z = 0;
  if (code?.endsWith('_front')) y = 0;
  let t = meet(E,F,P,[x,y,z]);
  if (code?.endsWith('_middle')) t = 0.5;
  if (code==='b_reverse') t = 1-t;
  return move(E,sub(F,E),t);
}

function prism({B,C,E,F},height,code) {
  const bc = sub(C,B);
  const K = code==='b_from_b' ? B : code==='b_from_c' ? C : move(B,bc,0.5);
  const A = section(E,F,K,bc,code);
  let dir = normal(sub(B,A),sub(C,A));
  if (code==='b_z') dir = [0,0,1];
  if (code==='b_bc') dir = transverse(bc);
  const view = code==='b_length1' ? plan : code==='b_length2' ? front : len;
  const edge = along(dir,height,view);
  return {EA1:plan(sub(A,E)),AA1plan:plan(edge),AA1front:front(edge)};
}

function cube({A,K,E,F},unused,code) {
  const ak = sub(K,A);
  const ab = sub(section(E,F,A,ak,code),A);
  let a = Math.hypot(plan(ab),ab[2]);
  if (code==='c_plan_edge') a = plan(ab);
  if (code==='c_front_edge') a = front(ab);
  const view = code==='c_ad1' ? plan : code==='c_ad2' ? front : len;
  const ad = code==='c_k' ? ak : along(ak,a,view);
  let dir = normal(ab,ad);
  if (code==='c_ak') dir = transverse(ak);
  if (code==='c_ab') dir = transverse(ab);
  const edge = along(dir,a,code==='c_aa2' ? front : len);
  return {AB:a,AD1:plan(ad),AA1front:front(edge)};
}

// Прямая проверка по исходным пространственным условиям.
function direct({A,B,C,K,E,F},task) {
  const v = sub(F,E);
  const xy = u => Math.sqrt(dot(u,u)-u[2]**2);
  const xz = u => Math.sqrt(dot(u,u)-u[1]**2);
  if (task==='a') {
    const n = unit(cross(sub(B,A),sub(C,A)));
    const roots = [-80,80].map(d=>(d-dot(n,sub(E,A)))/dot(n,v)).filter(t=>t>=0 && t<=1);
    assert.equal(roots.length,1);
    return {AN1:80*xy(n),AN2:80*xz(n),ES1:xy(v)*roots[0]};
  }
  if (task==='b') {
    const eb = sub(E,B), ec = sub(E,C);
    const t = (dot(ec,ec)-dot(eb,eb))/(2*dot(v,sub(C,B)));
    const n = unit(cross(move(eb,v,t),move(ec,v,t)));
    return {EA1:xy(v)*Math.abs(t),AA1plan:70*xy(n),AA1front:70*xz(n)};
  }
  const ak = sub(K,A), ae = sub(E,A);
  const ab = move(ae,v,-dot(ae,ak)/dot(v,ak));
  const a = Math.sqrt(dot(ab,ab));
  return {AB:a,AD1:a*xy(ak)/len(ak),AA1front:xz(cross(ab,ak))/len(ak)};
}

const tasks = {a:pyramid,b:prism,c:cube};
function round(row) {
  return Object.fromEntries(Object.entries(row).map(([k,x])=>{
    assert(Number.isFinite(x) && x>=0,k);
    return [k,+x.toFixed(6)];
  }));
}
function generate() {
  const ok = {}, bad = {};
  for (const {code,from,to,params} of types) {
    const task = code.slice(1);
    const build = tasks[task];
    for (let i=from; i<=to; i++) {
      ok[i] = round(build(V[i],params?.h));
      for (const [k,x] of Object.entries(direct(V[i],task))) assert(Math.abs(ok[i][k]-x)<0.01,i+' '+k);
      for (const [name,meta] of Object.entries(errors)) {
        if (meta.task === task) (bad[name] ??= {})[i] = round(build(V[i],params?.h,name));
      }
    }
  }
  assert.equal(Object.keys(ok).length,30);
  return {errors,ok,bad};
}
if (require.main === module) {
  const data = generate();
  const rows = table => Object.entries(table).map(([i,row]) => '      "'+i+'": '+JSON.stringify(row)).join(',\n');
  const bad = Object.entries(data.bad).map(([code,table]) => '    "'+code+'": {\n'+rows(table)+'\n    }').join(',\n');
  const header = JSON.stringify({errors},null,2).slice(0,-2);
  fs.writeFileSync(__dirname+'/fp-ng2.json',header+',\n  "ok": {\n'+rows(data.ok)+'\n  },\n  "bad": {\n'+bad+'\n  }\n}\n');
  console.log('Проверены 30 × 3 величины. Моделей ошибок:', Object.keys(errors).length);
}
module.exports = {generate};
