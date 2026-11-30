/* Мармелад — тело ИИ-агента (копия /new/). Смесь двух эталонов docs/redesign/jelly-variants.html: тело «Мармелада» (матовое,
   в сахарной пудре, тень внутри снизу, мягкий широкий блик, крупные глаза) и свечение «Ауры» (цвет медленно переливается
   синий → фиолетовый → голубой, вокруг — мягкий ореол).
   Физика: контур из N точек на пружинах вокруг центра; точки тянутся к радиусу формы (blob drop square tri line point plane),
   соседи держат тело цельным. «Упругость мармелада»: толчок почти не мнёт край волной, а сплющивает всё тело — плотное
   покачивание с перехлёстом (пружина сплющивания слабо затухает).
   Настроение — свечение и мимика: idle — слабое, listen — ровное ярче, think — кольца изнутри и быстрый перелив,
   happy — вспышка, румянец, прыжок; sad — тускнеет и остывает.
   JELLY.mount(canvas, {size:'mini'}) → {poke(сила, угол), mood(имя, мс), shape(имя), look(x, y), talk(с), lean(x), destroy()}
   size:'mini' — для угла чертежа (56–72 px): без пола и колец, тело и лицо крупнее, меньше пудры.
   Вне экрана и во фоновой вкладке — пауза; prefers-reduced-motion — статичная поза (кадр рисуется только при смене настроения). */
(function(){
'use strict';
var TAU=Math.PI*2;
var RM=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
var CLEAN=true;   /* копия /new/: чистое желе — дизайн 30.11.2026 (стенд «Маскот»); false — прежний «Мармелад» в пудре */

/* радиус формы по углу (1 — круг); формы звёздные относительно центра, поэтому перетекают друг в друга без разрывов */
var SHAPES={
  blob:function(){return 1;},
  drop:function(a){var s=Math.sin(a);return 1+0.32*Math.pow(Math.max(0,-s),3)-0.06*Math.max(0,s);},   /* вершина капли вверху */
  square:function(a){var c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a)),n=5;return 0.9*Math.pow(Math.pow(c,n)+Math.pow(s,n),-1/n);},
  tri:function(a){var k=TAU/3,b=((a+Math.PI/2)%k+k)%k-k/2;return 0.62/Math.cos(b);},
  line:function(a){var c=Math.cos(a),s=Math.sin(a);return 1/Math.sqrt(c*c/1.9+s*s/0.012);},
  point:function(){return 0.3;},
  plane:function(a){var c=Math.cos(a),s=Math.sin(a),x=c+0.55*s;return 1/Math.sqrt(x*x/1.25+s*s/0.16);}   /* «плоскость»: сплющенный наклонный параллелограмм */
};
/* настроение → свечение (0…1), скорость перелива, насыщенность и тепло цвета */
var MOOD={idle:{g:0.35,spin:0.35,sat:1,warm:0},listen:{g:0.62,spin:0.5,sat:1,warm:0},think:{g:0.7,spin:1.6,sat:1,warm:0},
  happy:{g:0.95,spin:0.8,sat:1.08,warm:0.15},sad:{g:0.12,spin:0.15,sat:0.35,warm:-0.6}};
var hsl=function(h,s,l,a){return 'hsla('+(h|0)+','+Math.max(0,Math.min(100,s)).toFixed(0)+'%,'+Math.max(0,Math.min(100,l)).toFixed(0)+'%,'+(a==null?1:a)+')';};

function mount(cv,opt){
  opt=opt||{};
  var ctx=cv.getContext('2d'); if(!ctx) return null;
  var mini=opt.size==='mini', N=mini?40:72, SUG=mini?26:96;
  var r=new Float32Array(N), v=new Float32Array(N), T=new Float32Array(N), tmp=new Float32Array(N);
  for(var i=0;i<N;i++){r[i]=0.2;T[i]=1;}
  var S={shape:'blob',mood:'idle',sx:1,sy:1,vsx:0,vsy:0,y:0,vy:0,lean:0,vlean:0,tlean:0,ex:0,ey:0,blink:0,nextBlink:1+Math.random()*2.5,t:Math.random()*20,until:0,mouth:0.35,
    talk:0,glow:0.3,flash:0,spin:0.35,ph:Math.random()*TAU,sat:1,warm:0,ring:0};
  var W=0,H=0,dpr=1,raf=0,last=0,vis=true,dead=false,lookAt=null;
  /* пудра: точки в долях радиуса (золотой угол) — двигаются вместе с телом */
  var sug=[];for(i=0;i<SUG;i++) sug.push([i*2.39996+0.4,Math.sqrt((i+0.5)/SUG)*0.92,0.7+((i*37)%10)/10]);

  function size(){var b=cv.getBoundingClientRect();dpr=Math.min(2,window.devicePixelRatio||1);W=b.width;H=b.height;
    cv.width=Math.max(1,Math.round(W*dpr));cv.height=Math.max(1,Math.round(H*dpr));}
  function target(){var f=SHAPES[S.shape]||SHAPES.blob;for(var i=0;i<N;i++) T[i]=f(i/N*TAU);}
  target();

  /* шаг физики */
  function step(dt){
    S.t+=dt;
    var M=MOOD[S.mood]||MOOD.idle;
    /* жёсткий плотный контур: край держит форму, волна быстро гаснет — мармелад, а не вода */
    var k=S.mood==='think'?78:70, ten=S.shape==='line'||S.shape==='point'?34:40, damp=7.2;
    var breath=1+0.02*Math.sin(S.t*2.1);
    for(var i=0;i<N;i++){var a=r[(i+N-1)%N],b=r[(i+1)%N],wob=0;
      if(!RM){var ang=i/N*TAU;
        wob=0.01*Math.sin(ang*3+S.t*1.7)+0.006*Math.sin(ang*5-S.t*2.3);
        if(S.mood==='think') wob+=0.014*Math.sin(ang*6+S.t*7);
        if(S.mood==='listen') wob+=0.008*Math.sin(ang*4+S.t*5);}
      tmp[i]=k*(T[i]*breath+wob-r[i])+ten*(a+b-2*r[i])-damp*v[i];}
    for(i=0;i<N;i++){v[i]+=tmp[i]*dt;r[i]+=v[i]*dt;}
    /* сплющивание: тугая пружина со слабым затуханием — покачивание с перехлёстом */
    var gsy=S.mood==='sad'?0.86:S.mood==='happy'?1.03:1, gsx=S.mood==='sad'?1.1:1;
    S.vsx+=(120*(gsx-S.sx)-4.2*S.vsx)*dt;S.sx+=S.vsx*dt;
    S.vsy+=(120*(gsy-S.sy)-4.2*S.vsy)*dt;S.sy+=S.vsy*dt;
    /* объём сохраняется: сплющился по высоте — раздался вширь */
    S.sx+=(1/Math.max(0.6,S.sy)-S.sx)*Math.min(1,dt*10)*0.5;
    S.vy+=(-70*S.y-6*S.vy)*dt;S.y+=S.vy*dt;
    if(S.mood==='happy'&&S.y>-0.01&&S.vy>=-0.05&&S.t<S.until){S.vy=-2.4;S.vsy-=3.2;S.vsx+=2.6;}
    S.vlean+=(40*S.tlean-6*S.vlean-40*S.lean)*dt;S.lean+=S.vlean*dt;
    if(S.until&&S.t>S.until&&S.mood!=='idle'&&S.mood!=='listen'){S.mood='idle';S.until=0;M=MOOD.idle;}
    /* аура: свечение, перелив, тепло — плавно к цели настроения */
    var e=Math.min(1,dt*3);
    S.glow+=(M.g-S.glow)*e;S.spin+=(M.spin-S.spin)*e;S.sat+=(M.sat-S.sat)*e;S.warm+=(M.warm-S.warm)*e;
    S.ph+=dt*S.spin;S.flash=Math.max(0,S.flash-dt*1.6);
    S.ring=S.mood==='think'?Math.min(1,S.ring+dt*3):Math.max(0,S.ring-dt*2);
    /* глаза: к пальцу, при «думаю» — вверх, при «грустно» — вниз */
    var gx=0,gy=0;
    if(S.mood==='think'){gx=0.35*Math.sin(S.t*1.6);gy=-0.7;}
    else if(S.mood==='sad'){gx=0;gy=0.6;}
    else if(lookAt){var bb=cv.getBoundingClientRect(),cx=bb.left+bb.width/2,cy=bb.top+bb.height/2,dx=lookAt[0]-cx,dy=lookAt[1]-cy,d=Math.hypot(dx,dy)||1,m=Math.min(1,d/220);gx=dx/d*m;gy=dy/d*m;}
    else if(S.mood==='listen'){gy=0.75;gx=0.1;}
    else {gx=0.3*Math.sin(S.t*0.37);gy=0.15*Math.sin(S.t*0.23);}
    S.ex+=(gx-S.ex)*Math.min(1,dt*9);S.ey+=(gy-S.ey)*Math.min(1,dt*9);
    S.nextBlink-=dt;if(S.nextBlink<=0){S.blink=0.16;S.nextBlink=2.2+Math.random()*3.5;}
    if(S.blink>0) S.blink=Math.max(0,S.blink-dt);
    var gm=S.mood==='happy'?1:S.mood==='sad'?-0.8:S.mood==='think'?-0.1:0.35;S.mouth+=(gm-S.mouth)*Math.min(1,dt*6);
    if(S.talk>0) S.talk=Math.max(0,S.talk-dt);
  }
  /* статичная поза (prefers-reduced-motion): форма и свечение сразу в цели настроения */
  function settle(){var M=MOOD[S.mood]||MOOD.idle;for(var i=0;i<N;i++){r[i]=T[i];v[i]=0;}
    S.sx=S.mood==='sad'?1.1:1;S.sy=S.mood==='sad'?0.86:1;S.y=0;S.glow=M.g;S.sat=M.sat;S.warm=M.warm;S.flash=0;S.ring=0;S.blink=0;S.talk=0;
    S.mouth=S.mood==='happy'?1:S.mood==='sad'?-0.8:S.mood==='think'?-0.1:0.35;S.ex=0;S.ey=S.mood==='sad'?0.6:S.mood==='think'?-0.7:0;}

  function draw(){
    var dark=document.documentElement.getAttribute('data-theme')==='dark';
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);
    var R=Math.min(W,H)*(mini?0.36:0.33), cx=W/2, base=mini?H*0.5:H*0.5, cy=base+S.y*R*0.5;
    /* цвет: перелив синий → фиолетовый → голубой; грусть — остывает (серо-синий, тусклый), радость — теплее */
    var hb=228+Math.sin(S.ph)*26+Math.sin(S.ph*0.53)*12-S.warm*8, sat=88*S.sat, lit=dark?64:63;
    if(S.warm<0) lit+=S.warm*12;
    var glow=Math.min(1.2,S.glow+S.flash*0.8);
    /* ореол ауры — радиальным градиентом (дешевле shadowBlur); у чистого желе ореола нет */
    ctx.save();ctx.translate(cx,cy);if(CLEAN) ctx.globalAlpha=0;
    var gr=Math.min(W,H)*0.5*(0.97+0.03*Math.sin(S.t*2.2));   /* ореол не шире холста — без срезанных краёв */
    var g0=ctx.createRadialGradient(0,0,R*0.6,0,0,gr);
    g0.addColorStop(0,hsl(hb+20,sat+10,lit+4,(dark?0.72:0.75)*glow));g0.addColorStop(0.5,hsl(hb-10,sat,lit,(dark?0.28:0.3)*glow));g0.addColorStop(1,hsl(hb,sat,lit,0));
    ctx.fillStyle=g0;ctx.beginPath();ctx.arc(0,0,gr,0,TAU);ctx.fill();
    /* «думаю»: кольца-волны изнутри наружу */
    if(S.ring>0.01&&!mini){ctx.lineWidth=Math.max(1,R*0.022);
      for(var q=0;q<3;q++){var f=(S.t*0.7+q/3)%1,rr=R*0.5+f*(gr-R*0.5);ctx.strokeStyle=hsl(hb+30,sat+10,dark?78:70,S.ring*(1-f)*0.55);ctx.beginPath();ctx.arc(0,0,rr,0,TAU);ctx.stroke();}}
    ctx.restore();ctx.globalAlpha=1;
    /* тень на «полу» (не в мини) — меньше, когда в прыжке */
    if(!mini){var lift=Math.max(0,-S.y);ctx.save();ctx.translate(cx,base+R*1.08);ctx.scale(1,0.22);
      var sh=ctx.createRadialGradient(0,0,0,0,0,R*1.05);sh.addColorStop(0,dark?'rgba(0,0,0,.5)':'rgba(40,20,120,.24)');sh.addColorStop(1,'rgba(40,20,120,0)');
      ctx.fillStyle=sh;ctx.beginPath();ctx.arc(0,0,R*(1.05-0.35*Math.min(1,lift*2)),0,TAU);ctx.fill();ctx.restore();}
    /* контур: точки → сглаженная кривая */
    ctx.save();ctx.translate(cx,cy);ctx.rotate(S.lean*0.25);ctx.scale(S.sx,S.sy);
    var P=[];for(var i=0;i<N;i++){var a=i/N*TAU;P.push([Math.cos(a)*r[i]*R,Math.sin(a)*r[i]*R]);}
    function path(){ctx.beginPath();ctx.moveTo((P[0][0]+P[1][0])/2,(P[0][1]+P[1][1])/2);
      for(var i=1;i<=N;i++){var p=P[i%N],n=P[(i+1)%N];ctx.quadraticCurveTo(p[0],p[1],(p[0]+n[0])/2,(p[1]+n[1])/2);}ctx.closePath();}
    path();
    /* чистое желе (дизайн 30.11.2026): один голубой градиент, один блик, тёмные глаза — без пудры, ореола и переливов */
    if(CLEAN){ var cs=Math.max(0,Math.min(1,S.sat));
      var gb=ctx.createLinearGradient(0,-R,0,R);gb.addColorStop(0,hsl(214,95*cs,72+S.flash*8));gb.addColorStop(1,hsl(226,88*cs,54+S.flash*6));
      ctx.fillStyle=gb;ctx.fill();
      ctx.save();path();ctx.clip();ctx.globalAlpha=0.55;ctx.fillStyle='#fff';ctx.beginPath();ctx.ellipse(-R*0.38,-R*0.5,R*0.26,R*0.13,-0.55,0,TAU);ctx.fill();ctx.globalAlpha=1;ctx.restore();
      ctx.restore();
      if(S.shape==='line'||S.shape==='point') return;
      ctx.save();ctx.translate(cx,cy);ctx.rotate(S.lean*0.25);ctx.scale(S.sx,S.sy);
      var fz2=mini?1.32:1, ex2=S.ex*R*0.08, ey2=S.ey*R*0.06, eY=-R*0.05+ey2, gp=R*0.27*fz2, ew2=R*0.1*fz2, eh2=R*0.17*fz2*(S.blink>0?0.12:1);
      var ink2=hsl(232,70,16);
      if(S.mood==='happy'&&S.blink<=0){ ctx.strokeStyle=ink2;ctx.lineWidth=Math.max(1.4,ew2*0.8);ctx.lineCap='round';
        for(var sd2=-1;sd2<=1;sd2+=2){var x2=sd2*gp+ex2;ctx.beginPath();ctx.moveTo(x2-ew2*1.15,eY+eh2*0.2);ctx.quadraticCurveTo(x2,eY-eh2*1.15,x2+ew2*1.15,eY+eh2*0.2);ctx.stroke();} }
      else { ctx.fillStyle=ink2; for(var sd3=-1;sd3<=1;sd3+=2){ctx.beginPath();ctx.ellipse(sd3*gp+ex2,eY,ew2,eh2,0,0,TAU);ctx.fill();} }
      if(S.talk>0){ var op=Math.abs(Math.sin(S.t*16))*R*0.06; ctx.fillStyle=ink2;ctx.beginPath();ctx.ellipse(ex2,R*0.24*fz2+ey2*0.6,R*0.07*fz2,Math.max(1,op),0,0,TAU);ctx.fill(); }
      if(S.mouth>0.45){ctx.globalAlpha=Math.min(1,(S.mouth-0.45)*1.4)*0.5;ctx.fillStyle='#ff7896';
        ctx.beginPath();ctx.ellipse(-gp*1.85+ex2,R*0.16,R*0.13*fz2,R*0.07*fz2,0,0,TAU);ctx.fill();
        ctx.beginPath();ctx.ellipse(gp*1.85+ex2,R*0.16,R*0.13*fz2,R*0.07*fz2,0,0,TAU);ctx.fill();ctx.globalAlpha=1;}
      ctx.restore(); return; }
    /* тело: основа + три цветных пятна, медленно плывущих по кругу (перелив ауры без шва в центре) */
    ctx.fillStyle=hsl(hb,sat,lit);ctx.fill();
    ctx.save();path();ctx.clip();
    var BL=[[hb+42,sat-6,lit+2,0],[hb-30,sat+4,lit+8,2.1],[hb+14,sat,lit-4,4.2]];
    /* облегчённый режим (слабое устройство, кадры > 18 мс): одно цветное пятно вместо трёх и без внутренней тени */
    for(var bi=0;bi<(LITE?1:3);bi++){var B=BL[bi],ba=S.ph*0.8+B[3],bx=Math.cos(ba)*R*0.55,by=Math.sin(ba)*R*0.5,bg=ctx.createRadialGradient(bx,by,0,bx,by,R*1.05);
      bg.addColorStop(0,hsl(B[0],B[1],B[2],0.9));bg.addColorStop(1,hsl(B[0],B[1],B[2],0));ctx.fillStyle=bg;ctx.fillRect(-R*1.4,-R*1.4,R*2.8,R*2.8);}
    ctx.restore();
    ctx.save();path();ctx.clip();
    /* матовый объём: край темнее, без стеклянного блеска */
    var vol=ctx.createRadialGradient(-R*0.15,-R*0.2,R*0.2,0,0,R*1.15);vol.addColorStop(0,'rgba(255,255,255,0)');vol.addColorStop(1,hsl(hb+14,70,dark?22:30,0.32));
    ctx.fillStyle=vol;ctx.fillRect(-R*1.4,-R*1.4,R*2.8,R*2.8);
    /* тень внутри снизу */
    if(!LITE){var lo=ctx.createRadialGradient(0,R*1.15,0,0,R*1.15,R*1.15);lo.addColorStop(0,hsl(hb+30,80,18,0.42));lo.addColorStop(1,hsl(hb+30,80,18,0));
    ctx.fillStyle=lo;ctx.fillRect(-R*1.4,-R*1.4,R*2.8,R*2.8);}
    /* мягкий широкий блик */
    var hi=ctx.createRadialGradient(-R*0.32,-R*0.48,0,-R*0.32,-R*0.48,R*0.78);hi.addColorStop(0,'rgba(255,255,255,'+(0.5+S.flash*0.3)+')');hi.addColorStop(0.5,'rgba(255,255,255,.16)');hi.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=hi;ctx.fillRect(-R*1.4,-R*1.4,R*2.8,R*2.8);
    /* сахарная пудра: точки на своих местах тела — деформируются вместе с ним */
    ctx.fillStyle=dark?'rgba(255,255,255,.38)':'rgba(255,255,255,.5)';var ds=Math.max(1,R*(mini?0.03:0.015));
    for(var j=0;j<sug.length;j++){var s=sug[j],ai=((s[0]%TAU)/TAU*N)|0,rr2=r[ai]*R*s[1];ctx.fillRect(Math.cos(s[0])*rr2,Math.sin(s[0])*rr2,ds*s[2],ds*s[2]);}
    /* вспышка радости */
    if(S.flash>0.01){ctx.fillStyle='rgba(255,255,255,'+(S.flash*0.28)+')';ctx.fillRect(-R*1.4,-R*1.4,R*2.8,R*2.8);}
    ctx.restore();
    /* край в пудре */
    ctx.lineWidth=Math.max(1,R*0.022);ctx.strokeStyle='rgba(255,255,255,'+(dark?0.22:0.32)+')';path();ctx.stroke();
    ctx.restore();
    /* лицо: прячется, когда желе стало прямой или точкой */
    if(S.shape==='line'||S.shape==='point') return;
    ctx.save();ctx.translate(cx,cy);ctx.rotate(S.lean*0.25);ctx.scale(S.sx,S.sy);
    var fz=mini?1.32:1, ex=S.ex*R*0.09, ey=S.ey*R*0.07, eyY=-R*0.06+ey, gap=R*0.32*fz, ew=R*0.16*fz, eh=R*0.195*fz*(S.blink>0?0.12:1)*(S.mood==='happy'?0.9:1);
    var ink=hsl(hb+20,60,12);
    for(var sd=-1;sd<=1;sd+=2){var x=sd*gap+ex;
      ctx.fillStyle='#fff';ctx.beginPath();ctx.ellipse(x,eyY,ew,eh,0,0,TAU);ctx.fill();
      if(S.blink<=0){ctx.fillStyle=ink;ctx.beginPath();ctx.ellipse(x+S.ex*ew*0.36,eyY+S.ey*eh*0.36,ew*0.6,eh*0.6,0,0,TAU);ctx.fill();
        ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x+S.ex*ew*0.36-ew*0.22,eyY+S.ey*eh*0.36-eh*0.24,ew*0.2,0,TAU);ctx.fill();
        ctx.globalAlpha=0.7;ctx.beginPath();ctx.arc(x+S.ex*ew*0.36+ew*0.2,eyY+S.ey*eh*0.36+eh*0.2,ew*0.08,0,TAU);ctx.fill();ctx.globalAlpha=1;}}
    /* рот: улыбка ↔ грусть; при ответе — «говорит» */
    var mw=R*0.17*fz, my=R*0.26*fz+ey*0.6, mc=S.mouth*R*0.11, open=S.talk>0?Math.abs(Math.sin(S.t*16))*R*0.07:0;
    ctx.strokeStyle=ink;ctx.lineWidth=Math.max(1.4,R*0.045);ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(ex-mw,my);ctx.quadraticCurveTo(ex,my+mc+open,ex+mw,my);
    if(open>0.5){ctx.quadraticCurveTo(ex,my-open*0.3,ex-mw,my);ctx.fillStyle=ink;ctx.fill();}
    ctx.stroke();
    /* румянец при радости */
    if(S.mouth>0.45){ctx.globalAlpha=Math.min(1,(S.mouth-0.45)*1.4);ctx.fillStyle=dark?'#ff9ec4':'#ff86b6';
      ctx.beginPath();ctx.ellipse(-gap-ew*0.35+ex,my-R*0.05,R*0.08*fz,R*0.042*fz,0,0,TAU);ctx.fill();
      ctx.beginPath();ctx.ellipse(gap+ew*0.35+ex,my-R*0.05,R*0.08*fz,R*0.042*fz,0,0,TAU);ctx.fill();ctx.globalAlpha=1;}
    ctx.restore();
  }
  var LITE=false,EMA=1/60,NF=0;
  function frame(t){raf=0;if(dead) return;
    if(RM){settle();draw();return;}
    var raw=(t-(last||t))/1000, dt=Math.min(0.033,raw);last=t;
    /* средняя длина кадра: дольше 18 мс полторы секунды подряд — облегчённый режим (tests/perf.js: процессор ×4) */
    if(raw>0&&raw<0.2){EMA=EMA*0.95+raw*0.05;if(++NF>90&&EMA>0.018&&!LITE)LITE=true;}
    step(dt/2);step(dt/2);draw();if(vis&&!document.hidden) raf=requestAnimationFrame(frame);}
  function kick(){if(!raf&&!dead&&vis){last=0;raf=requestAnimationFrame(frame);}}

  /* толчок: небольшая вмятина у точки касания + плотное сплющивание всего тела */
  function poke(f,ang){f=f==null?1:f;
    if(ang==null) ang=Math.random()*TAU;
    for(var i=0;i<N;i++){var d=Math.abs(((i/N*TAU-ang)%TAU+TAU+Math.PI)%TAU-Math.PI);v[i]-=f*1.1*Math.exp(-d*d*2.2);}
    var c=Math.cos(ang),s=Math.sin(ang);
    S.vsy-=f*2.6*Math.abs(s)+f*0.8;S.vsx+=f*2.2*Math.abs(s)-f*1.6*Math.abs(c);S.vlean+=f*c*1.2;kick();}
  function mood(m,ms){if(!MOOD[m]) return;S.mood=m;S.until=ms?S.t+ms/1000:0;
    if(m==='happy'){S.vy=-2.3;S.vsy-=3;S.talk=0.9;S.flash=1;}
    if(m==='sad'){poke(0.5,-Math.PI/2);}
    kick();}
  function shape(s){if(!SHAPES[s]) return;S.shape=s;target();poke(0.4);kick();}

  size();
  var ro=window.ResizeObserver?new ResizeObserver(function(){size();kick();}):null;if(ro) ro.observe(cv);
  var io=window.IntersectionObserver?new IntersectionObserver(function(es){vis=es[0].isIntersecting;if(vis) kick();}):null;if(io) io.observe(cv);
  var onMove=function(e){lookAt=[e.clientX,e.clientY];clearTimeout(S.lt);S.lt=setTimeout(function(){lookAt=null;},2500);kick();};
  if(!mini) document.addEventListener('pointermove',onMove,{passive:true});
  var onVis=function(){if(!document.hidden) kick();};document.addEventListener('visibilitychange',onVis);
  /* тема сменилась — перерисовать (в статичной позе цикла нет) */
  var mo=window.MutationObserver?new MutationObserver(function(){kick();}):null;if(mo) mo.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  /* ткнули — мармелад качнулся и обрадовался */
  var onDown=function(e){var b=cv.getBoundingClientRect(),a=Math.atan2(e.clientY-(b.top+b.height/2),e.clientX-(b.left+b.width/2));
    poke(1.2,a);if(S.mood==='idle') mood('happy',900);try{window.FX&&FX.buzz&&FX.buzz('light');}catch(_){}};
  if(!opt.noTouch) cv.addEventListener('pointerdown',onDown);
  /* появление: вырастает из точки */
  for(i=0;i<N;i++) r[i]=0.15;poke(0.2);kick();
  return {poke:poke,mood:mood,shape:shape,lean:function(x){S.tlean=x;kick();},look:function(x,y){lookAt=x==null?null:[x,y];kick();},talk:function(s){S.talk=s||0.8;kick();},
    get state(){return {mood:S.mood,shape:S.shape,glow:S.glow};},
    destroy:function(){dead=true;if(raf) cancelAnimationFrame(raf);if(ro) ro.disconnect();if(io) io.disconnect();if(mo) mo.disconnect();
      document.removeEventListener('pointermove',onMove);document.removeEventListener('visibilitychange',onVis);cv.removeEventListener('pointerdown',onDown);}};
}
window.JELLY={mount:mount,shapes:Object.keys(SHAPES),moods:Object.keys(MOOD)};
})();
