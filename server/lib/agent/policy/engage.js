/* Мармелад-2, слой 3: флаги и маски механик вовлечения (coach/engage.js).
   Механики берутся у TikTok/Spotify/YouTube/Duolingo/игр, но цель — честная награда (поздняя самостоятельная попытка того же навыка,
   проверенная ядром) и экзамен. Время на сайте, возвраты и серии — только ограничители и описательные метрики, НИКОГДА не награда:
   ни один флаг ниже не входит в experience/reward.js, политика по ним не учится.
   Механика включена по умолчанию, только если предрегистрированная парная проверка на двойнике (tools/agent/engage-power.js,
   PREREG и DECIDE там) дала «лучше» по Δ экзамена; иначе — выключена флагом (код остаётся, включается явно: flags({boss:1})).
   Без тёмных паттернов: никаких наказаний за пропуск, ложной срочности, бесконечной ленты (TEXT_BAN — тест на тексты). */
'use strict';

const MECH=Object.freeze(['weekly','boss','stop','recap','streak','norm','cold']);
/* по умолчанию — по итогу проверки на двойнике 12.12.2026 (см. engage-power.js → RESULT); менять только новым предрегистрированным прогоном */
const FLAGS=Object.freeze({weekly:0, boss:0, stop:0, recap:0, streak:0, norm:0, cold:0});
const flags=over=>{ const f=Object.assign({},FLAGS); for(const k of Object.keys(over||{})) if(MECH.indexOf(k)>=0) f[k]=over[k]?1:0; return f; };

/* маска вызова: причина, почему нельзя (строка), или null. Не новичку, не при буксовании/усталости/уходе/прокликивании, не во время подсказки */
function bossWhy(c,B){ c=c||{}; B=B||{};
  if((c.solved|0)<(B.minSolved==null?8:B.minSolved)) return 'новичок';
  if(c.kc_n!=null&&(c.kc_n|0)<(B.minKcN==null?2:B.minKcN)) return 'новичок';
  if(c.struggle==='stuck') return 'буксует';
  if(c.struggle==='leaving') return 'уходит';
  if(c.fatigue) return 'устал';
  if(c.gaming) return 'прокликивает';
  if(c.hint_open) return 'идёт подсказка';
  return null; }

/* запрещённые обороты в текстах механик: угрозы потерей, ложная срочность, «ещё одну», вина за пропуск */
const TEXT_BAN=/потеря|сгор|не успе|осталось\s+\d+\s*(мин|час|сек)|только сегодня|срочно|ещё одн|еще одн|пропустил|разочар|стыд/i;

module.exports={MECH, FLAGS, flags, bossWhy, TEXT_BAN};
