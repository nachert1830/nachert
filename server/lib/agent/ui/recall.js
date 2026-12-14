/* Мармелад-2: вопрос «По памяти» (приём recall) и его сверка — на сервере, по задаче ядра (rk3/tutor taskOf), без модели и без ответа задачи.
   UI размывает чертёж и тексты шагов на blur.ms; студент вспоминает, что уже построено. Вопрос: «Что из этого уже есть на чертеже?»
   Верный вариант — построение шага k − 1 (уже на чертеже), неверные — построения шагов после k (их ещё нет). Варианты a, b, c перемешаны
   детерминированно (тип задачи | seed | шаг): сервер пересобирает их при проверке — ни хранить, ни отдавать ответ не нужно.
   question(C, k) → {q, options:[{id, text}], ms} | null (шаг 0 или нечем отвлечь — приём недоступен); check(C, k, pick) → {ok} | null. */
'use strict';
const T=require('../policy/ts');
const IDS=['a','b','c'];
const Q='По памяти: что из этого уже есть на чертеже?';

/* название построения шага: первая часть текста до «:» или « — », без пометок; ≤ 90 знаков */
function title(st){ const s=String(st&&st.t||'').replace(/\s+/g,' ').trim(); if(!s) return '';
  const m=s.split(/:\s|\s[—–]\s/)[0].trim(); return m.length>90?m.slice(0,89)+'…':m; }

function question(C,k,o){ o=o||{}; const S=C&&C.q&&C.q.steps; if(!S||(C&&C.site)||!(k>=1&&k<S.length)) return null;
  const right=title(S[k-1]); if(!right) return null;
  const later=[]; for(let i=k+1;i<S.length;i++){ const x=title(S[i]); if(x&&x!==right&&later.indexOf(x)<0) later.push(x); }
  /* если впереди меньше двух построений — добираем текущим шагом (его на чертеже ещё нет: строим сейчас) */
  if(later.length<2){ const cur=title(S[k]); if(cur&&cur!==right&&later.indexOf(cur)<0) later.unshift(cur); }
  if(later.length<2) return null;
  const R=T.rng(T.hash('rc|'+C.q.type+'|'+C.q.seed+'|'+k)), wrong=later.slice(0,2);
  const opts=[{text:right, ok:1},{text:wrong[0]},{text:wrong[1]}];
  for(let i=opts.length-1;i>0;i--){ const j=Math.floor(R()*(i+1)); [opts[i],opts[j]]=[opts[j],opts[i]]; }
  return {q:Q, options:opts.map((x,i)=>({id:IDS[i], text:x.text})), answer:IDS[opts.findIndex(x=>x.ok)], ms:o.ms}; }

const check=(C,k,pick)=>{ const q=question(C,k); return q?{ok:pick===q.answer}:null; };
/* наружу — без answer */
const pub=q=>q&&{q:q.q, options:q.options, ms:q.ms};

module.exports={question,check,pub,title,Q};
