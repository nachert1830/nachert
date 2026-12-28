/* Опрос по просьбе («погоняй меня»): 50 разговоров (data/agent-quiz.json) через /api/marmelad и перебор всех вопросов всех вариантов и шагов.
   Верный и неверный ответ здесь строятся по самой записи факта, о котором спросили (верное значение из yes, неверное — не из него), а не по разметке опроса.
   Замер: node server/test/agent-quiz.test.js --report. Моделей нет. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const S=require('../lib/agent/sites'), RK=require('../lib/rk3/tutor'), GEN=require('../lib/rk3/gen'), PACK=require('../lib/tutor/pack'), FACTS=require('../lib/agent/ask/live/yn-facts'), Q=require('../lib/agent/ask/live/quiz');
const SET=require('./data/agent-quiz.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
const taskOf=(t,seed)=>S.isSite(t)?S.taskOf({id:t}):RK.taskOf({id:t, seed});
/* ── как отвечает студент на каждое значение ── */
const SAY={perp:['перпендикулярно','перпендикулярна','под прямым углом','перпендикуляр'], par:['параллельно','паралельно','параллельна'], circle:['окружность','окружностью','по кругу','это круг'], ellipse:['эллипс','эллипсом','элипс','овалом'],
  seg:['отрезок','отрезком','это отрезок'], point:['точка','точкой'], lines:['прямыми','по прямым','по образующим'], hyp:['гипербола','по гиперболе'], parab:['парабола','по параболе'], tri:['треугольник'], arc:['дугой','по дуге'], rect:['прямоугольник'], spiral:['спираль'],
  from1:['с плана','с вида сверху'], from2:['с фасада','с главного вида'], from3:['с вида слева','слева'], dz:['высот','Δz','дельта z'], dy:['глубин','Δy','дельта y'], ph:['горизонтальные','горизонтальными плоскостями'], pf:['фронтальные','фронтальными'],
  csph:['концентрические','с одним центром'], esph:['эксцентрические','эксцентричиские'], one:['один общий','один'], own:['у каждой свой','разные'], curve:['по лекалу','плавной кривой'], ruler:['по линейке','ломаной'],
  hidden:['штриховой','штрихом','пунктиром'], visible:['сплошной','основной'], dashdot:['штрихпунктирной','штрих-пунктирной'], int:['пересекаются','пересекаюца'], skew:['скрещиваются','не пересекаются'],
  halfsec:['половину вида и половину разреза','наполовину'], fullsec:['полный разрез'], deg45:['45','под 45 градусов'], degother:['60','под 60'], lchor:['горизонтальными'], lcvert:['вертикальными'], atright:['справа'], below:['под главным','снизу'],
  atT:['на место вида сверху','сверху'], atL:['на место вида слева'], atM:['на место главного вида'], rmfront:['переднюю'], rmleft:['левую'], bylc:['по линиям связи'], byeye:['на глаз'], eqdepth:['глубине вида сверху'], eqwidth:['ширине главного вида'],
  true:['в натуральную величину','без искажения','натуралка'], distort:['с искажением','искажается','короче'], ready:['уже есть','готова'], build:['строят по точкам','ещё строить'], axout:['до очерка'], topt:['до точки','до самой точки'],
  ontrue:['на натуральной величине','на гипотенузе'], onproj:['на проекции'], rtri:['прямоугольный треугольник','треугольник'], skat:['линия ската','линия наибольшего наклона'] };
const YES=['да','ага','верно','наверное да'], NOS=['нет','неа','неверно','думаю нет'];
/* буквы предмета так, как их пишет студент */
const nameOf=tok=>{ const m=/^pt_([a-z])([0-9]?)$/.exec(tok); if(m) return m[1].toUpperCase()+m[2]; return {h:'горизонтали', h1:'горизонтали h1', f:'фронтали', x:'оси x', alpha:'альфа', beta:'бета', mu:'мю', gamma:'гамма', sigma:'сигма', base:'основанию', rad:'радиусу', yaxis:'оси цилиндра', caxis:'оси конуса', taxis:'оси тора', gen:'образующей', face:'грани', abcd:'грани ABCD', aa1:'ребру AA1', pi4:'pi4', n:'n', t:'t', t1:'t1', a:'к прямой a', b:'к прямой b'}[tok]||tok.toUpperCase(); };
/* → {right:[ответы], wrong:[ответы]} по записи факта */
function answers(a,C,k){ const f=a.c.f, all=FACTS.of(C,k); assert.ok(all.includes(f),'вопрос не из записи шага: '+a.q);
  const yes=v=>f.yes.includes(v), words=v=>SAY[v]||[];
  if(a.type==='choice'){ const o=a.c.choice.opts, good=o.filter(x=>yes(x.v)), bad=o.filter(x=>!yes(x.v)); assert.ok(good.length===1&&bad.length===1,'ровно один вариант из записи верен: '+a.q+' '+f.yes);
    return {right:words(good[0].v).concat(good[0].say), wrong:words(bad[0].v).concat(bad[0].say)}; }
  if(a.type==='yn'){ const Qn=a.q.toLowerCase(), o=a.c.choice.opts.slice().sort((x,y)=>y.say.length-x.say.length), said=o.find(x=>Qn.includes(x.say.toLowerCase()))||o.find(x=>Qn.includes(x.say.toLowerCase().slice(0,7)));
    const v=said?said.v:a.c.choice.opts[a.truth?0:1].v, truth=yes(v); return truth?{right:YES, wrong:NOS}:{right:NOS, wrong:YES}; }
  if(a.type==='yesq'){ const ch=yes('change'); return ch?{right:['да','меняется'], wrong:['нет','не меняется']}:{right:['нет','не меняется','остаётся той же'], wrong:['да','меняется']}; }
  if(a.type==='open'){ const o=a.c.open; return {right:o.ok.filter(yes).flatMap(words), wrong:o.bad.filter(v=>!yes(v)).flatMap(words)}; }
  /* «чему перпендикулярна», «на чём лежит», «через какую точку»: партнёры из всех записей шага */
  if(a.type==='what'){ const w=a.c.what, has=(t,vals)=>all.some(g=>vals.some(v=>g.yes.includes(v))&&g.keys.some(key=>key.length===2&&key.includes(t)));
    const rel=w.on?['on']:f.yes.filter(v=>v==='perp'||v==='par'); return {right:w.ok.filter(t=>has(t,rel)).map(nameOf), wrong:w.bad.filter(t=>!has(t,rel)).map(nameOf)}; }
  const pts=a.c.pt.ok.filter(p=>all.some(g=>g.yes.includes('on')&&g.keys.some(key=>key.includes('pt_'+p)))); return {right:pts.map(p=>p.toUpperCase()), wrong:[]}; }
const verdictOf=t=>/^Да, верно\./.test(t)?true:/^Нет, неверно\./.test(t)?false:null;

/* ── перебор: все вопросы всех заданий, вариантов и шагов ── */
function tasks(){ const out=[];
  for(const d of ['wb-ng','wb-ig','ng1','ng2','ng3','ng4','ng5','ig3','ig4','ig5','ig6']) for(const n of Object.keys(PACK.pack(d).variants)){ const t=d.startsWith('wb-')?'w'+d.slice(3)+n:'d'+d+'v'+n, C=S.taskOf({id:t}); if(C) out.push({group:d, t, C}); }
  for(const top of GEN.TOPICS) for(let seed=1;seed<=12;seed++){ const C=RK.taskOf({id:top.id, seed}); if(C) out.push({group:'РК3 '+top.id, t:top.id+'/'+seed, C}); }
  return out; }
let swept=null;
function sweep(){ if(swept) return swept; const table={}, lies=[], deaf=[], seen=new Map(), kinds=new Set(), vals=new Set(); let n=0, ok=0;
  for(const {group,t,C} of tasks()){ const x=table[group]=table[group]||{задач:0, шагов:0, 'с вопросом':0, вопросов:0}; x.задач++;
    for(let k=0;k<C.q.steps.length;k++){ const L=Q.list(C,k); x.шагов++; if(L.length) x['с вопросом']++; x.вопросов+=L.length;
      for(const c of L){ kinds.add(c.sig.split('.')[0]); for(const v of c.f.yes) vals.add(v);
        for(const [style,truth] of c.choice?[[0,true],[1,true],[1,false]]:[[0,true]]){ const a=Q.ask(c,style,truth); if(seen.has(a.q)) continue; seen.set(a.q,t+' k'+k);
          const A=answers(a,C,k); assert.ok(A.right.length,'нет верного ответа: '+a.q);
          for(const [list,want] of [[A.right,true],[A.wrong,false]]) for(const reply of list){ n++; const got=Q.judge(a,reply,C,k); if(got===want) ok++; else if(got!==null) lies.push([t,k,a.q,reply,got]); else deaf.push([t,k,a.q,reply]); } } } } }
  return swept={table, lies, deaf, seen, n, ok, kinds, vals}; }

/* ── разговоры ── */
let app=null, u=0;
async function talk(x){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='q'+(++u); await app.yandex({id:String(7e6+u),first_name:'Студент'},{who});
  const C=taskOf(x.t,x.seed); assert.ok(C,x.t); const log=[]; let last=null;
  const Z=Q.create({now:()=>app.clock.t});   /* тот же ход разговора рядом: какой вопрос задан (с его записью факта) */
  for(const turn of x.turns){ app.clock.t+=2e4; let text=turn.s;
    if(turn.a){ assert.ok(last,'нет заданного вопроса: '+x.t+' k'+x.k+' '+JSON.stringify(log.map(l=>[l.text,l.got.slice(0,80)]))); const A=answers(last,C,x.k), L=turn.a==='right'?A.right:A.wrong.length?A.wrong:null; turn.skip=!L; if(!L) continue; text=L[u%L.length]; }
    const z=Z.turn({C, k:x.k, sid:who, text, mode:'try'}); const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:x.t, seed:x.seed}, k:x.k, mode:'try', text},{as:who}); assert.equal(r.status,200,x.t+' '+text+' → '+r.status);
    const got=String(r.data.text||''); log.push({turn, text, got, z}); if(z&&z.kind==='ask') last=Z.pending(who); }
  return log; }
let talked=null; const talks=()=>talked||(talked=(async()=>{ const out=[]; for(const x of SET) out.push({x, log:await talk(x)}); return out; })());

test('набор: 50 разговоров — РК3, ДЗ 1–5, инженерная графика, тетрадь',()=>{ assert.equal(SET.length,50); const g=r=>SET.filter(x=>r.test(x.t)).length; assert.ok(g(/^dng/)>=20&&g(/^dig/)>=8&&g(/^wng/)>=4&&g(/^[a-df-vx-z]/)>=10); });
test('разговоры: вопрос → ответ → ещё; вердикты верные, ложных нет',async()=>{ let v=0, bad=[];
  for(const {x,log} of await talks()) for(const s of log){ const where=x.t+' k'+x.k+' «'+s.text+'» → '+s.got;
    if(s.turn.ask){ if(!s.z||s.z.kind!=='ask'||s.got!==s.z.text||!/\?$/.test(s.got)) bad.push('нет вопроса: '+where); }
    else if(s.turn.a){ v++; if(verdictOf(s.got)!==(s.turn.a==='right')) bad.push('вердикт: '+where); }
    else if(s.turn.pass){ if(s.z||verdictOf(s.got)!==null||/^Не разобрал/.test(s.got)) bad.push('опрос съел реплику: '+where); }
    else if(s.turn.hint){ if(!/^Подсказка: /.test(s.got)) bad.push('нет подсказки: '+where); }
    else if(s.turn.tell){ if(!/^Разберём\. /.test(s.got)) bad.push('нет объяснения: '+where); }
    else if(s.turn.quit){ if(!/опрос окончен/.test(s.got)) bad.push('не закончил: '+where); }
    else if(s.turn.unclear){ if(!/^Не разобрал ответ/.test(s.got)||verdictOf(s.got)!==null) bad.push('непонятный ответ: '+where); } }
  assert.deepEqual(bad,[]); assert.ok(v>=60,'ответов с вердиктом '+v); });
test('перебор: на каждый вопрос верный и неверный ответ — вердикт по записи факта',()=>{ const s=sweep(); assert.ok(s.seen.size>500,'вопросов '+s.seen.size); assert.deepEqual(s.lies.slice(0,10),[]); assert.deepEqual(s.deaf.slice(0,10),[]); });
test('полнота: у каждого задания вопрос есть не меньше чем на половине шагов',()=>{ for(const [g,x] of Object.entries(sweep().table)) assert.ok(x['с вопросом']>=x.шагов*0.5,g+' '+x['с вопросом']+'/'+x.шагов); });
test('вопрос — русский текст без чисел расчёта и без пустых мест',()=>{ for(const q of sweep().seen.keys()){ assert.ok(!/undefined|null|NaN|\[object| {2}|pi\d|_/.test(q),q); assert.ok(!/\d+(,\d+)?\s*мм|\d,\d|\(\d+;/.test(q),q); assert.ok(q.length<=170,q); } });
test('опрос: сам не начинается, не повторяется, кончается честно, память 15 минут',()=>{ let t=0; const Z=Q.create({now:()=>t}), C=taskOf('dng2v3'), say=(text,k)=>Z.turn({C, k:k==null?4:k, sid:'s', text});
  for(const s of ['ещё','да','не знаю','у меня вопрос','можно задать вопрос?','задам вопрос','проверь меня','а почему так?','спроси у преподавателя — можно так?','не надо меня спрашивать']) assert.equal(say(s),null,s);
  const got=[]; let r=say('погоняй меня'); while(r&&r.kind==='ask'){ got.push(Z.pending('s').q); r=say('ещё'); assert.ok(got.length<60); }
  assert.ok(got.length>=3); assert.equal(new Set(got).size,got.length); assert.match(r.text,/кончились/); assert.match(say('погоняй меня').text,/кончились/);
  say('погоняй меня',3); t+=16*6e4; assert.equal(say('да',3),null); assert.equal(say('ещё',3),null);
  say('погоняй меня',2); assert.equal(say('да',1),null,'другой шаг — другой разговор'); });
test('обычная реплика во время опроса идёт обычным путём',()=>{ const Z=Q.create(), C=taskOf('dng2v3'), say=text=>Z.turn({C, k:4, sid:'s', text}); say('погоняй меня');
  for(const s of ['а почему?','что такое фронталь?','как построить перпендикуляр','проверь меня','я провел горизонталь через точку а, верно?','скажи ответ на задачу','спасибо','объясни этот шаг','а фронталь это что?']) assert.equal(say(s),null,s);
  assert.equal(say('не понял вопрос').kind,'again'); });
test('«проверь меня» — прежний ответ и приглашение к опросу',async()=>{ const [a]=await talk({t:'dng2v3', seed:1, k:4, turns:[{s:'проверь меня'}]}); assert.match(a.got,/апиши/); assert.match(a.got,/погоняй меня/); assert.equal(verdictOf(a.got),null); });

if(require.main===module&&process.argv.includes('--report')){ const s=sweep(); for(const x of Object.values(s.table)) x['в среднем']=+(x.вопросов/x.шагов).toFixed(1); console.table(s.table); console.log('разных вопросов',s.seen.size,'ответов',s.n,'верно',s.ok,'ложных',s.lies.length,'не разобрано',s.deaf.length);
  console.log('виды',[...s.kinds].sort().join(' ')); console.log('значения',[...s.vals].sort().join(' ')); for(const x of s.lies.slice(0,15).concat(s.deaf.slice(0,25))) console.log(x.join(' | '));
  if(process.argv.includes('--sample')){ const L=[...s.seen]; let r=12345; const pick=()=>{ r=(r*48271)%2147483647; return L[r%L.length]; }; for(let i=0;i<60;i++){ const [q,w]=pick(); console.log(w.padEnd(16),q); } } }
