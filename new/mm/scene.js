/* ═══ Помощник · сцена страницы (MMS) — что сейчас на экране и о каком объекте спрашивают ═══
   1. MMS.page() — контекст страницы для агента: задача, вариант, текущий шаг и список объектов чертежа/3D
      [{id, type:'point'|'line'|'plane'|'surface'|'trace', name, step, kind, text}]. Источник — то, что открыто:
      сцена построения (STAGE.objects), 3D разбора (TASK3D.objects), 3D детали ИГ (IG3D.objects) или чертёж разбора
      без 3D (api.objects() плеера — те же объекты, посчитанные моделью 3D, окно не открывается).
   2. MMS.parse(текст) — какой объект просят: тип (плоскость, прямая, след, линия пересечения, сечение, поверхность,
      натуральная величина, точка), имя (Σ, Γ, α, ABC, AB, K₁), указание («эта», «вот эта», «на шаге 3», «на этом шаге»),
      плоскость проекций («на π₁»). Объект выбирается из списка страницы, а не строится по догадке.
   3. MMS.resolve(запрос, страница) → {pick} | {cands:[2–3]} | null.
   4. MMS.show(id, {edge}) — показать в открытом 3D (или открыть 3D разбора и показать); MMS.hover(id, on) — подсветка
      кандидата «Ты про эту плоскость?» при наведении на кнопку.
   docs/MARMALADE.md, раздел 1. */
(function(){
'use strict';
var g=function(f){try{return f();}catch(e){return undefined;}};
var GRK='ΣΓΔΘΛΞΠΦΨΩαβγδθλμνξρστφψω';
var LAT={'А':'A','В':'B','С':'C','Д':'D','Е':'E','К':'K','М':'M','Н':'H','О':'O','Р':'P','Т':'T','Х':'X','Ф':'F','Л':'L','Ы':''};
var SUB={'0':'₀','1':'₁','2':'₂','3':'₃','4':'₄','5':'₅','6':'₆','7':'₇','8':'₈','9':'₉'};
/* названия греческих букв словами: «плоскость сигма» = Σ */
var GW={'сигм':'Σ','гамм':'Γ','дельт':'Δ','тет':'Θ','лямбд':'Λ','фи':'Φ','пси':'Ψ','омег':'Ω','альф':'α','бет':'β','мю':'μ','ню':'ν'};

/* ── 1. контекст страницы ── */
var CUR=null;   /* последний чертёж, у которого спрашивали (new/luka.js: MMS.use(api)) */
function use(api){ CUR=api||null; }
function playerApi(){ if(CUR&&g(function(){return CUR.ctx();})) { var el=CUR.__el; if(!el||el.isConnected) return CUR; }
  var ps=document.querySelectorAll('.pl-paper'), best=null; for(var i=0;i<ps.length;i++){ var p=ps[i]; if(p.__lk&&p.isConnected){ var r=p.getBoundingClientRect(); if(r.bottom>0&&r.top<(innerHeight||800)){ best=p.__lk; break; } if(!best) best=p.__lk; } } return best; }
function page(){ var P={src:null,objects:[],step:null,n:null,task:null,dz:null,v:null};
  var st=window.STAGE&&g(function(){return STAGE.state();});
  if(st){ P.src='stage'; P.step=st.step; P.n=st.n; P.task=st.title||st.id; P.objects=g(function(){return STAGE.objects();})||[]; return P; }
  if(window.TASK3D&&g(function(){return TASK3D.isOpen();})){ var s3=g(function(){return TASK3D.state();})||{}, inf=g(function(){return TASK3D.info();})||{}; P.src='task3d'; P.step=s3.k; P.n=s3.n; P.task=inf.title||null; P.objects=g(function(){return TASK3D.objects();})||[]; }
  var api=playerApi(), c=api&&g(function(){return api.ctx();});
  if(c){ P.dz=c.dz||null; P.v=c.v||null; P.g=c.gstep!=null?c.gstep:null; P.solo=c.mode==='try'; var tm=/^task:((?:ig)?\d+):/.exec(c.src||''); P.tid=tm?tm[1]:null; if(!P.src){ P.src='player'; P.step=c.k; P.n=c.steps; P.objects=g(function(){return api.objects?api.objects():[];})||[]; P.task=(g(function(){return api.task();})||{}).title||null; } P.api=api; }
  if(!P.src&&window.IG3D&&g(function(){return IG3D.ready();})&&IG3D.objects){ P.src='ig3d'; P.objects=g(function(){return IG3D.objects();})||[]; }
  return P; }
/* коротко для старшей модели: задача, шаг и объекты (без геометрии) */
function brief(P){ P=P||page(); return {src:P.src,task:P.task?String(P.task).slice(0,80):null,dz:P.dz,v:P.v,step:P.step,n:P.n,g:P.g,tid:P.tid,solo:P.solo||undefined,
  objects:(P.objects||[]).filter(function(o){return o.type!=='point'||(P.objects.length<40);}).slice(0,60).map(function(o){return {id:o.id,type:o.type,name:o.name,step:o.step,kind:o.kind||null};})}; }

/* ── 2. какой объект просят ── */
function low(q){ return ' '+String(q||'').toLowerCase().replace(/ё/g,'е')+' '; }
/* имена: греческие буквы (и словами), латинские AB/ABC/K₁ (кириллица-двойники → латиница), «пл-ть» */
function names(q){ var s=String(q||''), out={greek:[],lat:[],pt:[]}, m;
  var re=new RegExp('(^|[^A-Za-zА-Яа-я])(['+GRK+'])([₀-₉0-9]?)(?![A-Za-zА-Яа-я])','g');
  while((m=re.exec(s))) out.greek.push(m[2]+(m[3]?(SUB[m[3]]||m[3]):''));
  var w=low(q); Object.keys(GW).forEach(function(k){ if(new RegExp('(^|\\s)'+k+'\\S*').test(w)) out.greek.push(GW[k]); });
  var re2=/(^|[^A-Za-zА-Яа-яЁё0-9])([A-ZАВСДЕКМНОРТХФ](?:[₀-₉0-9]?)(?:[A-ZАВСДЕКМНОРТХФ][₀-₉0-9]?){0,3})(?![A-Za-zА-Яа-яЁё])/g;
  while((m=re2.exec(s))){ var cyr=/[А-Я]/.test(m[2]), t=m[2].replace(/[А-Я]/g,function(c){return LAT[c]||c;}).replace(/[0-9]/g,function(d){return SUB[d];}); var L=t.replace(/[₀-₉]/g,'');
    /* одна кириллическая заглавная («А почему?», «В 3D») — не точка, если перед ней нет слова «точка» */
    if(cyr&&L.length<2&&!/точк\S*\s*$/i.test(s.slice(0,m.index+m[1].length))) continue;
    if(L.length>=2) out.lat.push(t); else out.pt.push(t); }
  return out; }
var TW=[
  ['trace',/(^|\s)(след\S*|h₀|f₀|h0|f0)(\s|$)/],
  ['nv',/(натуральн\S* (величин|вид)\S*|натуралк\S*|истинн\S* (величин|вид|длин)\S*|(^|\s)нв(\s|$)|в натуральную)/],
  ['section',/(^|\s)(сечени\S*|разрез\S*|сечен\S*)(\s|$)/],
  ['intersection',/(пересечени\S*|пересека\S*|линия встречи|общ\S* лини\S*)/],
  ['plane',/(плоскост\S*|(^|\s)пл-?т\S*|(^|\s)плоск(\s|$)|посредник\S*|(^|\s)грань|(^|\s)грани(\s|$))/],
  ['surface',/(поверхност\S*|конус\S*|цилиндр\S*|сфер\S*|(^|\s)шар\S*|призм\S*|пирамид\S*|(^|\s)тор(\s|$)|(^|\s)тел[оа](\s|$)|детал\S*)/],
  ['line',/((^|\s)прям\S*|(^|\s)лини\S*|отрез\S*|горизонтал\S*|фронтал\S*|образующ\S*|(^|\s)ребр\S*|(^|\s)ребро|сторон\S*)/],
  ['point',/(^|\s)(точк\S*|точек|вершин\S*)/]];
function parse(q){ var s=low(q), N=names(q), T={}, m;
  TW.forEach(function(x){ if(x[1].test(s)) T[x[0]]=1; });
  /* «плоскость проекций», «на π₁» — это не объект задачи, а плоскость проекций */
  var proj=/плоскост\S* проекци/.test(s)&&!/(сигм|[ΣΓΔ])/.test(s); if(proj) delete T.plane;
  var pi=null; if((m=/(π|пи|п)\s*([₁₂₃123])(?![0-9])/.exec(s))) pi={'₁':1,'1':1,'₂':2,'2':2,'₃':3,'3':3}[m[2]];
  else if(/горизонтальн\S* (след|плоскост\S* проекци)/.test(s)) pi=1; else if(/фронтальн\S* (след|плоскост\S* проекци)/.test(s)) pi=2;
  var step=null; if((m=/шаг\S*\s*(?:№\s*)?(\d{1,2})/.exec(s))) step=+m[1];
  /* указание на объект страницы: «эта / этот / эту», «вот», «тут», «на этом шаге» (голое «это» — не указание: «горизонталь — это что?») */
  var ref=/(^|\s)(эт(а|у|от|ой|ом|и|их)|вот|данн\S*|текущ\S*|здесь|тут|ту же)(\s|$)/.test(s)||/на (этом|текущем|данном) шаге/.test(s)?'this':null;
  /* тип объекта: главное — по смыслу, имя уточняет */
  var type=null, also=[];
  if(T.trace) type='trace';
  else if(T.nv) type='nv';
  else if(T.section) type='section';
  else if(T.intersection&&(T.plane||T.surface||T.point||/(где|линия|линию|линии|найди|покажи)/.test(s))) type='intersection';
  else if(T.plane||N.greek.length||(N.lat.some(function(x){return x.replace(/[₀-₉]/g,'').length>=3;})&&/(плоск|треугольн|грань|abc)/.test(s))) type='plane';
  else if(T.surface) type='surface';
  else if(T.line||N.lat.length) type='line';
  else if(T.point||N.pt.length) type='point';
  if(type==='section'&&T.surface) also.push('surface'); if(type==='nv'&&/треугольн|плоск|грань|фигур/.test(s)) also.push('plane');
  if(type==='nv'&&/отрез|прям|ребр/.test(s)) also.push('line');
  if(!type) return null;
  var name=type==='plane'||type==='trace'?(N.greek[0]||N.lat.filter(function(x){return x.replace(/[₀-₉]/g,'').length>=3;})[0]||null)
    :type==='line'||type==='nv'?(N.lat[0]||null):type==='point'?(N.pt[0]||null):null;
  var surf=(/(конус)/.exec(s)||/(цилиндр)/.exec(s)||/(сфер|шар)/.exec(s)||/(призм)/.exec(s)||/(пирамид)/.exec(s)||[])[1]||null;
  return {type:type,also:also,name:name,ref:ref,step:step,pi:pi,surf:surf,proj:proj,many:/(^|\s)(какие|все|обе|оба|перечисли|список)(\s|$)/.test(s),why:/(почему|зачем|отчего)/.test(s),projecting:/проецирующ/.test(s),
    what:/(что за|что это|какая|какой|какое|что такое|объясни)/.test(s)}; }

/* ── 3. выбрать объект из списка страницы ── */
var srt=function(t){return String(t).split('').sort().join('');};
function fits(o,R){ var t=R.type;
  if(t==='plane') return o.type==='plane';
  if(t==='trace') return o.type==='trace'||(o.type==='plane'&&false);
  if(t==='section') return o.type==='line'&&o.kind==='section';
  if(t==='intersection') return o.type==='line'&&(o.kind==='intersection'||o.kind==='section');
  if(t==='surface') return o.type==='surface';
  if(t==='line') return o.type==='line'&&!(o.kind==='section'||o.kind==='intersection');
  if(t==='point') return o.type==='point';
  if(t==='nv') return o.type==='plane'||o.type==='line';
  return false; }
function nameOk(o,nm){ if(!nm) return true; var a=String(o.name||'').replace(/[′″‴\s]/g,''), b=String(nm).replace(/[′″‴\s]/g,'');
  if(a===b) return true; if(o.type==='plane'&&/^[A-Z]{3,4}$/.test(b)&&srt(a)===srt(b)) return true; if(o.type==='line'&&/^[A-Z][₀-₉]?[A-Z][₀-₉]?$/.test(b)){ var m=/^([A-Z][₀-₉]?)([A-Z][₀-₉]?)$/.exec(b); if(m&&a===m[2]+m[1]) return true; }
  if(o.type==='trace'&&(a.indexOf(b)>=0||o.plane===b)) return true; return false; }
function resolve(R,P){ if(!R||!P||!P.objects||!P.objects.length) return null; var L=P.objects.filter(function(o){return fits(o,R);});
  /* след на π₁ / π₂ */
  if(R.type==='trace'&&R.pi) L=L.filter(function(o){return R.pi===1?o.kind==='h0'||o.kind==='tr':o.kind==='f0';});
  if(R.type==='trace'&&R.name) L=L.filter(function(o){return o.plane===R.name||nameOk(o,R.name);});
  /* следа нет отдельным объектом, но есть плоскость со следами — покажем её следы */
  if(R.type==='trace'&&!L.length){ var pl=P.objects.filter(function(o){return o.type==='plane'&&(!R.name||nameOk(o,R.name));}); if(pl.length===1) return {pick:pl[0],traces:true}; if(pl.length) return {cands:rank(pl,R,P).slice(0,3),traces:true}; }
  /* линии пересечения нет (прямая ∩ поверхность / плоскость) — точки пересечения K… шага группой */
  if(R.type==='intersection'&&!L.length){ var K=P.objects.filter(function(o){return o.type==='point'&&/^K/.test(o.name);}); if(K.length){ var mxs=Math.max.apply(null,K.map(function(o){return o.step||0;}));
      return {pick:{id:'grp:'+K.map(function(o){return o.name;}).join(','),type:'point',name:K.map(function(o){return o.name;}).join(' и '),step:mxs,text:'Здесь ищут не линию, а точки пересечения: '+K.map(function(o){return o.name;}).join(' и ')+' — общие точки прямой и поверхности (плоскости). '+(K[0].text||'').replace(/^Точка \S+\. /,'')}}; } }
  if(R.surf&&R.type==='surface') { var S2=L.filter(function(o){return String(o.name).indexOf(R.surf)>=0;}); if(S2.length) L=S2; }
  if(R.name&&R.type!=='trace'){ var N=L.filter(function(o){return nameOk(o,R.name);}); return N.length?{pick:N[0]}:null; }
  if(!L.length) return null;
  if(R.many&&L.length>1) return {cands:rank(L,R,P).slice(0,3)};
  var k=R.step||(R.ref?P.step:null);
  if(k!=null){ var at=L.filter(function(o){return o.step===k;}); if(at.length===1) return {pick:at[0]}; if(at.length>1) return {cands:rank(at,R,P).slice(0,3)};
    var before=L.filter(function(o){return o.step<=k;}); if(before.length===1) return {pick:before[0]}; if(before.length) L=before; }
  if(L.length===1) return {pick:L[0]};
  /* без указаний: на текущем шаге один такой объект — он */
  if(P.step!=null){ var now=L.filter(function(o){return o.step===P.step;}); if(now.length===1) return {pick:now[0]}; }
  return {cands:rank(L,R,P).slice(0,3)}; }
/* кандидаты: ближе к текущему шагу, новее, с именем-буквой */
function rank(L,R,P){ var k=P.step||0; return L.slice().sort(function(a,b){ var da=Math.abs((a.step||0)-k), db=Math.abs((b.step||0)-k); if(da!==db) return da-db; return (b.step||0)-(a.step||0); }); }

/* ── 4. показать в 3D ── */
function where3d(){ if(window.STAGE&&g(function(){return STAGE.state();})) return 'stage'; if(window.TASK3D&&g(function(){return TASK3D.isOpen();})) return 'task3d'; if(window.IG3D&&g(function(){return IG3D.ready();})) return 'ig3d'; return null; }
function show(id,o){ o=o||{}; var w=where3d(), r=null;
  if(/^grp:/.test(id)){ var ns=id.slice(4).split(','); if(w==='stage') return g(function(){return STAGE.highlight(ns);}); if(w==='task3d') return g(function(){return TASK3D.highlight(ns);});
    var ap=playerApi(); if(ap&&ap.open3d){ g(function(){ ap.open3d({points:ns}); }); return {pending:true}; } return null; }
  if(w==='stage') r=g(function(){return STAGE.show(id,o);});
  else if(w==='task3d'){ r=g(function(){return TASK3D.show(id,o);}); if(r&&o.edge) g(function(){ TASK3D.view({edge:id}); }); }
  else if(w==='ig3d') r=g(function(){return IG3D.show(id);});
  else { var api=playerApi(); if(api&&api.open3d){ g(function(){ api.open3d(null); }); var n=0, t=setInterval(function(){ n++; if(window.TASK3D&&g(function(){return TASK3D.isOpen();})){ clearInterval(t); setTimeout(function(){ g(function(){ TASK3D.show(id,o); if(o.edge) TASK3D.view({edge:id}); }); },160); } else if(n>40) clearInterval(t); },60); return {pending:true}; } }
  return r; }
var HOV=null;
function hover(id,on){ var w=where3d(); if(!w) return false;
  if(on){ HOV=id; if(w==='stage') g(function(){ STAGE.highlight({planes:[id],lines:[id],surfaces:[id]}); }); else if(w==='task3d') g(function(){ TASK3D.highlight({planes:[id],lines:[id],surfaces:[id],traces:[id]}); }); return true; }
  if(HOV===id){ HOV=null; if(w==='stage') g(function(){ STAGE.highlight([]); }); else if(w==='task3d') g(function(){ TASK3D.highlight([]); }); } return true; }

window.MMS={page:page,brief:brief,parse:parse,names:names,resolve:resolve,show:show,hover:hover,use:use,where3d:where3d,player:playerApi};
})();
