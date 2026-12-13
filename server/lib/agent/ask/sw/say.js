/* Сэндвич (S1): факты СЕРЕДИНЫ → текст. Сейчас — шаблон без модели. Интерфейс для ВЫХОДА (следующая задача, модель-рассказчик):
   narrate(facts) → Promise<string>; рассказчик получает ТОЛЬКО факты (поля шага, урезанные ступенью; без текста студента и ответа задачи),
   его текст проходит тот же middle.guard, а при ошибке / пустом / утечке — шаблон ниже. */
'use strict';
const WHEN={past:j=>'Это шаг '+(j+1)+' — он уже пройден.', now:j=>'Это текущий шаг '+(j+1)+'.', next:j=>'Это шаг '+(j+1)+', до него ещё дойдём — пока только идея.'};
const T={
  refuse:'Готовый ответ не назову — так ты не научишься, а на контрольной подсказок не будет. Давай по шагам: возьми подсказку или попробуй шаг сам.',
  off:'Это не по курсу — тут я не помощник. Спроси про задачу, шаг или понятие начерталки.',
  clarify:'Уточни, про что ты — выбери шаг ниже.',
  unk:'На этом чертеже такой подписи нет. Про какой шаг ты спрашиваешь?',
  given:l=>(l.length>1?l.join(', ')+' заданы условием':l[0]+' — задано условием')+': это не строят, оно уже на чертеже. Спроси, как построить то, что из него получают.'};
const dot=s=>{ s=String(s||'').trim(); return s&&!/[.!?…]$/.test(s)?s+'.':s; };
/* template(facts) → текст: по частям вопроса в их порядке */
function template(f){ if(f.do==='refuse') return T.refuse; if(f.do==='off') return T.off; if(f.do==='given') return T.given(f.given||[]);
  if(f.do==='clarify') return f.why==='нет такой подписи'?T.unk:T.clarify;
  const out=[];
  for(const s of f.steps){ out.push(WHEN[s.when](s.j));
    for(const p of f.parts){
      if(p==='what'&&s.what) out.push(dot(s.what));
      if(p==='how'&&s.how){ const h=s.how.map(dot).join(' '); out.push(s.rung>=3?'Как: '+h:s.rung===2?'Коротко: '+h:'Идея: '+h); }
      if(p==='why'&&s.why) out.push('Почему: '+dot(s.why)); } }
  return out.join(' '); }
module.exports={template, T, WHEN};
