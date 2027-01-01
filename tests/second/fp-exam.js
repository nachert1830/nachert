'use strict';

// Повторная сборка после P6: node tests/second/fp-exam.js
// До слияния P6 первым аргументом можно передать путь к его fp-ng3.js.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { V } = require('../../dz/ng/3/variants.js');
const external = process.argv.slice(2).find(arg => arg !== '--check');
const { generate, measure } = require(external ? path.resolve(external) : './fp-ng3.js');
const { errors, ok, bad } = generate();

const seed = 183007;
let state = seed;
function random() {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return state / 2**32;
}
function shuffle(items) {
  const list = [...items];
  for (let i = list.length-1; i > 0; i--) {
    const j = Math.floor(random()*(i+1));
    [list[i],list[j]] = [list[j],list[i]];
  }
  return list;
}
const range = n => Array.from({length:n}, (_,i) => i+1);
const tasks = ['a','b','c','d'];
const limit = k => ['alpha','dih','phi'].includes(k) ? 1.5 : 1;
const close = (a,b) => Object.keys(a).every(k => Math.abs(a[k]-b[k]) <= limit(k));
const near = {};
for (const code of Object.keys(errors)) {
  near[code] = range(30).filter(i => close(bad[code][i],ok[i]));
}

// Пары применяются последовательно к одному чертежу. Второй шаг не стирает первый.
const pairs = {
  a:['a_parallel+a_vertex','a_y+a_complement','a_flip+a_vertical','a_flip+a_complement'],
  b:['b_z+b_adjacent','b_y+b_adjacent','b_parallel+b_z','b_parallel+b_adjacent'],
  c:['c_absolute+c_start','c_absolute+c_sum','c_absolute+c_along','c_dz+c_along'],
  d:['d_dz+d_psi','d_plan+d_psi','d_absolute+d_psi','d_start+d_axis']
};

// Дополнительные ошибки чтения листа и выбора геометрического объекта.
function outside(task, i, choice) {
  const {A,B,C,S} = V[i];
  const row = measure(V[i],task);
  const front = (p,q) => Math.hypot(p[0]-q[0],p[2]-q[2]);
  switch (task) {
    case 'a':
      // Сняли длину до другой вершины на четвёртом виде.
      row.SA4 = measure({ A:choice ? B : C, B:A, C:choice ? C : B, S },task).SA4;
      break;
    case 'b':
      if (choice) return measure({A,B:C,C:B,S},task);
      [row.CA5,row.SA5] = [row.SA5,row.CA5];
      break;
    case 'c':
      if (choice) return { AB:front(A,B), BC:front(B,C), CA:front(C,A) };
      [row.AB,row.BC] = [row.BC,row.AB];
      break;
    case 'd':
      if (choice) row.phi = Math.atan2(Math.abs(S[1]-A[1]),front(S,A))*180/Math.PI;
      else row.AS0 = front(A,S);
  }
  return row;
}

function noisy(row, level) {
  return Object.fromEntries(Object.entries(row).map(([k,x]) => {
    const max = {alpha:90, dih:180, phi:90}[k] ?? Infinity;
    const bound = level*limit(k);
    let y;
    do {
      y = +(x + (2*random()-1)*bound).toFixed(2);
    } while (y < 0 || y > max || Math.abs(y-x) > bound);
    return [k,y];
  }));
}

const used = new Set();
const counts = [0,0,0];
const ticketKey = (task,i,truth) => [task,i,truth].join('/');
function buildTask(task, index, half, variants) {
  const codes = Object.keys(errors).filter(code => errors[code].task === task);
  const singles = (index+half)%2 ? 12 : 13;
  const doubles = index === half ? 3 : 4;
  const others = 20-singles-doubles;
  // Две доли по 25. В сумме на задачу по 25 замеров каждого уровня точности.
  const levels = shuffle(range(25).map(i => i <= singles ? 1 : 2));
  const tickets = [
    ...range(5).map(() => 'ok'),
    ...[...shuffle(codes), ...shuffle(codes)].slice(0,singles),
    ...shuffle(pairs[task]).slice(0,doubles),
    ...range(others).map(() => 'other')
  ];
  // В одной половине вариант задачи встречается только раз. Не оставляем
  // вырожденных пар и дополнительных ошибок с теми же числами, что в каталоге.
  for (let attempt = 0; attempt < 500; attempt++) {
    const remaining = shuffle(variants);
    const result = [];
    for (const truth of shuffle(tickets)) {
      const parts = truth.split('+');
      const choice = random() < 0.5;
      let raw;
      const j = remaining.findIndex(i => {
        if (used.has(ticketKey(task,i,truth))) return false;
        if (truth === 'ok') raw = measure(V[i],task);
        else if (truth === 'other') raw = outside(task,i,choice);
        else raw = measure(V[i],task,parts);
        if (truth === 'other' || parts.length === 2) {
          if (close(raw,ok[i]) || codes.some(code => close(raw,bad[code][i]))) return false;
        }
        return Object.values(raw).every(x => Number.isFinite(x) && x >= 0);
      });
      if (j < 0) break;
      const variant = remaining.splice(j,1)[0];
      const level = levels[result.length];
      const values = noisy(raw,level);
      for (const k of Object.keys(raw)) assert(Math.abs(values[k]-raw[k]) <= level*limit(k));
      result.push({ task, variant, values, truth });
    }
    if (!remaining.length) {
      for (const level of levels) counts[level]++;
      for (const row of result) used.add(ticketKey(task,row.variant,row.truth));
      return result;
    }
  }
  throw Error('Не удалось распределить варианты');
}

const variants = tasks.map(() => shuffle(range(30)));
const files = { 'fp-near': JSON.stringify(near,null,2) };
for (const [half,name] of ['open','sealed'].entries()) {
  const rows = tasks.flatMap((task,j) => buildTask(task,j,half,variants[j].slice(5*half,25+5*half)));
  assert.equal(counts[1],50*(half+1));
  assert.equal(counts[2],50*(half+1));
  const count = test => rows.filter(test).length;
  assert.equal(count(r => r.truth === 'ok'),20);
  assert.equal(count(r => r.truth === 'other'),15);
  assert.equal(count(r => r.truth.includes('+')),15);
  assert.equal(count(r => errors[r.truth]),50);
  assert(Object.keys(errors).every(code => rows.some(r => r.truth === code)));
  assert(rows.some(r => near[r.truth]?.includes(r.variant)));
  const cases = shuffle(rows).map((row,i) => ({id:name+'-'+String(i+1).padStart(3,'0'), ...row}));
  files['fp-'+name] = '[\n'+cases.map(row => '  '+JSON.stringify(row)).join(',\n')+'\n]';
}
assert.equal(used.size,200);
for (const [key,json] of Object.entries(files)) {
  const filename = path.join(__dirname,key+'.json');
  if (process.argv.includes('--check')) assert(fs.readFileSync(filename,'utf8') === json+'\n',key);
  else fs.writeFileSync(filename,json+'\n');
}
console.log('Зерно',seed,'— две выборки по 100 случаев');
