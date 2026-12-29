/* Последний рубеж (после паспортов и продолжений): ответ мимо вопроса → короткий переспрос с 2–3 предметами этого же шага, а следующая реплика
   («про первый», «радиус», кнопка) сразу получает фразу шага про выбранный предмет. Срабатывает, только когда уверенно: прежний ответ общий
   (пересказ шага, «частая ошибка», «давай проще») И либо вопрос размытый, либо ответ не на тот вид вопроса, либо в нём нет предмета вопроса.
   Ответы на варианты берутся из текста своего шага и готовы ДО показа; чисел в них нет. Память — в процессе, 10 минут; на диск текст не пишется.
   Замер: server/test/agent-clarify.test.js */
'use strict';
const HW=require('./hw');

const TTL=10*6e4, MAX=140;
const low=s=>String(s==null?'':s).toLowerCase().replace(/ё/g,'е');
const plain=s=>String(s==null?'':s).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();

/* ── предметы: [ключ, как узнать в тексте, «про что» (винительный), первым в ответе] ── */
const W='(?<![а-яa-z])';
const rx=s=>new RegExp(W+s,'i');
const SUBJ=[
  ['rpar','радиус\\S* (этой |ее )?параллел','радиус параллели'],
  ['rbase','радиус\\S* (окружности )?основани','радиус основания'],
  ['rsph','радиус\\S* сфер','радиус сферы'],
  ['rad','радиус','радиус'],
  ['par','параллел(ь|и|ью|ей|ям)(?![а-я])','параллель'],
  ['tang','касательн(ую|ой|ая|ые|ых) (?!плоскост)','касательную'],
  ['tplane','касательн(ую|ой|ая) плоскост','касательную плоскость'],
  ['gen','образующ','образующую'],
  ['circ','окружност','окружности'],
  ['sph','сфер(?!ы нет)','сферу'],
  ['med','посредник','посредник'],
  ['hor','горизонтал(ь|и|ью|ей)(?![а-я])','горизонталь'],
  ['front','фронтал(ь|и|ью|ей)(?![а-я])','фронталь'],
  ['norm','нормал','нормаль'],
  ['perp','перпендикуляр','перпендикуляр'],
  ['hyp','гипотенуз','гипотенузу'],
  ['leg','катет','катеты'],
  ['nat','натуральн\\S+ (длин|величин|вид)','натуральную величину'],
  ['link','(лини\\S+ )связи','линию связи'],
  ['outl','очерк','очерки'],
  ['ax','ос(ь|и|ью|ей|ям)(?![а-я])','оси'],
  ['centre','центр(?!ич)','центр'],
  ['depth','глубин','глубину'],
  ['height','высот','высоту'],
  ['width','ширин','ширину'],
  ['hatch','штрихов(ка|ку|ки)(?![а-я])|штриху','штриховку'],
  ['dash','штрихом|штрихов(ой|ая|ую|ые) ','штриховые линии'],
  ['section','разрез','разрез'],
  ['vleft','вид\\S* слева','вид слева'],
  ['vtop','вид\\S* сверху','вид сверху'],
  ['hole','отверсти','отверстие'],
  ['cut','вырез','вырез'],
  ['angle','уг(ол|ла|лы|лом)(?![а-я])','угол'],
  ['base','основани','основание'],
  ['cross','лини\\S+ пересечени','линию пересечения'],
  ['vis','видим','видимость'],
  ['trace','след','след плоскости'],
  ['compass','циркул|засечк|раствор','раствор циркуля'],
  ['triangle','треугольник','треугольник'],
  ['point','точк(а|и|у|ой|ам)?(?![а-я])|точек','точки'],
  ['plane','плоскост','плоскость'],
  ['line','прям(ая|ую|ой|ые)(?![а-я])','прямую'],
  ['curve','крив(ая|ую|ой)(?![а-я])','кривую'],
  ['arc','дуг','дугу']
].map(([id,re,label])=>({id, re:rx('(?:'+re+')'), label}));
const byId=Object.fromEntries(SUBJ.map(s=>[s.id,s]));
/* родовое слово покрывает узкие: «радиус» в вопросе — это и радиус параллели, и радиус основания */
const KIN={rad:['rpar','rbase','rsph','rad'], point:['point'], plane:['plane','tplane','med','trace'], line:['line','hor','front','perp','tang','gen','norm'], sph:['sph','rsph']};
const subjectsIn=s=>SUBJ.filter(x=>x.re.test(low(s))).map(x=>x.id);
/* в ОТВЕТЕ предмет может быть назван знаком: ⟂, ρ, h′, Σ */
const SIGN={perp:/⟂|под прямым|90°?/, angle:/∠|°|под прямым/, rad:/ρ|(?<![a-z])r[₀-₉min]/, rpar:/ρ/, rsph:/(?<![a-z])r[₀-₉min]/, hor:/(?<![a-z])h[′″]?(?![a-z])/, front:/(?<![a-z])f[′″](?![a-z])/,
  plane:/[σγφ]|π/, tplane:/[σγφτ]|\(h, ?f\)/, line:/⟂|∥/, ax:/(?<![a-z])i[₁₂]/, circ:/дуг/, leg:/δ[yz]|гипотенуз/, nat:/натуральн|без искажения/, hyp:/δ[yz]|катет/, depth:/δy|расстояни\S* от оси/, height:/δz|линией связи/};
/* буква или номер точки, названные в вопросе: B, M″, 3′ */
const LABEL=/(?<![A-Za-zА-Яа-яё0-9])([A-ZΓΣΦ][₀-₉]*[′″‴]*|\d[′″‴]+)(?![A-Za-zА-Яа-яё0-9])/g;
/* «c5», «к1» строчными и без индекса — та же буква, что c₅, K₁ в ответе */
const SUBS='₀₁₂₃₄₅₆₇₈₉', LAT={а:'a',в:'b',с:'c',е:'e',к:'k',м:'m',о:'o',р:'p',х:'x',т:'t',н:'h'};
const flat=s=>low(s).replace(/[₀-₉]/g,x=>SUBS.indexOf(x)).replace(/[авсекморхтн]/g,x=>LAT[x]).replace(/[′″‴]/g,'');
const sameLabel=(q,t)=>{ const L=q.split(' ').filter(x=>/^[а-яa-z]\d$/.test(x)); if(!L.length) return false; const T=' '+flat(t).replace(/[^a-zа-я0-9]+/g,' ')+' '; return L.some(x=>T.indexOf(' '+flat(x)+' ')>=0); };
const labelsIn=s=>(String(s).match(LABEL)||[]).map(x=>x.replace(/[′″‴]/g,''));

/* ── вид вопроса ── */
const FILL=/^(а|и|ну|вот|же|то|так|тут|здесь|там|это|эта|этот|эту|этим|этой|этими|как|что|чего|чего|с|со|ним|ней|ними|нему|нею|него|нее|он|она|оно|они|его|ее|их|тогда|второй|вторая|второе|первый|первая|первое|третий|про|у|по|такой)$/;
const DEIX=/(^| )(тут|здесь|там|это|эта|этим|этой|ним|ней|ними|он|она|оно|они|нее|него|второй|вторая|второе|первый|чего|что)( |$)/;
const vague=q=>{ const w=q.split(' '); return w.length<=5&&DEIX.test(q)&&w.every(x=>FILL.test(x)); };
const ASKS=/\?|(^| )(а|и|где|куда|откуда|как|какой|какая|какое|какие|каких|что|чего|почему|зачем|сколько|можно|нельзя|чем|когда|докуда|все|обязательно)( |$)/;
/* не вопрос к этому слою: растерянность, просьба повторить, жалоба на свой чертёж, поддакивание, рассказ о действии, просьба готового, организационное */
const SKIP=/не\s*(по)?нял|не поним|непонят|проще|повтор|еще раз|напомни|объясни|расскажи|покажи|проверь|погоняй|спроси|не сход|не сошл|не получ|не выход|не совпа|криво|косо|не так|спасибо|спс|(^| )(ок|окей|понял\S*|понятно|ясно|супер|класс|круто|отлично)( |$)|(^| )я (уже )?\S*(л|ла|ю|у)( |$)|у меня|ответ|решени|координат|за меня|подсказ|дальше|теперь|что (тут |здесь )?делать|с чего начать|экзамен|контрольн|сдав|сдач/;

const KINDS=[
  ['count',/(^| )(сколько|скольки)( |$)/, /(^|[^а-яa-z])(одн[а-я]*|один|дв[ауе][а-я]*|три|тр[её][хм][а-я]*|четыр[а-я]*|пят[а-я]+|шест[а-я]+|сем[а-я]+|восем[а-я]+|нескольк[а-я]+|ни одно[а-я]*)(?![а-я])|(^|[\s(])\d{1,2}([\s,.):]|$)/i],
  ['why',/(^| )(почему|зачем|отчего|для чего|на кой)( |$)/, /потому|чтобы|так как|ведь|поэтому|иначе|значит|из-за|— это |ради|нужн[аоы]? для|по теореме/i],
  ['yesno',/^(?!.*(^| )(как|где|почему|зачем|что|куда|какой|какая|какие|сколько|откуда|чем)( |$)).*((^| )(можно|нельзя|обязательно|тоже|так же)( |$)|(^| )(все|оба|обе)( |$))/, /^(да|нет|можно|нельзя|не |обязательно|только)|^(?![^.!?]*проверить)[^.!?]*[^а-я](можно|нельзя|обязательно)(?![а-я])/i],
  ['from',/(^| )(откуда|докуда|до куда|от чего|до чего)( |$)/, /(^|[\s(«])(от|до|с|из|по)\s/i]
];

/* общий ответ, который мог прийти на любой вопрос о шаге */
const GENERIC=/^(Частая ошибка|Частых ошибок|Давай проще|Давай по-другому|Чертежа я не вижу|Не уверен|Наверняка не скажу|Уточни|Не понял|Это (было|будет) на шаге|Это как|Скажи, если|Не знаю, что ответить|Разными словами)/;
/* явная отписка (не ответ по делу): ею переспрос оправдан при любом виде вопроса; пересказ шага часто всё же отвечает */
const strong=r=>{ const a=r.ui&&r.ui.ask||{}; return GENERIC.test(String(r.text||''))||/^(sowhat|whatif)$/.test(a.talk)||/^(repeat|retell)$/.test(a.dialog)||a.do==='unknown'||a.do==='clarify'; };
/* общие слова вопроса и ответа (по основам): «оставить эти рёбра» ↔ «…ребра…» — ответ всё-таки про это */
const echoes=(q,T)=>q.split(' ').some(w=>w.length>4&&!FILL.test(w)&&T.indexOf(w.slice(0,Math.min(5,w.length-1)))>=0);
function generic(r){ const a=r.ui&&r.ui.ask||{}, t=String(r.text||''); if(GENERIC.test(t)) return true;
  if(a.live&&(a.live.act==='step'||a.live.act==='re'||a.live.act==='concept')) return true;
  return !!(a.talk!=null||a.dialog!=null||a.sw&&a.do==='build'||a.do==='unknown'||a.do==='clarify'); }
/* ответы, которые не трогаем: отказ, опрос, жалоба, сверка, паспорта и продолжения, «да / нет» по фактам */
function aimed(r,unclear){ const a=r.ui&&r.ui.ask||{}, t=r.trace||{};
  if(unclear&&a.live&&a.live.act==='huh'&&!t.f2&&!t.talk2) return false;   /* разговорный слой сам не понял — это и есть наш случай */ if(t.f2||t.hw||t.igq||t.part||t.wb||t.yn!=null||t.retell||t.quiz||t.mind||t.talk2==='edge'||t.live&&t.live.sure||t.phase) return true;
  if(a.do==='refuse'||a.intent==='answer'||a.intent==='off'||a.intent==='check'||a.quiz||a.mistake||a.symptom!=null||a.odd||a.kf||a.fact||a.premise||a.retell!=null||a.yn!=null||a.coach||a.subject||a.choices) return true;
  /* разговорный слой ответил прицельно (по предмету прошлой реплики) — не перебиваем */
  if(!unclear&&(a.point||a.carry!=null||a.fill||t.talk2||a.talk!=null&&!/^(sowhat|whatif)$/.test(a.talk)&&a.talk!=='alt')) return true;
  if(a.live&&['give','off','check','need','given','next','huh'].indexOf(a.live.act)>=0) return true;
  return !!(r.ui&&r.ui.choices&&r.ui.choices.length); }

/* miss(text, r, prev) → null | {kind, q, subj:[ключи]}: ответ уверенно мимо вопроса. prev — прошлая реплика студента и ответ ('' — первый вопрос) */
function miss(text,r,prev){ const q=HW.norm(text); if(!q||q.split(' ').length>9||SKIP.test(q)||!ASKS.test(q+(/\?\s*$/.test(text)?' ?':''))) return null;
  if(!prev) return null;   /* только вопрос вдогонку: на первом вопросе разговора прежний ответ по шагу уместнее (бенчмарк речи) */
  const unclear=vague(q); if(aimed(r,unclear)||r.ui.ask.dialog==='claim-unsure'||unclear&&(r.trace.talk2||r.ui.ask.dialog==='subject'||r.ui.ask.dialog==='retell')||!generic(r)&&!(unclear&&r.ui.ask.live&&r.ui.ask.live.act==='huh')) return null;
  if(unclear) return {kind:'vague', q, subj:[]};
  if(sameLabel(q,r.text)) return null;   /* точка из вопроса в ответе названа */
  const t=String(r.text||'').replace(/^(Давай проще\.|Давай по-другому\.|Скажу по-другому\.)\s*/,''), T=low(t);
  const subj=subjectsIn(q);
  const hard=strong(r)||process.env.CLAR_ALL==='1';
  for(const [kind,ask,ok] of KINDS) if(ask.test(q)){ const said=echoes(q,T), must=kind==='count'?!said&&(hard&&!/^Частая/.test(t)||!(r.ui.ask.live&&r.ui.ask.live.act==='step')):kind==='yesno'?!!prev&&(hard||!said):hard&&!!prev&&!(kind==='why'&&(said||r.ui.ask.dialog==='retell'||r.ui.ask.live&&/^(why|goal)$/.test(r.ui.ask.live.part)));
    if(!ok.test(t)&&must) return {kind, q, subj}; break; }
  /* предмет вопроса в ответе не назван ни одним словом */
  const lab=labelsIn(text), has=id=>(KIN[id]||[id]).some(x=>byId[x].re.test(T)||SIGN[x]&&SIGN[x].test(T));
  if(hard&&prev&&subj.length&&!subj.some(has)&&!lab.some(l=>t.indexOf(l)>=0)) return {kind:'subj', q, subj};
  return null; }

/* ── варианты ── */
const noNum=s=>plain(s).replace(/\s*\(\s*[xyz]\s*[=≈][^)]*\)/g,'').replace(/(\s*[=≈]\s*(\d+(?:,\d+)?))+(\s*(мм|°))?/g,'').replace(/\s*[ØR]\d+(?:,\d+)?(?![′″])/g,'')
  .replace(/\s*(на расстоянии\s+)?\d+(?:,\d+)?(?:–\d+)?\s*(мм|°)(?![а-яё])/g,'').replace(/\s+([.,;:])/g,'$1').replace(/\s{2,}/g,' ').trim();
function sentences(C,k){ const s=C.q.steps[k]||{}, x=s.x||{}, out=[];
  const add=(v,src)=>{ for(const t of [].concat(v||[])) if(typeof t==='string') for(const p of plain(t).split(/Запись:/)[0].split(/(?<=[.!?;])\s+(?=[А-ЯЁA-Zπ«0-9])/)){ const y=noNum(p).replace(/;$/,'.');
    if(y.length>=22&&y.length<=240&&!/\?$|^Проверь|^Частая|^Ошибка|^Точки шага/.test(y)&&!/\d+\s*(мм|°)/.test(y)) out.push({t:/[.!]$/.test(y)?y:y+'.', src}); } };
  add(s.t,'t'); for(const key of ['goal','what','how','why','chk']) add(x[key],key);
  return out; }
/* лучшая фраза шага про предмет под вид вопроса */
function sayAbout(list,re,kind){ let best=null, score=-1; list.forEach((s,i)=>{ const T=low(s.t); if(!re.test(T)) return; let n=0;
  if(kind==='why') n+=/потому|чтобы|так как|ведь|по теореме/.test(T)||s.src==='why'?8:0;
  if(kind==='from') n+=/(^|\s)(от|из|с)\s/.test(T)?6:0;
  const at=T.search(re); n+=at<40?3:at<90?1:0; if(s.src==='t') n+=2; n-=i/100; if(n>score){ score=n; best=s; } }); return best&&best.t; }
/* options(C, k, m, prev) → [{id, label, text}] — только то, на что ответ уже готов и отличается от прочих */
function options(C,k,m,prev,pass){ let list=sentences(C,k);
  const back=/на шаге (\d+)/.exec(prev||''); if(back&&+back[1]-1!==k&&C.q.steps[+back[1]-1]) list=list.concat(sentences(C,+back[1]-1));   /* прошлый ответ пересказывал другой шаг — предмет может быть там */
  if(!list.length) return [];
  const step=low(list.map(x=>x.t).join(' ')), before=low(prev), asked=low(m.lq), wanted=[].concat(...m.subj.map(s=>KIN[s]||[s]));
  const rank=s=>{ const at=step.search(s.re); return (wanted.indexOf(s.id)>=0?0:asked&&s.re.test(asked)?500:before&&s.re.test(before)?1000:2000)+at; };
  const cand=SUBJ.filter(s=>s.re.test(step)).sort((a,b)=>rank(a)-rank(b));
  const out=[];
  for(const s of cand){ if(out.length>=3) break;
    if(out.some(o=>o.label===s.label||(o.id[0]==='r'&&s.id==='rad')||[o.id,s.id].sort().join()==='plane,tplane')) continue;
    const t=sayAbout(list,s.re,m.kind); if(!t||out.some(o=>o.said===t)) continue;
    const text='Про '+s.label+': '+t; if(!pass(text)) continue;
    out.push({id:s.id, label:s.label, said:t, text}); }
  /* студент назвал предмет, а его среди вариантов нет — переспрос был бы мимо */
  return out.length>=2&&(!m.subj.length||out.some(o=>wanted.indexOf(o.id)>=0))?out:[]; }
function question(opts){ if(!opts.length) return 'Не понял вопрос. Напиши, про какую точку или линию этого шага ты спрашиваешь.';
  const make=o=>'Не понял, о чём именно. Ты '+o.map(x=>'про '+x.label).reduce((a,x,i)=>i?a+(i===o.length-1?' или ':', ')+x:x,'')+'?';
  let o=opts; while(o.length>2&&make(o).length>MAX) o=o.slice(0,-1); return make(o); }
function build(C,k,m,prev,pass){ if(/(^| )(на глаз|от руки|примерно)( |$)/.test(m.q)&&/(^| )(можно|нельзя|хватит)( |$)/.test(m.q)) return {text:'Нет: на глаз нельзя, только построением — иначе точка не ляжет на место.', opts:[], direct:true};
  let opts=options(C,k,m,prev,pass); let text=question(opts); while(opts.length>2&&text.indexOf(opts[opts.length-1].label)<0) opts=opts.slice(0,-1); return {text, opts}; }

/* ── ответ на переспрос ── */
const ORD=[/^(1|перв\S*)$/,/^(2|втор\S*)$/,/^(3|трет\S*)$/];
const stem=w=>w.length>5?w.slice(0,w.length-2):w.length>3?w.slice(0,w.length-1):w;
/* resolve(pending, {topic, text}) → номер варианта | null (значит, это новый вопрос) */
function resolve(p,inp){ const n=p.opts.length; if(inp.topic){ const m=/^clr:([1-3])$/.exec(inp.topic); return m&&+m[1]<=n?+m[1]-1:null; }
  const q=HW.norm(inp.text); if(!q) return null; const w=q.split(' ').filter(x=>!/^(а|и|ну|про|вот|это|этот|эту|который|которую|вариант|я|имел|имела|в|виду)$/.test(x));
  if(!w.length||w.length>4) return null;
  for(let i=0;i<n;i++) if(ORD[i].test(w[0])&&w.length<=2) return i;
  if(/^последн/.test(w[0])) return n-1;
  if(n===1&&/^(да|ага|угу)$/.test(w.join(' '))) return 0;
  if(/(^| )(как|где|почему|зачем|сколько|можно|нельзя|откуда|что)( |$)/.test(q)) return null;
  const score=p.opts.map(o=>{ const L=low(o.label).split(' '); return w.filter(x=>L.some(y=>y.length>2&&x.length>2&&stem(x)===stem(y)||x===y)).length/(L.length+.01)+(w.some(x=>x.length>2&&byId[o.id].re.test(x))?.01:0); });
  const top=Math.max(...score); return top>0?score.indexOf(top):null; }

function store(now){ now=now||Date.now; const M=new Map();
  return { put(sid,key,v){ if(M.size>4000) M.delete(M.keys().next().value); M.set(sid,Object.assign({key, at:now()},v)); },
    take(sid,key){ const x=M.get(sid); M.delete(sid); return x&&x.key===key&&now()-x.at<TTL?x:null; } }; }

module.exports={miss, build, resolve, store, subjectsIn, vague, sentences, MAX};
