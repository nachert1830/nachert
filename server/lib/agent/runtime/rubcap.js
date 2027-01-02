/* Дневной потолок в ₽ на ВСЁ ИИ агента «Мармелад-2» (ход + вопросы + рассказчик + понимальщик + Haiku).
   AGENT_RUB_DAY — потолок ₽ за сутки по Москве на всех (по умолчанию 700; владелец: не больше 1000 ₽ в сутки).
   Счёт — по фактическим ₽ ответов (те же числа, что строка tday.rub в ag_ix): после каждого хода/вопроса charge(rub).
   Уровни: < 80 % — 'normal' (как настроено); от 80 % — 'cheap' (только самые дешёвые модели Яндекса, без Haiku и без лестницы);
   от 100 % — 'off' (без модели: правила и шаблоны) до конца суток по Москве. Сбой хранилища — 'normal' (потолок AGENT_TURNS_ALL остаётся).
   Та же переменная читается лестницей (runtime/chain.js, AGENT_CHAIN) как её бюджет на ходы — там свой счётчик; общий потолок здесь, поверх неё. */
'use strict';
const MSK=3*3600e3, DAYMS=864e5, UNIT=1e4;   /* счётчик — целые десятитысячные ₽ */
const dayMsk=t=>new Date(t+MSK).toISOString().slice(0,10).replace(/-/g,'');
/* конец суток по Москве (мс UTC) */
const endMsk=t=>(Math.floor((t+MSK)/DAYMS)+1)*DAYMS-MSK;

/* create({store, now, cap?, soft?}) → {mode(), charge(rub), spent()} */
function create(o){ o=o||{}; const store=o.store, now=o.now||Date.now;
  const cap=o.cap>0?+o.cap:700, soft=o.soft>0&&o.soft<1?+o.soft:0.8, key=t=>(o.key||'agrubm')+'|'+dayMsk(t);
  let memo={at:-Infinity, v:0};   /* чтение счётчика — не чаще раза в 5 с на процесс (свои траты добавляются сразу) */
  async function spent(){ const t=now(); if(t-memo.at<5e3&&memo.d===dayMsk(t)) return memo.v; let r=null;
    if(store&&typeof store.get==='function'){ try{ r=await store.get('ratelimit',key(t)); }catch(e){ return memo.d===dayMsk(t)?memo.v:0; } }
    memo={at:t, d:dayMsk(t), v:(r&&+r.n||0)/UNIT}; return memo.v; }
  async function mode(){ const s=await spent(); return s>=cap?'off':s>=cap*soft?'cheap':'normal'; }
  async function charge(rub){ rub=+rub; if(!(rub>0)) return; const t=now(); if(memo.d===dayMsk(t)) memo.v+=rub;
    if(!store||typeof store.incr!=='function') return;
    try{ await store.incr('ratelimit',key(t),'n',Math.max(1,Math.round(rub*UNIT)),{exp:endMsk(t)+DAYMS}); }catch(e){} }
  return {mode, charge, spent, cap, soft}; }

/* ₽ ответа: ход рантайма (trace.rub) или вопрос (trace.rub + T4 trace.model.rub + сэндвич trace.sw.rub, включая Haiku) */
function rubOf(tr){ tr=tr||{}; return (+tr.rub||0)+(tr.model&&+tr.model.rub||0)+(tr.sw&&+tr.sw.rub||0)+(tr.mind&&+tr.mind.rub||0)+(tr.lead&&+tr.lead.rub||0); }

/* единое значение AGENT_RUB_DAY по умолчанию — для потолка (route.js) и бюджета лестницы (chain.js); прод задаёт своё в club.yml */
const RUB_DAY_DEF=700;

module.exports={create, rubOf, dayMsk, endMsk, RUB_DAY_DEF};
