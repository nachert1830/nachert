'use strict'
const { V } = require('../../dz/ng/2/variants.js')
const move = (a, u, t) => a.map((x, i) => x + t * u[i])
const sub = (a, b) => move(a, b, -1)
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0)
const length = a => Math.hypot(...a)
const unit = a => a.map(x => x / length(a))
const cross = ([a,b,c], [x,y,z]) => [b*z-c*y, c*x-a*z, a*y-b*x]

// Подстановка E+t(F−E) в уравнение плоскости с нормалью n через P,
// смещённой на d. Рассматриваем обе стороны каждой плоскости.
function solve(v, { A, B, C, E, F, K }) {
  const ef = sub(F, E)
  function meet(P, n, d = 0) {
    const t = (dot(sub(P, E), n) + d) / dot(ef, n)
    return { point: move(E, ef, t), t }
  }
  const signs = [-1, 1]
  if (v <= 10) {
    const n = unit(cross(sub(B, A), sub(C, A)))
    return signs.map(s => {
      const { point: S, t } = meet(A, n, 80*s)
      return { A, B, C, S, H: move(S, n, -80*s), t, h: 80 }
    })
  }
  function lift(base, n, h, t) {
    return signs.map(s => {
      const top = Object.entries(base).map(([k, p]) => [k+'1', move(p, n, s*h)])
      return { ...base, ...Object.fromEntries(top), h, t }
    })
  }
  if (v <= 20) {
    const bc = sub(C, B)
    const { point: A, t } = meet(move(B, bc, 0.5), bc)
    return lift({ A, B, C }, unit(cross(sub(B, A), sub(C, A))), 70, t)
  }
  const u = unit(sub(K, A))
  const { point: vertex, t } = meet(A, u)
  const ab = sub(vertex, A)
  const h = length(ab)
  return signs.flatMap(s => lift({
    A, B: vertex, C: move(vertex, u, s*h), D: move(A, u, s*h)
  }, unit(cross(ab, u)), h, t))
}
const all = Object.fromEntries(Object.entries(V).map(([v, data]) => [v, solve(+v, data)]))

const front = p => [p[0], p[2]]
const plan = p => p.slice(0, 2)
const dist = (p, q) => length(sub(p, q))
const onSegment = t => t >= 0 && t <= 1

function expected(v, p, solutions) {
  const { A, B, C, D, A1, B1, C1, D1, S, h, t } = p
  const { E, F, K } = V[v]
  // При фронтально-проецирующей γ точка найдена на плане с осью y вниз.
  const projected = ([x,y,z]) => site[v]?.calc?.gam?.pl === 2 ? [x, -y] : [x, z]
  const AB = dist(A, B), BC = dist(B, C)
  if (S) {
    const other = solutions.find(q => q !== p)
    const n = unit(sub(S, p.H))
    return {
      answers: { S }, text: [...S, h],
      calc: {
        A, B, C, E, Pf: F, Hh: h, nn: cross(sub(B,A), sub(C,A)), nu: n,
        t1: t, t2: other.t, S2: other.S, distS: dist(S, p.H), inSeg: onSegment(t),
        SA: dist(S,A), SB: dist(S,B), SC: dist(S,C), AB, BC, CA: dist(C,A),
        drawn: { S_from_2d: projected(S), AN: h, Nprime: plan(move(A, n, h)) }
      }
    }
  }
  const nu = unit(sub(A1,A)), AA1 = dist(A1,A)
  if (!D) return {
    answers: { A, A1, B1, C1 }, text: [...A, AB, ...A1, ...B1, ...C1],
    calc: {
      B, C, E, Fp: F, Hh: h, K: move(B, sub(C,B), 0.5), t, nu,
      AB, AC: dist(A,C), BC, AA1, dist: h,
      drawn: { A_from_2d: projected(A), AA1, A1f: front(A1) }
    }
  }
  return {
    answers: { B, C, D, A1, B1, C1, D1 }, text: [...B, h, ...D, ...C, ...A1],
    calc: {
      A, K, E, Fp: F, t, a: AB, nu, AK: dist(A,K), angBAD: 90,
      AD: dist(A,D), BC, AA1, diag: dist(A,C1),
      drawn: { B_from_2d: projected(B), D_from_2d: plan(D), A1f: front(A1) }
    }
  }
}
const site = require('./site-answers.json').ng2

// У чисел в выгрузке пропадают конечные нули. Точность определяется полем.
function compare(actual, target, path = '', tolerance = 0.00005) {
  if (typeof target === 'number') {
    return typeof actual === 'number' && Math.abs(actual - target) <= tolerance + 1e-9
      ? [] : [path + ': ' + actual + ' ≠ ' + target]
  }
  if (typeof target === 'boolean') return actual === target ? [] : [path]
  if (Array.isArray(target) && actual?.length !== target.length) return [path + ': размер']
  return Object.entries(target).flatMap(([k, value]) =>
    compare(actual?.[k], value, path ? path+'.'+k : k,
      k === 'text' ? 0.05 : k === 'drawn' ? 0.005 : tolerance))
}

const failures = []
for (let v = 1; v <= 30; v++) {
  const row = site[v]
  const numbers = row?.text?.join(' ').replaceAll('−', '-').match(/-?\d+(?:[.,]\d+)?/g) || []
  const actual = { ...row, text: numbers.map(x => Number(x.replace(',', '.'))) }
  // И текст, и все координаты должны принадлежать одному решению.
  const solutions = all[v] || []
  const checks = solutions.map(p => compare(actual, expected(v, p, solutions)))
  const best = checks.sort((a,b) => a.length - b.length)[0] || ['нет решения']
  if (v <= 10 && solutions.filter(p => onSegment(p.t)).length !== 1) {
    best.push('на отрезке EF должно быть ровно одно решение по тексту')
  }
  if (best.length) failures.push(v + ' (' + best.join(', ') + ')')
}
console.log('ДЗ 2: из 30 вариантов с расхождениями ' + failures.length, failures.join(' / '))
if (failures.length) process.exitCode = 1
