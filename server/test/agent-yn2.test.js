/* РК3, ДЗ 4 и тетрадь: прямое «да» / «нет» на утверждение своими словами. data/agent-yn2.json: 180 утверждений (РК3 — 70, ДЗ 4 — 40, тетрадь — 70; верных и
   неверных поровну) и 18 ловушек (yn: null — вердикта быть не должно). hold=true — другая манера, по ним не чинят, только меряют. Ожидания выведены из текстов шагов.
   Замер «до» (main 2e0d51a): открытый 57/90 (без вердикта 33, ложных 2: по одному в РК3 и ДЗ 4; ловушки 8/10), hold 19/90 (без вердикта 71, ложных 0; ловушки 8/8).
   По частям «до»: РК3 17/35 и 7/35, ДЗ 4 13/20 и 5/20, тетрадь 27/35 и 7/35.
   Замер: node server/test/agent-yn2.test.js --report [--hold] [-v] (-v печатает только открытые). Моделей нет.
   Две ловушки открытой части заменены после замера «до»: на них отвечал прежний код, и по данным шага он был прав. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const SET=require('./data/agent-yn2.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function ask(t,seed,k,q){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(6e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t,seed}, k, mode:'try', text:q},{as:who}); assert.equal(r.status,200,t+' '+q+' → '+r.status); return String(r.data.text||''); }
const verdictOf=a=>/^да(?![а-я])/i.test(a)?'да':/^нет(?![а-я])/i.test(a)?'нет':null;
async function run(set){ const out=[]; for(const x of set){ const a=await ask(x.t,x.seed,x.k,x.q), g=verdictOf(a); out.push({x,a,g,ok:g===x.yn,lie:!!g&&g!==x.yn}); } return out; }
const stat=L=>{ const Y=L.filter(r=>r.x.yn), T=L.filter(r=>!r.x.yn); return {n:Y.length, ok:Y.filter(r=>r.ok).length, none:Y.filter(r=>!r.g).length, lie:L.filter(r=>r.lie).length, traps:T.filter(r=>r.ok).length+'/'+T.length}; };
const MAIN=require.main===module;
if(MAIN&&process.argv.includes('--report')) run(SET.filter(x=>!x.hold||process.argv.includes('--hold'))).then(out=>{ for(const h of process.argv.includes('--hold')?[false,true]:[false]){ const L=out.filter(r=>r.x.hold===h); console.log(h?'hold':'открытый',JSON.stringify(stat(L)),['rk3','dz4','wb'].map(s=>{ const t=stat(L.filter(r=>r.x.sec===s)); return s+' '+t.ok+'/'+t.n+' ложь '+t.lie+' ловушки '+t.traps; }).join(' | ')); }
  if(process.argv.includes('-v')) for(const r of out) if(!r.ok&&!r.x.hold) console.log(r.x.id,r.x.t,r.x.k,'['+r.x.yn+']',r.x.q,'\n   →',r.a.slice(0,150)); process.exit(0); });
else if(!MAIN||!process.argv.includes('--sweep')){ let once=null; const all=()=>once||(once=run(SET));
  test('да/нет по фактам шагов: ложных нет, все ловушки без вердикта',async()=>{ const out=await all(), bad=out.filter(r=>r.lie); assert.deepEqual(bad.map(r=>r.x.id+' '+r.x.q+' → '+r.a.slice(0,100)),[]); });
  test('да/нет по фактам шагов: открытый ≥ 85 %, отложенный ≥ 70 %',async()=>{ const out=await all(); for(const [h,need] of [[false,0.85],[true,0.7]]){ const s=stat(out.filter(r=>r.x.hold===h)); assert.ok(s.ok/s.n>=need,(h?'hold ':'открытый ')+s.ok+'/'+s.n); } }); }
module.exports={ask, run, verdictOf, stat};

/* ── перебор: каждый факт × синонимы предмета, значения и проекции × отрицание, по всем шагам всех вариантов. Правда берётся из самой записи факта ── */
const YN=require('../lib/agent/ask/live/yn'), FACTS=require('../lib/agent/ask/live/yn-facts'), GEN=require('../lib/rk3/gen');
const SUBJ={x:['ось x','ось икс'], taxis:['ось тора'], caxis:['ось конуса'], yaxis:['ось цилиндра'], saxis:['ось сферы','ось шара'], raxis:['ось вращения'], fraxis:['ось раструба'], axis:['оси','ось'],
  parallel:['параллель'], sec:['сечение','срез'], inter:['линия пересечения'], med:['посредники','посредник'], circ:['окружность сечения'], ph:['горизонтальная плоскость'], pf:['фронтальная плоскость'], sphere:['сфера','шар'],
  cone:['конус'], icone:['наклонный конус'], cyl:['цилиндр'], icyl:['наклонный цилиндр'], torus:['тор'], prism:['призма'], flare:['раструб'], conoid:['коноид'], ellipsoid:['эллипсоид'],
  gen:['образующие','образующая'], meridian:['главный меридиан'], rad:['радиус'], n:['нормаль n','n'], tline:['касательная t'], gamma:['плоскость гамма','Γ'], sigma:['плоскость сигма','Σ'], alpha:['плоскость альфа','α'],
  plane:['плоскость'], pvertex:['плоскость через вершину'], tplane:['касательная плоскость'], base:['основание'], diag:['диагонали'], rhomb:['ромба'], rib:['рёбра'], path:['путь'], height:['высота'], center:['центр'], vertex:['вершину'],
  pts:['точки'], trace:['след'], inside:['участок внутри тела'], lc:['линии связи'], gbody:['поверхность'], ellipses:['эллипсы'], segs:['отрезки'], num:['1 и 2'], cde:['дуга CDE'], leg:['катет'], opor:['опорные'], midpt:['промежуточные точки'],
  part:['закрытые участки'], outline:['очерка'], x14:['ось x14'], h:['h','горизонталь h'], f:['f','фронталь f'], a:['прямая a','a'], b:['прямая b','b'], t:['t'], i:['ось i'] };
const sub=w=>SUBJ[w]||(/^pt_/.test(w)?['точка '+w.slice(3).toUpperCase(),w.slice(3).toUpperCase()]:/^[a-z]{2,3}$/.test(w)?[w.toUpperCase()]:/^[a-z][0-9]?$/.test(w)?[w]:null);
const VAL={circle:['окружность','окружностью','кругом'], ellipse:['эллипс','эллипсом','овал'], seg:['отрезок','отрезком'], point:['точка','точкой'], line:['прямая линия'], lines:['по двум прямым','по прямым','по образующим'],
  hyp:['по гиперболе'], parab:['по параболе'], tri:['по треугольнику'], rect:['прямоугольник'], arc:['дуга'], spiral:['спираль'], rtri:['прямоугольным треугольником'], ncurve:['по кривой'],
  perp:['перпендикулярно','под прямым углом'], par:['параллельно','вдоль','паралельно'], incl:['наклонена'], perp1:['перпендикулярна π1','вертикальная','горизонтально-проецирующая'], par1:['параллельна π1','горизонтальная'],
  perp2:['перпендикулярна π2','фронтально-проецирующая'], par2:['параллельна π2','фронталь'], on:['лежит на','проходит через'], int:['пересекаются'], skew:['скрещиваются'], keep:['не меняется','сохраняется'], change:['меняется'],
  ph:['горизонтальные плоскости'], pf:['фронтальные плоскости'], sph:['сферы'], csph:['концентрические сферы'], esph:['эксцентрические сферы'], flat:['плоскости'],
  ready:['уже есть','уже готова','уже дана'], build:['надо строить'], curve:['по лекалу','плавной кривой'], ruler:['по линейке'], one:['один','общий'], own:['свой','разный'], ruled:['линейчатый'], revol:['поверхность вращения'],
  true:['в натуральную величину','без искажения'], distort:['искажено','с искажением'], hidden:['штриховая','не видна'], visible:['видна','сплошная'], half:['пополам'], n1:['одна'], n2:['две'], along:['вдоль образующей'], onept:['в одной точке'],
  coincide:['совпадает'], insc:['вписана'], dz:['разность высот'], dy:['разность глубин'], near:['ближняя'], far:['дальняя'], need:['нужны'], proj:['проецирующая'], axint:['в точке пересечения осей'] };
const VIEW={1:['на плане','сверху','на горизонтальной проекции','на π1'], 2:['на фасаде','спереди','на фронтальной проекции','на π2'], 4:['на π4'], '-':[''], '*':['']};
/* задачи перебора: РК3 — по варианту каждого вида построения, ДЗ 4 — по варианту каждого набора посредников, тетрадь — все */
function cases(){ const out=[], PK=require('../lib/tutor/pack');
  for(const t of ['ttor','tcone','tsph','tocyl','csph','esph','lsurf','lsx','monge','perp','proj','pl','fig','figx']){ const seen=new Set();
    for(let s=1;s<=30;s++){ const q=GEN.make(t,s), key=q.steps.map(x=>String(x.x&&x.x.goal).slice(0,40).replace(/[0-9]/g,'')).join('|'); if(seen.has(key)) continue; seen.add(key); out.push({id:t+':'+s, C:{q}, n:q.steps.length}); } }
  const meds=new Set(); for(let n=1;n<=40;n++){ let v; try{ v=PK.variant('ng4',n); }catch(e){ continue; } if(!v) continue; const m=(/Посредники: ([^.]*)\./.exec(v.steps[0].short)||[])[1]; if(!m||meds.has(m)) continue; meds.add(m); out.push({id:'dng4v'+n, C:{site:{d:'ng4',n},q:{type:'dng4v'+n,seed:1}}, n:v.steps.length}); }
  for(let n=68;n<=89;n++){ const v=PK.variant('wb-ng',n); if(v) out.push({id:'wng'+n, C:{site:{d:'wb-ng',n},q:{type:'wng'+n,seed:1}}, n:v.steps.length}); }
  return out; }
/* одна и та же запись факта на соседних шагах даёт те же фразы — повторно не проверяем */
function phrases(f){ const vals=new Map();
  for(const v of f.yes) vals.set(v,true); for(const v of f.no) vals.set(v,false); for(const g of YN.EXCL) for(const v of f.yes) if(g.includes(v)) for(const w of g) if(w!==v&&VAL[w]&&!vals.has(w)) vals.set(w,false);
  const out=[];
  for(const key of f.keys){ const S=key.map(sub); if(S.some(x=>!x)) continue;
    const subs=[0,1].map(i=>S.map(a=>a[i%a.length]).join(' '));
    for(const [v,truth] of vals){ const W=VAL[v]; if(!W) continue; W.forEach((w,i)=>{ for(const view of f.views.split('')){ const V=VIEW[view]; const at=V[i%V.length];
          out.push({q:[at,subs[i%2],w].filter(Boolean).join(' ')+', да?', neg:[at,subs[i%2],'не '+w].filter(Boolean).join(' ')+', да?', truth, v}); } }); } }
  return out; }
function sweep(){ const bad=[], seen=new Map(), sample=[]; let total=0, said=0; const C_=cases();
  for(const c of C_){ for(let k=0;k<c.n;k++){ const facts=FACTS.of(c.C,k)||[];
    for(const f of facts) for(const p of phrases(f)){ const id=c.id+':'+k+'|'+p.q; if(seen.has(id)) continue; seen.set(id,1); total++;
      const a=YN.judge(p.q,c.C,k), b=YN.judge(p.neg,c.C,k), at=c.id+' шаг '+k+' «'+p.q+'»';
      if(a){ said++; if(a.v!==p.truth) bad.push(at+' → '+a.v+', а факт '+p.truth+' ('+f.t+' / '+a.fact.t+')'); }
      if(b&&b.v===p.truth) bad.push(at+' отрицание → '+b.v);
      if(a&&b&&a.v===b.v) bad.push(at+' и отрицание — один вердикт');
      if(a&&total%23===0&&c.C) sample.push({c,k,p,truth:a.v});
      /* где факт не действует: на прежних шагах и в чужой задаче утверждение и отрицание всё равно не совпадают */
      for(const [d,j] of [[c,0],[C_[(C_.indexOf(c)+7)%C_.length],0]]){ const id2=d.id+':'+j+'|'+p.q; if(seen.has(id2)) continue; seen.set(id2,1); const x=YN.judge(p.q,d.C,j), y=YN.judge(p.neg,d.C,j); if(x&&y&&x.v===y.v) bad.push(d.id+' шаг '+j+' «'+p.q+'» и отрицание — один вердикт'); } } } }
  return {bad, total, said, sample}; }
module.exports.sweep=sweep; module.exports.cases=cases;
if(MAIN&&process.argv.includes('--sweep')){ const r=sweep(); console.log('фраз',r.total,'с вердиктом',r.said,'ложных',r.bad.length,'в выборке',r.sample.length); console.log([...new Set(r.bad.map(x=>x.replace(/^\S+ шаг \d+ /,'')))].slice(0,60).join('\n')); process.exit(0); }
if(!MAIN||!process.argv.some(a=>a==='--report'||a==='--sweep')){ let once=null; const swept=()=>once||(once=sweep());
  test('перебор фактов × синонимов × отрицания по всем шагам и вариантам: ложных нет',()=>{ const r=swept(); assert.deepEqual(r.bad.slice(0,15),[]); assert.ok(r.said>3000,'вердиктов в переборе '+r.said); });
  test('тот же перебор через сервер (каждая 23-я фраза): «да» и «нет» не перевёрнуты, отрицание не получает тот же вердикт',async()=>{ const S=swept().sample, step=Math.max(1,Math.floor(S.length/500)), bad=[];
    for(let i=0;i<S.length;i+=step){ const {c,k,p,truth}=S[i], want=truth?'да':'нет', t=c.id.split(':')[0], seed=+(c.id.split(':')[1]||1);
      const a=verdictOf(await ask(t,seed,k,p.q)), b=verdictOf(await ask(t,seed,k,p.neg));
      if(a&&a!==want) bad.push(c.id+' '+k+' «'+p.q+'» → '+a); if(b===want) bad.push(c.id+' '+k+' «'+p.neg+'» → '+b); }
    assert.deepEqual(bad.slice(0,15),[]); }); }

test('переспрос на конце («не так ли», «нет?») — не отрицание; «не должны» требованием не подтверждаем', () => {
  const YN = require('../lib/agent/ask/live/yn'), C = { site: { d: 'ng4', n: 1 }, q: { type: 'dng4v1', seed: 1 } };
  const v = q => { const r = YN.judge(q, C, 4); return r ? r.v : null; };
  for (const tag of [', не так ли?', ', не так?', ', не правда ли?', ', нет?', ', не?', ', да не?']) {
    assert.strictEqual(v('посредники тут плоскости' + tag), false, tag); assert.strictEqual(v('посредники тут сферы' + tag), true, tag); }
  assert.strictEqual(v('не правда ли, посредники тут плоскости?'), false);
  assert.strictEqual(v('это же не значит, что посредники тут плоскости?'), null);
  assert.strictEqual(v('оси не должны пересекаться?'), null);
});
