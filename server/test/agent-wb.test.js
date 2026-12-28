/* Паспорт задач тетради wng68–89 (live/wb.js): вопрос о шаге — форма линии, размер, способ, точки, посредник, видимость, проверка.
   data/agent-wb.json: set — [задача, шаг с 1, реплика, что обязано быть, чего быть не должно, класс, hold], половина hold написана до работы и отложена;
   traps — поддакивание, рассказ о своём действии, «что такое …», просьба готового, не по предмету, другой шаг. Замер по всему пути (API), моделей нет. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers'), RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const W=require('../lib/agent/ask/live/wb'), S=require('../lib/agent/sites'), PK=require('../lib/tutor/pack'), L=require('../lib/agent/runtime/ladder'), D=require('./data/agent-wb.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0', RK3_MEMBER:'all'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
const norm=s=>String(s).toLowerCase().replace(/ё/g,'е'), plain=s=>String(s||'').replace(/<[^>]+>/g,'');
const P=PK.pack('wb-ng');

let once=null; const run=()=>once||(once=(async()=>{ const app=club({cfg:{openSignup:true, agent:FL, rk3Open:true}, agentModels:{reader:off, planner:off, mk:()=>off}}); let u=0; const out=[];
  for(const [t,k,q,need,bad,cls,hold] of D.set){ const who='z'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(9e6+u),first_name:'Студент'},{who});
    const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t,seed:1}, k:k-1, mode:'ask', text:q},{as:who}), a=String(r.data.text||''), lie=!!bad&&new RegExp(bad,'i').test(norm(a));
    out.push({t,k,q,a,cls,hold,lie, ok:!lie&&new RegExp(need,'i').test(norm(a))}); }
  return out; })());
const show=x=>x.t+' ш'+x.k+' '+x.q+' → '+x.a.slice(0,120);

test('набор: 220 вопросов, по 10 на задачу, половина отложена; 60 ловушек',()=>{ assert.equal(D.set.length,220); assert.equal(D.set.filter(x=>x[6]).length,110); assert.equal(D.traps.length,60);
  for(let n=68;n<=89;n++) assert.equal(D.set.filter(x=>x[0]==='wng'+n).length,10,'wng'+n); });
test('рабочая половина: не меньше 97 %, уверенно неверных нет',async()=>{ const r=(await run()).filter(x=>!x.hold), bad=r.filter(x=>!x.ok).map(show);
  assert.ok(bad.length<=3,bad.join('\n')); assert.deepEqual(r.filter(x=>x.lie).map(show),[]); });
test('отложенная половина: не меньше 90 %, уверенно неверных нет',async()=>{ const r=(await run()).filter(x=>x.hold); assert.ok(r.filter(x=>x.ok).length>=Math.ceil(r.length*0.9),r.filter(x=>!x.ok).map(show).join('\n')); assert.deepEqual(r.filter(x=>x.lie).map(show),[]); });
test('ловушки: слой тетради молчит',()=>{ assert.deepEqual(D.traps.filter(x=>W.match(x[2],S.taskOf({id:x[0]}),x[1]-1)).map(x=>x.join(' ')),[]); });
test('паспорт: все задачи и шаги, пункты а/б/в/г совпадают с шагами пакета',()=>{ assert.deepEqual(Object.keys(W.DATA).sort(),Object.keys(P.variants).sort());
  for(const [n,T] of Object.entries(W.DATA)){ const steps=P.variants[n].steps; assert.equal(T.s.length,steps.length,'wng'+n);
    steps.forEach((st,k)=>{ const x=W.part(T,k); assert.equal(x.l, st.part?String(st.part)[0]:null, 'wng'+n+' ш'+(k+1)); }); } });
test('паспорт: буквы и плоскости из ответов есть в условии или шагах; ответ проходит стража ответа задачи',()=>{ const bad=[];
  const tok=x=>(x.replace(/[′″‴'"]/g,'').replace(/[₀-₉]/g,c=>'₀₁₂₃₄₅₆₇₈₉'.indexOf(c)).match(/(?<![A-Za-z])[A-Z](?![a-z])[0-9]?|π[0-9]/g)||[]);
  for(const [n,T] of Object.entries(W.DATA)){ const v=P.variants[n], C=S.taskOf({id:'wng'+n});
    const all=plain([v.task,v.note,(v.parts||[]).map(p=>p.q+' '+p.answer).join(' '),v.answer].join(' '))+' '+v.steps.map(s=>plain([s.title,s.idea,s.short,s.more,(s.points||[]).map(p=>p.n).join(' ')].join(' '))).join(' ');
    const known=new Set(tok(all).flatMap(x=>[x,x[0]]));
    [T.g,...T.s].forEach((list,i)=>{ const k=i?i-1:0; for(const e of list){ const s=e[e[0]==='f'||e[0]==='v'?3:2], at='wng'+n+' ш'+i+' '+s;
      assert.ok(typeof s==='string'&&s.length>=10&&s.length<=330,at); assert.ok(e[1]===''||new RegExp(e[1]),at);
      for(const t of tok(s)) if(!known.has(t)&&!known.has(t[0])) bad.push(at+' — нет '+t);
      const said=/^[а-я]/.test(s)?s[0].toUpperCase()+s.slice(1):s, g=L.guard(said,Object.assign({},L.permit(C,k,0,{mode:'try'}),{hidden:[]}),{});
      if(g.text.replace(/\s+/g,' ').trim()!==said) bad.push(at+' — режет страж'); } }); }
  assert.deepEqual(bad,[]); });
test('паспорт: форма линии не противоречит тексту шагов своего пункта',()=>{ const WORD={L:/прям|отрезк|отрезок|хорд|диаметр|∥|⟂|горизонтал|фронтал|след|образующ|ребр|радиус/i, C:/окружност|круг|дуг|параллел|меридиан/i, E:/эллипс/i, K:/крив|плавн|лекал|по точкам|спирал|эллипс|синусоид|гипербол|парабол/i, H:/гипербол/i, P:/парабол/i, S:/спирал/i}, bad=[];
  for(const [n,T] of Object.entries(W.DATA)){ const v=P.variants[n];
    T.s.forEach((list,k)=>{ const x=W.part(T,k), text=v.steps.slice(x.from,x.to+1).map(s=>plain([s.title,s.idea,s.short,s.more].join(' '))).join(' ')+' '+plain(v.task);
      for(const e of list){ if(e[0]!=='f') continue; for(const code of new Set(e[2].split(';').flatMap(p=>p.split('=')[1].split(',')))) if(!WORD[code].test(text)) bad.push('wng'+n+' ш'+(k+1)+' '+code+' '+e[3].slice(0,60)); } }); }
  assert.deepEqual(bad,[]); });
