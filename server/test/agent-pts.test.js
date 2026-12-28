/* Точки со своего чертежа: «1 144,3 118,8 75,5», «K 92 89 95», «на виде слева y=44,5 z=120» — сошлось или нет и какая координата не та.
   data/agent-pts.json: по 12 случаев на dng1–5, dig3–6, wng, wig; hold=true — другими записями, по ним не чинят, только меряют.
   want: yes | no | none (сверить нечем: вердикта быть не должно, а причина названа); re — что ещё обязано быть в ответе.
   Замер «до» (main 7f04d02): открытый 15/66, hold 17/66, ложных 0 (dng1 5·6, dng3 5·5, dng5 5·6 из 6, остальные 0). Первый замер (14 и 16) был по набору,
   где в 7 случаях ожидание было неверным: перестановка равных y и z и «ошибка», попавшая на саму линию пересечения, — они исправлены.
   ДЗ 4: y и z подходят, не подходит только x — может быть и другое начало отсчёта, поэтому там «none», а не «no» (два случая dng4).
   Замер: node server/test/agent-pts.test.js --report [-v] [--open]; --sweep — перебор. Моделей нет.
   Точек с проверкой по числам (перебор): dng1 140 из 270, dng2 300 из 538, dng3 267 из 567, dng4 730 из 730 (вместе с точками линий), dng5 230 из 396,
   dig3 491, dig4 1289, dig5 284, dig6 395, wig 52 — все; wng 0 из 274. Без проверки — точки без координат в пакете (новые виды A₄, B₅, вспомогательные
   K₀, D₀; в тетради НГ координат нет вовсе). */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const SET=require('./data/agent-pts.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function ask(t,k,q){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t,seed:1}, k, mode:'try', text:q},{as:who}); assert.equal(r.status,200,t+' '+q+' → '+r.status); return String(r.data.text||''); }
const verdictOf=a=>{ const t=a.toLowerCase(); return /^да(?![а-я])/.test(t)?'yes':/^нет(?![а-я])/.test(t)?'no':'none'; };
const coordOk=(a,re)=>/^[xyz]$/.test(re)?new RegExp('(не сходится|не сошл\\S+|другая координата)[^.:]*(?<![a-z])'+re+'(?![a-z])','i').test(a):new RegExp(re,'i').test(a);
async function run(set){ const out=[]; for(const x of set){ const a=await ask(x.t,x.k,x.q), g=verdictOf(a); out.push({x,a,g,ok:g===x.want&&(!x.re||coordOk(a,x.re)),lie:g!=='none'&&g!==x.want}); } return out; }
const stat=L=>({n:L.length, ok:L.filter(r=>r.ok).length, lie:L.filter(r=>r.lie).length});
const GROUPS=['dng1','dng2','dng3','dng4','dng5','dig3','dig4','dig5','dig6','wng','wig'];
const groupOf=t=>GROUPS.find(g=>t.startsWith(g));
const byDz=L=>GROUPS.map(g=>{ const s=stat(L.filter(r=>groupOf(r.x.t)===g)); return g+' '+s.ok+'/'+s.n+(s.lie?' ложь '+s.lie:''); }).join('; ');
module.exports={ask, verdictOf};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const o=await run(SET.filter(x=>!x.hold)), h=process.argv.includes('--open')?[]:await run(SET.filter(x=>x.hold));
  for(const [n,L] of [['открытый',o],['hold',h]].filter(x=>x[1].length)) console.log(n,JSON.stringify(stat(L)),byDz(L));
  if(process.argv.includes('-v')) for(const r of o) if(!r.ok) console.log(r.x.t,'k'+r.x.k,r.x.q,'['+r.x.want+' '+(r.x.re||'')+']',r.lie?'[ЛОЖЬ]':'','\n   →',r.a.slice(0,200));
  process.exit(0); })();
/* ── перебор: все точки всех вариантов — верная, сдвинутая на 9 мм по каждой оси, с переставленными координатами; у ДЗ 4 ещё точки линий из текста шагов (свои) ── */
const S=require('../lib/agent/sites'), PT=require('../lib/agent/ask/live/pts'), CO=require('../lib/agent/ask/live/coords'), SURF=require('../lib/agent/ask/live/surfaces'), PK=require('../lib/tutor/pack');
const tasks=()=>PK.dzList.flatMap(d=>Object.keys(PK.pack(d).variants).map(n=>d.startsWith('wb-')?'w'+d.slice(3)+n:'d'+d+'v'+n)).map(t=>[t,S.taskOf({id:t})]).filter(x=>x[1]);
const digits=s=>(String(s).match(/\d+(?:[.,]\d+)?/g)||[]).map(x=>x.replace(',','.'));
const foreign=(a,q,cond)=>{ const ok=new Set(digits(q).concat(digits(cond))); return digits(a).filter(x=>!ok.has(x)); };
const fmt=v=>v.map(x=>String(x).replace('.',',')).join(' ');
const variantsOf=p=>[['верная',p,null]].concat([0,1,2].map(i=>{ const w=p.slice(); w[i]=Math.round((w[i]+9)*10)/10; return ['сдвиг '+'xyz'[i],w,i]; }),[[1,2],[0,1],[0,2]].filter(([i,j])=>Math.abs(p[i]-p[j])>4).map(([i,j])=>{ const w=p.slice(); [w[i],w[j]]=[w[j],w[i]]; return ['перестановка '+'xyz'[i]+'xyz'[j],w,i]; }));
/* «верно» на неверную допустимо только там, где она и правда на линии пересечения */
const onLine=(C,v)=>{ if(C.site.d!=='ng4') return false; const G=SURF.ng4(+C.site.n); return G.pairs.some(p=>{ const r=SURF.onPair(G,p,v); return r&&r.a&&r.b&&!r.deep; }); };
function sweep(){ const R={n:{}, checked:{}, none:{}, lie:[], wrong:[], nums:[]};
  for(const [t,C] of tasks()){ const g=t.replace(/v?\d+$/,''), reg=PT.reg(C), last=C.q.steps.length-1, T=CO.truth(C);
    const points=[];
    for(const [n,e] of reg.pts) points.push({n, ps:/^\d/.test(n)?e.ps:(T.get(n)||e.ps), k:last});
    if(C.site.d==='ng4') C.q.steps.forEach((_,i)=>{ const st=reg.steps[i]; if(!/промежуточные/.test(st.title)) return; let own=0; for(const m of String(st.more).matchAll(/\(([\d,.−-]+); ([\d,.−-]+); ([\d,.−-]+)\)/g)) points.push({n:String(++own), ps:[[1,2,3].map(j=>+m[j].replace(',','.').replace('−','-'))], k:i, own:true}); });
    for(const q of points){ R.n[g]=(R.n[g]||0)+1;
      if(!q.ps.length){ R.none[g]=(R.none[g]||0)+1; continue; }
      const num=/^\d/.test(q.n), run=v=>num?PT.check({pts:[{p:q.n,v}],signed:true},C,q.k):CO.check({p:q.n,v},C,q.k);
      for(const [kind,v] of variantsOf(q.ps[0])){ const r=run(v), say=r?r.text:'', right=q.ps.concat(T.get(q.n)||[]).some(p=>p.every((x,i)=>Math.abs(x-v[i])<=CO.TOL));
        if(kind==='верная'){ if(r&&r.v===true) R.checked[g]=(R.checked[g]||0)+1; else if(r&&r.v===false) R.wrong.push(t+' '+q.n+' '+fmt(v)+' → '+say.slice(0,120)); else R.none[g]=(R.none[g]||0)+1; }
        else if(r&&r.v===true&&!right&&!onLine(C,v)) R.lie.push(t+' k'+q.k+' '+q.n+' '+kind+' '+fmt(v)+' → '+say.slice(0,120));
        const f=foreign(say,q.n+' '+fmt(v),C.q.cond); if(f.length) R.nums.push(t+' '+q.n+' '+kind+': '+f.join(' ')+' → '+say.slice(0,160)); } } }
  return R; }
let once=null; const all=()=>once||(once=sweep());
if(require.main===module&&process.argv.includes('--sweep')){ const R=all(); console.log('точек',R.n,'с проверкой',R.checked,'без',R.none,'ложное неверно',R.wrong.length,'ложное верно',R.lie.length,'чужие числа',R.nums.length); console.log(R.wrong.slice(0,6),R.lie.slice(0,6),R.nums.slice(0,6)); process.exit(0); }
else if(!process.argv.includes('--report')) {
  test('перебор всех точек: верная не получает «неверно», неверная не получает «верно», чужих чисел в ответах нет',()=>{ const R=all(); assert.ok(Object.values(R.n).reduce((a,b)=>a+b,0)>3000);
    assert.deepEqual(R.wrong.slice(0,10),[],'ложное «неверно»: '+R.wrong.length); assert.deepEqual(R.lie.slice(0,10),[],'ложное «верно»: '+R.lie.length); assert.deepEqual(R.nums.slice(0,10),[],'чужие числа: '+R.nums.length); });
  let got=null; const both=()=>got||(got=(async()=>({o:await run(SET.filter(x=>!x.hold)), h:await run(SET.filter(x=>x.hold))}))());
  test('открытая часть: не меньше 95 %',async()=>{ const s=stat((await both()).o); assert.ok(s.ok>=s.n*0.95,s.ok+'/'+s.n); });
  test('отложенная часть: не меньше 85 %',async()=>{ const s=stat((await both()).h); assert.ok(s.ok>=s.n*0.85,s.ok+'/'+s.n); });
  test('ложных «да» и «нет» в наборе нет, чисел не из реплики и условия в ответах нет',async()=>{ const {o,h}=await both(), L=o.concat(h); assert.deepEqual(L.filter(r=>r.lie).map(r=>r.x.t+' '+r.x.q+' → '+r.a.slice(0,100)),[]);
    assert.deepEqual(L.map(r=>({r,f:foreign(r.a,r.x.q,S.taskOf({id:r.x.t}).q.cond)})).filter(x=>x.f.length).map(x=>x.r.x.t+' '+x.f.join(' ')+' → '+x.r.a.slice(0,200)),[]); });
  test('точка будущего шага не проверяется',async()=>{ for(const [t,k,q] of [['dng2v11',0,'B₁ 171 73,2 75,5 верно?'],['dng4v8',1,'6 115,8 105 79,3'],['dig4v14',0,'1 -32,3 44,5 120']]){ const a=await ask(t,k,q); assert.match(a,/не дошли/,a); assert.equal(verdictOf(a),'none'); } });
  test('несколько точек в одной реплике и запись с номером шага или радиусом',()=>{ const C=S.taskOf({id:'dng4v8'});
    assert.equal(PT.read('1 144,3 118,8 75,5; т.2 135,5 140 68,6',C).pts.length,2); assert.equal(PT.read('точка 12: x=10 y=20 z=30',C).pts[0].p,'12'); assert.equal(PT.read("1' -3 4 5 верно?",C).pts[0].p,'1');
    for(const q of ['на 2 шаге что делать','радиус 20?','формат 210 297','в шаге 3 радиус 40','почему 1 30 40 50','как построить точку 5 10 20 30','поделить на 3 части 40 25 60']) assert.equal(PT.read(q,C),null,q); });
  test('пакет сервера несёт уравнения тел ДЗ 4 и поверхностей ДЗ 5',()=>{ const have=new Set(require('../tools/deploy').packageFiles().map(f=>f[0])); for(const f of ['dz/ng/4/surf.js','dz/ng/4/solver.js','dz/ng/4/variants.js','dz/ng/5/variants.js']) assert.ok(have.has(f),f); });
  test('набор: по 12 случаев на задание, половина отложена',()=>{ assert.equal(SET.length,12*GROUPS.length); for(const g of GROUPS){ const L=SET.filter(x=>groupOf(x.t)===g); assert.equal(L.length,12,g); assert.equal(L.filter(x=>x.hold).length,6,g); } });
}

test('перечисление номеров — не координаты; общая плоскость оснований — не линия пересечения; чужое начало отсчёта — не «нет»',async()=>{
  for(const [t,k,q,w] of [['dng4v8',1,'соединил точки 1 2 3 4','none'],['dig4v14',3,'точки 1 2 3 4 соединил','none'],['dng4v8',1,'соединил 1 3 5 7','none'],['dng4v8',1,'1 144 118','none'],
    ['dng4v2',1,'9 40 100 0','none'],['dng4v8',1,'1 44 118 75','none'],['dng4v8',1,'у меня точка 1 получилась 144 119 75 это верно?','yes'],['dng4v8',1,'получилось 144,3 118,8 75,5','yes'],['dng4v8',2,'5 195 100 60','no'],
    ['dng1v7',1,'К 92 89 95, А 10 20 30','no']]){ const a=await ask(t,k,q); assert.equal(verdictOf(a),w,t+' '+q+' → '+a); } });
