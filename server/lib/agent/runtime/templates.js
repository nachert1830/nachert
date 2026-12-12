/* Ответы без модели (0 ₽) — там, где ответ уже готов в полях ядра и графа, как маршрутизатор нынешнего наставника.
   Модель зовётся только для свободной речи: вопрос своими словами, «почему» с выбором, найди ошибку, разбор ошибки без мутанта.
   Текст шаблона собирается ТОЛЬКО из открытого ступенью (P.open) и названий графа; дальше — те же фильтры, что у модели. */
'use strict';
const cut=(s,n)=>{ s=String(s||'').replace(/\s+/g,' ').trim(); if(s.length<=n) return s; const i=s.lastIndexOf('. ',n); return i>40?s.slice(0,i+1):s.slice(0,n-1)+'…'; };
const top=(P,r)=>{ const o=P.open.find(x=>x.rung===r); return o?o.text:''; };
/* ступень, открытая политикой, могла оказаться ниже действия (защита в глубину) — тогда самое высокое открытое */
const best=(P,r)=>top(P,r)||(P.open.length>1?P.open[P.open.length-1].text:'');
const NEED_SPEECH=['self_explain_menu','find_error','faded_example'];

/* нужна ли модель */
function needsModel(d,rec,mut){ if(d.style==='refuse_redirect'||d.style==='redirect') return false;
  if(NEED_SPEECH.includes(d.action)) return true;
  if((d.style==='check'||d.style==='diagnose')&&mut&&mut.length) return false;
  if(d.style==='diagnose') return true;
  /* вопрос своими словами — модель (в пределах открытой ступени), даже если политика зовёт к попытке: ответ на «почему» не раскрывает решения */
  if(rec.intent==='question') return true;
  return false; }

/* text(d, P, F, rec, mut, k) → строка (без модели) */
function text(d,P,F,rec,mut,k){ const L=[], head=()=>L.length, names=(F.kcs||[]).map(n=>n.title), kc=(F.kcs||[])[0], pre=(F.prerequisites||[])[0];
  if(d.style==='refuse_redirect') L.push('Готовый ответ не назову — на контрольной подсказок не будет, а так ты научишься сам.');
  if(d.style==='redirect') L.push('Я помогаю с начертательной геометрией — вернёмся к задаче.');
  if((d.style==='check'||d.style==='diagnose')&&rec.answer!=null){
    if(mut&&mut.length) L.push('Такой ответ получается, если: '+mut[0].desc.replace(/^./,c=>c.toLowerCase())+'. Проверь это место построения.');
    else L.push('Среди типичных ошибок этого шага твой ответ не узнаётся. Сверь построение ещё раз по шагам.'); }
  const h0=head();
  switch(d.action){
    case 'attempt': L.push('Попробуй этот шаг сам'+(names.length?' — опора: '+names.slice(0,3).join(', '):'')+'. Пришли, что получилось, — сверю.'); break;
    case 'predict': L.push('Прежде чем строить: как думаешь, что получится после шага '+(k+1)+'? Предскажи, потом сверим.'); break;
    case 'retrieval': L.push(kc?'Вспомни: '+kc.title.toLowerCase()+' — что это и где здесь пригодится?':'Вспомни, на чём держится этот шаг.'); break;
    case 'prerequisite': L.push(pre?'Вернёмся к опоре: '+pre.title+(pre.text?' — '+cut(pre.text,220):'')+'.':'Вернёмся к опоре этого шага.'); break;
    case 'spatial_warmup': L.push('Разминка: представь шаг в пространстве. Какие прямые здесь параллельны плоскостям проекций — и что это даёт?'); break;
    case 'hint_idea': if(best(P,'idea')) L.push('Идея: '+cut(best(P,'idea'),400)); break;
    case 'hint_short': if(best(P,'short')) L.push('Коротко: '+cut(best(P,'short'),500)); break;
    case 'hint_full': case 'worked_example': if(best(P,'full')) L.push(cut(best(P,'full'),1100)); break;
  }
  if(L.length===h0) L.push(top(P,'idea')?'Идея шага: '+cut(top(P,'idea'),300):'Этот шаг про: '+(names.join(', ')||'шаг '+(k+1))+'. С чего начнёшь?');
  return L.join(' ').replace(/\s+/g,' ').replace(/\.\./g,'.').trim(); }

module.exports={needsModel,text,NEED_SPEECH};
