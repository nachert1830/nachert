/* Сэндвич (S1, S3): факты СЕРЕДИНЫ → текст шаблоном, без модели. S3: части goal / chk / err и понятие графа знаний; «где ошибка» без попытки — просьба прислать её. Последняя ступень ВЫХОДА: модель-рассказчик (S2, sw/narr.js, AGENT_ASK_NARR)
   получает те же факты, её текст проходит фильтры sw/narr.check; при ошибке / пустом / утечке / любом нарушении — этот шаблон (ответ есть всегда). */
'use strict';
const WHEN={past:j=>'Это шаг '+(j+1)+' — он уже пройден.', now:j=>'Это текущий шаг '+(j+1)+'.', next:j=>'Это шаг '+(j+1)+', до него ещё дойдём — пока только идея.'};
const T={
  refuse:'Готовый ответ не назову — так ты не научишься, а на контрольной подсказок не будет. Давай по шагам: возьми подсказку или попробуй шаг сам.',
  off:'Это не по курсу — тут я не помощник. Спроси про задачу, шаг или понятие начерталки.',
  clarify:'Уточни, про что ты — выбери шаг ниже.',
  unk:'На этом чертеже такой подписи нет. Про какой шаг ты спрашиваешь?',
  noTry:'Чтобы найти ошибку, мне нужно видеть твою попытку: напиши, на каком шаге и что не сходится (какая точка куда легла) — или выбери шаг ниже.',
  again:'Скажу по-другому.',
  offer:l=>'Словами, похоже, не выходит — давай по лестнице: нажми «'+l+'» ниже, это следующая подсказка к шагу. Или попробуй шаг сам и пришли, что получилось.',
  cptUnk:'Такого понятия в моих материалах по курсу нет — не знаю и выдумывать не буду. Спроси про задачу, шаг или назови термин иначе.',
  given:l=>(l.length>1?l.join(', ')+' заданы условием':l[0]+' — задано условием')+': это не строят, оно уже на чертеже. Спроси, как построить то, что из него получают.'};
/* понятие графа знаний: «Горизонталь — прямая, параллельная …» */
const cpt=c=>{ const t=String(c.text||'').trim(), lc=/^[А-ЯЁ][а-яё]/.test(t)?t[0].toLowerCase()+t.slice(1):t; return c.title+' — '+dot(lc); };
const dot=s=>{ s=String(s||'').trim(); return s&&!/[.!?…]$/.test(s)?s+'.':s; };
/* template(facts) → текст: по частям вопроса в их порядке */
function template(f){ if(f.do==='refuse') return T.refuse; if(f.do==='off') return T.off; if(f.do==='given') return T.given(f.given||[]);
  if(f.do==='clarify') return f.why==='нет такой подписи'?T.unk:f.why==='нет попытки'?T.noTry:T.clarify;
  if(f.do==='concept') return f.concept?cpt(f.concept):T.cptUnk;
  const out=f.again?[T.again]:[];
  if(f.parts.indexOf('concept')>=0) out.push(f.concept?cpt(f.concept):T.cptUnk);
  for(const s of f.steps){ out.push(WHEN[s.when](s.j));
    for(const p of f.parts){
      if(p==='what'&&s.what) out.push(dot(s.what));
      if(p==='how'&&s.how){ const h=s.how.map(dot).join(' '); out.push(s.rung>=3?'Как: '+h:s.rung===2?'Коротко: '+h:'Идея: '+h); }
      if(p==='why'&&s.why) out.push('Почему: '+dot(s.why));
      if(p==='goal'&&s.goal) out.push((s.when==='next'?'Дальше: ':'Зачем этот шаг: ')+dot(s.goal));
      if(p==='chk'&&s.chk) out.push('Как проверить: '+dot(s.chk));
      if(p==='err'&&s.err) out.push('Частая ошибка: '+dot(s.err)); } }
  return out.join(' '); }
module.exports={template, T, WHEN};
