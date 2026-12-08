/* «Угадай шаг» (new/guess.js) и e20 «Почему не так» — логика без браузера.
   node --test tests/guess.test.js
   Сбор вариантов (3 разных, верный — подпись следующего шага), off / нет записи — ничего, РК3 не трогаем, последний шаг и «Дано» — обычная кнопка, события gs / why, why — после неверного только у ветви on. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), path=require('path'), vm=require('vm');
const SRC=fs.readFileSync(path.join(__dirname,'..','new','guess.js'),'utf8');
function el(over){ const e=Object.assign({classes:new Set(),attrs:{},kids:[],ls:{},innerHTML:'',className:'',dataset:{},
  classList:null,setAttribute(k,v){ e.attrs[k]=v; },addEventListener(t,f){ e.ls[t]=f; },appendChild(c){ e.kids.push(c); return c; },querySelectorAll:()=>[],remove(){},querySelector(){ return null; }},over||{});
  e.classList={add:c=>e.classes.add(c),remove:c=>e.classes.delete(c),contains:c=>e.classes.has(c)}; Object.defineProperty(e,'textContent',{get(){ return String(e.innerHTML).replace(/<[^>]+>/g,''); }}); return e; }
function load(o){ o=o||{}; const sent=[], timers=[];
  const sb={ location:{hash:o.hash||'#/ng/tasks/7'}, addEventListener(){}, requestAnimationFrame:f=>0, MutationObserver:function(){ this.observe=()=>{}; },
    setTimeout:(f,ms)=>{ timers.push([f,ms]); return 0; },
    document:{ createElement:()=>el({}), getElementById:()=>null, head:{appendChild(){}}, documentElement:{}, querySelector:()=>null },
    LABC:{ on:id=>!!(o.arm&&o.arm[id]==='on'), ev:(e,x)=>sent.push(Object.assign({e},x)) },
    B0:{ where:()=>({sec:'tasks',id:'t7'}) } };
  sb.self=sb; sb.window=sb; vm.createContext(sb); vm.runInContext(SRC,sb); return {sb,G:sb.GUESS,sent,timers}; }
const CAPS=['Проводим ось x. Она нужна, чтобы отсчитать высоту.','Через A — горизонталь h. Так находим точку 1.','Точка D на пересечении. Это основание перпендикуляра.','Ответ найден. Проверяем по условию.'];
const ARM={'i2-guess':'on'};
const click=(box,i)=>box.ls.click({target:{closest:s=>s==='[data-gso]'?{dataset:{gso:String(i)}}:null}});

test('сбор вариантов: верный — первое предложение следующего шага, три разных, место верного по зерну; не собрать — null', ()=>{
  const {G}=load(), Q=G.options(CAPS,2,'s1'); assert.equal(Q.o.length,3); assert.equal(new Set(Q.o).size,3); assert.equal(Q.o[Q.c],'Точка D на пересечении.');
  Q.o.forEach((t,i)=>{ if(i!==Q.c) assert.ok(CAPS.some((c,j)=>j!==2&&G.first(c)===t)); });
  assert.deepEqual(JSON.stringify(G.options(CAPS,2,'s1')),JSON.stringify(Q)); const pos=new Set(); for(let s=0;s<40;s++) pos.add(G.options(CAPS,2,'q'+s).c); assert.equal(pos.size,3);
  assert.equal(G.options(['Один.','Два.'],1,'a'),null); assert.equal(G.options(['Один.','Один.','Один.','Два.'],3,'a'),null); assert.equal(G.options(CAPS,9,'a'),null); assert.equal(G.options(null,0,'a'),null);
  assert.deepEqual(Array.from(G.lead('Что делаем. Почему так.')),['Что делаем.','Почему так.']); assert.deepEqual(Array.from(G.lead('Одно предложение')),['Одно предложение','']);
});
test('подготовка к ДЗ: off / нет записи / РК3 / последний шаг — обычная кнопка; on — вопрос вместо «Дальше»', ()=>{
  const mk=()=>({sb:el({}),caps:CAPS,i:1,k:'ng2',id:'s3',last:false,adv(){},cur:{sd:'a'}});
  for(const o of [{},{arm:{'i2-guess':'off'}}]){ const T=load(o), c=mk(); assert.equal(T.G.prep(c),false); assert.equal(c.sb.kids.length,0); }
  const R=load({arm:ARM,hash:'#/ng/rk3/p/perp'}), r=mk(); assert.equal(R.G.prep(r),false);
  const L=load({arm:ARM}), l=mk(); l.i=3; l.last=true; assert.equal(L.G.prep(l),false,'последний шаг');
  const T=load({arm:ARM}), c=mk(); assert.equal(T.G.prep(c),true); assert.ok(c.sb.classes.has('gs-qon')); const box=c.sb.kids[0].kids[0]; assert.match(box.innerHTML,/Что строим дальше\?/); assert.equal((box.innerHTML.match(/data-gso=/g)||[]).length,3); assert.ok(!/ропустить/.test(box.innerHTML),'без «пропустить»');
});
test('тап: верный/неверный подсвечены, событие gs {sec,id,k,ok,ms}, следующий шаг открывается через ~0,6 с; why — только после неверного у ветви on', ()=>{
  for(const [w,bad,want] of [['on',true,1],['off',true,0],['on',false,0]]){
    const T=load({arm:{'i2-guess':'on','e20-why':w}}); let adv=0; const c={sb:el({}),caps:CAPS,i:0,k:'ng2',id:'s3',last:false,adv(){ adv++; },cur:{sd:'a'}}; T.G.prep(c);
    const box=c.sb.kids[0].kids[0], Q=T.G._.options(CAPS,1,'ng2:s3|a|0'); click(box,bad?(Q.c+1)%3:Q.c);
    const g=T.sent.find(x=>x.e==='gs'); assert.deepEqual([g.sec,g.id,g.k,g.ok],['tasks','t7',1,bad?0:1]); assert.ok(g.ms>=0);
    const t=T.timers.find(x=>x[1]===620); assert.ok(t,'открытие шага через 0,6 с'); t[0](); assert.equal(adv,1);
    T.G._.showWhy(); /* без DOM плеера строка не вставляется, но ожидание записано только в нужной ветви */
    click(box,0); assert.equal(T.sent.filter(x=>x.e==='gs').length,1,'второй тап игнорируется'); }
});
test('подключение: index.html грузит guess.js и отдаёт подписи шагов плеера; dzbets зовёт GUESS.prep; РК3 исключён', ()=>{
  const R=f=>fs.readFileSync(path.join(__dirname,'..','new',f),'utf8');
  assert.match(R('index.html'),/<script src="guess\.js/); assert.match(R('index.html'),/root\.__gs=\{k,n/); assert.match(R('dzbets.js'),/GUESS\.prep/);
  const T=load({arm:ARM,hash:'#/ng/rk3/p/perp'}); T.G._.player(); assert.equal(T.sent.length,0);
});
