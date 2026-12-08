/* ═══ Метка приёма у шага подготовки к ДЗ (08.12; docs/lab/BETS-SPEC.md §3а) — одинаково в браузере (self.PRIYOM) и в Node ═══
   Приём — тип построения, который шаг учит (горизонталь плоскости, линия связи, вращение…). Нужен для тест-проб e16 «Угадай шаг» /
   «Объясни шаг»: когда студент позже встречает шаг ТОГО ЖЕ приёма в другом навыке или ДЗ, его спрашивают «Что здесь строим?».
   Своей метки у шагов в PREP нет, поэтому она выводится из подписи шага по правилам RULES — первое совпадение сверху вниз.
   Нет совпадения — приём «свой у шага» (s:<навык>:<k>): такой шаг в пробы не идёт (переноса не бывает).
   PRIYOM.label(cap, topic, k, skill) → 'hf' | 'igcut' | … | 's:topic:k' (topic с ig… — правила инжи, skill — название навыка);  PRIYOM.options(cap, pool, seed) → {o:[3 подписи], c:индекс верной} | null. */
(function(){ 'use strict';
const RULES=[
  ['vid',   'Видимость',                        /видим|видна|видно|кто ближе к глазу/i],
  ['konk',  'Конкурирующие точки',               /проецирующем луче|проекции совпали/i],
  ['zam',   'Замена плоскостей проекций',        /x₁|x₂|новая ось|замен|‴/i],
  ['perp',  'Перпендикуляр к плоскости',         /нормал|n′ ⟂|n″ ⟂|перпендикуляр к плоскост/i],
  ['pu',    'Проекция прямого угла',             /прямой угол/i],
  ['vrash', 'Вращение вокруг оси',               /траектори|вращени|^ось —|ось вращ|радиус\S* — натур|радиусом в натур|неподвижн|точк[аи] [A-Z]₀|[A-Z]₀[A-Z]₀|[A-Z] [A-Z]₀ [A-Z]/],
  ['nv',    'Натуральная величина треугольником', /катет|Δz|гипотенуз|прямоугольн\S* треугольник/i],
  ['sph',   'Сферы-посредники',                  /сфер/i],
  ['par',   'Параллель поверхности',             /параллел(ь|и)(?![а-яё])|окружност/i],
  ['pos',   'Плоскость-посредник',               /заключаем|посредник|γ ⟂|горизонтальную плоскость|сечение уже есть/i],
  ['hf',    'Горизонталь и фронталь плоскости',  /горизонтал|фронтал|h″ ∥ x|f′ ∥ x/i],
  ['sled',  'Следы',                             /встречает ось x|на следе|след плоскости/i],
  ['svz',   'Линия связи',                       /лини[ия] связи|линиям связи/i]];
/* инжа (подготовка к ДЗ ig2–ig6, 08.12): навыки ИГ в prep/plans.js — задачи тетради (#/ig/wb/N, #/ig/points); приём — по подписи шага,
   а нет совпадения — по названию навыка (skill). Порядок важен: «половина вида и половина разреза» раньше «разреза» */
const RULES_IG=[
  ['ighalf', 'Половина вида и половина разреза', /половин\S* вида|половин\S* разреза/i],
  ['igsec',  'Сечение',                          /сечени/i],
  ['igcut',  'Разрез',                           /разрез/i],
  ['igcutout','Вырез и отверстие в теле',        /вырез|отверсти|призм/i],
  ['igpt',   'Проекции точки на видах',          /проекци\S* точк|перенести точку|точк\S* выреза|недостающ/i],
  ['igview', 'Построение видов',                 /вид слева|три вида|виды|вид сверху|главн\S* вид/i]];
const NAME=Object.fromEntries(RULES.concat(RULES_IG).map(r=>[r[0],r[1]]));
const isIgTopic=t=>/^ig/.test(String(t||''));
function label(cap,topic,k,skill){ const s=String(cap||'');
  if(isIgTopic(topic)){ for(const r of RULES_IG) if(r[2].test(s)) return r[0]; for(const r of RULES_IG) if(r[2].test(String(skill||''))) return r[0]; return 's:'+String(topic||'')+':'+(k|0); }
  for(const r of RULES) if(r[2].test(s)) return r[0]; return 's:'+String(topic||'')+':'+(k|0); }
const own=sk=>/^s:/.test(String(sk||''));
/* три варианта ответа «Что здесь строим?»: верный — подпись этого шага; два других — подписи шагов ДРУГИХ приёмов из pool
   (pool — [{cap, sk}]); выбор и порядок — детерминированно по seed (одинаково у студента при повторе). Не собрать — null */
function hash(s){ let h=0x811c9dc5; s=String(s); for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,0x01000193)>>>0; } return h>>>0; }
const brief=s=>String(s||'').split(/(?<=[.!?])\s/)[0].trim();
function options(cap,sk,pool,seed){ const right=brief(cap); if(!right) return null; const seen=new Set([right]), alt=[];
  (pool||[]).map(x=>({c:brief(x.cap),sk:x.sk})).filter(x=>x.c&&x.sk!==sk).sort((a,b)=>hash(seed+'|'+a.c)-hash(seed+'|'+b.c))
    .forEach(x=>{ if(alt.length<2&&!seen.has(x.c)&&!alt.some(y=>y.sk===x.sk)){ seen.add(x.c); alt.push(x); } });
  if(alt.length<2) return null; const o=[right,alt[0].c,alt[1].c], c=hash(seed+'|pos')%3; [o[0],o[c]]=[o[c],o[0]]; return {o,c}; }
const M={RULES,RULES_IG,NAME,label,own,options,brief};
if(typeof module!=='undefined'&&module.exports) module.exports=M; else self.PRIYOM=M;
})();
