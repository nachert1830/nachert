/* Модель ученика, слой 0 — журнал событий с двойным временем (по образцу Zep/Graphiti).
   Событие: {sid, ref, kc[], kind, ok, err, assist 0..3, t, check_id, prov, sp?, claim?, conf? 1..3 — уверенность до проверки}.
     kind   — attempt | hint | view | predict | explain | finderr;
     ok/err — исход (верно; id ошибки, если ядро её узнало) — ФАКТ ОСВОЕНИЯ, пишется только с prov 'kernel' и check_id;
     assist — глубина помощи до попытки: 0 нет, 1 idea, 2 short, 3 full (как policy.js → DEPTHS);
     prov   — kernel (проверка ядром на сервере) | browser-kernel (проверка тем же ядром, но в браузере: клиент может подделать —
              модель ученика учит с весом BK < 1, награда политики его не считает) | self (самоотчёт; исход — только в claim) | model |
              challenge (сдача узла экстерном, coach/nav.js: проверено ядром, без подсказок — модель ученика учится как на kernel,
              но в честную награду политики не идёт: это не результат приёма агента);
     sp     — 1, если шаг пространственный (обновляет θ_spatial);
     rc     — 1, ответ «По памяти» (ui/recall.js): модель ученика учится (θ_spatial), но в честную награду политики он не идёт —
              иначе политика, чаще дающая лёгкие вопросы по памяти, сама себе набирала бы исходы.
   Двойное время: valid_from — когда произошло (t), recorded_at — когда узнали, invalidated_at — когда закрыто.
   Ничего не перезаписывается: устаревший факт закрывается (invalidate), запись остаётся.
   Хранилище — интерфейс server/lib/store (put / update / query); таблица ag_ev, ключ id, для query — h = sid, r = время#случайное.
   В YDB таблицу ag_ev заводить с составным ключом (h, r) — при подключении к живому коду. */
'use strict';
const crypto=require('crypto');

const KINDS=['attempt','hint','view','predict','explain','finderr'];
const OUTCOME=['attempt','predict','explain','finderr'];   /* виды, у которых бывает исход */
const PROV=['kernel','browser-kernel','self','model','challenge'];
const CHECKED=['kernel','browser-kernel','challenge'];   /* у кого бывает исход ok/err */
const TABLE='ag_ev';
const ID=/^[A-Za-z0-9_.:\/#@-]{1,120}$/;

const fin=v=>typeof v==='number'&&isFinite(v);

/* проверить и привести событие; qmatrix(ref) → [kc] даёт KC, если их нет во входе. Ошибка — исключение с кодом */
function validate(x,qmatrix){
  const bad=(code,msg)=>{ const e=new Error(msg||code); e.code=code; throw e; };
  if(!x||typeof x!=='object') bad('shape','событие — объект');
  const sid=String(x.sid==null?'':x.sid), ref=String(x.ref==null?'':x.ref);
  if(!ID.test(sid)) bad('sid','sid'); if(!ID.test(ref)) bad('ref','ref');
  if(KINDS.indexOf(x.kind)<0) bad('kind','kind: '+x.kind);
  const prov=x.prov==null?'kernel':x.prov; if(PROV.indexOf(prov)<0) bad('prov','prov: '+x.prov);
  if(!fin(x.t)||x.t<0) bad('t','t — время в мс');
  const assist=x.assist==null?0:x.assist; if(!Number.isInteger(assist)||assist<0||assist>3) bad('assist','assist 0..3');
  let kc=Array.isArray(x.kc)?x.kc:(qmatrix?qmatrix(ref)||[]:[]);
  kc=[...new Set(kc.map(String))]; kc.forEach(k=>{ if(!ID.test(k)) bad('kc','kc: '+k); });
  const hasOk=x.ok!=null, hasErr=x.err!=null;
  /* защита от отравления памяти: исход пишет только ядро, с id проверки */
  if((hasOk||hasErr)&&CHECKED.indexOf(prov)<0) bad('prov_outcome','исход (ok/err) — только с prov kernel | browser-kernel | challenge; самоотчёт — в claim');
  if((hasOk||hasErr)&&OUTCOME.indexOf(x.kind)<0) bad('kind_outcome','у '+x.kind+' нет исхода');
  if(CHECKED.indexOf(prov)>=0&&(hasOk||hasErr)&&!ID.test(String(x.check_id==null?'':x.check_id))) bad('check_id','исход ядра без check_id');
  if(hasErr&&!ID.test(String(x.err))) bad('err','err');
  const o={sid,ref,kc,kind:x.kind,assist,t:x.t,prov};
  if(hasOk) o.ok=x.ok?1:0; if(hasErr){ o.err=String(x.err); if(!hasOk) o.ok=0; }
  if(x.check_id!=null) o.check_id=String(x.check_id);
  if(x.sp) o.sp=1;
  if(x.rc) o.rc=1;
  /* экстернат: подсказка во время сдачи невозможна — исход с помощью под prov challenge не принимается */
  if(prov==='challenge'&&assist) bad('challenge_assist','экстернат — без подсказок');
  if(x.claim!=null) o.claim=x.claim?1:0;
  /* уверенность студента до проверки (1 гадаю, 2 думаю, 3 уверен) — самоотчёт: освоение не двигает, нужна для гиперкоррекции (coach) */
  if(x.conf!=null){ if(!Number.isInteger(x.conf)||x.conf<1||x.conf>3) bad('conf','conf 1..3'); if(OUTCOME.indexOf(x.kind)<0) bad('conf','conf — только у попытки'); o.conf=x.conf; }
  return o; }

/* исход, на котором модель ученика учится: проверен ядром (на сервере или в браузере — у браузерного вес ниже, model.js → BK) */
const measured=e=>CHECKED.indexOf(e.prov)>=0&&e.ok!=null&&OUTCOME.indexOf(e.kind)>=0;
/* исход для награды политики: только серверное ядро — браузерную проверку клиент может подделать, а награда учит политику для всех */
const measuredServer=e=>e.prov==='kernel'&&e.ok!=null&&OUTCOME.indexOf(e.kind)>=0&&!e.rc;
/* уверенная ошибка (гиперкоррекция): студент был уверен (conf 3), ядро сказало «неверно» и узнало ошибку (err — мутант misc) */
const confidentError=e=>measured(e)&&e.ok===0&&e.conf===3&&!!e.err;

/* журнал поверх store. now() — мс */
function journal(store,now){
  now=now||Date.now;
  async function record(x,opt){ opt=opt||{};
    const e=validate(x,opt.qmatrix), at=now();
    /* recorded_at из прошлого — только для переноса истории (миграция); из будущего — нельзя */
    const rec=opt.recorded_at!=null?Math.min(+opt.recorded_at,at):at;
    if(!fin(rec)) { const err=new Error('recorded_at'); err.code='recorded_at'; throw err; }
    const r=new Date(e.t).toISOString()+'#'+crypto.randomBytes(4).toString('hex');
    const item=Object.assign({id:e.sid+'|'+r,h:e.sid,r},e,{valid_from:e.t,recorded_at:rec,invalidated_at:null});
    await store.put(TABLE,item); return item; }
  /* закрыть факт (ошибочная проверка, отозванная запись); вернёт null, если уже закрыт или нет такого */
  async function invalidate(id,why){ const s=String(id), i=s.lastIndexOf('|'); if(i<1) return null;
    return store.update(TABLE,{h:s.slice(0,i),r:s.slice(i+1)},{invalidated_at:now(),invalid_why:why==null?null:String(why).slice(0,200)},{ifEq:{invalidated_at:null}}); }
  /* все записи студента (и закрытые) по valid_from */
  async function list(sid,opt){ return store.query(TABLE,String(sid),opt&&opt.after!=null?{after:opt.after}:undefined); }   /* opt.after — хвост после снимка (snap.afterOf) */
  return {record,invalidate,list}; }

/* что мы знали на момент: произошло к tValid, узнали к tRec, не закрыто к tRec */
function knownAt(items,tValid,tRec){
  return items.filter(e=>e.valid_from<=tValid&&e.recorded_at<=tRec&&!(e.invalidated_at!=null&&e.invalidated_at<=tRec)); }

module.exports={KINDS,OUTCOME,PROV,CHECKED,TABLE,validate,measured,measuredServer,confidentError,journal,knownAt};
