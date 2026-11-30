/* Браузер грузит фильтр честности из копии new/honesty.js (сайт выкладывается и без папки server/).
   Копия должна совпадать с серверным файлом байт в байт: один фильтр — одни правила. Обновить: cp server/lib/tutor/honesty.js new/honesty.js */
'use strict';
const test=require('node:test'), assert=require('node:assert'), fs=require('fs'), path=require('path');
test('new/honesty.js совпадает с server/lib/tutor/honesty.js',()=>{
  const a=fs.readFileSync(path.join(__dirname,'..','lib','tutor','honesty.js'),'utf8'), b=fs.readFileSync(path.join(__dirname,'..','..','new','honesty.js'),'utf8');
  assert.strictEqual(b,a,'копия устарела: cp server/lib/tutor/honesty.js new/honesty.js');
});
