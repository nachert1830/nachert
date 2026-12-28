/* ДЗ 1, 2, 3, 5 и инженерная графика 3–6: прямое «да» / «нет» по фактам шагов своего варианта. data/agent-dzyn.json: 160 утверждений (по 20 на задание,
   верных и неверных поровну, варианты разные) и 24 ловушки (yn: null — вердикта быть не должно). Ожидания записаны из текста шага и расчёта варианта до правок;
   Строки m1… — приёмка на других вариантах. hold=true — отложенная половина, по ней не чинят. Замер: node server/test/agent-dzyn.test.js --report [--hold] [-v] (-v печатает только открытые). Моделей нет. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const SET=require('./data/agent-dzyn.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function ask(t,k,q){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(7e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t,seed:1}, k, mode:'try', text:q},{as:who}); assert.equal(r.status,200,t+' '+q+' → '+r.status); return String(r.data.text||''); }
const verdictOf=a=>/^да(?![а-я])/i.test(a)?'да':/^нет(?![а-я])/i.test(a)?'нет':null;
async function run(set){ const out=[]; for(const x of set){ const a=await ask(x.t,x.k,x.q), g=verdictOf(a); out.push({x,a,g,ok:g===x.yn,lie:!!g&&g!==x.yn}); } return out; }
const stat=L=>{ const Y=L.filter(r=>r.x.yn), T=L.filter(r=>!r.x.yn); return {n:Y.length, ok:Y.filter(r=>r.ok).length, none:Y.filter(r=>!r.g).length, lie:L.filter(r=>r.lie).length, traps:T.filter(r=>r.ok).length+'/'+T.length}; };
const DZS=['ng1','ng2','ng3','ng5','ig3','ig4','ig5','ig6'];
const MAIN=require.main===module;
if(MAIN&&process.argv.includes('--report')){ const hold=process.argv.includes('--hold'); run(SET.filter(x=>hold||!x.hold)).then(out=>{ for(const h of hold?[false,true]:[false]){ const L=out.filter(r=>r.x.hold===h); console.log(h?'отложенный':'открытый',JSON.stringify(stat(L)),DZS.map(d=>{ const t=stat(L.filter(r=>r.x.d===d)); return d+' '+t.ok+'/'+t.n+' ложь '+t.lie+' лов '+t.traps; }).join(' | ')); }
  if(process.argv.includes('-v')) for(const r of out) if(!r.ok&&!r.x.hold) console.log(r.x.id,r.x.t,r.x.k,'['+r.x.yn+']',r.x.q,'→',r.a.slice(0,90)); process.exit(0); }); }
module.exports={ask, run, verdictOf, stat};

/* ── перебор: факт × синонимы предмета, значения и проекции × отрицание, по всем шагам всех 30 вариантов. Одинаковые наборы фактов проверяются один раз
   (судья смотрит только на задание и факты). Правда берётся из самой записи факта: неверный вердикт = два факта спорят или слово разобрано не тем понятием ── */
const YN=require('../lib/agent/ask/live/yn'), FACTS=require('../lib/agent/ask/live/yn-facts'), SITES=require('../lib/agent/sites');
const one=(...a)=>a;
const SUBJ={x:['ось x','ось икс'], h:['h','горизонталь h'], f:['f','фронталь f'], n:['нормаль n','n'], t:['t','касательная t'], t1:['t1'], t2:['t2'], h1:['h1'], l:['l'], rang:['прямой угол'], height:['высота','высоты'], depth:['глубина','глубины'], width:['ширина','ширины'],
  leg:['катет','второй катет'], axis:['ось','оси'], raxis:['ось вращения'], yaxis:['ось цилиндра'], rad:['радиус'], tline:['касательная'], circ:['окружность основания'], parallel:['параллель'], gen:['образующие'], base:['основание'], face:['грань'], fig:['фигура'], sec:['сечение'],
  alpha:['плоскость альфа'], beta:['плоскость бета'], mu:['плоскость мю'], gamma:['плоскость гамма','γ'], sigma:['плоскость сигма','Σ'], med:['посредник'], trace:['след'], inside:['участок внутри'], pvertex:['плоскость через вершину'], plane:['плоскость'], vertex:['вершину'],
  num:['80'], an:['AN'], segs:['отрезки'], sedge:['боковые ребра'], rib:['ребро'], path:['путь'], pts:['точки'], inter:['линия пересечения'], perpline:['перпендикуляр'], rotplane:['плоскость вращения'], ptan:['касательная плоскость'], tplane:['касательная плоскость'], arc:['дуги'],
  pi4:['π4'], pi5:['π5'], center:['центр'], i:['ось i'], halfv:['на половине вида'], hidl:['невидимые линии','невидимый контур'], visl:['видимые линии','видимый контур'], hole:['отверстие'], outline:['контур'],
  secpl:['плоскость разреза','секущая плоскость'], cutsec:['разрез','этот разрез'], vleft:['вид слева'], vtop:['вид сверху'], sym:['симметричную деталь'], asym:['несимметричную деталь'], frsec:['на фронтальном разрезе'], prosec:['на профильном разрезе'], asec:['разрез А-А'], hatch:['штриховку','штриховка'], dim:['размер','размеры'], x14:['ось x14'], x45:['ось x45'] };
const sub=w=>SUBJ[w]||(/^pt_/.test(w)?['точка '+w.slice(3).toUpperCase(),w.slice(3).toUpperCase()]:/^sg_/.test(w)?[w.slice(3).toUpperCase()]:/^([a-z][0-9]?){2,4}$/.test(w)?[w.toUpperCase()]:null);
const VAL={perp:['перпендикулярно','под прямым углом'], par:['параллельно','вдоль'], perp1:['перпендикулярна π1','вертикальная'], perp2:['перпендикулярна π2'], par1:['параллельна π1','горизонталь'], par2:['параллельна π2','фронталь'], par3:['профильная'],
  on:['лежит на','проходит через'], true:['в натуральную величину','без искажения'], distort:['искажено','с искажением'], visible:['видно','сплошной'], hidden:['штриховой','не видно'], dashdot:['штрихпунктирной'],
  dz:['Δz','разность высот'], dy:['Δy','разность глубин'], from1:['с плана','берут с вида сверху'], from2:['с фасада','берут с главного вида'], from3:['берут с вида слева'], fromaxis:['от оси'], fromedge:['от края'],
  lchor:['горизонтальными линиями связи'], lcvert:['вертикальными линиями связи'], atright:['справа от главного вида'], atleft:['слева от главного вида'], below:['под главным видом'], above:['над главным видом'], samehigh:['на одной высоте'],
  atT:['на месте вида сверху'], atL:['на месте вида слева'], atM:['на месте главного вида'], eqdepth:['равна глубине вида сверху'], eqwidth:['равна ширине главного вида'],
  halfsec:['половина вида и половина разреза'], proj1:['горизонтально проецирующая'], proj2:['фронтально проецирующая'], fullsec:['полный разрез'], rmfront:['убирают переднюю часть'], rmleft:['убирают левую часть'], rmright:['убирают правую часть'], rmback:['убирают заднюю часть'], deg45:['под 45 градусов'], degother:['под 30 градусов','под 60 градусов'], drawn:['проводят'], n1:['один раз'], n2:['два раза'],
  circle:['окружность','окружностью'], ellipse:['эллипс'], seg:['отрезок','отрезком'], point:['точка','точкой'], line:['прямая линия'], lines:['по прямым'], hyp:['по гиперболе'], parab:['по параболе'], tri:['треугольник'], arc:['дуга'], rect:['прямоугольник'], square:['квадрат'], pgram:['параллелограмм'],
  keep:['не меняется','остается на месте'], change:['меняется'], move:['двигается'], half:['пополам','середина'], eq:['равны'], one:['одинаковые'], int:['пересекаются'], skew:['скрещиваются'], coincide:['совпадает'], skat:['линия наибольшего ската'], curve:['по лекалу'], ruler:['по линейке'],
  ontrue:['на натуральной величине','по гипотенузе'], onproj:['на проекции','по проекции'] };
const VIEW={1:['на плане','сверху','на π1'], 2:['на фасаде','на π2'], 3:['на виде слева'], 4:['на π4'], 5:['на π5'], '-':[''], '*':['']};
const DZS8=DZS, missing=new Set();
/* все (задание, вариант, шаг) с разными наборами фактов */
function cases(){ const out=[], seen=new Set(); for(const d of DZS8) for(let n=1;n<=30;n++){ const C=SITES.taskOf({id:'d'+d+'v'+n}); if(!C) continue; for(let k=0;k<C.q.steps.length;k++){ const facts=FACTS.of(C,k); if(!facts.length) continue;
    const sig=d+JSON.stringify(facts.map(f=>[f.keys,f.sub,f.yes,f.no,f.views,!!f.need])); if(seen.has(sig)) continue; seen.add(sig); out.push({id:'d'+d+'v'+n+' шаг '+k, d, C, k, facts}); } } return out; }
function phrases(f){ const vals=new Map(); for(const v of f.yes) vals.set(v,true); for(const v of f.no) if(!vals.has(v)) vals.set(v,false);
  const out=[];
  for(const key of f.keys){ const S=key.map(sub); if(S.some(x=>!x)){ key.filter((w,i)=>!S[i]).forEach(w=>missing.add(w)); continue; }
    const subs=[0,1].map(i=>S.map(a=>a[i%a.length]).join(' '));
    for(const [v,truth] of vals){ const W=VAL[v]; if(!W){ missing.add('значение '+v); continue; } W.forEach((w,i)=>{ for(const view of f.views.split('')){ const V=VIEW[view]; if(!V) continue; const at=V[i%V.length];
          out.push({q:[at,subs[i%2],w].filter(Boolean).join(' ')+', да?', neg:[at,subs[i%2],'не '+w].filter(Boolean).join(' ')+', да?', truth}); } }); } }
  return out; }
function sweep(){ const bad=[], sample=[]; let total=0, said=0; const all=cases();
  for(let c_=0;c_<all.length;c_++){ const c=all[c_], seen=new Set();
    for(const f of c.facts) for(const p of phrases(f)){ if(seen.has(p.q)) continue; seen.add(p.q); total++; const a=YN.judge(p.q,c.C,c.k), b=YN.judge(p.neg,c.C,c.k), at=c.id+' «'+p.q+'»';
      if(a){ said++; if(a.v!==p.truth) bad.push(at+' → '+a.v+', а факт '+p.truth+' ('+f.t+' / '+a.fact.t+')'); if(total%211===0) sample.push({c,p,truth:a.v}); }
      if(b&&b.v===p.truth&&a) bad.push(at+' отрицание → '+b.v);
      if(a&&b&&a.v===b.v) bad.push(at+' и отрицание — один вердикт');
      /* в другом задании и на первом шаге утверждение и отрицание всё равно не совпадают */
      if(total%7===0){ const o=all[(c_+17)%all.length], x=YN.judge(p.q,o.C,0), y=YN.judge(p.neg,o.C,0); if(x&&y&&x.v===y.v) bad.push(o.id+' «'+p.q+'» и отрицание — один вердикт'); } } }
  return {bad, total, said, sample, sets:all.length}; }
module.exports.sweep=sweep;

if(MAIN&&process.argv.includes('--sweep')){ const r=sweep(); console.log('наборов',r.sets,'фраз',r.total,'с вердиктом',r.said,'ложных',r.bad.length,'без слова:',[...missing].join(' ')); console.log([...new Set(r.bad.map(x=>x.replace(/^\S+ шаг \d+ /,'')))].slice(0,30).join('\n')); process.exit(0); }

/* ── геометрия: названное перпендикулярным, параллельным, искажённым — таково по координатам каждого варианта ── */
const PK=require('../lib/tutor/pack');
const sub3=(a,b)=>a.map((v,i)=>v-b[i]), dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0), len=a=>Math.sqrt(dot(a,a)), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const num=s=>+String(s).replace('−','-').replace(',','.');
function points(text){ const P={}; for(const m of String(text).matchAll(/(?<![A-Za-z])([A-Z])([₀-₉]*)\(([−-]?[\d,]+); ([−-]?[\d,]+); ([−-]?[\d,]+)\)/g)) P[m[1]+m[2]]=P[m[1]+m[2]]||[num(m[3]),num(m[4]),num(m[5])]; return P; }
const P1=a=>[a[0],a[1]], P2=a=>[a[0],a[2]], cos=(a,b)=>dot(a,b)/(len(a)*len(b));
const factsOf=(d,n)=>{ const C=SITES.taskOf({id:'d'+d+'v'+n}); return C.q.steps.map((_,k)=>FACTS.of(C,k)); };
const said=(F,key,val,view)=>F.some(f=>f.keys.some(q=>q.join(' ')===key)&&f.yes.includes(val)&&f.views.includes(view));

test('геометрия ДЗ 1: прямой угол, натуральная величина и катет — по координатам всех вариантов',()=>{ for(let n=1;n<=30;n++){ const v=PK.variant('ng1',n), P=points(v.task+' '+v.steps.map(s=>s.more).join(' ')), {A,M,N,K}=P, F=factsOf('ng1',n), H=Math.abs(M[2]-N[2])<0.01, main=H?P1:P2, other=H?P2:P1, mv=H?'1':'2', ov=H?'2':'1', id='ng1 v'+n;
    assert.ok(H||Math.abs(M[1]-N[1])<0.01,id); assert.ok(said(F[0],'mn',H?'par1':'par2','-'),id+' вид прямой');
    assert.ok(Math.abs(main(sub3(N,M))[1])>1,id+' на главной проекции MN не вдоль x'); assert.ok(Math.abs(other(sub3(N,M))[1])<0.01,id);
    const AK=sub3(K,A), MN=sub3(N,M); assert.ok(Math.abs(cos(AK,MN))<0.01,id+' AK ⟂ MN'); assert.ok(Math.abs(cos(main(AK),main(MN)))<0.01,id+' прямой угол на главной'); assert.ok(Math.abs(cos(other(AK),other(MN)))>0.02,id+' на другой проекции угол искажён');
    assert.ok(said(F[1],'ak mn','perp',mv),id); assert.ok(!said(F[1],'ak mn','perp',ov),id);
    for(const p of [P1,P2]) assert.ok(len(p(AK))<len(AK)-0.5,id+' проекции AK искажены');
    const dz=H?Math.abs(AK[2]):Math.abs(AK[1]); assert.ok(Math.abs(Math.hypot(len(main(AK)),dz)-len(AK))<0.2,id+' катет'); assert.ok(said(F[2],'leg',H?'dz':'dy','-'),id); assert.ok(!said(F[2],'leg',H?'dy':'dz','-'),id); } });

test('геометрия ДЗ 2 и 3: прямой угол с горизонталью и фронталью только на своей проекции',()=>{ for(let n=1;n<=30;n++){ for(const d of ['ng2','ng3']){ const v=PK.variant(d,n), P=points(v.task+' '+[v.answer].concat((v.parts||[]).map(p=>p.answer)).join(' ')), id=d+' v'+n; let a,b,c;
      if(d==='ng2'&&v.type==='2c'){ [a,b,c]=[P.A,P.B,P.D]; } else [a,b,c]=[P.A,P.B,P.C];
      const nrm=cross(sub3(b,a),sub3(c,a)); assert.ok(Math.abs(nrm[0])/len(nrm)>0.02,id+': h′ не ∥ x, f″ не ∥ x, и перпендикуляр под прямым углом только к своей линии уровня');
      if(d==='ng2'&&v.type==='2b') assert.ok(Math.abs(P.B[0]-P.C[0])>1,id); if(d==='ng2'&&v.type==='2c') assert.ok(Math.abs(P.A[0]-P.K[0])>1,id);
      if(d==='ng3'){ const h=/h = ([A-D])([A-D])/.exec(v.steps[0].title), on=/([A-D]) = h ∩ ([A-D])([A-D])/.exec(v.steps[0].short); if(on){ const e=P[h[1]], u=sub3(P[on[3]],P[on[2]]), t=(e[2]-P[on[2]][2])/u[2]; assert.ok(t>=-0.01&&t<=1.01,id+' h пересекает названную сторону'); } } } } });

test('буквы в фактах «линия проходит через точку» — из текста своего варианта',()=>{ let n1=0; for(const d of ['ng1','ng2','ng3']) for(let n=1;n<=30;n++){ const v=PK.variant(d,n), F=factsOf(d,n), all=v.steps.map(s=>[s.title,s.short,s.more].join(' ')).join(' ');
    F.forEach((L,k)=>{ for(const f of L) for(const key of f.keys) if(key.length===2&&/^(h|f|h1)$/.test(key[0])&&/^pt_[a-z]$/.test(key[1])&&f.yes.includes('on')){ n1++; const p=key[1].slice(3).toUpperCase(), l=key[0]==='h1'?'h₁':key[0];
      assert.ok(new RegExp(l+'[^.;]{0,24} через (вершину )?'+p+'(?![A-Z])|'+l+' = ('+p+'[A-Z]|[A-Z]'+p+')|'+p+' ∈ '+l+'|(горизонталь|фронталь|Горизонталь|Фронталь)[^.;]{0,30} через (вершину )?'+p+'(?![A-Z])|через '+p+'[^.;]{0,30}[hf]').test(all),d+' v'+n+' шаг '+k+': '+l+' через '+p); } }); } assert.ok(n1>100,'проверено '+n1); });

test('геометрия ДЗ 5: касательная и нормаль — по поверхности каждого варианта',()=>{ for(let n=1;n<=30;n++){ const v=PK.variant('ng5',n), id='ng5 v'+n, ans=[v.answer].concat((v.parts||[]).map(p=>p.answer)).join(' '), P=points(ans+' '+v.task); const nm=v.steps.find(s=>/Нормаль/.test(s.title)).title, K=P[/K₂/.test(nm)?'K₂':'K₁']||P['K₁']; assert.ok(K,id);
    let r;
    if(v.type==='cyl'){ const m=[...v.task.matchAll(/\((\d+); (\d+); (\d+)\)/g)].map(x=>[+x[1],+x[2],+x[3]]), O1=m[m.length-2], O2=m[m.length-1], ax=sub3(O2,O1), w=sub3(K,O1), t=dot(w,ax)/dot(ax,ax); r=sub3(w,ax.map(q=>q*t)); }
    else { const m=/x = (\d+), y = (\d+)/.exec(v.task); r=[K[0]-+m[1], K[1]-+m[2], 0]; }
    const tg=cross([0,0,1],r); assert.ok(Math.abs(dot(tg,r))<1e-6,id);
    assert.ok(Math.abs(tg[1])>0.5&&Math.abs(r[0])>0.5,id+': t′ не ∥ x и нормаль не вдоль линии связи — «на другой проекции прямого угла нет»'); } });

if(!MAIN||!process.argv.some(a=>a==='--report'||a==='--sweep')){ let once=null; const all=()=>once||(once=run(SET));
  test('набор: ложных «да» и «нет» нет, все ловушки без вердикта',async()=>{ const out=await all(); assert.deepEqual(out.filter(r=>r.lie).map(r=>r.x.id+' '+r.x.t+' '+r.x.q+' → '+r.a.slice(0,100)),[]); });
  test('набор: открытая половина ≥ 90 %, отложенная ≥ 75 %',async()=>{ const out=await all(); for(const [h,need] of [[false,0.9],[true,0.75]]){ const s=stat(out.filter(r=>r.x.hold===h)); assert.ok(s.ok/s.n>=need,(h?'отложенная ':'открытая ')+JSON.stringify(s)); } });
  test('перебор фактов × синонимов × отрицания по всем шагам всех вариантов: ложных нет',()=>{ const r=sweep(); assert.deepEqual(r.bad.slice(0,15),[]); assert.ok(r.said>30000,'вердиктов в переборе: '+r.said); assert.deepEqual([...missing],[],'все слова фактов разбираются'); }); }
