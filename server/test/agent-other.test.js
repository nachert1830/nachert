/* «А если иначе / можно ли / сколько / в какую сторону / почему одна, а не две» (live/other.js).
   data/agent-other.json: must — что обязано быть в ответе, not — чего быть не должно. Ловушки (trap): просьбы ответа и чисел, жалобы,
   ответы на проверку, вопросы не по курсу — слой молчит, ответ прежний. Отложенная (hold) писана до кода, по её текстам код не правят,
   тексты не печатаются. Замер: node server/test/agent-other.test.js --report [-v] [--hold] */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight'), S=require('../lib/agent/sites'), G=require('../lib/rk3/gen');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function ask(x){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:x.t,seed:1}, k:x.k, mode:'try', text:x.q},{as:who}); assert.equal(r.status,200,x.t+' ш'+(x.k+1)+' '+x.q+' → '+r.status);
  return {text:String(r.data.text||''), ask:r.data.ui&&r.data.ui.ask||{}}; }
const SET=require('./data/agent-other.json');
const yo=s=>String(s).replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i');
async function run(set){ const out=[]; for(const x of set){ const R=await ask(x), a=yo(R.text); let miss=[], bad=[];
    if(x.trap){ if(R.ask.other) bad.push('сработал слой '+R.ask.other); } else { miss=x.must.filter(m=>!rx(m).test(a)); bad=x.not.filter(m=>rx(m).test(a)); }
    out.push({x,R,miss,bad,ok:!miss.length&&!bad.length}); } return out; }
const stat=L=>({вопросов:L.length, верно:L.filter(r=>r.ok).length, 'слой':L.filter(r=>r.R.ask.other).length});
const part=(hold,trap)=>SET.filter(x=>!x.trap===!trap&&!x.hold===!hold);
module.exports={run, SET, stat, part};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const v=process.argv.includes('-v');
  const o=await run(part(false,false)); console.log('рабочая',JSON.stringify(stat(o))); const t=await run(part(false,true)); console.log('ловушки (открытые)',JSON.stringify(stat(t)));
  if(v) for(const r of o.concat(t)) if(!r.ok) console.log(r.x.id,r.x.t,'ш'+(r.x.k+1),r.x.q,'→',r.R.text.slice(0,150),r.miss.length?'[нет '+r.miss.join(' & ')+']':'[лишнее '+r.bad.join()+']',r.R.ask.other||'');
  if(process.argv.includes('--hold')){ console.log('отложенная',JSON.stringify(stat(await run(part(true,false))))); console.log('ловушки (отложенные)',JSON.stringify(stat(await run(part(true,true))))); }
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  const O=require('../lib/agent/ask/live/other');
  const tasks=[]; for(const t of 'perp fig apex figx tsph tcone ttor lsurf lsx proj pl csph esph tocyl monge'.split(' ')) for(let s=1;s<=6;s++) tasks.push([t+':'+s,{q:G.make(t,s)}]);
  for(const d of ['ng1','ng2','ng3','ng4','ng5','ig3','ig4','ig5','ig6']) for(let v=1;v<=30;v++){ const C=S.taskOf({id:'d'+d+'v'+v}); if(C) tasks.push(['d'+d+'v'+v,C]); }
  const Q=[...new Set(part(false,false).concat(part(false,true)).map(x=>x.q))];
  const strip=s=>String(s||'').replace(/<[^>]+>/g,'');
  /* что ответ утверждает о задаче → что обязано быть в её тексте */
  const CLAIMS=[[/две фронталь|это — фронталь|это фронталь/,/фронталь/],[/горизонтальные плоскости уровня/,/горизонтальная плоскость уровня/],[/фронтальные плоскости уровня/,/фронтальная плоскость уровня/],
    [/эксцентрические сферы/,/эксцентрическая сфера|эксцентрических/],[/оси этого цилиндра|ось этого цилиндра ⟂ π₁/,/вертикального цилиндра/],[/призмы/,/призм/i],[/параллелограмм/,/параллелограмм/],
    [/сечение сферы — тоже окружность/,/сферы/],[/ось тора ⟂ π₂/,/Ось тора ⟂ π₂/],[/поверхности «([^»]+)»/,/поверхност/]];
  test('все варианты ДЗ и зёрна РК3: без дыр и чисел с чертежа; названное в ответе есть в своей задаче',()=>{ let n=0; const bad=new Set();
    for(const [id,C] of tasks){ const all=strip(C.q.cond+' '+C.q.steps.map(s=>s.title+' '+s.t).join(' '));
      C.q.steps.forEach((_,k)=>{ for(const q of Q){ const g=O.match(q,C,k); if(!g) continue; n++;
        if(/undefined|NaN|null|\[object|  |«»/.test(g.text)||/\d\s*мм|≈/.test(g.text)) bad.add(id+' ш'+(k+1)+' '+g.text);
        if(g.id==='4.medium') continue;
        for(const [say,must] of CLAIMS) if(say.test(g.text)&&!must.test(all)) bad.add(id+' ш'+(k+1)+' '+g.id+': '+g.text); } }); }
    assert.ok(n>20000,String(n)); assert.deepEqual([...bad].slice(0,5),[]); });
  test('ДЗ 4: посредник в ответе — тот, что назван в разборе для этой линии',()=>{ let n=0; const bad=[];
    for(const [id,C] of tasks.filter(x=>/^dng4/.test(x[0]))) C.q.steps.forEach((s,k)=>{ const l=/Линия «([^»]+)»/.exec(strip(s.title)); if(!l) return; const g=O.match('можно тут плоскости вместо сфер',C,k); if(!g){ bad.push(id+' ш'+(k+1)+' молчит'); return; }
      n++; const own=strip(C.q.steps[0].t).split(l[1]+' — ')[1].split(/[;.]/)[0]; const word=/пересечения осей/.test(own)?'концентрическ':own.slice(0,7); if(g.text.indexOf(word)<0) bad.push(id+' ш'+(k+1)+' '+g.text); });
    assert.deepEqual(bad.slice(0,5),[]); assert.equal(n,180); });
  test('сторона, число и другой выбор — по своему варианту и шагу',()=>{
    const C=id=>S.isSite(id)?S.taskOf({id}):{q:G.make(id,1)}, say=(id,k,q)=>(O.match(q,C(id),k-1,'')||{}).text||'';
    for(const [id,k,q,re] of [['dng1v5',5,'с какой стороны откладывать',/^В обе/],['dng1v13',5,'с какой стороны откладывать',/^По шагу B берут со стороны M/],['dng1v13',5,'сколько решений',/положений два/],['dng1v5',5,'сколько решений',/^Одно/],
      ['dng2v27',8,'в какую сторону откладывать',/^В любую.*куб/],['perp',2,'почему фронтально проецирующая а не горизонтально',/^Годятся обе/],['proj',4,'можно взять одну',/^Нет, нужны обе/],['tocyl',3,'почему h а не f',/^Нужны обе/],
      ['ttor',3,'почему через s',/радиусу/],['ttor',3,'сколько нормалей',/^Одна/],['dng5v8',6,'а если прямая касается',/точка одна/],['esph',3,'сколько таких центров',/^Один на каждую/],['dig3v7',2,'можно пропустить этот шаг',/^Нельзя: от оси/]]) assert.match(say(id,k,q),re,id+' ш'+k+' '+q);
    /* наружный элемент не называем внутренним */
    for(let v=1;v<=30;v++) for(const d of ['dig3v','dig5v']){ const X=C(d+v); X.q.steps.forEach((s,k)=>{ if(/^(Параллелепипед|Цилиндр)/.test(strip(s.title))) assert.doesNotMatch(say(d+v,k+1,'почему на виде слева не видно'),/внутри детали/,d+v); }); } });
  test('прежний прямой ответ не перебивается',()=>{ const C={q:G.make('csph',1)};
    assert.equal(O.match('а меньше rmin можно',C,4,'Нет: сфера меньше Rmin не даст точек.'),null);
    assert.equal(O.match('сколько сфер брать',C,5,'Не обязательно много. Строгого числа нет.'),null); });
  /* Полный замер — --report. Здесь часть набора через сервер: тест должен идти быстро */
  test('через сервер: вопросы из рабочей получают прямой ответ, на ловушках слой молчит',async()=>{
    const work=part(false,false).filter((x,i)=>i%5===0), traps=part(false,true).filter((x,i)=>i%3===0);
    const s=stat(await run(work)), tr=stat(await run(traps)); assert.ok(s.верно>=s.вопросов-1,'рабочая '+s.верно+'/'+s.вопросов); assert.equal(tr.верно,tr.вопросов,'ловушки '+tr.верно+'/'+tr.вопросов); });
}
