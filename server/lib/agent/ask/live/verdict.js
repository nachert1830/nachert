/* «Да / нет» после живой модели выносит код. Модель только переводит реплику в разобранное утверждение claim {subject, object, property, projection, quantity, negated}
   из закрытых списков и называет номера фактов; правду держим здесь:
     ① claim → те же проверки, что у правил (acts.reply: claims3, qa, правила РК3; check.relation), каноническими фразами по полям, а не словами студента;
     ② код молчит → «да / нет» только если названный моделью факт совпал по предмету, свойству и проекции и модель сказала то же;
     ③ иначе вердикта нет: факт по существу и как проверить на своём чертеже.
   Перевод модели сверяется со словами студента: названы другая проекция, тело, форма, отрицание или «все / только» — вердикта нет. Моделей здесь нет. */
'use strict';
const F=require('./facts'), MEAN=require('./mean'), ACTS=require('./acts'), K=require('./check'), M=require('../sw/middle'), RK=require('./rk3'), CL=require('./claims3');

/* предметы — идентификаторы mean.js и как их назвать правилам */
const SUBJ={h:'горизонталь h', f:'фронталь f', n:'нормаль n', mu:'мю', beta:'бета', alpha:'альфа', gamma:'гамма', sigma:'сигма', posr:'посредник', plane:'плоскость', line:'прямая', point:'точка', leg:'катет', hyp:'гипотенуза', tri:'треугольник',
  opening:'раствор', radius:'радиус', center:'центр', ecc:'эксцентриситет', top:'верхнее основание', sphere:'сфера', hemi:'полусфера', polutor:'полутор', halfcyl:'полуцилиндр', cone:'конус', cyl:'цилиндр', torus:'тор', prism:'призма', flare:'раструб', cube:'куб', pyramid:'пирамида',
  support:'опорные точки', mid:'промежуточные точки', outline:'очерк', axis:'ось', tang:'касательная', gen:'образующая', trace:'след', parallel:'параллель', cut:'сечение', curve:'линия пересечения', dash:'штриховая', edge:'ребро', side:'сторона', angle:'угол', inside:'внутри'};
const BODY=['sphere','hemi','polutor','halfcyl','cone','cyl','torus','prism','flare','cube','pyramid'], GROUPS=[BODY, ['h','f','n','mu'], ['beta','alpha','gamma','sigma']];
const PR={'π₁':'на плане', 'π₂':'на фасаде'}, at=p=>p?PR[p]+' ':'';

/* свойства: say — фраза для правил; cue — как это сказано в факте; anti — слова студента, при которых перевод явно не о том */
const CIRC=/(^| )(круг\S*|кружк\S*|кружоч\S*|окружност\S*|кольц\S*)/, SEG=/(^| )(отрез\S*|прямой|прямая|прямую|прямыми|прямые|палоч\S*|черточ\S*|полоск\S*)( |$)/, ELL=/эллипс|(^| )овал/, TRI=/треугольник/;
const shape=(word,cue,others)=>({say:(s,p)=>`${at(p)}${s} режется: ${word}`, cue, anti:others, proj:true, shape:true});
const any=(...re)=>new RegExp(re.map(r=>r.source).join('|'));
const through=(word,cue,anti)=>({say:()=>`нормаль проходит ${word}`, cue, anti, subj:['n']});
const P=(say,cue,anti,x)=>Object.assign({say:()=>say, cue, anti},x);
const PROPS={
  circle:shape('окружность',CIRC,any(SEG,ELL,TRI)), segment:shape('отрезок',SEG,any(CIRC,ELL,TRI)), ellipse:shape('эллипс',ELL,any(CIRC,SEG,TRI)), triangle:shape('треугольник',TRI,any(CIRC,SEG,ELL)),
  through_center:through('через центр O',/через центр(?! основания)|по радиусу/,/вершин|основани|(^| )(ос[ьи]|осью)( |$)|мимо|касательн/),
  through_vertex:through('через вершину',/через вершину/,/центр|радиус|основани/), through_axis:through('через ось',/через ось/,/вершин|центр|радиус/),
  through_radius:through('по радиусу',/по радиусу/,/вершин|основани|касательн|мимо/), through_base_center:through('через центр основания',/через центр основания/,/вершин|радиус/),
  horizontal_planes:P('режем горизонтальными плоскостями',/горизонтальн\S* плоскост|плоскост\S* уровня/,/фронтальн|проецирующ|наклонн/),
  frontal_planes:P('режем фронтальными плоскостями',/фронтальн\S* плоскост/,/горизонтальн|уровня|проецирующ|наклонн/),
  one_center:P('у всех сфер один общий центр',/центр\S*[^.]*(один|общий)|(один|общий)[^.]*центр/,/свой|свои|разн|кажд|переменн/,{subj:['sphere','center']}),
  own_center:P('у каждой сферы свой центр',/свой|переменный центр/,/(^| )(один|одна|общ\S*|одинаков\S*)( |$)/,{subj:['sphere','center']}),
  smooth:P('соединяем точки плавной кривой по лекалу',/плавн|лекал/,/ломан|линейк|отрезк|прямыми|дуг|циркул|угольник/,{every:true, reason:/соедин|обвед|крив|лекал/i}),
  straight:P('соединяем точки по линейке отрезками',/отрезк|прямыми/,/лекал|плавн|крив|дуг|циркул/,{every:true, reason:/соедин|обвед|крив|лекал/i}),
  arc:P('соединяем точки дугой окружности',/дуг/,/лекал|плавн|ломан|линейк|отрезк|прямыми/,{every:true, reason:/соедин|обвед|крив|лекал/i}),
  by_triangle:P('натуральную длину отрезка берем из прямоугольного треугольника',/прямоугольн\S* треугольник/,/линейк|прямо|сразу|циркул/),
  direct:P('длину отрезка снимаем прямо с проекции линейкой',/натуральн\S* величин/,/треугольник|катет/),
  visible_all:P('линия видна вся целиком без штрихов',/видн\S* (вся|целиком|полностью)/,/(^| )(част\S*|не вся)( |$)|(есть|будет) (штрих|пунктир|невидим)/,{whole:true}),
  visible_part:P('часть линии штриховая невидимая',/невидим|штрих/,/(^| )(вся|всю|целиком|полностью|везде)( |$)|без (штрих|пунктир)|все сплошн/,{whole:true}),
  ready:{say:(s,p)=>`${at(p)}проекция линии уже дана, строить не надо`, cue:/уже (готова|есть|дана)/, anti:/(^| )по точкам( |$)/, proj:true},
  by_links:P('переносим точку по линии связи',/лини\S* связи/,/по горизонтал|горизонтальн\S* лини|циркул|на глаз|параллельно оси/),
  radius_axis_outline:P('радиус берем от оси до очерка',/от (своей )?оси до очерка/,/до (самой )?точк|между очерк|от очерка до|диаметр|от центра|на глаз/),
  radius_to_point:P('радиус берем от оси до самой точки A',/до (самой )?точки/,/очерк/),
  near_point:P('берем ближнюю точку',/ближн/,/дальн/), far_point:P('берем дальнюю точку',/дальн/,/ближн|ближе/),
  along_generatrix:P('идем по образующей',/по образующ/,/параллел|окружност/), along_parallel:P('идем по параллели окружности',/по параллел/,/образующ/),
  perpendicular:{rel:'⟂', cue:/перпендикуляр|⟂|под прямым углом/, anti:/параллел|∥|вдоль/, proj:true},
  parallel:{rel:'∥', cue:/параллельн|∥/, anti:/перпендикуляр|⟂|прям\S* угл|под прямым|90/, proj:true},
};
const LABEL=/^(x|[a-z][₀-₉]?[′″]?|[A-Z][₀-₉]?[′″]?(?:[A-Z][₀-₉]?[′″]?)?)$/;

/* неизвестное значение = нет значения */
function clean(c){ c=c&&typeof c==='object'&&!Array.isArray(c)?c:{}; const str=v=>typeof v==='string'?v.trim():'', own=(o,v)=>Object.prototype.hasOwnProperty.call(o,v);
  const term=v=>own(SUBJ,v)||LABEL.test(v)?v:null, pj=str(c.projection).replace('1','₁').replace('2','₂'), q=str(c.quantity);
  return {subject:term(str(c.subject)), object:term(str(c.object)), property:own(PROPS,str(c.property))?str(c.property):null, projection:PR[pj]?pj:null, quantity:q==='all'||q==='only'?q:null, negated:c.negated===true||c.negated==='true'}; }

const primes=t=>String(t||'').replace(/([A-Za-z][₀-₉0-9]?)\s*(?:''|"|”|\s(?:два|двумя)\s+штрих(?:а|ами)?)/g,'$1″').replace(/([A-Za-z][₀-₉0-9]?)\s*(?:['’`]|\sштрих(?![а-яё]))/g,'$1′');
/* что назвал сам студент */
function said(text){ const t=primes(text), u=MEAN.parse(t), proj=new Set(); if(/(^| )план(а|е|у|ом)?( |$)/.test(u.q)||/′/.test(t)) proj.add('π₁'); if(/(^| )фасад(а|е|у|ом)?( |$)/.test(u.q)||/″/.test(t)) proj.add('π₂');
  return {t, q:u.q, yn:u.yn||/,[^,?]{2,30}\?\s*$/.test(t), proj, subj:u.subj, labels:t.match(/(?<![A-Za-zА-Яа-я₀-₉])(?:[A-Z][₀-₉]?[′″]?|[a-z][₀-₉]?[′″]?)(?![a-z])/g)||[]}; }

/* перевод модели не спорит со словами студента */
function faithful(c,S,C,k){ const p=PROPS[c.property]; if(!p) return false;
  if(S.proj.size>1) return false; const sp=[...S.proj][0]||null; if(c.projection&&c.projection!==sp) return false; if(sp&&!c.projection&&(p.proj||p.shape)) return false;
  let q=S.q.replace(/(^| )или нет( |$)/,' '); if(p.whole) q=q.replace(/без (штрих|пунктир)\S*/g,' целиком '); if(c.property==='ready') q=q.replace(/(^| )не (надо|нужно)( |$)/g,' ');
  if(/(^| )(не|нет|нельзя|без|ни)( |$)/.test(q)!==c.negated) return false;
  const all=q.replace(/(^| )(все|всех|всеми)( эти| найденные| полученные)? точ\S*/g,' точки'); if(!p.whole&&(c.quantity||/(^| )(все|всю|вся|весь|всех|всеми|только|лишь|исключительно|всегда|везде|любой|любую|любая|любые|целиком|полностью)( |$)/.test(all))) return false;
  if(p.anti.test(q)) return false;
  if(p.subj&&c.subject&&p.subj.indexOf(c.subject)<0) return false; if(p.shape&&!c.subject) return false;
  for(const G of GROUPS){ const named=S.subj.filter(s=>G.indexOf(s)>=0); if(named.length&&[c.subject,c.object].some(t=>G.indexOf(t)>=0&&named.indexOf(t)<0)) return false; }
  const bodies=S.subj.filter(s=>BODY.indexOf(s)>=0); if(p.shape&&bodies.length&&bodies.indexOf(c.subject)<0) return false;
  /* тело, которого в задаче нет, — чужое */
  if(BODY.indexOf(c.subject)>=0){ const FX=F.of(C), have=MEAN.parse([C.q.cond].concat(...FX.steps.slice(0,k+1).map(s=>[s.title||''].concat(s.goal,s.why,s.how,s.chk))).join(' . ')).subj; if(have.indexOf(c.subject)<0) return false; }
  if(p.rel){ if(!c.subject||!c.object||!LABEL.test(c.subject)||!LABEL.test(c.object)) return false; const bare=l=>l.replace(/[′″]/g,'').toLowerCase(), mine=S.labels.filter(l=>l!=='x'), L=[c.subject,c.object].filter(l=>l!=='x');
    /* названы буквы — все они должны быть в утверждении, и штрихи те же */
    if(mine.some(l=>!L.some(z=>bare(z).indexOf(bare(l))>=0))) return false; if(L.some(z=>/[′″]/.test(z)&&!(S.proj.has(/″/.test(z)?'π₂':'π₁')))) return false; }
  return true; }

const strip=t=>String(t).replace(/^(Да, верно|Нет, неверно)[.:,]?\s*/,'');
const made=(v,text,neg)=>({v:neg?!v:v, text:((neg?!v:v)?'Да, верно. ':'Нет, неверно. ')+F.cap(strip(text))});

/* ① проверки правил по полям; разные ответы разных проверок — не знаем */
function byCode(c,C,k){ const p=PROPS[c.property], out=[]; const add=r=>{ if(r&&r.v!=null&&r.text&&(!p.reason||p.reason.test(r.text))) out.push(r); };   /* причина — о том же, о чём утверждение */
  if(p.rel){ const mark=l=>c.projection&&l!=='x'&&!/[′″]/.test(l)?l+(c.projection==='π₁'?'′':'″'):l, X=mark(c.subject), Y=mark(c.object);
    try{ add(K.relation({X, rel:p.rel, Y, text:''},{C, k, FX:F.of(C), text:''})); }catch(e){}
    if(!C.site&&C.q.steps[k]&&C.q.steps[k].x) try{ const y=ACTS.reply(`${X} ${p.rel} ${Y==='x'?'x':Y}, да?`,C,k,{strict:true}); if(y&&y.intent==='claim') add(y); }catch(e){} }
  /* чем соединяют — зависит от проекции: не названа — ответ должен быть один и тот же на обеих */
  else for(const pj of p.every&&!c.projection?[null,'π₁','π₂']:[c.projection]){ const phrase=p.say(SUBJ[c.subject]||'',pj);
    try{ const y=ACTS.reply(at(p.every?pj:null)+phrase+', да?',C,k,{strict:true}); if(y&&y.intent==='claim') add(y); }catch(e){}
    if(!C.site&&C.q.steps[k]&&C.q.steps[k].x) try{ const u={subj:p.subj?[p.subj[0]]:c.subject?[c.subject]:[], proj:pj}, r=CL.judge(u,MEAN.norm(phrase),RK.card(C,k)); if(r) add({v:r.v, text:r.line.t}); }catch(e){} }
  if(!out.length||out.some(r=>r.v!==out[0].v)) return null; return made(out[0].v,out[0].text,c.negated); }

/* ② названный моделью факт: в одной части фразы и предмет, и свойство; проекция та же */
function byFact(c,facts){ const p=PROPS[c.property]; if(c.quantity||!c.subject) return null;
  const projs=q=>[/(^| )план(а|е|у|ом)?( |$)/.test(q)&&'π₁', /(^| )фасад(а|е|у|ом)?( |$)/.test(q)&&'π₂'].filter(Boolean);
  const has=(cl,term)=>{ if(SUBJ[term]) return MEAN.subjects(MEAN.norm(cl)).indexOf(term)>=0; return new RegExp('(?<![A-Za-z])'+term+(/[′″]$/.test(term)?'':'(?![a-z])')).test(cl); };
  for(const f of facts){ if(f.err||f.term) continue; const whole=projs(MEAN.norm(f.t));
    for(const cl of f.t.split(/[,;.!?:]\s+| а | но /)){ const q=MEAN.norm(cl), here=projs(q), pj=here.length?here:whole; if(!has(cl,c.subject)||c.object&&!has(cl,c.object)) continue;
      if(!(p.rel?p.cue.test(cl.toLowerCase()):p.cue.test(q))||p.anti.test(q)||/(^| )(не|нет|нельзя|без)( |$)/.test(q)) continue;
      if(c.projection?pj.length!==1||pj[0]!==c.projection:pj.length>0) continue;
      return made(true,F.dot(f.t),c.negated); } }
  return null; }

/* в тексте есть хотя бы один из названных фактов: половина его слов или четыре */
const stems=t=>new Set((String(t).toLowerCase().replace(/ё/g,'е').match(/[а-я]{4,}|[a-z][₀-₉]*[′″]?/g)||[]).map(w=>/^[a-z]/.test(w)?w:w.slice(0,5)));
const quotes=(text,f)=>{ const a=stems(text), b=[...stems(f.t)], n=b.filter(w=>a.has(w)).length; return b.length>0&&(n>=4||n>=2&&n>=b.length*0.5||b.length===1&&n===1); };

const VERDICT=/^[^а-яёa-z0-9]*(да|нет|верно|неверно|правильно|неправильно|точно|именно|конечно|ага|угу|так и есть|вс[её] (так|верно|правильно)|ты прав\S*|совершенно)(?![а-яё])/i, AFFIRM=/(вс[её] (верно|правильно)|ты прав|так и (делают|надо)|именно так)/i, YNLEAD=/^[^а-яёa-z0-9]*(можно|нельзя|надо|нужно|не надо|не нужно)(?![а-яё])/i;
const REPORT=/(^| )(я )?(взял\S*|провел\S*|отложил\S*|соединил\S*|построил\S*|поставил\S*|снял\S*|обвел\S*|сделал\S*|получил\S*|начертил\S*|отметил\S*|перенес\S*|беру|берем|веду|провожу|откладываю|соединяю|строю|режу|режем)( |$)/;

/* страж лестницы и ответа задачи — тот же, что у всех ответов */
function safe(t,C,k,mode){ const g=M.guard(t,C,k,{steps:[{j:k, when:'now', rung:3, why:[t]}], concept:null},mode==='watch'?'watch':'try');
  return !g.leaks.length&&g.text.replace(/\s+/g,'')===t.replace(/\s+/g,'')&&!F.of(C).hot(t.replace(/(?<!\d)(90|180)\s?(°|градус\S*)/g,'')); }

/* decide(x — JSON модели, r — прошедший check(), B.facts, …) → {ok, kind, v, text, why} */
function decide(x,r,B,C,k,text,mode){ const bad=why=>({ok:false, kind:r.kind, why, raw:r.text}), fresh=x.claim!=null||x.facts!=null;
  const nums=x.facts==null?[]:Array.isArray(x.facts)?x.facts:[x.facts], cited=[];
  for(const n of nums){ const f=B.facts.find(z=>z.n===+n); if(!f) return bad('нет такого факта'); if(f.future) return bad('факт из будущего шага'); cited.push(f); }
  const c=clean(x.claim), S=said(text), claims=S.yn||REPORT.test(S.q);
  const verdictish=r.kind==='yes'||r.kind==='no'||VERDICT.test(x.text)||AFFIRM.test(x.text)||S.yn&&YNLEAD.test(x.text);
  if(!verdictish&&!(claims&&c.property&&(r.kind==='answer'||r.kind==='cant'))){
    if((r.kind==='refuse'||r.kind==='off')||!fresh) return r;
    if(r.kind==='answer'&&!cited.some(f=>quotes(r.text,f))) return bad('в ответе нет названного факта'); return r; }
  if(claims&&c.property&&faithful(c,S,C,k)){
    let y=byCode(c,C,k), why='код';
    if(!y){ const z=byFact(c,cited); if(z&&(r.kind==='yes'&&z.v===true||r.kind==='no'&&z.v===false)){ y=z; why='факт'; } }
    if(y&&safe(y.text,C,k,mode)) return {ok:true, kind:y.v?'yes':'no', v:y.v, text:y.text, why}; }
  /* ③ без вердикта: по существу и как проверить */
  const FX=F.of(C), st=FX.steps[k], f=cited.find(z=>!z.term&&!z.cond&&!z.future), chk=st.chk.concat(st.goal).find(s=>!FX.hot(s)&&(!f||s!==f.t));
  const parts=['Наверняка «да» или «нет» тут не скажу.']; if(f) parts.push((f.err?'Где тут ошибаются: ':'По существу: ')+F.dot(f.t)); if(chk) parts.push('Проверь на своём чертеже: '+F.dot(chk));
  const t=parts.join(' '); if(parts.length<2||!safe(t,C,k,mode)) return bad('нечем ответить без вердикта'); return {ok:true, kind:'cant', v:null, text:t, why:'без вердикта'}; }

module.exports={decide, clean, faithful, byCode, byFact, said, SUBJ, PROPS};
