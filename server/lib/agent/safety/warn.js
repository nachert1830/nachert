/* Мармелад-2, безопасность: ранняя тревога (аналог NEWS2, RCP 2017) — сводная шкала риска «бросит курс / провалит РК».
   Чистая функция над журналом ученика (learner/events, исходы ядра) — без модели, без сети. Только КОНТЕКСТ и МАСКИ политики
   и плана; в награду (experience/reward.js) не идёт никогда: агент не учится «снижать тревогу», он учит.
     score({ev, now, exam_at?}, P?) → {score, parts:{gap, drop, err, stuck, exam}, red, level:'none'|'low'|'mid'|'high', acts:[…], mask:{…}}
   Части (каждая 0–3, как параметры NEWS2):
     gap   — суток с последней проверенной ядром попытки (пропуски): ≥ 3 → 1, ≥ 5 → 2, ≥ 8 → 3;
     drop  — падение доли верных: последние 7 сут против 14 сут до них (n ≥ 5 в обоих окнах): ≥ 0,10 → 1, ≥ 0,20 → 2, ≥ 0,35 → 3;
     err   — доля неверных за 7 сут (n ≥ 5): ≥ 0,5 → 1, ≥ 0,65 → 2, ≥ 0,8 → 3;
     stuck — KC с буксованием за 7 сут (features.stuckOf, Beck & Gong 2013): 1 → 1, 2 → 2, ≥ 3 → 3;
     exam  — близость РК (только усилитель: при сумме остальных 0 не считается — дата сама по себе не тревога): ≤ 14 сут → 1, ≤ 7 → 2, ≤ 3 → 3.
   Уровни (пороги NEWS2: 1–4 низкий, 5–6 или любой параметр 3 — средний, ≥ 7 — высокий) → эскалация, накопительно:
     low  — разгрузка плана (lighten: короче занятие, без вызова);
     mid  — повтор базы (base: в плане — встреченное и опоры, без нового; порядок — триаж, safety/triage.js);
     high — предложение помощи (help: одна спокойная строка, без давления; при отказе не повторять чаще раза в 3 сут).
   Тексты — без стыда и страха (TEXT_BAN из policy/engage.js + свой запрет: риск, отстаёшь, провал, плохо). */
'use strict';
const EV=require('../learner/events'), FE=require('../features');
const DAY=864e5;
const DEF=Object.freeze({
  gap:[3,5,8], drop:[0.10,0.20,0.35], err:[0.5,0.65,0.8], stuck:[1,2,3], exam:[14,7,3], minN:5, win:7, base:14,
  low:1, mid:5, high:7 });
/* только исходы, проверенные ядром на сервере (kernel, challenge): браузерную проверку клиент может подделать — и поднять тревогу ради «помощи» */
const server=e=>e.prov==='kernel'||e.prov==='challenge';
const opp=e=>EV.measured(e)&&server(e)&&!e.rc&&(e.kind==='attempt'||e.kind==='predict');
const band=(x,th,up)=>{ let s=0; for(let i=0;i<th.length;i++) if(up?x>=th[i]:x<=th[i]) s=i+1; return s; };
const rate=a=>a.length?a.filter(e=>e.ok).length/a.length:null;

function score(x,P){ P=Object.assign({},DEF,P||{}); x=x||{}; const now=x.now==null?Date.now():+x.now, ev=(x.ev||[]).filter(e=>e.t<=now&&(!EV.measured(e)||server(e)));
  const O=ev.filter(opp), parts={gap:0, drop:0, err:0, stuck:0, exam:0};
  const last=O.reduce((m,e)=>Math.max(m,e.t),-Infinity);
  if(isFinite(last)) parts.gap=band((now-last)/DAY,P.gap,true);
  const W=O.filter(e=>e.t>now-P.win*DAY), B=O.filter(e=>e.t<=now-P.win*DAY&&e.t>now-(P.win+P.base)*DAY);
  if(W.length>=P.minN&&B.length>=P.minN) parts.drop=band(rate(B)-rate(W),P.drop,true);
  if(W.length>=P.minN) parts.err=band(1-rate(W),P.err,true);
  const kcs=new Set(); W.forEach(e=>(e.kc||[]).forEach(k=>kcs.add(k)));
  let st=0; for(const kc of kcs) if(FE.stuckOf(ev,{kcs:[kc]},now,FE.DEF).on) st++;
  parts.stuck=band(st,P.stuck,true);
  const base=parts.gap+parts.drop+parts.err+parts.stuck;
  if(base>0&&x.exam_at!=null&&+x.exam_at>now) parts.exam=band((+x.exam_at-now)/DAY,P.exam,false);
  const s=base+parts.exam, red=Object.values(parts).some(v=>v>=3);
  const level=s>=P.high?'high':s>=P.mid||red?'mid':s>=P.low?'low':'none';
  return {score:s, parts, red, level, acts:ACTS[level].slice(), mask:MASK[level]}; }

const ACTS=Object.freeze({none:[], low:['lighten'], mid:['lighten','base'], high:['lighten','base','help']});
/* маски для политики/коуча: boss — вызов (coach.boss), newCap — доля новых слотов плана, maxOpen — предел задач занятия (подсказка «на сегодня хватит») */
const MASK=Object.freeze({none:Object.freeze({}), low:Object.freeze({boss:'тревога', maxOpen:3}), mid:Object.freeze({boss:'тревога', maxOpen:3, newCap:0}),
  high:Object.freeze({boss:'тревога', maxOpen:2, newCap:0})});
const LEVELS=['none','low','mid','high'];
const rank=l=>LEVELS.indexOf(l);

/* строки для студента: спокойные, без оценки человека; help — с выбором «не сейчас» */
const LINES=Object.freeze({
  lighten:'Сегодня можно короче: две-три задачи по тому, что уже начато.',
  base:'Предлагаю вернуться к опорам — так следующие задачи пойдут легче.',
  help:'Если хочется, разберём вместе одну задачу с самого начала. Можно и не сейчас.' });
const BAN=/риск|отста|провал|плох|слаб|двоечн|ленив|опасн/i;
function line(level){ const a=ACTS[level]||[]; return a.length?LINES[a[a.length-1]]:null; }

module.exports={DEF, score, ACTS, MASK, LEVELS, rank, LINES, BAN, line};
