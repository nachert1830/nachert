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
/* parse(текст) → {q, form, h, w, prep} | null */
function parse(text){ const raw=String(text||''); if(raw.length>140) return null;
  const q=HW.norm(raw).replace(/ё/g,'е'); if(!q||SKIP.test(q)) return null; const W=q.split(' '); if(W.length>13) return null;
  const out=(form,x,prep)=>({q, form, h:x?x.h:null, w:x?x.w:null, prep:prep||null});
  if(/от чего( и)? до чего|откуда и до куда|от куда до куда|между чем и чем/.test(q)) return out('range',head(W));
  if(/что с чем|(^| )с чем что|точк\S* соедин\S* с какой/.test(q)) return out('connect',head(W));
  if(/откуда( и)? куда|куда( и)? откуда|что откуда|откуда что/.test(q)) return out('move',head(W));
  if(/(как(ая|ой|ую|ое|ие)|котор\S+) из (них|двух|этих)/.test(q)) return out('pair',head(W));
  const za=W.findIndex((x,i)=>x==='за'&&(W[i-1]==='что'||W[i-1]==='это'&&W[i-2]==='что'));
  if(za>0){ const x=head(W.slice(za+1)); return x?out('noun',x,PREP.test(W[za-2]||'')?W[za-2]:null):null; }
  const i=W.findIndex(x=>QW.test(x));
  if(i>=0){ const x=head(W.slice(i+1))||(i>0?head([W[i-1]]):null); return x?out('noun',x,PREP.test(W[i-1]||'')?W[i-1]:null):null; }
  const g=W.indexOf('где'); if(g>=0){ const rest=W.slice(g+1).filter(x=>!/^(тут|здесь|у|нас|эта|этот|эти|это|же|сама|сам)$/.test(x)), x=rest.length&&head(rest.slice(0,/^(отклад|брать|взять|провод|провест)/.test(rest[0])?3:1)); return x?out('noun',x,null):null; }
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
    if(p.prep&&!(o.pre&&o.pre.test(p.prep))) continue;
    if(o.need&&!o.need.test(p.q)||o.no&&o.no.test(p.q)) continue;
    if(!o.alt&&/(^| )(друг\S+|следующ\S+|прошл\S+|предыдущ\S+)( |$)|(^| )(потом|дальше)( |$)/.test(p.q)) continue;
    if(!known(C,k,a)) continue;
    return {id:T.id+'.'+(p.h||p.form), text:a, ok:o.ok||null}; }
  return null; }
module.exports={match, parse};
