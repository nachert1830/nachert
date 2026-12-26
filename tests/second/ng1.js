'use strict'
const { V } = require('../../dz/ng/1/variants.js')
const move = (a, u, t) => a.map((x, i) => x + t * u[i])
const sub = (a, b) => move(a, b, -1)
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0)
const length = a => Math.hypot(...a)
const unit = a => a.map(x => x / length(a))
const cross = ([a,b,c], [x,y,z]) => [b*z-c*y, c*x-a*z, a*y-b*x]

// Отсчёт вдоль MN от основания высоты. Знак обхода условием не задан.
function solve(v, { A, M, N }) {
  const u = unit(sub(N, M))
  const K = move(M, u, dot(sub(A, M), u))
  const height = sub(A, K)
  const h = length(height)
  const normal = unit(cross(u, height))
  const slope = [2, 1].map(i => Math.asin(Math.abs(height[i]) / h) * 180 / Math.PI)
  const plane = [2, 1].map(i => Math.acos(Math.abs(normal[i])) * 180 / Math.PI)
  const solutions = []
  function add(b, c, d) {
    solutions.push({ K, h, slope, plane, B: move(K, u, b), C: move(K, u, c),
      BC: Math.abs(c-b), BK: Math.abs(b), ...(d == null ? {} : { D: move(A, u, d) }) })
  }
  for (const sign of [-1, 1]) {
    if (v <= 10) add(-sign*h/Math.sqrt(3), sign*h/Math.sqrt(3))
    else if (v <= 20) {
      for (const b of [-1, 1].map(s => s*Math.sqrt(60**2-h**2))) add(b, b+sign*100, sign*100)
    } else {
      // Проекция диагонали AC равна полусумме оснований.
      const c = sign*Math.sqrt(120**2-h**2)
      if (Math.abs(c) > h) add(sign*h-c, c, sign*h)
    }
  }
  return solutions
}
const all = Object.fromEntries(Object.entries(V).map(([v, data]) => [v, solve(+v, data)]))

function expected(v, { h, slope, plane, B, C, D, BC }) {
  const [akA1, akA2] = slope
  const [plA1, plA2] = plane
  const vertices = D ? { B, C, D } : { B, C }
  return {
    answers: { h, akA1, akA2, plA1, plA2, V: { A: V[v].A, ...vertices } },
    text: [...(D ? [] : [BC]), h, ...slope, ...plane, ...Object.values(vertices).flat()]
  }
}
const site = require('./site-answers.json').ng1

// У чисел в выгрузке пропадают конечные нули. Точность определяется полем.
function compare(actual, target, path = '', tolerance = 0.00005) {
  if (typeof target === 'number') {
    return typeof actual === 'number' && Math.abs(actual - target) <= tolerance + 1e-9
      ? [] : [path + ': ' + actual + ' ≠ ' + target]
  }
  if (Array.isArray(target) && actual?.length !== target.length) return [path + ': размер']
  return Object.entries(target).flatMap(([k, value]) =>
    compare(actual?.[k], value, path ? path+'.'+k : k,
      k === 'text' ? 0.05 : tolerance))
}

const failures = []
for (let v = 1; v <= 30; v++) {
  const row = site[v]
  const numbers = row?.text?.join(' ').replaceAll('−', '-').match(/-?\d+(?:[.,]\d+)?/g) || []
  const actual = { ...row, text: numbers.map(x => Number(x.replace(',', '.'))) }
  // И текст, и все координаты должны принадлежать одному решению.
  const solutions = all[v] || []
  const checks = solutions.map(p => compare(actual, expected(v, p)))
  const best = checks.sort((a,b) => a.length - b.length)[0] || ['нет решения']
  if (best.length) failures.push(v + ' (' + best.join(', ') + ')')
}
console.log('ДЗ 1: из 30 вариантов с расхождениями ' + failures.length, failures.join(' / '))
if (failures.length) process.exitCode = 1
