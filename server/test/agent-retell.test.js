/* Рассказ студента о своих действиях (live/retell.js). data/agent-retell.json: рассказы (want: o — всё верно, b — ошибка, p — часть
   нельзя судить; hold — отложенная половина, по ней не чинили), ловушки (вопросы — разбор рассказа молчит) и примеры из задания. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function ask(t,k,q){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(7e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t,seed:1}, k, mode:'try', text:q},{as:who}); assert.equal(r.status,200,t+' '+q+' → '+r.status); return String(r.data.text||''); }
const R=require('../lib/agent/ask/live/retell'), SITES=require('../lib/agent/sites'), GEN=require('../lib/rk3/gen'), PK=require('../lib/tutor/pack');
const SET=require('./data/agent-retell.json');
const C=t=>SITES.taskOf({id:t})||(m=>({id:t, kind:'topic', q:m.q||m}))(GEN.make(t,1));
const allOk=a=>/^да(?![а-я])/i.test(a), no=a=>/^нет(?![а-я])/i.test(a);

test('примеры из задания: вердикт по действиям', async()=>{
  for(const x of SET.examples){ const a=await ask(x.t,x.k,x.q); if(x.want==='o') assert.match(a,/^Да, всё верно/,x.q); else if(x.want==='b') assert.match(a,/^Нет, неверно/,x.q); else assert.match(a,/из следующего шага/,x.q); } });

test('рассказы: ни одного ложного «да» и «нет», открытая и отложенная половины не хуже достигнутого', async()=>{
  const n={false:0,true:0};
  for(const x of SET.tales){ const a=await ask(x.t,x.k,x.q);
    if(x.want!=='b') assert.ok(!no(a),'ложное «нет»: '+x.q+' → '+a);
    if(x.want!=='o') assert.ok(!allOk(a),'ложное «да»: '+x.q+' → '+a);
    if(x.want==='o'?allOk(a):x.want==='b'?no(a):/^Верно/.test(a)&&/по словам/.test(a)) n[x.hold]++; }
  assert.ok(n.false>=70,'открытая половина: '+n.false); assert.ok(n.true>=52,'отложенная половина: '+n.true); });

/* заменить одно действие на противоположное — «всё верно» не должно прозвучать ни разу */
const SWAP=[[/на плане/,'на фасаде'],[/на фасаде/,'на плане'],[/с плана/,'с фасада'],[/с фасада/,'с плана'],[/с главного вида/,'с вида сверху'],[/с вида сверху/,'с главного вида'],
  [/разность высот/,'разность глубин'],[/разность глубин/,'разность высот'],[/больш(ий|ую)/,'меньш$1'],[/меньш(ий|ую)/,'больш$1'],[/перпендикулярно/,'параллельно'],[/параллельно/,'перпендикулярно'],
  [/под прямым углом к/,'параллельно'],[/перпендикуляр (к|из)/,'параллель $1'],[/(?<![A-Za-z])h(?=')/,'f'],[/(?<![A-Za-z])f(?=')/,'h'],[/дальн/,'ближайш'],[/плавной/,'ломаной'],[/сплошной/,'штриховой'],[/штриховой/,'сплошной'],
  [/фронтальную/,'горизонтальную'],[/горизонтальную плоскость/,'фронтальную плоскость']];
test('перестановка одного действия в верных рассказах', async()=>{
  let tales=0, swaps=0;
  for(const x of SET.tales.filter(x=>x.want==='o')){ let used=false; for(const [re,to] of SWAP){ if(!re.test(x.q)) continue; used=true; swaps++; const q=x.q.replace(re,to), a=await ask(x.t,x.k,q); assert.ok(!allOk(a),'после замены всё ещё «да»: '+q+' → '+a); } if(used) tales++; }
  assert.ok(tales>=40&&swaps>=80,tales+' / '+swaps); });

test('ловушки: на вопрос разбор рассказа не отвечает', ()=>{
  assert.equal(SET.traps.length,60);
  for(const x of SET.traps) assert.equal(R.match(x.q,C(x.t),x.k),null,x.q); });

test('все варианты ДЗ 1 и 3: вид и катет сходятся с расчётом по координатам', ()=>{
  const num=s=>parseFloat(s.replace('−','-').replace(',','.')); let n=0;
  for(const x of SITES.list()){ const m=/^d(ng1|ng3)v/.exec(x.t); if(!m) continue; const c=C(x.t), P={};
    for(const q of c.q.cond.matchAll(/([A-Z])\(([−-]?\d+(?:,\d+)?); ([−-]?\d+(?:,\d+)?); ([−-]?\d+(?:,\d+)?)\)/g)) P[q[1]]=[num(q[2]),num(q[3]),num(q[4])];
    const at=re=>c.q.steps.findIndex(s=>re.test(s.title)), want=(k,text,v)=>{ n++; const r=R.match(text,c,k); assert.equal(r&&r.v,v,x.t+' шаг '+k+': '+text+' → '+(r&&r.text)); };
    if(m[1]==='ng1'){ const lv=P.M[2]===P.N[2]?1:P.M[1]===P.N[1]?2:0; assert.ok(lv,x.t+': MN общего положения');
      for(const v of [1,2]){ const on=v===1?'на плане':'на фасаде', pr=v===1?"'":"''", ok=v===lv;
        want(0,'измерил MN '+on+', там натуральная величина',ok); want(at(/^Высота AK/),'провел '+on+' из A перпендикуляр к M'+pr+'N'+pr,ok);
        for(const [d,dv] of [['высот',1],['глубин',2]]) want(at(/Натуральная величина высоты/),'катет разность '+d+', отложил его под прямым углом к A'+pr+'K'+pr,dv===v);
        const bc=(/BC\s*=\s*(\d+)/.exec(c.q.cond)||[])[1]; if(bc) want(at(/Фигура в натуральную/),'отложил BC='+bc+' от B '+on,ok); } }
    else { const h=/h = ([A-Z])([A-Z])/.exec(c.q.steps[0].title), k=at(/Новая ось x₁₄/);
      for(let j=0;j<=2;j++) ((PK.stepAt(c.site.d,c.site.n,j+1,'full')||{}).points||[]).forEach(p=>{ if(!P[p.n]&&p.z!=null) P[p.n]=[p.x,p.y,p.z]; });
      assert.ok(Math.abs(P[h[1]][2]-P[h[2]][2])<=0.2,x.t+': h не горизонталь');
      want(k,'провел ось x14 перпендикулярно '+h[1]+"'"+h[2]+"'",true); want(k,'провел ось x14 перпендикулярно '+h[1]+"''"+h[2]+"''",false); want(k,'провел ось x14 параллельно '+h[1]+"'"+h[2]+"'",false);
      want(at(/превращается в отрезок/),'высоты взял с фасада до х и отложил от x14',true); want(at(/превращается в отрезок/),'высоты взял с плана до х и отложил от x14',false); } }
  assert.ok(n>400,String(n)); });
