/* ═════════ RK3: «РК3 по инже» — тренажёр с подбором заданий (#/ig/rk3) ═════════
   Страница: плашка (готовность к РК3) → решено · точность · лучшая серия → шесть навыков. Задания открываются ТОЛЬКО кнопкой
   «Начать решать» — во весь экран, одно за другим; «Дальше» — когда сам решишь; «Выйти» — блёклая, вверху.
   База — kernel/rk3ig/ (tools/rk3ig/gen.js): чертежи посчитаны движком ИГ по 3D-модели, неправильные варианты — та же деталь
   с одной типичной ошибкой, каждое задание проверено на однозначность. Тексты — docs/RK3-IG.md.

   Модель ученика (только на устройстве, ST 'rk3ig'):
   • у каждого навыка — оценка μ и неуверенность σ (как фильтр Калмана / рейтинг Glicko);
   • вероятность верного ответа: c + (1−c)·σ(a·(θ−d)), c = ¼ — угадывание из четырёх; θ — смесь навыков задания;
   • верный ответ поднимает μ с весом P(знает | ответил верно) — угаданный почти ничего не даёт; слишком быстрый — вдвое меньше;
   • неверный ответ: вина — на навык той ошибки, которую выбрал (выбрал «призму вместо пирамиды» → «Отверстия»);
   • забывание: σ растёт с днями без практики;
   • готовность = среднее по навыкам P(решить задачу уровня РК) по осторожной оценке μ − σ: удача и забытое её не завышают.
   Подбор: шанс решить около 72 % · слабые навыки · ошибки, которые пора повторить (через 3 задания, день, 3 дня, неделю —
   на НОВОЙ детали) · не тот же тип и не та же деталь подряд. */
window.RK3=(function(){
const KEY='rk3ig', C=0.25, TARGET=0.72, RKD=0.75, DAY=864e5;
const BASE=(()=>{ try{ return new URL('rk3ig/',document.currentScript.src).href; }catch(e){ return '../kernel/rk3ig/'; } })();
const HR=(...a)=>'#/'+a.filter(x=>x!=null&&x!=='').map(x=>encodeURIComponent(x)).join('/');
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const sig=x=>1/(1+Math.exp(-x));

/* навыки: id совпадают с метками заданий в базе; idea/steps — для агента (new/guide.js) */
const SK=[
 {id:'read', t:'Третий вид по двум', idea:'Два вида задают деталь; третий вид строят по линиям связи.',
  steps:['Высоты — с главного вида по горизонтальным линиям связи.','Глубины — с вида сверху: вид слева повёрнут, задняя сторона детали — к главному виду.','Что закрыто материалом — штриховой линией.']},
 {id:'hole', t:'Отверстия и полости', idea:'Форму отверстия читают по виду сверху, сужение — по главному виду и виду слева.',
  steps:['Многоугольник или окружность на виде сверху — это форма отверстия у верхнего основания.','Сходятся линии к низу — пирамида или конус вершиной вниз; параллельны — призма или цилиндр.','Ширина на виде слева — по тем вершинам или граням, что видны сбоку.']},
 {id:'win', t:'Окна и пазы', idea:'Окно проходит деталь спереди назад: на главном виде видна его форма, на остальных — высота и ширина.',
  steps:['Форма окна (прямоугольник или трапеция) — с главного вида.','Высоты верха и низа окна переносят по линиям связи.','Где окно режет отверстие — новые линии на виде сверху и виде слева.']},
 {id:'curve', t:'Шар и конус: дуги', idea:'Плоская грань режет шар и конус по окружности: на одном виде это дуга, на другом — прямая.',
  steps:['Горизонтальная грань — окружность на виде сверху; радиус — от оси до очерка на высоте грани.','Вертикальная грань режет шар по дуге, конус — по гиперболе.','Дуги обрезаются соседними гранями.']},
 {id:'cut', t:'Разрезы', idea:'В разрезе внутреннее видно сплошными линиями, материал в секущей плоскости заштрихован.',
  steps:['Секущая плоскость через ось: всё, что за ней, — видимое.','Штрихуют только материал в самой плоскости, пустоты — нет.','Невидимые линии в разрезе не чертят.']},
 {id:'part', t:'Деталь по чертежу', idea:'Деталь собирают в голове по трём видам: тело, отверстие, окно.',
  steps:['Тело — по очеркам всех видов.','Отверстие — по виду сверху и главному виду.','Окно — по главному виду.']}];
const SKI=id=>SK.find(s=>s.id===id);
const TYQ={L:['Найди вид слева','Даны главный вид и вид сверху.'],T:['Найди вид сверху','Даны главный вид и вид слева.'],F:['Найди главный вид','Даны вид слева и вид сверху.'],
  S:['Найди профильный разрез','Плоскость разреза проходит через ось детали.'],P:['Найди эту деталь','Даны три вида.']};
const TSK={L:'read',T:'read',F:'read',S:'cut',P:'part'};
/* ошибки (как в tools/rk3ig/gen.js): навык, который она выдаёт, и короткое имя для повторения */
const MIS={rot:'hole',taper:'hole',nsides:'hole',shape:'hole',flats:'hole',cav:'hole',winflip:'win',winrect:'win',wintrap:'win',winh:'read',winw:'win',grooves:'win',vis:'read',hid0:'read',mirror:'read',asview:'cut'};

/* ═══ состояние ученика ═══ */
function fresh(){ const s={v:1,sk:{},n:0,ok:0,best:0,run:0,mis:{},seen:{},last:[]}; SK.forEach(k=>s.sk[k.id]={m:0,s:1,t:0}); return s; }
function load(){ let s=null; try{ s=ST.get(KEY,null); }catch(e){} if(!s||s.v!==1) s=fresh(); SK.forEach(k=>{ if(!s.sk[k.id]) s.sk[k.id]={m:0,s:1,t:0}; }); return s; }
function save(s){ try{ ST.set(KEY,s); }catch(e){} }
/* забывание: неуверенность растёт с днями без практики (σ² += 0,02 в день, не больше 1) */
function sNow(k,now){ const d=k.t?Math.max(0,(now-k.t)/DAY):0; return Math.min(1,Math.sqrt(k.s*k.s+0.02*d)); }
const mastery=(k,now)=>sig(1.7*((k.m-sNow(k,now))-RKD));
function ready(s,now){ now=now||Date.now(); return SK.reduce((a,k)=>a+mastery(s.sk[k.id],now),0)/SK.length; }
/* веса навыков задания: навык типа — половина, признаки детали и ошибки вариантов — вторая половина поровну */
function weights(t){ const main=TSK[t.ty], rest=t.sk.filter(x=>x!==main), W={}; W[main]=rest.length?0.5:1; rest.forEach(x=>W[x]=(W[x]||0)+0.5/rest.length); return W; }
function predict(s,t,now){ const W=weights(t); let th=0, v=0; for(const k in W){ const q=s.sk[k]; if(!q) continue; th+=W[k]*q.m; v+=W[k]*W[k]*Math.pow(sNow(q,now),2); }
  const q=sig(1.7*(th-t.d)/Math.sqrt(1+0.6*v)); return {p:C+(1-C)*q,q}; }
function update(s,t,choice,ms){ const now=Date.now(), y=choice===t.ans, W=weights(t), {p,q}=predict(s,t,now);
  /* верный ответ: насколько вероятно, что это знание, а не угадывание (формула Байеса) */
  const know=y?(1-C)*q/(C+(1-C)*q):0, fast=ms<2500?0.5:1;
  let blame=W; const mk=!y&&t.mis[choice]; if(mk&&MIS[mk]){ const b=MIS[mk], o={}; let rest=0; for(const k in W) if(k!==b) rest+=W[k];
    o[b]=0.7; for(const k in W) if(k!==b) o[k]=(o[k]||0)+0.3*(rest?W[k]/rest:0); blame=o; }
  const U=y?W:blame;
  for(const k in U){ const sk=s.sk[k]; if(!sk) continue; const sg=sNow(sk,now), K=sg*sg/(sg*sg+0.5);
    sk.m+=K*U[k]*(y?(1-p)*know*fast*3.2:-p*1.6); sk.m=Math.max(-3,Math.min(4,sk.m));
    sk.s=Math.max(0.15,Math.sqrt(sg*sg*(1-0.35*K*U[k]))); sk.t=now; }
  /* ошибки: выбрал — в начало очереди повторения; распознал (была среди вариантов, ответ верный) — следующая ступень */
  const IV=[0,DAY,3*DAY,7*DAY,21*DAY];
  if(mk){ s.mis[mk]={b:0,due:now,at:s.n+3,n:((s.mis[mk]||{}).n||0)+1}; }
  if(y) t.mis.forEach(k=>{ const r=k&&s.mis[k]; if(r&&r.b<4&&now>=r.due&&s.n>=r.at){ r.b++; r.due=now+IV[r.b]; } });
  s.n++; if(y){ s.ok++; s.run++; s.best=Math.max(s.best,s.run); } else s.run=0;
  s.seen[t.id]=now; s.last.unshift(t.id); s.last=s.last.slice(0,14); return y; }

/* ═══ подбор следующего задания ═══ */
function choose(s,I){ const now=Date.now(), recent=new Set(s.last), prev=I.find(t=>t.id===s.last[0]), lastM=new Set(s.last.slice(0,4).map(id=>(I.find(t=>t.id===id)||{}).m));
  let best=null, bs=-1e9;
  for(const t of I){ if(recent.has(t.id)||lastM.has(t.m)) continue;
    const {p}=predict(s,t,now), W=weights(t);
    let sc=-6*Math.pow(p-TARGET,2);                                   /* зона ближайшего развития: не скучно и не безнадёжно */
    for(const k in W) sc+=1.2*W[k]*(1-mastery(s.sk[k],now));          /* слабые навыки — чаще */
    if(t.mis.some(k=>{ const r=k&&s.mis[k]; return r&&r.b<4&&now>=r.due&&s.n>=r.at; })) sc+=1.6;   /* пора проверить старую ошибку */
    if(s.seen[t.id]) sc-=now-s.seen[t.id]<DAY?3:0.8;
    if(prev&&prev.ty===t.ty) sc-=0.7; if(prev&&prev.fam===t.fam) sc-=0.4;   /* чередование: тип и тело меняются */
    sc+=0.35*Math.random();
    if(sc>bs){ bs=sc; best=t; } }
  return best||I[Math.floor(Math.random()*I.length)]; }

/* ═══ база ═══ */
let IDX=null; const CH={};
function index(){ return IDX||(IDX=fetch(BASE+'index.json').then(r=>{ if(!r.ok) throw new Error(r.status); return r.json(); }).then(j=>j.tasks).catch(e=>{ IDX=null; throw e; })); }
function chunk(c){ return CH[c]||(CH[c]=fetch(BASE+'c'+c+'.json').then(r=>{ if(!r.ok) throw new Error(r.status); return r.json(); }).catch(e=>{ delete CH[c]; throw e; })); }

/* ═══ чертёж: белый лист, тушь, контур 2,3 px, невидимые — тонким штрихом, штриховка 45° (docs/color-policy.md) ═══ */
let HID=0;
function svg(d,vb){ const id='rk3h'+(++HID), sz=+String(vb).split(' ')[2]||300, hs=(sz/38).toFixed(2);
  return `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">`+
    (d.s?`<defs><pattern id="${id}" patternUnits="userSpaceOnUse" width="${hs}" height="${hs}" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="${hs}" stroke="#15161a" stroke-width="${(sz/330).toFixed(2)}"/></pattern></defs><path d="${d.s}" fill="url(#${id})" fill-rule="evenodd" stroke="none"/>`:'')+
    (d.h?`<path d="${d.h}" fill="none" stroke="#15161a" stroke-width="1.15" stroke-dasharray="6 3.5" vector-effect="non-scaling-stroke"/>`:'')+
    (d.v?`<path d="${d.v}" fill="none" stroke="#15161a" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`:'')+'</svg>'; }

/* ═══ страница раздела ═══ */
const tabs=()=>{ try{ return window.RK2&&RK2.tabsHTML?RK2.tabsHTML(3):''; }catch(e){ return ''; } };
const pc=x=>Math.round(x*100);
let HUBV=null;
function hub(v){ css(); HUBV=v; const s=load(), r=pc(ready(s)), now=Date.now();
  v.innerHTML=pageHTML({crumbs:null,next:null,noBottom:true,cls:'rkp-page rk3-page rkq rk3g',body:`
   ${tabs()}
   <section class="rkp-hero rkq-hero">
    <h1>РК3 по инже</h1>
    <p class="rkq-lead">Тело с отверстием и окном. По двум видам — третий вид, разрез и сама деталь.</p>
    <div class="rkq-meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${r}" aria-label="Готовность к РК3 ${r}%">
     <div class="rkq-mt"><b>Готовность к РК3</b><span>${r}%</span></div>
     <div class="rkq-bar"><i style="width:${r}%"></i></div></div>
    <button type="button" class="btn pri lg rkp-go" data-rk3go>Начать решать</button>
   </section>
   <div class="rk3g-st">
    <div><b>${s.n}</b><span>решено задач</span></div>
    <div><b>${s.n?pc(s.ok/s.n):0}%</b><span>точность</span></div>
    <div><b>${s.best}</b><span>лучшая серия</span></div></div>
   <h2 class="rk3g-h">Навыки</h2>
   <ol class="rk3g-sk">${SK.map((k,i)=>{ const m=pc(mastery(s.sk[k.id],now)); return `<li class="${m>=80?'ok':''}"><span class="rk3g-n">${i+1}</span><span class="rk3g-t"><b>${k.t}</b><span class="rk3g-b"><i style="width:${m}%"></i></span></span><em>${m}%</em></li>`; }).join('')}</ol>`});
  v.querySelector('[data-rk3go]').addEventListener('click',run);
  try{ NEXT=null; }catch(e){}
  index().catch(()=>{});                  /* база — заранее, пока читают страницу */
  return 'РК3 по инже · Подготовка к РК'; }

/* ═══ прохождение: во весь экран, без таймеров ═══ */
let RUN=null;
function run(){ css(); if(RUN) return; const el=document.createElement('div'); el.className='rk3g-run'; el.setAttribute('role','dialog'); el.setAttribute('aria-label','РК3 по инже — задания');
  el.innerHTML=`<div class="rk3g-in"><div class="rk3g-top"><button type="button" class="rk3g-quit" data-q>Выйти</button><div class="rk3g-rb" aria-hidden="true"><i></i></div><span class="rk3g-rp"></span><span class="rk3g-run-n" title="Серия верных ответов"></span></div><div class="rk3g-card" aria-live="polite"><div class="rk3g-load"><span></span></div></div></div>`;
  document.body.appendChild(el); document.documentElement.classList.add('rk3g-lock');
  RUN={el,s:load(),t:null,D:null,ch:null,t0:0,hash:location.hash};
  el.addEventListener('click',onClick); document.addEventListener('keydown',onKey); window.addEventListener('hashchange',quit);
  top(); next(); el.querySelector('[data-q]').focus({preventScroll:true}); }
function quit(){ if(!RUN) return; const {el}=RUN; document.removeEventListener('keydown',onKey); window.removeEventListener('hashchange',quit);
  el.remove(); document.documentElement.classList.remove('rk3g-lock'); RUN=null;
  /* вернулись на страницу раздела — перерисовать её: готовность, счётчики и навыки уже другие */
  if(HUBV&&HUBV.isConnected&&/^#\/ig\/rk3\/?$/.test(location.hash)){ const y=window.scrollY; hub(HUBV); window.scrollTo(0,y); } }
function top(){ const s=RUN.s, r=pc(ready(s)); RUN.el.querySelector('.rk3g-rb i').style.width=r+'%'; RUN.el.querySelector('.rk3g-rp').textContent=r+'%';
  RUN.el.querySelector('.rk3g-run-n').innerHTML=`<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M13.5 2 4 13.5h6.5L9.5 22 20 9.5h-6.6z"/></svg>${s.run}`; }
async function next(){ const card=RUN.el.querySelector('.rk3g-card'); RUN.ch=null;
  try{ const I=await index(); if(!RUN) return; const t=choose(RUN.s,I), P=await chunk(t.c); if(!RUN) return;
    RUN.t=t; RUN.D=P[t.id]; RUN.t0=Date.now(); paint();
    RUN.el.scrollTo({top:0}); }
  catch(e){ card.innerHTML='<p class="rk3g-err">Задания не загрузились. Проверь интернет и нажми «Выйти», потом «Начать решать» ещё раз.</p>'; } }
const L='АБВГ';
function paint(){ const {t,D,ch}=RUN, done=ch!=null, right=done&&ch===t.ans, card=RUN.el.querySelector('.rk3g-card'), vb=D.vb, g=D.g;
  const slot=()=>{ const o=done?D.o[ch]:null; return `<div class="rk3g-v rk3g-slot${o?' f '+(right?'y':'n'):''}">${o?svg(o,vb):'<span>?</span>'}</div>`; }, V=d=>`<div class="rk3g-v">${svg(d,vb)}</div>`, E='<div></div>';
  const fig={L:()=>V(g[0])+slot()+V(g[1])+E, S:()=>V(g[0])+slot()+V(g[1])+E, T:()=>V(g[0])+V(g[1])+slot()+E, F:()=>slot()+V(g[1])+V(g[0])+E, P:()=>V(g[0])+V(g[1])+V(g[2])+E}[t.ty]();
  const [q,sub]=TYQ[t.ty];
  card.innerHTML=`<h2 class="rk3g-q">${q}</h2><p class="rk3g-sub">${sub}</p>
    <div class="rk3g-sheet${t.ty==='P'?' p':''}"><div class="rk3g-g">${fig}</div></div>
    <div class="rk3g-o${done?' ans':''}">${D.o.map((o,i)=>{ const c=done?(i===t.ans?' y':i===ch?' n':''):'';
      return `<button type="button" class="rk3g-op${c}" data-i="${i}" ${done?'aria-disabled="true"':''} aria-label="Вариант ${L[i]}"><span class="rk3g-l">${L[i]}</span><span class="rk3g-pic">${svg(o,t.ty==='P'?D.vbo:vb)}</span>${done?`<span class="rk3g-cap">${esc(i===t.ans?'Верно.':D.cap[i])}</span>`:''}</button>`; }).join('')}</div>
    ${done?`<div class="rk3g-fb ${right?'y':'n'}"><b>${right?'Верно':'Неверно — правильный ответ '+L[t.ans]}</b>${right?'':`<p>${esc(D.cap[ch])}</p>`}<p>${esc(D.desc)}</p><p class="rk3g-how">${esc(D.how)}</p></div>
      <button type="button" class="btn pri lg rk3g-next" data-n>Дальше</button>`:''}`;
  if(done){ const b=card.querySelector('[data-n]'); b.focus({preventScroll:true}); } }
function answer(i){ if(!RUN||!RUN.t||RUN.ch!=null) return; RUN.ch=i; update(RUN.s,RUN.t,i,Date.now()-RUN.t0); save(RUN.s); top(); paint();
  const fb=RUN.el.querySelector('.rk3g-fb'); if(fb){ const r=fb.getBoundingClientRect(); if(r.bottom>innerHeight) fb.scrollIntoView({behavior:'smooth',block:'nearest'}); }
  /* следующая часть базы — заранее */
  index().then(I=>{ if(RUN) chunk(choose(RUN.s,I).c).catch(()=>{}); }).catch(()=>{}); }
function onClick(e){ if(e.target.closest('[data-q]')){ quit(); return; } if(e.target.closest('[data-n]')){ next(); return; }
  const b=e.target.closest('.rk3g-op'); if(b&&RUN&&RUN.ch==null) answer(+b.dataset.i); }
function onKey(e){ if(!RUN) return; if(e.key==='Escape'){ quit(); return; }
  if(RUN.ch==null){ const k='1234'.indexOf(e.key)>=0?'1234'.indexOf(e.key):'абвг'.indexOf(String(e.key).toLowerCase()); if(k>=0&&RUN.D){ e.preventDefault(); answer(k); } }
  else if(e.key==='Enter'&&!(e.target&&e.target.closest&&e.target.closest('[data-q]'))){ e.preventDefault(); next(); } }

function css(){ if(document.getElementById('rk3gCss')) return; const st=document.createElement('style'); st.id='rk3gCss'; st.textContent=`
.rk3g{--rk3-y:#13804E;--rk3-ys:#E4F4EC;--rk3-yi:#0F6B41;--rk3-n:#E5312B;--rk3-ns:#FDECEB;--rk3-ni:#B71F1A}
:root[data-theme="dark"] .rk3g,:root[data-theme="dark"] .rk3g-run{--rk3-y:#3DBE7A;--rk3-ys:#0F2A1E;--rk3-yi:#5FD191;--rk3-n:#FF4A3D;--rk3-ns:#3A1416;--rk3-ni:#FF8A80}
@media(prefers-color-scheme:dark){:root:not([data-theme="light"]) .rk3g,:root:not([data-theme="light"]) .rk3g-run{--rk3-y:#3DBE7A;--rk3-ys:#0F2A1E;--rk3-yi:#5FD191;--rk3-n:#FF4A3D;--rk3-ns:#3A1416;--rk3-ni:#FF8A80}}
.rk3g-run{--rk3-y:#13804E;--rk3-ys:#E4F4EC;--rk3-yi:#0F6B41;--rk3-n:#E5312B;--rk3-ns:#FDECEB;--rk3-ni:#B71F1A}
.rk3g .rkp-go{border:0;cursor:pointer}
.rk3g-st{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0 0 18px}
.rk3g-st div{background:var(--surf);border-radius:18px;padding:12px 14px;box-shadow:inset 0 0 0 1px var(--line)}
.rk3g-st b{display:block;font:800 24px/1.1 'Geologica',var(--disp,var(--sans));letter-spacing:-.02em;font-variant-numeric:tabular-nums;color:var(--ink)}
.rk3g-st span{font-size:12.5px;color:var(--mut)}
.rk3g-h{margin:0 4px 10px;font:600 12px/1 var(--mono,monospace);letter-spacing:.08em;text-transform:uppercase;color:var(--mut)}
.rk3g-sk{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.rk3g-sk li{display:flex;align-items:center;gap:12px;padding:10px 14px 10px 10px;border-radius:20px;background:var(--surf);box-shadow:inset 0 0 0 1px var(--line)}
.rk3g-n{flex:none;width:36px;height:36px;border-radius:50%;display:grid;place-items:center;background:var(--surf2);color:var(--ink2);font:800 15px/1 var(--sans)}
.rk3g-sk li.ok .rk3g-n{background:var(--acc);color:#fff}
.rk3g-t{flex:1;min-width:0}.rk3g-t b{display:block;font:700 15px/1.25 var(--sans);color:var(--ink)}
.rk3g-b{display:block;height:6px;margin-top:7px;border-radius:3px;background:var(--surf3,var(--line));overflow:hidden}
.rk3g-b i{display:block;height:100%;border-radius:3px;background:linear-gradient(90deg,#4C8DFF,#1E6FD9)}
.rk3g-sk em{flex:none;min-width:38px;text-align:right;font:600 12px/1 var(--mono,monospace);font-style:normal;color:var(--mut);font-variant-numeric:tabular-nums}
html.rk3g-lock,html.rk3g-lock body{overflow:hidden}
.rk3g-run{position:fixed;inset:0;z-index:2147480100;background:var(--paper,var(--bg));overflow-y:auto;overscroll-behavior:contain;color:var(--ink)}
.rk3g-in{max-width:640px;margin:0 auto;padding:calc(env(safe-area-inset-top,0px) + 4px) max(16px,env(safe-area-inset-right,0px)) calc(env(safe-area-inset-bottom,0px) + 28px) max(16px,env(safe-area-inset-left,0px))}
.rk3g-top{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:12px;padding:10px 0 12px;background:var(--paper,var(--bg))}
.rk3g-quit{border:0;background:none;font:500 14px/1 var(--sans);color:var(--mut2,var(--mut));opacity:.7;padding:10px 6px 10px 0;cursor:pointer}
.rk3g-quit:hover,.rk3g-quit:focus-visible{opacity:1}
.rk3g-rb{flex:1;height:8px;border-radius:999px;background:var(--surf3,var(--line));overflow:hidden}
.rk3g-rb i{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,#4C8DFF,#1E6FD9);transition:width .6s cubic-bezier(.2,.8,.2,1)}
.rk3g-rp{font:700 13px/1 var(--mono,monospace);color:var(--ink2);min-width:36px;text-align:right;font-variant-numeric:tabular-nums}
.rk3g-run-n{display:inline-flex;align-items:center;gap:5px;padding:6px 10px;border-radius:999px;background:var(--blue-s);color:var(--acc);font:700 13px/1 var(--mono,monospace);font-variant-numeric:tabular-nums}
.rk3g-card{background:var(--surf);border-radius:28px;box-shadow:var(--shadow),inset 0 0 0 1px var(--line);padding:18px}
.rk3g-q{margin:2px 0 4px;font:700 22px/1.2 'Geologica',var(--disp,var(--sans));letter-spacing:-.015em;color:var(--ink)}
.rk3g-sub{margin:0;color:var(--mut);font-size:14px}
.rk3g-sheet{margin-top:14px;border-radius:18px;background:#fff;box-shadow:inset 0 0 0 1px #DCE3EE;padding:14px}
.rk3g-g{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;max-width:440px;margin:0 auto}
.rk3g-sheet.p .rk3g-g{max-width:330px}
.rk3g-v{position:relative;aspect-ratio:1}.rk3g-v svg{display:block;width:100%;height:100%;overflow:hidden;padding:5%;box-sizing:border-box}
.rk3g-slot{border-radius:12px;outline:2px dashed #1E6FD9;outline-offset:-2px;background:#F3F7FE;display:grid;place-items:center}
.rk3g-slot span{font:800 44px/1 'Geologica',var(--sans);color:#1E6FD9;opacity:.7}
.rk3g-slot svg{position:absolute;inset:0;padding:7%!important}
.rk3g-slot.f{outline-style:solid;outline-width:3px;background:#fff}
.rk3g-slot.y{outline-color:var(--rk3-y)}.rk3g-slot.n{outline-color:var(--rk3-n)}
.rk3g-o{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:14px}
@media(min-width:600px){.rk3g-o{grid-template-columns:repeat(4,minmax(0,1fr))}}
.rk3g-op{position:relative;display:flex;flex-direction:column;border:0;border-radius:18px;background:var(--surf);box-shadow:inset 0 0 0 1.5px var(--line2,var(--line));padding:8px;cursor:pointer;font:inherit;color:inherit;text-align:left;transition:box-shadow .18s,transform .12s,opacity .2s}
.rk3g-op:hover{box-shadow:inset 0 0 0 2px var(--acc)}.rk3g-op:active{transform:scale(.98)}
.rk3g-pic{display:block;background:#fff;border-radius:12px;aspect-ratio:1;padding:13% 10% 9%;box-sizing:border-box;box-shadow:inset 0 0 0 1px #DCE3EE;overflow:hidden}
.rk3g-pic svg{display:block;width:100%;height:100%;overflow:hidden}
.rk3g-l{position:absolute;left:12px;top:12px;z-index:1;width:22px;height:22px;border-radius:7px;font-size:12px!important;display:grid;place-items:center;background:var(--surf2);color:var(--ink2);font:700 13px/1 var(--mono,monospace)}
.rk3g-cap{display:block;padding:8px 4px 2px;font-size:12.5px;line-height:1.35;color:var(--mut)}
.rk3g-o.ans .rk3g-op{cursor:default}.rk3g-o.ans .rk3g-op:hover{box-shadow:inset 0 0 0 1.5px var(--line2,var(--line))}.rk3g-o.ans .rk3g-op:active{transform:none}
.rk3g-o.ans .rk3g-op:not(.y):not(.n){opacity:.62}
.rk3g-o.ans .rk3g-op.y,.rk3g-o.ans .rk3g-op.y:hover{box-shadow:inset 0 0 0 3px var(--rk3-y);background:var(--rk3-ys)}
.rk3g-o.ans .rk3g-op.n,.rk3g-o.ans .rk3g-op.n:hover{box-shadow:inset 0 0 0 3px var(--rk3-n);background:var(--rk3-ns)}
.rk3g-op.y .rk3g-l{background:var(--rk3-y);color:#fff}.rk3g-op.n .rk3g-l{background:var(--rk3-n);color:#fff}
.rk3g-op.y .rk3g-cap{color:var(--rk3-yi)}.rk3g-op.n .rk3g-cap{color:var(--rk3-ni)}
.rk3g-fb{margin-top:14px;border-radius:18px;padding:14px 16px}
.rk3g-fb.y{background:var(--rk3-ys)}.rk3g-fb.n{background:var(--rk3-ns)}
.rk3g-fb b{display:block;font:700 16px/1.25 var(--sans)}.rk3g-fb.y b{color:var(--rk3-yi)}.rk3g-fb.n b{color:var(--rk3-ni)}
.rk3g-fb p{margin:4px 0 0;font-size:14px;line-height:1.45;color:var(--ink2)}
.rk3g-fb .rk3g-how{color:var(--mut)}
.rk3g-next{display:flex!important;align-items:center;justify-content:center;width:100%;min-height:54px;margin-top:12px;border-radius:999px!important}
.rk3g-load{display:grid;place-items:center;min-height:320px}
.rk3g-load span{width:34px;height:34px;border-radius:50%;border:3px solid var(--line);border-top-color:var(--acc);animation:rk3spin .8s linear infinite}
@keyframes rk3spin{to{transform:rotate(360deg)}}
.rk3g-err{margin:40px 8px;text-align:center;color:var(--mut)}
@media(prefers-reduced-motion:reduce){.rk3g-run *{transition:none!important;animation:none!important}}
@media(max-width:400px){.rk3g-card{padding:14px;border-radius:22px}.rk3g-q{font-size:20px}.rk3g-sheet{padding:10px}}`;
  document.head.appendChild(st); }

/* ═══ вход: #/ig/rk3 (всё прочее под ним — сюда же) ═══ */
function view(v,r){ if(r&&r.item){ try{ redir(HR('ig','rk3')); return ''; }catch(e){} } return hub(v); }
return {view,SK,ready:()=>pc(ready(load())),_m:{load,save,fresh,predict,update,choose,ready,mastery,weights,index}};
})();
