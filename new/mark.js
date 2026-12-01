/* ═══════════ Знак агента (копия /new/, 01.12.2026, вечер) ═══════════
   Вместо желе-пузыря — спокойный знак: четырёхлучевая звезда в синих тонах (как у лучших агентов), без радуги, без глаз.
   Тот же интерфейс, что у jelly.js — JELLY.mount(canvas,{size}) → {poke, mood, shape, look, talk, lean, destroy, state},
   поэтому все места, где стоял Мармелад-желе (угол чертежа, конец разбора, окно агента), получают знак без правок.
   Покой — неподвижный кадр (ничего не грузит); «думаю» — медленный поворот и дыхание; «рад»/«говорю» — короткий отклик.
   Вне экрана и во фоновой вкладке не рисуется; prefers-reduced-motion — только неподвижный кадр. */
(function(){
'use strict';
var RM=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
function mount(cv,opt){
  opt=opt||{}; if(!cv||!cv.getContext) return null;
  var ctx=cv.getContext('2d'), raf=0, dead=false, vis=true, S={mood:'idle',until:0,pop:0,talk:0,rot:0,t0:performance.now()};
  function size(){ var r=cv.getBoundingClientRect(), d=Math.min(2,window.devicePixelRatio||1);
    cv.width=Math.max(8,Math.round(r.width*d)); cv.height=Math.max(8,Math.round(r.height*d)); }
  function star(cx,cy,R,k){ ctx.beginPath();
    for(var i=0;i<4;i++){ var a=i*Math.PI/2-Math.PI/2, b=a+Math.PI/2, m=a+Math.PI/4;
      var x0=cx+Math.cos(a)*R, y0=cy+Math.sin(a)*R, x1=cx+Math.cos(b)*R, y1=cy+Math.sin(b)*R, qx=cx+Math.cos(m)*R*k, qy=cy+Math.sin(m)*R*k;
      if(!i) ctx.moveTo(x0,y0); ctx.quadraticCurveTo(qx,qy,x1,y1); }
    ctx.closePath(); }
  function draw(now){
    var W=cv.width, H=cv.height, t=(now-S.t0)/1000; ctx.clearRect(0,0,W,H);
    var dark=document.documentElement.getAttribute('data-theme')==='dark';
    var think=S.mood==='think'||S.mood==='listen', breathe=think?Math.sin(t*2.4)*.05:0;
    var s=1+breathe+S.pop*.16+S.talk*.04*Math.sin(t*14);
    var R=Math.min(W,H)*.40*s, cx=W/2, cy=H/2;
    ctx.save(); ctx.translate(cx,cy); ctx.rotate(S.rot); ctx.translate(-cx,-cy);
    var g=ctx.createLinearGradient(cx-R,cy-R,cx+R,cy+R);
    g.addColorStop(0,dark?'#7FB6FF':'#3D8BFF'); g.addColorStop(.55,dark?'#4C8DFF':'#1E6FD9'); g.addColorStop(1,dark?'#6E7BFF':'#3A4FD8');
    star(cx,cy,R,.16); ctx.fillStyle=g; ctx.fill();
    /* малая звезда-искра — только у крупного знака */
    if(!opt.size&&Math.min(W,H)>90){ star(cx+R*.78,cy-R*.72,R*.22,.18); ctx.fillStyle=dark?'#9CC8FF':'#5AA8FF'; ctx.fill(); }
    ctx.restore(); }
  function frame(now){ raf=0; if(dead) return;
    var dt=1/60; if(S.until&&performance.now()>S.until){ S.mood='idle'; S.until=0; }
    var think=S.mood==='think'||S.mood==='listen';
    if(think) S.rot+=dt*1.6; else { var tgt=Math.round(S.rot/(Math.PI/2))*(Math.PI/2); S.rot+=(tgt-S.rot)*.12; if(Math.abs(tgt-S.rot)<.002) S.rot=tgt; }
    S.pop*=.9; S.talk*=.94;
    draw(performance.now());
    var busy=think||S.pop>.01||S.talk>.01||Math.abs(S.rot-Math.round(S.rot/(Math.PI/2))*(Math.PI/2))>.002;
    if(busy&&vis&&!document.hidden&&!RM) raf=requestAnimationFrame(frame); }
  function kick(){ if(!raf&&!dead){ if(RM){ draw(performance.now()); return; } raf=requestAnimationFrame(frame); } }
  size(); draw(performance.now());
  var ro=window.ResizeObserver?new ResizeObserver(function(){ size(); draw(performance.now()); }):null; if(ro) ro.observe(cv);
  var io=window.IntersectionObserver?new IntersectionObserver(function(es){ vis=es[0].isIntersecting; if(vis) kick(); }):null; if(io) io.observe(cv);
  var mo=window.MutationObserver?new MutationObserver(function(){ draw(performance.now()); }):null; if(mo) mo.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  var api={
    poke:function(){ S.pop=1; kick(); },
    mood:function(m,ms){ S.mood=m||'idle'; S.until=ms?performance.now()+ms:0; if(m==='happy') S.pop=1; kick(); },
    shape:function(){}, look:function(){}, lean:function(){},
    talk:function(){ S.talk=1; kick(); },
    get state(){ return {mood:S.mood,shape:'mark',glow:0}; },
    destroy:function(){ dead=true; if(raf) cancelAnimationFrame(raf); if(ro) ro.disconnect(); if(io) io.disconnect(); if(mo) mo.disconnect(); }
  };
  return api;
}
window.JELLY={mount:mount,shapes:['mark'],moods:['idle','listen','think','happy','sad'],mark:true};
})();
