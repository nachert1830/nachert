/* Обезличивание вопросов наставнику (server/lib/pii.js = new/pii.js): ПДн вырезаются, геометрия остаётся. node tests/pii.js */
const fs=require('fs'), path=require('path'), assert=require('assert'), R=path.join(__dirname,'..');
assert.strictEqual(fs.readFileSync(path.join(R,'server/lib/pii.js'),'utf8'),fs.readFileSync(path.join(R,'new/pii.js'),'utf8'),'new/pii.js должен совпадать с server/lib/pii.js');
const P=require(path.join(R,'server/lib/pii.js'));
const gone=[['Меня зовут Аня Смирнова','Аня'],['Иванов Иван Иванович спросил','Иванов'],['почта ivan@mail.ru','ivan@'],['тел +7 (916) 123-45-67','916'],['8 800 555 35 35','555'],
  ['группа ИУ7-12Б','ИУ7'],['из СМ1-11','СМ1'],['Петров П.П. сдал','Петров'],['зачётка 1234567','1234567'],['пиши @ivanov_99','ivanov'],['vk.com/id123','id123'],['Анна Сергеевна сказала','Анна']];
gone.forEach(([s,bad])=>assert(!P.scrub(s).includes(bad),'не вырезано: '+s+' → '+P.scrub(s)));
const keep=['Точка K(20; 35; 40) лежит на плоскости ABC?','A″B″ ∥ x12, |AB| = 45,5 мм','РК3 задача 72 шаг 3','Вершина S и Плоскость Альфа','угол 45° и отрезок 12345','Почему Монж прав','Найти натуральную величину треугольника ABC'];
keep.forEach(s=>assert.strictEqual(P.scrub(s),s,'испорчено: '+s));
console.log('pii: '+gone.length+' ПДн вырезаны, '+keep.length+' учебных текстов не тронуты');
