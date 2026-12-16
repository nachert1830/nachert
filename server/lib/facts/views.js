/* Страж фактов о проекциях линий уровня (16.12): модель путает виды — «горизонталь лежит горизонтально на виде сверху».
   Факты курса: горизонталь h ∥ П1 — её фронтальная проекция h″ ∥ оси x (на виде спереди — горизонтальна), на П1 — натуральная величина;
   фронталь f ∥ П2 — горизонтальная проекция f′ ∥ оси x (на виде сверху — горизонтальна), на П2 — натуральная величина.
   fix(текст) → текст, где фраза с перепутанными видами заменена верной; check(фраза) → null | {line, want} */
'use strict';
const LINE=[['h',/горизонтал(ь|и|ью|ей|я)(?![а-яё])/i],['f',/фронтал(ь|и|ью|ей|я)(?![а-яё])/i]];
const TOP=/вид(е|у|ом)? сверху|горизонтальн(ой|ая|ую) проекци|(?<![а-яё])п\s?1(?!\d)|π\s?₁|π1|h′|f′|плоскост(и|ь) п1/i;
const FRONT=/вид(е|у|ом)? спереди|фронтальн(ой|ая|ую) проекци|(?<![а-яё])п\s?2(?!\d)|π\s?₂|π2|h″|f″|плоскост(и|ь) п2/i;
/* «горизонтальна на виде», «параллельна оси x», «лежит горизонтально» — проекция ∥ x; «натуральная величина» — без искажения */
const PAR=/(параллельн\S* (оси )?(x|х|ох|ox)|∥ ?(оси )?(x|х)|горизонтальн(а|о|ая)(?![а-яё])|«?лежит»? горизонтально|идёт горизонтально)/i;
const NAT=/натуральн\S* (величин|длин)|без искажени|в истинную величину|истинн\S* величин/i;
const WANT={h:{par:'front',nat:'top'}, f:{par:'top',nat:'front'}};
const RIGHT={h:'Горизонталь параллельна П1: на виде спереди (фронтальная проекция h″) она идёт параллельно оси x, а на виде сверху видна в натуральную величину.',
  f:'Фронталь параллельна П2: на виде сверху (горизонтальная проекция f′) она идёт параллельно оси x, а на виде спереди видна в натуральную величину.'};
const clauses=s=>String(s).split(/,\s*(?=а |но |тогда как |в то время как )|;\s*|\s+—\s+(?=а |но )/i);
function lineOf(c){ const L=LINE.filter(([,rx])=>rx.test(c)); return L.length===1?L[0][0]:null; }
function viewOf(c){ const t=TOP.test(c), f=FRONT.test(c); return t&&!f?'top':f&&!t?'front':null; }
/* проверка одной фразы: предикат (par/nat) наследуется от предыдущей части («…, а фронталь — на виде спереди») */
function check(s){ let pred=null; for(const c of clauses(s)){ const ln=lineOf(c), vw=viewOf(c), p=NAT.test(c)?'nat':PAR.test(c.replace(LINE[0][1],''))?'par':null; if(p) pred=p;
    if(!ln||!vw||!pred) continue;
    /* «горизонтальна на горизонтальной проекции» — ловим только явный предикат в той же части или унаследованный */
    if(WANT[ln][pred]!==vw) return {line:ln, want:WANT[ln][pred], got:vw, pred}; }
  return null; }
const sents=t=>String(t||'').match(/[^.!?\n]+[.!?]*\s*|\n+/g)||[];

/* «ЕЁ» БЕЗ НАЗВАНИЯ (16.12): фильтр честности вырезал фразу с подлежащим — осталось «её фронтальная проекция h″ …». Если в фразе «её/ее + слово» (или «Она/Он» в начале),
   а названия линии нет ни в самой фразе, ни в оставшемся тексте до неё (prev), — подставляем объект: по меткам h′/h″ → «у горизонтали», f′/f″ → «у фронтали»;
   меток нет — объект из выпавшей фразы (dropped), если он однозначен. Названия в фразе/в предыдущем тексте есть — не трогаем. */
const NOUN={h:['горизонталь','горизонтали'],f:['фронталь','фронтали']};
const MARK={h:/h\s?[′″'"]/i,f:/f\s?[′″'"]/i};
const PRON_G=/(^|[\s,;:—(«])([Ее]ё|[Ее]е)(?=\s+[а-яё])/, PRON_N=/^(\s*)(Она|Он)(?=\s)/;
function objOf(s,dropped){ const h=MARK.h.test(s), f=MARK.f.test(s); if(h!==f) return h?'h':'f'; if(h&&f) return null; return dropped?lineOf(String(dropped)):null; }
function named(s,prev,dropped){ if(!PRON_G.test(s)&&!PRON_N.test(s)) return s;
  const o=objOf(s,dropped); if(!o) return s; const rx=LINE.find(x=>x[0]===o)[1];
  if(rx.test(s)||rx.test(String(prev||'').slice(-300))) return s;
  if(PRON_N.test(s)) return s.replace(PRON_N,(m,sp)=>sp+NOUN[o][0].replace(/^./,c=>c.toUpperCase()));
  return s.replace(PRON_G,(m,pre,pr)=>{ const cap=/^[ЕЁ]/.test(pr)&&(pre===''||/^\s*$/.test(pre)); return pre+(cap?'У ':'у ')+NOUN[o][1]; }); }

function fix(text,prev,dropped){ if(!text) return text; if(!/горизонтал|фронтал/i.test(text)&&!/[hf]\s?[′″]/i.test(text)&&!(dropped&&/[Ее]ё?е?\s|(^|\s)(Она|Он)\s/.test(text))) return text; let used={}, out='';
  for(const s0 of sents(text)){ const s=named(s0,String(prev||'')+out,dropped), bad=check(s); if(!bad){ out+=s; continue; }
    const r=RIGHT[bad.line]; if(!used[bad.line]&&out.indexOf(r)<0){ out+=r+(/\s$/.test(s)?s.match(/\s*$/)[0]:' '); used[bad.line]=1; } }
  return out.replace(/\s+$/,'')===''?text:out.replace(/[ \t]+$/,''); }
module.exports={check, fix, named, RIGHT, FACTS:'Линии уровня: горизонталь h ∥ П1 — на виде спереди её проекция h″ ∥ оси x, на виде сверху h′ — натуральная величина; фронталь f ∥ П2 — на виде сверху f′ ∥ оси x, на виде спереди f″ — натуральная величина. Не путай виды.'};
