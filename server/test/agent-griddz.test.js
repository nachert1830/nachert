/* Сетка «шаг × предмет × вид вопроса» для ДЗ 1, 2, 3, 5 (live/grid.js, grid-dz.js).
   data/agent-griddz.json: work и hold — разговоры {t (ДЗ), v (вариант), turns:[[шаг с 1, реплика, что обязано быть («A&&B» — и то и другое), чего быть не должно]]},
   trap — [ДЗ, вариант, шаг, реплика]: сетка молчит. hold написаны до кода, равномерно по заданиям и шагам: по их текстам код не правят и без -v они не печатаются.
   Замер: node server/test/agent-griddz.test.js --report [-v] [--hold]; «было» — с AGENT_GRID=0. */
process.env.AGENT_GRID=process.env.AGENT_GRID||'1';
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель не нужна'); };
const SET=require('./data/agent-griddz.json');
let app=null, u=0;
async function talk(t,v,turns){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='z'+(++u); app.clock.t+=16*6e4;
  await app.yandex({id:String(9e6+u),first_name:'Студент'},{who}); const out=[];
  for(const [k,q,must,not] of turns){ app.clock.t+=2e4;
    const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:'d'+t+'v'+v,seed:1}, k:k-1, mode:'try', text:q},{as:who}); assert.equal(r.status,200,t+'v'+v+' ш'+k+' '+q+' → '+r.status);
    out.push({k,q,must,not,text:String(r.data.text||''), ask:r.data.ui&&r.data.ui.ask||{}}); }
  return out; }
const yo=s=>String(s).replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i');
const judge=t=>(t.must?t.must.split('&&').filter(m=>!rx(m).test(yo(t.text))).map(m=>'нет '+m):[]).concat(t.not&&rx(t.not).test(yo(t.text))?['лишнее '+t.not]:[]);
async function run(set){ const out=[]; for(const c of set){ const turns=await talk(c.t,c.v,c.turns); turns.forEach(t=>{ t.bad=judge(t); }); out.push({c,turns}); } return out; }
const stat=L=>{ const T=L.flatMap(x=>x.turns); return {реплик:T.length, верно:T.filter(t=>!t.bad.length).length, разговоров:L.length, целиком:L.filter(x=>x.turns.every(t=>!t.bad.length)).length, сетка:T.filter(t=>t.ask.grid).length}; };
async function traps(list){ const out=[]; for(const [t,v,k,q] of list){ const [x]=await talk(t,v,[[k,q]]); out.push({t,v,k,q,text:x.text,grid:x.ask.grid}); } return out; }
module.exports={run, stat, traps, SET};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const v=process.argv.includes('-v');
  const show=L=>{ for(const x of L) for(const t of x.turns) if(t.bad.length) console.log(x.c.t+'v'+x.c.v,'ш'+t.k,t.q,'→',t.text.slice(0,170),'['+t.bad.join('; ')+']',t.ask.grid||''); };
  const o=await run(SET.work); console.log('рабочая',JSON.stringify(stat(o))); const tr=await traps(SET.trap); console.log('ловушки',tr.length,'сетка молчит',tr.filter(x=>!x.grid).length);
  if(v){ show(o); tr.filter(x=>x.grid).forEach(x=>console.log('ловушка',x.t,x.q,'→',x.text,x.grid)); }
  if(process.argv.includes('--hold')) console.log('отложенная',JSON.stringify(stat(await run(SET.hold))));
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  /* ── сплошная проверка сетки: ДЗ × вариант × шаг × предмет × вид ── */
  const DZ=require('../lib/agent/ask/live/grid-dz'), GR=require('../lib/agent/ask/live/grid'), S=require('../lib/agent/sites'), FX=require('../lib/agent/ask/live/facts');
  const all=[]; for(const d of ['ng1','ng2','ng3','ng5']) for(let v=1;v<=30;v++){ const C=S.taskOf({id:'d'+d+'v'+v});
    const steps=C.q.steps.map((s,k)=>({k,s,cards:DZ.cards(C,k), text:C.q.cond+' '+s.t+' '+(s.x.how||[]).join(' ')}));
    const P={}; for(const m of (C.q.cond+' '+C.q.steps.map(s=>(s.x.how||[]).join(' ')).join(' ')).matchAll(/(?<![A-Za-z])([A-Z])(₁|₂)?\((−?[\d,]+); (−?[\d,]+); (−?[\d,]+)\)/g)) P[m[1]+(m[2]||'')]=P[m[1]+(m[2]||'')]||[m[3],m[4],m[5]].map(x=>+x.replace('−','-').replace(',','.'));
    all.push({d,v,id:'d'+d+'v'+v,C,steps,P}); }
  const each=fn=>{ for(const x of all) for(const s of x.steps) for(const c of s.cards) for(const [kind,a] of Object.entries(c.a)) fn(x,s,c,kind,a[0],x.id+' ш'+(s.k+1)+' '+c.id+'/'+kind+' '+a[0]); };

  test('сетка: у каждого шага каждого варианта есть карточки и ответ «что строим» в одну-две фразы',()=>{
    let n=0; const bad=[];
    for(const x of all) for(const s of x.steps){ n++; const b=s.cards.find(c=>c.id==='build');
      if(!b){ bad.push(x.id+' ш'+(s.k+1)); continue; }
      if(FX.sents(b.a.build[0]).length>2) bad.push(x.id+' ш'+(s.k+1)+' длинно');
      if(!GR.match({text:'что мы тут делаем',C:x.C,k:s.k,was:'Не понял.',mem:{ids:[]}})) bad.push(x.id+' ш'+(s.k+1)+' молчит'); }
    assert.ok(n>=1500,String(n)); assert.deepEqual(bad.slice(0,10),[]); });

  test('сетка: нет дыр, чисел ответа и координат, чужих букв, фигур и тел; не длиннее трёх фраз',()=>{
    let n=0; const bad=new Set();
    each((x,s,c,kind,t,id)=>{ n++;
      if(/undefined|NaN|null|\[object|  |«»|≈/.test(t)) bad.add('дыра '+id);
      if(t.length>260||FX.sents(t).length>3) bad.add('длинно '+id);
      if(/\d[.,]\d|\d\s*мм|\(\s*−?\d+;|\d{3}/.test(t)) bad.add('число '+id);
      if((t.match(/\d+°/g)||[]).some(d=>d!=='60°'&&d!=='90°')||/\d+°/.test(t)&&!/60|90/.test(s.text+' '+x.C.q.cond)&&!/90°/.test(t)) bad.add('градусы '+id);
      for(const m of t.match(/(?<![A-Za-z])[A-Za-z](?![a-z])/g)||[]) if(s.text.indexOf(m)<0&&!/[xyzaℓ]/.test(m)) bad.add('чужая буква '+m+' '+id);
      for(const w of ['ромб','квадрат','параллелограмм','трапеци','конус','цилиндр','призм','пирамид','куб']){ const has=new RegExp('(^|[^а-яё])'+w,'i'); if(has.test(t)&&!has.test(x.C.q.cond+' '+x.C.site.title)&&!(w==='квадрат'&&/куб/i.test(x.C.q.cond))) bad.add('чужое '+w+' '+id); } });
    assert.ok(n>20000,String(n)); if(process.env.GRIDZ_ALL){ const g=new Map(); for(const b of bad){ const k=b.replace(/dng(\d)v\d+ /,'ng$1 ').slice(0,200); if(!g.has(k)) g.set(k,b); } console.log([...g.values()].join('\n')); } assert.deepEqual([...bad].slice(0,10),[]); });

  const sub=(a,b)=>a.map((v,i)=>v-b[i]), dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0), len=a=>Math.sqrt(dot(a,a));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const online=(P,A,B)=>len(cross(sub(P,A),sub(B,A)))/len(sub(B,A))<0.3;

  test('по координатам: вид прямой MN, чему перпендикулярна, где лежит, через что проходит, сколько, какая ось',()=>{
    let n=0; const bad=new Set(); const ok=(c,id)=>{ n++; if(!c) bad.add(id); };
    each((x,s,c,kind,t,id)=>{ const P=x.P;
      if(x.d==='ng1'){ const flat=Math.abs(P.M[2]-P.N[2])<0.01?'горизонталь':'фронталь';
        if(c.id==='mn'&&/MN — (горизонталь|фронталь)/.test(t)) ok(t.includes('MN — '+flat),id);
        if(c.id==='perp'&&kind==='perp'&&P.K) ok(Math.abs(dot(sub(P.K,P.A),sub(P.N,P.M)))/len(sub(P.K,P.A))/len(sub(P.N,P.M))<0.01,id);
        if(c.id==='k'&&kind==='where'&&P.K) ok(online(P.K,P.M,P.N),id);
        if(c.id==='verts'&&kind==='count'&&/на MN/.test(t)&&P.B&&P.C) ok(online(P.B,P.M,P.N)&&online(P.C,P.M,P.N),id); }
      if(x.d==='ng2'){
        if(c.id==='res'&&kind==='where'){ const X=c.w.find(w=>/^L:[a-z]$/.test(w))[2].toUpperCase(); if(P[X]&&/EF/.test(t)) ok(online(P[X],P.E,P.F),id); }
        if(c.id==='k'&&/середин/.test(t)&&P.K) ok(len(sub(P.K,P.B.map((v,i)=>(v+P.C[i])/2)))<0.3,id);
        if(c.id==='mu'&&kind==='through'){ const X=/через точку ([A-Z])/.exec(t)[1]; ok(s.s.t.includes(X),id); }
        if(c.id==='two'&&kind==='count') ok(/^Две/.test(t),id); }
      if(x.d==='ng3'){
        if(c.id==='h'&&kind==='through'){ const m=/через ([A-Z]) и ([A-Z])/.exec(t); if(m&&P[m[1]]&&P[m[2]]) ok(Math.abs(P[m[1]][2]-P[m[2]][2])<0.15,id); }
        if(c.id==='axis'){ const ax=(t.match(/x₁₄|x₄₅/g)||[]); if(ax.length) ok(s.s.t.includes(ax[0])||/x₄₅/.test(s.s.t)&&ax[0]==='x₄₅',id); } }
      if(x.d==='ng5'){ if(c.id==='k'&&kind==='count'&&P.A&&P.B) ok(/две/i.test(t),id);
        if(c.id==='k'&&kind==='where'){ const K1=P['K₁']||P.K; if(K1) ok(online(K1,P.A,P.B),id); } } });
    assert.ok(n>800,String(n)); assert.deepEqual([...bad].slice(0,10),[]); });

  test('«а потом», «самый», сверка и просьба ответа — не наши; предмет по букве',()=>{ const C=S.taskOf({id:'dng3v1'}), q=text=>GR.match({text,C,k:8,was:'Не понял, о чём именно.',said:['x'],mem:{ids:['axis'],kind:null}});
    for(const t of ['а потом что','какой самый большой угол','сколько миллиметров высота','скажи ответ','спасибо','верно?']) assert.equal(q(t),null,t);
    assert.match(q('что за ось').text,/x₄₅/); });
  test('прямой ответ прежнего слоя не перебиваем; то же другими словами второй раз не говорим',()=>{ const C=S.taskOf({id:'dng2v5'}), q=(text,was,o)=>GR.match(Object.assign({text,C,k:1,was,said:['x'],mem:{ids:['h'],kind:null}},o));
    assert.equal(q('через какую точку вести горизонталь','Через точку C: из неё проводят и hα, и fα.',{aimed:true}),null);
    assert.equal(q('а длина h какая','h ты строишь на этом шаге.'),null);
    const g=q('а f где','f ты строишь на этом шаге. Плоскость задана тремя точками.'); assert.equal(g.card,'f');
    assert.equal(q('а f где','f ты строишь на этом шаге. Плоскость задана тремя точками.',{said:['Смотри: '+g.text]}),null);
    assert.equal(GR.match({text:'а она где лежит до поворота',C:S.taskOf({id:'dng1v6'}),k:4,was:'Не уверен.',said:['x'],mem:{ids:['verts'],kind:null}}),null); });
  test('разговоры через сервер: рабочая держится, на ловушках сетка молчит',async()=>{
    const s=stat(await run(SET.work)); assert.ok(s.верно>=Math.floor(s.реплик*0.85),'рабочая '+s.верно+'/'+s.реплик);
    const t=await traps(SET.trap); assert.deepEqual(t.filter(x=>x.grid).map(x=>x.q),[]); });
}
