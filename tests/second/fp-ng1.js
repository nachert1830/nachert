'use strict';

// ДЗ 1. Единые три группы замеров для всех фигур.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { V, types } = require('../../dz/ng/1/variants.js');
const errors = {};
function add(code, step, did, why, topic, item) {
  const source = item ? 'dz/ng/1/method.js, mistakes №'+item : 'Гипотеза по построению, внешнего источника нет';
  errors[code] = {task:code[0],step,did,why,topic,source};
}

add('a_wrong_view',1,'Опустил перпендикуляр на укороченном виде MN.','Не проверил, где MN видна без искажения.','Теорема о прямом угле',1);
add('a_middle',1,'Принял за K середину MN.','Перепутал середину BC и середину заданного отрезка.','Основание высоты');
add('a_main',2,'Записал главную проекцию AK как h.','Не учёл недостающую координату.','Истинная длина',3);
add('a_other',2,'Записал вторую проекцию AK как h.','Взял длину с искажённого вида.','Истинная длина',3);
add('a_sum',2,'Сложил катеты для h.','Развернул их вдоль одной прямой.','Гипотенуза');
add('a_origin',2,'При построении h взял координату A от x вместо перепада.','Принял прямую уровня за ось x.','Разность координат');
add('a_swap',3,'Переставил α и β высоты.','Перепутал подписи видов.','Обозначения проекций');
add('a_far',3,'В обоих треугольниках измерил угол у второго катета.','Перепутал острые углы.','Угол прямой с плоскостью');
add('a_x',3,'Снял углы проекций AK с осью x.','Принял наклон линии на листе за пространственный.','Наклон прямой');
add('a_delta',3,'Для α взял Δy, для β взял Δz.','Перепутал недостающие координаты.','Метод прямоугольного треугольника');

add('b_main',1,'Отложил от K к A₀ главную проекцию высоты.','Не достроил радиус поворота.','Совмещение',3);
add('b_other',1,'Отложил от K к A₀ вторую проекцию высоты.','Снял радиус с другого вида.','Совмещение',3);
add('b_delta',1,'Взял за KA₀ один перепад с MN.','Забыл катет в главном виде.','Радиус поворота');
add('b_short',2,'Отложил KB без поправки на укороченном виде и вернул B по связи.','Принял обе проекции MN за натуральные.','Откладывание отрезка',2);
add('b_from_m',2,'Отложил KB от M в направлении к N.','Начал отсчёт с конца заданного отрезка.','Привязка размеров');
add('b_size',3,'Принял за BC высоту треугольника, сторону 60 у параллелограмма или диагональ 120 у трапеции.','Перенёс на основание размер другого отрезка.','Размеры фигуры');
add('b_leg',2,'Вместо KB отложил полную сторону треугольника, AB параллелограмма или диагональ трапеции.','Перепутал размер на наклонном отрезке с отрезком оси.','Засечка в совмещении');
add('b_mn',3,'Взял длину MN за BC.','Счёл, что сторона обязана заполнить отрезок.','Отрезок и прямая');
add('b_bc_short',3,'Перенёс истинную длину BC циркулем на укороченный вид.','Не использовал линии связи.','Искажение длины',2);
add('b_bc_read',3,'Списал BC с укороченного вида.','Выбрал неверный вид для замера.','Искажение длины',2);
add('b_half',3,'Записал половину BC как всю сторону.','Перенёс в ответ размер от середины.','Целое и половина');

add('c_height',2,'Подписал у плоскости оба угла высоты.','Счёл AK линией ската сразу к двум плоскостям.','Линия ската',5);
add('c_level',2,'Вместо второй линии ската взял MN.','Перепутал линию уровня и линию ската.','Наибольший наклон');
add('c_right',2,'Второй наклон получил дополнением главного до 90°.','Перенёс прямой угол между видами на два наклона.','Углы плоскости');
add('c_normal',3,'Снял оба наклона нормали вместо наклонов плоскости.','Забыл дополнить углы.','Нормаль и плоскость');
add('c_swap',3,'Поменял местами наклоны плоскости.','Перепутал π₁ и π₂.','Плоскости проекций');
add('c_zero',1,'Для MN указал нулевой наклон и ко второму виду.','Принял прямую уровня за параллельную x.','Прямая уровня');
add('c_axis',1,'Для MN отсчитал угол от линии связи.','Не отложил угол от оси x.','Угол прямой уровня');

const sub = (a,b) => a.map((x,i) => x-b[i]);
const dot = (a,b) => a.reduce((s,x,i) => s+x*b[i],0);
const len = a => Math.hypot(...a);
const cross = ([x,y,z],[u,v,w]) => [y*w-z*v,z*u-x*w,x*v-y*u];
const deg = t => t*180/Math.PI;
const slope = (rise,run) => deg(Math.atan2(Math.abs(rise),Math.abs(run)));
const projected = (v,k) => Math.hypot(v[0],v[3-k]);

function sheet({A,M,N}) {
  const mn = sub(N,M), am = sub(A,M);
  // j видна на главном виде, k восстанавливаем по второй проекции.
  const k = mn[2] === 0 ? 2 : 1, j = 3-k;
  const length = Math.hypot(mn[0],mn[j]);
  const mk = (am[0]*mn[0]+am[j]*mn[j])/length;
  const ak = t => am.map((x,i) => x-t*mn[i]);
  const v = ak(mk/length);
  const p = projected(v,k), q = projected(v,j), d = Math.abs(v[k]);
  return {A,M,mn,k,j,length,mk,ak,v,p,q,d,h:Math.hypot(p,d),ratio:Math.abs(mn[0])/length};
}

function height(s,code) {
  const {A,mn,k,ak,p,q,d} = s;
  let v = s.v;
  if (code === 'a_wrong_view') v = ak((A[0]-s.M[0])/mn[0]);
  if (code === 'a_middle') v = ak(0.5);
  const [x,y,z] = v;
  let h = Math.hypot(projected(v,k),d);
  if (code === 'a_main') h = p;
  if (code === 'a_other') h = q;
  if (code === 'a_sum') h = p+d;
  if (code === 'a_origin') h = Math.hypot(p,A[k]);
  // Углы строят заново по проекциям, независимо от записанной h.
  let alpha = slope(z,projected(v,2)), beta = slope(y,projected(v,1));
  if (code === 'a_swap') [alpha,beta] = [beta,alpha];
  if (code === 'a_far') [alpha,beta] = [90-alpha,90-beta];
  if (code === 'a_x') [alpha,beta] = [slope(y,x),slope(z,x)];
  if (code === 'a_delta') [alpha,beta] = [slope(y,projected(v,2)),slope(z,projected(v,1))];
  return {h,alpha,beta};
}

function figure(s,code) {
  const {type,ratio,length,mk} = s;
  let h = s.h;
  if (code === 'b_main') h = s.p;
  if (code === 'b_other') h = s.q;
  if (code === 'b_delta') h = s.d;
  // Ось отсчёта вдоль MN, B со стороны M, C со стороны N.
  const {side,diag} = type.params || {};
  let KB;
  if (type.code === 'tri') KB = h/Math.tan(Math.PI/3);
  if (type.code === 'par') KB = Math.sqrt(side**2-h**2);
  if (type.code === 'trap') KB = Math.sqrt(diag**2-h**2)-h;
  if (code === 'b_leg') KB = side ?? diag ?? 2*KB;
  if (code === 'b_short') KB /= ratio;
  if (code === 'b_from_m') KB = Math.abs(mk-KB);
  let BC = type.code === 'par' ? type.params.BC : 2*KB + (type.code === 'trap' ? h : 0);
  if (code === 'b_size') BC = side ?? diag ?? h;
  if (code === 'b_mn') BC = length;
  if (code === 'b_bc_short') BC /= ratio;
  if (code === 'b_bc_read') BC *= ratio;
  if (code === 'b_half') BC /= 2;
  return {KB,BC,A0B:Math.hypot(h,KB)};
}

function plane({mn,v,k,j,p,d},code) {
  const n = cross(mn,v);
  const level = [-n[k],0,0];
  level[k] = n[0];
  const steep = cross(n,level);
  let main = slope(d,p), other = slope(steep[j],projected(steep,j));
  let tilt = slope(mn[j],mn[0]);
  if (code === 'c_height') other = slope(v[j],projected(v,j));
  if (code === 'c_level') other = tilt;
  if (code === 'c_right') other = 90-main;
  if (code === 'c_normal') [main,other] = [90-main,90-other];
  if (code === 'c_swap') [main,other] = [other,main];
  if (code === 'c_zero') tilt = 0;
  if (code === 'c_axis') tilt = 90-tilt;
  return {plane1:k === 2 ? main : other, plane2:k === 1 ? main : other, tilt};
}

function direct({A,M,N},type) {
  const u = sub(N,M), w = sub(A,M), n = cross(u,w);
  const h = len(n)/len(u);
  const v = cross(n,u);
  const KB = type.code === 'tri' ? h/Math.sqrt(3) : type.code === 'par'
    ? Math.sqrt((60-h)*(60+h)) : Math.sqrt((120-h)*(120+h))-h;
  const BC = type.code === 'tri' ? 2*h/Math.sqrt(3) : type.code === 'par'
    ? 100 : 2*Math.sqrt(120**2-h*h)-h;
  const B = M.map((x,i) => x+u[i]*(dot(w,u)/dot(u,u)-KB/len(u)));
  return { h, alpha:deg(Math.asin(Math.abs(v[2])/len(v))), beta:deg(Math.asin(Math.abs(v[1])/len(v))),
    KB,BC,A0B:len(sub(A,B)),plane1:deg(Math.acos(Math.abs(n[2])/len(n))),
    plane2:deg(Math.acos(Math.abs(n[1])/len(n))),tilt:deg(Math.acos(Math.abs(u[0])/len(u))) };
}

const tasks = {a:height,b:figure,c:plane};
function round(row) {
  return Object.fromEntries(Object.entries(row).map(([k,x]) => {
    assert(Number.isFinite(x) && x >= 0,k);
    return [k,+x.toFixed(6)];
  }));
}
function generate() {
  const ok = {}, bad = {};
  for (let i=1; i<=30; i++) {
    const type = types.find(t => t.from<=i && i<=t.to);
    const s = {...sheet(V[i]), type};
    ok[i] = round({...height(s),...figure(s),...plane(s)});
    for (const [k,x] of Object.entries(direct(V[i],type))) assert(Math.abs(ok[i][k]-x)<0.01,i+' '+k);
    for (const [code,{task}] of Object.entries(errors)) {
      (bad[code] ??= {})[i] = round(tasks[task](s,code));
    }
  }
  return {errors,ok,bad};
}
if (require.main === module) {
  const data = generate();
  const rows = table => Object.entries(table).map(([i,row]) => '      "'+i+'": '+JSON.stringify(row)).join(',\n');
  const bad = Object.entries(data.bad).map(([code,table]) => '    "'+code+'": {\n'+rows(table)+'\n    }').join(',\n');
  const header = JSON.stringify({errors},null,2).slice(0,-2);
  fs.writeFileSync(__dirname+'/fp-ng1.json',header+',\n  "ok": {\n'+rows(data.ok)+'\n  },\n  "bad": {\n'+bad+'\n  }\n}\n');
  console.log('Проверены 30 × 9 величин. Моделей ошибок:', Object.keys(errors).length);
}
module.exports = {generate};
