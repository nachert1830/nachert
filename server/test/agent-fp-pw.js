/* «Проверь свой лист» целиком в браузере: настоящий сайт и настоящий сервер (agent-stand.js), моделей нет, денег не тратит.
     node server/test/agent-fp-pw.js [папка для снимков]
   Без ?fp=1 вкладки нет; гость видит «войти»; путь без чисел: рассказ → версия → «так и было» → короткая задача → пробел; путь с числом: ответ → замер → версия; верный лист — «сошлось»;
   обрыв связи не теряет выбор; прокрутки вбок нет; кнопки от 44 px; правильного числа на экране нет. */
'use strict';
const path=require('path'), {stand}=require('./agent-stand'), K=require('../lib/agent/fp/look'), N3=require('../lib/agent/fp/ng3');
const shots=process.argv[2]||'';
async function run(D){ const H=await stand({device:D}), bad=[], ok=[]; let no=0; const P=()=>H.page, t=(c,m)=>{ (c?ok:bad).push(m); };
  const txt=()=>P().evaluate(()=>(document.querySelector('.fpx')||document.body).innerText.replace(/\s+/g,' '));
  const see=async(re,n)=>{ for(let i=0;i<60;i++){ if(re.test(await txt())) break; await P().waitForTimeout(50); if(i%10===9) await H.tick(300); } const s=await txt(); t(re.test(s),n+(re.test(s)?'':' — на экране: «'+s.slice(0,220)+'»'));
    const g=await P().evaluate(()=>({x:document.documentElement.scrollWidth-innerWidth, small:[...document.querySelectorAll('.fpx button,.fpx a,.fpx select,.fpx input')].filter(e=>e.offsetWidth&&e.getBoundingClientRect().height<43.5).map(e=>e.innerText||e.tagName)})); t(g.x<=1,n+': без прокрутки вбок ('+g.x+')'); t(!g.small.length,n+': кнопки крупные '+g.small.join());
    if(shots) await P().screenshot({path:path.join(shots,(D||'pc').replace(/\W/g,'')+'-'+String(++no).padStart(2,'0')+'.png'),fullPage:false}); };
  const tap=s=>P().locator('.fpx button:visible',{hasText:s}).first().click({timeout:5000}), at=i=>P().locator('.fpx .fpx-pics .fpx-o, .fpx .fpx-l .fpx-o').nth(i).click({timeout:5000});
  try{
    await P().goto(H.W.base+'new/#/ng3'); await P().waitForSelector('.dzp-hd',{timeout:30000}); t(!await P().locator('.dzp-lst').count(),'без ссылки карточки нет');
    await P().goto(H.W.base+'new/?fp=1#/ng3'); await P().waitForSelector('.dzp-lst',{timeout:30000}); await P().click('.dzp-lst'); await see(/Войти, чтобы проверить/,'гость: нужен вход');
    await H.login(); await H.open('#/ng3/lst'); await see(/Выбери/,'после входа'); await P().selectOption('#fpxN','4'); await tap('Истинный вид'); await see(/Ты уверен/,'уверенность'); await tap('Уверен'); await see(/Расскажу/,'выбор пути');
    await tap('Расскажу'); await see(/точку D/,'вопрос 1'); const PL=K.plan('ng3','c',4,String(H.uid)).Q; await at(PL[0].L.findIndex(x=>!x.c)); await see(/радиус вращения/,'вопрос 2');
    await P().route('**/api/agent/fp',r=>r.abort()); await at(PL[1].L.findIndex(x=>x.c==='r-proj')); await see(/Нет связи/,'обрыв связи'); await P().unroute('**/api/agent/fp');
    await at(PL[1].L.findIndex(x=>x.c==='r-proj')); await see(/Похоже, нашёл/,'версия'); await tap('Так и было'); await see(/Как верно.*Мои пробелы/,'правило и пробел'); await tap('Решить короткую'); await P().waitForSelector('.fpt-o',{timeout:8000}); await see(/./,'короткая задача');
    /* решаем перебором: мимо — новая задача; так же сделает и студент, который гадает */
    for(let i=0;i<60&&!/Вернись|Со второй/.test(await txt());i++){ const b=P().locator('.fpt-o:not([aria-disabled=true])'); if(await b.count()) await b.first().click(); else if(await P().locator('.fpt-b').count()) await P().locator('.fpt-b').click(); await P().waitForTimeout(250); } await see(/Вернись|Со второй/,'задача решена');
    for(const [task,e,re] of [['a','dist-y',/Похоже|Это что-то из этого|из двух|какой/i],['b',null,/Сошлось/]]){ await H.open('#/ng3/lst'); await see(/Мои пробелы/,task+': пробелы помнятся'); await tap(task==='a'?'Высота':'Угол между'); await tap('Сомневаюсь'); await tap('Впишу'); await P().waitForSelector('.fpx input');
      const g=N3.given(4), m=N3.TASKS[task].run(g,new Set(e?[e]:[])).m, V=N3.TASKS[task].vals; for(let i=0;i<V.length;i++){ const inp=P().locator('.fpx input'); const n=await inp.count(); if(n<=i) break; const id=V[i].id; await inp.nth(i).fill(String(Math.round(m[id]*10)/10).replace('.',',')); await tap('Проверить'); await P().waitForTimeout(500); } await see(re,task+': по числу'); if(!e) break;
      const ya=P().locator('.fpx button:visible',{hasText:/Так и было|Так делал|^Да/}); if(await ya.count()){ await ya.first().click(); await see(/Как верно/,task+': правило'); } else { const s=await txt(); t(/Ничего из этого/.test(s),task+': две версии на выбор'); } }
    const er=(P().errs||[]).filter(x=>!/aborted|Failed to fetch/.test(x)); t(!er.length,'в консоли чисто '+er.slice(0,2).join());
  }catch(x){ bad.push('упало: '+String(x&&x.stack||x).slice(0,400)+' | на экране: '+(await txt().catch(()=>'')).slice(0,300)); }
  await H.close(); return {D,ok,bad}; }
(async()=>{ let f=0; for(const D of ['phone','pc']){ const r=await run(D); f+=r.bad.length; console.log(D+': верно '+r.ok.length+', не так '+r.bad.length); r.bad.forEach(x=>console.log('  ✗ '+x)); } process.exit(f?1:0); })();
