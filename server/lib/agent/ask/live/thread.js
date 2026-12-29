/* Предмет разговора на несколько реплик. Студент спрашивает огрызками («как ее задать», «а сколько их», «где он», «нарисовал») — разворачиваем
   в пару «предмет + вид вопроса» и отвечаем о нём. Предмет — то, о чём был прошлый ответ или что названо сейчас; у него есть род и число, местоимение
   согласуем по ним. Что за предметы на шаге и что о них сказать — в live/thread-cards.js (по тексту своего варианта).
   match(o) → {text, card, kind} | {which:true, text} | null. null — прежний ответ без изменений. Память только в процессе, 15 минут. */
'use strict';
const CARDS=require('./thread-cards');
const TTL=15*6e4;

const GREEK={'γ':' гамма ','μ':' мю ','σ':' сигма ','β':' бета ','α':' альфа ','ψ':' пси ','φ':' фи ','ρ':' ро ','π':' пи '};
const norm=s=>String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[γμσβαψφρπ]/g,c=>GREEK[c]).replace(/[₀-₉]/g,c=>'₀₁₂₃₄₅₆₇₈₉'.indexOf(c)).replace(/[′″‴'’"`«»]/g,'').replace(/[^a-zа-я0-9]+/g,' ').trim();

/* реплика не о построении: ответ на проверку, спасибо, жалоба, просьба готового, сверка числа — не наше */
const NOTOURS=/(^| )(да|нет|неа|ага|угу|сошлось|сошелся|понял\S*|понятно|спасибо|спс|верно|правильно|норм|ок)$|^(да|нет) |криво|косо|не сход|не сошл|не получ|не выход|уехал|разъехал|получилось|получил|вышл|вышел|готов\S* (ответ|чертеж|решени)|скинь|пришли|реши|за меня|дай |покажи ответ|координат|градус|(^| )мм( |$)|чему рав|какая длина|сколько (стоит|будет|получ)|грустн|устал|не понимаю|не понял|объясни|расскажи|подскаж|помоги/;
/* рассказ о сделанном без вопроса */
const DONE=/^((ну |ок |все |я |а |уже |вот |хорошо |отлично )*)(нарисовал|провел|построил|отложил|соединил|отметил|начертил|нашел|опустил|поднял|перенес|подписал|обвел|измерил|снял)(а|и)?( |$)/;
const ASKW=/(^| )(почему|зачем|для чего|где|куда|откуда|как|какой|какая|какое|какую|какие|каким|чем|что|сколько|в каком|когда|можно|нужно ли|верно|так|норм|дальше)( |$)/;

/* вид вопроса */
function kind(q){
  if(/(^| )(как|чем) (это |ее |его |их )?(проверить|убедиться)/.test(q)) return 'check';
  if(/(^| )как (это |ее |его |их )?(узнать|найти|определить|понять)/.test(q)) return 'find';
  if(/(^| )в каком порядке|(^| )какую сначала|(^| )с чего/.test(q)) return 'order';
  if(/(^| )(а )?(потом|дальше|затем)( что)?( |$)|что (потом|дальше|делать)|что с (ним|ней|ними)/.test(q)&&!/^(а )?потом (куда|где|как)/.test(q)) return 'next';
  if(/(^| )(сколько|их сколько)( |$)|(^| )(он|она|оно) (только )?(один|одна|одно)( |$)/.test(q)) return 'count';
  if(/(^| )(почему|зачем|для чего)( |$)/.test(q)) return 'why';
  if(/(^| )откуда( |$)/.test(q)) return 'from';
  if(/(^| )куда( |$)/.test(q)) return 'to';
  if(/(^| )(где|на чем|на какой|на каком)( |$)/.test(q)) return 'where';
  if(/(^| )(как|чем)( |$)/.test(q)) return 'how';
  if(/(^| )(какой|какая|какое|какую|какие|каким)( |$)/.test(q)) return 'which';
  if(/(^| )что( |$)/.test(q)) return 'what';
  return null; }
const BACKUP={from:['where'], to:['where'], which:['what'], what:['which'], find:['how','where'], how:['find'], where:[], count:[], why:[], order:[], next:[], check:[]};

/* служебные слова: кроме них и названия предмета в реплике ничего быть не должно — иначе она о другом */
const PLAIN=new RegExp('^('+['а','и','но','ну','же','ли','то','тут','там','здесь','это','эта','этот','эти','эту','этой','этим','этих','так','такой','такая','такое','такие','тогда','теперь','вообще','именно','еще','уже','вот','все','всего','вся','всех','других','другие','остальн\\S*','остальных',
 'он','она','оно','они','его','ее','их','им','ему','ей','ими','ним','ними','нее','него','них','ней','нем','мне','меня','я','мы','тебя','свой','своя','свою','свои',
 'что','чем','чего','как','где','куда','откуда','почему','зачем','для','сколько','какой','какая','какое','какую','какие','каким','каких','когда','который','которая','которую','которые',
 'в','во','на','по','из','за','с','со','к','ко','у','о','об','от','до','над','под','через','при','между','без','или','не','если','будет','будут','есть','быть','выйдет',
 'нужно','надо','нужен','нужна','нужны','можно','нельзя','обязательно','должен','должна','должны',
 'за','такое','потом','дальше','затем','сначала','обратно','потом','раз','повторять','делать','сделать','построить','строить','строим','провести','проводить','проводим','провел','задать','задавать','найти','искать','брать','беру','взять','возьми','выбрать','выбирать','получить','получается','получилось',
 'перенести','переносить','переносим','отложить','откладывать','мерить','измерить','померить','соединить','соединять','опустить','опускать','поднять','поднимать','проверить','проверять','узнать','понять','определить','убедиться','выглядит','идет','идут','лежит','лежат','находится','находятся','стоит','стоят','режет','сечет','видно','виден','видна','называется','назвать',
 'один','одна','одно','одну','только','фасаде','плане','виде','сверху','спереди','слева','главном','две','два','обе','оба','несколько','первый','первая','первую','второй','вторая','вторую','вторые','другой','другая','другую','самый','самая','самую','ближнюю','дальнюю','мало','много','меньше','больше','гуще','следующую','следующий','следующая','прямо','точно','тоже','такие','каждый','каждая','каждую','случае'].join('|')+')$');

function store(now){ now=now||Date.now; const M=new Map();
  return { get(k){ const x=M.get(k); return x&&now()-x.t<TTL?x:null; },
    put(k,v){ if(M.size>4000) M.delete(M.keys().next().value); M.set(k,Object.assign({t:now()},v)); } }; }

const GENDER=[[/(^| )(они|их|ими|ним[и]?|них)( |$)/,'p'],[/(^| )(она|ее|ей|нее|ней)( |$)/,'f'],[/(^| )(он|его|ему|него|нем)( |$)/,'m'],[/(^| )(оно)( |$)/,'n']];
const pro=q=>{ for(const [re,g] of GENDER) if(re.test(q)) return g; return null; };
const agrees=(card,g)=>!g||card.g===g||g==='m'&&card.g==='n';

/* названный предмет: карточка, чьё слово есть в реплике (первое по порядку списка) */
function named(cards,q){ for(const c of cards) if(c.re){ const m=c.re.exec(q); if(m) return {card:c, hit:m[0]}; } return null; }
/* слова реплики, не объяснённые ни служебными, ни названием предмета, ни самим предметом (card.own) */
function extra(q,hit,card){ let s=' '+q+' '; if(hit) s=s.replace(hit,' ');
  s=s.replace(/ на пи [12](?= )/g,' ');
  return s.split(' ').filter((w,i,L)=>w&&(!PLAIN.test(w)||w==='а'&&L.slice(0,i).some(x=>x&&x!=='и'&&x!=='ну'))&&!(card&&card.own&&card.own.test(w))); }

const pick=(v,said)=>[].concat(v).find(t=>t&&said.indexOf(t)<0)||null;
/* спросили, как соединять, мерить, переносить, — ответ обязан быть про это действие */
const ACT=[[/соедин/,/соедин|плавн|порядк/],[/перенес|перенос|поднят|поднима|опуст|опуска/,/перенес|перенос|переноси|опуст|подним|связи|проведи/],[/(^| )(из|по)?мер(я|и)/,/мер|циркул|угол/],[/отлож|отклад/,/отлож|отклад|засек/]];
const does=(q,t)=>ACT.every(([re,ans])=>!re.test(q)||ans.test(norm(t)));

/* прежний ответ уже называет предмет и отвечает на этот вид вопроса («почему» — причина, «как» — действие, «где» — место) */
const KINDW={why:/потому|чтобы|поэтому|так как|иначе|ведь/, how:/(^| )(провед|отлож|опуст|соедин|измер|построй|строй|строим|проводим|откладыв|бери|берем|возьми|отмет|задае)/, where:/(^| )(на пи|на [a-z]|в точке|между|справа|слева|по обе)/};
/* имя предмета буквой («плоскость β», «точка N»): ответ, где его нет, — не о нём */
const letter=card=>{ const w=norm(card&&card.label||'').split(' ').pop(); return /^(бета|гамма|сигма|мю|n)$/.test(w)?w:null; };
const stray=(was,card)=>{ const w=letter(card); return !!w&&(' '+norm(String(was).split(/(?<=[.!?])\s/)[0])+' ').indexOf(' '+w+' ')<0; };
const covers=(was,card,kd)=>{ const t=norm(was), re=KINDW[kd]; return !!re&&!stray(was,card)&&!!card.re&&card.re.test(t.split(' ').slice(0,30).join(' '))&&re.test(t); };
/* o: {text, C, k, was, said, mem, concept} — was: прежний ответ; said: прежние ответы разговора; mem: {ids:[…]} предметы прошлых реплик (последний — в конце) */
/* прежний ответ мимо разговора: тогда предмет ищем и на первой реплике */
const LOST=/^(Давай проще|Давай по порядку|Давай по шагам|Уточни|Не понял|Не уверен|Наверняка не скажу|Такого понятия|Это (было на шаге|будет на шаге|шаг \d))/;
/* «про высоту», «про новую ось»: винительный падеж названия предмета */
const acc=l=>{ const w=l.split(' '); let i=0; while(i<w.length-1&&/(ая|яя)$/.test(w[i])){ w[i]=w[i].replace(/ая$/,'ую').replace(/яя$/,'юю'); i++; } w[i]=w[i].replace(/а$/,'у').replace(/я$/,'ю'); return w.join(' '); };
function match(o){ const raw=String(o.text||''), q=norm(raw), talking=o.said.length>0;
  if(!q||q.length>70||q.split(' ').length>8) return null;
  const done=DONE.test(q)&&!ASKW.test(q)&&!/\?|(^| )не( |$)|\d{2}/.test(raw);
  if(!done&&(NOTOURS.test(q)||/\d\s*(мм|°)|\d[.,;]\s*-?\d|\d\d/.test(raw))) return null;
  const cards=CARDS.of(o.C,o.k); if(!cards.length) return null;
  const ids=(o.mem&&o.mem.ids)||[], byId=id=>cards.find(c=>c.id===id);
  const n=named(cards,q), g=pro(q), kd=done?'done':kind(q);
  if(done){ const c=n&&n.card.done?n.card:ids.map(byId).reverse().find(x=>x&&x.done)||cards.find(x=>x.done); if(!c) return null;
    const t=pick(c.done,o.said); return t?{text:t, card:c.id, kind:'done'}:null; }
  /* узкое правило предмета: вопрос ровно такой («а глубину», «альфа или бета»); сначала — у названного и прошлого предмета */
  const order=[n&&n.card].concat(ids.slice().reverse().map(byId), cards).filter((c,i,a)=>c&&a.indexOf(c)===i);
  /* твёрдое правило: вопрос, на который прежние слои отвечали заведомо неверно, — сильнее их */
  const first=!talking&&!LOST.test(o.was);   /* первая реплика: только твёрдое правило о названном предмете («что такое Q») */
  for(const c of first?[n&&/^(а )?(что|где) /.test(q)&&n.card]:[n&&n.card, byId(ids[ids.length-1])].concat(cards.filter(x=>x.main))) if(c&&c.hard) for(const [re,ans,fine] of c.hard) if(re.test(q)){ if(fine&&fine.test(o.was)) return null; const t=pick(ans,o.said); if(t) return {text:t, card:c.id, kind:'hard'}; }
  if(first) return null;
  for(const c of order) if(c.x) for(const [re,ans] of c.x) if(re.test(q)){ const t=pick(ans,o.said); if(t) return {text:t, card:c.id, kind:'x'}; return null; }
  if(/(^| )через (что|какие|какую)( |$)/.test(q)) return null;   /* «через какие точки» — о другом, чем сам предмет */
  if(/(^| )(от|до|к|из|по) как(ой|ого|их|ому)( |$)/.test(q)||/^(а )?сферу$/.test(q)||/выгляд/.test(q)&&!n) return null;   /* «от какой оси», «а сферу» — не о самом предмете */
  let card=null, hit=null;
  if(/(^| )(почему|зачем) не( |$)/.test(q)&&!n) return null;   /* «а почему не на фасаде» — выбор между вариантами, это прежним слоям */
  if(n){ card=n.card; hit=n.hit;
    /* слово-название уточняет прежний предмет («радиус», «порядок»): у карточки with — список, кому она принадлежит */ }
  else { const back=ids.map(byId).reverse().filter(c=>c&&agrees(c,g)).slice(0,2), has=c=>kd&&[kd].concat(BACKUP[kd]||[]).some(k3=>c[k3]);
    card=back.find(has)||back[0]||cards.find(c=>c.main&&agrees(c,g))||null;
    if(!card&&g){ const two=cards.filter(c=>c.label&&agrees(c,g)).slice(0,2);
      if(two.length===2&&/^(Уточни|Не понял|Не уверен|Наверняка не скажу)/.test(o.was)&&!/Ты про .+\?/.test(o.was)&&!extra(q,null,null).length) return {which:true, card:null, text:'Про что спрашиваешь: про '+acc(two[0].label)+' или про '+acc(two[1].label)+'?'}; } }
  if(!card) return null;
  if(extra(q,hit,card).length) return null;
  const onView=/(^| )на (фасаде|главном|пи 2|п2)( |$)/.test(q)?'front':/(^| )на (плане|виде сверху|пи 1|п1)( |$)/.test(q)?'top':null;
  if(!kd&&!n&&onView&&ids.length&&card[onView]&&!/^(Нет|Да)[,.:]/.test(o.said[o.said.length-1]||'')){ const t=pick(card[onView],o.said); return t?{text:t, card:card.id, about:card, kind:onView}:null; }   /* «а на фасаде» — о предмете разговора */
  const k2=kd||(n?'what':null); if(!k2) return null;
  /* «а что это», «а на плане что» без названия — это к разговорным слоям; голое название («а глубину»), о котором прежний ответ уже говорит, — тоже */
  if(k2==='what'&&!n) return null;
  /* «а как?» без названия и местоимения — непонятно, про что действие: не уверен — оставляем прежний ответ */
  if(k2==='how'&&!n&&!g&&/^(как|чем)$/.test(q.replace(/(^| )(а|и|ну|это|тут|здесь|тогда|теперь)(?= |$)/g,'').trim())) return null;
  if(talking&&!o.concept&&!LOST.test(o.was)&&o.said.indexOf(o.was)<0&&covers(o.was,card,k2)) return null;
  if(!kd&&n&&!o.concept&&norm(o.was).indexOf(n.hit.trim().slice(0,5))>=0) return null;
  const view=/(^| )на (фасаде|главном|пи 2|п2)( |$)/.test(q)?'front':/(^| )на (плане|виде сверху|пи 1|п1)( |$)/.test(q)?'top':null;
  if(view&&card[view]){ const t=pick(card[view],o.said); if(t) return {text:t, card:card.id, about:card, kind:view}; }
  for(const k3 of [k2].concat(BACKUP[k2]||[])) if(card[k3]){ const t=pick(card[k3],o.said); if(t&&does(q,t)) return {text:t, card:card.id, about:card, kind:k3}; }
  return null; }

/* предмет реплики для памяти: что назвал студент, иначе что назвал ответ первым предложением */
/* предмет реплики для памяти: что назвал студент; не назвал — прежний остаётся, а если его ещё нет — главный предмет шага по роду местоимения или то,
   что назвал ответ первым предложением */
function about(C,k,question,answer,had){ const cards=CARDS.of(C,k); if(!cards.length) return null;
  const q=norm(question), n=named(cards,q); if(n) return n.card.id; if(had) return null;
  const g=pro(q), m=g&&cards.find(c=>c.main&&agrees(c,g)); if(m) return m.id;
  const head=norm(String(answer||'').split(/(?<=[.!?:])\s/)[0]); let best=null;
  for(const c of cards) if(c.re){ const m2=c.re.exec(head); if(m2&&(!best||m2.index<best.i)) best={i:m2.index, id:c.id}; }
  return best&&best.id; }

/* прежний ответ прицельный: дал слой по этому самому вопросу, и он не повтор и не отговорка */
const AIM=['hw','f2','talk2','which','cond','short','other','igq','wb','part','igel','yn'], AIMA=['whatif','odd','symptom','fact','pts','point','subject','coach','premise','cond','mistake','measure'];
function aimed(r,mem,text,got){ const T=r.trace||{}, a=r.ui&&r.ui.ask||{}, t=String(r.text||'');
  if((T.talk!=null||T.talk2!=null)&&kind(norm(text))==='which'&&got.kind==='what') return true;   /* «а она какая» — определением предмета не отвечают */
  if(got&&got.about&&T.talk==null&&stray(t,got.about)) return false;
  if(T.hw!=null) return true;
  if(mem&&(mem.L[mem.L.length-1]||{}).a===t) return false;   /* дважды подряд одно и то же не даём */
  const q=norm(text), last=mem&&(mem.L[mem.L.length-1]||{}).a;
  if(kind(q)==='why'&&/^(Нет|Да|Верно|Неверно)[,.:]/.test(last||'')) return true;   /* «почему» после вердикта — про вердикт */
  if(/^((а|и|ну) )?как (это|его|ее|их) (с)?делать$/.test(q)) return true;   /* «как это сделать» — про действие из прошлого ответа */
  if(kind(q)==='why'&&T.live!=null&&(T.live.part==='why'||T.live.part==='goal')) return true;   /* на «почему», «зачем» разговор уже дал причину по своей нити */
  if(T.talk!=null&&/(спереди|сзади|сверху|сбоку|на плане|на фасаде)/.test(q)&&got.kind!=='front'&&got.kind!=='top') return true;   /* спросили про вид, а у предмета про вид сказать нечего */
  if(/(^| )что (такое|значит)( |$)/.test(q)||T.live!=null&&T.live.act==='concept'&&/^[а-я-]+$/.test(q)) return true;   /* просят определение слова */
  const noun=q.split(' ').find(x=>x.length>=5&&!/(ть|ти|чь|ться)$/.test(x));
  if(noun&&T.live!=null&&T.live.part==='how'&&kind(q)==='how'&&pro(q)&&norm(t).includes(noun.slice(0,-1))) return true;   /* «а как его ширину» — ответ про ширину уже есть */
  if(T.live!=null&&T.live.act==='step'&&T.live.part==='any'&&got.kind==='x'&&kind(q)==null&&q.split(' ').length>3) return true;   /* развёрнутую реплику без вопроса по одному слову не перехватываем */
  const w=q.replace(/^(а|и|ну) /,'').split(' ').length;
  if((T.talk!=null&&/^(what|which|why|where)$/.test(kind(q))||T.dialog!=null&&kind(q)==='how')&&!pro(q)&&w>1&&!/(^| )[a-z]( |$)/.test(q)) return true;   /* слой разговора по своей нити, а реплика без местоимения */
  return AIM.some(x=>T[x]!=null)||AIMA.some(x=>a[x]!=null); }

module.exports={match, aimed, about, store, norm, kind};
