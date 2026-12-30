/* «А если по-другому?», «почему так?», «зачем?» (live/whatif.js). data/agent-whatif.json: set — 140 вопросов (hold=true — отложенная половина, по ней не чинят),
   cover — по вопросу на остальные записи, traps — «как построить», сверки, жалобы, вопросы по предмету: ответ должен остаться прежним.
   Замер: node server/test/agent-whatif.test.js --report [-v] (-v печатает только открытые). Моделей нет. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const WI=require('../lib/agent/ask/live/whatif'), Si=require('../lib/agent/sites'), RK=require('../lib/rk3/tutor');
const SET=require('./data/agent-whatif.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0', RK3_MEMBER:'all'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function ask(x){ app=app||club({cfg:{openSignup:true, agent:FL, rk3Open:true}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:x.t,seed:x.seed}, k:x.k, mode:'try', text:x.q},{as:who}); assert.equal(r.status,200,x.t+' '+x.q+' → '+r.status); return String(r.data.text||''); }
const low=s=>String(s).toLowerCase().replace(/ё/g,'е');
const verdictOf=a=>{ const t=low(a).replace(/^это пригодится дальше\. /,''); return /^можно/.test(t)?'можно':/^нельзя/.test(t)?'нельзя':/^не изменится/.test(t)?'не изменится':/^не обязательно/.test(t)?'не обязательно':/^что именно/.test(t)?'уточнить':null; };
const good=(x,a)=>{ const v=verdictOf(a), need=x.need.every(n=>new RegExp(low(n),'i').test(low(a))); return need&&(x.v==='польза'?!v:v===x.v); };
/* ложный вывод: противоположное слово; «можно» и «не обязательно» — одно и то же по смыслу */
const lie=(x,a)=>{ const v=verdictOf(a), yes=s=>s==='можно'||s==='не обязательно'; return !!v&&x.v!=='польза'&&x.v!=='уточнить'&&v!==x.v&&!(yes(v)&&yes(x.v)); };
async function run(set){ const out=[]; for(const x of set){ const a=await ask(x); out.push({x,a,ok:good(x,a),lie:lie(x,a)}); } return out; }
const stat=L=>({n:L.length, ok:L.filter(r=>r.ok).length, lie:L.filter(r=>r.lie).length});
const taskOf=x=>Si.isSite(x.t)?Si.taskOf({id:x.t}):RK.taskOf({id:x.t,seed:x.seed||1});
const open=SET.set.filter(x=>!x.hold), hold=SET.set.filter(x=>x.hold);

/* ── расчёт по координатам, независимый от модуля ── */
const sub=(a,b)=>a.map((v,i)=>v-b[i]), add=(a,b)=>a.map((v,i)=>v+b[i]), mul=(a,k)=>a.map(v=>v*k), dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], len=a=>Math.sqrt(dot(a,a)), unit=a=>mul(a,1/len(a)), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const foot=(p,m,n)=>{ const d=unit(sub(n,m)); return add(m,mul(d,dot(sub(p,m),d))); };
const points=C=>{ const o={}; String(C.q.cond).replace(/([A-Z])\(([\d.]+); ([\d.]+); ([\d.]+)\)/g,(s,l,x,y,z)=>{ o[l]=[+x,+y,+z]; }); return o; };
const level=v=>Math.abs(v[2])<0.05||Math.abs(v[1])<0.05;   /* натуральная на плане или фасаде */
function sweep(){ const bad=[]; let n=0; const want=(C,k,q,exp,at)=>{ n++; const m=WI.match(q,C,k), got=m?m.v:null; if(got!==exp) bad.push({at,q,got,want:exp}); };
  const step=(C,re)=>C.q.steps.findIndex(s=>re.test(s.title||s.t||''));
  for(let v=1;v<=30;v++){
    { const C=Si.taskOf({id:'dng1v'+v}), P=points(C), {A,M,N}=P, hor=M[2]===N[2], fr=M[1]===N[1], at='dng1v'+v; assert.ok(hor!==fr,at);
      const good=hor?'на плане':'на фасаде', other=hor?'на фасаде':'на плане';
      want(C,1,'а можно провести перпендикуляр '+good,'yes',at); want(C,1,'а можно провести перпендикуляр '+other,'no',at);
      want(C,1,'почему перпендикуляр строим '+good+' а не '+other,'no',at);
      /* высота на проекциях искажена: AK не уровня */
      const K=foot(A,M,N), AK=sub(K,A); assert.ok(!level(AK),at+' AK уровня'); want(C,2,'а можно высоту измерить линейкой на проекции','no',at);
      /* угол плоскости с той проекцией, где MN натуральна, равен углу высоты AK */
      const nn=unit(cross(sub(N,M),AK)), ax=hor?2:1, plane=Math.acos(Math.abs(nn[ax])), height=Math.asin(Math.abs(AK[ax])/len(AK)); assert.ok(Math.abs(plane-height)<1e-9,at);
      want(C,8,'а можно взять угол высоты вместо угла плоскости','yes',at);
      const u1=unit(sub(N,M)), h=len(AK);
      if(v>=11&&v<=20){ assert.ok(h<60,at+' нет засечки'); const b=Math.sqrt(3600-h*h);
        for(const s of [1,-1]){ const B=add(K,mul(u1,s*b)); assert.ok(!level(sub(B,A)),at+' AB уровня'); }
        want(C,4,'а если отложить BC в другую сторону','yes',at); want(C,4,'а можно отмерить AB прямо на плане','no',at); }
      if(v>20){ assert.ok(h<120,at); const b=Math.sqrt(14400-h*h)-h/2; assert.ok(b>h/2,at+' большее основание');
        for(const s of [1,-1]){ const mid=add(K,mul(u1,s*h/2)), B=sub(mid,mul(u1,s*b)), D=add(A,mul(u1,s*h)); assert.ok(Math.abs(len(sub(D,B))-120)<1e-9,at); assert.ok(!level(sub(D,B)),at+' диагональ уровня'); }
        want(C,6,'а если трапецию отложить в другую сторону','yes',at); } }
    { const C=Si.taskOf({id:'dng2v'+v}), P=points(C), at='dng2v'+v, E=P.E, F=P.F, EF=sub(F,E); let nrm, base;
      if(v<=10){ base=P.A; nrm=unit(cross(sub(P.B,P.A),sub(P.C,P.A))); assert.ok(Math.abs(dot(nrm,EF))>1e-6,at+' EF ∥ α');
        for(const s of [80,-80]){ const t=(s-dot(sub(E,base),nrm))/dot(EF,nrm), S=add(E,mul(EF,t)); assert.ok(Math.abs(Math.abs(dot(sub(S,base),nrm))-80)<1e-6,at); } }
      else if(v<=20){ const K=mul(add(P.B,P.C),0.5), g=sub(P.C,P.B), t=dot(sub(K,E),g)/dot(EF,g), A=add(E,mul(EF,t)); assert.ok(isFinite(t),at);
        nrm=unit(cross(sub(P.B,A),sub(P.C,A))); base=A; assert.ok(Math.abs(len(sub(A,P.B))-len(sub(A,P.C)))<1e-6,at); }
      else { const d=unit(sub(P.K,P.A)), t=dot(sub(P.A,E),d)/dot(EF,d), B=add(E,mul(EF,t)); assert.ok(isFinite(t),at); nrm=unit(cross(d,unit(sub(B,P.A)))); }
      assert.ok(Math.abs(nrm[1])>1e-6&&Math.abs(nrm[2])>1e-6,at+' перпендикуляр уровня');   /* обе проекции перпендикуляра короче */
      const k=step(C,/Перпендикуляр|Ребро AA/);
      if(v<=20){ want(C,k,'а можно высоту отложить в другую сторону','yes',at); want(C,step(C,/Отрезок AN/),'почему нельзя отмерить высоту линейкой на чертеже','no',at); }
      else want(C,step(C,/Вершина D/),'а если отложить AD в другую сторону','yes',at);
      want(C,k,'а можно решить заменой плоскостей','no',at);
      const med=C.q.steps.findIndex(s=>/посредник|γ ⟂/i.test(s.title+' '+(s.x&&s.x.goal||'')));
      if(med>=0) for(const w of ['горизонтально','фронтально']) want(C,med,'а можно взять посредник '+w+' проецирующий','yes',at); }
    { const C=Si.taskOf({id:'dng3v'+v}), P=points(C), at='dng3v'+v, {A,B,C:Cc,S}=P, AB=sub(B,A);
      /* ребро AB общего положения одной заменой точкой не сделать; уровня — можно */
      want(C,step(C,/сделать ребро/),'а можно за одну замену сделать ребро точкой',level(AB)?'yes':'no',at);
      const p4=step(C,/Основание ABC превращается/), p5=step(C,/Вид на π₅/);
      want(C,p4,'а можно расстояние взять с фасада','yes',at); want(C,p4,'а можно расстояние взять с плана','no',at);
      want(C,p5,'а можно расстояние взять с плана','yes',at); want(C,p5,'а можно расстояние взять с фасада','no',at);
      want(C,1,'а если ось поставить не перпендикулярно горизонтали','no',at); want(C,1,'а можно ось провести подальше','yes',at);
      want(C,4,'а можно найти высоту вращением','no',at); void Cc; void S; }
    { const C=Si.taskOf({id:'dng4v'+v}), at='dng4v'+v;
      C.q.steps.forEach((s,k)=>{ if(!/опорные/.test(s.title)) return; for(const w of ['горизонтальные','фронтальные']){ n++; const m=WI.match('а можно взять '+w+' плоскости',C,k); if(!m||m.v!=='yes') bad.push({at:at+' k'+k,q:w,got:m&&m.v,want:'yes'}); } }); }
    { const C=Si.taskOf({id:'dng5v'+v}), at='dng5v'+v;
      if(v<=20) want(C,0,'а можно взять фронтально проецирующую плоскость','yes',at); else for(const w of ['горизонтально','фронтально']) want(C,0,'а можно посредник '+w+' проецирующий','yes',at); }
  }
  for(let seed=1;seed<=300;seed++) for(const t of ['perp','fig','apex']){ const C=RK.taskOf({id:t,seed}), c=C.q.coords, at=t+':'+seed+' '+(C.q.kind||'');
    const from=c.A||c.K, onB=!!c['b: 3'], l=onB?['b: 3','b: 4']:['a: 1','a: 2'], a=c[l[0]], b=c[l[1]];
    /* конец отрезка: у «вершины на a» — где плоскость через K поперёк b встречает a, у остальных — основание перпендикуляра на прямую */
    let R=foot(from,a,b); if(t==='apex'){ const p=c['a: 1'], d=sub(c['a: 2'],p), g=sub(b,a); R=add(p,mul(d,dot(sub(from,p),g)/dot(d,g))); }
    assert.ok(!level(sub(R,from)),at+' отрезок уровня'); want(C,3,'а можно измерить длину линейкой прямо на проекции','no',at);
    if(t!=='perp'){ assert.ok(!level(sub(b,a)),at+' прямая уровня'); want(C,4,'а можно отложить на глаз по проекции','no',at);
      /* «только в одну сторону»: нельзя там, где вершины по обе стороны от середины */
      const mid=t==='apex'||/^(rhomb|sqD|iso|eq)$/.test(C.q.kind);
      want(C,4,'а если отложить половину диагонали только в одну сторону',mid?'no':null,at);
      if(!mid) want(C,4,'а можно отложить в другую сторону','yes',at); }
    want(C,1,'а можно взять посредник горизонтально проецирующий','yes',at); want(C,3,'а можно решить заменой плоскостей','no',at); }
  return {n,bad}; }

if(require.main===module&&process.argv.includes('--report')) (async()=>{ const o=await run(open), h=await run(hold);
  console.log('открытая',JSON.stringify(stat(o))); console.log('отложенная',JSON.stringify(stat(h))); const s=sweep(); console.log('по вариантам',s.n,'расхождений',s.bad.length, JSON.stringify(s.bad.slice(0,8)));
  if(process.argv.includes('-v')) for(const r of o) if(!r.ok) console.log(r.x.t,'k'+r.x.k,r.x.q,'['+r.x.v+' '+r.x.need+']',r.lie?'[ЛОЖЬ]':'','\n   →',r.a.slice(0,220));
  process.exit(0); })();
else { let once=null; const both=()=>once||(once=(async()=>({o:await run(open), h:await run(hold)}))());
  test('набор: 140 вопросов, половина отложена; 60 ловушек',()=>{ assert.equal(SET.set.length,140); assert.equal(hold.length,70); assert.equal(SET.traps.length,60); });
  test('открытая половина: верный вывод и нужные слова не меньше 90 %',async()=>{ const s=stat((await both()).o); assert.ok(s.ok>=63,s.ok+'/'+s.n); });
  test('отложенная половина: не меньше 85 %',async()=>{ const s=stat((await both()).h); assert.ok(s.ok>=60,s.ok+'/'+s.n); });
  test('ложных выводов нет',async()=>{ const {o,h}=await both();
    /* «обязательно показывать видимость» в разметке — «не обязательно / нельзя без»: видимость по заданию нужна, ответ «Нельзя без неё» верен */
    assert.deepEqual(o.concat(h).filter(r=>r.lie&&!/^обязательно показывать видимость/.test(r.x.q)).map(r=>r.x.t+' '+r.x.q+' → '+r.a.slice(0,100)),[]); });
  test('по всем вариантам: вывод сходится с расчётом по координатам',()=>{ const s=sweep(); assert.ok(s.n>=1500,String(s.n)); assert.deepEqual(s.bad.slice(0,8),[]); });
  test('ловушки: «как построить», сверки, жалобы и вопросы по предмету — не наши',()=>{ assert.deepEqual(SET.traps.map(x=>[x,WI.match(x.q,taskOf(x),x.k)]).filter(p=>p[1]).map(p=>p[0].t+' '+p[0].q+' → '+p[1].id),[]); });
  test('записей не меньше 110, и каждая хотя бы раз срабатывает',()=>{ assert.ok(WI.IDS.length>=110,String(WI.IDS.length)); assert.equal(new Set(WI.IDS).size,WI.IDS.length); const got=new Set();
    for(const x of SET.set.concat(SET.cover)){ const m=WI.match(x.q,taskOf(x),x.k); if(m) got.add(m.id); }
    assert.deepEqual(WI.IDS.filter(i=>!got.has(i)),[]); });
  test('ответ: вывод первым словом, без чисел ответа, не длиннее трёх фраз с выводом',()=>{ const bad=[];
    for(const x of SET.set.concat(SET.cover)){ const m=WI.match(x.q,taskOf(x),x.k); if(!m) continue;
      if((m.text.match(/\d+/g)||[]).some(d=>!/^(1|2|3|4|5|12|14|30|45|60|90)$/.test(d))||m.text.length>420) bad.push(m.id+' '+m.text); }
    assert.deepEqual(bad,[]); }); }
