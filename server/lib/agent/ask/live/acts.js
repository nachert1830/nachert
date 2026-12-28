/* Карта действий шага (ДЗ 1–6 и рабочая тетрадь): на конкретный вопрос о шаге — конкретный ответ, а не пересказ текста шага.
   Восемь вопросов: циркуль, что соединять, с чего начать, откуда точка, почему, «проще», как проверить, «я сделал так, верно?».
   Всё о варианте — из пакета шагов (server/lib/tutor): тела, посредники, точки шага. Координат, длин и углов ответа здесь нет, только числа условия.
   find(src, C, k) → {intent, v, text} | null (вопрос не распознан уверенно — отвечает прежний путь). card(C, k) — вся карта шага. Моделей нет. */
'use strict';
const PK=require('../../../tutor/pack');
const DZ={ng1:require('./acts1'), ng2:require('./acts2'), ng3:require('./acts3'), ng4:require('./acts4'), ng5:require('./acts5')};
/* инженерная графика: одна карта на ДЗ 3–6 */
const IG=require('./dzig'); ['ig3','ig4','ig5','ig6','wb-ig'].forEach(d=>DZ[d]=IG);
/* рабочая тетрадь: инженерная графика (wig7…11) — та же карта, что у ДЗ; начерт (wng68…89) — своя, по темам шагов */
DZ['wb-ng']=require('./wbng');
const QA=require('./qa'), MEAN=require('./mean'), RK3=require('./rk3'), TERMS=require('./terms');
/* тетрадь: отношение названной подписи («t′ перпендикулярна оси x») проверяют координаты (check.js), «что такое след плоскости» отвечает словарь курса */
const PRIMED=/(^|[^A-Za-zА-Яа-я])[A-Za-z][₀-₉0-9]*[αβγ]?[′″']/, REL=/перпенд|паралл|прям\S+ угл|⟂|∥|совпад/i, DEFQ=/что такое|что это|это что|это какие|что значит/i;
const notCard=src=>PRIMED.test(src)&&REL.test(src)||DEFQ.test(src)&&!!TERMS.find(String(src).replace(DEFQ,' ').replace(/(^|\s)(а|вообще|вобще|такое|это)(?=\s|$|\?)/gi,' ').replace(/[?!.]/g,' ').trim());

const SUB='₀₁₂₃₄₅₆₇₈₉';
const low=s=>String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[₀-₉]/g,c=>SUB.indexOf(c)).replace(/ℓ/g,'l').replace(/γ/g,' гамма ').replace(/ₜ/g,'t').replace(/π₁|π1|п1(?![0-9])/g,' план ').replace(/π₂|π2|п2(?![0-9])/g,' фасад ').replace(/[′″‴'"]/g,'').replace(/[^а-яa-z0-9∩]+/g,' ').trim();

/* шаг варианта: пакет + то, что уже названо на этом и прошлых шагах */
function ctx(C,k){ if(!C||!C.site) return null; const {d,n}=C.site, v=DZ[d]&&PK.variant(d,n), st=v&&v.steps[k]; return st?{d,n,k,v,st,steps:v.steps,type:v.type,task:String(v.task||'')}:null; }
const memo=new Map();
function card(C,k){ const c=ctx(C,k); if(!c) return null; const key=c.d+'.'+c.n+':'+k; if(memo.has(key)) return memo.get(key); const r=DZ[c.d](c); if(r&&!r.qa) r.qa=QA[c.d](c,r)||{}; if(memo.size>600) memo.clear(); memo.set(key,r); return r; }

/* ── какой вопрос задан ── */
const FILL=new Set(('а и но же вот ну то это этот эта эти тут здесь сейчас на этом шаге шаг шага так именно не иначе по другому другим способом делаем делать делают делается строим строить надо нужно нужен мы я мне он она ее его они вообще все всего блин пожалуйста объясни объясните расскажи скажи можешь '+
  'почему зачем чего какой стати проще попроще простыми словами человечески пальцах чайников чайника понимаю понял поняла понятно непонятно ничего совсем чуть как-то').split(' '));
const bareQ=q=>q.split(' ').every(w=>FILL.has(w));
const CLAIM=/(^| )(верно|правильно|можно ли|можно|я|у меня|достаточно|у всех|нужно ли|надо ли|да|так|так ведь|правда)( |$)/, ASKW=/^(а |и |ну |но )?(как|что|где|куда|откуда|почему|зачем|чем|какой|какую|какие|в каком|на какой|с чего|с какой|объясни|скажи|расскажи|подскажи|покажи|дай|нарисуй|начерти|построй|помоги|напомни|проверь|сделай|найди|чему|сколько|чо|че|каким)( |$)/, ASKEND=/(^| )(это что|что такое|что|где|куда|как|зачем|почему|чего|какой|какая)$/;
function intent(src){ const q=low(src); if(q.length<4||q.length>140) return null;
  if(/(как (мне )?(себя )?провер|как это проверить|чем (себя )?проверить|проверить себя|самопроверк|как (мне )?(понять|узнать|убедиться) что (все )?(верно|правильно|не ошиб|получил))/.test(q)) return 'check';
  const why=/(^| )(почему|зачем)( |$)|с какой стати/.test(q);
  if(why) return bareQ(q)?'why':null;
  if(/(^| )(проще|попроще|на пальцах|для чайник\S*|по человечески|простыми словами)( |$)|(^| )(не понимаю|не понял\S*|непонятно)( |$)/.test(q)) return bareQ(q)?'simple':null;
  if(/циркул|(^| )(раствор\S*|ножк\S+ циркул)|(^| )(где|куда|какой|чему|откуда)( \S+){0,3} (центр\S*|радиус\S*)( |$)/.test(q)) return 'compass';
  if(/(соедин|соеденя)|в каком порядке|(^| )(что с чем|какие точки (тут |здесь )?(связ|веду|вести))/.test(q)&&!/(^| )(не )?понима/.test(q)) return 'connect';
  if(/(с чего|с какой точки)( \S+){0,2} (начать|начинать|начинаю)|с чего начать|первым делом|как (тут |здесь )?начать|что (тут |здесь )?(делать )?(сначала|вначале|первым)|(первое|первый) (действие|шаг руками)|что сначала/.test(q)) return 'start';
  if(/(откуда)( \S+){0,3} (точк\S*|взял\S*|взять|берет\S*|берут\S*|появил\S*)|где (мне |ее |их )?(\S+ )?(искать|взять|брать|найти)|на какой проекции|на каком виде|куда (ее |их |потом )?(переносить|перенести|нести)/.test(q)) return 'from';
  return isClaim(q,src)?'claim':null; }
/* «у меня вся линия кривая, что с видимостью» — жалоба и открытый вопрос, а не «я сделал так, верно?»: вопросительное слово внутри без «верно / так / да» в конце */
const OPENQ=/(^| )(что|чего|че|чо|как|какой|какая|какое|какие|какую|где|куда|откуда|почему|зачем|сколько|скока|когда)( |$)/, TAG=/(^| )(верно|правильно|правда|так|так ведь|да|ага|ок|окей|норм\S*|пойдет|сойдет|хватит|можно|надо|нужно)( ли)?$/;
const isClaim=(q,src)=>!ASKW.test(q)&&!ASKEND.test(q)&&(TAG.test(q)||!OPENQ.test(q.replace(/(^| )(так\S*|равн\S*|одинаков\S*)( же)?( \S+)? как( |$)/g,' ')))&&q.split(' ').length>=3&&(CLAIM.test(q)||/\?\s*$/.test(String(src||'').trim()));

/* утверждение о шаге судит mean.judge: таблица сечений, правила шага, правила карты */
const claimOf=(src,K)=>MEAN.judge(src,K);

const LAB=/(?<![A-Za-zА-Яа-я0-9₀-₉])(?:[A-Z][₀-₉0-9ₜ]?|\d{1,2}(?=[′″]))/g, NUMPT=/точк\S*\s+(\d{1,2})(?!\d)/g;
const norm=l=>l.replace(/\d/g,d=>SUB[d]);
function labels(src){ const s=String(src||''), out=(s.match(LAB)||[]).map(x=>/^\d+$/.test(x)?x:x[0]+norm(x.slice(1))); let m; NUMPT.lastIndex=0; while((m=NUMPT.exec(s))) out.push(m[1]); return [...new Set(out)]; }

/* утверждение, для которого у шага есть правило, — проверяем его, даже если в нём слова про соединение или центр */
function find(src,C,k){ const K=card(C,k); if(!K) return null; let i=intent(src); const q=low(src); if(i!=='check'&&i!=='why'&&i!=='simple'&&q.length<=140&&isClaim(q,src)&&MEAN.judge(src,K)) i='claim'; if(!i) return null;
  const L=labels(src); if(i!=='claim'&&L.some(l=>!K.known.has(l))) return null;
  /* «n′ ⟂ f′» — отношение двух подписей на одной проекции: его проверяют координаты и запись шага (check.js), а не слова */
  if(i==='claim'&&/[A-Za-zℓ][₀-₉]*[αβγ]?[′″].*(перпенд|паралл|прям\S+ угл|вдоль|⟂|∥).*[A-Za-zℓ][₀-₉]*[αβγ]?[′″]/i.test(src)) return null;
  if(i==='claim'){ const c=claimOf(src,K); if(!c) return null; return {intent:i, v:c.v, text:(c.v?'Да, верно. ':'Нет, неверно. ')+c.text}; }
  const t=i==='from'&&L.length&&K.point&&K.point(L[0])||K[i]; return t?{intent:i, v:null, text:t}:null; }

/* живой вопрос о шаге: факт под намерение и предмет (mean.js) → прежние восемь вопросов (find) → уточнение с вариантами. Шаг назван номером — не сюда. */
function reply(src,C,k,o){ const hf=require('./check').hf(src); if(hf) return {intent:'claim', v:false, text:hf};
  if(C&&!C.site) return RK3.reply(src,C,k,o); const K=card(C,k); if(!K) return null; const q=MEAN.norm(src);
  /* одна подпись со штрихом и отношение («новая ось параллельна a′?») — вердикт по фактам шага; факта нет — прежний путь по координатам */
  if(C.site.kind==='wb'&&notCard(src)){ const r=!DEFQ.test(src)&&K.own?K.own(src):null; return r&&r.v!=null?r:null; }
  if(/(^| )(шаг\S* \d|\d+( \S+)? шаг|прошл\S+ шаг\S*|следующ\S+ шаг\S*|предыдущ\S+ шаг\S*|на (прошлом|следующем|предыдущем))/.test(q)) return null;
  /* просьба сделать за него — не вопрос */
  if(/(^| )(построй|сделай|начерти|нарисуй|реши|ответ|за меня|готов\S+ чертеж|координат\S*)( |$)/.test(q)) return null;
  /* отчёт о своём построении («опустил…, перенёс…, ок?») сверяется с действиями шага раньше, чем разбор отношений по подписям */
  if(K.report){ const r=K.report(src); if(r) return r; }
  if(/[A-Za-zℓ][₀-₉]*[αβγ]?[′″].*(перпенд|паралл|прям\S+ угл|вдоль|⟂|∥).*[A-Za-zℓ][₀-₉]*[αβγ]?[′″]/i.test(src)) return null;
  /* ДЗ 1 и 3: предмет, свойство и проекцию разбирает сама карта (dz13.js); отношения по подписям со штрихами (выше) — по-прежнему по координатам, check.js */
  if(K.own) return K.own(src);
  const old=find(src,C,k); if(old&&(old.intent==='check'||old.intent==='claim')) return old;
  const bare=old&&!MEAN.parse(src).subj.length; if(bare) return old;
  /* общий вопрос о шаге («что тут делать», «ничего не понял», с эмоцией) ни предмета, ни проекции, ни формы не называет — это не наше: отвечает весь шаг прежним путём */
  const u=MEAN.parse(src), mine=u.subj.length||u.proj||u.shape;
  const a=(mine?MEAN.answer(src,K):null)||old; if(!a) return null;
  /* «сделал так, верно?» — только вердикт: факт без «да / нет» тут не ответ, пусть сверяет check.js */
  if(a.v==null&&/(^| )(верно|правильно)$|(^| )(я )?\S+(ал|ял|ил|ел|ала|яла|ила|ела)( |$).*(^| )(да|так|норм|ок)$/.test(q)) return null;
  return a; }
function ask(src,C,k){ const K=card(C,k); return K?MEAN.clarify(src,K):null; }

module.exports={reply, ask, find, card, intent, claimOf, labels, low};
