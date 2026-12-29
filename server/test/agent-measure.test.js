/* «Проверь мою величину» (agent/ask/live/measure.js): длины, радиусы, углы, Δ и несколько точек. data/agent-measure.json: [задача, шаг с 0, реплика, ожидание, величины…].
   Чисел в наборе нет: {ok} {proj} {swap} {bad} {half} {dbl} {comp} {supp} тест считает сам по координатам задачи, не проверяемым кодом.
   work — рабочая, hold — отложенная (написана до кода, по её текстам код не правят), trap — ловушки: слой молчит.
   Замер: node server/test/agent-measure.test.js --report [-v]   (-v печатает только рабочие и ловушки) */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const M=require('../lib/agent/ask/live/measure'), S=require('../lib/agent/sites'), T=require('../lib/rk3/tutor'), G=require('../lib/rk3/gen');
const SET=require('./data/agent-measure.json');
const strip=s=>String(s||'').replace(/<[^>]+>/g,''), n=s=>+String(s).replace(/[−–]/,'-').replace(',','.');
const taskOf=t=>/v\d+$/.test(t)?S.taskOf({id:t}):T.taskOf({id:t,seed:4211,k:0,mode:'try'});

/* точки задачи — своим разбором условия, ответа и шагов; РК3 — из построения генератора */
function pointsOf(C){ const P={}, q=C.q;
  if(!C.site){ const m=G.make(C.id,4211,false).meta||{}; for(const [k,p] of Object.entries(m)) if(Array.isArray(p)&&p.length===3&&typeof p[0]==='number') P[k]=p; Object.assign(P,m.V||{}); if(C.id==='fig') P.M=m.D; return P; }
  [q.cond,q.ansText].concat(q.steps.flatMap(s=>(s.x.how||[]))).forEach(t=>{ for(const m of strip(t).matchAll(/([A-Z][₀-₉]?)\(([−-]?[\d,]+); ([−-]?[\d,]+); ([−-]?[\d,]+)\)/g)) if(!P[m[1]]) P[m[1]]=[n(m[2]),n(m[3]),n(m[4])]; }); return P; }
const sub=(a,b)=>a.map((x,i)=>x-b[i]), dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0), len=a=>Math.sqrt(dot(a,a)), mul=(a,k)=>a.map(x=>x*k);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], deg=x=>x*180/Math.PI;
const off=(p,a,b)=>{ const u=sub(b,a), w=sub(p,a); return sub(w,mul(u,dot(w,u)/dot(u,u))); };   /* перпендикуляр от прямой ab к p */
const normal=(A,B,C)=>{ const v=cross(sub(B,A),sub(C,A)); return mul(v,1/len(v)); };
function value(C,spec){ const [kind,...a]=spec.split(' '), P=pointsOf(C), p=i=>{ assert.ok(P[a[i]],C.id+': нет точки '+a[i]); return P[a[i]]; };
  const fromAns=re=>n(re.exec(strip(C.q.ansText||C.q.answer)+' '+C.q.steps.map(s=>[s.t].concat(s.x.how||[]).map(strip).join(' ')).join(' '))[1]);
  if(kind==='const') return {ok:+a[0]};
  if(kind==='rmin') return {ok:fromAns(/Rmin ≈ ([\d,]+)/), swap:fromAns(/Меньшая сфера \(O″T₂″ ≈ ([\d,]+)/)};
  if(kind==='rmax') return {ok:fromAns(/Rmax ≈ ([\d,]+)/)};
  if(kind==='r1') return {ok:len(off(P.B,P.A,P.D))};
  if(kind==='H') return {ok:Math.abs(dot(sub(p(0),p(1)),normal(p(1),p(2),p(3))))};
  if(kind==='dih'){ const A=p(0), B=p(1), u=off(p(2),A,B), v=off(p(3),A,B); return {ok:deg(Math.acos(dot(u,v)/len(u)/len(v))), ang:true}; }
  if(kind==='phi'||kind==='psi'){ const v=sub(p(1),p(0)), x=deg(Math.asin(Math.abs(dot(v,normal(p(1),p(2),p(3))))/len(v))); return {ok:kind==='phi'?x:90-x, ang:true}; }
  const A=p(0), B=p(1), d=sub(B,A), L=len(d), h=Math.hypot(d[0],d[1]);
  if(kind==='len') return {ok:L, proj:h, swap:Math.hypot(h,d[1])};
  if(kind==='proj') return {ok:h};
  if(kind==='dz') return {ok:Math.abs(d[2]), swap:Math.abs(d[1])};
  if(kind==='side') return {ok:2*L/Math.sqrt(3)};
  if(kind==='alpha') return {ok:deg(Math.asin(Math.abs(d[2])/L)), ang:true};
  if(kind==='beta') return {ok:deg(Math.asin(Math.abs(d[1])/L)), ang:true};
  if(kind==='betaP') return {ok:deg(Math.acos(Math.abs(normal(p(0),p(1),p(2))[1]))), ang:true};
  throw new Error('нет расчёта '+spec); }
const fmt=x=>String(Math.round(x*10)/10).replace('.',',');
const wrong=v=>v.ang?v.ok+Math.max(12,v.ok*0.25):v.ok*1.25+3;
function fill(C,q,specs){ const V=specs.map(s=>value(C,s)), P=pointsOf(C);
  return q.replace(/\{(x|y|z|ybad):([^}]+)\}/g,(m,a,name)=>String(Math.round(a==='ybad'?P[name][1]+25:P[name]['xyz'.indexOf(a)])))
    .replace(/\{(pt|ptc|ptbad):([^}]+)\}/g,(m,a,name)=>P[name].map((x,i)=>Math.round(a==='ptbad'&&i===1?x+25:x)).join(' '))
    .replace(/\{(ok|proj|swap|bad|bada|half|dbl|comp|supp)([23])?\}/g,(m,a,i)=>{ const v=V[a==='bada'?1:i?i-1:0];
      return fmt(a==='bad'||a==='bada'?wrong(v):a==='half'?v.ok/2:a==='dbl'?v.ok*2:a==='comp'?90-v.ok:a==='supp'?180-v.ok:v[a]); }); }

const YES=/да, (сошлось|верно)/i, NO=/не сход/i;
const CAUSE={proj:/проекции вместо натуральной/, swap:/Δy вместо Δz/, comp:/дополняющ/, half:/половин|удвоен/, small:/меньшая вписанная/};
function check(row){ const [t,k,q,exp,...specs]=row, C=taskOf(t), text=fill(C,q,specs), got=M.answer(text,C,k), a=got?got.text:'';
  const ok=exp==='trap'||exp===undefined?!got: !got?false
    :exp==='ok'||exp==='ok0'?YES.test(a)&&!NO.test(a) :exp==='ok2'?(a.match(/да, верно/gi)||[]).length===2
    :exp==='no'?NO.test(a)&&!YES.test(a) :exp==='no2'?(a.match(/нет, не сход/gi)||[]).length===2
    :exp==='mix'?YES.test(a)&&NO.test(a)
    :exp==='ask'?got.v===null&&!YES.test(a)&&!NO.test(a)&&/напиши|уточни|назови|сверить|пришли/i.test(a)
    :exp==='no0'?!YES.test(a)
    :NO.test(a)&&CAUSE[exp].test(a);
  return {t, k, q:text, exp:exp||'trap', a, ok, got}; }
const run=name=>SET[name].map(check);
module.exports={run, check, value, fill, taskOf, SET};

if(require.main===module&&process.argv.includes('--report')){ for(const s of ['work','hold','trap']){ const R=run(s), bad=R.filter(r=>!r.ok);
    console.log(s,R.length-bad.length+'/'+R.length, 'ложных «сошлось»:',R.filter(r=>!r.ok&&YES.test(r.a)).length,'ложных «не сходится»:',R.filter(r=>/^(ok|ok0|ok2|ask)$/.test(r.exp)&&NO.test(r.a)).length);
    if(s!=='hold'&&process.argv.includes('-v')) for(const r of bad) console.log('  ',r.t,'ш'+(r.k+1),JSON.stringify(r.q),r.exp,'→',r.a||'(молчит)'); }
  process.exit(0); }
else {
  test('рабочая: сошлось / не сошлось / причина / уточнить',()=>{ const bad=run('work').filter(r=>!r.ok).map(r=>r.t+' ш'+(r.k+1)+' '+r.q+' ['+r.exp+'] → '+r.a); assert.deepEqual(bad,[]); });
  test('ловушки: слой молчит',()=>{ assert.deepEqual(run('trap').filter(r=>!r.ok).map(r=>r.q+' → '+r.a),[]); });
  test('чисел в ответах нет',()=>{ const bad=run('work').concat(run('hold')).filter(r=>/\d/.test(r.a)).map(r=>r.q+' → '+r.a); assert.deepEqual(bad,[]); });
  test('через агента: число получает сверку, а не похвалу; подбор числами останавливается',async()=>{ const {club}=require('./helpers'), PF=require('../../tools/agent/preflight'), RT=require('../lib/agent/route');
    const off=async()=>{ throw new Error('модель выключена'); }, agent=RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'t', AGENT_MIND:'0'}));
    const c=club({cfg:{openSignup:true, agent}, agentModels:{reader:off, planner:off, mk:()=>off}}); await c.yandex({id:'8100001', first_name:'С'},{who:'m'});
    const say=async text=>{ c.clock.t+=3e4; return (await c.call('POST','/api/marmelad',{about:'agent', task:{id:'perp',seed:4211}, k:3, mode:'try', text},{as:'m'})).data.text; };
    const len=value(taskOf('perp'),'len A D').ok; assert.match(await say('ad = '+fmt(len)),/^Да, сошлось: AD/); assert.match(await say('ad = '+fmt(len*1.5)),/^Нет, не сходится: AD/);
    const R=[]; for(let i=1;i<=8;i++) R.push(await say('ad = '+fmt(len*1.6+i))); assert.ok(R.slice(5).every(t=>/подбор/.test(t)),R.join(' | ')); });
}
