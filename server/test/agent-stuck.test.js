/* «Застрял» (live/stuck.js): вышло не так, ошибся на шаге N, запутался в буквах и осях, дано / найти, сколько осталось, проще, защита и баллы.
   data/agent-stuck.json: {t, k, kind, q, must, not}; ловушки (trap) — слой молчит. Половина отложенная (hold — писана до кода, по её текстам код не правят, тексты не печатаются).
   Замер: node server/test/agent-stuck.test.js --report [-v] [--hold]   (-v печатает только открытые провалы) */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function talk(x){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:x.t,seed:1}, k:x.k, mode:'try', text:x.q},{as:who}); assert.equal(r.status,200,x.t+' ш'+(x.k+1)+' '+x.q+' → '+r.status);
  return {text:String(r.data.text||''), ask:r.data.ui&&r.data.ui.ask||{}}; }
const SET=require('./data/agent-stuck.json');
const yo=s=>String(s).replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i');
async function run(set){ const out=[]; for(const x of set){ const R=await talk(x), a=yo(R.text); let miss=[], bad=[];
    if(x.trap){ if(R.ask.stuck) bad.push('сработал слой '+R.ask.stuck); } else { miss=x.must.filter(m=>!rx(m).test(a)); bad=(x.not||[]).filter(m=>rx(m).test(a)); }
    out.push({x,R,miss,bad,ok:!miss.length&&!bad.length}); } return out; }
const stat=L=>({реплик:L.length, верно:L.filter(r=>r.ok).length, 'слой':L.filter(r=>r.R.ask.stuck).length});
const part=(hold,trap)=>SET.filter(x=>!x.trap===!trap&&!x.hold===!hold);
module.exports={run, SET, stat, part};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const v=process.argv.includes('-v');
  const o=await run(part(false,false)); console.log('рабочая',JSON.stringify(stat(o))); const t=await run(part(false,true)); console.log('ловушки (открытые)',JSON.stringify(stat(t)));
  if(v) for(const r of o.concat(t)) if(!r.ok) console.log(r.x.id,r.x.t,'ш'+(r.x.k+1),r.x.q,'→',r.R.text.slice(0,160),r.miss.length?'[нет '+r.miss.join(' & ')+']':'',r.bad.length?'[НЕВЕРНО '+r.bad.join()+']':'','| '+Object.keys(r.R.ask).filter(k=>!/intent|conf|topic|^do$/.test(k)).join(','));
  if(process.argv.includes('--hold')){ console.log('отложенная',JSON.stringify(stat(await run(part(true,false))))); console.log('ловушки (отложенные)',JSON.stringify(stat(await run(part(true,true))))); }
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  const S=require('../lib/agent/sites'), TU=require('../lib/rk3/tutor'), K=require('../lib/agent/ask/live/stuck'), L=require('../lib/agent/runtime/ladder');
  const ALL=[]; for(const t of ['perp','fig','apex','tsph','ttor','tcone','tocyl','lsx','lsurf','pl','csph','esph','monge','proj']) for(let s=1;s<=6;s++) ALL.push({id:t+'#'+s, C:TU.taskOf({id:t,seed:s})});
  /* через один вариант — чтобы тест укладывался в 10 с; все 30 проверены при сборке слоя */
  for(const d of [1,2,3,4,5]) for(let v=1;v<=30;v+=2) ALL.push({id:'dng'+d+'v'+v, C:S.taskOf({id:'dng'+d+'v'+v})});
  for(const d of [3,4,5,6]) for(let v=1;v<=30;v+=3) ALL.push({id:'dig'+d+'v'+v, C:S.taskOf({id:'dig'+d+'v'+v})});
  const Q=['объясни проще этот шаг','что есть что в буквах','что дано а что найти','как рассказать на защите','за что снижают баллы','сколько еще шагов осталось','я ошибся на шаге 2 что переделать'];
  test('все варианты РК3 и ДЗ: ответы без дыр, ответа задачи не выдают, «дано / найти» полны',()=>{ const bad=[]; let n=0;
    for(const {id,C} of ALL) C.q.steps.forEach((st,k)=>{ for(const q of Q){ const r=K.match(q,C,k); if(!r) continue; n++; const w=id+' ш'+(k+1)+' '+r.text;
      if(/undefined|NaN|null|\[object|«»|: \.|\.\.| {2}/.test(r.text)||/^given/.test(r.id)&&!/Дано: [^.;]{5}[\s\S]*Найти: [^.]{3}/.test(r.text)) bad.push(w);
      if(!/^given/.test(r.id)&&L.guard(r.text,Object.assign({},L.permit(C,k,0,{mode:'try'}),{hidden:[]}),{}).text.replace(/\s+/g,' ').trim()!==r.text) bad.push('страж: '+w); } });
    assert.ok(n>3000,String(n)); assert.deepEqual(bad.slice(0,8),[]); });
  test('«ошибся на шаге N»: что построено на этом шаге, перестраивают, а чужое остаётся',()=>{ const bad=[], at=(C,N,j)=>K.deps(C,N).has(j-1);
    for(const {id,C} of ALL){ const n=C.q.steps.length, T=j=>String((C.q.steps[j-1]||{}).title||'').replace(/<[^>]+>/g,'');
      for(let j=2;j<=n;j++) if(!at(C,1,j)&&!/^ig|^ng3/.test(C.site&&C.site.d||'')) bad.push(id+': после ошибки на первом шаге остаётся '+j);
      if(/^pl#/.test(id)&&!(at(C,4,6)&&at(C,5,6)&&at(C,3,4)&&at(C,3,5)&&!at(C,4,5))) bad.push(id+': окружности и их точки');
      if(/^csph#/.test(id)&&!(at(C,6,8)&&at(C,7,8))) bad.push(id+': точки сферы');
      if(/^monge#/.test(id)&&!(at(C,2,4)&&at(C,4,5))) bad.push(id+': отрезки Монжа');
      if(/^dng4v/.test(id)&&[5,6,7].some(j=>at(C,2,j))) bad.push(id+': чужая пара тел');
      if(/^dng3v/.test(id)){ const x45=C.q.steps.findIndex(s=>/x₄₅/.test(s.title))+1; if(x45>1&&!at(C,x45-1,x45)) bad.push(id+': вторая ось без первой'); }
      const ix=re=>C.q.steps.findIndex(s=>re.test(String(s.title).replace(/<[^>]+>/g,'')))+1;
      /* ДЗ 1: вершины на проекциях берут с натуральной фигуры; углы высоты от совмещения не зависят. ДЗ 2 — цепочка. ДЗ 3 — четыре задачи. ДЗ 5: видимость ни на что не влияет */
      if(/^dng1/.test(id)&&!([3,4,5].every(j=>at(C,j,6)&&at(C,j,7))&&at(C,3,9)&&at(C,10,11)&&!at(C,3,8)&&!at(C,3,11)&&!at(C,6,10))) bad.push(id+': цепочка ДЗ 1');
      if(/^dng2/.test(id)) for(let i=1;i<n;i++) if(!at(C,i,i+1)) bad.push(id+': цепочка ДЗ 2 рвётся на '+i);
      if(/^dng3/.test(id)){ const rib=ix(/^Идея: сделать/), turn=ix(/^Ось вращения/), ang=ix(/^Идея: угол/); if(at(C,2,rib)||at(C,rib+1,turn)||at(C,turn+1,ang+1)||!at(C,1,turn)||!at(C,1,ang+1)||at(C,1,rib)) bad.push(id+': четыре задачи ДЗ 3'); }
      if(/^dng5/.test(id)){ const v=ix(/^Видимость/); for(let j=v+1;j<=n;j++) if(at(C,v,j)) bad.push(id+': видимость прямой'); }
      if(/^dig/.test(id)){ const el=C.q.steps.map((_,i)=>i+1).filter(j=>/отверст|паз|шар|цилиндр|призм|вырез \(|выемк/i.test(T(j))&&!/разрез/i.test(T(j))); if(el.length>1&&at(C,el[0],el[1])) bad.push(id+': тела независимы'); } }
    assert.deepEqual(bad.slice(0,8),[]); });
  test('буквы своего шага, не больше шести; жалоба о том, чего в варианте нет, — молчим',()=>{ const bad=[];
    for(const {id,C} of ALL) C.q.steps.forEach((_,k)=>{ const L2=K.labelsOf(C,k).slice(0,6); for(const x of L2) if(x.r.split(' ').length+(x.p?x.p.trim().split(' ').length:0)>7) bad.push(id+' '+x.l+' — '+x.r); });
    assert.deepEqual(bad.slice(0,8),[]);
    const say=(t,s,k,q)=>(K.match(q,/^d/.test(t)?S.taskOf({id:t}):TU.taskOf({id:t,seed:s}),k-1)||{}).text||'';
    assert.match(say('dng2v30',1,3,'запутался в буквах n0 и d0'),/^По буквам: N₀, D₀ — точки построения натуральной величины/); assert.match(say('dng2v1',1,3,'запутался в буквах n и s'),/N — точка, её строят на шаге 4; S — точка, её строят на шаге 6/);
    assert.match(say('dng3v29',1,9,'поставил ось x14 неправильно, все заново'),/^Исправь шаг 6 .*шаги 7–9/); assert.match(say('dng3v29',1,4,'поставил ось x14 неправильно, все заново'),/^Исправь шаг 2 /);
    assert.match(say('ttor',1,2,'точка s на той же стороне что и а'),/^Так быть не должно/); assert.equal(say('ttor',3,2,'точка s на той же стороне что и а'),''); assert.match(say('pl',3,2,'не могу найти высшую точку'),/на основаниях/);
    for(const [t,k,q] of [['dng3v7',4,'что проще замена или вращение'],['dng1v20',5,'препод придирается к линиям что делать'],['perp',1,"h' через a параллельно a', верно?"],['dig5v18',8,'что останется после разреза']]) assert.equal(say(t,1,k,q),'',q);
    assert.equal((say('dng3v9',1,2,'сколько всего шагов').match(/«/g)||[]).length,1,'называем только следующий шаг');
    const C=TU.taskOf({id:'lsurf',seed:5}); assert.equal(K.match('на сечении всего две точки',C,1),null); });
  /* Отложенная с первого прогона — 69/75; после уступки прежним точным слоям — 63/75. Пороги — сторож от отката */
  test('реплики «застрял»: рабочая и отложенная, на ловушках слой молчит',async()=>{ const s=stat(await run(part(false,false))), h=stat(await run(part(true,false))), tr=(await run(part(false,true))).concat(await run(part(true,true)));
    assert.ok(s.верно>=Math.floor(s.реплик*0.97),'рабочая '+s.верно+'/'+s.реплик); assert.ok(h.верно>=Math.floor(h.реплик*0.82),'отложенная '+h.верно+'/'+h.реплик);
    assert.deepEqual(tr.filter(r=>!r.ok).map(r=>r.x.id),[]); });
}
