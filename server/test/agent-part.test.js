/* Деталь ДЗ 3–6 (live/part.js): вопросы об элементе варианта — линия, видимость, разрез, размер, точки, «вышло не так», порядок, переход.
   data/agent-part.json: set — [задача, шаг с 1, реплика, что обязано быть, чего быть не должно, класс, hold], половина hold отложена — по ней не чинят;
   traps — понятия, рассказы о действиях, просьбы ответа, другие шаги, болтовня, вопросы dng и РК3. Замер идёт по всему пути (API), моделей нет. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers'), RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const P=require('../lib/agent/ask/live/part'), S=require('../lib/agent/sites'), PK=require('../lib/tutor/pack'), D=require('./data/agent-part.json'), DATA=require('../lib/agent/ask/live/part-data.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0', RK3_MEMBER:'all'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
const norm=s=>String(s).toLowerCase().replace(/ё/g,'е');

let once=null; const run=()=>once||(once=(async()=>{ const app=club({cfg:{openSignup:true, agent:FL, rk3Open:true}, agentModels:{reader:off, planner:off, mk:()=>off}}); let u=0; const out=[];
  for(const [t,k,q,need,bad,cls,hold] of D.set){ const who='z'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(9e6+u),first_name:'Студент'},{who});
    const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t,seed:1}, k:k-1, mode:'ask', text:q},{as:who}), a=String(r.data.text||''), lie=!!bad&&new RegExp(bad,'i').test(norm(a));
    out.push({t,k,q,a,cls,hold,lie, ok:!lie&&new RegExp(need,'i').test(norm(a))}); }
  return out; })());
const show=x=>x.t+' ш'+x.k+' '+x.q+' → '+x.a.slice(0,120);
const taskOf=t=>S.isSite(t)?S.taskOf({id:t}):require('../lib/rk3/tutor').taskOf({id:t,seed:1});

test('набор: 200 вопросов по 8 классов, половина отложена; 70+ ловушек',()=>{ assert.equal(D.set.length,200); assert.ok(D.set.filter(x=>x[6]).length>=90); assert.ok(D.traps.length>=75); });
test('паспорт снят со всех 120 вариантов и совпадает с шагами пакета',()=>{ assert.equal(Object.keys(DATA).length,120);
  for(const d of ['ig3','ig4','ig5','ig6']) for(let n=1;n<=30;n++){ const C=S.taskOf({id:'d'+d+'v'+n}), steps=PK.pack(d).variants[n].steps;
    steps.forEach((st,k)=>{ const X=P.context(C,k); assert.ok(X,d+'v'+n+' ш'+(k+1)); const m=/^(feat|topk)-/.test(st.id);
      if(m){ assert.ok(X.cur,d+'v'+n+' '+st.title); assert.equal(st.title.replace(/^Вид сверху:\s*/,'').toLowerCase(), X.cur.name.toLowerCase(), d+'v'+n+' ш'+(k+1)); } }); } });
test('вид тела из паспорта не противоречит точкам пакета: цилиндр — точки не дальше радиуса от оси, шар — на сфере',()=>{ let n=0; const bad=[];
  for(const d of ['ig3','ig5','ig6']) for(let v=1;v<=30;v++){ const C=S.taskOf({id:'d'+d+'v'+v});
    PK.pack(d).variants[v].steps.forEach((st,k)=>{ const X=P.context(C,k), el=X.cur; if(!el||!/^feat-/.test(st.id)) return; const sh=P.shape(el.F);
      for(const p of st.points||[]){ if(p.x==null) continue; let ok=null;
        if(sh.t==='cyl'&&sh.ax) ok=sh.p.some(c=>(sh.ax==='z'?Math.hypot(p.x-(c.x||0),p.y-(c.y||0)):sh.ax==='y'?Math.hypot(p.x-(c.cx||0),p.z-(c.cz||0)):Math.hypot(p.y,p.z-(c.cz||0)))<=c.r+0.6);
        else if(sh.t==='sph') ok=sh.p.some(c=>Math.abs(Math.hypot(p.x,p.y,p.z)-c.r)<0.6);
        if(ok===null) continue; n++; if(!ok) bad.push(d+'v'+v+' ш'+(k+1)); } }); }
  assert.ok(n>300,String(n)); assert.ok(bad.length<=8,bad.join(', ')); });   /* 8 известных расхождений: подписи точек пакета на этих шагах стоят не на самом элементе */
test('рабочая половина: не меньше 97 %, уверенно неверных нет',async()=>{ const r=(await run()).filter(x=>!x.hold), bad=r.filter(x=>!x.ok).map(show);
  assert.ok(bad.length<=3,bad.join('\n')); assert.deepEqual(r.filter(x=>x.lie).map(show),[]); });
test('отложенная половина: не меньше 90 %, уверенно неверных нет',async()=>{ const r=(await run()).filter(x=>x.hold); assert.ok(r.filter(x=>x.ok).length>=Math.ceil(r.length*0.9),r.filter(x=>!x.ok).map(show).join('\n')); assert.deepEqual(r.filter(x=>x.lie).map(show),[]); });
test('ловушки: понятия, рассказы, просьбы ответа, другие шаги, болтовня, dng и РК3 — деталь молчит',()=>{ assert.deepEqual(D.traps.map(x=>{ const C=taskOf(x[0]); return [x,P.match(x[2],C,x[1]-1)]; }).filter(p=>p[1]).map(p=>p[0].join(' ')+' → '+p[1].kind),[]); });
test('все 120 задач, каждый шаг: без пустот, обрывков, непарных кавычек и чужих элементов',()=>{ const bad=new Map(); let hit=0;
  for(const d of ['ig3','ig4','ig5','ig6']) for(let n=1;n<=30;n++){ const C=S.taskOf({id:'d'+d+'v'+n});
    for(let k=0;k<C.q.steps.length;k++){ const X=P.context(C,k), mine=new Set(X.E.map(e=>e.name).concat(X.steps.map(s=>s.title), X.steps.map(s=>s.title.replace(/^Вид сверху:\s*/,''))));
      for(const x of D.set){ const r=P.match(x[2],C,k); if(!r) continue; hit++; const a=r.text;
        if(/undefined|null|NaN|\[object|\s{2}|\s[,.;:]/.test(a)||a.split('(').length!==a.split(')').length||a.split('«').length!==a.split('»').length||!/\.$/.test(a)||a.length<50||a.length>400||[...a.matchAll(/«([^»]*)»/g)].some(m=>!mine.has(m[1]))) bad.set(a,d+'v'+n+' ш'+(k+1)); } } }
  assert.ok(hit>100000,String(hit)); assert.deepEqual([...bad].slice(0,5),[]); });
