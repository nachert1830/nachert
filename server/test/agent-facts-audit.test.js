'use strict';
/* Таблицы ответов агента против геометрии вариантов: неверных фраз нет, и сама проверка ловит подмены. */
const assert=require('assert');
const A=require('../../tools/agent/facts-audit.js');

const all=A.tasks(), full=A.audit({tasks:all});
assert.deepStrictEqual(full.wrong.map(r=>r.table+' '+r.id+': '+[...r.wrong.keys()].join('; ')),[],'в таблицах есть неверные утверждения');
assert.ok(full.right.length>=150,'проверено по координатам всего '+full.right.length+' записей');

/* подмены: заведомо ложный текст или решение; каждую проверка обязана поймать */
const dz=(d,n)=>all.filter(C=>C.site&&C.site.d===d&&(!n||n.includes(+C.site.n)));
const rk=t=>all.filter(C=>C.q&&C.q.type===t);
const say=(table,re,text)=>(t,id,x)=>t===table&&re.test(id)?Object.assign({},x,{text}):x;
const FAKES=[
  ['«общее положение» там, где отрезок почти параллелен π₂', all.filter(C=>C.id==='apex'&&C.q.seed===34), say('whatif',/^r-len-ruler$/,'Отрезок общего положения: обе его проекции короче самого отрезка.')],
  ['две параллели там, где тор один', rk('pl'), say('symptom',/^p-two-circ$/,'У тора на одном уровне две параллели — внешняя и внутренняя.')],
  ['выше-ниже у фронтального посредника', dz('ng4'), say('whatif',/^d4-anywhere$/,'Брать можно где угодно: выше и ниже них общих точек нет.')],
  ['B и C симметричны у квадрата', rk('apex'), say('whatif',/^r-swap$/,'B и C симметричны относительно середины основания: поменяешь их местами — фигура та же.')],
  ['MN — горизонталь везде', dz('ng1'), say('symptom',/^z1-/,'MN — горизонталь, на плане она в натуральную величину.')],
  ['параллель на фасаде при вертикальной оси', rk('ttor'), say('symptom',/^t-a-outline$/,'параллель — окружность на фасаде радиуса C″A″.')],
  ['симметрия сечения у конуса', rk('lsurf'), say('symptom',/^l-sym$/,'Сечение поверхности вращения на плане симметрично: каждая параллель даёт пару точек.')],
  ['решение «так бывает» перевёрнуто', dz('ng1'), (t,id,x)=>t==='symptom'&&id==='z1-k-out'?Object.assign({},x,{v:x.v==='ok'?'err':'ok'}):x],
  ['параллельность вместо перпендикулярности', all.filter(C=>C.site).slice(0,90), (t,id,x)=>t==='yn-facts'&&x.yes.includes('perp')?Object.assign({},x,{yes:['par'],no:['perp']}):x],
  ['отрезки dzfacts наоборот', all.filter(C=>C.site).slice(0,90), (t,id,x)=>t==='dzfacts'&&(x.yes.includes('par')||x.yes.includes('perp'))?Object.assign({},x,{yes:[x.yes.includes('par')?'perp':'par'],no:[]}):x],
];
for(const [name,list,mutate] of FAKES){
  assert.ok(list.length,name+': нет задач');
  const r=A.audit({tasks:list, mutate});
  assert.ok(r.wrong.length>0,'подмена не поймана: '+name);
}
console.log('agent-facts-audit: ok — записей '+full.all.length+', проверено '+full.right.length+', не проверить '+full.rest.length+', подмен поймано '+FAKES.length);
