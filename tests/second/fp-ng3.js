'use strict';

// ДЗ 3. Построения в локальных координатах листа. Из проекта нужны только исходные точки.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { V } = require('../../dz/ng/3/variants.js');

const errors = {};
function mistake(code, step, did, why, topic, item) {
  const source = item ? 'dz/ng/3/method.js, mistakes №' + item : 'Гипотеза по построению, внешнего источника нет';
  errors[code] = { task: code[0], step, did, why, topic, source };
}

mistake('a_parallel', 1, 'Провёл x₁₄ вдоль h′, за след взял B₄C₄.', 'Перепутал две ориентации оси.', 'Проецирующая плоскость');
mistake('a_y', 2, 'Для S₄ перенёс yS вместо zS.', 'Снял расстояние с оставшегося вида.', 'Перенос координат', 1);
mistake('a_flip', 2, 'Отложил zS по другую сторону x₁₄.', 'Потерял знак при развороте вида.', 'Направление линии связи');
mistake('a_vertex', 3, 'Взял за высоту S₄A₄.', 'Счёл A основанием высоты.', 'Расстояние до плоскости');
mistake('a_vertical', 3, 'Провёл высоту до следа по линии связи.', 'Построил перпендикуляр к оси вместо следа.', 'Направление высоты');
mistake('a_z', 3, 'Взял за H расстояние S₄ до x₁₄.', 'Принял уровень нуля за основание.', 'След основания');
mistake('a_complement', 4, 'Измерил наклон следа к линии связи.', 'Отсчитал угол от перпендикуляра к оси.', 'Наклон плоскости');

mistake('b_parallel', 2, 'Направил x₄₅ вдоль A₄B₄, измерил лучи от A₅.', 'Повторил правило первой замены.', 'Проецирующая прямая');
mistake('b_z', 3, 'Во второй замене отложил для всех точек z.', 'Повторил перенос с π₂.', 'Вторая замена', 2);
mistake('b_y', 3, 'На π₅ перенёс y от исходной оси x.', 'Выбрал на плане старую ось отсчёта.', 'Смена оси отсчёта', 1);
mistake('b_flip', 3, 'Отразил только S₅ относительно x₄₅ при x₁₄ через A′.', 'Сменил сторону переноса для вершины.', 'Знак расстояния');
mistake('b_adjacent', 4, 'Взял смежный угол.', 'Продлил один луч за вершину.', 'Внутренний двугранный угол');
mistake('b_plan', 4, 'Списал угол C′A′S′ с плана.', 'Увидел те же буквы на первом виде.', 'Искажение углов');
mistake('b_first', 2, 'Остановился на π₄, сдал угол и длины от A₄.', 'Счёл натуральную длину AB достаточной.', 'Две замены');

mistake('c_plan', 2, 'Взял радиус по плану.', 'Забыл второй катет Δz.', 'Истинный радиус', 3);
mistake('c_dz', 2, 'Взял за радиус только перепад высоты.', 'Принял вертикальный катет за гипотенузу.', 'Прямоугольный треугольник');
mistake('c_sum', 2, 'Сложил катеты радиуса.', 'Отложил оба отрезка на одной прямой.', 'Построение гипотенузы');
mistake('c_absolute', 2, 'Взял высоту точки от x вместо перепада с осью.', 'Не вычел высоту горизонтали.', 'Относительная высота');
mistake('c_start', 3, 'Прибавил радиус к проекции от самой точки.', 'Спутал радиус и перемещение.', 'Центр вращения');
mistake('c_side', 3, 'Повернул B и C отдельно, только первую точку отложил на другой стороне.', 'Не сохранил общее направление поворота.', 'Жёсткое вращение');
mistake('c_along', 3, 'От центра отложил радиус вдоль h′ в направлении от A к D (к B в №25).', 'Провёл след по оси вращения.', 'Плоскость вращения', 4);

mistake('d_plan', 2, 'Для S взял радиус по плану.', 'Упустил перепад высот S и A.', 'Истинный радиус', 3);
mistake('d_dz', 2, 'За радиус взял только |zS − zA|.', 'Пропустил построение центра на плане и его катета.', 'Катеты радиуса');
mistake('d_absolute', 2, 'Построил радиус с zS вместо |zS − zA|.', 'Счёл AT лежащей на π₁.', 'Положение оси вращения');
mistake('d_start', 3, 'Отложил радиус от S′ дальше от оси.', 'Спутал S′ с центром.', 'Центр вращения');
mistake('d_psi', 4, 'Записал острый угол с нормалью.', 'Забыл дополнить ψ до 90°.', 'Угол прямой с плоскостью');
mistake('d_horizontal', 4, 'Вычислил угол SA с π₁.', 'Принял основание за горизонтальную плоскость.', 'Выбор плоскости', 5);
mistake('d_axis', 4, 'Взял острый угол A′S₀ с осью A′T′.', 'Счёл горизонталь проекцией ребра на основание.', 'Проекция на основание');

const sub = (a, b) => a.map((x, i) => x - b[i]);
const scale = (a, k) => a.map(x => x * k);
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const cross = ([x,y,z], [u,v,w]) => [y*w-z*v, z*u-x*w, x*v-y*u];
const len = a => Math.hypot(...a);
const unit = a => scale(a, 1 / len(a));
const plan = a => a.slice(0, 2);
const perp = ([x,y]) => [-y,x];
const deg = rad => rad * 180 / Math.PI;
const angle = (a, b) => deg(Math.atan2(Math.abs(dot(perp(a), b)), dot(a, b)));
const acute = x => Math.min(x, 180 - x);

// Все векторы отсчитаны от A. Смещение новых осей исчезает при вычитании.
function height({A, B, C, S, h}, has) {
  const x14 = has('a_parallel') ? h : perp(h);
  const view = p => [dot(x14, plan(p)), p[2]];
  const b = view(B), c = view(C), s = view(S);
  if (has('a_y')) s[1] = S[1] + A[1] - A[2];
  if (has('a_flip')) s[1] = -S[2] - 2*A[2];
  const line = unit(sub(c, b));
  let H = Math.abs(dot(perp(line), sub(s, b)));
  if (has('a_vertical')) H /= Math.abs(line[0]);
  if (has('a_vertex')) H = len(s);
  if (has('a_z')) H = Math.abs(s[1] + A[2]);
  const alpha = acute(angle(line, [1,0]));
  return { H, SA4: len(s), alpha: has('a_complement') ? 90-alpha : alpha };
}

function faces({B, C, S}, has) {
  const x14 = unit(plan(B));
  const fourth = p => [dot(x14, plan(p)), p[2]];
  const ab = unit(fourth(B));
  const x45 = has('b_parallel') ? ab : perp(ab);
  function fifth(p) {
    if (has('b_first')) return fourth(p);
    let distance = dot(perp(x14), plan(p));
    if (has('b_z')) distance = p[2];
    if (has('b_y')) distance = p[1];
    if (has('b_flip') && p === S) distance *= -1;
    return [dot(x45, fourth(p)), distance];
  }
  const c = fifth(C), s = fifth(S);
  assert(len(c) > 1e-9 && len(s) > 1e-9);
  const dih = has('b_plan') ? angle(plan(C), plan(S)) : angle(c, s);
  return { dih: has('b_adjacent') ? 180-dih : dih, CA5: len(c), SA5: len(s) };
}

function radius(task, has, offset, dz, z) {
  const p = Math.abs(offset);
  const q = Math.abs(has(task+'_absolute') ? z : dz);
  let r = Math.hypot(p, q);
  if (has(task+'_plan')) r = p;
  if (has(task+'_dz')) r = q;
  if (has(task+'_sum')) r = p + q;
  return has(task+'_start') ? p + r : r;
}

function base({A, B, C, h}, has) {
  // Ось через A. D на BC или её продолжении. В №25 на оси лежит B.
  const fixedB = B[2] === 0;
  const p = fixedB ? C : B;
  const u = q => dot(h, plan(q));
  const v = q => dot(perp(h), plan(q));
  const r = radius('c', has, v(p), p[2], A[2]+p[2]);
  let b = [u(B), 0], c;
  if (has('c_along')) {
    // Первая точка попала на ось, прямая через D совпала с осью.
    const d = fixedB ? u(B) : u(B) - B[2]*(u(C)-u(B))/(C[2]-B[2]);
    const first = [u(p)+Math.sign(d)*r, 0];
    if (!fixedB) assert(Math.abs(first[0]-d) > 1e-9);
    if (!fixedB) b = first;
    c = fixedB ? first : [u(C), 0];
  } else {
    const ordinate = Math.sign(v(p))*r;
    if (!fixedB) b = [u(B), has('c_side') ? -ordinate : ordinate];
    // Подобие на прямой через неподвижную D. При раздельном вращении C строится своим радиусом.
    const vc = has('c_side') ? Math.sign(v(C))*Math.hypot(v(C), C[2]) : ordinate*C[2]/p[2];
    c = [u(C), fixedB && has('c_side') ? -vc : vc];
  }
  return { AB: len(b), BC: len(sub(b, c)), CA: len(c) };
}

function edge({A, S, n}, has) {
  const T = sub(S, scale(n, S[2]/n[2]));
  const axis = unit(plan(T));
  const r = radius('d', has, dot(perp(axis), plan(S)), S[2], A[2]+S[2]);
  const s = [dot(axis, plan(S)), r], t = [len(plan(T)), 0];
  assert(len(sub(s,t)) > 1e-9);
  const psi = acute(angle(s, sub(s, t)));
  let phi = 90-psi;
  if (has('d_psi')) phi = psi;
  if (has('d_horizontal')) phi = deg(Math.atan2(Math.abs(S[2]), len(plan(S))));
  if (has('d_axis')) phi = acute(angle(s, t));
  return { phi, AS0: len(s) };
}

function frame({A, B, C, S}) {
  const b = sub(B,A), c = sub(C,A);
  const n = cross(b,c);
  return { A, B:b, C:c, S:sub(S,A), n, h:unit(perp(plan(n))) };
}

const tasks = { a:height, b:faces, c:base, d:edge };
function measure(points, task, codes = []) {
  for (const code of codes) assert.equal(errors[code].task, task);
  return tasks[task](frame(points), code => codes.includes(code));
}

// Независимая сверка в пространстве без замены плоскостей и вращения.
function direct({A, B, C, S}) {
  const ab = sub(B,A), ac = sub(C,A), as = sub(S,A);
  const normal = cross(ab, ac), side = cross(ab, as);
  const H = Math.abs(dot(as, normal))/len(normal);
  const h = unit(cross([0,0,1], normal));
  const cos = (a,b) => dot(a,b)/(len(a)*len(b));
  return {
    H, SA4: Math.sqrt(dot(as,as)-dot(as,h)**2),
    alpha: deg(Math.acos(Math.abs(normal[2])/len(normal))),
    dih: deg(Math.acos(cos(normal,side))),
    CA5: len(normal)/len(ab), SA5: len(side)/len(ab),
    AB: len(ab), BC: len(sub(B,C)), CA: len(ac),
    phi: deg(Math.asin(H/len(as))), AS0: len(as)
  };
}

function generate() {
  const ok = {}, bad = {};
  const round = row => Object.fromEntries(Object.entries(row).map(([k,x]) => {
    assert(Number.isFinite(x) && x >= 0, k);
    return [k, +x.toFixed(6)];
  }));
  for (let i = 1; i <= 30; i++) {
    const expected = direct(V[i]);
    ok[i] = round(Object.assign({}, ...Object.keys(tasks).map(t => measure(V[i], t))));
    assert.deepEqual(Object.keys(ok[i]), Object.keys(expected));
    for (const [k,x] of Object.entries(expected)) assert(Math.abs(x-ok[i][k]) < 0.01, i+' '+k);
    for (const [code, {task}] of Object.entries(errors)) {
      (bad[code] ??= {})[i] = round(measure(V[i], task, [code]));
    }
  }
  return { errors, ok, bad };
}

if (require.main === module) {
  const data = generate();
  // Одна строка на вариант, чтобы было удобно сравнивать изменения в git.
  const rows = table => Object.entries(table).map(([i,row]) =>
    '      "'+i+'": '+JSON.stringify(row)).join(',\n');
  const bad = Object.entries(data.bad).map(([code,table]) =>
    '    "'+code+'": {\n'+rows(table)+'\n    }').join(',\n');
  const header = JSON.stringify({ errors }, null, 2).slice(0,-2);
  const json = header+',\n  "ok": {\n'+rows(data.ok)+'\n  },\n  "bad": {\n'+bad+'\n  }\n}';
  fs.writeFileSync(__dirname+'/fp-ng3.json', json+'\n');
  console.log('Проверено 30 × 11 величин. Моделей ошибок:', Object.keys(errors).length);
}
module.exports = { measure, generate };
