/* Вопросы о ХОДЕ РАБОТЫ: план задачи, что уже сделано, что должно получиться на шаге, с чего начать, что самое важное, защита, будет ли на РК,
   как запомнить, «объясни проще», спасибо. match(text, C, k, ctx) → {kind, text} | null. ctx: {last — вид прошлого ответа этого модуля}.
   Всё собирается из самой задачи: шаги (title, t, x.goal / how / chk / why / err), условие, метод пакета ДЗ, вопросы темы РК3, словарь terms.js.
   Вопросы о конкретном предмете (буквы точек, «почему», «чем», «куда», «а если», «верно?») не берём — null, отвечает прежний код. */
'use strict';

const norm=s=>String(s||'').toLowerCase().replace(/ё/g,'е').replace(/щаг/g,'шаг').replace(/рещен/g,'решен').replace(/[^a-zа-я0-9′″‴₀-₉π]+/g,' ').trim();
/* \b в JS не знает кириллицы: начало слова — (?:^| ), конец — (?= |$) */
const W=(body,tail)=>new RegExp('(?:^| )(?:'+body+')'+(tail===false?'':'(?= |$)'));

/* не наше: сверка своего ответа, жалоба, «а если», предмет с буквой */
const VERDICT=W('верно|правильно|да или нет|так ли|правда ли|норм|сходится|проверь( меня| мой| что)?|погоняй');
const COMPLAINT=W('не так|неправильн\\S*|бред|тупой|тупая|бесишь|не помогаешь|не видно|получилось не|вышло не|не помог\\S*|если');
const OBJECT=/[a-z′″‴₀-₉π]/;

/* просьба готового — это отказ прежнего кода, не план и не «что получу» */
const GIVE=W('скинь|пришли|выдай|калькулятор|реши за( меня)?|сразу|готов(ое|ый|ую) (решени\\S*|ответ\\S*)|дай (мне )?(решени\\S*|ответ\\S*)');
const THANKS=W('спасибо\\S*|спасиб|спаисбо|спосибо|спс|пасиб\\S*|благодар\\S*|мерси|сенкс|от души|ты лучш\\S*|помог(ла|ли)?|без (тебя|твоей помощи)( \\S+){0,3}');
const ASKS=W('что|как|почему|зачем|где|куда|чем|сколько|какой|какая|какие|объясни|покажи|подскажи|дальше');

const DEFENSE=[W('защит\\S*|препод\\S*|преподавател\\S*|принимающ\\S*|на сдаче|при сдаче|каверзн\\S*|на сдачу'), W('спрос\\S*|спрашив\\S*|вопрос\\S*|гонять|гоняют|отвечать|ждать',false)];
const DEFENSE2=W('(что|какие) (могут спросить|спросят)|задай( мне)? вопросы как на');

const EXAM=W('рк ?3?|экзамен\\S*|зачет\\S*|контрольн\\S*|кр|рубежк\\S*|рубежн\\S*|билет\\S*');
const SCOPE=W('буд\\S*|бывает|есть|дад\\S*|дают|входит|попад\\S*|попасть\\S*|спрашивают|нужн\\S*|надо');
const SCOPE_BARE=/^(а )?(это|такое|такая|эта тема|эта задача)( \S+){0,2} (будет|бывает|спросят|дадут)$/;
const NOTSCOPE=W('как (мне )?(сдать|сдавать|подготовиться|готовиться)|сколько|где|пробн\\S*|теори\\S*|сайт\\S*|что повторить|главное|самое');

const MEMO=W('запомн\\S*|запомин\\S*|запоминь|мнемони\\S*|шпаргал\\S*|не забыть|не забывать|забываю|уложить в голове|держать в голове|в голове не|из головы|уложить в голову|лайфхак\\S*|для памяти|в памяти|коротеньк\\S* правило|коротк\\S* правило|одной (фразой|строкой)',false);

const SIMPLE=W('слишком сложно|проще|попроще|по ?простому|простыми словами|простым (языком|словом)|простой язык\\S*|человеческ\\S*|на пальцах|как (для )?(чайник\\S*|ребенк\\S*|пятиклассник\\S*|первоклассник\\S*|тупого)|пятиклассник\\S*|гуманитари\\S*|без (умных|сложных|этих) (слов|терминов)|слишком сложн\\S*|сложно написано|разжуй|я нуб|я чайник|черчени\\S* не было|не было черчени\\S*|не понимаю (эти )?термин\\S*');
const NOTSIMPLE=W('что такое|что за|че за|зачем|почему|чем|куда|какой|какая|это что|что это|прощ\\S* ли|что прощ\\S*|так прощ\\S*|(как )?прощ\\S*( \\S+)? (построить|сделать|провести|найти)|прощ\\S* (чем|сфер\\S*|плоскост\\S*|способ\\S*)');
const AGAIN=W('(все равно|опять|снова|так и|все еще|вообще) (не ?понял\\S*|непонятно|не понятно|не понимаю|не дошло|не въехал\\S*)|не понял\\S* все равно',false);

const DONE=W('(что|чего)( \\S+){0,3} (уже )?(сделал\\S*|сделано|построил\\S*|построено|прошел|прошли|делали|готово|успел\\S*)|(подведи|подытож\\S*|суммируй|резюм\\S*)|(шаг\\S* )?(уже )?позади|зачем (было|мы) (все|делали)|пройд?енн?\\S* (шаг\\S*|этап\\S*)?|пройденого|что (было )?(до этого|раньше)|что я уже|напомни что было|я (сделал\\S*|построил\\S*) (кучу|много|все это)( \\S+){0,3} зачем',false);

const RESULT=W('(что|какой|каким)( \\S+){0,5} (получить|получиться|получится|получу|получим|выйти|выйдет|результат\\S*|итог\\S*|на выходе|на листе)|что( \\S+){0,2} должн\\S*( \\S+){0,2} (получ\\S*|выйти|быть)|как( \\S+){0,2} должн\\S*( \\S+){0,2} выглядеть (результат|итог|лист|чертеж)\\S*|чем (заканчивается|закончится|кончается)|когда (считать|понять|понимать)( \\S+){0,3} (сделан|готов)|как понять (что )?(этот )?шаг (сделан|готов)|результат( этого)? шага',false);
const NOTRESULT=W('чему|сколько|мм|градус\\S*|ответ|сечени\\S*|лини(я|ю|и|ей)|точк\\S*|угол|радиус\\S*|сфер\\S*|плоскост\\S*|прям(ая|ой|ую)|фигур\\S*|длин\\S*|отрез\\S*');

const START=W('застрял\\S*|зострял\\S*|завис\\S*|туплю|тупик\\S*|с чего( тут| здесь| мне)? (начать|начинать|начинают|начинается)|с чего начинать|не знаю с чего|как( мне)?( тут)? (приступить|подступиться)( к этому шагу)?|не могу начать|помоги начать|первое действие|первый шаг внутри|(что )?(сделать|делать) (самым )?первым|стою на месте|ничего не получается начать|не получается начать|как начать( этот)? шаг',false);
const NOTSTART=W('дз|домашк\\S*|задач\\S*|подготов\\S*|строить|построить|провести|пересечени\\S*');

const KEY=W('(самое )?главн(ое|ый момент|ая мысль|ая идея|ое правило)|самое (главное|важное|ключевое)|что( тут| здесь| самое)? (важно|важнее|главное|ключевое)|важнее всего|ключев(ое|ая|ой)|на что (обратить|смотреть|обращать)( особое)? внимание|суть( этой)? задачи|суть( всей)? темы|обязательно знать|что повторить',false);
const KEYERR=W('где( тут| обычно| чаще всего| чаще)*( обычно| чаще)? (косяч\\S*|ошибаются|лажают)|за что( чаще всего| обычно)? (снимают|режут)|(част|типичн)\\S* ошиб\\S*',false), WHOLE=W('задач\\S*|сдач\\S*|сдаю|защит\\S*',false);

const NOTKEY=W('главн\\S* (вид|изображ|меридиан|проекци|лини)',false);
const PLAN=W('план|плана|этап\\S*|по пунктам|структур\\S*|обзор задачи|сколько( всего)? (этапов|шагов)|общ(ий|ая|ую) (план|схема|схему|алгоритм|ход)|алгоритм( всей)?( этой)? задачи|из каких частей|что за чем|(весь|всю|всей|всего|целиком|в целом)( \\S+){0,3} (задач\\S*|ход|путь|решени\\S*|алгоритм|задание)|(задач\\S*|ход|путь|решени\\S*|задание)( \\S+){0,3} (весь|целиком|в целом)',false);
const NOTPLAN=W('(на|в|с|со|из|к|от|у) план\\S*|перенес\\S*|снял|этот этап|этого этапа|на этом этапе|фасад\\S*|вид сверху|следующ\\S* (шаг|этап)|этот шаг|этого шага|на этом шаге');

function kindOf(q,last){
  if(!q||q.length>150) return null;
  const obj=OBJECT.test(q);
  if(/(^| )(что такое|что значит) вообще нормаль$|(^| )(что такое|что значит) нормаль вообще$|^(а )?что( вообще)? за нормаль такая$/.test(q)) return 'term';
  if(VERDICT.test(q)||COMPLAINT.test(q)||GIVE.test(q)||obj) return null;
  if(THANKS.test(q)){ const rest=q.replace(THANKS,' '); if(!ASKS.test(rest)&&q.length<90) return 'thanks'; return null; }
  if((DEFENSE2.test(q)||DEFENSE[0].test(q)&&DEFENSE[1].test(q))&&!(/(^| )(дз|домашк\S*)( |$)/.test(q)&&/(^| )(обычно|о чем|как подготов|вообще)/.test(q))) return 'defense';
  if(!NOTSCOPE.test(q)&&(EXAM.test(q)&&SCOPE.test(q)||SCOPE_BARE.test(q))) return 'scope';
  if(MEMO.test(q)) return 'memo';
  if(AGAIN.test(q)&&(last==='simple'||last==='simple2')) return last==='simple'?'simple2':'simple';
  if(SIMPLE.test(q)&&!NOTSIMPLE.test(q)) return /(все равно|опять|снова)/.test(q)||last==='simple'&&AGAIN.test(q)?'simple2':'simple';
  if(DONE.test(q)&&!/(^| )(почему|чем|куда|где|прошлом|предыдущем)( |$)|шаг[еа] \d/.test(q)) return 'done';
  if(/^(а )?(почему|зачем|чем|куда|сколько|можно|нужно ли)( |$)/.test(q)) return null;
  if(KEY.test(q)&&!NOTKEY.test(q)||KEYERR.test(q)&&WHOLE.test(q)) return 'key';
  if(/^(а )?где( |$)/.test(q)) return null;
  if(RESULT.test(q)&&!NOTRESULT.test(q)) return 'result';
  if(START.test(q)&&!NOTSTART.test(q)) return 'start';
  if(PLAN.test(q)&&!NOTPLAN.test(q)) return 'plan';
  return null; }

/* ── куски текста шага ── */
const flat=s=>String(s==null?'':s).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const balanced=s=>(s.match(/\(/g)||[]).length===(s.match(/\)/g)||[]).length&&(s.match(/«/g)||[]).length===(s.match(/»/g)||[]).length;
const sentences=s=>flat(s).replace(/([.!?])(?=Запись:|Проверь себя)/g,'$1 ').split(/(?<=[.!?])\s+(?=[А-ЯЁA-ZΣΔΤ«(|0-9])/).map(x=>x.trim()).filter(x=>x.length>3&&balanced(x));
/* числа, которых нет в условии, — посчитанные: в план, «что получу», опору не берём */
function computed(s,C){ const cond=flat(C.q.cond).replace(/\s/g,'');
  return (s.match(/\d+,\d+|\d+(?=\s*(?:мм|°))/g)||[]).some(n=>cond.indexOf(n)<0)||/=\s*√/.test(s); }
/* ссылки «(шаг 3)» убираем: говорим только о том шаге, о котором спросили */
const noref=s=>flat(s).replace(/\s*\((см\.\s*)?шаг\S*\s*\d+\)/gi,'').replace(/,?\s*(как )?(на|из) шаг[еа] \d+/gi,'');
const plainSent=(s,C)=>sentences(noref(s)).filter(x=>!/^Запись:|^Проверь себя|следующ\S* шаг|^Расч[её]т|^Проверка (расч|по нормали)/.test(x)&&!computed(x,C));
const dot=s=>s&&!/[.!?…]$/.test(s)?s+'.':s;
const low1=s=>s&&/^[А-ЯЁ][а-яё ]/.test(s)?s[0].toLowerCase()+s.slice(1):s;
const low=s=>String(s).toLowerCase().replace(/ё/g,'е');
/* укоротить по границе части предложения; не вышло целиком — не резать */
function clip(s,max){ if(s.length<=max) return s; for(const re of [/[.;](?=\s)/g,/:(?=\s)/g,/ — /g,/,(?=\s)/g]){ let at=-1, m; re.lastIndex=0; while((m=re.exec(s))){ if(m.index<=max&&m.index>=max*0.35) at=m.index; }
    if(at>0){ const head=s.slice(0,at).trim(); if(balanced(head)&&!/(—|,| и| а| по| на| в| с| от| до| к| из)$/.test(head)) return head; } } return s; }

const hows=s=>[].concat(s.x&&s.x.how||[]).map(flat).filter(Boolean);
/* короткое имя шага */
function name(C,j){ const s=C.q.steps[j], x=s.x||{}; let t=flat(C.site?s.title||s.t:x.goal||s.t);
  t=t.replace(/\s*\(\d+ из \d+\)/g,'');
  if(!C.site){ t=t.replace(/\s*\([^()]*\)/g,''); t=(sentences(t)[0]||t).replace(/[.!?]+$/,''); const head=t.split(/:\s| — /)[0]; if(head.length>=22) t=head; t=clip(t,80); }
  if(computed(t,C)) t=t.replace(/\s*[=≈]\s*[\d,]+\s*(мм|°)?/g,'').replace(/\s*[\d]+,\d+\s*(мм|°)?/g,'');
  return t.replace(/[.:;,]+$/,'').trim(); }

/* первое действие шага и проверка */
const ACT=/^(Провод|Провед|Стро|Перенос|Перенес|Отмеч|Отметь|Соедин|Из |Через |Измер|Откладыв|Отлож|Опуска|Опусти|Бер[её]м|Возьм|Сравни|Заключ|Вписыв|Обвод|Обведи|Став|Стира|Цирку|Лини|Подпиши|Найди|Находим|Вращ|Дугой|Засек|Каждую|Каждая|Впиши|Убери|Заштрих|Штрих)/;
function action(C,j){ const s=C.q.steps[j], x=s.x||{};
  const src=C.site?plainSent(s.t,C).concat(...hows(s).map(h=>plainSent(h,C))):[].concat(...hows(s).map(h=>plainSent(h,C)),plainSent(s.t,C));
  let a=(C.site&&src.find(t=>ACT.test(t)))||src[0]||plainSent(x.goal,C)[0]||name(C,j);
  const at=src.indexOf(a); if(at>0&&/^\S+ (их|его|ее|её)(?![а-яё])/i.test(a)&&(src[at-1]+' '+a).length<=230) a=src[at-1]+' '+a;
  return dot(clip(a,230).replace(/[.:;,]+$/,'')); }
function check(C,j){ const s=C.q.steps[j], x=s.x||{}; let c=flat(x.chk);
  if(!c){ const h=hows(s).find(t=>/^Проверь себя/.test(t)); c=h?h.replace(/^Проверь себя:\s*/,''):''; }
  const got=sentences(c).filter(t=>!computed(t,C)&&!/следующ\S* шаг|^Ошибся/.test(t)); return got.length?dot(clip(got[0],200).replace(/[.:;,]+$/,'')):''; }
const errOf=(C,j)=>{ const e=sentences((C.q.steps[j].x||{}).err).filter(t=>!computed(t,C))[0]; return e?dot(clip(e,170).replace(/[.:;,]+$/,'')):''; };

/* ── крупные этапы: соседние шаги одной темы вместе, всего от 3 до max ── */
const OPEN=/^(Идея|Совмещение|Возвращаем|Ось вращения|Новая ось|Разрез|Профильный|Вырез|Образующая через|Касательн|Фронталь|Линия «|Обводка|Размеры|Угол (плоскости|высоты|между)|Видимость)/;
const family=(C,j)=>{ const t=C.site?flat(C.q.steps[j].title):''; const m=/^(.{4,60}?):\s/.exec(t); return m?m[1]:(/^(Вырез [^\s(]+)/.exec(t)||[])[1]||null; };
function stages(C,from,to,max){ const n=to-from; let B=[];
  for(let j=from;j<to;j++){ const f=family(C,j), p=B[B.length-1]; if(n>max&&p&&f&&p.f===f) p.b=j; else B.push({a:j, b:j, f}); }
  const size=x=>x.b-x.a+1, open=x=>OPEN.test(flat(C.q.steps[x.a].title||''))?1:0;
  while(B.length>max){ let best=1, v=1e9; for(let i=1;i<B.length;i++){ const c=size(B[i-1])+size(B[i])+1.5*open(B[i])+(B[i-1].f&&B[i-1].f!==B[i].f?1:0); if(c<v){ v=c; best=i; } }
    const L=B[best-1], R=B[best]; B.splice(best-1,2,{a:L.a, b:R.b, f:L.f===R.f?L.f:null}); }
  while(B.length<Math.min(3,n)){ let i=0; B.forEach((x,z)=>{ if(size(x)>size(B[i])) i=z; }); const x=B[i], mid=x.a+Math.floor(size(x)/2); B.splice(i,1,{a:x.a, b:mid-1, f:x.f},{a:mid, b:x.b, f:x.f}); }
  return B; }
const span=x=>x.a===x.b?'ш'+(x.a+1):'ш'+(x.a+1)+'–'+(x.b+1);
function labels(C,B,budget){ const whole=x=>x.f||name(C,x.a), ends=x=>x.a===x.b||x.f&&C.q.steps.slice(x.a,x.b+1).every((_,i)=>family(C,x.a+i)===x.f)?whole(x):name(C,x.a)+' → '+low1(name(C,x.b));
  const join=f=>B.map(x=>span(x)+' — '+f(x)).join('; ');
  let out=join(ends); const short=x=>x.a===x.b||x.f?whole(x):clip(name(C,x.a),44)+' → '+low1(clip(name(C,x.b),44));
  for(const f of [short,whole,x=>clip(whole(x),60),x=>clip(whole(x),46),x=>clip(whole(x),34)]){ if(out.length<=budget) break; out=join(f); } return out; }

/* ── ответы по видам ── */
const topic=C=>{ try{ return C.T&&C.T.t?flat(C.T.t):''; }catch(e){ return ''; } };
function method(C){ if(!C.site) return null; try{ const p=require('../../../tutor/pack').pack(C.site.d); return p&&p.method||null; }catch(e){ return null; } }
/* главное правило задачи: запоминающаяся фраза первого шага; иначе причина первого шага (РК3) или идея метода ДЗ */
function rule(C){ const s=C.q.steps[0];
  if(C.site){ const mem=plainSent(s.t,C).find(t=>/^Запоминаем|прям\S+ уровня/.test(t)); if(mem) return mem.replace(/^Запоминаем:\s*/,'');
    const m=method(C), a=m&&plainSent(m.idea,C)[0]; return a||plainSent(s.x.goal,C)[0]||name(C,0); }
  return plainSent(s.x.why,C)[0]||plainSent(s.x.goal,C)[0]||name(C,0); }

/* «проще»: без обозначений */
const SUB={'₀':'0','₁':'1','₂':'2','₃':'3','₄':'4','₅':'5'};
function plain(s){ let t=flat(s).replace(/Запись:.*$/,'').replace(/\s*\([^()]*\)/g,'')
  .replace(/π\s?₁/g,'виде сверху').replace(/π\s?₂/g,'виде спереди').replace(/π\s?₃/g,'виде слева').replace(/π\s?[₄₅]/g,'новом виде')
  .replace(/([а-яё»])\s*∩\s*(?=[а-яё«])/g,'$1 и ').replace(/\s*⟂\s*/g,' под прямым углом к ').replace(/\s*∥\s*/g,' параллельно ').replace(/\s*∩\s*/g,' до пересечения с ').replace(/\s*≡\s*/g,' совпадает с ').replace(/\s*⇒\s*/g,', значит ').replace(/∠\s*/g,'угол ').replace(/\s*→\s*/g,', получаем ')
  .replace(/Δz/g,'разность высот').replace(/Δ[xy]/g,'разность расстояний')
  /* M′N′, A′D′D₀ → «MN на виде сверху»; вид называем один раз на предложение */
  .replace(/(?:[A-ZΣ][₀-₅]?[′″‴]*)+/g,m=>/[′″‴]/.test(m)?m.replace(/[′″‴]/g,'')+(/″/.test(m)?'\u0002':'\u0001'):m)
  .replace(/[₀-₅]/g,c=>SUB[c]).replace(/[′″‴]/g,'');
  t=t.split(/(?<=[.!?;]) /).map(x=>[['\u0001',' на виде сверху'],['\u0002',' на виде спереди']].reduce((v,[m,w])=>{ let seen=v.indexOf(w.trim())>=0; return v.replace(new RegExp(m,'g'),()=>{ if(seen) return ''; seen=true; return w; }); },x)).join(' ');
  return t.replace(/(равн(ый|ая|ое|ую|ой|ым)) разность/g,'$1 разности').replace(/\s+([,.;:])/g,'$1').replace(/\s+/g,' ').trim(); }
const GLOSS=[[/горизонтал(ь|и|ью|ей)(?![а-я])/i,'горизонталь','прямая уровня'],[/фронтал(ь|и|ью|ей)(?![а-я])/i,'фронталь','прямая уровня'],[/посредник/i,'посредник','посредник'],[/образующ/i,'образующая','образующая'],[/очерк/i,'очерк','очерк'],
  [/совмещени/i,'совмещение','совмещение'],[/натуральн/i,'натуральная величина','натуральная величина'],[/след(а|ом|у)? (плоскост|посредник|секущ)/i,'след плоскости','след плоскости'],[/параллел(ь|и|ью|ей)(?![а-яё])/i,'параллель','параллель'],[/линии связи|линией связи|линию связи|линия связи/i,'линия связи','линия связи']];
function gloss(text){ const T=require('./terms'); for(const [re,word,q] of GLOSS){ if(!re.test(text)) continue; const d=T.find(q);
    if(!d||!d.text) continue; const one=plain(sentences(d.text)[0]||d.text); if(one.length<=150&&one.length>15) return 'Слово «'+word+'» значит: '+dot(low1(one)); } return ''; }
const short=(s,max)=>dot(clip(plain(s),max).replace(/[.:;,]+$/,''));

const A={
  term(){ const d=require('./terms').find('нормаль'); return d&&d.text?'Нормаль — '+low1(sentences(d.text)[0]||d.text):null; },
  thanks(C,k,q){ return /без (тебя|твоей)|помог/.test(q)?'Рад, что помог. Но чертёж всё равно твоя работа — так и на защите держись. Будет затык — пиши.':'Пожалуйста! Будет затык на этом или следующем — пиши, разберём.'; },
  plan(C,k){ const n=C.q.steps.length, B=stages(C,0,n,n<=5?5:5), at=B.findIndex(x=>k>=x.a&&k<=x.b);
    const tail=' Ты сейчас на шаге '+(k+1)+' из '+n+(B.length>1?' — это этап '+(at+1):'')+'.';
    return 'По крупному, этапов '+B.length+': '+labels(C,B,450-tail.length-30)+'.'+tail; },
  done(C,k){ const n=C.q.steps.length;
    if(!k) return 'Пока ничего: ты на шаге 1 из '+n+' — «'+name(C,0)+'». С него всё и начинается.';
    const B=stages(C,0,k,4), tail=' Всё это — опора для шага '+(k+1)+': «'+name(C,k)+'».';
    return 'Позади: '+labels(C,B,450-tail.length-10)+'.'+tail; },
  result(C,k){ const nm=name(C,k), a=action(C,k), c=check(C,k), head='К концу шага '+(k+1)+' должно быть готово: '+dot(nm);
    const how=a&&a.indexOf(nm)<0?' Для этого: '+low1(a):'', chk=c?' Проверь себя: '+low1(c):' Проверь себя: всё, что названо в этом шаге, есть на листе на своих видах.';
    return head+((head+how+chk).length<=450?how:'')+chk; },
  start(C,k){ return 'Не бери весь шаг сразу. Первое действие на шаге '+(k+1)+': '+action(C,k)+' Сделай только это и посмотри, что вышло, — потом дальше.'; },
  key(C,k){ const r=dot(clip(rule(C),200).replace(/[.:;,]+$/,'')), e=errOf(C,k), c=check(C,k), head='Самое главное в задаче: '+low1(r);
    const tail=(e?' Частая ошибка на твоём шаге: '+e:'')+(c?' Проверь на шаге '+(k+1)+': '+low1(c):'')||' Проверь на шаге '+(k+1)+': сделано ли «'+name(C,k)+'».';
    if((head+tail).length<=450) return head+tail; return head+(e?' Частая ошибка: '+e:' Проверь: '+(c||name(C,k)+'.')); },
  defense(C,k){ const n=C.q.steps.length, mid=k>0?k:Math.floor(n/2), Q=[];
    if(!C.site){ try{ const t=C.T&&C.T.chk&&C.T.chk.q; const v=flat(typeof t==='function'?t(C.q):t); const bodies=(low(v).match(/конус|цилиндр|сфер|тор[ау]?(?![а-я])|пирамид|призм/g)||[]), cond=low(flat(C.q.cond)+' '+C.q.steps.map(s=>s.x.goal).join(' '));
        if(v&&v.length<150&&!computed(v,C)&&bodies.every(b=>cond.indexOf(b.slice(0,3))>=0)) Q.push(v); }catch(e){} }
    if(!Q.length) Q.push('Зачем нужен этап «'+clip(name(C,0),70)+'» и что без него не построить?');
    Q.push('Чем и на каком виде строится «'+clip(name(C,mid),70)+'»?');
    Q.push('Как ты проверишь, что этап «'+clip(name(C,mid===n-1?Math.max(0,n-2):n-1),70)+'» сделан без ошибки?');
    let out='Списка вопросов кафедры у меня нет, но я бы спросил так: '; Q.forEach((v,i)=>{ const add=(i+1)+') '+v+' '; if(i<2||(out+add).length<=450) out+=add; }); return out.trim(); },
  scope(C){ if(!C.site){ const t=topic(C); return 'Это задача из тренажёра РК3'+(t?', тема «'+t+'»':'')+'. Попадётся ли на контроле именно такая, не знаю и не обещаю — состав и варианты уточни у преподавателя.'; }
    const d=C.site.d, what=C.site.kind==='wb'?'задача из рабочей тетради':'твоё ДЗ №'+d.replace(/\D/g,'')+(/^ig/.test(d)?' по инженерной графике':'');
    return 'Это '+what+', а не задача из тренажёра РК3. Будет ли такое на РК или экзамене, не знаю и не обещаю — спроси преподавателя. Для РК3 на сайте есть отдельный тренажёр.'; },
  memo(C,k){ const s=C.q.steps[k], c=check(C,k), mem=plainSent(s.t,C).find(t=>/^Запоминаем/.test(t)), rec=C.site&&(/Запись:\s*(.{4,90}?)\s*$/.exec(flat(s.t))||[])[1];
    const one=mem?mem.replace(/^Запоминаем:\s*/,''):c||(rec&&!computed(rec,C)&&balanced(rec)?rec:'')||action(C,k);
    const e=errOf(C,k), head='Держи одну опору на шаг '+(k+1)+': '+low1(dot(clip(one,170).replace(/[.:;,]+$/,''))); return e&&(head+e).length<250?head+' Не делай так: '+e:head; },
  simple(C,k){ const nm=plain(name(C,k)), a=short(action(C,k),170), why=C.site?'':short(plainSent(C.q.steps[k].x.why,C)[0]||'',150);
    let out='Задача этого шага одна: '+dot(low1(nm))+' Руками делаешь вот что: '+low1(a);
    const g=gloss(nm+' '+a); if(g&&(out+' '+g).length<=420) out+=' '+g; else if(why.length>10&&(out+' Зачем: '+why).length<=420) out+=' Зачем: '+low1(why);
    return out; },
  simple2(C,k){ const c=check(C,k), a=short(action(C,k),150);
    const goal=c?'Зайдём с конца: шаг готов, когда выполняется вот что — '+dot(low1(short(c,180))):'Зайдём с другой стороны: сейчас нужно только одно — '+dot(low1(plain(name(C,k))));
    return goal+' Чтобы к этому прийти, начни с малого: '+low1(a)+' Одно действие — и стоп, потом смотри, что получилось.'; }
};

/* «а проще», «можно попроще» — без своих слов: просят переписать прошлый ответ, о чём бы он ни был */
const BARE=/^((а|ну|и|можно|давай|объясни|скажи|пожалуйста|плиз|чуть|как то|еще|раз|бы) )*(проще|попроще|человеческим языком|разжуй|слишком сложно)( (можно|пожалуйста|плиз|бы))*$/;
/* match(text, C, k, ctx) → {kind, text} | null */
function match(text,C,k,ctx){
  if(!C||!C.q||!C.q.steps||!C.q.steps[k]||!C.q.steps[k].x) return null;
  const q=norm(text), kind=kindOf(q,ctx&&ctx.last); if(!kind) return null;
  if(kind==='done'&&!k&&/(^| )мы( |$)/.test(q)) return null;   /* на первом шаге «что мы построили» — про то, что строим сейчас */
  const out=A[kind](C,k|0,q); if(!out) return null;
  return {kind, text:out.replace(/\s+/g,' ').replace(/\.\./g,'.').trim(), bare:BARE.test(q)}; }
module.exports={match, kindOf, norm, name, stages};
