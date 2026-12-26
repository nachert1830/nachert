/* Путь студента с агентом целиком, в браузере: настоящая страница new/, настоящий обработчик сервера, модель подменена (agent-stand.js). Денег не тратит.
     node server/test/agent-path-pw.js [phone|pc] [папка для снимков]     без аргумента — Pixel 7 и ПК; у каждого путь (1), отказы со связью (2) и ДЗ (3) — параллельно
   Вход → честный первый шаг → задача → расхождение → предложение → где разошлось → лестница → «похожее сам» → перезагрузка, новый браузер, перезапуск сервера →
   через 4 дня «пора повторить» → повторено; отказ помнится и на другом устройстве; без сервера страница та же; помощь ничего не закрывает; ответа нет нигде. */
'use strict';
const path=require('path'), {stand}=require('./agent-stand'), HP=require('../lib/agent/help'), MIN=6e4;
const shots=process.argv[3]||'';

async function run([D,part]){ const H=await stand({device:D}), bad=[], ok=[]; let step='', no=0;
  const t=(c,m)=>{ (c?ok:bad).push(m+(c?'':' ['+step+']')); return !!c; }, w=ms=>H.page.waitForTimeout(ms), texts=[];
  const ui=()=>H.page.evaluate(()=>[...document.querySelectorAll('.agh')].map(e=>e.innerText.replace(/\s+/g,' ').trim()).join(' | '));
  /* помощь не лежит ни на чертеже, ни на кнопках страницы; её собственные кнопки ничем не закрыты */
  const clear=()=>H.page.evaluate(()=>{ const out=[], vis=r=>r.width>1&&r.height>1&&r.bottom>0&&r.top<innerHeight, hit=(a,b)=>a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1;
    /* видимая часть: то, что ушло за край прокручиваемой панели, не в счёт */ const cut=e=>{ const r=e.getBoundingClientRect(), p=e.closest('.pl-scroll,.rkp-solt'); if(!p||p===e) return r; const s=p.getBoundingClientRect(), top=Math.max(r.top,s.top), bottom=Math.min(r.bottom,s.bottom); return {left:r.left,right:r.right,top,bottom:Math.max(top,bottom),width:r.width,height:Math.max(0,bottom-top)}; };
    const own=[...document.querySelectorAll('.agh')], draw=[...document.querySelectorAll('.pl-paper,#igbPic,#rk3Sol .rkp-fig,#rk3Sol svg.paper,#rk3Sol .gp-cv')].filter(e=>e.offsetWidth>120);
    for(const e of own) for(const d of draw) if(!e.contains(d)&&cut(e).height>0&&hit(cut(e),d.getBoundingClientRect())) out.push('лежит на чертеже: '+e.className);
    for(const b of document.querySelectorAll('button,a[href],input')){ const f=b.getBoundingClientRect(), r=cut(b); if(!vis(r)||r.height<f.height/2||r.left<0||r.right>innerWidth+1) continue; const mine=b.closest('.agh'), x=r.left+r.width/2, y=r.top+r.height/2; if(y<0||y>innerHeight) continue;
      const top=document.elementFromPoint(x,y); if(!top) continue; if(!mine&&top.closest('.agh')&&!b.contains(top)) out.push('закрыта кнопка страницы: '+(b.innerText||b.className).slice(0,30));
      if(mine){ const sc=b.closest('.pl-scroll,.rkp-solt'), s=sc&&sc.getBoundingClientRect(); if(s&&(y>s.bottom||y<s.top)) continue; if(!top.closest('.agh')) out.push('закрыта кнопка помощи «'+b.innerText+'»: '+(top.className||top.tagName)); } }
    if(document.documentElement.scrollWidth>innerWidth+1) out.push('горизонтальная прокрутка'); return out; });
  const look=async n=>{ const s=await ui(); texts.push(s); let c=await clear(); for(let i=0;i<5&&c.length;i++){ await w(200); c=await clear(); }   /* окно могло ещё появляться: перекрытие считается, если держится секунду */
    t(!c.length,n+': '+(c[0]||'ничего не закрыто')); if(shots) await H.page.screenshot({path:path.join(shots,D+part+'-'+String(++no).padStart(2,'0')+'-'+n+'.png')}); return s; };
  const press=async s=>{ await H.page.click(s,{timeout:4000}); await w(200); await H.tick(400); await w(120); };
  const until=async(re,n)=>{ for(let i=0;i<20;i++){ if(re.test(await ui())) return t(true,n); await w(100); if(i%5===4) await H.tick(300); } return t(false,n+' — на экране: «'+(await ui()).slice(0,160)+'»'); };
  const here=()=>H.page.evaluate(()=>Marmelad.here()), here0=async()=>{ const h=await here(); if(h) tasks.add(h.t+':'+h.seed); return h; }, tasks=new Set();
  const main=()=>H.page.evaluate(()=>[...document.querySelectorAll('.agh .agh-b.pri')].map(e=>e.innerText).join());
  const reveal=async()=>{ for(let i=0;i<30&&!await H.page.$('#rk3Sol [data-sself="0"],#rk3Sol [data-snum]');i++){ const b=await H.page.$('#rk3Sol [data-sstep="1"]'); if(!b) break; await b.click(); await H.tick(600); } };
  const t0=Date.now(); try{ if(part===1){
    step='гость'; await H.page.goto(H.W.base+'new/#/ng1/3'); await H.page.waitForFunction(()=>window.Marmelad,null,{timeout:15000}); await w(300); t(!await H.page.evaluate(()=>!!window.AGH),'гостю код помощи не грузится');
    step='первый вход'; await H.login(); await H.open('#/ng/rk3'); await until(/Начни с одного шага/,'первый вход: честный первый шаг'); await look('первый-вход');
    await press('.agh-m [data-agh="due"]'); await until(/Похожий шаг: .* Построй и сверь/,'один шаг открыт'); let h=await here0(); t(h&&h.t==='perp'&&h.k===0,'открыт первый шаг'); t(await H.page.$('#rk3Sol [data-sstep="1"]'),'шаг закрыт — студент строит сам');
    await H.page.click('#rk3Sol [data-sstep="1"]'); await H.tick(300); await until(/Сошлось с твоим построением\?/,'после «Сверить» — вопрос'); await look('сверка'); await press('[data-agh="l1"]'); await until(/Запомнил: получилось\. Повторим/,'итог записан'); await press('[data-agh="back"]');
    await until(/Сегодня повторять нечего.*Получается/,'вернулись: карточка обновилась'); await look('карточка-после-шага');

    step='задача и расхождение'; await H.open('#/ng/rk3/p/perp'); await H.page.click('[data-smode="try"]',{timeout:9000}); await reveal(); h=await here0();
    const nf=await H.page.$('#rk3Sol [data-snum] input'); if(nf){ await nf.fill('1'); await H.page.press('#rk3Sol [data-snum] input','Enter'); } else await H.page.click('#rk3Sol [data-sself="0"]'); await H.tick(300);
    await until(/Не сошлось\? Найдём, на каком шаге/,'предложение сразу после расхождения'); t(await H.page.evaluate(()=>document.querySelectorAll('.agh').length)===1,'предложение одно'); await look('предложение');
    await press('.agh-s [data-agh="go"]'); await until(/Сверь шаг \d/,'поиск места'); await look('где-разошлось'); for(let i=0;i<5&&await H.page.$('[data-agh="w0"]');i++) await press('[data-agh="w0"]');
    await until(/\?/,'ступень 1 — вопрос'); t(/Дай идею/.test(await main()),'после вопроса главная кнопка — «Дай идею»'); await look('вопрос'); await press('[data-agh="r2"]'); await until(/Идея/,'ступень 2 — идея'); t(/Похожее сам/.test(await main()),'после идеи главная — «Похожее сам»'); await look('идея'); await press('[data-agh="r3"]'); await until(/Подробно/,'ступень 3 — подробно'); await look('подробно');
    t(!await H.page.$('[data-agh="r4"]'),'дальше лестницы нет');
    step='похожее сам'; const k0=(await here0()).k, s0=h.seed; await press('[data-agh="like"]'); await until(/Похожий шаг/,'похожая задача'); h=await here0(); t(h.k===k0&&h.seed!==s0,'тот же шаг, другой вариант'); await look('похожее');
    await H.page.click('#rk3Sol [data-sstep="1"]'); await H.tick(300); await until(/Сошлось с твоим/,'сверка похожего'); await press('[data-agh="l0"]'); await until(/\?/,'не вышло — снова вопрос, а не ответ'); await look('не-вышло');

    step='память'; const mem=async()=>{ await H.open('#/ng/rk3'); await until(/повтор/i,'карточка памяти на месте'); return ui(); };
    const m1=await mem(); await H.page.reload(); await until(/повтор/i,'после перезагрузки'); t(await ui()===m1,'память пережила перезагрузку');
    await H.fresh(); await H.login(); t(await mem()===m1,'память пережила новый вход в другом браузере'); H.restart(); t(await mem()===m1,'память пережила перезапуск сервера');
    step='через 4 дня'; await H.days(4); await H.login(); const m2=await mem(); t(/Сегодня повторить/.test(m2),'через 4 дня есть что повторить'); await look('пора-повторить'); await press('.agh-m [data-agh="due"]'); await until(/Похожий шаг/,'повторение открыто одной кнопкой'); h=await here0(); t(h.k===k0,'повторяем шаг, где не вышло');
    await H.page.click('#rk3Sol [data-sstep="1"]'); await H.tick(300); await until(/Сошлось с твоим/,'сверка повторения'); await press('[data-agh="l1"]'); await until(/Запомнил/,'повторение записано'); await press('[data-agh="back"]'); await until(/повтор/i,'обратно в карточке'); t(await ui()!==m2,'повторённое ушло из карточки');

    }else if(part===3){ let h;
    step='ДЗ: первый шаг'; await H.login(); await H.open('#/ng1'); await until(/Начни с одного шага/,'страница ДЗ: первый шаг этого ДЗ'); await look('дз-первый-шаг'); await press('.agh-m [data-agh="due"]'); await until(/Похожий шаг: .* Построй и сверь/,'шаг ДЗ открыт'); h=await here0(); t(/^dng1v/.test(h.t),'это шаг того же ДЗ'); const kd=h.k;
    await press('.pl-main'); await until(/Сошлось с твоим/,'сверка шага ДЗ'); await press('[data-agh="l0"]'); await until(/\?/,'не вышло — вопрос'); await press('[data-agh="r2"]'); await look('дз-идея'); await H.open('#/ng1'); await until(/повторять нечего.*Следующее/,'память ДЗ записана');
    await H.open('#/ng2'); await until(/Начни с одного шага/,'у другого ДЗ своя память'); await H.open('#/ng/rk3'); await until(/повторять нечего/,'на странице РК3 — вся память');
    step='ДЗ: через 4 дня'; await H.days(4); await H.fresh(); await H.login(); await H.open('#/ng1'); await until(/Сегодня повторить/,'ДЗ: срок подошёл, в другом браузере'); await look('дз-повторить'); await press('.agh-m [data-agh="due"]'); await until(/Похожий шаг/,'повторение ДЗ'); h=await here0(); t(h.k===kd+1||h.k===kd,'тот же шаг'); await press('.pl-main'); await press('[data-agh="l1"]'); await until(/Запомнил/,'записано'); await press('[data-agh="back"]'); await until(/повторять нечего/,'вернулись к ДЗ: повторено'); await look('дз-повторено');
    step='ДЗ: сверка точки'; await H.open('#/ng5/1'); await H.tick(1500); await w(200); if(await ui()) await press('.agh-x'); { const b=await H.page.$('.pl-main'); if(b) await b.click(); await H.tick(700); }
      await H.page.evaluate(()=>RK3T.open()); await H.tick(800); await H.page.fill('section.rk3t textarea','K1 105 71 86'); await H.page.press('section.rk3t textarea','Enter'); let ai=[]; for(let i=0;i<20;i++){ await H.tick(600); await w(100); ai=await H.page.evaluate(()=>[...document.querySelectorAll('.rk3t-m.ai')].map(e=>e.innerText.replace(/\s+/g,' '))); if(/сходятся/.test(ai.join())) break; } await H.tick(1500); ai=await H.page.evaluate(()=>[...document.querySelectorAll('.rk3t-m.ai')].map(e=>e.innerText));
      t(ai.length===1&&/все три координаты точки K₁ сходятся/.test(ai[0]),'точка со своего чертежа сверена, ответ один: '+JSON.stringify(ai).slice(0,160)); await H.page.evaluate(()=>{ const x=document.querySelector('section.rk3t [data-act="close"],section.rk3t .rk3t-x'); if(x) x.click(); }); await H.tick(500);
    step='ДЗ: конец разбора'; for(const [a,go] of [['#/ng1/7','.pl-main'],['#/ig5/4','#igbNext']]){ await H.open(a); await H.tick(1500); await w(200); if(await ui()) await press('.agh-x'); await H.jump(12*MIN); for(let i=0;i<16;i++){ if(/Закрепим/.test(await ui())) break; const b=await H.page.$(go); if(!b) break; if(i===3) await H.jump(40e3); await b.click(); await H.tick(700); await w(80); } await until(/Закрепим/,a+': в конце разбора — закрепить шаг, где студент задержался'); await look('конец-разбора-'+a.slice(2,5)); await press('.agh [data-agh="go"]'); await until(/Похожий шаг/,a+': похожий шаг открыт'); await look('похожий-'+a.slice(2,5)); }
    }else{
    step='пауза и отказ'; await H.login(); await H.open('#/ng1/7'); await H.tick(1500); await w(200); const d0=await ui(); if(d0) await press('.agh-x'); await H.jump(11*MIN); await press('.pl-main'); await H.jump(3*MIN+2000); await until(/Помочь с этим шагом/,'долгая пауза — предложение'); await look('пауза-дз'); await press('.agh-x'); t(!await ui(),'закрыто одним нажатием');
    await press('.pl-main'); await press('.pl-main'); await H.jump(4*MIN); await w(150); t(!await ui(),'после отказа — тишина'); const hush=(await H.page.evaluate(()=>JSON.parse(localStorage.agh))).no.length; if(hush<2){ await H.jump(8*MIN); await H.page.mouse.move(5,5); await press('.pl-main'); await H.jump(3*MIN+2000); await w(200); if(await ui()) await press('.agh-x'); }
    await H.fresh(); await H.login(); await H.open('#/ng1/9'); await H.tick(1500); await press('.pl-main'); await H.jump(4*MIN); await w(200); t(!await ui(),'второй отказ за сутки помнит и другое устройство');
    await H.days(1.2); await H.login(); await H.open('#/ng1/9'); await H.tick(1500); await w(200); if(await ui()) await press('.agh-x'); await H.jump(11*MIN); await press('.pl-main'); await H.jump(4*MIN); await w(200); t(await ui(),'через сутки помощь снова предлагается'); if(await ui()){ await press('.agh [data-agh="go"]'); await look('помощь-дз'); await press('.agh-x'); }

    step='сервер недоступен'; H.net(false); for(const a of ['#/ng1/7','#/ng/rk3','#/ng/rk3/p/perp']){ await H.open(a); await H.tick(1500); t(!await ui(),a+' без сервера: помощи нет, страница есть'); await H.jump(4*MIN); await w(100); t(!await ui(),a+' без сервера: ничего не всплыло'); }
    H.net(true); await H.open('#/ng/rk3/p/perp'); await H.page.click('[data-smode="try"]',{timeout:9000}); await H.tick(500); H.net(false); await reveal(); t(await H.page.$('#rk3Sol [data-sself="0"],#rk3Sol [data-snum]'),'связь пропала посреди задачи — задача решается до конца');
    const nf=await H.page.$('#rk3Sol [data-snum] input'); if(nf){ await nf.fill('1'); await H.page.press('#rk3Sol [data-snum] input','Enter'); } else await H.page.click('#rk3Sol [data-sself="0"]'); await H.tick(7000); await w(200); t(!await ui(),'помощь, которой нет, не предлагаем'); await look('без-связи');
    }
    step='итог'; t(!H.page.errs.length,'ошибок на странице нет: '+H.page.errs.slice(0,2).join('; ')); t(!H.log.length,'ошибок на сервере нет: '+H.log.slice(0,2).join('; '));
    const five=H.seen.filter(x=>x.s>=500); t(!five.length,'ответов 5xx нет: '+five.map(x=>x.p).slice(0,3)); let leak=0; for(const k of tasks){ const [id,s]=k.split(':'), C=HP.cOf(id,+s); if(!C||C.q.ans==null) continue; const v=Math.abs(+C.q.ans); for(const x of texts) for(const n of x.match(/\d+[.,]\d+/g)||[]) if(Math.abs(+n.replace(',','.')-v)<0.051) leak++; } t(!leak,'утечек ответа: '+leak+' (задач '+tasks.size+', экранов '+texts.length+')');
  }catch(e){ bad.push('['+step+'] '+String(e.message||e).slice(0,300)); if(shots) await H.page.screenshot({path:path.join(shots,D+part+'-сбой.png')}).catch(()=>{}); }
  await H.close(); return {D,part,ok,bad,s:Math.round((Date.now()-t0)/1000)}; }

(async()=>{ const a=process.argv[2]; const R=await Promise.all((a==='phone'||a==='pc'?[a]:['phone','pc']).flatMap(d=>[[d,1],[d,2],[d,3]]).map(run)); let n=0;
  for(const r of R){ console.log((r.bad.length?'✖ ':'✓ ')+(r.D==='pc'?'ПК':'Pixel 7')+[', путь и память: ',', отказы и связь: ',', ДЗ: '][r.part-1]+r.ok.length+' проверок прошли, '+r.bad.length+' нет, '+r.s+' с'); r.bad.forEach(x=>console.log('   ✖ '+x)); n+=r.bad.length; } process.exit(n?1:0); })();
