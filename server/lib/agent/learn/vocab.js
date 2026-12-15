/* Петля обучения Мармелада-2: общие словари (события лаборатории, стили ответа). Только данные — без хранилища. */
'use strict';
/* намерения: таксономия intent/ + прежние намерения читателя вопросов (ask/) */
const INTENTS=['explain','why','hint','check','compare','where','define','confused','give','meta','off','greet','other','lost','show','site','answer'];
/* стиль ответа (бандит, style.js): коротко / по шагам / аналогия / сократический вопрос → стратегия формы ответа (intent/index.js → shape) */
const STYLES=['short','steps','analogy','socratic'];
const STYLE_STRAT={short:'simple', steps:'steps', analogy:'example', socratic:'socratic'};
/* намерения, ответ которых можно переоформить стилем (не прямые ответы и не проверки) */
const STYLABLE=['explain','why','define','compare','hint','confused'];
const REASONS=['wrong','unclear','long','simpler','error'];
/* ссылка на шаг / тему в событии: без текста, короткая */
const REF=/^[A-Za-z0-9_.:\/#@-]{0,60}$/, RID=/^[A-Za-z0-9_.:-]{1,64}$/;
module.exports={INTENTS, STYLES, STYLE_STRAT, STYLABLE, REASONS, REF, RID};
