/* U1 «Сначала подумай» (new/think.js) и U3 «Объясни себе» (new/explain-self.js) — логика без браузера.
   node --test tests/think.test.js
   Ветвь off / нет записи — ничего не перехватывается; on — первое нажатие по задаче перехватывается, «Показать» повторяет нажатие; раз на задачу; события; раздел по адресу; сбор вариантов U3. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), path=require('path'), vm=require('vm');
const R=f=>fs.readFileSync(path.join(__dirname,'..','new',f),'utf8');
function el(over){ const e=Object.assign({classes:new Set(),attrs:{},kids:[],ls:{},dataset:{},textContent:'',isConnected:true,parentNode:null,
  classList:null,setAttribute(k,v){ e.attrs[k]=v; },getAttribute(k){ return e.attrs[k]; },addEventListener(t,f){ e.ls[t]=f; },_q:{},querySelector(sel){ return e._q[sel]||(e._q[sel]=el({})); },remove(){ if(e.parentNode) e.parentNode.kids=e.parentNode.kids.filter(x=>x!==e); e.parentNode=null; },
  insertBefore(n,ref){ n.parentNode=e; e.kids.splice(Math.max(0,e.kids.indexOf(ref)),0,n); },click(){ e.clicks=(e.clicks||0)+1; },focus(){},closest(sel){ return e.matches&&e.matches===sel?e:null; },firstElementChild:null},over||{});
  e.classList={add:c=>e.classes.add(c),remove:c=>e.classes.delete(c),contains:c=>e.classes.has(c)}; return e; }
function load(file,o){ o=o||{}; const sent=[], SS={}; let clickH=null;
  const btn=el({matches:'.pl.k0 .pl-main',textContent:'Начать →'}), par=el({}); btn.parentNode=par; par.kids=[btn]; par.firstElementChild=btn;
  const sb={ location:{hash:o.hash||'#/ng/tasks/7'}, sessionStorage:{getItem:k=>k in SS?SS[k]:null,setItem:(k,v)=>{ SS[k]=String(v); }}, setInterval:()=>0, clearInterval(){}, addEventListener(){},
    document:{ addEventListener:(t,f,c)=>{ if(t==='click') clickH=f; }, createElement:()=>el({}), getElementById:()=>null, head:{appendChild(){}}, querySelector:s=>s==='.pl-num'?{textContent:'№ 7'}:null, querySelectorAll:()=>[] },
    LABC:{ on:id=>o.arm&&o.arm[id]==='on', ev:(e,x)=>sent.push(Object.assign({e},x)) } };
  sb.self=sb; sb.window=sb; vm.createContext(sb); vm.runInContext(R(file),sb);
  const click=(target,trusted)=>{ const ev={target,isTrusted:trusted!==false,defaultPrevented:false,stopped:false,preventDefault(){ ev.defaultPrevented=true; },stopImmediatePropagation(){ ev.stopped=true; },stopPropagation(){}}; clickH(ev); return ev; };
  return {sb,sent,btn,par,SS,click}; }
const ARM={'e18-think':'on'};

test('off / нет записи: нажатие не перехватывается, блока нет, событий нет', ()=>{
  for(const arm of [{}, {'e18-think':'off'}]){ const T=load('think.js',{arm}); const ev=T.click(T.btn); assert.equal(ev.defaultPrevented,false); assert.equal(T.par.kids.length,1); assert.equal(T.sent.length,0); }
});
test('on: первое нажатие перехватывается, блок перед кнопкой, кнопка спрятана; «Показать» повторяет нажатие; событие show и go', ()=>{
  const T=load('think.js',{arm:ARM}); const ev=T.click(T.btn); assert.equal(ev.defaultPrevented,true); assert.equal(ev.stopped,true);
  assert.equal(T.par.kids.length,2); const box=T.par.kids[0]; assert.match(box.className,/think/); assert.match(box.innerHTML,/Какой первый шаг\?/); assert.match(box.innerHTML,/Подумай 10 секунд/); assert.match(box.innerHTML,/Показать/);
  assert.ok(T.btn.classes.has('th-hid'),'кнопка спрятана'); assert.deepEqual(T.sent.map(x=>[x.e,x.a,x.sec]),[['think','show','tasks']]);
  assert.ok(T.sent[0].id&&!/Начать|условие/i.test(T.sent[0].id),'id — короткий, без текста');
  /* «Показать» без ожидания: повтор нажатия по кнопке, блок убран */
  assert.equal(T.sb.THINK.show(),true);
  const goBtn=box._q['[data-thgo]']; const n0=T.btn.clicks||0; goBtn.ls.click({preventDefault(){},stopPropagation(){}});
  assert.deepEqual(T.sent.map(x=>x.a),['show','go']); assert.ok(T.sent[1].s>=0); assert.equal(T.par.kids.length,1,'блок убран'); assert.ok(!T.btn.classes.has('th-hid'),'кнопка вернулась'); assert.equal(T.btn.clicks,n0+1,'нажатие повторено');
  const again=T.click(T.btn); assert.equal(again.defaultPrevented,false,'второй раз на той же задаче — без блока');
});
test('раздел по адресу: tasks, dz, rk2, rk3, surf, ig, other', ()=>{
  const {sb}=load('think.js',{arm:ARM}), f=sb.THINK.secOf;
  assert.equal(f('#/ng/tasks/7'),'tasks'); assert.equal(f('#/ng2/3'),'dz'); assert.equal(f('#/dz/ng'),'dz'); assert.equal(f('#/ng/rk2/x'),'rk2'); assert.equal(f('#/ng/rk3/p/perp'),'rk3'); assert.equal(f('#/ng/surf'),'surf'); assert.equal(f('#/ig/wb/1'),'ig'); assert.equal(f('#/'),'other');
});
test('повтор того же задания в заходе — без блока (раз на задачу); синтетическое нажатие приложения не перехватывается', ()=>{
  const T=load('think.js',{arm:ARM}); T.SS['th_ng/tasks/7|№ 7']='1'; /* id как у idOf */
  const probe=T.sb.THINK.GATES[0].id(T.btn); T.SS['th_'+probe]='1'; const ev=T.click(T.btn); assert.equal(ev.defaultPrevented,false,'уже думал над этой задачей');
  const U=load('think.js',{arm:ARM}); const e2=U.click(U.btn,false); assert.equal(e2.defaultPrevented,false,'нажатие, сделанное кодом сайта, не трогаем'); assert.equal(U.par.kids.length,1);
});
test('GATES: покрыты плеер разборов, РК2 «Показать ответ», шаг 1 РК3, теория РК3, ИГ', ()=>{
  const {sb}=load('think.js',{arm:ARM}); const sels=sb.THINK.GATES.map(g=>g.sel).join(' ');
  for(const s of ['.pl.k0 .pl-main','[data-mans]','#rk3Sol [data-sstep="1"]','[data-thact="show"]','#igShow']) assert.ok(sels.includes(s),s);
  assert.equal(sb.THINK.GATES[1].ok({getAttribute:()=>'true'}),false,'«Скрыть ответ» не гейтится'); assert.equal(sb.THINK.GATES[2].ok({textContent:'Сверить'}),false); assert.equal(sb.THINK.GATES[2].ok({textContent:'Смотреть разбор →'}),true);
});
test('U3: вопрос о виденном шаге, верный — подпись следующего, три разные; меньше трёх подписей — нет', ()=>{
  const {sb}=load('explain-self.js',{arm:{'e19-explain':'on'}}), X=sb.EXPLAINSELF._;
  X.CAPS.t1={1:'Через A — горизонталь h',2:'Через a — посредник Σ',3:'Точка D на пересечении',4:'Ответ найден'}; const Q=X.build('t1');
  assert.equal(Q.o.length,3); assert.equal(new Set(Q.o).size,3); assert.equal(Q.o[Q.c],X.short(X.CAPS.t1[Q.j+1]),'верный — подпись следующего шага'); assert.ok(Q.j>=1&&Q.j<=3); assert.deepEqual(JSON.stringify(X.build('t1')),JSON.stringify(Q),'по зерну — одинаково');
  X.CAPS.t2={1:'Один',2:'Два'}; assert.equal(X.build('t2'),null); X.CAPS.t3={1:'Один',2:'Один',3:'Один',4:'Два'}; assert.equal(X.build('t3'),null,'повторы не считаются разными');
});
test('подключение: index.html грузит think.js и explain-self.js; в off файлы не создают ни стилей, ни элементов до ветви on', ()=>{
  const h=R('index.html'); assert.match(h,/<script src="think\.js/); assert.match(h,/<script src="explain-self\.js/);
  const T=load('think.js',{arm:{}}); assert.equal(T.sb.THINK.show(),false); const U=load('explain-self.js',{arm:{}}); U.sb.EXPLAINSELF._.tick(); assert.equal(U.sent.length,0);
});
