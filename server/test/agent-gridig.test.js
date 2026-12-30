/* Сетка «шаг × предмет × вид вопроса» для ДЗ 4 и инженерной графики (live/grid.js, grid-d4.js, grid-ig.js).
   data/agent-gridig.json: work и hold — разговоры {t (ДЗ), v (вариант), turns:[[шаг с 1, реплика, что обязано быть («A&&B» — и то и другое), чего быть не должно]]},
   trap — [ДЗ, вариант, шаг, реплика]: сетка молчит. hold написаны до кода, равномерно по заданиям и шагам: по их текстам код не правят и без -v они не печатаются.
   Замер: node server/test/agent-gridig.test.js --report [-v] [--hold]; «было» — с AGENT_GRID=0. */
process.env.AGENT_GRID=process.env.AGENT_GRID||'1';
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель не нужна'); };
const SET=require('./data/agent-gridig.json');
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
  const show=L=>{ for(const x of L) for(const t of x.turns) if(t.bad.length) console.log(x.c.t+'v'+x.c.v,'ш'+t.k,t.q,'→',t.text.slice(0,200),'['+t.bad.join('; ')+']',t.ask.grid||''); };
  const o=await run(SET.work); console.log('рабочая',JSON.stringify(stat(o))); const tr=await traps(SET.trap); console.log('ловушки',tr.length,'сетка молчит',tr.filter(x=>!x.grid).length);
  if(v){ show(o); tr.filter(x=>x.grid).forEach(x=>console.log('ловушка',x.t,x.q,'→',x.text,x.grid)); }
  if(process.argv.includes('--hold')) console.log('отложенная',JSON.stringify(stat(await run(SET.hold))));
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  /* ── сплошная проверка сетки: ДЗ 4 и ИГ 3–6 × вариант × шаг × предмет × вид ── */
  const D4=require('../lib/agent/ask/live/grid-d4'), IG=require('../lib/agent/ask/live/grid-ig'), PT=require('../lib/agent/ask/live/part'),
    GR=require('../lib/agent/ask/live/grid'), S=require('../lib/agent/sites'), FX=require('../lib/agent/ask/live/facts');
  const DATA=require('../lib/agent/ask/live/ig-data.json');
  const all=[]; for(const d of ['ng4','ig3','ig4','ig5','ig6']) for(let v=1;v<=30;v++){ const C=S.taskOf({id:'d'+d+'v'+v}), mod=d==='ng4'?D4:IG;
    const steps=C.q.steps.map((s,k)=>({k,s,cards:mod.cards(C,k)}));
    const src=[C.q.cond,C.site.title,JSON.stringify(C.q.steps)].concat(d==='ng4'?[]:steps.map(s=>{ const X=PT.context(C,s.k); return X?JSON.stringify(X.P.feats):''; })).join(' ');
    all.push({d,v,id:'d'+d+'v'+v,C,steps,src}); }
  const each=fn=>{ for(const x of all) for(const s of x.steps) for(const c of s.cards) for(const [kind,a] of Object.entries(c.a)) fn(x,s,c,kind,a[0],x.id+' ш'+(s.k+1)+' '+c.id+'/'+kind+' '+a[0]); };

  test('сетка: у каждого шага каждого варианта есть карточки и ответ «что строим» в одну-две фразы',()=>{
    let n=0; const bad=[];
    for(const x of all) for(const s of x.steps){ n++; const b=s.cards.find(c=>c.id==='build');
      if(!b){ bad.push(x.id+' ш'+(s.k+1)+' нет'); continue; }
      if(FX.sents(b.a.build[0]).length>2) bad.push(x.id+' ш'+(s.k+1)+' длинно');
      if(!GR.match({text:'что мы тут делаем',C:x.C,k:s.k,was:'Не понял.',said:['x'],mem:{ids:[]}})) bad.push(x.id+' ш'+(s.k+1)+' молчит'); }
    assert.equal(n,240+364+424+303+374); assert.deepEqual(bad.slice(0,10),[]); });

  test('сетка: нет дыр и чисел ответа, чужих букв и тел; не длиннее трёх фраз',()=>{
    let n=0; const bad=new Set();
    each((x,s,c,kind,t,id)=>{ n++;
      if(/undefined|NaN|null|\[object|  |«»|≈/.test(t)) bad.add('дыра '+id);
      if(t.length>300||FX.sents(t).length>3) bad.add('длинно '+id);
      /* числа: только номера точек и ГОСТ; диаметр — из названия шага, «10 мм от контура» — правило ГОСТ 2.307 */
      const u=t.replace(/ГОСТ 2\.30\d/g,'').replace(/10 мм от контура/g,'');
      /* высота секущей плоскости и координаты точек — только если они напечатаны в самом задании */
      for(const m of u.match(/\d+[.,]\d+|\d+(?=\s*мм)|\(\s*−?\d+;/g)||[]) if(x.src.indexOf(m)<0) bad.add('число '+m+' '+id);
      for(const m of u.match(/Ø\d+/g)||[]) if(x.src.indexOf(m)<0) bad.add('чужой диаметр '+id);
      for(const m of u.match(/(?<![A-Za-z])[A-Za-z](?![a-z])/g)||[]) if(x.src.indexOf(m)<0&&!/^[xyzRK]$/.test(m)) bad.add('чужая буква '+m+' '+id);
      for(const w of ['конус','цилиндр','призм','пирамид','параллелепипед','полутор','полусфер','шестигран']) if(new RegExp('(^|[^а-яё])'+w,'i').test(t)&&x.src.toLowerCase().indexOf(w)<0&&!(w==='цилиндр'&&/Ø/.test(x.src))&&!(w==='конус'&&/коническ/i.test(x.src))) bad.add('чужое тело '+w+' '+id); });
    assert.ok(n>20000,String(n)); assert.deepEqual([...bad].slice(0,10),[]); });

  test('расчётом: опорных точек столько и те же, что в тексте шага; тела ДЗ 4 — из условия',()=>{
    let n=0; const bad=new Set(), NUM={'одна':1,'две':2,'три':3,'четыре':4,'пять':5,'шесть':6,'семь':7,'восемь':8,'девять':9,'десять':10,'одиннадцать':11,'двенадцать':12};
    each((x,s,c,kind,t,id)=>{ if(x.d!=='ng4') return;
      const m=kind==='count'&&/^(?:Опорных здесь|Опорных на этой линии) (\S+?):? точк[аи] ([\d, и]+)\./.exec(t); if(!m) return; n++;
      const list=(m[2].match(/\d+/g)||[]).map(Number);
      if((NUM[m[1].toLowerCase()]||+m[1])!==list.length) bad.add('счёт '+id);
      const txt=s.s.t+' '+JSON.stringify(s.s.x);
      for(const p of list) if(!new RegExp('(^|[^\\d,])'+p+'([^\\d,]|,\\D|$)').test(txt)) bad.add('нет точки '+p+' '+id); });
    for(const x of all.filter(y=>y.d==='ng4')){ const b=x.steps[0].cards.find(c=>c.id==='bodies'); if(!b) continue; n++;
      for(const a of Object.values(b.a)) for(const w of ['конус','цилиндр','призм','пирамид','полутор','полусфер']) if(a[0].toLowerCase().indexOf(w)>=0&&x.C.q.steps[0].t.toLowerCase().indexOf(w)<0) bad.add('тело '+w+' '+x.id); }
    assert.ok(n>=150,String(n)); assert.deepEqual([...bad].slice(0,10),[]); });

  test('расчётом: «кружком» — только там, где у элемента на этом виде есть окружность; «насквозь» не спорит с названием и данными',()=>{
    let n=0; const bad=new Set(), V={'на главном виде':'F','на виде сверху':'T','на виде слева':'L'};
    for(const x of all.filter(y=>y.d!=='ng4')) for(const s of x.steps){ const el=s.cards.find(c=>c.id==='el'), m=/^(?:feat|topk)-(\d+)$/.exec((PT.context(x.C,s.k)||{st:{}}).st.id||'');
      if(!el||!m) continue; const X=PT.context(x.C,s.k), F=(X.cur&&X.cur.F)||X.P.feats[+m[1]], id=x.id+' ш'+(s.k+1);
      const r=el.a.round&&/(на главном виде|на виде сверху|на виде слева) даёт окружность/.exec(el.a.round[0]);
      if(r){ n++; const c=F.v[V[r[1]]]||{}; /* цилиндр виден окружностью вдоль своей оси: вертикальный — сверху, «спереди назад» — спереди, поперёк — слева; у конуса с вертикальной осью — сверху */
        const ok=(F.prims||[]).some(p=>({'cyl':'T','cone':'T','hcyl':p.ax==='y'?'F':p.ax==='x'?'L':''})[p.t]===V[r[1]])||c.circ||c.arc; if(!ok) bad.add('круг '+id+' '+el.a.round[0]); }
      const th=el.a.thru&&el.a.thru[0]; if(th){ n++; const raw=(DATA[x.d+'.'+x.C.site.n]||{feats:[]}).feats[+m[1]]||{};
        if(F.kind!=='sub') bad.add('насквозь у тела '+id);
        if(/^Нет/.test(th)&&/сквозн/i.test(el.name)) bad.add('сквозное названо глухим '+id);
        if(/^Да/.test(th)&&/глух/i.test(el.name)) bad.add('глухое названо сквозным '+id);
        if(/^Да/.test(th)&&!(raw.ends||[]).every(e=>Object.values(e).some(a=>a.indexOf('mat')<0))) bad.add('нет выхода '+id); } }
    assert.ok(n>100,String(n)); assert.deepEqual([...bad].slice(0,10),[]); });

  test('«а потом», «самый», сверка и просьба ответа — не наши',()=>{ const C=S.taskOf({id:'dig5v7'});
    for(const t of ['а потом что','какой самый большой угол','сколько миллиметров высота','скажи ответ','спасибо','верно?','у меня не сходится'])
      assert.equal(GR.match({text:t,C,k:3,was:'Не понял, о чём именно.',said:['x'],mem:{ids:[]}}),null,t); });

  test('разговоры через сервер: рабочая держится, на ловушках сетка молчит',async()=>{
    const s=stat(await run(SET.work)); assert.ok(s.верно>=Math.floor(s.реплик*0.93),'рабочая '+s.верно+'/'+s.реплик);
    const t=await traps(SET.trap); assert.deepEqual(t.filter(x=>x.grid).map(x=>x.q),[]); });
  test('короткий оборот — прямо; похожие слова о другом — молчим',()=>{ const q=(id,k,text,o)=>GR.match(Object.assign({text,C:S.taskOf({id}),k,was:'Не понял, спроси иначе.',said:['x'],mem:{ids:[],kind:null}},o));
    assert.match(q('dng4v6',1,'самая нижняя где').text,/^Точки 4 и 5/); assert.match(q('dig3v7',4,'это пустота?').text,/часть самой детали/); assert.match(q('dig6v18',5,'центр где').text,/ни центра, ни радиуса нет/);
    assert.match(q('dig4v9',8,'с какой стороны разрез').text,/разрез справа/); assert.match(q('dig6v5',11,'куда ставить').text,/на место вида сверху/);
    for(const [id,k,t] of [['dng4v23',0,'а конус с цилиндром?'],['dng4v3',1,'с какой точки линию начинать искать'],['dng4v8',3,'где менять линию'],['dig6v5',7,'на какой высоте резать'],['dig3v11',3,'как чертить отверстие'],['dig4v2',4,'почему точек столько']]) assert.equal(q(id,k,t),null,t); });
}
