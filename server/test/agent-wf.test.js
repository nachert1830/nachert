/* «А если», сравнение и выбор из двух, «почему по-разному», «зачем / в жизни / что в итоге / сколько», вид слева и стираемые линии (live/wf.js).
   data/agent-wf.json: must — что обязано быть в ответе, not — чего быть не должно. trap — прежний ответ без изменений (сверка с AGENT_WF=0).
   hold — отложенная половина: написана до кода, по её текстам код не правят, тексты не печатаются.
   Замер: node server/test/agent-wf.test.js --report [-v] [--hold] */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), stop=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function talk(x){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:stop, planner:stop, mk:()=>stop}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const out=[]; for(const q of x.q){ const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:x.t,seed:1}, k:x.k, mode:'try', text:q},{as:who}); assert.equal(r.status,200,x.t+' ш'+(x.k+1)+' → '+r.status);
    out.push({text:String(r.data.text||''), ask:r.data.ui&&r.data.ui.ask||{}}); app.clock.t+=2000; } return out; }
const SET=require('./data/agent-wf.json');
const yo=s=>String(s).replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i');
const last=async x=>{ const R=await talk(x); return R[R.length-1]; };
const off=async x=>{ const was=process.env.AGENT_WF; process.env.AGENT_WF='0'; try{ return await last(x); }finally{ if(was===undefined) delete process.env.AGENT_WF; else process.env.AGENT_WF=was; } };
async function run(set){ const out=[]; for(const x of set){ const a=await last(x), t=yo(a.text); let miss=[], bad=[];
    if(x.trap){ const b=await off(x); if(a.text!==b.text) bad.push('ответ изменён'); if(a.ask.wf) bad.push('сработал слой '+a.ask.wf); }
    else { miss=x.must.filter(m=>!rx(m).test(t)); bad=(x.not||[]).filter(m=>rx(m).test(t)); }
    out.push({x,a,miss,bad,ok:!miss.length&&!bad.length}); } return out; }
const stat=L=>({всего:L.length, верно:L.filter(r=>r.ok).length, неверных:L.filter(r=>r.bad.length).length});
const part=(hold,trap)=>SET.filter(x=>!x.trap===!trap&&!x.hold===!hold);
module.exports={run, stat, part, SET};

if(require.main===module&&process.argv.includes('--report')) (async()=>{ const hold=process.argv.includes('--hold');
  const o=await run(part(false,false)); console.log('рабочая',JSON.stringify(stat(o))); const t=await run(part(false,true)); console.log('ловушки',JSON.stringify(stat(t)));
  if(process.argv.includes('-v')) for(const r of o.concat(t)) if(!r.ok) console.log(r.x.id,r.x.t,'ш'+(r.x.k+1),r.x.q[0],'['+(r.a.ask.wf||'')+']','→',r.a.text.slice(0,160),'✗',r.miss.concat(r.bad).join(' & '));
  if(hold){ console.log('отложенная',JSON.stringify(stat(await run(part(true,false))))); console.log('ловушки (отложенные)',JSON.stringify(stat(await run(part(true,true))))); }
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  test('набор: рабочая ≥ 95 %, отложенная ≥ 80 %, ловушки без изменений',async()=>{
    const s=stat(await run(part(false,false))), h=stat(await run(part(true,false))), t=stat(await run(part(false,true))), u=stat(await run(part(true,true)));
    assert.ok(s.верно>=Math.floor(s.всего*0.95),'рабочая '+s.верно+'/'+s.всего); assert.equal(s.неверных,0); assert.ok(h.верно>=Math.floor(h.всего*0.8),'отложенная '+h.верно+'/'+h.всего);
    assert.equal(t.неверных,0); assert.ok(u.неверных<=1,'ловушки отложенные '+u.неверных); });

  /* утверждения слоя — расчётом по координатам: все 30 вариантов ДЗ, 6 зёрен РК3 */
  const T=require('../lib/rk3/tutor'), ST=require('../lib/agent/sites'), WF=require('../lib/agent/ask/live/wf');
  const sub=(a,b)=>a.map((v,i)=>v-b[i]), dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], len=a=>Math.sqrt(dot(a,a));
  const rk=(t,seed)=>T.taskOf({id:t,seed}), dz=(d,v)=>ST.taskOf({id:'d'+d+'v'+v});
  const pts=C=>{ const P={}; String(C.q.cond).replace(/([A-Z])\((−?-?[\d,]+);\s*(−?-?[\d,]+);\s*(−?-?[\d,]+)\)/g,(m,n,...v)=>{ P[n]=v.slice(0,3).map(x=>parseFloat(x.replace('−','-').replace(',','.'))); return m; }); return P; };
  const says=(C,k,q,re)=>{ const g=WF.match(q,C,k); assert.ok(g,C.id+' '+q); assert.match(g.text,re); return g.text; };
  test('РК3: прямые общего положения, точки не в особых местах, крайние уровни — касание',()=>{ for(let seed=1;seed<=12;seed++){
    for(const t of ['perp','fig','apex','figx']){ const P=rk(t,seed).q.coords, L=Object.keys(P).filter(n=>n.startsWith(t==='apex'?'b':'a')), d=sub(P[L[0]],P[L[1]]); assert.ok(d.every(v=>Math.abs(v)>0.5),t+' '+seed+' прямая общего положения'); says(rk(t,seed),0,'а если прямая '+(t==='apex'?'b':'a')+' параллельна оси x',/не параллельна x/);
      if(t==='perp') assert.ok(len(cross(sub(P.A,P['a: 1']),d))/len(d)>1,'A не на a'); }
    const s=rk('tsph',seed).q, dz_=s.A[2]-s.surf.O[2]; assert.ok(Math.abs(dz_)>1&&Math.abs(dz_)<s.surf.R-1,'tsph '+seed+' A не наверху и не на экваторе');
    const c=rk('tcone',seed).q; if(c.surf.k==='cone') assert.ok(c.A[2]>c.surf.O[2]+1&&c.A[2]<c.surf.T[2]-1,'tcone '+seed);
    const o=rk('tocyl',seed).q.surf; if(o.k==='ocyl') assert.ok(Math.hypot(o.w[0],o.w[1])>0.05,'цилиндр наклонный');
    for(const t of ['lsurf','lsx']){ const L=rk(t,seed).q.line; if(L) assert.ok(sub(L[0],L[1]).every(v=>Math.abs(v)>0.5),t+' '+seed+' прямая общего положения'); }
    const [cy,sp]=rk('proj',seed).q.surfs; if(cy.k==='cyl'&&cy.ax[2]>0.99&&/^(sph|hem)$/.test(sp.k)) assert.ok(Math.hypot(cy.Q[0]-sp.O[0],cy.Q[1]-sp.O[1])>0.5,'proj '+seed+' ось мимо центра');
    assert.match(rk('csph',seed).q.steps.map(x=>x.t).join(' '),/пересека\S+ (в точке )?O|общ\S+ центр|O/,'csph '+seed);
    /* вспомогательные плоскости: выше высшей и ниже низшей точки общих точек нет, между ними есть */
    const q=rk('pl',seed).q, m=/z от (−?[\d,]+) до (−?[\d,]+)/.exec(q.answer), z0=parseFloat(m[1].replace(',','.').replace('−','-')), z1=parseFloat(m[2].replace(',','.').replace('−','-'));
    says(rk('pl',seed),2,'а если взять уровень ниже',/низшей точки 2/); assert.match(rk('pl',seed).q.steps[1].t,/1[^\d].*2/,'pl '+seed+' точки 1 и 2 названы');
    const radii=(S,z)=>{ if(S.k==='sph'){ const h=z-S.O[2]; return Math.abs(h)<=S.R?[Math.sqrt(S.R*S.R-h*h)]:[]; } if(S.k==='cone'){ const R=S.R, H=S.Hc, h=z-S.O[2]; return h>=0&&h<=H?[R*(1-h/H)]:[]; } const h=z-S.C[2]; if(Math.abs(h)>S.r||S.k==='lem'&&h<0) return []; const w=Math.sqrt(S.r*S.r-h*h); return S.k==='lem'?[w-S.d].filter(x=>x>=0):[S.R-w,S.R+w].filter(x=>x>0); };
    const [A,B]=q.surfs, ax=S=>S.O||S.C, D=Math.hypot(ax(A)[0]-ax(B)[0],ax(A)[1]-ax(B)[1]), meet=z=>radii(A,z).some(x=>radii(B,z).some(y=>Math.abs(x-y)<D&&D<x+y));
    const holes=Array.from({length:39},(_,i)=>z0+(z1-z0)*(i+1)/40).filter(z=>!meet(z)).length; assert.equal(/из двух частей/.test(WF.match('а если взять уровень ниже',rk('pl',seed),2).text),holes>0,'pl '+seed+' куски линии'); assert.ok(!meet(z0-0.6)&&!meet(z1+0.6),'pl '+seed+' уровни за крайними');
    if(B.k==='tor') assert.ok(B.R>B.r,'тор-кольцо'); } });
  test('фигура — из условия, искомая точка — на своей прямой, чужое задание не пересказываем',async()=>{
    for(let v=1;v<=30;v++) says(dz('ng1',v),0,'что в итоге на листе',v<=10?/треугольника ABC/:v<=20?/параллелограмма ABCD/:/трапеции ABCD/);
    const F=[,/треугольника/,/прямоугольника/,/ромба/,/прямоугольника/,/квадрата/,/квадрата/]; for(let i=1;i<=6;i++) says(rk('fig',i),0,'что в итоге на листе',F[i]); says(rk('apex',2),0,'что в итоге на листе',/квадрата ABCD/);
    says(rk('apex',1),0,'а если b параллельна оси x',/вершина A на прямой a/); says(rk('perp',1),0,'а если a параллельна оси x',/точка на a/);
    says(dz('ng5',19),3,'k1 это вход или выход',/^K₁ и K₂ — пара/); says(dz('ng3',28),16,'почему n к h а n к f',/π₁ n′ ⟂ h′/);
    assert.doesNotMatch((await last({t:'dng2v9',k:0,q:['а если высота меньше']})).text,/трапеци/); });
  test('РК3: тело зависит от зерна — ответ про цилиндр на конусе и наоборот не выдаётся',()=>{ for(let seed=1;seed<=12;seed++){
    for(const [t,q] of [['tcone','а если точка а это вершина конуса'],['tcone','а если точка а на основании конуса'],['tocyl','а если цилиндр был бы прямой'],['tocyl','почему нормаль не к окружности'],
      ['lsurf','а если прямая а проходит через центр сферы'],['lsx','м это вход или выход'],['proj','а если цилиндр соосен со сферой'],['proj','почему на п2 одна точка а на п1 две'],['pl','почему у тора две окружности а у сферы одна'],['tcone','где это вообще пригодится'],['lsx','что в конце должно быть на листе']]){
      const C=rk(t,seed), g=WF.match(q,C,0); if(!g) continue; const k=(C.q.surf?[C.q.surf]:C.q.surfs).map(x=>x.k), cond=String(C.q.cond);
      if(g.id==='about.life'&&/конус/.test(g.text)) assert.ok(k.includes('cone'),t+' '+seed+' '+q);
      if(/^(if\.(apexpt|base))/.test(g.id)) assert.equal(k[0],'cone',t+' '+seed);
      if(/^(if\.straight|why\.tocyl)/.test(g.id)) assert.equal(k[0],'ocyl',t+' '+seed);
      if(/^(cmp\.inout)/.test(g.id)||/M и N/.test(g.text)) assert.match(cond,/прямой a/,t+' '+seed+' '+q);
      if(g.id==='why.torus') assert.ok(k.includes('tor')&&k.includes('sph'),t+' '+seed); } } });
  test('ДЗ 1, 2, 3, 5: условия, на которые опирается «в твоём варианте» и «два решения», — на всех 30 вариантах',()=>{ for(let v=1;v<=30;v++){
    const p1=pts(dz('ng1',v)); assert.ok((p1.M[2]===p1.N[2])!==(p1.M[1]===p1.N[1]),'ng1 '+v+' MN уровня');
    const C2=dz('ng2',v), P=pts(C2), cond=String(C2.q.cond), kind=['пирамид','призм','куб'].filter(w=>new RegExp(w,'i').test(cond)); assert.equal(kind.length,1,'ng2 '+v+' тело');
    const EF=sub(P.F,P.E), nrm=kind[0]==='пирамид'?cross(sub(P.B,P.A),sub(P.C,P.A)):kind[0]==='куб'?sub(P.K,P.A):sub(P.C,P.B); assert.ok(Math.abs(dot(EF,nrm))/len(EF)/len(nrm)>0.01,'ng2 '+v+' EF не параллельна плоскости'); says(C2,1,'а может тут быть два решения',kind[0]==='пирамид'?/вершина S/:kind[0]==='куб'?/ребро на AK/:/призма/);
    const C3=dz('ng3',v), p3=pts(C3); assert.ok(new Set([p3.A[2],p3.B[2],p3.C[2]]).size>1,'ng3 '+v); says(C3,1,'а если основание уже горизонтальное',/разной высоте/);
    C3.q.steps.forEach((st,k)=>{ const m=/Ось вращения — горизонталь h\S* = ([A-Z])([A-Z])/.exec(st.title||''); if(!m) return; for(const n of [m[1],m[2]].filter(x=>/[ABCD]/.test(x))) says(C3,k,'а почему точка '+n.toLowerCase()+' не крутится',new RegExp(n+' лежит на оси вращения '+m[1]+m[2])); });
    if(v<=10){ const C5=dz('ng5',v), p=pts(C5), m=/ось: x = (\d+), y = (\d+), высота (\d+)/.exec(C5.q.cond), z=/z = (\d+)/.exec(C5.q.cond); if(m&&z){ const S=[+m[1],+m[2],+z[1]+ +m[3]], d=sub(p.B,p.A); assert.ok(len(cross(sub(S,p.A),d))/len(d)>1,'ng5 '+v+' AB мимо вершины'); } else assert.fail('ng5 '+v+': не разобрал конус'); } } });
}
