/* ДЗ 1–5 начертательной: на утверждение студента своими словами — прямое «да» или «нет». data/agent-yn-dz.json: 200 утверждений, по 40 на ДЗ, верных и неверных
   поровну; hold=true — другими словами, по ним не чинят, только меряют. Замер «до» (main b3cc324): открытый 56/100 (без вердикта 40, ложных 4), hold 44/100 (без вердикта 53, ложных 3). Моделей нет.
   Замер: node server/test/agent-yn-dz.test.js --report [-v] (-v печатает только открытые). */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const SET=require('./data/agent-yn-dz.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function ask(t,k,q){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t,seed:1}, k, mode:'try', text:q},{as:who}); assert.equal(r.status,200,t+' '+q+' → '+r.status); return String(r.data.text||''); }
const verdictOf=a=>{ const t=a.toLowerCase(); return /^да(?![а-я])/.test(t)?'да':/^нет(?![а-я])/.test(t)?'нет':null; };
async function run(set){ const out=[]; for(const x of set){ const a=await ask(x.t,x.k,x.q), g=verdictOf(a); out.push({x,a,g,ok:g===x.yn,lie:!!g&&g!==x.yn}); } return out; }
const stat=L=>({n:L.length, ok:L.filter(r=>r.ok).length, none:L.filter(r=>!r.g).length, lie:L.filter(r=>r.lie).length});
const byDz=L=>[1,2,3,4,5].map(d=>{ const s=stat(L.filter(r=>r.x.t.startsWith('dng'+d+'v'))); return 'ДЗ'+d+' '+s.ok+'/'+s.n+(s.lie?' ложь '+s.lie:''); }).join('; ');
/* ── перебор: из фактов всех вариантов и шагов — верные и испорченные фразы (⟂↔∥, другая фигура, другая проекция, другой предмет) ── */
const S=require('../lib/agent/sites'), W=require('../lib/agent/ask/live/wbclaim'), DZF=require('../lib/agent/ask/live/dzfacts');
const NOUN={mn:'mn', ak:'ak', a:'точка a', b:'b', c:'c', x:'ось x', x14:'ось x14', x45:'ось x45', pi1:'плану', pi2:'фасаду', pi4:'pi4', pi5:'pi5', hg:'горизонталь', fg:'фронталь', n:'n', t:'t', t1:'t1', t2:'t2', l:'l', se:'se',
  sp:'sp', sq:'sq', ab:'ab', a4b4:'a4b4', a4b4c4:'a4b4c4', bc:'bc', mu:'плоскость мю', alpha:'альфа', beta:'бета', gamma:'гамма', sigma:'сигма', trace:'след', base:'основание', face:'грань', edge:'ребро', aa1:'aa1', rad:'радиус',
  sedge:'боковые ребра', gen:'образующая', cylaxis:'ось цилиндра', rotaxis:'ось вращения', rotplane:'плоскость вращения', fig:'abcd', height:'высота', path:'движется', k:'точка k', k1:'k1', med:'посредник', curve:'кривая', pt:'точки', leg:'катет',
  ph:'горизонтальная плоскость', pf:'фронтальная плоскость', esph:'эксцентрическая сфера', csph:'концентрическая сфера', sphere:'сфера', cone:'конус', icone:'наклонный конус', cyl:'цилиндр', icyl:'наклонный цилиндр', torus:'тор', prism:'призма', flare:'раструб',
  center:'центр', axint:'пересечения осей', pvertex:'плоскость через вершину', pgen:'плоскость параллельная образующим', ptan:'касательная плоскость', parallel:'параллель', meridian:'меридиан', kk:'участок k1k2', inside:'внутри', b1:'b1', s4:'s4', perpline:'перпендикуляр', height_:'высота' };
const WORD={perp:['перпендикулярно','под прямым углом к','под 90 градусов к'], par:['параллельно','вдоль'], on:['лежит на'], keep:['не меняется'], move:['меняется'],
  from1:['берут с плана','снимаю с вида сверху'], from2:['берут с фасада','снимаю с вида спереди'], proj1:['горизонтально проецирующий'], proj2:['фронтально проецирующий'], true:['в натуральную величину'], distort:['искажается'],
  curve:['по лекалу'], ruler:['по линейке'], dash:['штрихом'], solid:['сплошной'], higher:['та что выше'], lower:['та что ниже'], nearer:['та что ближе'], farther:['та что дальше'], mid:['середина'], opor:['опорная'], midpt:['промежуточная'],
  gen1:['касается вдоль образующей'], onept:['касается в одной точке'], circle:['это окружность','по кругу'], ellipse:['это эллипс','по эллипсу'], hyp:['это гипербола'], parab:['это парабола'], tri:['это треугольник'], rtri:['это прямоугольный треугольник'],
  square:['это квадрат'], rect:['это прямоугольник'], pgram:['это параллелограмм'], trap:['это трапеция'], seg:['это отрезок'], lines:['по двум прямым','по образующим'], point:['это точкой'], arc:['по дуге'],
  hg:['это горизонталь'], fg:['это фронталь'], ph:['горизонтальная плоскость','горизонтальными плоскостями'], pf:['фронтальная плоскость'], esph:['эксцентрические сферы'], csph:['концентрические сферы'], dz:['дельта z'], dy:['дельта y'] };
const VIEW={1:['на плане','сверху'], 2:['на фасаде','спереди'], 4:['на пи4'], 5:['на пи5']};
const DAT={mn:'mn', hg:'горизонтали', fg:'фронтали', x:'оси x', x14:'оси x14', n:'n', t:'t', rad:'радиусу', base:'основанию', face:'грани', alpha:'альфе', gen:'образующей', cylaxis:'оси цилиндра', rotaxis:'оси вращения', trace:'следу', beta:'бете', perpline:'перпендикуляру', fig:'abcd', gamma:'гамме', sigma:'сигме', path:'траектории', rotplane:'плоскости вращения', ph:'горизонтальной плоскости'};
function phrase(keys,g,val,view,i){ if(keys.some(k=>!NOUN[k]&&!/^\d+$/.test(k))) return null; const v=WORD[val]; if(!v) return null; const vw=view==null||view==='*'?'':VIEW[view][i%VIEW[view].length]+' ', w=v[i%v.length], nm=keys.map(k=>NOUN[k]||'точка '+k);
  if(g==='rel'){ if(keys.length!==2) return null; let [a,b]=keys; if(!DAT[b]){ [a,b]=[b,a]; } if(!DAT[b]) return null; return vw+(NOUN[a])+' '+w+' '+DAT[b]+', да?'; }
  if(g==='on'){ if(keys.length!==2) return null; const [a,b]=keys; return vw+(NOUN[a]||'точка '+a)+' лежит на '+(DAT[b]||NOUN[b])+', да?'; }
  return vw+nm.join(' ')+' '+w+', так?'; }
const SWAP={rel:['perp','par'], fig:['circle','ellipse','lines','tri','square','seg','hyp','trap','pgram'], med:['ph','pf','esph','csph'], from:['from1','from2'], proj:['proj1','proj2'], true:['true','distort'], join:['curve','ruler'], vis:['dash','solid'],
  top:['higher','lower'], near:['nearer','farther'], type:['hg','fg'], leg:['dz','dy'], move:['keep','move'], touch:['gen1','onept'], rank:['opor','midpt'], mid:['mid']};
const g0=f=>f.g;
function sweep(){ const seen=new Set(), out=[]; let i=0;
  for(const d of [1,2,3,4,5]) for(let n=1;n<=30;n++){ const C=S.taskOf({id:'dng'+d+'v'+n}); if(!C) continue; for(let k=0;k<C.q.steps.length;k++){ const X=DZF.of(C,k); if(!X) continue;
    const want=(keys,g,val,view)=>{ const key=W.coreDz(keys).join(' '), L=X.facts.filter(f=>f.g===g&&f.k===key&&(view==null?f.p==null||f.p==='*':f.p===view||f.p==='*')); if(!L.length) return null; const r=L.map(f=>f.v.split('|').includes(val)); return r.every(x=>x)?true:r.every(x=>!x)?(g==='on'?null:false):null; };
    const names=[...new Set(X.facts.flatMap(f=>f.k.split(' ')))].filter(x=>NOUN[x]);
    for(const f of X.facts){ const keys=f.k.split(' ').filter(Boolean); if(!keys.length) continue; const views=f.p===null?[null]:f.p==='*'?[null,1]:[f.p];
      for(const view of views){ const cases=[]; for(const val of SWAP[f.g]||f.v.split('|')) cases.push([keys,val,view]);
        const val=f.v.split('|')[0]; if(val!=='-'){ cases.push([keys,val,view===1?2:1]); const other=names.filter(x=>!keys.includes(x)); if(other.length) cases.push([keys.slice(0,-1).concat(other[(i*7+3)%other.length]),val,view]); }
        for(const [K,v,p] of cases){ if(g0(f)==='med'&&K.some(x=>SWAP.med.includes(x))) continue; const q=phrase(K,f.g,v,p,i++); if(!q) continue; const id=d+':'+n+':'+k+':'+q; if(seen.has(id)) continue; seen.add(id); out.push({t:'dng'+d+'v'+n, k, q, facts:X.facts, alias:X.alias, want:want(K,f.g,v,p)}); } } } } }
  return out; }
function judged(){ return sweep().map(x=>{ const r=W.verdictDz(x.q,x.facts,x.alias); return Object.assign(x,{got:r?r.v:null}); }); }
module.exports={ask, verdictOf, sweep};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const o=await run(SET.filter(x=>!x.hold)), h=process.argv.includes('--open')?[]:await run(SET.filter(x=>x.hold));
  for(const [n,L] of [['открытый',o],['hold',h]].filter(x=>x[1].length)) console.log(n,JSON.stringify(stat(L)),byDz(L));
  if(process.argv.includes('-v')) for(const r of o) if(!r.ok) console.log(r.x.t,'k'+r.x.k,r.x.q,'['+r.x.yn+']',r.lie?'[ЛОЖЬ]':'','\n   →',r.a.slice(0,150));
  const P=judged(); console.log('перебор',P.length,'с вердиктом',P.filter(x=>x.got!==null).length,'ложных',P.filter(x=>x.got!==null&&x.got!==x.want).length);
  if(process.argv.includes('-v')) for(const x of P.filter(x=>x.got!==null&&x.got!==x.want).slice(0,30)) console.log(x.t,x.k,x.q,x.got,x.want);
  process.exit(0); })();
else { let once=null; const both=()=>once||(once=(async()=>({o:await run(SET.filter(x=>!x.hold)), h:await run(SET.filter(x=>x.hold))}))());
  test('набор: 200 утверждений, по 40 на ДЗ, «да» и «нет» поровну',()=>{ assert.equal(SET.length,200); for(let d=1;d<=5;d++){ const L=SET.filter(x=>x.t.startsWith('dng'+d+'v')); assert.equal(L.length,40); assert.equal(L.filter(x=>x.yn==='да').length,20); assert.equal(L.filter(x=>x.hold).length,20); } });
  test('открытая часть: верный вердикт не меньше 80 %',async()=>{ const s=stat((await both()).o); assert.ok(s.ok>=s.n*0.8,s.ok+'/'+s.n); });
  test('отложенная часть: верный вердикт не меньше 60 %',async()=>{ const s=stat((await both()).h); assert.ok(s.ok>=s.n*0.6,s.ok+'/'+s.n); });
  test('ложных «да» и «нет» нет ни в одной части',async()=>{ const {o,h}=await both(); assert.deepEqual(o.concat(h).filter(r=>r.lie).map(r=>r.x.t+' '+r.x.q+' → '+r.a.slice(0,100)),[]); });
  test('перебор по фактам: от 1000 фраз, ложных вердиктов нет',()=>{ const P=judged(), lie=P.filter(x=>x.got!==null&&x.got!==x.want); assert.ok(P.length>=1000,String(P.length)); assert.ok(P.filter(x=>x.got!==null).length>=500);
    assert.deepEqual(lie.slice(0,10).map(x=>x.t+' k'+x.k+' '+x.q+' → '+x.got),[]); });
  test('оговорка, условие, чужой предмет и смешанные проекции вердикта не дают',()=>{ const C=S.taskOf({id:'dng2v1'}), X=DZF.of(C,2);
    for(const q of ['если n на плане перпендикулярна горизонтали, то да?','почему n на плане перпендикулярна горизонтали','n перпендикулярна горизонтали на плане и на фасаде, да?','n на плане перпендикулярна горизонтали кроме вершины, да?',
      'n на плане не перпендикулярна горизонтали, да?','горизонталь перпендикулярна фронтали, да?','n на плане перпендикулярна стороне bc, да?','s на плане перпендикулярна горизонтали, да?']) assert.equal(W.verdictDz(q,X.facts,X.alias),null,q); });
  test('факты будущих шагов не берутся',()=>{ const C=S.taskOf({id:'dng2v1'}); assert.equal(W.verdictDz('бета параллельна альфе, да?',DZF.of(C,2).facts,{}),null); assert.equal(W.verdictDz('бета параллельна альфе, да?',DZF.of(C,4).facts,{}).v,true); }); }
