/* Сэндвич (S4), ④ память диалога — флаг AGENT_ASK_MEMO (вдобавок к AGENT_ASK_SW; по умолчанию выкл.: модуль не грузится, ответы как в S3).
   Каждый вопрос раньше понимался сам по себе. Теперь у ВХОДА есть короткий контекст прошлого хода — ТОЛЬКО структура (CaMeL, приватность):
     {tk: тип|seed задачи, k, j: шаг ответа | null, parts: части вопроса, sh: поля шага, которые попали в ответ, objs: [{l: ключ подписи, kind}], tm: [id TERMS],
      rung: ступень шага j, do, n: сколько «не понял» подряд, t} — ни текста студента, ни текста ответа.
   Хранится в ag_ix: h = 'dlg|' + псевдоним ученика (тот же, что у runtime/ledger.js), r = '0'; живёт TTL (15 мин) — старше или другая задача /
   другой шаг студента — как будто памяти нет. /api/agent/forget удаляет строку (privacy/index.js: адресно 'dlg|псевдоним' и полным проходом).
   apply(form, mem, text, {C, k, sel}) → {form, memo} — переписывает анкету (sw/form.js) по прошлому ходу; решения — правила, не модель:
     ① «а почему? / а как? / а как проверить? / а зачем? / а где ошибаются?» без своего объекта и шага → часть про шаг прошлого хода (не про шаг k).
        Слово словаря или ключевые слова, которые явно про другой шаг («а нормаль как?») — смена темы: анкета как есть.
     ② «не понял / ещё раз / проще / по-другому» → тот же шаг другими словами: поля, которых в прошлом ответе не было (goal → why → chk → err),
        ступень НЕ растёт (memo.again: ledger не двигается). Второе подряд — предложить кнопку подсказки по лестнице (memo.offer): ступень
        открывает только политика (кнопка → рантайм), не текст.
     ③ «а эта? / а вот эта точка?» без выделения → объект прошлого хода, если он однозначен (все подписи прошлого хода — на одном шаге, вид
        объекта не противоречит); иначе — уточнение с кнопками, как в S3. С выделением — выделение (S3), части — из прошлого хода.
     Вопрос без своих частей («а эта?») — части прошлого хода. Памяти нет (TTL, первый ход, прошлый ход без шага): голое «а почему?» / «а как
     проверить?» — про текущий шаг k; «не понял» — путь S3. Просьба ответа, «не по курсу», понятие, вопрос со своей подписью — как в S3. */
'use strict';
const F=require('./form'), O=require('./objects'), M=require('./middle'), R=require('./rules');

const TTL=15*6e4;
/* «не понял / ещё раз / проще» (без своего объекта) */
const RX_AGAIN=/(^|[^а-я])(не\s*(понял\S*|понимаю|понятно|ясно|доходит|дошло|въехал\S*|вкурил\S*|догоняю)|непонятн\S*|неясн\S*|ещ[её]\s+раз|проще|по-?другому|другими\s+словами|повтори\S*|поподробнее|подробнее|ниче\S*\s+не\s+понял|нифига|ничего\s+не\s+ясно)(?![а-я])/;
/* продолжение: короткое, начинается с «а / и / ну / ок / ага / так / чё» или без своих слов, кроме вопросительных */
const RX_CONT=/^\s*(а|и|ну|ок|окей|ага|так|хорошо|ладно|понял|ясно|ч[её]|чо|блин|бля)(?![а-я])/;
const low=s=>String(s||'').toLowerCase().replace(/ё/g,'е');
const ALT=['goal','why','chk','err'];
const FILL=/(^|[^а-я])(а|и|ну|ок|окей|ага|так|тут|здесь|там|это|эта|этот|эту|она|он|оно|они|их|ее|его|же|то|ли|вообще|именно|тогда|вс[её]|ещ[её]|опять|снова|тоже|пожалуйста|плиз|блин|бля|ч[её]|чо|что|мне|я|ты|можно|можешь|объясни|скажи|расскажи|хорошо|ладно|понял|ясно|вот|все|равно|сейчас|теперь|уже|так|давай|надо|нужно|правильно|точка|линия|прямая|она|ничего|ниче|нифига|ни|в|на|по|с|у|к|о|ну|да|нет|не)(?![а-я])/g;
/* реплика — только вопросительные слова, «не понял» и связки (без своего содержания) */
function bare(t){ let s=' '+t+' '; [R.RX_WHY,R.RX_HOW,R.RX_CHK,R.RX_ERR,R.RX_GOAL,RX_AGAIN].forEach(re=>{ s=s.replace(new RegExp(re.source,'g'),' '); });
  s=s.replace(FILL,' ').replace(FILL,' '); return s.replace(/[^а-яa-z0-9]+/g,' ').trim().split(' ').filter(w=>w.length>=3).length===0; }

/* живая речь (ask/live): что было в прошлом ответе — вид, часть, шаг, подпись, понятия, способы объяснения; только коды и подпись объекта */
const LV_A=['step','re','next','where','value','check','need','give','off','concept','ack','old'], LV_W=['simple','life','order','trap','brief','more'];
function lvOf(x){ return {a:LV_A.indexOf(x.a)>=0?x.a:'old', p:F.PARTS.indexOf(x.p)>=0||x.p==='any'?x.p:null, j:Number.isInteger(x.j)&&x.j>=0&&x.j<60?x.j:null, l:/^[A-Za-zΣΓℓ0-9₀-₉′″‴]{1,8}$/.test(String(x.l||''))?String(x.l):null,
  c:(Array.isArray(x.c)?x.c:[]).filter(c=>/^[a-z]+:[a-z0-9-]{1,60}$/.test(c)).slice(0,2), w:(Array.isArray(x.w)?x.w:[]).filter(w=>LV_W.indexOf(w)>=0).slice(-5)}; }

/* create({store, ledger, now}) → {get(sid, C, k), put(sid, C, k, rec), drop(sid)} */
function create(o){ o=o||{}; const store=o.store, now=o.now||Date.now, ledger=o.ledger, IX=require('../../store').IX;
  const key=sid=>({h:'dlg|'+ledger.alias(sid), r:'0'});
  async function get(sid,C,k){ if(!sid||!store) return null; let x=null; try{ x=await store.get(IX,key(sid)); }catch(e){ return null; }
    if(!x||!(x.t>=now()-TTL)||x.tk!==C.q.type+'|'+C.q.seed||(x.k|0)!==(k|0)) return null;
    return {j:Number.isInteger(x.j)?x.j:null, parts:Array.isArray(x.parts)?x.parts:[], sh:Array.isArray(x.sh)?x.sh:[], objs:Array.isArray(x.objs)?x.objs:[], tm:Array.isArray(x.tm)?x.tm:[], rung:x.rung|0, do:x.do||null, n:x.n|0, t:x.t, lv:x.lv&&typeof x.lv==='object'?x.lv:null}; }
  /* rec — только структура: числа, id частей и подписи из закрытого списка задачи */
  async function put(sid,C,k,rec){ if(!sid||!store) return; const keys=O.index(C).keys;
    const row=Object.assign(key(sid),{tk:C.q.type+'|'+C.q.seed, k:k|0, j:Number.isInteger(rec.j)?rec.j:null,
      parts:(rec.parts||[]).filter(p=>F.PARTS.indexOf(p)>=0).slice(0,4), sh:(rec.sh||[]).filter(p=>F.PARTS.indexOf(p)>=0).slice(0,6),
      objs:(rec.objs||[]).filter(b=>b&&keys.indexOf(b.l)>=0).slice(0,4).map(b=>({l:b.l, kind:F.KINDS.indexOf(b.kind)>=0?b.kind:'any'})),
      tm:(rec.tm||[]).filter(id=>F.TERM_IDS.indexOf(id)>=0).slice(0,4),
      rung:Math.max(0,Math.min(3,rec.rung|0)), do:String(rec.do||'').slice(0,10), n:Math.max(0,Math.min(9,rec.n|0)), t:now()}, rec.lv?{lv:lvOf(rec.lv)}:{});
    try{ await store.put(IX,row); }catch(e){} }
  async function drop(sid){ if(!sid||!store) return; try{ await store.del(IX,key(sid)); }catch(e){} }
  return {get, put, drop, key}; }

/* части вопроса по словам (для анкет без частей: intent other у «а почему?»): по порядку; «как проверить» — chk, не how; «зачем … шаг» — goal */
function partsOf(t){ const P=[], at=re=>{ const x=re.exec(t); return x?x.index:-1; };
  const g=at(R.RX_GOAL), e=at(R.RX_ERR), c=at(R.RX_CHK), w=at(R.RX_WHY), h=at(R.RX_HOW);
  if(g>=0) P.push([g,'goal']); if(e>=0) P.push([e,'err']); if(c>=0) P.push([c,'chk']);
  if(w>=0&&!(g>=0&&Math.abs(w-g)<3)) P.push([w,'why']);
  if(h>=0&&c<0) P.push([h,'how']);
  return [...new Set(P.sort((a,b)=>a[0]-b[0]).map(x=>x[1]))].slice(0,3); }

/* однозначен ли объект прошлого хода для «а эта …» вида kind: все подписи прошлого хода — на шаге j, вид не противоречит */
function oneObj(mem,C,kind){ if(mem.j==null) return false; if(!mem.objs.length) return true;
  const on=mem.objs.every(b=>{ const r=O.stepsOf(C,b.l,null); return r.known&&(r.steps.indexOf(mem.j)>=0||r.given); });
  const kd=kind==='any'||kind==='plane'||mem.objs.some(b=>b.kind===kind||b.kind==='any');
  return on&&kd; }

/* apply(form, mem|null, text, {C, k, sel}) → {form, memo: {use, again?, offer?, why}} */
function apply(f,mem,text,ctx){ const C=ctx.C, k=ctx.k|0, t=low(text), none={form:f, memo:{use:false}};
  if(!f||['answer','concept'].indexOf(f.intent)>=0) return none;
  /* «не по курсу» по M1 — только если, кроме вопросительных слов и связок, в реплике ничего нет («не дошло», «почему?») */
  if(f.intent==='off'&&!bare(t)) return none;
  const lab=f.objs.filter(b=>b.l&&!b.arg&&!b.term), deix=f.objs.find(b=>b.deix&&!b.l), terms=f.objs.filter(b=>b.term);
  const P=partsOf(t), own=P.length>0, fp=f.parts.length?f.parts:P;
  const mk=(x,memo)=>{ const v=F.validate(Object.assign({v:1, intent:'build', parts:['how'], objs:[], step:null, conf:0.8, src:f.src, kw:[], cpt:null},x),{keys:O.index(C).keys, steps:C.q.steps.length});
    return v.ok?{form:v.value, memo}:none; };
  const words=t.replace(/[^а-яa-z0-9]+/g,' ').trim().split(' ').filter(Boolean).length;
  /* ② «не понял / ещё раз / проще» — без своей подписи и шага */
  if(RX_AGAIN.test(t)&&!lab.length&&!deix&&f.step==null&&words<=8){
    if(!mem||mem.j==null) return none;
    if(mem.n>=1) return mk({parts:mem.parts.length?mem.parts.slice(0,3):['goal'], step:mem.j},{use:true, again:true, offer:true, why:'второе «не понял» — подсказка по лестнице'});
    const sh=mem.sh.map(p=>p==='what'?'goal':p), alt=ALT.filter(p=>sh.indexOf(p)<0);
    return mk({parts:(alt.length?alt:ALT).slice(0,2), step:mem.j},{use:true, again:true, why:'тот же шаг другими словами'}); }
  /* своя подпись или названный шаг — вопрос сам по себе (смена темы); части — свои */
  if(lab.length||f.step!=null&&!deix) return none;
  const parts=own?fp:mem&&mem.parts.length?mem.parts.filter(p=>p!=='concept').slice(0,3):fp;
  /* ③ «а эта …» без выделения → объект прошлого хода, если однозначен; с выделением — выделение (S3), части прошлого хода */
  if(deix){ if(ctx.sel) return mem?mk(Object.assign({},f,{parts:parts.length?parts:['how']}),{use:true, why:'выделение; части прошлого хода'}):none;
    if(mem&&oneObj(mem,C,deix.kind)) return mk({parts:parts.length?parts:['how'], step:mem.j},{use:true, why:'«эта» — объект прошлого хода'});
    return none; }
  /* ① часть без своего объекта: «а почему?», «а как проверить?», «а как их построить» */
  if(!own||fp.indexOf('concept')>=0) return none;
  const cont=RX_CONT.test(t)||words<=4;
  if(mem&&mem.j!=null){
    /* слово словаря не про шаг прошлого хода, или ключевые слова явно про другой шаг — смена темы */
    if(terms.some(b=>(mem.tm||[]).indexOf(b.term)<0&&M.termSteps(C,b.term).top.indexOf(mem.j)<0)) return none;
    const kw=f.kw||[], lx=kw.length?M.lexSteps(C,kw):null;
    if(lx&&lx.top.length===1&&lx.top[0]!==mem.j&&lx.score>=3&&lx.score>=1.5*lx.second&&!(lx.sc[mem.j]>0)) return none;
    if(!cont&&(terms.length||kw.length)) return none;
    return mk({parts:fp, step:mem.j, kw:f.kw||[]},{use:true, why:'часть про шаг прошлого хода'}); }
  /* памяти нет: голое «а почему?» / «а как проверить?» — про текущий шаг; «где ошибка» без памяти — как в S3 (просим попытку, не выдумываем) */
  if(!terms.length&&!(f.kw||[]).length&&cont&&fp.every(p=>['why','chk','goal','how'].indexOf(p)>=0)) return mk({parts:fp, step:k},{use:true, why:'без памяти — текущий шаг'});
  return none; }

module.exports={create, apply, partsOf, TTL, RX_AGAIN};
