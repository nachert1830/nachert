/* ═══ Мармелад · сцена построений (STAGE) — одно построение сразу в 3D и на эпюре, по шагам ═══
   Слева (на телефоне сверху) — пространство: плоскости π₁, π₂ (и π₃), предмет, проецирующие лучи. Ползунок «Раскрыть»
   поворачивает π₁ вокруг оси x вниз (и π₃ вокруг оси z) — пространственная картина на глазах превращается в эпюр (Монж).
   Справа — эпюр того же шага: проекции, линии связи, построения на чертеже (треугольник, новая ось, дуга вращения).
   Шаги: «что делаем» и «почему так»; новое на шаге — цветом результата. «Свои данные» — то же построение по своим координатам.
   Геометрия — new/mm/geo.js (GEO). Открывает Мармелад: STAGE.open(id, данные, {step}) или STAGE.open(готовое построение).
   Команды агента: STAGE.go(k), STAGE.unfold(0…1), STAGE.view('3d'|'ep'|'both'), STAGE.turn(yaw, pitch), STAGE.state(). */
(function(){
'use strict';
var G=function(){return window.GEO;};
var esc=function(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});};
var COL={main:'ink',aux:'#2f6bd8',res:'#d4322c',thin:'mut'};
var RM=function(){try{return matchMedia('(prefers-reduced-motion:reduce)').matches;}catch(e){return false;}};
var S=null;   /* {c:построение, k, u, uT, yaw, pit, zoom, view, el, cv, svg, raf, params} */

function cssv(n,d){ try{ var v=getComputedStyle(S.el).getPropertyValue(n).trim(); return v||d; }catch(e){ return d; } }
function color(c){ var x=COL[c||'main']||c; if(x==='ink') return cssv('--ink','#0f1a2b'); if(x==='mut') return cssv('--mut','#6b7385'); return x; }
/* шаги до k включительно: объекты с номером шага */
function upto(k){ var out=[]; S.c.steps.slice(0,k+1).forEach(function(st,i){ (st.add||[]).forEach(function(o){ out.push({o:o,i:i}); }); }); return out; }
function unfoldAt(k){ var u=0, key=S.c.unroll?'unroll':'unfold'; S.c.steps.slice(0,k+1).forEach(function(st){ if(st[key]!=null) u=st[key]; }); return u; }

/* ═══ 3D ═══ */
function rot1(p,u){ var t=u*Math.PI/2; return [p[0],p[1]*Math.cos(t),-p[1]*Math.sin(t)]; }   /* точка π₁ при раскрытии */
function rot3(p,u){ var t=u*Math.PI/2; return [-p[1]*Math.sin(t),p[1]*Math.cos(t),p[2]]; }   /* точка π₃ */
function cam(){ var cy=Math.cos(S.yaw), sy=Math.sin(S.yaw), cp=Math.cos(S.pit), sp=Math.sin(S.pit);
  return function(p){ var gx=-p[0], gy=p[2], gz=p[1], x1=gx*cy+gz*sy, z1=-gx*sy+gz*cy, y2=gy*cp-z1*sp; return [x1,-y2]; }; }
function bounds3(){ var lo=[0,0,0], hi=[0,0,0];
  var put=function(p){ if(!p) return; for(var i=0;i<3;i++){ if(p[i]<lo[i]) lo[i]=p[i]; if(p[i]>hi[i]) hi[i]=p[i]; } };
  S.c.steps.forEach(function(st){ (st.add||[]).forEach(function(o){ if(o.k==='pt') put(o.p); else if(o.k==='seg'){ put(o.a); put(o.b); } else if(o.k==='crv'||o.k==='pln') (o.p||[]).forEach(put); else if(o.k==='wire') o.l.forEach(function(l){ l.forEach(put); }); else if(o.k==='mwire') o.f(1).forEach(function(l){ l.forEach(put); }); }); });
  return {lo:lo,hi:hi}; }
function draw3d(){ if(!S) return; var cv=S.cv; if(!cv||S.view==='ep') return; var r=cv.getBoundingClientRect(), dpr=Math.min(2,window.devicePixelRatio||1), W=Math.max(10,r.width), H=Math.max(10,r.height);
  if(cv.width!==Math.round(W*dpr)||cv.height!==Math.round(H*dpr)){ cv.width=Math.round(W*dpr); cv.height=Math.round(H*dpr); }
  var g=cv.getContext('2d'); g.setTransform(dpr,0,0,dpr,0,0); g.clearRect(0,0,W,H);
  /* развёртка: ползунок разворачивает поверхность, плоскости проекций стоят */
  var mu=S.c.unroll?S.u:0, u=S.c.unroll?0:S.u, pr=cam(), b=S.b3, pad=12, xs=[b.lo[0]-pad,b.hi[0]+pad], ym=Math.max(b.hi[1],20)+pad, zm=Math.max(b.hi[2],20)+pad, zlo=Math.min(b.lo[2],0)-4, ylo=Math.min(b.lo[1],0)-4;
  var all=upto(S.k), has3=all.some(function(x){return x.o.k==='pt'&&/3/.test(x.o.pl||'');});
  /* масштаб: по рамке плоскостей в раскрытом и нераскрытом виде */
  var corners=[]; [[xs[0],0,zlo],[xs[1],0,zlo],[xs[0],0,zm],[xs[1],0,zm],[xs[0],ym,0],[xs[1],ym,0],[xs[0],ylo,0]].forEach(function(p){ corners.push(pr(p)); if(p[2]===0) corners.push(pr(rot1(p,u))); });
  if(has3){ corners.push(pr(rot3([0,ym,zm],u)),pr(rot3([0,ym,zlo],u))); }
  var mn=[1e9,1e9], mx=[-1e9,-1e9]; corners.forEach(function(q){ mn[0]=Math.min(mn[0],q[0]); mn[1]=Math.min(mn[1],q[1]); mx[0]=Math.max(mx[0],q[0]); mx[1]=Math.max(mx[1],q[1]); });
  var sc=Math.min((W-28)/(mx[0]-mn[0]),(H-28)/(mx[1]-mn[1]))*S.zoom, ox=W/2-(mn[0]+mx[0])/2*sc, oy=H/2-(mn[1]+mx[1])/2*sc;
  var P=function(p){ var q=pr(p); return [ox+q[0]*sc,oy+q[1]*sc]; };
  var poly=function(pts,fill,stroke,lw,dash){ g.beginPath(); pts.forEach(function(p,i){ var q=P(p); if(i) g.lineTo(q[0],q[1]); else g.moveTo(q[0],q[1]); }); if(fill){ g.closePath(); g.fillStyle=fill; g.fill(); }
    if(stroke){ g.strokeStyle=stroke; g.lineWidth=lw||1; g.setLineDash(dash||[]); g.stroke(); g.setLineDash([]); } };
  var ink=color('main'), mut=color('thin'), acc=cssv('--acc','#6b4cf6');
  /* плоскости проекций */
  g.globalAlpha=1; poly([[xs[0],0,zlo],[xs[1],0,zlo],[xs[1],0,zm],[xs[0],0,zm]],'rgba(107,76,246,.07)','rgba(107,76,246,.35)',1);
  poly([[xs[0],ylo,0],[xs[1],ylo,0],[xs[1],ym,0],[xs[0],ym,0]].map(function(p){return rot1(p,u);}),'rgba(47,107,216,.07)','rgba(47,107,216,.35)',1);
  if(has3) poly([[0,ylo,zlo],[0,ym,zlo],[0,ym,zm],[0,ylo,zm]].map(function(p){return rot3(p,u);}),'rgba(19,136,90,.06)','rgba(19,136,90,.35)',1);
  poly([[xs[0]-4,0,0],[xs[1]+4,0,0]],null,ink,1.4);
  g.font='600 12px system-ui,sans-serif'; g.fillStyle=mut; var lx=P([xs[1]+6,0,0]); g.fillText('x',lx[0]-2,lx[1]+14);
  var l2=P([xs[1],0,zm]); g.fillText('π₂',l2[0]+4,l2[1]+14); var l1=P(rot1([xs[1],ym,0],u)); g.fillText('π₁',l1[0]+4,l1[1]-4);
  if(has3){ var l3=P(rot3([0,ym,zm],u)); g.fillText('π₃',l3[0]+4,l3[1]+14); }
  var cur=function(i){return i===S.k;};
  /* каркасы и посредники */
  if(mu>0.02) all=all.filter(function(x){ return !(x.i===0&&(x.o.k==='wire'||x.o.k==='crv'||x.o.k==='seg')); });   /* разворачиваем — исходное тело убираем */
  all.forEach(function(x){ var o=x.o; if(o.k==='wire') o.l.forEach(function(l){ poly(l,null,mut,0.6); }); else if(o.k==='pln') poly(o.p,'rgba(212,50,44,.09)','rgba(212,50,44,.4)',1);
    else if(o.k==='mwire'&&mu>0.02){ var L=o.f(mu); L.forEach(function(l){ poly(l,null,ink,0.9); }); if(L.res) poly(L.res,null,color('res'),2.2); } });
  /* проекции на плоскостях */
  var proj=function(pts,v,col,lw,vis1,vis2){ if(/1/.test(v)) runs(pts.map(function(p){return rot1([p[0],p[1],0],u);}),vis1,col,lw);
    if(/2/.test(v)) runs(pts.map(function(p){return [p[0],0,p[2]];}),vis2,col,lw); };
  var runs=function(pts,vis,col,lw){ if(!vis){ poly(pts,null,col,lw); return; } var i=0; while(i<pts.length-1){ var v=vis[i], j=i; while(j<pts.length-1&&vis[j]===v) j++; poly(pts.slice(i,j+1),null,col,lw,v?null:[4,3]); i=j; } };
  all.forEach(function(x){ var o=x.o, c=color(cur(x.i)&&o.c!=='thin'?(o.c||'res'):o.c), lw=cur(x.i)?1.6:1.1;
    g.globalAlpha=0.7;
    if(o.k==='seg'&&o.v!==''&&(o.v||'12')) proj([o.a,o.b],o.v||'12',c,lw);
    if(o.k==='crv'&&o.v!=='') proj(o.closed?o.p.concat([o.p[0]]):o.p,o.v||'12',c,lw,o.vis1&&(o.closed?o.vis1.concat([o.vis1[0]]):o.vis1),o.vis2&&(o.closed?o.vis2.concat([o.vis2[0]]):o.vis2));
    g.globalAlpha=1; });
  /* предмет в пространстве */
  all.forEach(function(x){ var o=x.o, c=color(cur(x.i)?(o.c==='thin'?'thin':o.c==='main'?'main':'res'):o.c), lw=cur(x.i)?2.6:1.8;
    if(o.k==='seg'&&o.sp!==false) poly([o.a,o.b],null,c,lw,o.dash?[6,4]:null);
    if(o.k==='crv') poly(o.closed?o.p.concat([o.p[0]]):o.p,null,c,lw,o.dash?[6,4]:null); });
  /* точки: в пространстве, проецирующие лучи, проекции, звенья линии связи */
  var seen={};
  all.forEach(function(x){ var o=x.o; if(o.k!=='pt') return; var p=o.p, key=o.n+p.join(','), c=color(cur(x.i)?'res':o.c||'main'), pl=o.pl==null?'12':o.pl, s=seen[key]||(seen[key]={pl:'',i:x.i,o:o}); s.pl+=pl; if(cur(x.i)) s.cur=1; s.c=c; });
  var crowd=Object.keys(seen).length>6;   /* много точек — лучи и проекции в 3D только у точек текущего шага */
  Object.keys(seen).forEach(function(key){ var s=seen[key], p=s.o.p, c=s.c, n=s.o.n; if(crowd&&!s.cur) s.pl='';
    var dot=function(q,r,col){ var a=P(q); g.beginPath(); g.arc(a[0],a[1],r,0,7); g.fillStyle=col; g.fill(); return a; };
    var label=function(a,t,col){ g.fillStyle=col; g.font=(s.cur?'700 ':'600 ')+'13px system-ui,sans-serif'; g.fillText(t,a[0]+5,a[1]-5); };
    if(/1/.test(s.pl)){ var p1=[p[0],p[1],0]; g.globalAlpha=Math.max(0,1-u*1.4); poly([p,p1],null,mut,1,[3,3]); g.globalAlpha=1;
      poly([[p[0],0,0],rot1(p1,u)],null,mut,0.9,[2,3]); label(dot(rot1(p1,u),2.6,c),n+'′',c); }
    if(/2/.test(s.pl)){ var p2=[p[0],0,p[2]]; poly([p,p2],null,mut,1,[3,3]); poly([p2,[p[0],0,0]],null,mut,0.9,[2,3]); label(dot(p2,2.6,c),n+'″',c); }
    if(/3/.test(s.pl)){ var p3=[0,p[1],p[2]]; g.globalAlpha=Math.max(0,1-u*1.4); poly([p,p3],null,mut,1,[3,3]); g.globalAlpha=1; label(dot(rot3(p3,u),2.6,c),n+'‴',c); }
    var a=dot(p,s.cur?4.2:3.4,c); label(a,n,c); });
  /* объекты, которые показывает Помощник: плоскость — полупрозрачно с контуром, подписью и следами; прямая — толсто; точка — кольцом */
  if(S.hlo&&S.hlo.length&&u<0.05){ var HC='#d4322c'; S.hlo.forEach(function(o){ g.globalAlpha=1;
    if(o.type==='plane'&&o.poly){ poly(o.big||o.poly,'rgba(212,50,44,.16)',HC,2); (o.traces||[]).forEach(function(t){ poly([t.a,t.b],null,HC,2.4,[8,4]); var q=P(t.b); g.fillStyle=HC; g.font='700 13px system-ui,sans-serif'; g.fillText(t.l,q[0]+5,q[1]-5); }); }
    else if(o.a&&o.b) poly([o.a,o.b],null,HC,3.4);
    else if(o.p&&o.p.length>1) poly(o.closed?o.p.concat([o.p[0]]):o.p,null,HC,3.2);
    else if(o.at){ var q0=P(o.at); g.beginPath(); g.arc(q0[0],q0[1],11,0,7); g.strokeStyle=HC; g.lineWidth=2.4; g.stroke(); }
    if(o.lp&&o.name){ var q=P(o.lp); g.fillStyle=HC; g.font='700 15px system-ui,sans-serif'; g.fillText(o.name,q[0]+6,q[1]-6); } }); }
  g.globalAlpha=1; void acc; }
/* ═══ объекты построения для Помощника (new/mm/scene.js): точки, прямые, плоскости, следы, поверхности, сечения — с шагом ═══ */
var GRK='ΣΓΔΘΛΦΨΩαβγμ';
function pkind(n){ var L=Math.hypot(n[0],n[1],n[2])||1, z=n.map(function(v){return Math.abs(v)/L<1e-6;});
  if(z[0]&&z[1]) return {code:'H',name:'горизонтальная плоскость уровня (∥ π₁)'}; if(z[0]&&z[2]) return {code:'F',name:'фронтальная плоскость уровня (∥ π₂)'}; if(z[1]&&z[2]) return {code:'P',name:'профильная плоскость уровня (∥ π₃)'};
  if(z[2]) return {code:'hp',name:'горизонтально-проецирующая (⟂ π₁)'}; if(z[1]) return {code:'fp',name:'фронтально-проецирующая (⟂ π₂)'}; if(z[0]) return {code:'pp',name:'профильно-проецирующая (⟂ π₃)'}; return {code:'g',name:'плоскость общего положения'}; }
function objects(){ if(!S) return []; if(S.objs&&S.objs.c===S.c) return S.objs.L; var c=S.c, L=[], V=G()&&G().v, sub3=function(a,b){return [a[0]-b[0],a[1]-b[1],a[2]-b[2]];}, crs3=function(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];};
  var pts={}, txt=function(i){ var st=c.steps[i]||{}; return st.t||''; }, near=function(a,b){ return Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])<1e-6; }, nameAt=function(p){ for(var k in pts) if(near(pts[k].p,p)) return k; return null; };
  c.steps.forEach(function(st,i){ (st.add||[]).forEach(function(o){ if(o.k==='pt'&&!pts[o.n]){ pts[o.n]={p:o.p,step:i+1}; L.push({id:'pt:'+o.n,type:'point',name:o.n,step:i+1,at:o.p}); } }); });
  var seen={};
  c.steps.forEach(function(st,i){ var gk=(/([ΣΓΔΘΛΦΨΩ])/.exec(st.t||'')||[])[1];
    (st.add||[]).forEach(function(o,j){
      if(o.k==='seg'){ var a=nameAt(o.a), b=nameAt(o.b), tr=/^([hf])₀$/.exec(o.lab||'');
        if(tr){ L.push({id:'tr:'+o.lab+'ABC',type:'trace',name:o.lab,plane:'ABC',kind:tr[1]+'0',step:i+1,a:o.a,b:o.b}); return; }
        var nm=o.lab||(a&&b?a+b:null); if(!nm||seen['ln:'+nm]) return; seen['ln:'+nm]=1; L.push({id:'ln:'+nm,type:'line',name:nm,step:i+1,a:o.a,b:o.b,kind:G()?G().lineKind(o.a,o.b).name:null}); }
      else if(o.k==='pln'){ var nm2=o.lab||gk||'Σ', n=crs3(sub3(o.p[1],o.p[0]),sub3(o.p[2],o.p[0])); if(seen['pl:'+nm2]) return; seen['pl:'+nm2]=1;
        var cc=o.p.reduce(function(s,p){return [s[0]+p[0]/o.p.length,s[1]+p[1]/o.p.length,s[2]+p[2]/o.p.length];},[0,0,0]);
        L.push({id:'pl:'+nm2,type:'plane',name:nm2,step:i+1,poly:o.p,lp:cc,nv:n,kind:pkind(n)}); }
      else if(o.k==='crv'&&o.closed){ var ns=o.p.length<=4?o.p.map(nameAt):[]; if(ns.length>=3&&ns.every(Boolean)){ var nm3=ns.join(''); if(seen['pl:'+nm3]) return; seen['pl:'+nm3]=1; var n3=crs3(sub3(o.p[1],o.p[0]),sub3(o.p[2],o.p[0]));
          L.push({id:'pl:'+nm3,type:'plane',name:nm3,step:i+1,poly:o.p,lp:o.p[0],nv:n3,kind:pkind(n3),closed:1}); return; }
        if(o.c==='res'&&!seen.sec){ seen.sec=1; L.push({id:'cv:sec',type:'line',kind:/пересечени/.test(c.title)?'intersection':'section',name:/пересечени/.test(c.title)?'линия пересечения':'сечение',step:i+1,p:o.p,closed:1,lp:o.p[0]}); } }
      else if(o.k==='crv'&&o.c==='res'&&!seen.cv){ seen.cv=1; L.push({id:'cv:1',type:'line',kind:/пересечени/.test(c.title)?'intersection':'section',name:/пересечени/.test(c.title)?'линия пересечения':'сечение',step:i+1,p:o.p,lp:o.p[0]}); }
      else if(o.k==='wire'&&!seen.sf){ seen.sf=1; var sn=(/(конус|цилиндр|сфер)/.exec(c.title||'')||[])[1]; L.push({id:'sf:1',type:'surface',name:sn==='сфер'?'сфера':sn||'поверхность',step:i+1,lp:o.l[0]&&o.l[0][0]}); } }); });
  /* следы плоскости треугольника — её объекты */
  L.forEach(function(o){ if(o.type==='plane'&&o.closed) o.traces=L.filter(function(t){return t.type==='trace';}).map(function(t){return {l:t.name,a:t.a,b:t.b};}); });
  L.forEach(function(o){ var w=o.step?'Появляется на шаге '+o.step+': «'+txt(o.step-1)+'».':'';
    o.text=o.type==='plane'?'Плоскость '+o.name+' — '+o.kind.name+'. '+w:o.type==='trace'?o.name+' — '+(o.kind==='h0'?'горизонтальный след плоскости (линия пересечения с π₁)':'фронтальный след плоскости (линия пересечения с π₂)')+'. '+w
      :o.type==='line'&&o.kind&&o.a?'Прямая '+o.name+' — '+o.kind+'. '+w:o.type==='point'?'Точка '+o.name+'. '+w:(o.name.charAt(0).toUpperCase()+o.name.slice(1))+'. '+w; });
  S.objs={c:c,L:L}; return L; }
var pub=function(o){ return {id:o.id,type:o.type,name:o.name,step:o.step,kind:o.kind&&o.kind.code||o.kind||null,plane:o.plane||null,text:o.text}; };
function objRef(r){ var L=objects(); if(!r) return null; r=String(r.id||r.name||r); var srt=function(t){return t.split('').sort().join('');}; return L.filter(function(o){return o.id===r;})[0]||L.filter(function(o){return o.name===r;})[0]||L.filter(function(o){return o.type==='plane'&&srt(o.name)===srt(r);})[0]||null; }
function edgeDir(o){ var n=o.nv, L=Math.hypot(n[0],n[1],n[2])||1; if(Math.abs(n[2])/L<1e-6) return [0,0,1]; if(Math.abs(n[1])/L<1e-6) return [0,1,0]; var h=[n[1],-n[0],0]; return Math.hypot(h[0],h[1])<1e-9?[1,0,0]:h; }
function show(id,o){ o=o||{}; var x=objRef(id); if(!x) return null; if(x.step&&S.k<x.step-1) go(x.step-1); S.hlo=[x]; if(o.edge&&x.nv) view({edge:x.id}); frame(); return pub(x); }
function view(v){ if(!S) return false; var x=v&&objRef(v.edge||v.plane); if(!x||!x.nv) return false; var d=v.edge?edgeDir(x):x.nv; S.orbit=false; setAuto(false); camTo(camOf({dir:d})); if(S.view==='ep') setView('both'); return true; }

/* ═══ эпюр (SVG) ═══ */
function items2d(k){ var out=[], pts={}, E=G();
  upto(k).forEach(function(x){ var o=x.o, cur=x.i===k;
    if(o.k==='pt'){ var key=o.n+o.p.join(','), s=pts[key]||(pts[key]={o:o,pl:'',cur:false,c:o.c}); s.pl+=(o.pl==null?'12':o.pl); if(cur){ s.cur=true; s.c='res'; } }
    else if(o.k==='seg'){ var v=o.v==null?'12':o.v; if(/1/.test(v)) out.push({t:'l',p:[E.e1(o.a),E.e1(o.b)],c:o.c,cur:cur,lab:o.lab?o.lab+'′':null,dash:o.dash}); if(/2/.test(v)) out.push({t:'l',p:[E.e2(o.a),E.e2(o.b)],c:o.c,cur:cur,lab:o.lab?(o.lab==='Σ″'?o.lab:o.lab+'″'):null,dash:o.dash}); }
    else if(o.k==='crv'){ var v2=o.v==null?'12':o.v, pp=o.closed?o.p.concat([o.p[0]]):o.p, cl=function(a){return a&&(o.closed?a.concat([a[0]]):a);};
      if(/1/.test(v2)) out.push({t:'l',p:pp.map(E.e1),vis:cl(o.vis1),c:o.c,cur:cur,dash:o.dash}); if(/2/.test(v2)) out.push({t:'l',p:pp.map(E.e2),vis:cl(o.vis2),c:o.c,cur:cur,dash:o.dash}); }
    else if(o.k==='ep'){ if(o.t==='seg') out.push({t:'l',p:[o.a,o.b],c:o.c,cur:cur,lab:o.lab}); else if(o.t==='pt') out.push({t:'p',p:o.p,n:o.n,c:o.c,cur:cur}); } });
  var any3=false;
  Object.keys(pts).forEach(function(key){ var s=pts[key], p=s.o.p, n=s.o.n, a1=E.e1(p), a2=E.e2(p), a3=E.e3(p);
    if(/1/.test(s.pl)&&/2/.test(s.pl)) out.unshift({t:'l',p:[a2,a1],c:'thin',link:1});
    if(/3/.test(s.pl)){ any3=true; out.unshift({t:'l',p:[a2,a3],c:'thin',link:1}); out.unshift({t:'l',p:[a1,[p[1],p[1]],a3],c:'thin',link:1}); out.push({t:'p',p:a3,n:n+'‴',c:s.c,cur:s.cur}); }
    if(/1/.test(s.pl)) out.push({t:'p',p:a1,n:n+'′',c:s.c,cur:s.cur}); if(/2/.test(s.pl)) out.push({t:'p',p:a2,n:n+'″',c:s.c,cur:s.cur}); });
  /* совпавшие проекции (конкурирующие точки) — одна подпись «3″ (4″)» */
  var P=out.filter(function(x){return x.t==='p';}), gone=new Set();
  P.forEach(function(a,i){ if(gone.has(a)) return; P.slice(i+1).forEach(function(b){ if(!gone.has(b)&&Math.hypot(a.p[0]-b.p[0],a.p[1]-b.p[1])<0.6){ a.n+=' ('+b.n+')'; a.cur=a.cur||b.cur; gone.add(b); } }); });
  out=out.filter(function(x){return !gone.has(x);});
  out.any3=any3; return out; }
function bbox2(){ var mn=[0,0], mx=[0,0], put=function(q){ if(!q||!isFinite(q[0])) return; mn[0]=Math.min(mn[0],q[0]); mn[1]=Math.min(mn[1],q[1]); mx[0]=Math.max(mx[0],q[0]); mx[1]=Math.max(mx[1],q[1]); };
  var L=items2d(S.c.steps.length-1); L.forEach(function(it){ if(it.t==='l') it.p.forEach(put); else put(it.p); }); return {mn:mn,mx:mx,any3:L.any3}; }
function drawEp(){ if(!S.svg||S.view==='3d') return; var B=S.b2, w=B.mx[0]-B.mn[0], h=B.mx[1]-B.mn[1], pad=Math.max(w,h)*0.08+8, x0=B.mn[0]-pad, y0=B.mn[1]-pad, W=w+2*pad, H=h+2*pad, fs=Math.max(W,H)/34;
  var L=items2d(S.k), o=[], ink=color('main');
  var pth=function(p){return p.map(function(q,i){return (i?'L':'M')+q[0].toFixed(2)+' '+q[1].toFixed(2);}).join(' ');};
  o.push('<line x1="'+x0+'" y1="0" x2="'+(x0+W)+'" y2="0" stroke="'+ink+'" stroke-width="1.4" vector-effect="non-scaling-stroke"/>');
  o.push('<text x="'+(x0+fs*0.3)+'" y="'+(-fs*0.4)+'" font-size="'+fs+'" fill="'+color('thin')+'" font-style="italic">x</text>');
  if(L.any3||B.any3){ o.push('<line x1="0" y1="'+y0+'" x2="0" y2="'+(y0+H)+'" stroke="'+ink+'" stroke-width="1" vector-effect="non-scaling-stroke"/>');
    var m=Math.max(B.mx[0],B.mx[1]); o.push('<line x1="0" y1="0" x2="'+m+'" y2="'+m+'" stroke="'+color('thin')+'" stroke-width=".8" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>'); }
  L.forEach(function(it){ var c=color(it.cur&&!it.link&&it.c!=='thin'?(it.c==='main'?'main':'res'):it.c), lw=it.link?0.8:it.cur?2.4:it.c==='thin'?0.9:1.6;
    if(it.t==='l'){ if(it.vis){ var i=0; while(i<it.p.length-1){ var v=it.vis[i], j=i; while(j<it.p.length-1&&it.vis[j]===v) j++;
          o.push('<path d="'+pth(it.p.slice(i,j+1))+'" fill="none" stroke="'+c+'" stroke-width="'+lw+'" vector-effect="non-scaling-stroke"'+(v?'':' stroke-dasharray="5 3"')+'/>'); i=j; } }
      else o.push('<path d="'+pth(it.p)+'" fill="none" stroke="'+c+'" stroke-width="'+lw+'" vector-effect="non-scaling-stroke"'+(it.dash||it.link?' stroke-dasharray="'+(it.link?'2 3':'5 3')+'"':'')+'/>');
      if(it.lab){ var a=it.p[0], b=it.p[it.p.length-1]; o.push('<text x="'+((a[0]+b[0])/2+fs*0.2)+'" y="'+((a[1]+b[1])/2-fs*0.3)+'" font-size="'+(fs*0.9)+'" fill="'+c+'" font-style="italic">'+esc(it.lab)+'</text>'); } }
    else { o.push('<circle cx="'+it.p[0]+'" cy="'+it.p[1]+'" r="'+(fs*(it.cur?0.2:0.15))+'" fill="'+c+'"/>');
      o.push('<text x="'+(it.p[0]+fs*0.25)+'" y="'+(it.p[1]-fs*0.25)+'" font-size="'+fs+'" fill="'+c+'" font-style="italic"'+(it.cur?' font-weight="700"':'')+'>'+esc(it.n)+'</text>'); } });
  S.svg.setAttribute('viewBox',[x0,y0,W,H].map(function(v){return v.toFixed(2);}).join(' '));
  S.svg.innerHTML=o.join(''); }

/* ═══ окно ═══ */
function frame(){ if(!S) return; draw3d(); drawEp(); }
function animate(){ cancelAnimationFrame(S.raf); var from=S.u, to=S.uT, t0=0, dur=RM()?1:700;
  var step=function(now){ if(!S) return; if(!t0) t0=now; var x=Math.min(1,(now-t0)/dur), e=x<.5?2*x*x:1-Math.pow(-2*x+2,2)/2; S.u=from+(to-from)*e; if(S.rg) S.rg.value=Math.round(S.u*100); draw3d(); if(x<1) S.raf=requestAnimationFrame(step); };
  S.raf=requestAnimationFrame(step); }
function caption(){ var st=S.c.steps[S.k]||{}, n=S.c.steps.length, last=S.k===n-1;
  S.el.querySelector('.stg-cap').innerHTML='<span class="stg-k">Шаг '+(S.k+1)+' из '+n+'</span><p>'+esc(st.t)+'</p>'+(st.why?'<p class="stg-why"><b>Почему так:</b> '+esc(st.why)+'</p>':'')+(st.camWhy&&S.auto?'<p class="stg-cam">🎥 '+esc(st.camWhy)+'</p>':'')+
    (last?'<p class="stg-ans"><b>Ответ:</b> '+esc(S.c.answer.text)+'</p>':'');
  S.el.querySelector('[data-s=prev]').disabled=S.k===0; S.el.querySelector('[data-s=next]').disabled=last;
  S.el.querySelector('.stg-dots').innerHTML=S.c.steps.map(function(_,i){return '<i class="'+(i<S.k?'done':i===S.k?'on':'')+'"></i>';}).join(''); }
function go(k){ if(!S) return; S.k=Math.max(0,Math.min(S.c.steps.length-1,k)); var t=unfoldAt(S.k); if(!S.manual&&t!==S.uT){ S.uT=t; animate(); } var st=S.c.steps[S.k]||{}; if(S.auto&&st.cam){ S.orbit=false; camTo(camOf(st.cam)); } caption(); frame(); try{ window.TRACK&&TRACK('stage',{id:S.c.id,k:S.k}); }catch(e){} }
function setView(v){ if(!S) return; S.view=v; S.el.dataset.view=v; S.el.querySelectorAll('[data-v]').forEach(function(b){ b.setAttribute('aria-pressed',String(b.dataset.v===v)); }); setTimeout(frame,0); }
function close(){ if(!S) return; clearTimeout(S.pt); cancelAnimationFrame(S.raf); cancelAnimationFrame(S.raf2); window.removeEventListener('resize',frame); document.removeEventListener('keydown',S.key); S.el.remove(); if(S.unlock) S.unlock(); S=null; }
function load(c,params,id){ S.hlo=[]; S.objs=null; S.c=c; S.id=id||c.id; S.params=params||{}; S.k=0; S.b3=bounds3(); S.b2=bbox2(); S.u=unfoldAt(0); S.uT=S.u; S.manual=false; if(S.rg) S.rg.value=Math.round(S.u*100); var ul=S.el.querySelector('.stg-u span'); if(ul) ul.textContent=c.unroll?'Развернуть':'Раскрыть';
  S.el.querySelector('.stg-tt b').textContent=c.title; S.el.querySelector('.stg-tt span').textContent=c.given||''; go(0); }
function open(id,params,o){ o=o||{}; if(!G()) return false; var c=typeof id==='object'&&id&&id.steps?id:G().build(id,params||{}); if(!c||!c.steps||!c.steps.length) return false;
  if(!S){ S={yaw:0.62,pit:0.42,zoom:1,view:o.view||'both',auto:true,base:{yaw:0.62,pit:0.42}};
    var el=S.el=document.createElement('div'); el.className='mm-stage'; el.setAttribute('role','dialog'); el.setAttribute('aria-modal','true'); el.setAttribute('aria-label','Построение в 3D и на эпюре'); el.dataset.view=S.view;
    el.innerHTML='<div class="stg-box"><div class="stg-top"><div class="stg-tt"><b></b><span></span></div>'+
      '<div class="stg-seg" role="group" aria-label="Вид"><button type="button" data-v="3d">3D</button><button type="button" data-v="both">Оба</button><button type="button" data-v="ep">Эпюр</button></div>'+
      '<button type="button" class="stg-auto" data-s="auto" aria-pressed="true" title="Помощник сам поворачивает пространство по объяснению">🎥 Помощник ведёт</button><button type="button" class="stg-x" aria-label="Закрыть">✕</button></div>'+
      '<div class="stg-panes"><div class="stg-3d"><canvas aria-label="Пространство: тяни — крутить"></canvas><span class="stg-hint">тяни — крутить · колесо — масштаб</span></div><div class="stg-ep"><svg role="img" aria-label="Эпюр" preserveAspectRatio="xMidYMid meet"></svg></div></div>'+
      '<div class="stg-cap" aria-live="polite"></div>'+
      '<div class="stg-ctl"><button type="button" data-s="play" class="pri" aria-pressed="false">▶ Расскажи</button><button type="button" data-s="prev" aria-label="Предыдущий шаг">◀</button><div class="stg-dots"></div><button type="button" data-s="next" aria-label="Следующий шаг">Дальше ▶</button>'+
      '<label class="stg-u"><span>Раскрыть</span><input type="range" min="0" max="100" value="0" aria-label="Раскрыть плоскости в эпюр"></label></div>'+
      '<form class="stg-own"><input maxlength="160" placeholder="Спроси или скажи: «покрути», «вид сверху», «вдоль AB», A(20;30;40)…" aria-label="Вопрос или свои данные"><button>→</button></form></div>';
    document.body.appendChild(el); S.cv=el.querySelector('canvas'); S.svg=el.querySelector('svg'); S.rg=el.querySelector('.stg-u input');
    var lockY=window.scrollY||0, bs=document.body.style, prev={pos:bs.position,top:bs.top,w:bs.width,ov:bs.overflow}; bs.position='fixed'; bs.top=(-lockY)+'px'; bs.width='100%'; bs.overflow='hidden';
    S.unlock=function(){ bs.position=prev.pos; bs.top=prev.top; bs.width=prev.w; bs.overflow=prev.ov; window.scrollTo(0,lockY); };
    el.querySelector('.stg-x').onclick=close; el.addEventListener('click',function(e){ if(e.target===el) close(); });
    el.querySelector('[data-s=prev]').onclick=function(){ go(S.k-1); }; el.querySelector('[data-s=next]').onclick=function(){ go(S.k+1); };
    el.querySelectorAll('[data-v]').forEach(function(b){ b.onclick=function(){ setView(b.dataset.v); }; });
    S.rg.addEventListener('input',function(){ S.manual=true; cancelAnimationFrame(S.raf); S.u=S.rg.value/100; draw3d(); });
    el.querySelector('.stg-own').onsubmit=function(e){ e.preventDefault(); var inp=this.querySelector('input'), q=inp.value.trim(); if(!q) return;
      /* 1. команда камере — 2. свои данные — 3. вопрос Мармеладу (ответ под шагом, построение — сюда же) */
      var c=window.MM&&MM.camCmd?MM.camCmd(q):null; if(c){ cmd(c); inp.value=''; return; }
      var p=G().parse(q), w=G().which(q), has=Object.keys(p).some(function(k){return /^[A-Z]$/.test(k);})||p.phi!=null||p.surf;
      if(has||w&&w.id!==S.id&&w.sc>=2){ var nid=(w&&w.id)||S.id, c2=G().build(nid,Object.assign({},w&&w.id!==S.id?{}:S.params,p)); if(c2&&c2.steps.length){ load(c2,p,nid); inp.value=''; return; } }
      var a=window.MM&&MM.ask(q,{where:'stage:'+S.id}), box=S.el.querySelector('.stg-cap');
      if(a){ var st=(a.actions||[]).filter(function(x){return x.do&&x.do.t==='stage';})[0]; if(st&&st.do.id!==S.id){ load(G().build(st.do.id,st.do.params||{}),st.do.params,st.do.id); }
        else box.insertAdjacentHTML('beforeend','<div class="stg-mm"><b>'+esc(a.t)+'</b>'+(a.d||'')+'</div>'); }
      else box.insertAdjacentHTML('beforeend','<div class="stg-mm">Не нашёл ответа на это здесь. Спроси меня в окне на странице — подключу старшую модель.</div>');
      inp.value=''; };
    var drag=null; S.cv.addEventListener('pointerdown',function(e){ drag={x:e.clientX,y:e.clientY}; S.tw=null; S.orbit=false; setAuto(false); try{ S.cv.setPointerCapture(e.pointerId); }catch(_){} });
    S.cv.addEventListener('pointermove',function(e){ if(!drag) return; S.yaw+=(e.clientX-drag.x)*0.01; S.pit=Math.max(-1.4,Math.min(1.4,S.pit+(e.clientY-drag.y)*0.01)); drag={x:e.clientX,y:e.clientY}; draw3d(); });
    var end=function(){ drag=null; }; S.cv.addEventListener('pointerup',end); S.cv.addEventListener('pointercancel',end);
    S.cv.addEventListener('dblclick',function(){ S.zoom=1; setAuto(true); camTo(camOf((S.c.steps[S.k]||{}).cam||'iso')); });
    S.cv.addEventListener('wheel',function(e){ e.preventDefault(); S.zoom=Math.max(0.4,Math.min(3,S.zoom*(e.deltaY<0?1.1:1/1.1))); draw3d(); },{passive:false});
    S.key=function(e){ if(e.key==='Escape') close(); else if(e.key==='ArrowRight'&&e.target.tagName!=='INPUT') go(S.k+1); else if(e.key==='ArrowLeft'&&e.target.tagName!=='INPUT') go(S.k-1); };
    document.addEventListener('keydown',S.key); window.addEventListener('resize',frame); setView(S.view);
    el.querySelector('[data-s=play]').onclick=function(){ play(!S.play); };
    el.querySelector('[data-s=prev]').addEventListener('click',function(){ play(false); }); el.querySelector('[data-s=next]').addEventListener('click',function(){ play(false); });
    el.querySelector('[data-s=auto]').onclick=function(){ var on=!S.auto; S.orbit=false; setAuto(on); if(on) camTo(camOf((S.c.steps[S.k]||{}).cam||'iso')); caption(); };
    S.raf2=requestAnimationFrame(director); }
  load(c,params,typeof id==='string'?id:c.id); if(o.step!=null) go(o.step-1); if(o.view) setView(o.view); if(o.play) play(true);
  return true; }
/* ═══ режиссёр: Мармелад сам ведёт камеру по объяснению ═══
   на шаге с ракурсом (geo.js: cam, camWhy) — плавный поворот туда, откуда видно главное; между шагами — лёгкое покачивание,
   чтобы читался объём. Студент крутит сам — режиссёр уступает; «Мармелад ведёт» — вернуть. Без анимации при reduced-motion. */
var HOME={yaw:0.62,pit:0.42};
function camOf(c){ if(!c) return null; if(c==='iso'||c==='home') return {yaw:HOME.yaw,pit:HOME.pit}; if(c==='front') return {yaw:0,pit:0.06}; if(c==='top') return {yaw:0,pit:1.45};
  if(c==='left') return {yaw:Math.PI/2,pit:0.06}; if(c==='right') return {yaw:-Math.PI/2,pit:0.06};
  if(c.yaw!=null) return {yaw:c.yaw,pit:c.pit!=null?c.pit:HOME.pit};
  var d=c.dir; if(!d) return null; var g=[-d[0],d[2],d[1]], L=Math.hypot(g[0],g[1],g[2]); if(L<1e-9) return null; g=g.map(function(v){return v/L;}); if(g[1]<0) g=g.map(function(v){return -v;});
  return {yaw:Math.atan2(-g[0],g[2]),pit:Math.max(-1.45,Math.min(1.45,Math.asin(g[1])))}; }
function camTo(T,ms){ if(!S||!T) return; var A={yaw:S.yaw,pit:S.pit}, dy=T.yaw-A.yaw; dy=Math.atan2(Math.sin(dy),Math.cos(dy)); S.base={yaw:A.yaw+dy,pit:T.pit}; S.tw={a:A,b:S.base,t0:0,ms:RM()?1:(ms||1100)}; S.sw0=0; }
function director(now){ if(!S) return; var moved=false;
  if(S.tw){ if(!S.tw.t0) S.tw.t0=now; var x=Math.min(1,(now-S.tw.t0)/S.tw.ms), e=x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;
    S.yaw=S.tw.a.yaw+(S.tw.b.yaw-S.tw.a.yaw)*e; S.pit=S.tw.a.pit+(S.tw.b.pit-S.tw.a.pit)*e; moved=true; if(x>=1){ S.tw=null; S.sw0=now; } }
  else if(S.auto&&!RM()&&S.base){ if(!S.sw0) S.sw0=now; var t=(now-S.sw0)/1000, amp=Math.min(1,t/1.5)*(S.orbit?Math.PI:0.22);
    S.yaw=S.base.yaw+(S.orbit?((now-S.sw0)/1000)*0.6:amp*Math.sin(t*2*Math.PI/9)); S.pit=S.base.pit+(S.orbit?0:amp*0.25*Math.sin(t*2*Math.PI/13)); moved=true; }
  if(moved) draw3d(); S.raf2=requestAnimationFrame(director); }
function setAuto(on){ if(!S) return; S.auto=!!on; if(on){ S.base={yaw:S.yaw,pit:S.pit}; S.sw0=0; } var b=S.el.querySelector('[data-s=auto]'); if(b) b.setAttribute('aria-pressed',String(!!on)); }
/* команда камере словами/кнопкой: 'front'|'top'|'left'|'home'|{along:['A','B']}|'orbit'|'stop'|'in'|'out'|'unfold'|'fold' */
function cmd(c){ if(!S) return false; if(c==='orbit'){ setAuto(true); S.orbit=true; S.sw0=0; S.base={yaw:S.yaw,pit:S.pit}; return true; }
  if(c==='stop'){ S.orbit=false; if(S.play) play(false); setAuto(false); return true; } if(c==='in'){ S.zoom=Math.min(3,S.zoom*1.35); draw3d(); return true; } if(c==='out'){ S.zoom=Math.max(0.4,S.zoom/1.35); draw3d(); return true; }
  if(c==='unfold'||c==='fold'){ S.manual=true; S.uT=c==='unfold'?1:0; animate(); if(c==='unfold') camTo(camOf('front')); return true; }
  var T=null; if(c&&c.along){ var P=c.along.map(function(n){ var r=null; S.c.steps.forEach(function(st){ (st.add||[]).forEach(function(o){ if(o.k==='pt'&&o.n===n) r=o.p; }); }); return r; }); if(P[0]&&P[1]) T=camOf({dir:[P[1][0]-P[0][0],P[1][1]-P[0][1],P[1][2]-P[0][2]]}); }
  else T=camOf(c); if(!T) return false; S.orbit=false; setAuto(true); camTo(T); if(S.view==='ep') setView('both'); return true; }
/* «▶ Расскажи»: Мармелад сам листает шаги — время на шаг по длине объяснения (и голосом, если 🔊 включён) */
function play(on){ if(!S) return; clearTimeout(S.pt); S.play=!!on; var b=S.el.querySelector('[data-s=play]'); if(b){ b.textContent=on?'❚❚ Пауза':'▶ Расскажи'; b.setAttribute('aria-pressed',String(!!on)); }
  if(!on) return; setAuto(true); var tick=function(){ if(!S||!S.play) return; var st=S.c.steps[S.k]||{}, txt=(st.t||'')+' '+(st.why||'')+' '+(st.camWhy||'');
    try{ if(window.VOICE&&VOICE.on&&VOICE.on()) VOICE.speak('<p>'+esc(txt)+'</p>'); }catch(e){}
    S.pt=setTimeout(function(){ if(!S||!S.play) return; if(S.k>=S.c.steps.length-1){ play(false); return; } go(S.k+1); tick(); },Math.max(5500,Math.min(16000,txt.length*55))); };
  if(S.k>=S.c.steps.length-1) go(0); else { var st0=S.c.steps[S.k]||{}; if(st0.cam) camTo(camOf(st0.cam)); } tick(); }
window.STAGE={open:open,play:play,cmd:cmd,auto:setAuto,cam:function(){ return S?{yaw:S.yaw,pit:S.pit,auto:S.auto,orbit:!!S.orbit}:null; },close:close,go:function(k){go(k-1);},next:function(){go(S?S.k+1:0);},prev:function(){go(S?S.k-1:0);},
  unfold:function(u){ if(!S) return; S.manual=true; S.uT=Math.max(0,Math.min(1,u)); animate(); },
  view:setView,turn:function(yaw,pit){ if(!S) return; if(yaw!=null) S.yaw=yaw; if(pit!=null) S.pit=pit; draw3d(); },
  state:function(){ return S?{id:S.c.id,step:S.k+1,n:S.c.steps.length,u:S.u,view:S.view,answer:S.c.answer,given:S.c.given,title:S.c.title,hl:(S.hlo||[]).map(function(o){return o.id;})}:null; },
  objects:function(){ return objects().map(pub); },show:show,look:view,highlight:function(H){ if(!S) return []; var ids=Array.isArray(H)?H.map(function(n){return 'pt:'+n;}):[].concat(H.points||[]).map(function(n){return 'pt:'+n;}).concat(H.lines||[],H.planes||[],H.surfaces||[],H.traces||[]);
    S.hlo=ids.map(objRef).filter(Boolean); frame(); return S.hlo.map(function(o){return o.id;}); },
  has:function(id){ return !!(G()&&G()._B[id]); },list:function(){ return G()?G().list():[]; }};
})();
