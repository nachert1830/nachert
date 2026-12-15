/* Мармелад: планировщик ответа. Намерение + состояние диалога → тип ответа и маска «не выдавать готовый ответ».
   Тип: short | steps | analogy | question | check | clarify | refuse | direct. Маска: noAnswer (число/результат задачи не называется никогда), ladder (ступень
   подсказки растёт только по кнопке/политике рантайма), types — допустимые типы для намерения. enforce() срезает тип, которого намерению нельзя. */
'use strict';
const TYPE={plain:'short', reword:'short', simple:'short', example:'analogy', steps:'steps', socratic:'question', offer:'question', ask:'question'};
const ALLOW={give:['refuse','question','steps'], check:['check','question','clarify'], confused:['question','short','steps'], greet:['direct'], meta:['direct'], off:['direct'],
  hint:['short','steps','question','analogy'], why:['short','steps','analogy','question'], explain:['short','steps','analogy','question'], define:['short','analogy','question'],
  compare:['short','steps','analogy','question','clarify'], where:['short','steps','question'], other:['clarify','short','question']};
const DIRECT={greet:1, meta:1, off:1, give:1, confused:1};
function plan(x){ const i=x.intent, st=x.strat||'plain'; let type=TYPE[st]||'short', doo='delegate';
  if(x.clarify) { doo='clarify'; type='clarify'; }
  else if(DIRECT[i]) { doo='direct'; type=i==='give'?'refuse':i==='confused'?'question':'direct'; }
  else if(i==='check'&&x.slots&&x.slots.version) { type='check'; }
  const mask={noAnswer:true, ladder:'policy', numbers:'task-only-if-in-input', types:(ALLOW[i]||ALLOW.other).slice()};
  return enforce({do:doo, type, strat:st, intent:i, mask}); }
function enforce(p){ const ok=p.mask.types; if(ok.indexOf(p.type)<0) p=Object.assign({},p,{type:ok[0], enforced:true}); if(p.type==='answer') p=Object.assign({},p,{type:'question', enforced:true}); return p; }
module.exports={plan, enforce, TYPE, ALLOW, DIRECT};
