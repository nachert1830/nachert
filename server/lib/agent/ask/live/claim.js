/* Что студент сказал в ответ на проверку (для live/mistake.js): подтвердил её или заговорил о другом — и если о другом, то верно ли.
   judge(q, C, k, cur, T) → {v:'same'}                — короткое общее «да / норм / сошлось» или тот же предмет и то же отношение, что в проверке: можно хвалить;
                          {v:'true'}                — сказано о другом, и так и должно быть;
                          {v:'false', why, fix}     — так быть не должно;
                          {v:'none', rel}           — не знаем: не хвалим и не ругаем (rel — было ли в реплике отношение).
   q — реплика после norm() из mistake.js; cur — текущая проверка {say}; T — тексты шагов этой части задания до k включительно.
   Откуда факты: «X ⟂ Y», «X ∥ Y» из текстов шагов своего варианта; координаты точек условия и решения (coords.truth); нарисованные точки и отрезки РК3.
   Неверный вердикт хуже молчания: вердикт даём, только когда реплика разобрана целиком и факт не спорный. */
'use strict';
const CO=require('./coords');

const SUBS='₀₁₂₃₄₅₆₇₈₉';
const flat=s=>String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[₀-₉]/g,c=>SUBS.indexOf(c)).replace(/''|"/g,'″').replace(/'/g,'′');
const LAT={'а':'a','в':'b','с':'c','е':'e','к':'k','м':'m','о':'o','д':'d','х':'x'};

/* ═ предметы ═ {t: тип, n: имя, p: проекция ′ ″ ''}. Порядок правил важен: длинные обороты раньше коротких */
const PH=[
  [/вид\S* слева|профильн\S* вид\S*/,'view','left'], [/вид\S* сверху/,'view','top'], [/главн\S*( вид\S*)?|вид\S* спереди/,'view','front'],
  [/(нов\S* )?ось x(14|45)|(нов\S* )?x(14|45)/,'ax',m=>'x'+(/45/.test(m)?'45':'14')], [/ось x(?![0-9a-zа-я])|оси x(?![0-9a-zа-я])|ось икс\S*|оси икс\S*|икс(у|а|ом)?(?![а-я])|x(?![0-9a-z])/,'x','x'],
  [/нов\S* ос[ьи]/,'ax',''], [/горизонтал(ь|и|ью|ей)(?![а-я])( h(?![a-z]))?/,'line','h'], [/фронтал(ь|и|ью|ей)(?![а-я])( f(?![a-z]))?/,'line','f'],
  [/нормал(ь|и|ью|ей)(?![а-я])( n(?![a-z]))?/,'line','n'], [/касательн(ая|ой|ую)( t(?![a-z]))?/,'line','t'],
  [/прям(ая|ой|ую|ые) (1 ?2)(?![0-9])|(?<![0-9a-z])1 ?[′″]? ?2[′″]?(?![0-9a-z])/,'line','12'], [/прям(ая|ой|ую|ые) ([ab])(?![a-z0-9])[′″]?/,'line',m=>/b[′″]?$/.test(m)?'b':'a'],
  [/гипотенуз\S*/,'hyp',''], [/катет\S*/,'leg',''], [/отрез(ок|ки|ка|ков|ком|ками)(?![а-я])/,'seg',''], [/крив(ая|ой|ую|ые)(?![а-я])/,'curve',''], [/лини(я|и|ю|ей|ями)(?![а-я])(?! связ)/,'curve','line'],
  [/радиус\S*/,'rad',''], [/окружност\S*/,'circ',''], [/центр(?![а-я])|центр(а|ы|ом|у|е|ов|ами)(?![а-я])/,'center',''], [/вершин\S*/,'vert',''], [/очерк\S*/,'outline',''],
  [/сфер\S*|конус\S*|цилиндр\S*|(?<![а-я])тор(а|ы|ом|у)?(?![а-я])|призм\S*|пирамид\S*|шар(а|ы|ом|у)?(?![а-я])/,'solid',''], [/треугольник\S*|ромб\S*|квадрат\S*|фигур\S*/,'fig',''],
  [/перпендикуляр(а|у|ом|ы|ов)?(?![а-я])/,'line','n'], [/высот(а|ы|у|ой)(?![а-я])/,'hgt',''], [/точ(ка|ки|ку|ек|кой|кам|ками)(?![а-я])/,'pts',''], [/ос(ь|и|ью|ей|ями|ям|ях)(?![а-я])/,'ax',''],
  [/угол|угл(а|ом|ы|у)(?![а-я])/,'angle',''], [/проекц\S*|(?<![а-я])вид(а|ы|у|ом|е)?(?![а-я])|плоскост\S*|прям(ая|ую)(?![а-я])(?= (a|b|1|через|не |парал|перпен|совпа|прош|прох|идет|лежит))/,'other','']];
const ONE={h:'line', f:'line', n:'line', t:'line', g:'line'};
/* латинские имена и русские двойники («вс», «к1»): одна буква кириллицей — точка только после «и / на / с / точка», иначе это союз или предлог.
   Идём по словам: §i — уже узнанный оборот, имя — в предметы, прочее — в остаток */
function walk(s,named){ const w=s.trim().split(' ').filter(Boolean), O=[], rest=[]; for(let i=0;i<w.length;i++){ let x=w[i]; const ph=/^§(\d+)$/.exec(x); if(ph){ O.push(named[+ph[1]]); continue; }
    if(/^[а-я]{1,3}[0-9]?[′″]?$/.test(x)){ const body=x.replace(/[0-9′″]/g,''); if([...body].every(c=>LAT[c])&&(body.length>1&&!GEN.test(x)||/[0-9′″]/.test(x)||/^(и|на|с|точк\S*|от|до|через)$/.test(w[i-1]||''))) x=[...x].map(c=>LAT[c]||c).join(''); }
    if(/^[12][′″]?$/.test(x)&&(x[1]||i===0||/^§/.test(w[i-1])&&named[+w[i-1].slice(1)].t==='pts')){ O.push({t:'pt', n:x[0], p:x[1]||''}); }
    else if(/^([a-fkm-su][0-9]?[′″]?){1,4}$/.test(x)||/^[hfngtx][0-9]?[′″]?$/.test(x)){
      const parts=x.match(/[a-z][0-9]?[′″]?/g), p=/″/.test(x)?'″':/′/.test(x)?'′':'', nn=parts.map(z=>z.replace(/[′″]/g,''));
      if(parts.length===1){ const n=nn[0]; O.push(ONE[n]?{t:ONE[n], n, p}:{t:'pt', n, p}); }
      else if(parts.length===2) O.push({t:'line', n:nn.join(''), p, ends:nn});
      else nn.forEach(n=>O.push({t:'pt', n, p}));
    } else rest.push(w[i]); }
  return {O, rest}; }

/* ═ отношения ═ */
const REL=[
  ['link',/на одной (лини\S* связи?|вертикал\S*)|(строго )?(?<![а-я])(под|над)(?![а-я])( ней| ним)?|на лини\S* связи?/],
  ['coll',/на одной (прямой|линии)/], ['perp',/перпендикулярн\S*|под прям(ым|ой) угл\S*|прям(ой|ым) угл\S*|угол (\S+ )?прям(ой|ые)|(?<![а-я])прям(ой|ым)(?=$| да| ага| есть)|под 90( град\S*)?|90 градус\S*|⟂/],
  ['par',/параллельн\S*|вдоль|∥/], ['coin',/совпа\S*|(?<![а-я])(те|та|тот) же(?![а-я])|слил\S*|наложил\S*|в одн(у|ой) точк\S*|одна точка/],
  ['straight',/(получил\S*|вышл\S*|стал\S*) прям(ой|ая|ые|ыми)|прям(ой|ая|ые|ыми) (получил\S*|вышл\S*)|(?<![а-я])прям(ая|ой|ые)(?=$)/],
  ['through',/(проход\S*|прош(ел|ла|ли|ло)|ид[еу]т) (\S+ )?через|через/], ['longer',/длиннее|больше(?! не)/], ['shorter',/короче|меньше/],
  ['on',/(леж\S*|стои\S*|легл\S*|попал\S*) на( сам\S+)?|(?<![а-я])на(?= (сам\S+ )?([abhfn12][′″]?|прямой|ней|оси|окружности|горизонтали|фронтали)(?![a-zа-я0-9]))/],
  ['smooth',/плавн\S*|гладк\S*|излом\S*( нет)?/], ['eq',/равн(ы|а|о|ые|ая)(?![а-я])|одинаков\S*/], ['meet',/пересек\S*/], ['touch',/касает\S*|касают\S*/],
  ['level',/горизонтальн\S*|вертикальн\S*|(?<![а-я])ровн(ая|ые|ый|ой)/]];
/* общие слова ответа: они не называют предмета */
const GEN=/^(да|ага|угу|ну|а|и|вот|же|то|это|этот|эта|эти|все|тоже|так|там|тут|здесь|у|меня|мне|я|он|она|оно|они|их|ее|его|оба|обе|вроде|кажется|похоже|точно|совсем|вполне|норм\S*|ок|окей|хорошо|отлично|верно|правильно|порядок|порядке|в|на|с|из|по|к|месте|есть|такое|стоит|стоят|сошл\S*|сошел\S*|сход\S*|совпада\S*|провер\S*|перепровер\S*|посмотр\S*|смотрел\S*|сделал\S*|получил\S*|получа\S*|выш(ел|ла|ло|ли)|выход\S*|ровно|чисто|надо|должно|быть|как|уже|еще|теперь|проверке|строго|идет|идут|стал\S*|легл\S*|лежит|лежат|оказал\S*|саму|самой|самую|самом|двух|два|две|обеих|обоих|поверхност\S*|градус\S*|прямым|другой|другую|нее|ней|ним)$/;

/* разбор реплики: {objs, rel, neg, left — непонятые слова} */
function parse(q){ let s=(' '+flat(q).replace(/\?/g,' ')+' ').replace(/^ (точка )?([кдм]) (?=леж|стоит|попал|легл|совпа|на )/,(m,a,l)=>' '+(a||'')+LAT[l]+' '); let rel='', neg=false; const p=/на плане|на горизонтальн\S* проекц\S*|на п ?1|на π1/.test(s)?'′':/на фасаде|на фронтальн\S* проекц\S*|на п ?2|на π2/.test(s)?'″':'';
  s=s.replace(/на плане|на горизонтальн\S* проекц\S*|на п ?[12]|на π[12]|на фасаде|на фронтальн\S* проекц\S*/g,' ').replace(/\s+/g,' ');
  for(const [n,re] of REL){ const m=re.exec(s); if(!m) continue; rel=n; neg=/(^| )не( (на|строго|совсем))? $/.test(s.slice(0,m.index));
    s=(s.slice(0,m.index).replace(/(^| )не( (на|строго|совсем))? $/,' ')+' '+s.slice(m.index+m[0].length)).replace(/\s+/g,' '); break; }
  const named=[]; for(const [re,t,n] of PH) s=s.replace(new RegExp('(?<![а-яa-z0-9])(?:'+re.source+')','g'),m=>{ named.push({t, n:typeof n==='function'?n(m):n, p:/″/.test(m)?'″':/′/.test(m)?'′':''}); return ' §'+(named.length-1)+' '; });
  const {O:objs, rest}=walk(s,named); if(p) objs.forEach(o=>{ if(!o.p&&o.t!=='x'&&o.t!=='view') o.p=p; });
  const left=rest.filter(w=>!GEN.test(w)&&w!=='не'); if(rest.includes('не')&&!rel) neg=true;
  return {objs, rel, neg, left, p}; }

/* ═ факты из текстов шагов: «x₁₄ ⟂ h′», «h″ ∥ x», «t′ ⟂ S′T′» ═ */
const TOK="(?:[A-Za-z][₀-₉]*[′″]?(?:[A-Z][₀-₉]*[′″]?)?)(?:[α-ω])?";
function textFacts(T){ const out=[]; const re=new RegExp('('+TOK+') ?(⟂|∥) ?(?:оси )?('+TOK+')','g'); for(const m of String(T).replace(/<[^>]+>/g,' ').matchAll(re)) out.push({a:flat(m[1]), rel:m[2]==='⟂'?'perp':'par', b:flat(m[3])}); return out; }
const base=s=>s.replace(/[′″α-ω]/g,''), prOf=s=>/″/.test(s)?'″':/′/.test(s)?'′':'';
/* h и f одноимённы своим отрезкам AD, AE не считаются: берём только названное в тексте */
function fromText(T,X,Y,p){ const F=textFacts(T); for(let i=F.length-1;i>=0;i--){ const f=F[i], a=base(f.a), b=base(f.b), pf=prOf(f.a)||prOf(f.b);
    if(!(a===X&&b===Y||a===Y&&b===X)) continue; if(p&&pf&&pf!==p) continue; if(p&&!pf&&f.rel==='perp') continue;   /* «n ⟂ h» — в пространстве; на проекции прямой угол может исказиться */
    /* «нормаль параллельна x» без проекции: факт «n″ ∥ x» — только про фасад. Про h и f так и говорят («горизонталь параллельна x») */
    if(!p&&pf&&(X==='x'||Y==='x')&&!/^[hf]$/.test(X==='x'?Y:X)) continue; return f.rel; }
  return ''; }

/* ═ чертёж РК3: нарисованные точки и отрезки ═ */
const memo=new Map();
function drawing(C){ if(C.site) return null; const key=C.q.type+'|'+C.q.seed+'|'+(C.q.kind||''); let D=memo.get(key); if(D) return D; D={pt:new Map(), seg:new Map()};
  [].concat(C.q.given||[],...(C.q.steps||[]).map(s=>s.it||[])).forEach(x=>{ if(!x||!x.l) return; const l=flat(x.l); if(x.t==='pt'&&x.at&&!D.pt.has(l)) D.pt.set(l,x.at); if(x.t==='seg'&&x.a&&x.b&&!D.seg.has(l)) D.seg.set(l,[x.a,x.b]); });
  if(memo.size>100) memo.clear(); memo.set(key,D); return D; }
const sub=(a,b)=>a.map((v,i)=>v-b[i]), len=a=>Math.hypot(...a), dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross3=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
/* отрезок-предмет на проекции p → [a, b] */
function segOn(D,o,p){ if(o.t==='x') return [[0,0],[100,0]]; const at=n=>D.pt.get(n+p);
  if(o.ends){ const a=at(o.ends[0]), b=at(o.ends[1]); return a&&b?[a,b]:null; }
  if(o.n==='12'){ const a=at('1'), b=at('2'); return a&&b?[a,b]:null; }
  return o.t==='line'?D.seg.get(o.n+p)||null:null; }
/* угол между прямыми на чертеже: par — ясно параллельны и не сливаются, perp — ясно прямой, no — ясно ни то ни другое, same — одна прямая */
function lines(s,t){ const u=sub(s[1],s[0]), v=sub(t[1],t[0]), lu=len(u), lv=len(v); if(lu<8||lv<8) return ''; const sin=Math.abs(u[0]*v[1]-u[1]*v[0])/lu/lv, cos=Math.abs(dot(u,v))/lu/lv;
  if(sin<0.01){ const w=sub(t[0],s[0]); return Math.abs(u[0]*w[1]-u[1]*w[0])/lu<1.5?'same':'par'; } if(cos<0.01) return 'perp'; return sin>0.1&&cos>0.1?'no':''; }
const offLine=(P,s)=>{ const u=sub(s[1],s[0]), w=sub(P,s[0]); return Math.abs(u[0]*w[1]-u[1]*w[0])/len(u); };

/* 3D-координаты названной точки: условие, шаги, ответ (coords.truth) */
function xyz(C,n){ const T=CO.truth(C), N=n.toUpperCase().replace(/[0-9]/g,d=>SUBS[+d]), L=T.get(N); return L&&L.length===1?L[0]:null; }

const show=o=>o.t==='x'?'ось x':o.t==='ax'?'ось '+(o.n==='x45'?'x₄₅':'x₁₄'):o.n==='12'?'прямая 12':(o.ends?o.ends.join('').toUpperCase():o.t==='pt'?o.n.toUpperCase():o.n).replace(/[0-9]/g,d=>SUBS[+d])+(o.p||'');
const pair=(X,Y)=>show(X)+' и '+show(Y);

/* ═ правда ли это ═ → {ok:true|false, why, fix} | null. ok — так и должно быть (с учётом «не») */
function truth(P,C,T){ const R=P.rel; let O=P.objs.filter(o=>o.t!=='angle'&&o.t!=='other');
  /* «точка m» — это m, а не «точки»; «a» рядом с прямой при ∥ и ⟂ — прямая a, а не точка */
  if(O.some(o=>o.t==='pt')) O=O.filter(o=>o.t!=='pts');
  if(R==='par'||R==='perp'||R==='on'){ O=O.map((o,i)=>o.t==='pt'&&(o.n==='a'||o.n==='b')&&(R!=='on'||i>0)&&O.some(z=>z!==o&&z.t!=='pts')?{t:'line', n:o.n, p:o.p}:o); }
  /* «h″ и f′ параллельны x» — каждая отдельно */
  if((R==='par'||R==='perp')&&O.length>2&&O.some(o=>o.t==='x')){ const x=O.find(o=>o.t==='x'), each=O.filter(o=>o!==x).map(o=>truth(Object.assign({},P,{objs:[o,x]}),C,T)); return each.some(v=>!v)?each.find(v=>v&&!v.ok)||null:each.find(v=>!v.ok)||each[0]; }
  /* «h″ параллельна оси» — ось x, если речь не о новой плоскости */
  if((R==='par'||R==='perp')&&O.length===2){ const h=O.find(o=>o.t==='line'&&(o.n==='h'&&o.p!=='′'||o.n==='f'&&o.p!=='″')), i=O.findIndex(o=>o.t==='ax'&&!o.n); if(h&&i>=0&&(h.p||!/x₁₄/.test(T))) O[i]={t:'x', n:'x', p:''}; }
  /* «к1 и к2 лежат на ab» — каждая отдельно */
  if(R==='on'&&O.length>2&&O[O.length-1].t==='line'&&O.slice(0,-1).every(o=>o.t==='pt')){ const L=O[O.length-1], each=O.slice(0,-1).map(o=>truth(Object.assign({},P,{objs:[o,L]}),C,T)); return each.some(v=>!v)?null:each.find(v=>!v.ok)||each[0]; }
  const rkp=!C.site&&['perp','fig','apex','figx'].includes(C.q.type), D=drawing(C);
  const verdict=(is,why,fix)=>({ok:is!==P.neg, why, fix});
  const [X,Y]=O;
  /* виды графики не совпадают никогда */
  if(R==='coin'&&O.length===2&&X.t==='view'&&Y.t==='view'&&X.n!==Y.n) return verdict(false,'два вида — разные изображения, каждый стоит на своём месте, и совпасть они не могут.','Начерти этот вид отдельно и свяжи с соседним линиями связи.');
  if(R==='coin'&&O.length===1&&X.t==='hgt'&&C.site&&/^ig/.test(C.site.d)) return verdict(true,'высоты на главном виде и слева одни и те же.','Перенеси их по угольнику горизонтальными линиями связи.');
  if((R==='perp'||R==='par')&&O.length===2&&O.some(o=>o.t==='seg')&&O.some(o=>o.t==='ax'&&!o.n)&&!C.site&&(C.q.type==='csph'||C.q.type==='esph')) return verdict(R==='perp','сфера режет поверхность по окружности, и её отрезок стоит под прямым углом к оси этой поверхности.','Проведи отрезок заново по угольнику к своей оси.');
  /* отрезки сечений двух поверхностей на концентрических и эксцентрических сферах идут под разными углами */
  if(R==='coin'&&O.length>=1&&O.every(o=>o.t==='seg')&&!C.site&&(C.q.type==='csph'||C.q.type==='esph')) return verdict(false,'отрезки здесь не сливаются: каждый стоит под прямым углом к своей оси, а оси разные, поэтому отрезки пересекаются в точке.','Проведи каждый отрезок заново — под прямым углом к оси своей поверхности.');
  if(O.length===1&&X.t==='seg'&&R==='straight') return verdict(true,'отрезок всегда прямой.','Приложи линейку и проведи его заново.');
  if(X&&X.t==='hyp'&&(R==='longer'||R==='shorter')&&O.every((o,i)=>!i||['leg','other','pts','line','pt'].includes(o.t))) return verdict(R==='longer','гипотенуза всегда длиннее и катета, и проекции.','Перемерь второй катет — это разность координат с другого вида, под прямым углом — и проведи гипотенузу заново.');
  if(O.length===3&&R==='coll'&&O.every(o=>o.t==='pt')){ const A=O.map(o=>xyz(C,o.n)); if(O.every(o=>/4$/.test(o.n))&&C.site&&/одн(ой|у) прям/.test(T)) return verdict(true,'на новом виде вся плоскость основания превращается в одну прямую.','Проверь, что ось x₁₄ под прямым углом к h′, и отложи высоты заново.');
    if(A.some(a=>!a)) return null; const u=sub(A[1],A[0]), v=sub(A[2],A[0]), s=len(cross3(u,v))/len(u)/len(v);
    return s>0.1?verdict(false,'эти три точки — вершины фигуры, на одной прямой они не лежат: иначе треугольника не будет.','Проверь, от каких линий получена каждая из них, и построй неверную заново.'):s<0.005?verdict(true,'эти три точки и должны лежать на одной прямой.','Приложи линейку и перестрой ту, что сошла.'):null; }
  if(O.length===2&&O[0].t==='line'&&O[0].ends&&Y.t==='pt'&&R==='coll') return truth(Object.assign({},P,{objs:[...X.ends.map(n=>({t:'pt',n,p:X.p})),Y]}),C,T);
  /* «вс и а»: пара букв и точка */
  if(O.length!==2) return null;
  if(R==='coin'&&X.t==='pt'&&Y.t==='pt'&&X.n!==Y.n){ let same=null; const A=xyz(C,X.n), B=xyz(C,Y.n), p=X.p||Y.p;
    if(p){ if(D){ const a=D.pt.get(X.n+p), b=D.pt.get(Y.n+p); if(a&&b){ const d=len(sub(a,b)); same=d<1?true:d>10?false:null; } } }
    else if(A&&B){ const d=len(sub(A,B)); same=d<0.1?true:d>3?false:null; }
    return same==null?null:verdict(same,same?'по расчёту это одна и та же точка.':'точки '+show(X)+' и '+show(Y)+' разные и совпадать не должны.','Найди каждую заново от своих линий и перенеси по линии связи.'); }
  const isL=o=>o.t==='line'||o.t==='x'||o.t==='ax';
  if(isL(X)&&isL(Y)&&(R==='par'||R==='perp'||R==='coin'||R==='level')){
    const p=X.p||Y.p, nm=o=>{ if(o.t!=='ax') return o.n; if(o.n) return o.n; const m=textFacts(T).filter(f=>/^x(14|45)$/.test(f.a)).pop(); return m?m.a:''; };
    let a=nm(X), b=nm(Y); if(!a||!b||a===b) return null; if(X.t==='ax') X.n=a; if(Y.t==='ax') Y.n=b;
    const need=want=>verdict(R===want,'должно быть '+show(X)+(want==='perp'?' ⟂ ':' ∥ ')+show(Y).replace(/^ось/,'оси')+'.','Перепроведи это место по угольнику.');
    const ends=o=>o.ends?o.ends.join(''):'';
    /* x на чертеже: h″ и f′ идут вдоль неё, в речи «горизонталь параллельна x» — про h″ */
    const flatX=(u,v,w)=>(u==='x'&&((v==='h'&&(!w||w==='″'))||(v==='f'&&(!w||w==='′'))));
    if(flatX(a,b,(a==='x'?Y:X).p)||flatX(b,a,(b==='x'?X:Y).p)) return need('par');
    const L=['a','b'].find(z=>z===a||z===b), hf=['h','f'].find(z=>z===a||z===b);
    if(rkp&&L&&hf){ const q=hf==='h'?'′':'″'; if(!p||p===q) return need('perp'); }
    const said=fromText(T,a,b,p)||(ends(X)?fromText(T,ends(X),b,p):'')||(ends(Y)?fromText(T,a,ends(Y),p):'');
    if(said) return need(said);
    if(p&&X.ends&&Y.ends){ const E=[...X.ends,...Y.ends].map(n=>xyz(C,n)); if(E.every(Boolean)){ const Q=E.map(e=>p==='′'?[e[0],e[1]]:[e[0],e[2]]), g=lines([Q[0],Q[1]],[Q[2],Q[3]]); if(g==='perp'||g==='par') return need(g); if(g==='no') return R==='perp'?verdict(false,'на этой проекции прямой угол между '+pair(X,Y)+' искажён, он виден на другой.','Перенеси прямой угол туда, где одна из сторон в натуральную величину.'):R==='par'?verdict(false,pair(X,Y)+' здесь не параллельны.','Построй эту линию заново через свои точки.'):null; return null; } }
    if((a==='n'||b==='n')&&['h','f'].includes(a==='n'?b:a)&&/n′ ⟂ h′|n″ ⟂ f″|нормал\S* .{0,40}⟂|⟂ (н|n)ормал/.test(T)){ const w=(a==='n'?b:a)==='h'?'′':'″'; if(!p||p===w) return need('perp');
      if(R==='perp') return verdict(false,w==='′'?'на фасаде нормаль ведут под прямым углом к f″, а не к h″.':'на плане нормаль ведут под прямым углом к h′, а не к f′.','Приложи угольник к нужной линии уровня и проведи нормаль заново.'); }
    if(rkp&&(a==='12'&&b===C.q.ref||b==='12'&&a===C.q.ref)) return null;
    if(rkp&&L&&(a==='12'||b==='12')){ if(R==='par') return verdict(false,'прямая 12 должна пересечь прямую '+L+': в этой точке и берётся основание перпендикуляра.','Проверь точки 1 и 2 — каждая на своей линии уровня — и проведи прямую 12 заново.'); if(R==='coin'&&p) return verdict(p==='″',p==='″'?'на фасаде прямая 12 идёт по '+L+'″.':'на плане прямая 12 пересекает '+L+'′, а не идёт по ней.','Проверь точки 1 и 2 и проведи прямую заново.'); return null; }
    if(!D||R==='level') return null;
    const got=(p?[p]:['′','″']).map(w=>{ const s=segOn(D,X,w), t=segOn(D,Y,w); return s&&t?lines(s,t):null; }).filter(g=>g!=null);
    if(!got.length||got.includes('')||!p&&got.length<2) return null;
    const hit=g=>R==='par'?g==='par':R==='perp'?g==='perp':g==='same', miss=got.every(g=>!hit(g));
    if(got.every(hit)) return verdict(true,'на чертеже это так.','Перепроведи по угольнику.');
    return miss?verdict(false,R==='par'?pair(X,Y)+' здесь не параллельны.':R==='perp'?pair(X,Y)+' здесь не под прямым углом.':pair(X,Y)+' сливаться не должны.','Построй эту линию заново через свои точки.'):null; }
  /* точка и линия */
  if((R==='on'||R==='link')&&X.t==='pt'){
    if(R==='link'&&Y.t==='pt'&&X.n===Y.n&&X.p&&Y.p&&X.p!==Y.p) return verdict(true,'две проекции одной точки стоят на одной линии связи.','Проведи линию связи заново.');
    if(R!=='on') return null; const n=Y.t==='pt'?'':Y.n; if(!n||Y.t==='x'||Y.t==='ax') return null;
    if(rkp&&/^[12]$/.test(X.n)&&(n==='h'||n==='f')) return verdict((X.n==='1')===(n==='h'),'точка 1 берётся на горизонтали h, точка 2 — на фронтали f.','Перенеси точки 1 и 2 линиями связи, каждую на свою линию.');
    const ws=(X.p||Y.p)?[X.p||Y.p]:['′','″'];
    if(D){ const d=ws.map(w=>{ const a=D.pt.get(X.n+w), s=segOn(D,Y,w); return a&&s?offLine(a,s):null; }).filter(v=>v!=null); if(d.length){ if(d.every(v=>v<1)) return verdict(true,'так и есть по построению.','Перенеси точку по линии связи.'); if(d.some(v=>v>10)) return verdict(false,'точка '+show(X)+' на этой линии лежать не должна.','Проверь, от какой линии она получается, и построй её заново.'); return null; } }
    if(Y.ends){ const A=xyz(C,X.n), B=xyz(C,Y.ends[0]), E=xyz(C,Y.ends[1]); if(A&&B&&E){ const u=sub(E,B), s=len(cross3(u,sub(A,B)))/len(u); return s<0.2?verdict(true,'так и есть по построению.','Перенеси точку по линии связи.'):s>3?verdict(false,'точка '+show(X)+' на этой прямой лежать не должна.','Проверь, от какой линии она получается.'):null; } } }
  if(R==='through'&&X.n==='n'&&Y.t==='center'&&!C.site&&C.q.type==='tsph') return verdict(true,'нормаль к сфере идёт через её центр.','Проведи нормаль заново через проекции центра и точки касания.');
  return null; }

/* ═ тот же ли это предмет и отношение, что в проверке ═ */
const FAMILY={x:['x'], ax:['ax','x'], line:['line'], seg:['seg','line'], curve:['curve','line'], pt:['pt','pts'], pts:['pts','pt']};
function sameAs(P,say){ const s=parse(String(say).replace(/[^A-Za-zА-Яа-яЁё0-9₀-₉′″'⟂∥ ]+/g,' ')), has=flat(say);
  const rels=new Set(); for(const [n,re] of REL) if(re.test(has)) rels.add(n); if(/катетом на ось|вдоль/.test(has)) rels.add('par'); if(/под прям/.test(has)) rels.add('perp'); if(rels.has('coin')) rels.add('eq'); if(rels.has('link')||/лежать|должна лежать/.test(has)) rels.add('on');
  if(P.rel&&!(rels.has(P.rel)||P.rel==='level'&&rels.has('par'))){ const clash=P.objs.filter(o=>o.t!=='angle').length||['par','perp','coin'].some(r=>rels.has(r)); if(clash) return false; }
  if(P.neg) return false;
  return P.objs.every(o=>{ if(o.t==='angle') return /уг(ол|л)/.test(has); if(o.t==='pt'&&/^[a-z]/.test(o.n)) return s.objs.some(x=>x.t==='pt'&&x.n===o.n||x.ends&&x.ends.includes(o.n))||has.indexOf(o.n+'′')>=0||has.indexOf(o.n+'″')>=0;
    if(o.t==='line') return s.objs.some(x=>x.t==='line'&&x.n===o.n&&(!o.p||!x.p||x.p===o.p||has.indexOf(o.n+o.p)>=0))||o.n==='n'&&/(перпендикуляр|нормал)/.test(has);
    return s.objs.some(x=>(FAMILY[o.t]||[o.t]).includes(x.t)); }); }

function judge(q,C,k,cur,T){ const two=/^(.*(?:^| )на (?:сам\S+ )?[hfab]\S*) (?:а |и )?(\S.* на (?:сам\S+ )?[hfab]\S*)$/.exec(q);
  if(two){ const A=judge(two[1],C,k,cur,T), B=judge(two[2],C,k,cur,T); return [A,B].find(v=>v.v==='false')||(A.v==='none'?A:B); }   /* «1 на h, а 2 на f» — две мысли */
  const P=parse(q), things=P.objs.filter(o=>o.t!=='angle'), none={v:'none', rel:!!P.rel, P};
  if(P.left.length&&!(cur&&cur.obj&&!P.rel&&P.left.every(w=>cur.obj.test(w)))){ /* непонятые слова: хвалить можно, только если они из самой проверки */
    const has=cur?flat(cur.say):''; if(!P.left.every(w=>w.length>3&&has.indexOf(w.slice(0,Math.max(4,w.length-2)))>=0)) return none; }
  const t=things.length?truth(P,C,T):null;
  /* «высоты норм» без всякого отношения, и это слова самой проверки — тот же предмет */
  if(!t&&!P.rel&&!P.neg&&cur&&cur.obj&&things.length){ const words=flat(q).split(' ').filter(w=>w&&!GEN.test(w)); if(words.length&&words.every(w=>cur.obj.test(w)||cur.obj.test(' '+w))) return {v:'same', P}; }
  if(t&&!t.ok) return {v:'false', why:t.why, fix:t.fix, P};
  if(cur&&sameAs(P,cur.say)) return {v:'same', P};
  return t?{v:'true', P}:Object.assign(none,{named:things.length>0}); }

module.exports={judge, parse, textFacts};
