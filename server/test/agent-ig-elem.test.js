/* Вопрос об элементе своей детали в ДЗ 3–6 и «построил … что дальше» (live/igel.js).
   data/agent-ig-elem.json: must — что обязано быть в ответе, not — чего быть не должно. Ловушки (trap): готовое, числа, жалобы, ответы на проверку,
   не по курсу — слой молчит. Отложенная (hold) писана до кода, по её текстам код не правят, тексты не печатаются.
   Замер: node server/test/agent-ig-elem.test.js --report [-v] [--hold] */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight'), S=require('../lib/agent/sites');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function ask(x){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:x.t,seed:1}, k:x.k, mode:'try', text:x.q},{as:who}); assert.equal(r.status,200,x.t+' ш'+(x.k+1)+' '+x.q+' → '+r.status);
  return {text:String(r.data.text||''), ask:r.data.ui&&r.data.ui.ask||{}}; }
const SET=require('./data/agent-ig-elem.json');
const yo=s=>String(s).replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i');
async function run(set){ const out=[]; for(const x of set){ const R=await ask(x), a=yo(R.text); let miss=[], bad=[];
    if(x.trap){ if(R.ask.igel) bad.push('сработал слой '+R.ask.igel); } else { miss=x.must.filter(m=>!rx(m).test(a)); bad=x.not.filter(m=>rx(m).test(a)); }
    out.push({x,R,miss,bad,ok:!miss.length&&!bad.length}); } return out; }
const stat=L=>({вопросов:L.length, верно:L.filter(r=>r.ok).length, 'слой':L.filter(r=>r.R.ask.igel).length});
const part=(hold,trap)=>SET.filter(x=>!x.trap===!trap&&!x.hold===!hold);
module.exports={run, SET, stat, part};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const v=process.argv.includes('-v');
  const o=await run(part(false,false)); console.log('рабочая',JSON.stringify(stat(o))); const t=await run(part(false,true)); console.log('ловушки (открытые)',JSON.stringify(stat(t)));
  if(v) for(const r of o.concat(t)) if(!r.ok) console.log(r.x.id,r.x.t,'ш'+(r.x.k+1),r.x.q,'→',r.R.text.slice(0,220),r.miss.length?'[нет '+r.miss.join(' & ')+']':'[лишнее '+r.bad.join()+']',r.R.ask.igel||'');
  if(process.argv.includes('--hold')){ console.log('отложенная',JSON.stringify(stat(await run(part(true,false))))); console.log('ловушки (отложенные)',JSON.stringify(stat(await run(part(true,true))))); }
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  const I=require('../lib/agent/ask/live/igel');
  const tasks=[]; for(const d of ['ig3','ig4','ig5','ig6']) for(let v=1;v<=30;v++) tasks.push([d+'v'+v,S.taskOf({id:'d'+d+'v'+v})]);
  const Q=['что это за элемент','это насквозь','где он на виде слева','где он на виде сверху','какой ширины','почему он штриховой','как выглядит деталь','что здесь штриховать','какие линии пропадут','почему две дуги'];
  test('все 120 вариантов: без дыр и чисел с чертежа; наружный элемент не назван пустотой внутри',()=>{ let n=0; const bad=[];
    for(const [id,C] of tasks) C.q.steps.forEach((s,k)=>{ const X=I.ctx(C,k); for(const q of Q){ const g=I.match(q,C,k); if(!g) continue; n++;
        if(/undefined|NaN|null|\[object|  |«»|\d\s*мм|≈|\.\./.test(g.text)) bad.push(id+' ш'+(k+1)+' '+g.text);
        if(g.id.startsWith('el.')&&X.cur&&X.cur.F.kind==='add'&&/пустота|внутри детали/.test(g.text)&&/^(что|почему|где)/.test(q)&&X.E.filter(e=>/параллелепипед/i.test(e.name)).length<2) bad.push(id+' ш'+(k+1)+' наружный → '+g.text); } });
    assert.ok(n>5000,String(n)); assert.deepEqual(bad.slice(0,5),[]); });
  test('«насквозь» — только когда оба конца по паспорту модели выходят наружу',()=>{ let n=0; const bad=[];
    for(const [id,C] of tasks) C.q.steps.forEach((_,k)=>{ const g=I.match('это насквозь',C,k); if(!g) return; const X=I.ctx(C,k); if(!X.cur) return; n++;
      const ax=/насквозь (слева|спереди|сверху)/.exec(g.text); if(ax){ const a={слева:'x', спереди:'y', сверху:'z'}[ax[1]]; if(!X.cur.F.ends.every(e=>e[a]&&e[a][0]==='out'&&e[a][1]==='out')) bad.push(id+' '+g.text); } });
    assert.ok(n>200,String(n)); assert.deepEqual(bad.slice(0,5),[]); });
  test('«построил … что дальше» — следующее действие без подтверждения',()=>{ let n=0; const G=require('../lib/rk3/gen'), all=tasks.concat('perp fig tsph tcone proj pl csph monge'.split(' ').map(t=>[t,{q:G.make(t,1)}]));
    for(const [id,C] of all) C.q.steps.forEach((_,k)=>{ const g=I.next('я это построил что теперь',C,k); if(!g) return; n++; assert.doesNotMatch(g.text,/^Да(?![а-я])|[Вв]ерно|[Мм]олодец|[Оо]тлично/,id+' ш'+(k+1)); });
    assert.ok(n>800,String(n)); });
  test('форма сечения А–А — по самому телу модели, а не по отверстию в нём',()=>{ let n=0; const bad=[], NM={3:'треугольник',4:'четырёхугольник',5:'пятиугольник',6:'шестиугольник'};
    for(const [id,C] of tasks) C.q.steps.forEach((st,k)=>{ if(!/^Разрез А/.test(st.title)) return; const g=I.match('какой формы сечение а-а',C,k); if(!g||g.id!=='aa.form') return; n++;
      const F=I.ctx(C,k).P.feats.filter(f=>f.kind!=='sub'), W=[...new Set([].concat(...F.map(f=>f.prims)).map(p=>NM[p.n]||(/^(cyl|cone|sph)$/.test(p.t)?'круг':'?')))], want=W[0]; if(W.length!==1||g.text.indexOf('«'+want+'»')<0) bad.push(id+' '+want+' → '+g.text); });
    assert.ok(n>60,String(n)); assert.deepEqual(bad.slice(0,5),[]); });
  test('вид, про который спросили, и «насквозь» у тела',()=>{ const say=(d,v,k,q)=>(I.match(q,S.taskOf({id:'d'+d+'v'+v}),k-1)||{}).text||'';
    assert.match(say('ig4',8,5,'где точка 7 на виде слева'),/На виде слева: горизонтальная линия связи/); assert.match(say('ig4',8,5,'где точка 7'),/на виде сверху/);
    assert.match(say('ig4',8,5,'что за фигура выреза'),/^Вырез K на главном виде — треугольник/); assert.match(say('ig3',2,4,'насквозь или нет'),/само тело/); assert.match(say('ig3',2,4,'каким будет слева'),/прямоугольник/); });
  test('через сервер: вопросы из рабочей получают ответ по элементу, на ловушках слой молчит',async()=>{
    const L=await run(part(false,false).filter((_,i)=>i%3===0)); assert.deepEqual(L.filter(r=>!r.ok).map(r=>r.x.id),[]);
    const T=await run(part(false,true)); assert.deepEqual(T.filter(r=>!r.ok).map(r=>r.x.id),[]); });
}
