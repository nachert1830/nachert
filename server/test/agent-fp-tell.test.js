/* «Расскажу, как делал» (lib/agent/fp/look.js) для ДЗ 1, 2, 4, 5: вопросы в одно касание вместо чисел.
   Каждая задача каждого варианта: вопросы есть, каждый неверный вариант даёт свою ошибку, верный ведёт дальше, видно не меньше 90 % ошибок по весу. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const J=require('../lib/agent/fp'), L=require('../lib/agent/fp/look'), B=require('../lib/agent/fp/book'), PK=require('../lib/tutor/pack');
const DZ=['ng1','ng2','ng4','ng5'].filter(d=>J.has(d)), all=f=>{ for(const dz of DZ) for(let n=1;n<=J.SETS[dz].N;n++) for(const t of J.tasksOf(dz,n)) f(dz,t,n,J.SETS[dz].TASKS[t]); };
const opt=x=>typeof x==='string'?{t:x}:x;

test('вопросы: от 2 до 4 (у каждого 2–4 варианта), касаются всех вариантов задачи, подписи готовы и не повторяются',()=>{ let n=0; all((dz,t,v,T)=>{ const P=L.plan(dz,t,v,'s1'), w=dz+' '+t+' '+v; n++; assert.ok(P&&P.Q.length>=2&&P.Q.length<=4,w);
    P.Q.forEach((q,i)=>{ const o=L.question(dz,t,v,'s1',i), l=o.options.map(x=>x.label); assert.ok(l.length>=2&&l.length<=4,w); assert.equal(new Set(l).size,l.length,w+': '+l); assert.equal(new Set(o.options.map(x=>x.id)).size,l.length); assert.equal(o.of,P.Q.length); assert.match(o.text,/\?$/,w);
      for(const x of l.concat(o.text)) assert.ok(!/[{}]|undefined|NaN|\d+\s*мм/.test(x)&&x.length<=90,w+': '+x); for(const x of o.options) assert.deepEqual(Object.keys(x).sort(),['id','label'],'верный не отмечен'); }); }); assert.ok(n>=240,'проверено '+n); });

test('каждый неверный вариант — своя ошибка с шагом, темой и правилом; верный ведёт дальше; чужой id не принят',()=>{ all((dz,t,v,T)=>{ const P=L.plan(dz,t,v,'s1'), w=dz+' '+t+' '+v, seen=new Set(), steps=PK.variant(dz,v).steps.length;
    P.Q.forEach((q,i)=>{ for(const o of q.L){ const r=L.answer(dz,t,v,'s1',i,o.id); if(!o.c){ assert.equal(r.kind,i+1<P.Q.length?'next':'done',w); continue; }
        assert.equal(r.kind,'guess'); assert.equal(r.code,o.c,w); assert.ok(!seen.has(o.c),w+': '+o.c+' дважды'); seen.add(o.c); assert.ok(r.step>=1&&r.step<=steps&&B.known(r.topic)&&/^Похоже, .{15,}\.$/.test(r.text)&&r.fix.length>20,w+' '+o.c); assert.ok(!/undefined|\{/.test(r.text+r.fix)); }
      assert.equal(L.answer(dz,t,v,'s1',i,'none').kind,i+1<P.Q.length?'next':'done'); }); assert.equal(L.answer(dz,t,v,'s2',0,P.Q[0].L[0].id),null); assert.equal(L.question(dz,t,v,'s1',P.Q.length),null); }); });

test('вопросы видят не меньше 90 % ошибок каждой задачи по весу; коды — из списка ошибок; общий вариант — только у ошибок одной темы',()=>{ for(const dz of DZ) for(const t in J.SETS[dz].TASKS){ const T=J.SETS[dz].TASKS[t], w=dz+' '+t, s=L.asked(T), sum=L_=>L_.reduce((a,c)=>a+T.errs[c].w,0); for(const c of s) assert.ok(T.errs[c],w+': нет ошибки '+c);
    assert.ok(sum([...s])/sum(Object.keys(T.errs))>=.9,w+': '+sum([...s])/sum(Object.keys(T.errs))); for(const q of T.ask) for(const [c,x] of Object.entries(q.errs)) for(const k of opt(x).same||[]) assert.equal(T.errs[k].topic,T.errs[c].topic,w+' '+c+' и '+k); } });

test('порядок вопросов — порядок построения: вопрос не уходит на шаги раньше уже пройденных',()=>{ for(const dz of DZ) for(const t in J.SETS[dz].TASKS){ const T=J.SETS[dz].TASKS[t]; let p=0; for(const q of T.ask){ const S=Object.keys(q.errs).map(c=>T.errs[c].step); assert.ok(Math.max(...S)>=p,dz+' '+t+': '+q.q); p=Math.max(p,Math.min(...S)); } } });

test('верный вариант не выдаёт себя длиной: самый длинный и самый короткий — не чаще, чем в половине вопросов',()=>{ for(const dz of DZ){ let n=0, hi=0, lo=0; const seen=new Set(); all((d,t,v)=>{ if(d!==dz) return; for(const q of L.plan(dz,t,v,'s').Q){ const k=q.L.map(o=>o.label).sort().join('|'); if(seen.has(k)) continue; seen.add(k); const r=q.L.find(o=>!o.c).label.length, o=q.L.filter(o=>o.c).map(o=>o.label.length); n++; if(o.every(z=>r>z)) hi++; if(o.every(z=>r<z)) lo++; } }); assert.ok(hi<=n/2&&lo<=n/2,dz+': вопросов '+n+', длиннее всех '+hi+', короче всех '+lo); } });

test('место верного варианта зависит от студента',()=>{ const at={}; for(let i=0;i<300;i++){ const k=L.plan('ng1','vys',1,'s'+i).Q[0].L.findIndex(o=>!o.c); at[k]=(at[k]||0)+1; } for(const k of [0,1,2,3]) assert.ok(at[k]>45&&at[k]<110,JSON.stringify(at)); });

test('в конце не обещаем лишнего: «всё верно» — только если вопросы видят каждую ошибку',()=>{ const end=(dz,t,n,hazy)=>{ const P=L.plan(dz,t,n,'s'), i=P.Q.length-1; return L.answer(dz,t,n,'s',i,P.Q[i].L.find(o=>!o.c).id,hazy); };
  let full=0; all((dz,t,n,T)=>{ const r=end(dz,t,n), miss=L.unseen(T,J.SETS[dz].given(n)).length, num=(T.vals||[]).length>0; assert.equal(r.kind,'done'); assert.equal(r.sure,num&&!miss,dz+' '+t); if(r.sure){ full++; assert.match(r.text,/всё сделано верно/); } else { assert.match(r.text,/По твоему рассказу ошибок не видно/); assert.ok(!/верно/.test(r.text)); } const h=end(dz,t,n,true); assert.equal(h.sure,false); assert.ok(!/ошибок не видно|верно/.test(h.text)); if(!num) assert.ok(!/[Вв]пиши/.test(r.text+h.text),'чисел нет — вписывать нечего'); });
  assert.ok(full>0); for(const t of ['a','b','c','d']) assert.equal(end('ng3',t,4).sure,false,'ДЗ 3: часть ошибок вопросами не видна'); });

test('ошибка, которую числом не видно (num:false): судья её пропускает, рассказ — знает',()=>{ const T=J.SETS.ng5.TASKS.pov, v=J.SETS.ng5.given(21), x=T.run(v).m, a=T.ask, n=J.hyps(T,v).length; T.errs.vid={step:5,topic:'prinadl',w:9,num:false,did:'проверка',fix:'проверка'}; T.ask=a.concat({q:'?',right:'да',errs:{vid:'нет'}});
  try{ assert.equal(J.hyps(T,v).length,n); assert.equal(J.judge({dz:'ng5',task:'pov',variant:21,values:x}).kind,'ok'); const P=L.plan('ng5','pov',21,'s'), i=P.Q.length-1; assert.equal(L.answer('ng5','pov',21,'s',i,P.Q[i].L.find(o=>o.c).id).code,'vid'); }finally{ delete T.errs.vid; T.ask=a; } });
