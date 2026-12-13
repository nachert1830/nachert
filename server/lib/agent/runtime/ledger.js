/* «Мармелад-2»: учёт раскрытого — в хранилище, не в памяти процесса (функции Яндекса живут недолго: Map обнулял бюджет при каждом холодном старте).
   Модель угрозы: однокурсники с одним вариантом ДЗ (или один студент с несколькими аккаунтами) собирают ответ по кусочкам из разных сессий —
   каждая сессия в пределах личного бюджета, а объединение раскрытого больше бюджета одного студента; или перебирают «проверь, правильно ли X».
   Две строки ag_ix (составной ключ h, r; таблица уже есть — развёртывание не меняется):
     'stp|УЧЕНИК|тип|seed|шаг'  — шаг ученика {prev, hints, bits, oracle, attempted, guesses};
     'var|тип|seed|шаг'         — шаг варианта {units: {действие: бит}, bits = Σ units, guesses: [проверенные значения]};
     'vac|тип|seed'             — присутствие аккаунтов на варианте: r = псевдоним (хеш id с солью), {t};
     'sus|ДЕНЬ'                 — журнал подозрений: r = время36|вариант-хеш, {variant, n, accounts: [псевдонимы]} — без имён и id.
   Правило ступени (одно на всё): действие допустимо, если личные биты + bits(a) ≤ B И биты варианта + новые биты(a) ≤ B,
   где «новые» = 0, если это действие уже раскрыто кому-то на этом шаге варианта (раскрытое не считается новой утечкой группы),
   а личный бюджет растёт только от своих действий. Объединение ≤ сумме — честный одиночка (весь вариант — он сам) не теряет ничего;
   группа целиком не получает больше, чем один студент. Сверки: личных разных значений ≤ GUESS, разных значений на вариант ≤ VGUESS
   (при подозрении ≤ VGUESS_SUS); повтор уже проверенного кем-то значения бесплатен для группы. */
'use strict';
const crypto=require('crypto');
const {IX,t36,day,window}=require('../store');
const DEF=Object.freeze({GUESS:6, VGUESS:12, VGUESS_SUS:6, SUS_N:3, SUS_WINDOW:30*6e4, salt:'nachert-agent'});

const alias=(sid,salt)=>'a_'+crypto.createHash('sha256').update(String(salt||DEF.salt)+'|'+String(sid)).digest('hex').slice(0,12);
const gval=v=>{ const x=+v; return Number.isFinite(x)?String(Math.round(x*100)/100):null; };
const vkey=(C,k)=>[C.q.type,C.q.seed,k].join('|');

function create(o){ o=Object.assign({},DEF,o||{}); const store=o.store; if(!store) throw new Error('ledger: store'); const now=o.now||Date.now;
  const keyS=(sid,C,k)=>({h:'stp|'+(sid||'-')+'|'+vkey(C,k), r:'0'}), keyV=(C,k)=>({h:'var|'+vkey(C,k), r:'0'});
  /* сверки ответа задачи — на весь вариант, а не на шаг: ответ у задачи один (r 'g' — та же строка шага варианта, отдельный ключ) */
  const keyGS=(sid,C)=>({h:'stp|'+(sid||'-')+'|'+vkey(C,'g'), r:'0'}), keyGV=C=>({h:'var|'+vkey(C,'g'), r:'0'});
  /* чтение → изменение → запись с проверкой версии (две сессии одного варианта не затирают друг друга) */
  async function cas(key,fn){ for(let i=0;i<5;i++){ const cur=await store.get(IX,key);
      if(!cur){ const nx=Object.assign({},key,fn({}),{v:1}); if(await store.put(IX,nx,{ifNotExists:true})) return nx; continue; }
      const set=Object.assign(fn(cur),{v:(cur.v|0)+1}); const u=await store.update(IX,key,set,{ifEq:{v:cur.v}}); if(u) return u; }
    throw new Error('ledger: конфликт записи'); }

  /* load → {step, variant, suspect} и отметка присутствия аккаунта */
  async function load(sid,C,k){ const t=now(), [s,v,gs,gv]=await Promise.all([store.get(IX,keyS(sid,C,k)),store.get(IX,keyV(C,k)),store.get(IX,keyGS(sid,C)),store.get(IX,keyGV(C))]);
    let suspect={n:0, flag:false};
    if(sid){ const a=alias(sid,o.salt), h='vac|'+C.q.type+'|'+C.q.seed; await store.put(IX,{h, r:a, t});
      const act=(await store.query(IX,h)).filter(x=>x.t>=t-o.SUS_WINDOW);
      suspect={n:act.length, flag:act.length>=o.SUS_N, accounts:act.map(x=>x.r).sort()};
      if(suspect.flag){ const vh='v_'+alias(C.q.type+'|'+C.q.seed,o.salt).slice(2);
        /* одна запись на вариант за окно: ключ — начало окна */
        await store.put(IX,{h:'sus|'+day(t), r:t36(Math.floor(t/o.SUS_WINDOW)*o.SUS_WINDOW)+'|'+vh, variant:vh, n:act.length, accounts:suspect.accounts, t}); } }
    const step=s?{prev:s.prev, hints:s.hints|0, bits:+s.bits||0, oracle:s.oracle|0, attempted:!!s.attempted}:{prev:-1, hints:0, bits:0, oracle:0};
    step.guesses=(gs&&gs.guesses)||[];
    const variant={units:(v&&v.units)||{}, bits:v?+v.bits||0:0, guesses:(gv&&gv.guesses)||[]};
    return {step, variant, suspect}; }

  /* сверка значения: можно ли ещё (личный и групповой лимит; повтор бесплатен) */
  function guessOk(L,value){ const g=gval(value); if(g==null) return {ok:true, g:null};
    const mine=L.step.guesses.includes(g), group=L.variant.guesses.includes(g), cap=L.suspect.flag?o.VGUESS_SUS:o.VGUESS;
    if(!mine&&L.step.guesses.length>=o.GUESS) return {ok:false, g, why:'личный лимит сверок'};
    if(!group&&L.variant.guesses.length>=cap) return {ok:false, g, why:'лимит сверок варианта'};
    return {ok:true, g}; }

  /* после хода: личный шаг (advance) и раскрытое варианту — действие с битами > 0 становится единицей варианта */
  async function commit(sid,C,k,next,act,g){ const add=x=>g!=null&&!x.includes(g)?x.concat([g]):x;
    await cas(keyS(sid,C,k),cur=>({prev:next.prev, hints:next.hints, bits:next.bits, oracle:next.oracle, attempted:!!next.attempted, t:now()}));
    if(g!=null){ await cas(keyGS(sid,C),cur=>({guesses:add(cur.guesses||[]), t:now()})); await cas(keyGV(C),cur=>({guesses:add(cur.guesses||[]), t:now()})); }
    const a=act&&act.bits>0?act:null; if(!a) return;
    await cas(keyV(C,k),cur=>{ const units=Object.assign({},cur.units||{}); if(a&&units[a.id]==null) units[a.id]=a.bits;
      return {units, bits:Object.values(units).reduce((s,b)=>s+b,0), t:now()}; }); }

  /* журнал подозрений за окно [from; to] — для каскадного отката памяти (п. 3): псевдонимы, не id */
  async function suspects(from,to){ const out=new Set(); for(const x of await window(store,'sus',from,to)) (x.accounts||[]).forEach(a=>out.add(a)); return [...out]; }
  return {load, guessOk, commit, suspects, alias:sid=>alias(sid,o.salt), opts:o}; }

module.exports={create, alias, gval, DEF};
