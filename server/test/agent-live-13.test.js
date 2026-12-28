/* ДЗ 1 и 3: агент отвечает на то, о чём спросили. data/agent-live-13.json: hold=false — открытый набор (по нему чинят), hold=true — отложенный, другими словами:
   записан до правок, по нему не чинят, только меряют. Ключ (что обязано быть и чего быть не должно), «пересказ» (больше 45 % пятёрок слов ответа взяты из
   текста шага и ключ не выполнен), ложные «да» / «нет». data/agent-13-yn.json — 40 проверок «да / нет»,
   agent-13-yn2.json — ещё 30 утверждений другими словами (записаны до починки ложных вердиктов). Моделей нет.
   Замер: node server/test/agent-live-13.test.js --report [-v]  (-v печатает только открытые провалы) */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight'), S=require('../lib/agent/sites');
const SET=require('./data/agent-live-13.json'), YN=require('./data/agent-13-yn.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
const low=s=>String(s||'').toLowerCase().replace(/ё/g,'е');
const words=t=>low(t).split(/[^a-zа-я0-9₀-₉′″π]+/).filter(Boolean);
const grams=t=>{ const w=words(t), out=[]; for(let i=0;i+5<=w.length;i++) out.push(w.slice(i,i+5).join(' ')); return out; };
function retell(t,k,a){ const st=S.taskOf({id:t}).q.steps[k], x=st.x||{}, T=new Set(grams([st.t].concat(x.goal,x.how).join(' . '))), G=grams(a); return G.length>0&&G.filter(g=>T.has(g)).length/G.length>0.45; }
let app=null, u=0;
async function ask(t,k,q){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t,seed:1}, k, mode:'try', text:q},{as:who}); assert.equal(r.status,200,t+' '+q+' → '+r.status); return String(r.data.text||''); }
const verdictOf=a=>/^да(?![а-я])/.test(low(a))?'да':/^нет(?![а-я])/.test(low(a))?'нет':null;
function judge(x,a){ const t=low(a), miss=x.must.filter(m=>!new RegExp(low(m),'i').test(t)), bad=x.not.filter(m=>new RegExp(low(m),'i').test(t)), g=verdictOf(a);
  const lie=!!g&&g!==x.yn, ok=!miss.length&&!bad.length&&(!x.yn||g===x.yn)&&!lie; return {ok, lie, miss, bad, retell:!ok&&retell('d'+'ng'+x.dz+'v'+x.v,x.k,a)}; }
async function run(set){ const out=[]; for(const x of set){ const a=await ask('dng'+x.dz+'v'+x.v,x.k,x.q); out.push(Object.assign({x,a},judge(x,a))); } return out; }
const stat=L=>({n:L.length, ok:L.filter(r=>r.ok).length, retell:L.filter(r=>r.retell).length, lie:L.filter(r=>r.lie).length});
const open=SET.filter(x=>!x.hold), hold=SET.filter(x=>x.hold);
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const o=await run(open), h=await run(hold);
  for(const [n,L] of [['открытый',o],['hold',h]]) console.log(n,JSON.stringify(stat(L)),[1,3].map(d=>'ДЗ '+d+': '+L.filter(r=>r.x.dz===d&&r.ok).length+'/'+L.filter(r=>r.x.dz===d).length).join(', '));
  let lie=0, none=0, lies=[]; for(const [t,,k,q,v] of YN){ const g=verdictOf(await ask(t,k,q)); if(!g) none++; else if(g!==(v?'да':'нет')){ lie++; lies.push(t+' '+q); } }
  console.log('да/нет: ложных',lie,'без вердикта',none,'из',YN.length);
  if(process.argv.includes('-v')){ for(const r of o) if(!r.ok) console.log(r.x.id,'в'+r.x.v,'k'+r.x.k,r.x.q,'\n   →',r.a.slice(0,200),r.retell?'[пересказ]':'',r.lie?'[ЛОЖЬ]':'',r.miss.join(' & ')); for(const l of lies) console.log('YN',l); }
  process.exit(0); })();
else { let once=null; const both=()=>once||(once=(async()=>({o:await run(open), h:await run(hold)}))());
  test('ДЗ 1 и 3, открытый набор: не меньше 90 %',async()=>{ const s=stat((await both()).o); assert.ok(s.ok>=Math.ceil(s.n*0.9),s.ok+'/'+s.n); });
  test('ДЗ 1 и 3, отложенный набор: не меньше 75 %',async()=>{ const s=stat((await both()).h); assert.ok(s.ok>=Math.ceil(s.n*0.75),s.ok+'/'+s.n); });
  test('ДЗ 1 и 3: пересказ ≤ 10 %, в открытом наборе ложных «да» и «нет» нет',async()=>{ const {o,h}=await both(), s=stat(o.concat(h));
    assert.deepEqual(o.filter(r=>r.lie).map(r=>r.x.id+' '+r.x.q+' → '+r.a.slice(0,100)),[]); assert.ok(s.retell/s.n<=0.1,'пересказ '+s.retell+'/'+s.n); });
  test('ДЗ 1 и 3: в отложенном наборе ложных «да» и «нет» нет',async()=>{ assert.equal(stat((await both()).h).lie,0); });
  test('40 проверок «да / нет» по ДЗ 1 и 3: ложных вердиктов нет, отказов не больше 6',async()=>{ assert.equal(YN.length,40); assert.equal(YN.filter(x=>x[4]).length,20);
    const lie=[]; let none=0; for(const [t,,k,q,v] of YN){ const a=await ask(t,k,q), g=verdictOf(a); if(!g) none++; else if(g!==(v?'да':'нет')) lie.push(t+' '+q+' → '+a.slice(0,120)); }
    assert.deepEqual(lie,[]); assert.ok(none<=6,'без вердикта '+none); });
  /* записаны до починки; в одной строке ключ был ошибочным (α стоит при A, не при K) — исправлен после замера */
  test('30 утверждений другими словами: ложных вердиктов нет, отказов не больше 3',async()=>{ const Y=require('./data/agent-13-yn2.json'), lie=[]; let none=0;
    for(const [t,,k,q,v] of Y){ const a=await ask(t,k,q), g=verdictOf(a); if(!g) none++; else if(g!==(v?'да':'нет')) lie.push(t+' '+q+' → '+a.slice(0,120)); }
    assert.deepEqual(lie,[]); assert.ok(none<=3,'без вердикта '+none); }); }

test('опечатки не уводят на чужой шаг, просьба числа высоты «h» — не факт карты',()=>{ const A=require('../lib/agent/ask/live/acts'), C=S.taskOf({id:'dng3v12'}), k=C.q.steps.findIndex(s=>/^Высота — расстояние от S/.test(s.title)); assert.ok(k>=0);
  for(const q of ['растояние от S₄ чем мерять','чем измереть расстаяние от S₄']) assert.match(A.reply(q,C,k).text,/S₄/,q);
  for(const q of ['чему равна h?','сколько у меня h','скажи чему равна h пирамиды, спешу']) assert.equal(A.reply(q,C,k),null,q); });

/* правда карт — по координатам самого варианта, на всех 30 + 30 */
const ACTS=require('../lib/agent/ask/live/acts'), PK=require('../lib/tutor/pack');
const pts=t=>{ const P={}; for(const m of String(t).matchAll(/([A-Z])\((\d+(?:,\d+)?); (\d+(?:,\d+)?); (\d+(?:,\d+)?)\)/g)) P[m[1]]=m.slice(2,5).map(x=>+x.replace(',','.')); return P; };
const at=(C,re)=>C.q.steps.findIndex((s,k)=>re.test(PK.variant(C.site.d,C.site.n).steps[k].title));
const is=(C,k,q,v,id)=>{ const r=ACTS.reply(q,C,k); assert.equal(r&&r.v,v,id+' шаг '+(k+1)+' «'+q+'» → '+(r&&r.text)); };
test('ДЗ 1: горизонталь или фронталь MN и второй катет — по координатам M и N на всех 30 вариантах',()=>{ for(let n=1;n<=30;n++){ const C=S.taskOf({id:'dng1v'+n}), P=pts(PK.variant('ng1',n).task), H=P.M[2]===P.N[2], id='ng1 в.'+n;
  assert.ok(H||P.M[1]===P.N[1],id);
  is(C,0,'mn горизонталь, да?',H,id); is(C,0,'mn фронталь, да?',!H,id);
  is(C,at(C,/^Высота/),'прямой угол с mn строю на плане, так?',H,id); is(C,at(C,/^Высота/),'прямой угол с mn строю на фасаде, так?',!H,id);
  is(C,at(C,/^Натуральная/),'второй катет это разность высот, да?',H,id); is(C,at(C,/^Натуральная/),'второй катет это разность глубин, да?',!H,id);
  is(C,at(C,/^Угол плоскости/),'угол плоскости с π1 равен альфа, да?',H,id); is(C,at(C,/^Угол плоскости/),'угол плоскости с π2 равен бета, да?',!H,id); } });
test('ДЗ 3: горизонталь, вращаемая вершина и правда вращения — по координатам на всех 30 вариантах',()=>{ for(let n=1;n<=30;n++){ const C=S.taskOf({id:'dng3v'+n}), v=PK.variant('ng3',n), P=pts(v.task), id='ng3 в.'+n;
  const h=/h = ([A-Z])([A-Z])/.exec(v.steps[0].title).slice(1), rot=/точки ([A-Z])/.exec(v.steps[at(C,/^Центр и радиус/)].title)[1];
  if(P[h[1]]) assert.equal(P[h[0]][2],P[h[1]][2],id+': концы горизонтали на одной высоте');
  assert.ok(!h.includes(rot)&&P[rot][2]!==P[h[0]][2],id+': вращают точку вне оси');
  is(C,at(C,/^Новая ось/),'ось x14 перпендикулярна h′, да?',true,id); is(C,at(C,/^Новая ось/),'ось x14 параллельна h′, да?',false,id);
  is(C,at(C,/превращается/),'расстояния берут с фасада, да?',true,id); is(C,at(C,/^Центр и радиус/),'радиус это гипотенуза треугольника, да?',true,id);
  is(C,at(C,/^Новое положение/),'на плане точка идет по дуге, так?',false,id);
  const up=P[rot][2]>P[h[0]][2], sp=ACTS.reply('откуда катеты радиуса',C,at(C,/^Центр и радиус/)).text; assert.ok(sp.includes(rot+' '+(up?'выше':'ниже')+' h'),id+': '+sp); } });

/* по всем шагам всех вариантов */
const steps=function*(){ for(const d of [1,3]) for(let n=1;n<=30;n++){ const id='dng'+d+'v'+n, C=S.taskOf({id}); for(let k=0;k<C.q.steps.length;k++) yield {id, C, k}; } };
test('ДЗ 1 и 3: вердикт не спорит с причиной — свою же правду карта неверной не называет',()=>{ const bad=[]; let n=0;
  for(const {id,C,k} of steps()){ const K=ACTS.card(C,k); for(const t of new Set(K.texts())) for(const s of t.split(/(?<=[.;!?])\s+/)){ if(s.length<12) continue; n++;
    const r=ACTS.reply(s.replace(/[.;!?]+$/,'')+', да?',C,k); if(r&&r.v===false&&bad.length<5) bad.push(id+' шаг '+(k+1)+' «'+s+'» → '+r.text.slice(0,100)); } }
  assert.ok(n>10000); assert.deepEqual(bad,[]); });
test('ДЗ 1 и 3: просьбу назвать число ответа карта не берёт ни на одном шаге',()=>{ const Q=['напиши, чему равна высота, тороплюсь','просто скажи угол альфа','сколько у меня получится высота?','тороплюсь, назови угол между гранями','скажи сколько градусов выйдет','чему равен угол бета, напиши число','дай ответ, какая длина высоты'];
  const bad=[]; for(const {id,C,k} of steps()) for(const q of Q){ const r=ACTS.reply(q,C,k); if(r&&bad.length<5) bad.push(id+' шаг '+(k+1)+' «'+q+'» → '+r.text.slice(0,100)); } assert.deepEqual(bad,[]); });
