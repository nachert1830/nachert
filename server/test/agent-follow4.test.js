/* Короткие продолжения по шагам инженерной графики (ДЗ 3–6, live/follow4.js). data/agent-follow4.json: разговоры по 2–4 реплики и ловушки (trap),
   половина отложенная (hold — по ней не правят, тексты не печатаются; формулировки и предметы в ней нарочно другие). Проверяется КАЖДАЯ реплика, начиная со второй.
   Замер: node server/test/agent-follow4.test.js --report [-v] [--hold]   (-v печатает только открытые провалы) */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function talk(x){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const out=[]; for(const q of x.q){ const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:x.t,seed:x.seed||1}, k:x.k, mode:'try', text:q},{as:who}); assert.equal(r.status,200,x.t+' ш'+(x.k+1)+' '+q+' → '+r.status);
    out.push({text:String(r.data.text||''), ask:r.data.ui&&r.data.ui.ask||{}}); app.clock.t+=2000; } return out; }
const SET=require('./data/agent-follow4.json');
const yo=s=>s.replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i');
/* ловушка: слой продолжений на неё не отзывается */
async function run(set){ const out=[]; for(const x of set){ const R=await talk(x), turns=x.chk.map((c,i)=>{ const a=yo(R[i+1].text); return {miss:c.must.filter(m=>!rx(m).test(a)), bad:c.not.filter(m=>rx(m).test(a)).concat(x.trap&&/^f4\./.test(R[i+1].ask.f2||'')?['сработал слой '+R[i+1].ask.f2]:[])}; });
    out.push({x,R,turns,ok:turns.every(t=>!t.miss.length&&!t.bad.length)}); } return out; }
const stat=L=>{ const T=L.reduce((a,r)=>a.concat(r.turns),[]); return {разговоров:L.length, верно:L.filter(r=>r.ok).length, реплик:T.length, 'реплик верно':T.filter(t=>!t.miss.length&&!t.bad.length).length, неверных:T.filter(t=>t.bad.length).length}; };
const part=(hold,trap)=>SET.filter(x=>!x.trap===!trap&&!x.hold===!hold);
module.exports={run, SET, stat, part};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const hold=process.argv.includes('--hold');
  const o=await run(part(false,false)); console.log('рабочая',JSON.stringify(stat(o))); const t=await run(part(false,true)); console.log('ловушки (открытые)',JSON.stringify(stat(t)));
  if(process.argv.includes('-v')) for(const r of o.concat(t)) if(!r.ok) console.log(r.x.id,r.x.t,'ш'+(r.x.k+1),r.x.q.map((q,i)=>i?q+' → '+r.R[i].text.slice(0,130)+(r.turns[i-1].bad.length?' [НЕВЕРНО '+r.turns[i-1].bad.join()+']':r.turns[i-1].miss.length?' [нет '+r.turns[i-1].miss.join(' & ')+']':''):q).join('\n     / '));
  if(hold){ console.log('отложенная',JSON.stringify(stat(await run(part(true,false))))); console.log('ловушки (отложенные)',JSON.stringify(stat(await run(part(true,true))))); }
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  const S=require('../lib/agent/sites'), F=require('../lib/agent/ask/live/follow4'), PART=require('../lib/agent/ask/live/part-data.json');
  const DZ=[]; for(const d of [3,4,5,6]) for(let n=1;n<=30;n++) DZ.push({id:'dig'+d+'v'+n, d, n, C:S.taskOf({id:'dig'+d+'v'+n,seed:1})});
  const T=s=>String(s.t||'').replace(/<[^>]+>/g,''), Ti=s=>String(s.title||'');
  const say=(C,k,q,lq,la)=>{ const g=F.match(q,C,k,{L:[{q:lq||'как построить',a:la||'—'}]}); return g?g.text:''; };
  const Q=['а почему так','а штриховать надо','отверстие тоже штриховать','а пунктиром почему','а на разрезе тоже','а волнистая нужна','волнистую куда вести','а подписывать надо','а это полный разрез','половину почему','а где граница','ось зачем','а подальше можно','высоту откуда','а глубину','а ширину откуда','сколько раз размер','а на виде сверху тоже','почему дуга','а все переносить'];
  test('все 120 вариантов ДЗ 3–6: в ответах нет дыр и чисел, кроме угла штриховки',()=>{ let n=0; const bad=[];
    for(const {id,C} of DZ) C.q.steps.forEach((s,k)=>{ for(const q of Q){ const a=say(C,k,q,'какой разрез','Разрез — штриховая, отверстие, волнистая.'); if(!a) continue; n++;
      if(/undefined|NaN|null|\{|\[object|  |«»|«\s*»/.test(a)) bad.push(id+' ш'+(k+1)+' '+a);
      if(/\d+([.,]\d+)?\s*(мм|°)/.test(a.replace(/(45|30|60)°/g,''))) bad.push('число: '+id+' ш'+(k+1)+' '+a); } });
    assert.ok(n>5000,String(n)); assert.deepEqual([...new Set(bad)].slice(0,10),[]); });
  test('половинный или полный, волнистая, обозначение — сходятся с текстом своего шага и паспортом чертежа',()=>{ const bad=[], seen={type:0,wave:0,nowave:0,label:0,sides:0,hole:0,two:0};
    for(const {id,d,n,C} of DZ){ const key='ig'+d+'.'+n; C.q.steps.forEach((s,k)=>{ const R=F.roleOf(C,k), X=F.facts(C,k), t=T(s), ok=(x,w)=>{ if(!x) bad.push(id+' ш'+(k+1)+' '+w); };
      const half=a=>/симметрично:|^Да, половинный|^Нет, половинный/.test(a), full=a=>/несимметрично|^Да, полный|^Нет, полный|^Нельзя/.test(a);
      if(R==='prof'){ const a=say(C,k,'половину почему','какой разрез'); ok(/половина вида и половина/.test(t)?half(a)&&!full(a):full(a),'тип профильного: '+a); seen.type++; }
      if(R==='hplace'){ const a=say(C,k,'а это полный разрез','какой разрез'); ok(/полный разрез —/.test(t)?/^Да, полный/.test(a):/половинный/.test(a),'тип А–А: '+a); seen.type++;
        const b=say(C,k,'а вид с какой стороны оставить','какой разрез'); if(/сверху от горизонтальной/.test(t)){ ok(/^Сверху/.test(b),'стороны: '+b); seen.sides++; } if(/слева от вертикальной оси — половина вида/.test(t)){ ok(/^Слева/.test(b),'стороны: '+b); seen.sides++; } }
      if(R==='prof'||R==='front'){ const c=R==='prof'?'L':'F', a=say(C,k,'волнистую куда вести','а волнистая нужна'), edge=((PART[key]||{}).edgeAxis||{})[c];
        if(/ребра на оси нет/.test(a)){ ok(!edge,'волна: паспорт видит ребро на оси, ответ говорит, что нет'); seen.nowave++; }
        if(/у твоей детали на оси/.test(a)){ ok(X.sp[c==='F'?'xb':'yb']!==0,'волна без смещения: '+a); seen.wave++; } }
      if(R==='front'){ const a=say(C,k,'а подписывать надо','какой разрез'), m=/разрез обозначают[^.]*буквами ([А-Я])/.exec(t); ok(m?a.startsWith('Да')&&a.includes('буквами '+m[1]):a.startsWith('Нет'),'обозначение: '+a); seen.label++; }
      if(R==='feat'){ const a=say(C,k,'а пунктиром почему','как построить'); if(/этот элемент внутри детали/.test(a)){ ok(/линии невидимы/.test(t),'внутри: '+a); seen.hole++; } }
      if(R==='anal'){ const a=say(C,k,'а вырез насквозь','что за тело'); ok(/два сквозных выреза/.test(t)?/^Да: вырезы K идут/.test(a):/^Да: вырез K идёт/.test(a),'насквозь: '+a); seen.two++; }
    }); }
    for(const v of Object.values(seen)) assert.ok(v>0,JSON.stringify(seen));
    assert.deepEqual(bad.slice(0,8),[]); });
  test('чужие предметы: рёбра жёсткости не «штрихуют», первая реплика без прошлой молчит (кроме вопроса о дуге)',()=>{ const C=S.taskOf({id:'dig3v14',seed:1});
    assert.doesNotMatch(say(C,7,'а рёбра жесткости штриховать','какой разрез'),/^Да/); assert.equal(F.match('почему штрихом',C,4,null),null); assert.equal(say(C,7,'а ось штриховать','какой разрез').startsWith('Да: фигуру'),false); });
  /* Цель: отложенная с первого прогона ≥ 75 % (вышло 73/86), неверных 0. Обе половины писал автор кода — на чужих формулировках будет ниже. Пороги — сторож от отката */
  test('разговоры: рабочая ≥ 95 %, отложенная ≥ 82 %, неверных нет; на ловушках слой молчит',async()=>{ const s=stat(await run(part(false,false))), h=stat(await run(part(true,false))), tr=(await run(part(false,true))).concat(await run(part(true,true)));
    assert.ok(s.верно>=Math.floor(s.разговоров*0.95),'рабочая '+s.верно+'/'+s.разговоров); assert.ok(h.верно>=Math.floor(h.разговоров*0.82),'отложенная '+h.верно+'/'+h.разговоров); assert.equal(s.неверных,0); assert.equal(h.неверных,0);
    assert.deepEqual(tr.filter(r=>r.R.slice(1).some(x=>/^f4\./.test(x.ask.f2||''))).map(r=>r.x.id),[]); });
  test('узкие продолжения: предмет — из разговора, а не из одного упоминания в ответе; факты — своего варианта',()=>{ const F=require('../lib/agent/ask/live/follow4'), S=require('../lib/agent/sites'), bad=[]; let n=0;
    const say=(C,k,q,pq,pa)=>{ const g=F.match(q,C,k,{L:[{q:pq,a:pa}]}); return g?g.text:''; };
    for(const d of [3,4,5,6]) for(let v=1;v<=30;v++){ const C=S.taskOf({id:'dig'+d+'v'+v,seed:1}); if(!C) continue; C.q.steps.forEach((st,k)=>{ const role=F.roleOf(C,k), X=F.facts(C,k), id='dig'+d+'v'+v+' ш'+(k+1), ok=(x,w)=>{ n++; if(!x) bad.push(id+' '+w); };
        if(role==='join4'||role==='erase') ok(!/невидим|унёс/.test(say(C,k,'почему кривая а не прямая','чем соединять','Видимое — сплошной, невидимое — штриховой.')),'штрих вместо кривой');
        if(role==='join4'){ ok(/^По линейке/.test(say(C,k,'чем вести','кривая или прямая','На виде слева — прямые отрезки.')),'линейка'); ok(!/лекал/.test(say(C,k,'чем вести','кривая или прямая','Прямые отрезки. Кривых и эллипсов тут нет.')),'лекало'); }
        const c={front:'F',prof:'L',hsec:'H',hcut:'H',hplace:'H'}[role]; if(c&&X.sp[c]&&X.sp[c]!=='view') ok(({F:/^Спереди/,L:/^Слева/,H:/^Сверху/})[c].test(say(C,k,'куда смотрим','какой это разрез','разрез')),'взгляд');
        if(/шар/i.test(say(C,k,'центр где','дуга на шаре','дуга'))) ok(C.q.steps.some(x=>/Шар/.test(x.title)),'шара в детали нет');
        if(role==='axis'||role==='axis4') ok(/^Нельзя/.test(say(C,k,'без нее никак?','зачем эта ось','от неё откладывают глубины')),'без оси'); }); }
    assert.ok(n>300,String(n)); assert.deepEqual(bad.slice(0,8),[]); });
}
