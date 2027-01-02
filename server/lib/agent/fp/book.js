/* «Мои пробелы»: темы, которые студент не понял, и повторение по дням. Чистая логика без хранилища.
   Строка студента: {topics:{тема:{gaps, sure, ok, due, at, seed, n, miss, log}}, v}.
     log — последние события темы [[время, код]]: 1 пробел появился, 0 тема закрыта, 2 верный ответ; по нему outbreak.js видит «за 14 дней».
     gap(row, topic, {sure, t})       — ошибка в ДЗ подтверждена студентом: тема открыта (sure — был уверен и ошибся: скрытый пробел, он важнее);
     issue(row, topic, {seed, t})     — выдана короткая задача; result(row, topic, ok, t) — ответ: засчитывается только первая попытка;
     items(row, t)                    — список для экрана: сначала пробелы, где был уверен.
   Закрыт (ok) — две задачи с первой попытки, вторая не раньше чем через STEP[0]: решить сразу после разбора — ещё не значит помнить. */
'use strict';
const DAY=864e5, GAP_MS=10*36e5, STEP=[1,3,7,21];
/* тема → название для студента и понятия графа знаний (для модели ученика) */
const TOPICS={
 'os-zameny':{title:'Куда направить новую ось',kc:['method:geo/replace']},
 'rasst-zameny':{title:'Какое расстояние переносить на новый вид',kc:['method:geo/replace','concept:liniya-svyazi']},
 'vtoraya-zamena':{title:'Вторая замена плоскостей',kc:['method:geo/replace']},
 'nat-vel':{title:'Натуральная величина отрезка',kc:['method:sposob-pryamougolnogo-treugolnika','concept:naturalnaya-velichina']},
 'gorizontal':{title:'Горизонталь и фронталь плоскости',kc:['concept:gorizontal','concept:frontal']},
 'perp-plosk':{title:'Перпендикуляр к плоскости',kc:['method:geo/perpendicular']},
 'radius-vrash':{title:'Радиус вращения',kc:['method:geo/rotate','concept:naturalnaya-velichina']},
 'sled-vrash':{title:'Куда приходит точка при вращении',kc:['method:geo/rotate']},
 'ugol-plosk':{title:'Угол прямой с плоскостью',kc:['method:geo/perpendicular','concept:naturalnaya-velichina']},
 'dvugr-ugol':{title:'Угол между плоскостями',kc:['method:geo/twoPlanes']},
 'rasst-plosk':{title:'Расстояние от точки до плоскости',kc:['method:geo/perpendicular','concept:vyrozhdennaya-proekciya']},
 'prinadl':{title:'Точка на прямой и в плоскости',kc:['method:geo/pointInPlane']},
 'posrednik':{title:'Какой посредник выбрать',kc:['method:sposob-posrednikov','concept:posrednik']},
 'opornye':{title:'Опорные точки и вид линии пересечения',kc:['concept:opornye-tochki','concept:vyrozhdennaya-proekciya']},
 'vid-linii':{title:'Видимость и порядок точек линии',kc:['concept:vidimost-linii-peresecheniya','concept:liniya-peresecheniya-poverhnostey']}};
const known=t=>Object.prototype.hasOwnProperty.call(TOPICS,t);
const at=(row,t)=>{ const o=row.topics||(row.topics={}); return o[t]||(o[t]={gaps:0,sure:0,ok:0,due:0,at:0,n:0}); };

const note=(x,t,code)=>{ x.log=(x.log||[]).concat([[t,code]]).slice(-12); };
function gap(row,topic,o){ const x=at(row,topic); note(x,o.t,1); x.gaps++; x.sure=o.sure?1:0; x.ok=0; x.due=o.t; x.at=o.t; delete x.seed; return row; }
function issue(row,topic,o){ const x=at(row,topic); if(x.seed==null){ x.seed=o.seed; x.n++; x.miss=0; } return x.seed; }
/* → {first — была ли это первая попытка, state} */
function result(row,topic,ok,t){ const x=at(row,topic); if(x.seed==null) return null; const first=!x.miss;
  if(!ok){ x.miss=(x.miss|0)+1; if(first){ x.ok=0; x.due=t; note(x,t,1); } if(x.miss>1) delete x.seed; return {first, state:state(x)}; }
  delete x.seed; x.miss=0;
  if(first){ if(!x.ok||t-(x.okAt||0)>=GAP_MS){ x.ok++; x.okAt=t; } x.due=t+STEP[Math.min(x.ok,STEP.length)-1]*DAY; x.at=t; if(x.ok>1) x.sure=0; note(x,t,state(x)==='ok'?0:2); }
  return {first, state:state(x)}; }
/* проверка за 5 минут: по одной задаче на тему, одна попытка. once — мимо (или «не знаю») сразу закрывает задачу и открывает пробел */
function once(row,topic,ok,t){ const r=result(row,topic,ok,t), x=at(row,topic); if(r&&!ok){ delete x.seed; x.miss=1; x.sure=0; x.due=t; } return r; }
/* темы для проверки: закрытые и ещё не подошедшие к повтору не спрашиваем */
const IG=require('./book-ig'), quiz=(row,t,course)=>Object.keys(TOPICS).filter(id=>(id in IG)===(course==='ig')).filter(id=>{ const x=(row.topics||{})[id]; return !x||state(x)!=='ok'||x.due<=t; });
const state=x=>x.ok>=2?'ok':x.ok?'work':'gap';
Object.assign(TOPICS,require('./book-ig'));   /* темы инженерной графики */
const days=(x,t)=>Math.max(0,Math.ceil((x.due-t)/DAY));
function items(row,t){ const R={gap:0,work:1,ok:2}; return Object.entries(row&&row.topics||{}).filter(([k,x])=>known(k)&&(x.gaps||x.ok||x.miss)).map(([id,x])=>({id, title:TOPICS[id].title, state:state(x), sure:!!x.sure&&state(x)==='gap', due:days(x,t)}))
  .sort((a,b)=>R[a.state]-R[b.state]||(b.sure?1:0)-(a.sure?1:0)||a.due-b.due); }
/* счётчики по студенту (без содержания): ok — лист сошёлся, yes/no — версия подтверждена/отвергнута, dunno — не узнали; из них считается, насколько мы правы на живых листах */
const CNT=['ok','yes','no','dunno','quiz','place','clear','self','find'];   /* place и clear — «поиск прокола»: место нашлось / все места сошлись; в hit не входят; self — «А если подвинуть точку?», find — нашёл чужую ошибку */
const count=(row,k)=>{ if(CNT.includes(k)){ const c=row.c||(row.c={}); c[k]=(c[k]|0)+1; } return row; };
/* сводка по всем строкам — только числа: сколько студентов, версии, пробелы по темам. hit — доля подтверждённых среди названных версий */
function summary(rows,t){ const s={students:rows.length, c:{}, gaps:0, closed:0, sure:0, topics:{}}; CNT.forEach(k=>s.c[k]=0);
  for(const r of rows){ CNT.forEach(k=>s.c[k]+=(r.c&&r.c[k])|0); for(const i of items(r,t)){ const o=s.topics[i.id]||(s.topics[i.id]={title:i.title,gap:0,work:0,ok:0}); o[i.state]++; if(i.state==='ok') s.closed++; else s.gaps++; if(i.sure) s.sure++; } }
  const n=s.c.yes+s.c.no; s.hit=n?Math.round(1000*s.c.yes/n)/1000:null; return s; }
module.exports={count,summary,CNT,TOPICS,known,gap,issue,result,once,quiz,items,state,DAY,GAP_MS,STEP};
