/* ═══════════ Голос Мармелада (копия /new/) ═══════════
   • Говорит: ответы облачка читаются вслух (speechSynthesis, русский голос устройства; работает без сети). Включается кнопкой 🔊
     в шапке облачка; выбор помнится (localStorage mm_voice). По умолчанию выключено — на паре звук не нужен.
   • Слушает: кнопка 🎤 в поле вопроса и в ответе на защиту — распознавание речи браузера (SpeechRecognition; в Chrome и на Android
     идёт через сервер браузера — нужен интернет). Нет поддержки — кнопки нет.
   Защита голосом — проверка себя вслух (retrieval practice): ответил словами — потом сверил с ответом методики.
   API: VOICE.on() · VOICE.set(true|false) · VOICE.speak(текст|html) · VOICE.stop() · VOICE.canListen · VOICE.mic(form) — кнопка 🎤 в форме
        VOICE.toggleHTML() — кнопка 🔊 для шапки облачка · VOICE.bind(root) — повесить обработчики на кнопки 🔊 внутри root */
(function(){
'use strict';
const SS=window.speechSynthesis, SR=window.SpeechRecognition||window.webkitSpeechRecognition;
const plain=h=>String(h||'').replace(/<br\s*\/?>/gi,'. ').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'и').replace(/\s+/g,' ').trim();
/* чтение чертёжных обозначений: K₁ → «K один», A″ → «A два штриха», π₂ → «пи два», ⟂ → «перпендикулярно» */
const SUB={'₀':'ноль','₁':'один','₂':'два','₃':'три','₄':'четыре','₅':'пять','₆':'шесть','₇':'семь','₈':'восемь','₉':'девять'};
const say=t=>plain(t).replace(/π/g,'пи ').replace(/[₀-₉]/g,c=>' '+SUB[c]).replace(/″/g,' два штриха').replace(/′/g,' штрих').replace(/‴/g,' три штриха')
  .replace(/⟂/g,' перпендикулярно ').replace(/∥/g,' параллельно ').replace(/Ø/g,'диаметр ').replace(/[✓→←•·]/g,' ').replace(/\s+/g,' ').trim();
const LS={get(k,d){ try{ const v=localStorage.getItem(k); return v==null?d:v; }catch(e){ return d; } },set(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }};
let VOICE_RU=null;
/* голос приятнее (30.11): сначала улучшенные и нейронные русские голоса устройства, потом обычные */
const pick=()=>{ if(!SS) return null; const L=(SS.getVoices()||[]).filter(v=>/^ru/i.test(v.lang));
  const rank=v=>(/premium|enhanced|улучш|natural|neural|wavenet/i.test(v.name)?0:/milena|alena|google|yandex|алёна|алена|милена/i.test(v.name)?1:/female|anna|irina|elena|dariya|svetlana/i.test(v.name)?2:3)+(v.localService?0:.5);
  return VOICE_RU=L.sort((a,b)=>rank(a)-rank(b))[0]||null; };
if(SS){ pick(); try{ SS.addEventListener('voiceschanged',pick); }catch(e){} }
const on=()=>!!SS&&LS.get('mm_voice','0')==='1';
function set(v){ LS.set('mm_voice',v?'1':'0'); if(!v) stop(); document.querySelectorAll('[data-voice]').forEach(b=>{ b.setAttribute('aria-pressed',String(!!v)); b.textContent=v?'🔊':'🔈'; }); }
function stop(){ try{ SS&&SS.cancel(); }catch(e){} }
function speak(text,force){ if(!SS||(!on()&&!force)) return false; const t=say(text); if(!t) return false; stop();
  try{ const u=new SpeechSynthesisUtterance(t.slice(0,600)); u.lang='ru-RU'; if(VOICE_RU||pick()) u.voice=VOICE_RU; u.rate=1; u.pitch=1.04; SS.speak(u); return true; }catch(e){ return false; } }
const toggleHTML=()=>SS?`<button type="button" class="mm-voice" data-voice aria-pressed="${on()}" aria-label="Мармелад читает вслух" title="Читать ответы вслух">${on()?'🔊':'🔈'}</button>`:'';
function bind(root){ (root||document).querySelectorAll('[data-voice]').forEach(b=>{ if(b.__v) return; b.__v=1; b.addEventListener('click',e=>{ e.preventDefault(); e.stopPropagation(); const v=!on(); set(v); if(v) speak('Буду читать ответы вслух.',true); }); }); }
/* 🎤 в форме: распознанное — в поле и отправить */
function mic(form,o){ o=o||{}; if(!form||form.querySelector('.mm-mic')) return; const inp=form.querySelector('input,textarea'); if(!inp) return;
  const b=document.createElement('button'); b.type='button'; b.className='mm-mic'; b.setAttribute('aria-label','Сказать голосом'); b.title='Сказать голосом'; b.textContent='🎤';
  form.insertBefore(b,form.lastElementChild);
  let rec=null;
  b.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  b.addEventListener('click',e=>{ e.preventDefault(); e.stopPropagation(); if(rec){ try{ rec.stop(); }catch(_){ } return; }
    /* браузер не умеет распознавать (iPhone с сайта на рабочем столе, Firefox) — микрофон клавиатуры */
    if(!SR){ inp.focus(); inp.placeholder='Нажми 🎤 на клавиатуре и говори'; return; }
    try{ rec=new SR(); }catch(_){ return; } rec.lang='ru-RU'; rec.interimResults=true; rec.maxAlternatives=1; stop();
    b.classList.add('on'); b.setAttribute('aria-pressed','true'); const was=inp.placeholder; inp.placeholder='Слушаю…'; let fin='';
    rec.onresult=ev=>{ let t=''; for(let i=0;i<ev.results.length;i++){ t+=ev.results[i][0].transcript; if(ev.results[i].isFinal) fin=t; } inp.value=t; if(o.submit===false) inp.dispatchEvent(new Event('input',{bubbles:true})); };
    const end=()=>{ b.classList.remove('on'); b.setAttribute('aria-pressed','false'); inp.placeholder=was; rec=null;
      const v=(fin||inp.value).trim(); if(v&&o.submit!==false){ inp.value=v; if(form.requestSubmit) form.requestSubmit(); else form.dispatchEvent(new Event('submit',{cancelable:true,bubbles:true})); } else if(v){ inp.value=v; inp.dispatchEvent(new Event('input',{bubbles:true})); } };
    rec.onend=end; rec.onerror=ev=>{ const er=ev&&ev.error; inp.placeholder=er==='not-allowed'||er==='service-not-allowed'?'Разреши микрофон для сайта в настройках браузера':er==='network'?'Нет сети — распознавание не работает':'Не расслышал — скажи ещё раз или напиши'; };
    try{ rec.start(); }catch(_){ end(); } }); }
window.VOICE={on,set,speak,stop,say,canListen:!!SR,canSpeak:!!SS,mic,toggleHTML,bind};
})();
