/* Короткие продолжения по шагам ДЗ 1, 2, 3, 5 («а если…», «какие», «вокруг чего», «а сразу нельзя?»). data/agent-follow2.json: разговоры по 2–4 реплики и ловушки (trap),
   половина отложенная (hold — по ней не правят, тексты не печатаются). Проверяется КАЖДАЯ реплика, начиная со второй: chk[i] — {must: смысл (все regex), not: чего быть не должно}.
   Замер: node server/test/agent-follow2.test.js --report [-v] [--hold]   (-v печатает только открытые провалы) */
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
const SET=require('./data/agent-follow2.json');
const yo=s=>s.replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i');
async function run(set){ const out=[]; for(const x of set){ const R=await talk(x), turns=x.chk.map((c,i)=>{ const a=yo(R[i+1].text); return {miss:c.must.filter(m=>!rx(m).test(a)), bad:c.not.filter(m=>rx(m).test(a))}; });
    out.push({x,R,turns,ok:turns.every(t=>!t.miss.length&&!t.bad.length),bad:turns.some(t=>t.bad.length)}); } return out; }
const stat=L=>{ const T=L.reduce((a,r)=>a.concat(r.turns),[]); return {разговоров:L.length, верно:L.filter(r=>r.ok).length, реплик:T.length, 'реплик верно':T.filter(t=>!t.miss.length&&!t.bad.length).length, неверных:T.filter(t=>t.bad.length).length}; };
const part=(hold,trap)=>SET.filter(x=>!x.trap===!trap&&!x.hold===!hold);
module.exports={run, SET, stat, part};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const hold=process.argv.includes('--hold');
  const o=await run(part(false,false)); console.log('рабочая',JSON.stringify(stat(o))); const t=await run(part(false,true)); console.log('ловушки (открытые)',JSON.stringify(stat(t)));
  if(process.argv.includes('-v')) for(const r of o.concat(t)) if(!r.ok) console.log(r.x.id,r.x.t,'ш'+(r.x.k+1),r.x.q.map((q,i)=>i?q+' → '+r.R[i].text.slice(0,130)+(r.turns[i-1].bad.length?' [НЕВЕРНО]':r.turns[i-1].miss.length?' [нет '+r.turns[i-1].miss.join(' & ')+']':''):q).join('\n     / '));
  if(hold){ console.log('отложенная',JSON.stringify(stat(await run(part(true,false))))); console.log('ловушки (отложенные)',JSON.stringify(stat(await run(part(true,true))))); }
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  const S=require('../lib/agent/sites'), F=require('../lib/agent/ask/live/follow2'), HW=require('../lib/agent/ask/live/hw'), {pt}=require('../lib/agent/ask/live/hw2');
  const ALL=[]; for(const d of [1,2,3,5]) for(let n=1;n<=30;n++) ALL.push({d,n,C:S.taskOf({id:'dng'+d+'v'+n,seed:1})});
  const low=c=>c.map(v=>+v);
  test('утверждения слоя по всем 30 вариантам четырёх ДЗ: буквы из своего варианта, дыр нет',()=>{ let n=0; const bad=[];
    for(const {d,n:v,C} of ALL){ const own=String(C.q.cond)+' '+JSON.stringify(C.q.steps.map(s=>[s.title,s.t,s.x]));
      C.q.steps.forEach((_,k)=>{ for(const x of F.tables(C,k)){ if(!x.a) continue; n++; const id='dng'+d+'v'+v+' ш'+(k+1)+' '+x.a;
        if(/undefined|NaN|null|\{|\[object/.test(x.a)) bad.push(id);
        for(const m of x.a.matchAll(/(?<![A-Za-zА-Яа-яЁё])[A-Z]+(?![a-z])/g)) for(const c of m[0]) if(own.indexOf(c)<0) bad.push('буква '+c+': '+id); } }); }
    assert.ok(n>3000,String(n)); assert.deepEqual([...new Set(bad)].slice(0,10),[]); });
  test('факты, зависящие от варианта, сходятся с координатами и текстами',()=>{ const bad=[];
    for(const {d,n,C} of ALL){ const c=C.q.cond, st=C.q.steps, id='dng'+d+'v'+n, ok=(x,what)=>{ if(!x) bad.push(id+' '+what); };
      const say=(re,q)=>{ const k=st.findIndex(s=>re.test(s.title)); if(k<0) return ''; const got=F.match(q,C,k,{L:[{q:'как построить',a:''}]}); return got?got.text:''; };
      if(d===1){ const M=low(pt(c,'M')), N=low(pt(c,'N')), flatY=Math.abs(M[1]-N[1])<0.5, flatZ=Math.abs(M[2]-N[2])<0.5;
        ok(say(/Смотрим на прямую/,'а почему').includes(flatY?'фронталью':'горизонталью')&&(flatY||flatZ),'вид MN');
        ok(say(/^Угол плоскости/,'с какой плоскостью').startsWith(flatY?'С π₂':'С π₁'),'плоскость угла');
        const k=st.findIndex(s=>/точки на MN/.test(s.title)), tri=/Треугольник/.test(st[6].title), par=/Параллелограмм/.test(st[6].title); ok(tri||par?/радиусом|Дугой|60°/.test(st[k].t+JSON.stringify(st[k].x)):/D₀/.test(st[k].t),'способ засечки'); }
      if(d===2){ if(n<=10){ const A=low(pt(c,'A')), B=pt(c,'B'), C3=pt(c,'C'); ok(B&&C3&&new Set([A[2],+B[2],+C3[2]]).size>1,'основание не горизонтально'); ok(/5″ ≡ 6″[\s\S]*7′ ≡ 8′/.test(st[6].t),'пары точек'); }
        if(n>10&&n<=20) ok(/AB = AC/.test(c),'равнобедренный');
        ok(st.some(s=>/γ ⟂ π[₁₂]/.test(s.t)),'посредник'); }
      if(d===3){ const h=/h = ([A-Z])([A-Z])/.exec(st[0].title), a=low(pt(c,h[1])), o=['A','B','C'].filter(x=>x!==h[1]).map(x=>+pt(c,x)[2]);
        ok((a[2]-o[0])*(a[2]-o[1])<=0,'точка '+h[2]+' внутри стороны');
        const k=st.findIndex(s=>/Центр и радиус/.test(s.title)), B=/точки ([A-Z])/.exec(st[k].title)[1]; ok(h[0].indexOf(B)<0&&h[1]!==B&&h[2]!==B,'вращают не точку оси');
        ok(say(/^Вращаем S/,'что крутим')==='Точку S.','что крутим'); ok(say(/^Вид на π₄/,'какое ребро настоящее').startsWith('AB'),'ребро π₄'); }
      if(d===5&&n<=10){ const s=low([90,60]), A=low(pt(c,'A')), B=low(pt(c,'B')), cr=(B[0]-A[0])*(s[1]-A[1])-(B[1]-A[1])*(s[0]-A[0]);
        ok(/x = 90, y = 60/.test(c)&&Math.abs(cr)>50,'вертикальная плоскость через AB мимо вершины — гипербола'); ok(/z = 130/.test(st[0].t),'высота E'); } }
    assert.deepEqual(bad.slice(0,10),[]); });
  test('общие продолжения: одна прямая, другая плоскость, дальше ось, почему не с плана — и факты под ними по всем вариантам',()=>{ const bad=[];
    const say=(C,re,q,pq,pa)=>{ const k=C.q.steps.findIndex(s=>re.test(s.title)); if(k<0) return null; const g=F.match(q,C,k,{L:[{q:pq||'как построить',a:pa||''}]}); return g?g.text:''; };
    for(const {d,n,C} of ALL){ const st=C.q.steps, id='dng'+d+'v'+n, ok=(x,w)=>{ if(!x) bad.push(id+' '+w); }, all=JSON.stringify(st);
      if(d===1){ const M=low(pt(C.q.cond,'M')), N=low(pt(C.q.cond,'N')), fr=Math.abs(M[1]-N[1])<0.5, a=say(C,/^Натуральная величина высоты/,'почему оттуда'); ok(a===null||a.includes(fr?'глубины (y)':'высоты (z)'),'чего не хватает: '+a);
        const b=say(C,/точки на MN/,'в какую сторону'); if(b) ok(/четыре решения/.test(all)||!/B ставят по любую/.test(b),'сторона'); }
      if(d===2){ { const h=say(C,/^Горизонталь и фронталь/,'а одной прямой мало?'); ok(h===null||/^Нужны обе/.test(h),'обе прямые'); }; const g=say(C,/^Плоскость-посредник/,'а другую взять можно','посредник какой'); if(g!==null) ok(/^Можно любую плоскость через /.test(g)&&/γ ⟂ π₁/.test(all)===/Перпендикулярную π₁/.test(g),'посредник: '+g); }
      if(d===3){ ok(/⟂ A₄B₄/.test(say(C,/^Вторая ось/,'а можно дальше поставить')),'вторая ось'); ok(/это высоты/.test(say(C,/^Вершина S на новом/,'почему не с плана')),'высоты'); ok(/до x₁₄/.test(say(C,/^Вид на π₅/,'почему с плана')),'π₅'); ok(/^Значит, ошибка/.test(say(C,/в отрезок/,'если не получился?')),'не получился'); }
      if(d===5){ const k=st.findIndex(s=>/центр дуги меридиана/.test(s.title)); if(k>=0){ const g=F.match('а ось пересечет?',C,k,{L:[{q:'через какую точку',a:'Через центр C.'}]}); if(g&&/^Да/.test(g.text)) ok(/за ось/.test(st[k].t),'нормаль и ось'); }
        if(n<=20) ok(/^Потому что прямая-след/.test(say(C,/^Образующие/,'а почему две')),'две образующие'); } }
    assert.deepEqual(bad.slice(0,10),[]); });
  /* Цель: отложенная ≥ 80 %, неверных нет. До слоя — 73/98; первый прогон с ним 96/98, после сужения правил (чтобы не портить другие наборы) 95/98.
     Обе половины писал один автор вместе с кодом: замер не слепой, на чужих формулировках будет ниже. Пороги — сторож от отката */
  test('разговоры: рабочая ≥ 93 %, отложенная ≥ 90 %, неверных в отложенной нет',async()=>{ const s=stat(await run(part(false,false))), h=stat(await run(part(true,false)));
    assert.ok(s.верно>=Math.ceil(s.разговоров*0.93),'рабочая '+s.верно+'/'+s.разговоров); assert.ok(h.верно>=Math.floor(h.разговоров*0.9),'отложенная '+h.верно+'/'+h.разговоров); assert.equal(h.неверных,0); assert.ok(s.неверных<=1,'неверных '+s.неверных); });
}
