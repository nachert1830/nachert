/* «Какой именно?»: какую плоскость / прямую / сферу брать, что за X, где тут X, от чего до чего, что с чем, откуда куда, который из двух.
   Здесь — разбор вопроса (вид и ПРЕДМЕТ) и проверка, что ответ про этот же предмет. Сами ответы — функции which в follow2.js (ДЗ 1, 2, 3, 5),
   follow3.js (РК3 и ДЗ 4) и follow4.js (графика); имена берутся из текста шага своего варианта. match(text, C, k, prevQ) → {id, text, ok} | null.
   Не уверен (нет предмета в таблице шага, другой предлог, просьба числа, своё утверждение) — молчим, остаётся прежний ответ. */
'use strict';
const HW=require('./hw');
const F2=require('./follow2'), F3=require('./follow3'), F4=require('./follow4');

/* чужое: число и готовое, сверка своего, «почему», вид линии и формы, оценки и сроки */
const SKIP=/сколько|получ|вышл|вышел|выйдет|выход|у меня|ответ|реши |за меня|(^| )дай |что такое|почему|зачем|отчего|для чего|верно|правильно|(^| )ли( |$)|формы?( |$)|цвет|толщин|линией|штрих|(^| )мм( |$)|градус|длин[аыу]( |$)|какой длин|величин|балл|оценк|вариант|гост|карандаш|результат|(^| )числ|координат|назови|напиши|чему равн|^(а )?(я )?(беру|взял\S*|провожу|провел\S*|соединил\S*|отложил\S*)( |$)/;

/* предмет вопроса — первое слово этого списка после вопросительного */
const HEADS=[
  ['mediator',/^посредник/],['plane',/^плоскост/],['horiz',/^горизонтал(ь|и|ей|ю)$/],['front',/^фронтал(ь|и|ей|ю)$/],['line',/^(прям(ая|ую|ой|ые|ых|ыми)|прямую|лини(я|ю|и|ей|ями)|линии)$/],
  ['circle',/^окружност/],['sphere',/^(сфер|шар)/],['katet',/^катет/],['hypo',/^гипотенуз/],['angle',/^(угол|угла|углы|углом|углу)$/],['radius',/^радиус/],['triangle',/^треугольник/],
  ['axis',/^(ось|оси|осью|осей)$/],['segment',/^отрез/],['parallel',/^параллел(ь|и|ью|ей)$/],['generator',/^образующ/],['tangent',/^касательн/],['perp',/^перпендикуляр/],['normal',/^нормал/],
  ['edge',/^(ребр|реб[её]р)/],['dist',/^расстоян/],['point',/^(точ(ка|ку|ки|ек|ке|кой|ками)|конец|вершин\S*|центр\S*)$/],['ray',/^луч/],['trace',/^след(ы|ом|а|у)?$/],['height',/^высот/],['depth',/^глубин/],['width',/^ширин/],
  ['size',/^размер/],['arc',/^дуг/],['delta',/^(дельт\S*|δ.*)$/],['sigma',/^(сигма|σ|сигму)$/],['mu',/^(мю|μ)$/],['gamma',/^(гамма|гамму|γ)$/],['beta',/^(бета|бету|β)$/],['rho',/^(ро|ρ.*)$/],
  ['letter',/^[a-z][0-9₀-₉]?$/]];
const headOf=w=>{ const x=HEADS.find(h=>h[1].test(w)); return x?x[0]:null; };
function head(words){ for(let i=0;i<words.length&&i<5;i++){ if(/^прям/.test(words[i])&&/^уго?л/.test(words[i+1]||'')) continue; const h=headOf(words[i]); if(h) return {h, w:words[i]}; } return null; }

const QW=/^(какой|какую|какая|какое|какие|каким|какими|каких|какому|котор\S+)$/, PREP=/^(на|с|со|в|во|от|из|по|через|к|ко|до|под|за|для|у|над|при|между)$/;
/* Кроме предмета в вопросе допустимы только слова «брать — проводить — строить» и служебные. Любое другое сказуемое или признак («остаётся на месте», «видна»,
   «равна») — вопрос о другом, молчим */
const PLAIN=/^(что|это|эт\S{0,3}|за|тут|здесь|теперь|сейчас|мне|нам|же|а|и|ну|так|вообще|именно|еще|сначала|самой|самую|самый|сама|я|мы|надо|нужн\S*|можно|следует|из|них|двух|тогда|вот|то|до|чего|чем|где|куда|откуда|между|с|аа|дает|будет|будем)$/;
const DOING=/^(брат|возьм|взят|бер|бери|провод|провед|провест|пров[ео]|стро|построи|черти|начерт|отклад|отлож|отмеч|отмет|став|постав|выбра|выбир|выбер|иска|ищ|наход|найт|измер|мер[ия]|сним|снят|перенос|перенест|перенес|соедин|опуск|опуст|восставл|реж|реза|засек|засеч|крут|верт|вра(щ|т)|вест|веду|вед|обвод|обвест|рисо|дела|туч|получают|нахо)/;
const ABOUT=/^(горизонтальн|фронтальн|профильн|секущ|вспомогательн|вертикальн|втор|перв|трет|нов|больш|мал|дальн|план|фасад|проекц|π|основан|посредник|цилиндр|конус|тор|сфер|пирамид|призм|грани|грань|высот|след|сечени|вид|чертеж|сторон|центр|радиус|катет|ширин|глубин|треугольник|деталь|поверхност|очерк|линия|линию|линии|связи|точк)/;
const plain=W=>W.every(w=>PLAIN.test(w)||PREP.test(w)||QW.test(w)||headOf(w)||DOING.test(w)||ABOUT.test(w)||/[0-9a-zπ₀-₉ρ]/.test(w)||w.length<=2);
/* parse(текст) → {q, form, h, w, prep} | null */
function parse(text){ const raw=String(text||''); if(raw.length>140) return null;
  const q=HW.norm(raw).replace(/ё/g,'е').replace(/^((?:а|и|ну) )?k (?=как|котор|чему)/,'$1к '); if(!q||SKIP.test(q)) return null; const W=q.split(' '); if(W.length>13||!plain(W)) return null;
  const out=(form,x,prep)=>({q, form, h:x?x.h:null, w:x?x.w:null, prep:prep||null});
  if(/от чего( и)? до чего|откуда и до куда|от куда до куда|между чем и чем/.test(q)) return out('range',head(W));
  if(/что с чем|(^| )с чем что|точк\S* соедин\S* с какой|какие (точки )?с какими/.test(q)) return out('connect',head(W));
  if(/откуда( и)? куда|куда( и)? откуда|что откуда|откуда что/.test(q)) return out('move',head(W));
  if(/(как(ая|ой|ую|ое|ие)|котор\S+) из (них|двух|этих)/.test(q)) return out('pair',head(W));
  const za=W.findIndex((x,i)=>x==='за'&&(W[i-1]==='что'||W[i-1]==='это'&&W[i-2]==='что'));
  if(za>0){ const x=head(W.slice(za+1)); return x?out('noun',x,PREP.test(W[za-2]||'')?W[za-2]:null):null; }
  const i=W.findIndex(x=>QW.test(x));
  if(i>=0){ const x=head(W.slice(i+1))||(i>0?head([W[i-1]]):null); return x?out('noun',x,PREP.test(W[i-1]||'')?W[i-1]:null):null; }
  const g=W.indexOf('где'); if(g>=0&&/(^| )(тут|здесь|эт\S{0,3})( |$)/.test(q)){ const rest=W.slice(g+1).filter(x=>!/^(тут|здесь|у|нас|эта|этот|эти|это|же|сама|сам)$/.test(x)), x=rest.length&&head(rest.slice(0,/^(отклад|брать|взять|провод|провест)/.test(rest[0])?3:1)); return x?out('noun',x,null):null; }
  const o=W.findIndex(x=>x==='откуда'); if(o>=0) return out('from',head(W.slice(o+1)),null);
  return null; }

/* Обозначения ответа должны уже быть на чертеже: шаги 0..k и условие. Следующий шаг не выдаём */
const strip=s=>String(s||'').replace(/<[^>]+>/g,'');
function known(C,k,t){ const seen=[strip(C.q.cond)].concat(C.q.steps.slice(0,k+1).map(s=>strip(s.title)+' '+strip(s.t)+' '+[].concat(Object.values(s.x||{})).map(v=>strip([].concat(v).join(' '))).join(' '))).join(' ');
  return (t.match(/R(min|max)|Σ|[γβμψρ]|[A-Z][₁₂₀₃₄₅]?/g)||[]).every(m=>seen.indexOf(m)>=0); }

const tableOf=(C,k)=>F3.keyOf(C)?F3.which(C,k):F4.keyOf(C)?F4.which(C,k):F2.which(C,k);
function match(text,C,k,prevQ){ if(!C||!C.q||!C.q.steps||!C.q.steps[k]) return null; const p=parse(text); if(!p) return null;
  if(p.form==='pair'&&!p.h&&prevQ){ const x=head(HW.norm(prevQ).split(' ')); if(x) p.h=x.h; }
  const T=tableOf(C,k); if(!T||!T.list) return null;
  for(const [cats,a,o0] of T.list){ const o=o0||{}; if(!a) continue;
    const forms=o.f||['noun']; if(forms.indexOf(p.form)<0) continue;
    if(p.form==='noun'||p.form==='from'){ if(!p.h||cats.split(' ').indexOf(p.h)<0) continue; }
    else if(p.h&&cats&&cats.split(' ').indexOf(p.h)<0) continue;
    if(o.pre?!(p.prep&&o.pre.test(p.prep)):p.prep&&!/^(у|для)$/.test(p.prep)) continue;
    if(o.need&&!o.need.test(p.q)||o.no&&o.no.test(p.q)) continue;
    if(!o.alt&&/(^| )(друг\S+|следующ\S+|прошл\S+|предыдущ\S+)( |$)|(^| )(потом|дальше)( |$)/.test(p.q)) continue;
    if(!known(C,k,a)) continue;
    /* «вторая», «самая большая» — ответ обязан быть про неё же */
    if(/(^| )втор(ая|ую|ой|ое)( |$)/.test(p.q)&&p.h!=='katet'&&p.h!=='axis'&&!/втор/i.test(a)) continue;
    if(/больш|максим/.test(p.q)&&/Rmin/.test(a)||/меньш|миним|маленьк/.test(p.q)&&/Rmax/.test(a)&&!/Rmin/.test(a)) continue;
    return {id:T.id+'.'+(p.h||p.form), text:a, ok:o.ok||null}; }
  return null; }
/* Слово есть в заголовке или тексте ТЕКУЩЕГО шага либо в условии — отвечать «такого понятия в курсе нет» нельзя. Глаголы и общие слова не в счёт */
const BLAND=/^(так|понят|термин|опред|брат|взят|выбр|выбир|пров[ео]|постро|нужн|надо|можн|шаг|задач|тут|здес|этот|эта|это|котор|чтоб|прост)/;
const ADJ=/(ая|яя|ую|юю|ый|ий|ой|ое|ее|ые|ие|ого|его|ому|ему)$/, PRON=/^(как|так|эт|котор|друг|нов|перв|втор|трет|сам|вс[яеё]|наш|ваш|мо[йяею]|тво|друг|следующ|прошл)/;
const TERM=/(ическ|инверсн|ональн|ентн|ивн)(ий|ый|ой|ая|ое|ие|ые|ую|ого|ей)$/;
function mentioned(C,k,x){ const st=C&&C.q&&C.q.steps&&C.q.steps[k]; if(!st) return [];
  const own=strip([st.title,st.t,C.q.cond].join(' ')).toLowerCase().replace(/ё/g,'е').split(/[^а-яa-z]+/);
  const stem=w=>w.length<=4?w:w.replace(/(ами|ями|ого|его|ому|ыми|ими|ую|юю|ая|яя|ое|ее|ые|ие|ый|ий|ой|ей|ых|их|ым|им|ом|ем|ах|ях|ов|ев|а|я|о|е|ы|и|у|ю|ь)$/,'');
  const has=w=>own.some(o=>o.indexOf(stem(w))===0&&o.length-stem(w).length<=3), W=String(x||'').toLowerCase().replace(/ё/g,'е').split(/[^а-я]+/).filter(Boolean);
  /* чужое прилагательное при знакомом слове («инверсная фронталь») — это уже другое, незнакомое понятие */
  if(W.some((w,i)=>!has(w)&&!PRON.test(w)&&(TERM.test(w)||ADJ.test(w)&&i+1<W.length&&has(W[i+1])))) return [];
  return W.filter(w=>w.length>=4&&!BLAND.test(w)&&has(w)).map(stem); }
/* вместо ложного отказа — фраза своего шага (иначе условия) с этим словом */
const sents=s=>strip(s).split(/(?<=[.!?])\s+(?=[«А-ЯЁA-ZΣΓΔ])/).map(x=>x.trim()).filter(x=>x&&x.length<=260);
function instead(C,k,q){ const own=mentioned(C,k,q); if(!own.length) return null; const st=C.q.steps[k], all=sents(st.t).concat(sents(C.q.cond));
  const s=all.find(x=>own.some(w=>x.toLowerCase().replace(/ё/g,'е').indexOf(w)>=0))||all[0]; return s?'Отдельного определения у меня нет. В этой задаче о нём сказано так. '+s:null; }
module.exports={match, parse, mentioned, instead};
