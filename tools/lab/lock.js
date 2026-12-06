/* Предрегистрация экспериментов Лаборатории обучения (docs/LAB.md).
   node tools/lab/lock.js — записывает отпечаток (sha256 замороженных полей) каждого эксперимента из lk/lib/lab.js
   в server/lib/lab/prereg.lock.json. Для эксперимента, который уже начался (сегодня ≥ start), изменить отпечаток НЕЛЬЗЯ:
   скрипт откажет. Коммит с отпечатком до даты start — и есть отметка предрегистрации. */
'use strict';
const fs=require('fs'), path=require('path'), crypto=require('crypto');
const LAB=require('../../lk/lib/lab.js');
const F=path.join(__dirname,'../../server/lib/lab/prereg.lock.json');
const sha=x=>crypto.createHash('sha256').update(LAB.frozen(x)).digest('hex');
const today=(process.argv.find(a=>a.startsWith('--today='))||'').slice(8)||new Date().toISOString().slice(0,10);
let lock={}; try{ lock=JSON.parse(fs.readFileSync(F,'utf8')); }catch(e){}
let bad=0;
for(const x of LAB.EXPS){ const h=sha(x), was=lock[x.id];
  if(was&&was.sha!==h&&today>=x.start){ console.error('ОТКАЗ: «'+x.id+'» идёт с '+x.start+' — менять гипотезу, метрики и правило решения нельзя. Нужен новый эксперимент с новым id.'); bad++; continue; }
  if(!was||was.sha!==h){ lock[x.id]={sha:h,start:x.start,locked:today}; console.log('записан: '+x.id+' (старт '+x.start+')'); } else console.log('без изменений: '+x.id); }
if(bad) process.exit(1);
fs.writeFileSync(F,JSON.stringify(lock,null,1)+'\n');
