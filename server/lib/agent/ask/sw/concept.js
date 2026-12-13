/* Сэндвич (S3), ВХОД: «что такое X» → понятие графа знаний (server/lib/agent/kg, узлы concept и method). Без модели.
   X — слова после «что такое / что значит / что за …» до союза или знака. Понятие подходит, если ВСЕ его ключи (kg key, начала слов) есть среди
   слов X и ключи покрывают ВСЕ значимые слова X: «гиперболический параболоид» не станет «параболой», «нормаль к поверхности» — не просто «нормалью».
   Нет такого понятия → null: СЕРЕДИНА честно скажет «не знаю», выдумывать нельзя. Синонимы — только общие для курса (концентрические сферы = сферы-посредники). */
'use strict';
const F=require('./form');
const low=s=>String(s||'').toLowerCase().replace(/ё/g,'е');
/* служебные слова X, которые не обязаны покрываться ключами */
const STOP=new Set(['такое','такой','такая','значит','означает','это','этот','эта','вообще','вот','тут','здесь','понятие','термин','способ','метод','приём','прием','у','в','на','к','о','об','и','с','по','для','при','же','ли','мне','нам','блин','короче','кароч','ну','а','просто']);
const SYN=[[/(экс|кон)центрическ\S*\s+сфер/,'сферы посредники'],[/сфер\S*[-\s]+посредник/,'сферы посредники'],[/вспомогательн\S*\s+сфер/,'сферы посредники'],[/комплексн\S*\s+чертеж/,'эпюр'],[/посредник/,'посредник']];
const RX_Q=/(?:^|[^а-я])(?:что|ч[её]|чо|шо)\s+(?:такое|такой|такая|значит|означает|за)\s+(.+)$|(?:^|[^а-я])объясни\S*\s+(?:мне\s+)?(?:что\s+такое|понятие|термин)\s+(.+)$/;
/* phrase(text) → X (строка) | null */
function phrase(text){ const m=RX_Q.exec(low(text)); if(!m) return null; let x=(m[1]||m[2]||'');
  x=x.split(/[,?!.;:]|\s+(?:а|зачем|почему|как|где|нафига|нахрена|откуда|чем|и\s+(?:зачем|почему|как|где|что|чем|откуда|нафига))\s+|\s+—\s+/)[0].trim(); return x||null; }
/* match(X) → {id, title, text} | null */
function match(x){ if(!x) return null; const a=match1(x); if(a) return a; const h=low(x).split(/\s+и\s+/)[0]; return h!==low(x)?match1(h):null; }
function match1(x){ let s=low(x); SYN.forEach(([re,to])=>{ if(re.test(s)) s=s.replace(re,to); });
  const W=s.split(/[^a-zа-я0-9π₁₂]+/).filter(w=>w&&!STOP.has(w)); if(!W.length) return null;
  let best=null;
  for(const c of F.CPT()){ const K=c.key.split(/\s+/).filter(Boolean).map(low); if(!K.length) continue;
    if(!K.every(k=>W.some(w=>w.startsWith(k)))) continue;
    if(!W.every(w=>K.some(k=>w.startsWith(k))||/^(способ|метод)$/.test(w))) continue;
    const sc=K.length; if(!best||sc>best.sc||sc===best.sc&&c.title.length<best.c.title.length) best={sc, c}; }
  return best?{id:best.c.id, title:best.c.title, text:best.c.text}:null; }
const byId=id=>F.CPT().find(c=>c.id===id)||null;
module.exports={phrase, match, byId};
