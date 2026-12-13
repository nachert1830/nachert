/* Сэндвич (S1): вопрос «как построить X и почему» — ВХОД → СЕРЕДИНА → текст из разрешённых фактов. Флаг AGENT_ASK_SW (вдобавок к AGENT_ASK; по
   умолчанию выкл. — модуль не грузится, ответы прежние): '1' — ВХОД правилами + M1 (без модели); 'model' — понимальщик на модели рантайма, при
   ошибке / таймауте / анкете не по схеме — правила.
     ① ВХОД (sw/model.js | sw/rules.js) → анкета (sw/form.js): части вопроса, объекты (ключи подписей из закрытого списка, слова словаря, «эта»), намерение.
     ② СЕРЕДИНА (sw/middle.js): объект → шаг задачи (данные ядра), ступень по политике и модели ученика, факты; неясно — уточнение с кнопками шагов.
     ③ ВЫХОД — пока шаблон (sw/say.js); интерфейс рассказчика: narrator(facts) → текст, тот же guard.
   Анкета без intent build (answer → отказ, off → «не по курсу»; other → прежний путь T3). Текст студента дальше ВХОДА не идёт и не хранится. */
'use strict';
const F=require('./form'), O=require('./objects'), M=require('./middle'), S=require('./say'), R=require('./rules');

/* create({mode: 'rules'|'model', models, timeout, narrator?}) */
function create(o){ o=o||{}; const mdl=o.mode==='model'&&o.models?require('./model').create({models:o.models, timeout:o.timeout}):null;
  /* understand(text, {C, k, sel}) → {form, src, why?} */
  async function understand(text,ctx){ let why=null;
    if(mdl){ try{ const r=await mdl.understand(text,ctx); return {form:r.form, src:'model', rub:r.rub}; }catch(e){ why=String(e&&e.message||e).slice(0,60); } }
    return {form:R.understand(text,ctx), src:'rules', why}; }
  /* выбор кнопкой уточнения: {step, parts} → анкета без текста */
  function picked(pick,C){ const n=C.q.steps.length; if(!pick||typeof pick!=='object'||!Number.isInteger(pick.step)||pick.step<0||pick.step>=n) return null;
    const parts=Array.isArray(pick.parts)?pick.parts.filter((p,i,a)=>F.PARTS.indexOf(p)>=0&&a.indexOf(p)===i).slice(0,3):[];
    return {v:1, intent:'build', parts:parts.length?parts:['how'], objs:[], step:pick.step, conf:1, src:'pick'}; }
  /* answer({C, k, mode, form, sel, cx: {prev, p, attempted}}) → {res, facts, text, leaks, src} */
  async function answer(a){ const C=a.C, k=a.k|0, mode=a.mode==='watch'?'watch':'try';
    const sel=typeof a.sel==='string'&&O.index(C).items.some(x=>x.l===a.sel&&x.step<=k)?a.sel:null;   /* выделить можно только то, что на чертеже */
    const res=M.resolve(a.form,C,k,sel); if(res.do==='pass') return {res};
    const f=M.facts(C,k,res,Object.assign({mode},a.cx||{}));
    let text=S.template(f), src='tpl';
    if(o.narrator&&f.do==='build'){ try{ const t=String(await o.narrator(f)||'').trim(); if(t){ const g=M.guard(t,C,k,f,mode); if(g.text&&!g.leaks.length){ text=g.text; src='narrator'; } } }catch(e){} }
    const g=M.guard(text,C,k,f,mode);
    return {res, facts:f, text:g.text||S.T.clarify, leaks:g.leaks, src, sel}; }
  return {understand, picked, answer, mode:mdl?'model':'rules'}; }

module.exports={create, F, O, M, S};
