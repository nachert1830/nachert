/* Ставки на подготовке к ДЗ начерта (new/dzbets.js): e15-dzstuck, e16-dzq, e17-dzplan.
   node --test tests/dzbets.test.js
   Ветви, сигнал «застрял» (90 с простоя и «назад-вперёд» дважды за 60 с), отсутствие показа в off, одно свечение за раз, сбор вариантов (3 разных). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), path=require('path'), vm=require('vm');
const SRC=fs.readFileSync(path.join(__dirname,'..','new','dzbets.js'),'utf8');

const CAPS=['Фронтальная проекция A″ — на высоте z над осью x','Горизонтальная проекция A′ — на глубине y под осью','Обе — на одной линии связи ⟂ x','Проверь: подписи A′ и A″ стоят у своих точек'];
function fakeEl(){ const e={className:'',innerHTML:'',attrs:{},kids:[],ls:{},classes:new Set(),
  setAttribute(k,v){ e.attrs[k]=v; }, appendChild(c){ e.kids.push(c); return c; }, addEventListener(t,f){ e.ls[t]=f; }, querySelectorAll:()=>[], querySelector:()=>null,
  classList:{add:c=>e.classes.add(c),remove:c=>e.classes.delete(c)} }; return e; }
/* arms: {id: ветвь}; на кнопке «step» — ветвь шага (e16) берёт функцию stepArm(id,t,sd,k) */
function load(o){ o=o||{}; const arms=o.arms||{}, sent=[], glows=[], lk=[]; let vis='visible', canGlow=true, timers=[];
  const sb={ hash:'#/prep/ng2/point', };
  const LS={}, SS={}, mk=m=>({getItem:k=>k in m?m[k]:null,setItem:(k,v)=>{ m[k]=String(v); },removeItem:k=>{ delete m[k]; }});
  const sandbox={ localStorage:o.ls||mk(LS), sessionStorage:o.ss||mk(SS), location:{hash:'#/prep/ng2/point'}, addEventListener(){},
    setInterval:()=>0, setTimeout:f=>{ f(); return 0; },
    document:{ get visibilityState(){ return vis; }, createElement:()=>fakeEl(), getElementById:()=>null, head:{appendChild(){}}, documentElement:{classList:{toggle(){}}}, querySelector:()=>null },
    LAB:{ byId:id=>(o.noRec?null:(id in arms||o.stepArm)?{id}:null) },
    LABC:{ ev:(e,x)=>sent.push(Object.assign({e},x)), pick:id=>id in arms?arms[id]:null, on:id=>id in arms&&arms[id]==='on',
      stepPick:(id,t,sd,k)=>o.stepArm?o.stepArm(t,sd,k):null },
    TUTORGLOW:{ can:()=>canGlow&&!glows.some(g=>g.live), glow(g){ if(!canGlow||glows.some(x=>x.id===g.id)||glows.some(x=>x.live)) return false; g.live=true; glows.push(g); if(g.onShow) g.onShow(); return true; } },
    RK3T:{ sync(){}, lk:x=>lk.push(x) },
    PREP:o.PREP };
  sandbox.self=sandbox; sandbox.window=sandbox; vm.createContext(sandbox); vm.runInContext(SRC,sandbox);
  return {LS,SS,D:sandbox.DZBETS, sb:sandbox, sent, glows, lk, setVis:v=>{ vis=v; }, setCan:v=>{ canGlow=v; }}; }
const cur0={};
const base=(over)=>Object.assign({cur:cur0,k:'ng2',id:'point',i:1,N:4,last:false,done:false,caps:CAPS,title:'Точка по проекциям',task:{find:'построить A″ и A′',given:'A (20; 30; 15)'},why:'Две проекции задают точку.',nxt:{t:'Прямая'},solt:fakeEl(),sb:fakeEl(),adv(){}},over||{});
const ticks=(T,n)=>{ for(let i=0;i<n;i++) T.D._.tick(); };
const ev0=1; const ev=(T,e,a)=>T.sent.filter(x=>x.e===e&&(a==null||x.a===a));

test('сбор вариантов: верный из нужного шага, два неверных — подписи других шагов, все три разные', ()=>{
  const {D}=load(); const Q=D._.collect(CAPS,2,1,'sd1');
  assert.equal(Q.o.length,3); assert.equal(new Set(Q.o).size,3);
  assert.equal(Q.o[Q.c],D._.short(CAPS[2]),'верный — подпись шага 3');
  Q.o.forEach((t,i)=>{ if(i!==Q.c) assert.ok(CAPS.some((c,j)=>j!==2&&D._.short(c)===t),'неверный — из других шагов: '+t); });
  /* место верного зависит от зерна, но стабильно для одного зерна */
  assert.deepEqual(JSON.stringify(D._.collect(CAPS,2,1,'sd1')),JSON.stringify(Q));
  const pos=new Set(); for(let s=0;s<40;s++) pos.add(D._.collect(CAPS,2,1,'s'+s).c); assert.equal(pos.size,3,'верный бывает на любом месте');
  /* ещё не виденные шаги — первыми среди неверных */
  const Qn=D._.collect(CAPS,1,0,'zz'); assert.ok(Qn.o.includes(D._.short(CAPS[2]))&&Qn.o.includes(D._.short(CAPS[3])),'после текущего шага — неверные из будущих');
});
test('сбор вариантов: меньше трёх разных подписей — null; длинная подпись сокращается', ()=>{
  const {D}=load();
  assert.equal(D._.collect(['Один','Два'],0,0,'a'),null);
  assert.equal(D._.collect(['Один','Один','Один','Два'],3,0,'a'),null,'повторы не считаются разными');
  assert.equal(D._.collect(['Один','Один','Два','Три'],3,0,'a').o.length,3,'повтор пропускается, берутся другие');
  assert.equal(D._.collect(CAPS,9,0,'a'),null); assert.equal(D._.collect(null,0,0,'a'),null);
  const long='Строим проекцию точки на плоскость общего положения, для этого проводим линию связи, потом откладываем координату, затем проверяем';
  assert.ok(D._.short(long).length<=72&&/…$/.test(D._.short(long)));
});
test('«назад-вперёд» дважды за 60 с — сигнал; одна пара или медленно — нет', ()=>{
  const {D}=load(); const P=(a)=>D._.pairs(a.map(([t,d])=>({t:t*1000,d})),a[a.length-1][0]*1000);
  assert.equal(P([[0,-1],[5,1],[10,-1],[15,1]]),2);
  assert.equal(P([[0,-1],[5,1]]),1);
  assert.equal(P([[0,-1],[5,1],[50,-1],[70,1]]),1,'вторая пара позже 60 с от первого «назад»');
  assert.equal(P([[0,1],[5,1],[10,1]]),0);
});
test('e15 on: 90 с простоя → sig, show; нажатие → go и окно наставника; off — только sig', ()=>{
  const T=load({arms:{'e15-dzstuck':'on'}}); T.D.paint(base()); ticks(T,89);
  assert.equal(ev(T,'dzs').length,0,'до 90 с ничего'); assert.equal(T.glows.length,0);
  ticks(T,1);
  assert.equal(ev(T,'dzs','sig').length,1); assert.equal(ev(T,'dzs','show').length,1); assert.equal(T.glows.length,1);
  assert.equal(T.glows[0].text,'Застрял? Подскажу, что здесь строим');
  T.glows[0].onGo(); assert.equal(ev(T,'dzs','go').length,1); assert.equal(T.lk.length,1);
  assert.match(T.lk[0].q,/что здесь строим и зачем/i); assert.match(T.lk[0].h,/построить A″ и A′/); assert.match(T.lk[0].h,/Шаг \(2 из 4\)|Этот шаг \(2 из 4\)/);
  T.D.paint(base()); ticks(T,120); assert.equal(ev(T,'dzs','sig').length,1,'сигнал раз на вариант'); assert.equal(T.glows.length,1,'свечение раз на вариант');
});
test('e15 off: сигнал шлётся, показа нет — ни свечения, ни show/go/no', ()=>{
  const T=load({arms:{'e15-dzstuck':'off'}}); T.D.paint(base()); ticks(T,200);
  assert.equal(ev(T,'dzs','sig').length,1); assert.equal(ev(T,'dzs','show').length,0); assert.equal(T.glows.length,0);
  assert.equal(T.D.fab(),false,'звезды на странице нет');
});
test('e15: сигнал по «назад-вперёд» дважды; действие студента сбрасывает простой; вкладка не видна — таймер стоит', ()=>{
  const T=load({arms:{'e15-dzstuck':'on'}}); T.D.paint(base()); ticks(T,60);
  T.D.nav(-1); T.D.nav(1); ticks(T,2); assert.equal(ev(T,'dzs','sig').length,0,'одна пара — не сигнал');
  T.D.nav(-1); T.D.nav(1); ticks(T,1); assert.equal(ev(T,'dzs','sig').length,1); assert.equal(T.glows.length,1);
  const U=load({arms:{'e15-dzstuck':'on'}}); U.D.paint(base()); U.setVis('hidden'); ticks(U,500); U.setVis('visible'); ticks(U,80);
  assert.equal(ev(U,'dzs','sig').length,0,'500 с в скрытой вкладке не считаются'); ticks(U,10); assert.equal(ev(U,'dzs','sig').length,1);
  const V=load({arms:{'e15-dzstuck':'on'}}); V.D.paint(base()); ticks(V,89); V.D._.S.idle=0; ticks(V,89); assert.equal(ev(V,'dzs','sig').length,0);
});
test('одно свечение за раз: наставник занят — show нет, свечение дождётся; потом одно', ()=>{
  const T=load({arms:{'e15-dzstuck':'on'}}); T.setCan(false); T.D.paint(base()); ticks(T,95);
  assert.equal(ev(T,'dzs','sig').length,1); assert.equal(ev(T,'dzs','show').length,0); assert.equal(T.glows.length,0);
  T.setCan(true); ticks(T,3); assert.equal(T.glows.length,1); assert.equal(ev(T,'dzs','show').length,1);
  /* пока горит e15, e17 на последнем шаге не зажигается */
  const U=load({arms:{'e15-dzstuck':'on','e17-dzplan':'on'},PREP:{PLANS:{ng2:{skills:[{topic:'point',t:'Точка'},{topic:'line',t:'Прямая'}]}},status:()=>'new',TOPICS:{}}});
  U.D.paint(base()); ticks(U,95); assert.equal(U.glows.length,1);
  U.D.paint(base({i:3,last:true,done:true})); assert.equal(U.glows.length,1,'второго свечения нет, пока горит первое');
});
test('e15: без записи в LAB — ничего (ни sig)', ()=>{
  const T=load({noRec:true,arms:{}}); T.D.paint(base()); ticks(T,200); assert.equal(T.sent.length,0); assert.equal(T.glows.length,0);
});
test('e17: только on, только последний шаг засчитанного блока; тема — от движка повторения, иначе следующий навык', ()=>{
  const PREP={PLANS:{ng2:{skills:[{topic:'point',t:'Точка по проекциям'},{topic:'line',t:'Прямая общего положения'},{topic:'plane',t:'Плоскость следами'}]}},
    status:id=>id==='plane'?'due':'new',TOPICS:{}};
  const T=load({arms:{'e17-dzplan':'on'},PREP}); T.D.paint(base({i:1})); assert.equal(T.glows.length,0,'не последний шаг');
  T.D.paint(base({i:3,last:true,done:false})); assert.equal(T.glows.length,0,'блок ещё не засчитан');
  T.D.paint(base({i:3,last:true,done:true})); assert.equal(T.glows.length,1);
  assert.equal(T.glows[0].text,'Завтра повторим: Плоскость следами','тема — у которой подошёл срок повторения');
  assert.equal(T.D.fab(),true); assert.equal(ev(T,'dzp','show').length,1);
  T.glows[0].onGo(); assert.equal(ev(T,'dzp','go').length,1); assert.match(T.lk[0].h,/Плоскость следами/); assert.match(T.lk[0].h,/Завтра/);
  const U=load({arms:{'e17-dzplan':'on'},PREP:Object.assign({},PREP,{status:()=>'new'})}); U.D.paint(base({i:3,last:true,done:true}));
  assert.equal(U.glows[0].text,'Завтра повторим: Прямая','нет повторов — следующий навык');
  const O=load({arms:{'e17-dzplan':'off'},PREP}); O.D.paint(base({i:3,last:true,done:true})); assert.equal(O.glows.length,0); assert.equal(O.sent.length,0); assert.equal(O.D.fab(),false);
  const N=load({arms:{'e17-dzplan':'on'},PREP:Object.assign({},PREP,{status:()=>'new'})}); N.D.paint(base({i:3,last:true,done:true,nxt:null})); assert.equal(N.glows.length,0,'темы нет — тихо без свечения');
});
test('e16: none — ничего; next — на месте «Дальше» вопрос; why — строка под подписью; без трёх разных — нет вопроса и запись nq', ()=>{
  const A=load({stepArm:()=>'none'}); const a=base(); A.D.paint(a); assert.equal(a.sb.kids.length,0); assert.equal(a.solt.kids.length,0); assert.equal(ev(A,'dzq').length,0);
  const N=load({stepArm:()=>'next'}); const n=base({i:0}); N.D.paint(n);
  assert.equal(n.sb.kids.length,1); assert.equal(n.sb.kids[0].attrs['data-dzbq'],'next'); assert.match(n.sb.kids[0].innerHTML,/Что строим дальше\?/); assert.equal((n.sb.kids[0].innerHTML.match(/data-dzbo=/g)||[]).length,3);
  assert.match(n.sb.kids[0].innerHTML,/data-dzbskip/); assert.equal(ev(N,'dzq','show')[0].arm,'next');
  const Nl=base({i:3,last:true}); const NL=load({stepArm:()=>'next'}); NL.D.paint(Nl); assert.equal(Nl.sb.kids.length,0,'на последнем шаге «Дальше» нет — вопроса нет');
  const W=load({stepArm:()=>'why'}); const w=base({i:3,last:true}); W.D.paint(w); assert.equal(w.solt.kids.length,1); assert.equal(w.solt.kids[0].attrs['data-dzbq'],'why'); assert.match(w.solt.kids[0].innerHTML,/Почему так\?/);
  assert.equal(w.sb.kids.length,0,'кнопки шага не тронуты');
  const F=load({stepArm:()=>'why'}); const f=base({caps:['Один','Два','Три']}); f.caps=['Один','Один','Два']; F.D.paint(f);
  assert.equal(f.solt.kids.length,0); assert.deepEqual(ev(F,'dzq').map(x=>x.a),['nq']);
});
test('e16: тап по варианту — pick с ok, подсветка, шаг открывается (next); «Пропустить» — skip; второй раз на шаге не показывается', ()=>{
  const N=load({stepArm:()=>'next'}); let advanced=0; const n=base({i:0,adv:()=>{ advanced++; }}); N.D.paint(n);
  const box=n.sb.kids[0]; const Q=N.D._.collect(CAPS,1,0,N.D._.S.sd);
  box.ls.click({target:{closest:s=>s==='[data-dzbo]'?{dataset:{dzbo:String((Q.c+1)%3)}}:null}});
  const p=ev(N,'dzq','pick')[0]; assert.equal(p.ok,0); assert.equal(p.k,0); assert.equal(p.t,'point'); assert.equal(p.arm,'next');
  box.ls.click({target:{closest:s=>s==='[data-dzbo]'?{dataset:{dzbo:String(Q.c)}}:null}}); assert.equal(ev(N,'dzq','pick').length,1,'второй тап игнорируется');
  assert.equal(advanced,1,'следующий шаг открыт');
  const S2=load({stepArm:()=>'next'}); const m=base({i:0}); S2.D.paint(m); m.sb.kids[0].ls.click({target:{closest:s=>s==='[data-dzbskip]'?{}:null}});
  assert.equal(ev(S2,'dzq','skip').length,1); assert.equal(ev(S2,'dzq','skip')[0].ok,null);
  const m2=base({i:0}); S2.D.paint(m2); assert.equal(m2.sb.kids.length,0,'отвеченный шаг не спрашивается снова');
});
test('prepdz.js подключает ставки; index.html грузит dzbets.js; rk3tutor.js показывает звезду только по DZBETS.fab()', ()=>{
  const R=f=>fs.readFileSync(path.join(__dirname,'..','new',f),'utf8');
  assert.match(R('prepdz.js'),/DZBETS\.paint/); assert.match(R('prepdz.js'),/DZBETS\.nav/); assert.match(R('prepdz.js'),/DZBETS\.hold/);
  assert.match(R('index.html'),/<script src="dzbets\.js/); assert.match(R('rk3tutor.js'),/fab:fabDz\(\)/);
  /* РК3 не тронут: ставки включаются только на #/prep/ngN/<тема> */
  const T=load({arms:{'e15-dzstuck':'on'}}); T.D.paint(base()); T.sb.location.hash='#/ng/rk3/p/perp'; assert.equal(T.D.fab(),false); ticks(T,200); assert.equal(T.glows.length,0);
});

/* ── пробы памяти ── */
const HRS=h=>h*36e5;
test('meet: тот же приём в другой теме ≥ 1 ч назад — проба до подписи; раз на шаг; во всех ветвях одинаково; не блокирует', ()=>{
  for(const arm of ['off','on']){
    const T=load({arms:{'e15-dzstuck':arm}}); let t0=1e12; T.D._.setNow(()=>t0);
    T.D.paint(base({id:'old',cur:{},sk:'lk',i:1}));                 /* прошлая тема, шаг с приёмом lk */
    const ses=T.SS; delete ses.dzb_ses;                              /* новый заход, но без later (мало времени ниже) */
    t0+=HRS(2); const c=base({id:'new',cur:{},sk:'lk',i:1}); T.D.paint(c);
    assert.equal(c.solt.kids.length,1,arm+': проба показана'); assert.equal(c.solt.kids[0].attrs['data-dzbq'],'meet'); assert.match(c.solt.kids[0].innerHTML,/Что здесь строим\?/);
    assert.equal((c.solt.kids[0].innerHTML.match(/data-dzbo=/g)||[]).length,3); assert.match(c.solt.kids[0].innerHTML,/data-dzbskip/);
    const Q=T.D._.collect(CAPS,1,1,T.D._.S.sd); c.solt.kids[0].ls.click({target:{closest:s=>s==='[data-dzbo]'?{dataset:{dzbo:String(Q.c)}}:null}});
    const e=ev(T,'dzt')[0]; assert.deepEqual([e.t,e.k,e.sk,e.ok,e.kind],['new',1,'lk',1,'meet']);
    const c2=base({id:'new',cur:{},sk:'lk',i:1}); T.D.paint(c2); assert.equal(c2.solt.kids.length,0,'на этом шаге пробы больше нет');
  } });
test('meet: нет — тот же приём в той же теме, меньше часа, другой приём, пустой приём, лимит 3 за заход', ()=>{
  const mk=(sk0,sk1,dt,id1)=>{ const T=load({arms:{'e15-dzstuck':'off'}}); let t0=1e12; T.D._.setNow(()=>t0); T.D.paint(base({id:'old',cur:{},sk:sk0,i:1})); t0+=dt; const c=base({id:id1,cur:{},sk:sk1,i:1}); T.D.paint(c); return {T,c}; };
  assert.equal(mk('lk','lk',HRS(2),'old').c.solt.kids.length,0,'та же тема');
  assert.equal(mk('lk','lk',HRS(.5),'new').c.solt.kids.length,0,'меньше часа');
  assert.equal(mk('lk','h2','x'&&HRS(2),'new').c.solt.kids.length,0,'другой приём');
  assert.equal(mk('','',HRS(2),'new').c.solt.kids.length,0,'приёма нет');
  const T=load({arms:{'e15-dzstuck':'off'}}); let t0=1e12; T.D._.setNow(()=>t0); T.D.paint(base({id:'old',cur:{},sk:'lk',i:0})); t0+=HRS(2); let n=0;
  for(let i=0;i<6;i++){ const c=base({id:'t'+i,cur:{},sk:'lk',i:0}); T.D.paint(c); n+=c.solt.kids.length; } assert.equal(n,3,'не больше 3 проб за заход');
});
test('later: новый заход ≥ 6 ч после последнего — свечение «Вспомнишь…»; нажал — вопросы по шагам прошлого захода; не нажал — ничего', ()=>{
  const LS={}, T0=load({arms:{'e15-dzstuck':'off'},ls:{getItem:k=>k in LS?LS[k]:null,setItem:(k,v)=>{ LS[k]=String(v); }}}); let t0=1e12; T0.D._.setNow(()=>t0);
  T0.D.paint(base({id:'a',cur:{},sk:'lk',i:0})); T0.D.paint(base({id:'a',cur:T0.D._.S.cur,sk:'lk',i:1})); T0.D.paint(base({id:'b',cur:{},sk:'h2',i:2}));
  assert.equal(T0.glows.length,0,'в первом заходе вспоминать нечего');
  t0+=HRS(7); const T=load({arms:{'e15-dzstuck':'off'},ls:{getItem:k=>k in LS?LS[k]:null,setItem:(k,v)=>{ LS[k]=String(v); }}}); T.D._.setNow(()=>t0);
  T.D.paint(base({id:'c',cur:{},sk:'x',i:0}));
  assert.equal(T.glows.length,1); assert.equal(T.glows[0].text,'Вспомнишь, что строили в прошлый раз?'); assert.equal(ev(T,'dzt').length,0,'показ свечения событием не считается');
  assert.equal(T.D.fab(),true);
  T.glows[0].onGo(); assert.equal(T.lk.length,1); const h=T.lk[0].h; assert.equal((h.match(/data-lq=/g)||[]).length,3,'до трёх вопросов'); assert.equal((h.match(/data-lqo=/g)||[]).length,9);
  const btns=[]; const host={querySelectorAll:s=>s==='[data-lqo]'?btns:[]}; 
  for(let q=0;q<3;q++) for(let i=0;i<3;i++){ const b={dataset:{lqo:q+':'+i,c:'0'},disabled:false,classList:{add(){}}}; btns.push(b); }
  host.querySelectorAll=s=>s==='[data-lqo]'?btns:btns.filter(b=>s.includes(b.dataset.lqo.split(':')[0]+':')); T.lk[0].bind(host);
  const bad=T.glows.length; btns[0].onclick(); btns[0].onclick(); assert.equal(ev(T,'dzt').length,1,'раз на вопрос'); assert.equal(ev(T,'dzt')[0].kind,'later');
  /* не нажал — ничего */
  const U=load({arms:{'e15-dzstuck':'off'},ls:{getItem:k=>k in LS?LS[k]:null,setItem:(k,v)=>{ LS[k]=String(v); }}}); U.D._.setNow(()=>t0+HRS(20)); U.D.paint(base({id:'c',cur:{},sk:'x',i:0})); assert.equal(U.glows.length,1);
  U.glows[0].onNo(); assert.equal(U.lk.length,0); assert.equal(ev(U,'dzt').length,0);
  /* меньше 6 ч — нет */
  const V=load({arms:{'e15-dzstuck':'off'},ls:{getItem:k=>k in LS?LS[k]:null,setItem:(k,v)=>{ LS[k]=String(v); }}}); V.D._.setNow(()=>t0+HRS(20)+HRS(2)); V.D.paint(base({id:'c',cur:{},sk:'x',i:0})); assert.equal(V.glows.length,0);
});
