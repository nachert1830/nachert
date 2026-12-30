/* Сплошная сетка «шаг × предмет × вид вопроса» (live/grid.js, grid-rk3.js).
   data/agent-grid.json: work и hold — разговоры {t (тип), v (зерно), turns:[[шаг с 1, реплика, что обязано быть («A&&B» — и то и другое), чего быть не должно]]},
   trap — [тип, зерно, шаг, реплика]: сетка молчит. hold написаны до кода, равномерно по типам: по их текстам код не правят и без -v они не печатаются.
   Замер: node server/test/agent-grid.test.js --report [-v] [--hold]; «было» — с AGENT_GRID=0. */
process.env.AGENT_GRID=process.env.AGENT_GRID||'1';
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const GR=require('../lib/agent/ask/live/grid'), G=require('../lib/rk3/gen');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель не нужна'); };
const SET=require('./data/agent-grid.json');
const TYPES='perp fig apex figx tsph tcone ttor tocyl lsurf lsx proj csph pl monge esph'.split(' ');
let app=null, u=0;
async function talk(t,v,turns){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='g'+(++u); app.clock.t+=16*6e4;
  await app.yandex({id:String(8e6+u),first_name:'Студент'},{who}); const out=[];
  for(const [k,q,must,not] of turns){ app.clock.t+=2e4;
    const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t,seed:v}, k:k-1, mode:'try', text:q},{as:who}); assert.equal(r.status,200,t+' ш'+k+' '+q+' → '+r.status);
    out.push({k,q,must,not,text:String(r.data.text||''), ask:r.data.ui&&r.data.ui.ask||{}}); }
  return out; }
const yo=s=>String(s).replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i');
const judge=t=>(t.must?t.must.split('&&').filter(m=>!rx(m).test(yo(t.text))).map(m=>'нет '+m):[]).concat(t.not&&rx(t.not).test(yo(t.text))?['лишнее '+t.not]:[]);
async function run(set){ const out=[]; for(const c of set){ const turns=await talk(c.t,c.v,c.turns); turns.forEach(t=>{ t.bad=judge(t); }); out.push({c,turns}); } return out; }
const stat=L=>{ const T=L.flatMap(x=>x.turns); return {реплик:T.length, верно:T.filter(t=>!t.bad.length).length, разговоров:L.length, целиком:L.filter(x=>x.turns.every(t=>!t.bad.length)).length, сетка:T.filter(t=>t.ask.grid).length}; };
async function traps(list){ const out=[]; for(const [t,v,k,q] of list){ const [x]=await talk(t,v,[[k,q]]); out.push({t,k,q,text:x.text,grid:x.ask.grid}); } return out; }
module.exports={run, stat, traps, SET};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const v=process.argv.includes('-v');
  const show=L=>{ for(const x of L) for(const t of x.turns) if(t.bad.length) console.log(x.c.t+':'+x.c.v,'ш'+t.k,t.q,'→',t.text.slice(0,170),'['+t.bad.join('; ')+']',t.ask.grid||''); };
  const o=await run(SET.work); console.log('рабочая',JSON.stringify(stat(o))); const tr=await traps(SET.trap); console.log('ловушки',tr.length,'сетка молчит',tr.filter(x=>!x.grid).length);
  if(v){ show(o); tr.filter(x=>x.grid).forEach(x=>console.log('ловушка',x.t,x.q,'→',x.text,x.grid)); }
  if(process.argv.includes('--hold')) console.log('отложенная',JSON.stringify(stat(await run(SET.hold))));
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  /* ── сплошная проверка сетки: тип × зерно × шаг × предмет × вид ── */
  const DATA=require('../lib/agent/ask/live/grid-rk3'), FX=require('../lib/agent/ask/live/facts');
  const strip=x=>String(x||'').replace(/<[^>]+>/g,'').replace(/\*\*/g,'');
  const all=[]; for(const t of TYPES) for(let v=1;v<=6;v++){ const q=G.make(t,v), C={q}; const steps=q.steps.map((s,k)=>({k, cards:DATA.cards(C,k)}));
    const text=strip(q.cond)+' '+q.steps.map(s=>strip(s.t)+' '+JSON.stringify(s.x||{})).join(' '); all.push({t,v,q,C,steps,text}); }
  const each=fn=>{ for(const x of all) for(const s of x.steps) for(const c of s.cards) for(const [kind,a] of Object.entries(c.a)) fn(x,s.k,c,kind,a[0],x.t+':'+x.v+' ш'+(s.k+1)+' '+c.id+'/'+kind+' '+a[0]); };

  test('сетка: у каждого шага каждого зерна есть карточки и ответ «что строим» в одну-две фразы',()=>{
    let n=0; const bad=[];
    for(const x of all) for(const s of x.steps){ n++; const b=s.cards.find(c=>c.id==='build');
      if(!b){ bad.push(x.t+':'+x.v+' ш'+(s.k+1)); continue; }
      if(FX.sents(b.a.build[0]).length>2) bad.push(x.t+':'+x.v+' ш'+(s.k+1)+' длинно');
      for(const q of ['что строим','а что мы тут делаем','что за шаг']){ const g=GR.match({text:q,C:x.C,k:s.k,was:'Не понял.',mem:{ids:[]}}); if(!g) bad.push(x.t+':'+x.v+' ш'+(s.k+1)+' молчит: '+q); } }
    assert.ok(n>=550,String(n)); assert.deepEqual(bad.slice(0,10),[]); });

  test('сетка: нет дыр, чисел ответа, чужих букв, чужих фигур; не длиннее двух-трёх фраз',()=>{
    let n=0; const bad=new Set(), cleaners=new Map();
    each((x,k,c,kind,t,id)=>{ n++;
      if(/undefined|NaN|null|\[object|  |«»|≈|\d\s*мм(?! от)/.test(t.replace(/40–60 мм/g,'X'))) bad.add('дыра '+id);
      if(t.length>260||FX.sents(t).length>3) bad.add('длинно '+id);
      let F=cleaners.get(x); if(!F) cleaners.set(x,F=FX.of(x.C)); if(F.hot(t.replace(/40–60 мм|5–7|3–4|30°|\d,\d+·|1:|[0-9]+[″′]|их \d+:|\d+ точки:/g,''))) bad.add('число ответа '+id);
      for(const m of t.match(/(?<![A-Za-z])[A-Za-z](?![a-z])[₀-₉]?/g)||[]){ const ch=m[0]; if(x.text.indexOf(m)<0&&x.text.indexOf(ch)<0&&!/[Rrd]/.test(ch)) bad.add('чужая буква '+m+' '+id); }
      for(const w of ['ромб','квадрат','прямоугольник','параллелограмм']) if(new RegExp(w+'(?!ный треугольник)','i').test(t.replace(/прямоугольн\S+ (\S+ )?треугольник\S*/g,''))&&!new RegExp(w,'i').test(x.text)) bad.add('чужая фигура '+w+' '+id);
      if(/треугольник[а-я]* [A-Z]{3}/.test(t.replace(/прямоугольного треугольника [A-Z]{3}/,''))&&!/треугольник/i.test(strip(x.q.cond))) bad.add('нет треугольника '+id);
      if(/(сфер|конус|цилиндр|тор(а|у)?(?![а-я])|призм|лимон)/.test(t)&&/^(pl|csph|monge|esph|proj|lsurf|lsx)$/.test(x.t)) for(const w of ['сфер','конус','цилиндр','призм','лимон']) if(t.indexOf(w)>=0&&x.text.indexOf(w)<0) bad.add('чужое тело '+w+' '+id); });
    assert.ok(n>14000,String(n)); assert.deepEqual([...bad].slice(0,10),[]); });

  /* расчёт по координатам варианта */
  const sub=(a,b)=>a.map((v,i)=>v-b[i]), dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0), len=a=>Math.sqrt(dot(a,a));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const lines=q=>{ const out={}; for(const [key,p] of Object.entries(q.coords)){ const m=/^([ab]): /.exec(key); if(m) (out[m[1]]=out[m[1]]||[]).push(p); } return out; };
  const on=(P,L)=>len(cross(sub(P,L[0]),sub(L[1],L[0])))/len(sub(L[1],L[0]))<0.05;

  test('по координатам: чему перпендикулярна, где лежит, сколько вершин, симметрия',()=>{
    let n=0; const bad=new Set();
    for(const x of all.filter(y=>/^(perp|fig|apex|figx)$/.test(y.t))){ const L=lines(x.q), m=x.q.meta;
      const from=m.K||m.A, foot=m.K?m.A:m.D||m.V.B, host=m.K||!m.D?"b":on(m.D,L.a)?"a":"b";
      for(const s of x.steps) for(const c of s.cards) for(const [kind,[t]] of Object.entries(c.a)){ const id=x.t+':'+x.v+' ш'+(s.k+1)+' '+c.id+'/'+kind+' '+t;
        /* «Γ / отрезок перпендикулярны прямой …» — вектор из вершины в основание ей перпендикулярен */
        if(/^(gamma|h|f|seg|foot|build)$/.test(c.id)&&s.k<3){ const p=/перпендикуляр\S*(?: к)?(?: прямой)? ([ab])(?![a-z′″])/.exec(t)||/Γ перпендикулярна (?:прямой )?([ab])(?![a-z])/.exec(t);
          if(p&&!/^x/.test(p[1])){ n++; if(Math.abs(dot(sub(foot,from),sub(L[p[1]][1],L[p[1]][0])))/len(sub(foot,from))/len(sub(L[p[1]][1],L[p[1]][0]))>0.01) bad.add('не перпендикулярна '+id); } }
        /* «точка X лежит на прямой …» */
        if(c.id==='foot'){ const p=/(?:лежит на прямой|на прямой) ([ab])(?![a-z′″])/.exec(t); if(p){ n++; if(!on(foot,L[p[1]])) bad.add('не на прямой '+id); } }
        if(c.id==='verts'){ const V=c.w.filter(w=>/^L:/.test(w)).map(w=>w.slice(2).toUpperCase());
          const p=/на прямой ([ab])(?![a-z′″])/.exec(t); if(p) for(const v of V){ n++; if(!on(m.V[v],L[p[1]])) bad.add(v+' не на прямой '+id); }
          if(kind==='count'){ n++; if(/^Две/.test(t)!==(V.length===2)) bad.add('сколько вершин '+id); }
          if(/по обе стороны/.test(t)&&V.length===2){ n++; const O=m.K||m.D, d=sub(L[host][1],L[host][0]); if(dot(sub(m.V[V[0]],O),d)*dot(sub(m.V[V[1]],O),d)>=0) bad.add('не по обе стороны '+id); } }
        if(c.id==='c'&&/симметричн/.test(t)){ n++; const O=m.K||m.D, A=m.A; if(len(sub(m.V.C,O.map((v,i)=>2*v-A[i])))>0.05) bad.add('C не симметрична '+id); } } }
    assert.ok(n>500,String(n)); assert.deepEqual([...bad].slice(0,10),[]); });

  test('по координатам и тексту: нормаль и h, f у касательной; точки входа; счёт точек',()=>{
    let n=0; const bad=new Set(); const dir=a=>a.map(v=>v/len(a));
    for(const x of all.filter(y=>/^(tsph|tcone|ttor|tocyl)$/.test(y.t))){ const q=x.q, nn=dir(q.n);
      assert.ok(Math.abs(dot(nn,dir(q.h)))<0.01&&Math.abs(dot(nn,dir(q.f)))<0.01);
      for(const s of x.steps) for(const c of s.cards) for(const [kind,[t]] of Object.entries(c.a)){ const id=x.t+':'+x.v+' ш'+(s.k+1)+' '+c.id+'/'+kind+' '+t;
        /* «нормаль идёт через центр / через S» — точка S (или центр сферы) лежит на прямой нормали */
        if(c.id==='n'&&/идёт через (центр|[OS] и A)/.test(t)){ n++; const Q=/центр сферы|через центр/.test(t)&&q.surf.k==='sph'?q.surf.O:q.S; if(Q&&len(cross(sub(Q,q.A),nn))>0.05) bad.add('нормаль мимо '+id); } } }
    for(const x of all.filter(y=>y.t==='lsurf'||y.t==='lsx')) for(const s of x.steps) for(const c of s.cards.filter(y=>y.id==='mn')){ n++; const t=c.a.count[0], want=x.q.pts.length;
      if(!new RegExp('^'+({2:'Две',4:'Четыре'}[want]||want)+' ').test(t)) bad.add(x.t+':'+x.v+' точек входа '+want+': '+t); }
    for(const x of all) for(const s of x.steps) for(const c of s.cards){ const a=c.a.count; if(!a||c.id!=='pts') continue; const m=/(?:их|точки) (\d+): ([^.]+)\./.exec(a[0]); if(!m) continue; n++;
      if(m[2].split(/,| и /).filter(Boolean).length!==+m[1]) bad.add(x.t+':'+x.v+' счёт: '+a[0]); }
    assert.ok(n>50,String(n)); assert.deepEqual([...bad].slice(0,10),[]); });
  test('предмет по букве; «а потом», «самый маленький», утверждение и первая реплика без предмета — не наши',()=>{ const G=require('../lib/agent/ask/live/grid'), C=require('../lib/rk3/tutor').taskOf({id:'tsph',seed:1});
    const q=(text,ids,said)=>G.match({text, C, k:2, was:'Не понял, о чём именно. Ты про нормаль?', said:said||['x'], mem:{ids:ids||[],kind:null}});
    assert.deepEqual(G.note({text:'f на плане как',C,k:2,mem:{ids:[]}}).ids,['f']); assert.match(q('а на фасаде?',['f']).text,/^f″/);
    for(const t of ['а потом что','какой самый маленький','окружности не пересекаются','как это сделать','и что с ним']) assert.equal(q(t),null,t); });
  test('разговоры через сервер: рабочая держится, на ловушках сетка молчит',async()=>{
    const s=stat(await run(SET.work)); assert.ok(s.верно>=s.реплик*0.83,'рабочая '+s.верно+'/'+s.реплик);
    const t=await traps(SET.trap); assert.deepEqual(t.filter(x=>x.grid).map(x=>x.q),[]); });
}
