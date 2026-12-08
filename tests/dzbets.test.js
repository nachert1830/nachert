/* Подготовка к ДЗ (new/dzbets.js), контракт — docs/lab/BETS-SPEC.md: e16-dzq «Угадай шаг» / «Объясни шаг», тест-пробы dzt (meet, delay, end), e15-dzstuck, e17-dzplan.
   node --test tests/dzbets.test.js
   Ветви, сигнал, отсутствие показа в off/none, одно свечение, сбор вариантов (3 разных), годность шага, пробы, события по контракту. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), path=require('path'), vm=require('vm');
const SRC=fs.readFileSync(path.join(__dirname,'..','new','dzbets.js'),'utf8'), PRI=fs.readFileSync(path.join(__dirname,'..','lk','lib','priyom.js'),'utf8');

const CAPS=['Горизонталь: h″ ∥ x через A″ — точка 1″ на B″C″','Фронталь: f′ ∥ x через A′ — точка 2′ на B′C′','Линия связи — точки A′ и A″ на одной вертикали','Вращение вокруг оси — траектория точки A','Видимость: кто ближе к глазу — тот виден'];
const POOL=[{cap:'Замена плоскостей — новая ось x₁ ⟂ линии уровня',sk:'zam'},{cap:'Перпендикуляр к плоскости — нормаль n′ ⟂ h′',sk:'perp'},{cap:'Сферы-посредники — центр на оси',sk:'sph'},{cap:'Параллель — окружность радиуса r',sk:'par'}];
function fakeEl(){ const e={className:'',innerHTML:'',attrs:{},kids:[],ls:{},classes:new Set(),
  setAttribute(k,v){ e.attrs[k]=v; }, appendChild(c){ e.kids.push(c); return c; }, addEventListener(t,f){ e.ls[t]=f; }, querySelectorAll:()=>[], querySelector:()=>null,
  classList:{add:c=>e.classes.add(c),remove:c=>e.classes.delete(c)} }; return e; }
const mk=m=>({getItem:k=>k in m?m[k]:null,setItem:(k,v)=>{ m[k]=String(v); },removeItem:k=>{ delete m[k]; }});
function load(o){ o=o||{}; const arms=o.arms||{}, sent=[], glows=[], lk=[], LS=o.LS||{}, SS={}; let vis='visible', canGlow=true;
  const sb={ localStorage:mk(LS), sessionStorage:mk(SS), location:{hash:'#/prep/ng2/point'}, addEventListener(){}, setInterval:()=>0, setTimeout:f=>{ f(); return 0; },
    document:{ get visibilityState(){ return vis; }, createElement:()=>fakeEl(), getElementById:()=>null, head:{appendChild(){}}, documentElement:{classList:{toggle(){},remove(){}}}, querySelector:()=>null },
    LAB:{ byId:id=>(o.noRec?null:(id in arms||o.stepArm)?{id}:null) },
    LABC:{ ev:(e,x)=>sent.push(Object.assign({e},x)), flush(){}, pick:id=>id in arms?arms[id]:null, on:id=>id in arms&&arms[id]==='on',
      stepPick:(id,t,sd,k)=>o.stepArm?o.stepArm(t,sd,k):null },
    TUTORGLOW:{ can:()=>canGlow&&!glows.some(g=>g.live), glow(g){ if(!canGlow||glows.some(x=>x.id===g.id)||glows.some(x=>x.live)) return false; g.live=true; glows.push(g); if(g.onShow) g.onShow(); return true; } },
    RK3T:{ sync(){}, lk:x=>lk.push(x) }, PREP:o.PREP };
  sb.self=sb; sb.window=sb; vm.createContext(sb); vm.runInContext(PRI,sb); vm.runInContext(SRC,sb);
  return {LS,SS,D:sb.DZBETS,sb,sent,glows,lk,setVis:v=>{ vis=v; }, setCan:v=>{ canGlow=v; }}; }
const base=over=>Object.assign({cur:{sd:'sdx'},k:'ng2',id:'point',i:0,N:6,last:false,done:false,caps:CAPS,pool:POOL,title:'Точка по проекциям',task:{find:'построить A″ и A′',given:'A (20; 30; 15)'},why:'Две проекции задают точку.',nxt:{t:'Прямая'},solt:fakeEl(),sb:fakeEl(),adv(){},drawAt(){}},over||{});
const ticks=(T,n)=>{ for(let i=0;i<n;i++) T.D._.tick(); };
const ev=(T,e,a)=>T.sent.filter(x=>x.e===e&&(a==null||x.a===a));
const HRS=h=>h*36e5;
const click=(el,sel,data)=>el.ls.click({target:{closest:s=>s===sel?{dataset:data||{}}:null}});

test('three: верный + два неверных, все разные; место верного по зерну; меньше двух неверных — null', ()=>{
  const {D}=load(); const Q=D._.three('Верный',['А','Б','В','Верный','А'],'s1');
  assert.equal(Q.o.length,3); assert.equal(new Set(Q.o).size,3); assert.equal(Q.o[Q.c],'Верный');
  assert.deepEqual(JSON.stringify(D._.three('Верный',['А','Б','В'],'s1')),JSON.stringify(Q));
  const pos=new Set(); for(let s=0;s<40;s++) pos.add(D._.three('Верный',['А','Б','В'],'s'+s).c); assert.equal(pos.size,3);
  assert.equal(D._.three('Верный',['А','А','Верный'],'s'),null); assert.equal(D._.three('',['А','Б'],'s'),null);
});
test('годность шага: оба вопроса собираются; последний шаг, нет «—», мало подписей — негоден', ()=>{
  const T=load(); T.D.paint(base()); const c=base();
  const E=T.D._.eligible(c); assert.ok(E&&E.n&&E.w);
  /* next: верный — подпись шага k+1, неверные — подписи шагов ДРУГИХ навыков */
  assert.equal(E.n.o[E.n.c],T.D._.short(CAPS[1])); E.n.o.forEach((t,i)=>{ if(i!==E.n.c) assert.ok(POOL.some(p=>T.D._.short(p.cap)===t),'неверный из другого навыка: '+t); });
  /* why: часть подписи после «—» */
  assert.equal(E.w.o[E.w.c],T.D._.short(T.D._.part(CAPS[0]))); E.w.o.forEach((t,i)=>{ if(i!==E.w.c) assert.ok(POOL.some(p=>T.D._.short(T.D._.part(p.cap))===t)); });
  assert.equal(T.D._.eligible(base({i:4,last:true})),null,'последний шаг — без «Дальше»');
  assert.equal(T.D._.eligible(base({caps:['Без тире','Второй шаг',...CAPS.slice(2)]})),null,'нет «—» в подписи — why не собрать');
  assert.equal(T.D._.eligible(base({pool:POOL.slice(0,1)})),null,'мало подписей других навыков');
});
test('e16 none: годный шаг — dzq show (q none) без экрана; негодный — ни события, ни экрана; раз на шаг', ()=>{
  const T=load({stepArm:()=>'none'}); const c=base(); T.D.paint(c);
  assert.deepEqual(ev(T,'dzq').map(x=>[x.t,x.k,x.q,x.a]),[['ng2:point',0,'none','show']]); assert.equal(c.sb.kids.length,0); assert.equal(c.solt.kids.length,0);
  T.D.paint(base({cur:c.cur})); assert.equal(ev(T,'dzq').length,1,'повторный показ того же шага не пишется');
  const U=load({stepArm:()=>'next'}); const d=base({i:4,last:true}); U.D.paint(d); assert.equal(ev(U,'dzq').length,0); assert.equal(d.sb.kids.length,0);
});
test('e16 next / why: экран, один тап → pick с ok, подсветка, шаг открывается (next); skip; не повторяется', ()=>{
  const N=load({stepArm:()=>'next'}); let adv=0; const n=base({adv:()=>{ adv++; }}); N.D.paint(n);
  assert.equal(n.sb.kids.length,1); const box=n.sb.kids[0]; assert.equal(box.attrs['data-dzbq'],'next'); assert.match(box.innerHTML,/Что строим дальше\?/); assert.equal((box.innerHTML.match(/data-dzbo=/g)||[]).length,3); assert.match(box.innerHTML,/data-dzbskip/);
  assert.equal(ev(N,'dzq','show')[0].q,'next');
  const E=N.D._.eligible(base()); click(box,'[data-dzbo]',{dzbo:String((E.n.c+1)%3)}); const p=ev(N,'dzq','pick')[0];
  assert.deepEqual([p.t,p.k,p.q,p.ok],['ng2:point',0,'next',0]); click(box,'[data-dzbo]',{dzbo:String(E.n.c)}); assert.equal(ev(N,'dzq','pick').length,1); assert.equal(adv,1,'следующий шаг открыт');
  const m=base({cur:n.cur}); N.D.paint(m); assert.equal(m.sb.kids.length,0,'отвеченный шаг не спрашивается снова');
  const S2=load({stepArm:()=>'next'}); const s2=base(); S2.D.paint(s2); click(s2.sb.kids[0],'[data-dzbskip]'); assert.equal(ev(S2,'dzq','skip').length,1); assert.equal(ev(S2,'dzq','skip')[0].ok,null);
  const W=load({stepArm:()=>'why'}); const w=base(); W.D.paint(w); assert.equal(w.solt.kids.length,1); assert.equal(w.solt.kids[0].attrs['data-dzbq'],'why'); assert.match(w.solt.kids[0].innerHTML,/Почему так\?/); assert.equal(w.sb.kids.length,0,'кнопки шага не тронуты');
  assert.equal(ev(W,'dzq','show')[0].q,'why');
});
test('e15 on: 90 с простоя → dzstk sig(idle), show; нажатие → go и окно наставника; раз на вариант', ()=>{
  const T=load({arms:{'e15-dzstuck':'on'}}); T.D.paint(base({i:1})); ticks(T,89); assert.equal(ev(T,'dzstk').length,0); assert.equal(T.glows.length,0); ticks(T,1);
  assert.deepEqual(ev(T,'dzstk').map(x=>[x.a,x.sig,x.k,x.t]),[['sig','idle',1,'ng2:point'],['show','idle',1,'ng2:point']]); assert.equal(T.glows.length,1);
  assert.equal(T.glows[0].text,'Застрял? Подскажу, что здесь строим');
  T.glows[0].onGo(); assert.equal(ev(T,'dzstk','go').length,1); assert.match(T.lk[0].q,/что здесь строим и зачем/i); assert.match(T.lk[0].h,/построить A″ и A′/);
  T.D.paint(base({i:1,cur:T.D._.S.cur})); ticks(T,120); assert.equal(ev(T,'dzstk','sig').length,1); assert.equal(T.glows.length,1);
});
test('e15 off: сигнал шлётся, показа нет; нет записи — ничего; вкладка не видна — таймер стоит; действие сбрасывает простой', ()=>{
  const T=load({arms:{'e15-dzstuck':'off'}}); T.D.paint(base()); ticks(T,200); assert.equal(ev(T,'dzstk','sig').length,1); assert.equal(ev(T,'dzstk','show').length,0); assert.equal(T.glows.length,0); assert.equal(T.D.fab(),false);
  const N=load({noRec:true}); N.D.paint(base()); ticks(N,200); assert.equal(N.sent.length,0);
  const U=load({arms:{'e15-dzstuck':'on'}}); U.D.paint(base()); U.setVis('hidden'); ticks(U,500); U.setVis('visible'); ticks(U,80); assert.equal(ev(U,'dzstk','sig').length,0); ticks(U,10); assert.equal(ev(U,'dzstk','sig').length,1);
  const V=load({arms:{'e15-dzstuck':'on'}}); V.D.paint(base()); ticks(V,89); V.D._.S.idle=0; ticks(V,89); assert.equal(ev(V,'dzstk','sig').length,0);
});
test('e15: «назад-вперёд» дважды за 60 с — sig back; одна пара или медленно — нет', ()=>{
  const {D}=load(); const P=a=>D._.pairs(a.map(([t,d])=>({t:t*1000,d})),a[a.length-1][0]*1000);
  assert.equal(P([[0,-1],[5,1],[10,-1],[15,1]]),2); assert.equal(P([[0,-1],[5,1]]),1); assert.equal(P([[0,-1],[5,1],[50,-1],[70,1]]),1); assert.equal(P([[0,1],[5,1]]),0);
  const T=load({arms:{'e15-dzstuck':'on'}}); T.D.paint(base()); ticks(T,60); T.D.nav(-1); T.D.nav(1); ticks(T,2); assert.equal(ev(T,'dzstk').length,0); T.D.nav(-1); T.D.nav(1); ticks(T,1);
  assert.equal(ev(T,'dzstk','sig')[0].sig,'back'); assert.equal(T.glows.length,1);
});
test('одно свечение за раз; занят наставник — ждём; потом одно', ()=>{
  const T=load({arms:{'e15-dzstuck':'on'}}); T.setCan(false); T.D.paint(base()); ticks(T,95); assert.equal(ev(T,'dzstk','sig').length,1); assert.equal(ev(T,'dzstk','show').length,0); T.setCan(true); ticks(T,3); assert.equal(T.glows.length,1);
  const PREP={PLANS:{ng2:{skills:[{topic:'point',t:'Точка'},{topic:'line',t:'Прямая'}]}},status:()=>'new',TOPICS:{}};
  const U=load({arms:{'e15-dzstuck':'on','e17-dzplan':'on'},PREP}); U.D.paint(base()); ticks(U,95); assert.equal(U.glows.length,1);
  U.D.paint(base({i:5,last:true,done:true})); assert.equal(U.glows.length,1,'пока горит первое, второго нет');
});
test('e17: dzpl; только on, только последний шаг засчитанного навыка; тема — от движка повторения, иначе следующий навык', ()=>{
  const PREP={PLANS:{ng2:{skills:[{topic:'point',t:'Точка по проекциям'},{topic:'line',t:'Прямая общего положения'},{topic:'plane',t:'Плоскость следами'}]}},status:id=>id==='plane'?'due':'new',TOPICS:{}};
  const T=load({arms:{'e17-dzplan':'on'},PREP}); T.D.paint(base({i:1})); assert.equal(T.glows.length,0); T.D.paint(base({i:5,last:true,done:false})); assert.equal(T.glows.length,0);
  T.D.paint(base({i:5,last:true,done:true})); assert.equal(T.glows[0].text,'Завтра повторим: Плоскость следами'); assert.equal(T.D.fab(),true);
  assert.deepEqual(ev(T,'dzpl','show').map(x=>x.t),['ng2:point']); T.glows[0].onGo(); assert.equal(ev(T,'dzpl','go').length,1); assert.match(T.lk[0].h,/Плоскость следами/);
  const U=load({arms:{'e17-dzplan':'on'},PREP:Object.assign({},PREP,{status:()=>'new'})}); U.D.paint(base({i:5,last:true,done:true})); assert.equal(U.glows[0].text,'Завтра повторим: Прямая');
  const O=load({arms:{'e17-dzplan':'off'},PREP}); O.D.paint(base({i:5,last:true,done:true})); assert.equal(O.glows.length,0); assert.equal(ev(O,'dzpl').length,0); assert.equal(O.D.fab(),false);
});
test('meet: тот же приём в другом навыке ≥ 1 ч после знакомства — проба вместо подписи; раз на приём; без dzq на шаге пробы; события по контракту', ()=>{
  for(const q of ['none','next','why']){
    const T=load({stepArm:()=>q}); let t0=1e12; T.D._.setNow(()=>t0);
    T.D.paint(base({id:'old',cur:{sd:'s0'},i:0}));                          /* знакомство: приём hf, шаг 0 навыка old */
    assert.equal(ev(T,'dzq','show').length,1);
    t0+=HRS(2); const c=base({id:'new',cur:{sd:'s1'},i:1}); T.D.paint(c);   /* шаг 1 — тоже hf (Фронталь), другой навык */
    assert.equal(c.solt.kids.length,1,q+': проба показана'); assert.equal(c.solt.kids[0].attrs['data-dzbq'],'meet'); assert.match(c.solt.kids[0].innerHTML,/Что здесь строим\?/);
    assert.equal((c.solt.kids[0].innerHTML.match(/data-dzbo=/g)||[]).length,3); assert.equal(ev(T,'dzq','show').length,1,'на шаге пробы dzq нет');
    click(c.solt.kids[0],'[data-dzbo]',{dzbo:'0'});
    const e=ev(T,'dzt')[0]; assert.deepEqual([e.t,e.sd,e.k,e.sk,e.kind,e.src_t,e.src_sd,e.src_k],['ng2:new','s1',1,'hf','meet','ng2:old','s0',0]); assert.ok(e.ok===0||e.ok===1);
    const c2=base({id:'new2',cur:{sd:'s2'},i:1}); T.D.paint(c2); assert.ok(!c2.solt.kids.some(k=>k.attrs['data-dzbq']==='meet'),'раз на приём'); }
});
test('meet: нет — тот же навык, меньше часа, свой приём, лимит 3 за заход', ()=>{
  const run=(id1,dt)=>{ const T=load({stepArm:()=>'none'}); let t0=1e12; T.D._.setNow(()=>t0); T.D.paint(base({id:'old',cur:{sd:'a'},i:0})); t0+=dt; const c=base({id:id1,cur:{sd:'b'},i:1}); T.D.paint(c); return c.solt.kids.length; };
  assert.equal(run('old',HRS(2)),0,'тот же навык'); assert.equal(run('new',HRS(.5)),0,'меньше часа'); assert.equal(run('new',HRS(2)),1);
  const T=load({stepArm:()=>'none'}); let t0=1e12; T.D._.setNow(()=>t0); const caps=['Вращение вокруг оси — траектория A','Вращение вокруг оси — радиус r','Линия связи — A′ и A″','Видимость: кто ближе к глазу — виден','Следы — встречает ось x в точке'];
  T.D.paint(base({id:'o0',cur:{sd:'a'},i:0,caps})); T.D.paint(base({id:'o0',cur:{sd:'a'},i:2,caps})); T.D.paint(base({id:'o0',cur:{sd:'a'},i:3,caps})); T.D.paint(base({id:'o0',cur:{sd:'a'},i:4,caps}));
  t0+=HRS(2); let n=0; [0,2,3,4].forEach((i,j)=>{ const c=base({id:'n'+j,cur:{sd:'b'+j},i,caps}); T.D.paint(c); n+=c.solt.kids.length; }); assert.equal(n,3,'не больше 3 проб за заход');
  const own=base({id:'z',cur:{sd:'q'},caps:['Что-то своё — особое построение','Ещё своё — иное','Третье — другое','Четвёртое — тоже','Пятое — последнее']}); const U=load({stepArm:()=>'none'}); U.D.paint(own); assert.ok(!JSON.parse(U.LS.dzb_fam||'{}')['s:point:0'],'свой приём в пробы не идёт');
});
test('delay: новый заход ≥ 6 ч, кнопка наставника есть — свечение; нажал — до 3 вопросов поровну из ветвей, dzt kind delay; нет кнопки / меньше 6 ч / не нажал — ничего', ()=>{
  const LS={}; let t0=1e12; const arms=['none','next','why'];
  const T0=load({LS,stepArm:(t,sd,k)=>arms[k%3]}); T0.D._.setNow(()=>t0); [0,1,2,3].forEach(i=>T0.D.paint(base({cur:{sd:'p'},i,caps:CAPS.concat(['Видимость: кто ближе — виден']),N:6})));
  assert.equal(T0.glows.length,0,'первый заход — вспоминать нечего');
  t0+=HRS(7); const T=load({LS,stepArm:()=>'none'}); T.D._.setNow(()=>t0); T.D.paint(base({id:'c',cur:{sd:'n'},i:0}));
  assert.equal(T.glows.length,1); assert.equal(T.glows[0].text,'Вспомнишь, что строили в прошлый раз?'); assert.equal(ev(T,'dzt').length,0);
  T.glows[0].onGo(); const h=T.lk[0].h, nq=(h.match(/data-lq=/g)||[]).length; assert.ok(nq>=1&&nq<=3,'1–3 вопроса: '+nq);
  const btns=[]; for(let q=0;q<nq;q++) for(let i=0;i<3;i++) btns.push({dataset:{lqo:q+':'+i},disabled:false,classList:{add(){}}});
  const host={querySelectorAll:s=>s==='[data-lqo]'?btns:btns.filter(b=>s.includes('"'+b.dataset.lqo.split(':')[0]+':'))}; T.lk[0].bind(host);
  btns[0].onclick(); btns[0].onclick(); const e=ev(T,'dzt')[0]; assert.equal(ev(T,'dzt').length,1); assert.equal(e.kind,'delay'); assert.match(e.sk,/^[a-z]{2,6}$/); assert.equal(e.src_t,e.t);
  const U=load({LS,stepArm:()=>'none'}); U.D._.setNow(()=>t0+HRS(30)); U.setCan(false); U.D.paint(base({id:'c',cur:{sd:'n2'},i:0})); ticks(U,5); assert.equal(U.glows.length,0,'кнопки наставника нет — delay не делаем');
  const V=load({LS,stepArm:()=>'none'}); V.D._.setNow(()=>t0+HRS(60)); V.D.paint(base({id:'c',cur:{sd:'n3'},i:0})); assert.equal(V.glows.length,1); V.glows[0].onNo(); assert.equal(V.lk.length,0); assert.equal(ev(V,'dzt').length,0);
  const W=load({LS,stepArm:()=>'none'}); W.D._.setNow(()=>t0+HRS(60)+HRS(2)); W.D.paint(base({id:'c',cur:{sd:'n4'},i:0})); assert.equal(W.glows.length,0,'меньше 6 ч после последнего захода');
});
test('end: на последнем шаге «Проверь себя» — 2 вопроса по шагам варианта (один из ветви с вопросом, один из none), мини-чертёж; без вопроса/без шагов — нет блока', ()=>{
  const arm={0:'next',1:'none',2:'why',3:'none'}; const T=load({stepArm:(t,sd,k)=>arm[k]}); const cur={sd:'v1'}; const caps=CAPS.concat(['Видимость: кто ближе к глазу — тот виден']);
  [0,1,2,3].forEach(i=>T.D.paint(base({cur,i,caps,N:6})));
  const drawn=[]; const last=base({cur,i:5,last:true,done:true,N:6,caps:caps.concat(['Итог — всё построено']),drawAt:(sv,i)=>drawn.push(i)}); T.D.paint(last);
  const box=last.solt.kids.find(k=>k.attrs['data-dzbq']==='end'); assert.ok(box,'блок есть'); assert.match(box.innerHTML,/Проверь себя/); assert.equal((box.innerHTML.match(/data-eq=/g)||[]).length,2); assert.equal((box.innerHTML.match(/Что здесь строили\?/g)||[]).length,2);
  assert.equal((box.innerHTML.match(/dzb-mini/g)||[]).length,2,'мини-чертёж у каждого вопроса'); assert.match(box.innerHTML,/data-dzbskip/);
  const few=load({stepArm:()=>null}); const l2=base({cur:{sd:'v2'},i:5,last:true,done:true}); few.D.paint(l2); assert.ok(!l2.solt.kids.some(k=>k.attrs['data-dzbq']==='end'),'нет пройденных шагов — нет блока');
});
test('dzout: уход со страницы шага шлёт dzout и сбрасывает очередь; подключение в prepdz/index/rk3tutor', ()=>{
  const T=load({stepArm:()=>'none'}); T.D.paint(base({i:2})); T.D._.S.active=1; T.sb.location.hash='#/ng/rk3/p/perp'; ticks(T,1);
  assert.deepEqual(ev(T,'dzout').map(x=>[x.t,x.k]),[['ng2:point',2]]); assert.equal(T.D.fab(),false);
  const R=f=>fs.readFileSync(path.join(__dirname,'..','new',f),'utf8');
  assert.match(R('prepdz.js'),/DZBETS\.paint/); assert.match(R('prepdz.js'),/DZBETS\.nav/); assert.match(R('prepdz.js'),/DZBETS\.hold/); assert.match(R('prepdz.js'),/drawAt/);
  assert.match(R('index.html'),/<script src="dzbets\.js/); assert.match(R('index.html'),/lk\/lib\/priyom\.js/); assert.match(R('rk3tutor.js'),/fab:fabDz\(\)/);
});
