/* Паспорт детали инженерной графики (live/igq.js): вопрос о своей детали и шаге на ДЗ 3–6 и тетради wig7–11.
   data/agent-ig.json: set — [задача, шаг с 1, реплика или разговор, что обязано быть в (последнем) ответе, чего быть не должно, класс, hold];
   половина hold написана до работы и отложена. traps — поддакивание, рассказ о своём действии, просьба готового, не по предмету, другой шаг:
   слой паспорта молчит. Замер по всему пути (API), моделей нет. AGENT_IG_REPORT=work|hold — только напечатать счёт (замер прежней версии). */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers'), RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const D=require('./data/agent-ig.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0', RK3_MEMBER:'all'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
const norm=s=>String(s).toLowerCase().replace(/ё/g,'е');

let once=null; const run=()=>once||(once=(async()=>{ const app=club({cfg:{openSignup:true, agent:FL, rk3Open:true}, agentModels:{reader:off, planner:off, mk:()=>off}}); let u=0; const out=[];
  for(const [t,k,q,need,bad,cls,hold] of D.set){ const who='z'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(9e6+u),first_name:'Студент'},{who});
    let a=''; for(const text of [].concat(q)){ app.clock.t+=2e4; const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t,seed:1}, k:k-1, mode:'ask', text},{as:who}); a=String(r.data.text||''); }
    const lie=!!bad&&new RegExp(bad,'i').test(norm(a)); out.push({t,k,q,a,cls,hold,lie, ok:!lie&&new RegExp(need,'i').test(norm(a))}); }
  return out; })());
const show=x=>x.t+' ш'+x.k+' '+[].concat(x.q).join(' / ')+' → '+x.a.slice(0,140);

if(process.env.AGENT_IG_REPORT){ test('счёт',async()=>{ const hold=process.env.AGENT_IG_REPORT==='hold', r=(await run()).filter(x=>!!x.hold===hold);
  console.log((hold?'отложенная':'рабочая')+': '+r.filter(x=>x.ok).length+'/'+r.length+', неверных '+r.filter(x=>x.lie).length);
  if(!hold) console.log(r.filter(x=>!x.ok).map(x=>(x.lie?'ЛОЖЬ ':'')+show(x)).join('\n')); }); }
else {
const IG=require('../lib/agent/ask/live/igq'), S=require('../lib/agent/sites');
test('набор: не меньше 240 вопросов, половина отложена; 60 ловушек',()=>{ assert.ok(D.set.length>=240); assert.ok(D.set.filter(x=>x[6]).length>=110); assert.equal(D.traps.length,60); });
test('рабочая половина: не меньше 95 %, уверенно неверных нет',async()=>{ const r=(await run()).filter(x=>!x.hold), good=r.filter(x=>x.ok);
  assert.ok(good.length>=Math.ceil(r.length*0.95),r.filter(x=>!x.ok).map(show).join('\n')); assert.deepEqual(r.filter(x=>x.lie).map(show),[]); });
test('отложенная половина: не меньше 85 %, уверенно неверных нет',async()=>{ const r=(await run()).filter(x=>x.hold);
  assert.ok(r.filter(x=>x.ok).length>=Math.ceil(r.length*0.85),'отложенная: '+r.filter(x=>x.ok).length+'/'+r.length); assert.deepEqual(r.filter(x=>x.lie).map(show),[]); });
/* утверждения паспорта — против независимого источника: текстов шагов пакета и условия задачи */
const ALL=[]; for(let d=3;d<=6;d++) for(let v=1;v<=30;v++) ALL.push('dig'+d+'v'+v); for(let n=7;n<=11;n++) ALL.push('wig'+n);
test('паспорт: вид разреза, обозначение, высота плоскости совпадают с текстами шагов всех 125 деталей',()=>{ const bad=[];
  for(const id of ALL){ const C=S.taskOf({id,seed:1}), P=IG.DATA()[IG.keyOf(C)]; assert.ok(P,id);
    for(const st of C.q.steps){ const x=String(st.t||''), ti=String(st.title||''), no=m=>bad.push(id+' «'+ti+'»: '+m);
      if(ti==='Профильный разрез'&&/^Вид слева/.test(x)&&/полный/.test(x)!==(P.sp.L==='full')) no('профильный '+P.sp.L);
      if(ti==='Профильный разрез: половина вида'&&P.sp.L!=='half') no('половина вида при '+P.sp.L);
      if((ti==='Разрезы'||ti==='Фронтальный разрез')&&/Фронтальная плоскость здесь — не плоскость симметрии/.test(x)!==(!!P.lt.f&&!/step/.test(P.sp.F))&&!/step/.test(P.sp.F)) no('буква фронтального '+(P.lt.f||'нет'));
      const z=/на высоте (\d+) мм/.exec(x); if(z&&/А–А/.test(ti)&&Math.round(P.hz)!==+z[1]) no('высота '+P.hz); } }
  assert.deepEqual(bad,[]); });
test('паспорт: линии на поверхностях тетради — как в условии задачи',()=>{ const need={7:['sph:circ'],8:['cyl:line','cyl:circ'],9:['sph:circ'],10:['cone:line','cone:circ'],11:['sph:circ']};
  for(const [n,list] of Object.entries(need)){ const got=new Set(IG.DATA()['wig.'+n].cuts.map(c=>c.s+':'+c.line));
    for(const x of list) assert.ok(got.has(x),'wig'+n+' нет '+x); for(const x of got) assert.ok(!/ell|hyp|par/.test(x),'wig'+n+' лишнее '+x); } });
test('ответы на общие вопросы по всем деталям и шагам: без дыр в тексте, ответ задачи не выдают',()=>{ const L=require('../lib/agent/runtime/ladder'), bad=[];
  const Q=['сколько отверстий','какой разрез тут','тут половинный разрез','где секущая плоскость','надо подписывать разрез','соединять половину вида с разрезом','волнистая нужна','что штриховать','что попадает в разрез','отверстие сквозное','отверстие видно сверху','линии пересечения прямые','какой формы отверстие'];
  for(const id of ALL){ const C=S.taskOf({id,seed:1}); C.q.steps.forEach((st,k)=>{ for(const q of Q){ const r=IG.match(q,C,k,null); if(!r||!r.text) continue;
    const g=L.guard(r.text,Object.assign({},L.permit(C,k,0,{mode:'try'}),{hidden:[]}),{});
    if(/undefined|NaN|null|«»|: \.|  |\( /.test(r.text)||g.text.replace(/\s+/g,' ').trim()!==r.text) bad.push(id+' '+(k+1)+' '+q+' → '+r.text); } }); }
  assert.deepEqual(bad.slice(0,8),[]);
  for(let v=1;v<=30;v++){ const C=S.taskOf({id:'dig3v'+v,seed:1}), P=IG.DATA()['ig3.'+v]; if(!P.feats.some(f=>f.rib)) continue; const r=IG.match('что попадает в разрез',C,C.q.steps.length-2,null); if(r&&r.text) assert.ok(!/жестк/.test(r.text)); assert.equal(P.feats.filter(f=>f.rib&&f.kind!=='add').length,0); } });
test('ловушки: слой паспорта молчит',()=>{ assert.deepEqual(D.traps.filter(x=>IG.match(x[2],S.taskOf({id:x[0],seed:1}),x[1]-1)).map(x=>x.join(' ')),[]); });
}
