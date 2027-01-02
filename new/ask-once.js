/* Согласие на ответы модели Claude (зарубежной) — спрашиваем ОДИН раз, одной карточкой, на весь сайт (luka.js, rk3tutor.js, shtorka.js, mm/).
   Вошедший: ответ помнит сервер (consent.ai / aiAt → publicUser.ai / aiAsked), на другом устройстве второй раз не спросим.
   Гость: localStorage mm_ai = {v:1|0, u:id аккаунта, если ответ уже привязан}. Старый mm_cloud_ok='1' согласием НЕ считается: его ставил сам код
   (при любом вопросе по РК); '0' — отказ. Согласие — только нажатие «Согласен»; отказ — навсегда, передумать можно в профиле кабинета.
   AskOnce.state() → 'yes' | 'no' | null (не спрошен или ещё не знаем); load() — узнать без карточки; ensure(вопрос) — узнать, а не спрошен — показать. */
(function(){
'use strict';
const KEY='mm_ai';
const API=()=>String(self.CLUB_API||'').replace(/\/$/,'');
const tok=()=>{ try{ const v=localStorage.getItem('lk_tok'); try{ return JSON.parse(v)||''; }catch(_){ return v||''; } }catch(e){ return ''; } };
const read=()=>{ try{ const r=JSON.parse(localStorage.getItem(KEY)||'null'); return r&&(r.v===0||r.v===1)?r:null; }catch(e){ return null; } };
const write=(v,u)=>{ try{ localStorage.setItem(KEY,JSON.stringify({v:v?1:0,u:u||''})); }catch(e){} };
const word=v=>v?'yes':'no';
function local(){ const r=read(); if(r) return word(r.v);
  try{ if(localStorage.getItem('mm_cloud_ok')==='0') return 'no'; }catch(e){} return null; }

let SRV=null;   /* вошедший: {t — токен, v: 'yes'|'no'|null, id, guest — токен протух} */
let TEMP=null;  /* отказ, который негде сохранить, — до конца визита */
let LOADING=null, CARD=null;

function req(path,body){ const ctl=typeof AbortController==='function'?new AbortController():null, tm=setTimeout(()=>{ if(ctl) ctl.abort(); },12000);
  const h={authorization:'Bearer '+tok()}; if(body) h['content-type']='application/json';
  return fetch(API()+path,{method:body?'POST':'GET',headers:h,body:body?JSON.stringify(body):undefined,credentials:'omit',cache:'no-store',signal:ctl?ctl.signal:undefined})
    .then(r=>r.json().catch(()=>null).then(j=>({status:r.status,ok:r.ok,j})),()=>({status:0,ok:false,j:null})).then(x=>{ clearTimeout(tm); return x; }); }

function state(){ if(TEMP) return TEMP; const t=tok(); if(!t) return local(); if(!SRV||SRV.t!==t) return null; return SRV.guest?local():SRV.v; }

/* true — знаем, что ответил человек (в том числе «не спрашивали»); false — сервер не отвечает: не спрашиваем и согласием не считаем */
function fetchMe(){ const t=tok();
  if(!t||(SRV&&SRV.t===t)) return Promise.resolve(true);
  if(!API()) return Promise.resolve(false);
  if(LOADING&&LOADING.t===t) return LOADING.p;
  const p=req('/api/me').then(x=>{
    if(x.status===401){ SRV={t,guest:1,v:null}; return true; }
    const u=x.ok&&x.j&&x.j.user; if(!u) return false;
    if(u.aiAsked||u.ai){ SRV={t,id:u.id,v:word(u.ai)}; if(!u.ai) write(0,u.id); return true; }
    /* ответ, который этот человек дал гостем в этом браузере и который ещё ни к кому не привязан, — переносим в аккаунт, а не спрашиваем снова */
    const g=read(); SRV={t,id:u.id,v:null};
    if(!g||g.u) return true;
    return save(!!g.v).then(ok=>{ if(!ok) SRV.v=g.v?null:'no'; return ok||!g.v; }); });
  LOADING={t,p:p.then(ok=>{ LOADING=null; return ok; })}; return LOADING.p; }
function load(){ return fetchMe().then(()=>state()); }

/* сохранить явный ответ; true — записано там, где его будут читать */
function save(yes){ const t=tok();
  if(!t||(SRV&&SRV.t===t&&SRV.guest)){ write(yes,''); if(state()!==word(yes)) TEMP=word(yes); return Promise.resolve(true); }
  return req('/api/me/profile',{ai:!!yes}).then(x=>{ const u=x.ok&&x.j&&x.j.user; if(!u||!!u.ai!==!!yes) return false;
    SRV={t,id:u.id,v:word(yes)}; TEMP=null; write(yes,u.id); return true; }); }

/* мост («запоминать, как я решаю») — строка в той же карточке, только если мост включён и действующего согласия нет */
function bridge(){ const M=window.Marmelad; if(!tok()||!M||!M.cfg||!M.consent) return Promise.resolve(null);
  return Promise.race([
    Promise.resolve(M.cfg()).then(c=>c&&c.bridge===1?M.consent():null).then(c=>c&&typeof c.text==='string'&&c.cur&&!(c.on===true&&c.stale!==true)?{cur:c.cur,text:c.text.slice(0,6000)}:null),
    new Promise(r=>setTimeout(()=>r(null),4000))]).catch(()=>null); }

const CSS='.ao-back{position:fixed;inset:0;z-index:2147483600;display:flex;align-items:flex-end;justify-content:center;background:rgba(8,14,30,.5)}'
 +'.ao{box-sizing:border-box;width:100%;max-width:440px;max-height:100%;overflow:auto;padding:18px 16px calc(16px + env(safe-area-inset-bottom));border-radius:20px 20px 0 0;background:var(--surf,#fff);color:var(--ink,#0e1c33);font:400 15px/1.5 var(--sans,system-ui);text-align:left}'
 +'@media(min-width:700px){.ao-back{align-items:center}.ao{border-radius:20px;padding:20px}}'
 +'.ao h2{margin:0 0 8px;font:700 18px/1.3 var(--sans,system-ui);color:inherit}.ao p{margin:0 0 10px}'
 +'.ao-q{color:var(--mut,#5d6f8a);font-size:13px;overflow-wrap:anywhere}'
 +'.ao-br{display:flex;gap:10px;align-items:flex-start;margin:0 0 4px;font-size:14px;cursor:pointer}.ao-br input{flex:none;width:20px;height:20px;margin:2px 0}'
 +'.ao details{margin:0 0 10px 30px;font-size:13px;color:var(--ink2,#34465f)}.ao summary{min-height:32px;cursor:pointer}'
 +'.ao-btns{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:6px}'
 +'.ao-btns button{min-height:48px;padding:0 10px;border:2px solid var(--acc,#1e6fd9);border-radius:12px;background:transparent;color:inherit;font:700 15px/1.2 var(--sans,system-ui);cursor:pointer}'
 +'.ao-btns button:focus-visible{outline:3px solid var(--acc,#1e6fd9);outline-offset:2px}.ao-btns button:disabled{opacity:.5}'
 +'.ao .ao-err{color:var(--red,#c01d16);margin:10px 0 0}.ao .ao-err:empty{display:none}';
const el=(tag,cls,text)=>{ const e=document.createElement(tag); if(cls) e.className=cls; if(text!=null) e.textContent=text; return e; };

function card(question,br){ return new Promise(done=>{
  if(!document.getElementById('aoCss')){ const s=el('style',null,CSS); s.id='aoCss'; document.head.appendChild(s); }
  const back=el('div','ao-back'), box=el('div','ao'), was=document.activeElement;
  box.setAttribute('role','dialog'); box.setAttribute('aria-modal','true'); box.setAttribute('aria-labelledby','aoT'); box.tabIndex=-1;
  const h=el('h2',null,'Отвечает модель Claude'); h.id='aoT'; box.appendChild(h);
  box.appendChild(el('p',null,'Это зарубежная модель (Anthropic). Ей уходят твой вопрос, последние реплики разговора, условие и шаг задачи и то, что тебе раньше не давалось (шаги и темы), — без имени, почты и группы. Фото листа — только если отправишь его сам. Изменить можно в профиле.'));
  if(question) box.appendChild(el('p','ao-q','Твой вопрос «'+String(question).slice(0,140)+(String(question).length>140?'…':'')+'» отправлю сразу после ответа.'));
  let cb=null;
  if(br){ const l=el('label','ao-br'); cb=el('input'); cb.type='checkbox'; cb.setAttribute('data-ao-bridge',''); l.appendChild(cb);
    l.appendChild(el('span',null,'Ещё: запоминать, как я решаю (время на шаге, нажатия), чтобы подсказки были точнее')); box.appendChild(l);
    const d=el('details'); d.appendChild(el('summary',null,'Подробнее')); d.appendChild(el('div',null,br.text)); box.appendChild(d); }
  const btns=el('div','ao-btns'), yes=el('button',null,'Согласен'), no=el('button',null,'Нет, без неё'), err=el('p','ao-err');
  yes.type=no.type='button'; yes.setAttribute('data-ao','yes'); no.setAttribute('data-ao','no'); err.setAttribute('role','alert');
  btns.appendChild(yes); btns.appendChild(no); box.appendChild(btns); box.appendChild(err); back.appendChild(box); document.body.appendChild(back);
  const end=v=>{ back.remove(); document.removeEventListener('keydown',keys,true); try{ was&&was.focus&&was.focus({preventScroll:true}); }catch(e){} done(v); };
  /* клавиши и касания не должны доходить до окна Мармелада под карточкой (Esc его закрывал бы) */
  const keys=e=>{ if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation(); return; }
    if(e.key!=='Tab') return; const f=[...box.querySelectorAll('input,summary,button')].filter(x=>!x.disabled); if(!f.length) return;
    const i=f.indexOf(document.activeElement), n=e.shiftKey?(i<=0?f.length-1:i-1):(i<0||i===f.length-1?0:i+1); e.preventDefault(); f[n].focus(); };
  document.addEventListener('keydown',keys,true);
  ['click','pointerdown'].forEach(t=>back.addEventListener(t,e=>e.stopPropagation()));
  const answer=ok=>{ yes.disabled=no.disabled=true; err.textContent='';
    const mine=cb&&cb.checked?Promise.resolve(window.Marmelad.agree(br.cur)).then(r=>!!r,()=>false):Promise.resolve(true);
    Promise.all([save(ok),mine]).then(([saved,kept])=>{
      if(saved&&kept) return end(word(ok));
      if(!saved&&ok){ yes.disabled=no.disabled=false; err.textContent='Сервер не сохранил ответ — согласие не записано, вопрос за рубеж не ушёл. Нажми ещё раз или выбери «Нет, без неё».'; return; }
      if(!saved) TEMP='no';
      err.textContent=!saved?'Сервер не сохранил отказ, поэтому в другой раз спрошу снова. Сейчас отвечу без этой модели.':'Ответ записан, а галочку «запоминать, как я решаю» сервер не сохранил.';
      const go=el('button',null,'Понятно'); go.type='button'; go.setAttribute('data-ao','ok'); btns.textContent=''; btns.style.gridTemplateColumns='1fr'; btns.appendChild(go); go.onclick=()=>end(word(ok)); go.focus(); }); };
  yes.onclick=()=>answer(true); no.onclick=()=>answer(false);
  box.focus({preventScroll:true}); }); }

function ensure(question){ if(CARD) return CARD;
  const s=state(); if(s) return Promise.resolve(s);
  if(!API()) return Promise.resolve(null);
  const p=fetchMe().then(ok=>{ const v=state(); if(v||!ok) return v; return bridge().then(br=>card(question,br)); });
  CARD=p.then(v=>{ CARD=null; return v; },()=>{ CARD=null; return null; }); return CARD; }

window.addEventListener('storage',e=>{ if(e.key===KEY||e.key===null){ SRV=null; TEMP=null; } });
window.AskOnce={state,load,ensure,yes:()=>state()==='yes',reset:()=>{ SRV=null; TEMP=null; }};
})();
