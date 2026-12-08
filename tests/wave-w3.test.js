/* Волна W3 (e7-next): куда ведёт главная кнопка РК3 — new/e7next.js + hubView в new/index.html.
   node --test tests/wave-w3.test.js
   Ветвь engine — как сейчас (то, что выбрал движок); ветвь course — первый нерешённый ДОСТУПНЫЙ шаг по порядку курса 1→11,
   закрытые пропускаются; вид кнопки одинаков (класс, текст по правилу «Начать/Продолжить: шаг N →», место, размер);
   новых событий нет; ошибка внутри — движок. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), path=require('path'), vm=require('vm');
const SRC=fs.readFileSync(path.join(__dirname,'..','new','e7next.js'),'utf8');
const load=LABC=>{ const sb={}; sb.self=sb; sb.window=sb; if(LABC!==undefined) sb.LABC=LABC; vm.createContext(sb); vm.runInContext(SRC,sb); return sb.E7N; };
const S=(n,ok=[],lock=[])=>Array.from({length:n+1},(_,i)=>({ok:ok.includes(i),lock:lock.includes(i)}));   /* n шагов + пробный РК3 */

test('course: первый нерешённый доступный шаг по порядку 1→11; закрытые пропускает', ()=>{
  const E=load();
  assert.equal(E.course(S(11),11),0,'ничего не решено — шаг 1');
  assert.equal(E.course(S(11,[0,1,2]),11),3);
  assert.equal(E.course(S(11,[0,2,4]),11),1,'первая дыра, а не «после последнего решённого»');
  assert.equal(E.course(S(11,[0],[1,2]),11),3,'закрытые 2 и 3 пропущены');
  assert.equal(E.course(S(11,[],[0,1,2,3,4,5,6,7,8,9,10]),11),-1,'всё закрыто — нет ответа (кнопка как сейчас)');
  assert.equal(E.course(S(11,[0,1,2,3,4,5,6,7,8,9,10]),11),-1,'всё решено — как сейчас');
  assert.equal(E.course(S(11,[0,1,2,3,4,5,6,7,8,9],[10]),11),-1,'остался только закрытый — как сейчас');
  assert.equal(E.course(S(11,[],[]),5),0); assert.equal(E.course(S(11,[0,1,2,3,4]),5),-1,'пробный РК3 (после n шагов) не считается шагом курса');
  assert.equal(E.course(null,11),-1,'ошибка внутри — -1'); assert.equal(E.course([null,{ok:0}],2),-1);
});

test('развилка: course — только при LABC.pick(e7-next)==="course"; engine, нет LABC, ошибка — движок (-1)', ()=>{
  const L=S(11,[0]);
  for(const [LABC,want] of [[undefined,-1],[{},-1],[{pick:()=>null},-1],[{pick:()=>'engine'},-1],[{pick:()=>'чужое'},-1],[{pick(){ throw new Error('x'); }},-1],
    [{pick:id=>id==='e7-next'?'course':'engine'},1],[{pick:id=>id==='другая'?'course':'engine'},-1]])
    assert.equal(load(LABC).idx(L,11),want,JSON.stringify(LABC&&Object.keys(LABC)));
  const asked=[]; load({pick:id=>{ asked.push(id); return 'course'; }}).idx(L,11); assert.deepEqual(asked,['e7-next']);
  assert.equal(load({pick:()=>'course'}).idx(null,11),-1,'ошибка внутри — движок');
});

test('запись e7-next: was=engine — ветвь по умолчанию (вне окна/служебный заход) — движок', ()=>{
  const LAB=require('../lk/lib/lab.js'), x=LAB.byId('e7-next');
  assert.equal(x.was,'engine'); assert.deepEqual([...x.arms].sort(),['course','engine']); assert.equal(x.control,'course');
});

test('в index.html: развилка одна, в try/catch; событий новых нет; PICK в course не ставится; скрипт подключён', ()=>{
  const h=fs.readFileSync(path.join(__dirname,'..','new','index.html'),'utf8');
  assert.match(h,/<script src="e7next\.js\?v=1" defer>/);
  assert.equal((h.match(/E7N\./g)||[]).length,1);
  assert.match(h,/try\{ const ci=window\.E7N\?E7N\.idx\(L,MAIN\.length\):-1;[^\n]*\}catch\(e\)\{\}/);
  assert.match(h,/if\(b&&pk&&!pk\.course\) b\.addEventListener\('click'/);
  assert.doesNotMatch(SRC,/LABC\.ev|\.ev\(/,'e7next.js не шлёт событий');
});

/* ── в странице: Playwright, вошедший студент с доступом (все шаги открыты); без Playwright — пропуск ── */
let chromium=null; try{ chromium=require('playwright').chromium; }catch(e){}
const VIEWS={phone:{viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true},desktop:{viewport:{width:1280,height:800},deviceScaleFactor:1}};
async function hub(br,view,arm,prog,o){ const {setup}=require('./s2-harness.js'); const H=await setup(br,VIEWS[view],o), p=H.page, errs=[];
  p.on('pageerror',e=>errs.push(String(e)));
  try{
    await p.addInitScript(([a,pr])=>{ try{ localStorage.setItem('lab_force_e7-next',a); if(pr) localStorage.setItem('nch2_rk3p',pr); }catch(e){} },[arm,prog?JSON.stringify(prog):null]);
    await p.goto(H.URL+'new/#/ng/rk3'); await p.reload(); await p.waitForSelector('.rkq-hero .rkp-go',{timeout:20000}); await p.waitForTimeout(1200);
    const R=await p.evaluate(()=>{ const a=document.querySelector('.rkq-hero .rkp-go'), b=a.getBoundingClientRect(), cs=getComputedStyle(a);
      return {href:a.getAttribute('href'),text:a.textContent.trim(),cls:a.className,attrs:a.getAttributeNames().sort().join(','),box:[b.left,b.top,b.width,b.height].map(Math.round),
        css:[cs.color,cs.backgroundColor,cs.fontSize,cs.fontWeight,cs.borderRadius].join('|'),arm:LABC.pick('e7-next'),
        ids:(window.RK3P&&RK3P.MAIN||[]).map(t=>t.id),ev:(LABC.sent||[]).map(e=>e.e)}; });
    R.errs=errs; return R; } finally { await H.close(); } }
const SOLVED=ids=>{ const t={}; ids.forEach(id=>{ t[id]={ok:1,sol:1,r:[[20000,1,0,0,30,1]]}; }); return {t,x:{best:0,h:[]}}; };

test('в странице: ветви; вид кнопки одинаков; course ведёт на первый нерешённый по порядку', {skip:!chromium&&'нет playwright'}, async()=>{
  const br=await chromium.launch(); try{
    for(const view of Object.keys(VIEWS)){
      const ids=(await hub(br,view,'engine',null)).ids; assert.equal(ids.length,11,'11 шагов курса');
      /* решены шаги 1, 2 и 4 → course ведёт на шаг 3 */
      const pr=SOLVED([ids[0],ids[1],ids[3]]);
      const E=await hub(br,view,'engine',pr), C=await hub(br,view,'course',pr);
      assert.equal(E.arm,'engine'); assert.equal(C.arm,'course');
      assert.match(C.href,new RegExp('/p/'+ids[2]+'$'),view+': course → шаг 3, '+C.href); assert.match(C.text,/^Продолжить: шаг 3 →$/);
      assert.equal(C.cls,E.cls,'тот же класс'); assert.equal(C.attrs,E.attrs,'те же атрибуты'); assert.equal(C.css,E.css,'те же цвета/шрифт');
      assert.deepEqual(C.box.slice(0,2),E.box.slice(0,2),'то же место'); assert.equal(C.box[3],E.box[3],'та же высота'); assert.equal(C.text.replace(/\d+/,'N').replace(/^(Начать|Продолжить|Повторить)/,'X'),E.text.replace(/\d+/,'N').replace(/^(Начать|Продолжить|Повторить|Пробный РК3)/,'X').replace('X РК3','X: шаг N →'),'текст — по тому же шаблону');
      assert.deepEqual(C.errs,[]); assert.deepEqual(E.errs,[]);
      /* ничего не решено: course — шаг 1, «Начать: шаг 1 →» */
      const C0=await hub(br,view,'course',null); assert.match(C0.href,new RegExp('/p/'+ids[0]+'$')); assert.equal(C0.text,'Начать: шаг 1 →');
      /* новых событий нет */
      assert.deepEqual(C.ev.filter(e=>!['visit','pv','res','sess'].includes(e)),E.ev.filter(e=>!['visit','pv','res','sess'].includes(e)),'набор событий тот же');
    }
  } finally { await br.close(); } });

test('в странице: закрытые шаги пропускаются', {skip:!chromium&&'нет playwright'}, async()=>{
  const {setup}=require('./s2-harness.js'); const br=await chromium.launch(); try{
    const ids=(await hub(br,'phone','engine',null)).ids;
    /* без входа открыт только шаг 1; решён → нерешённых доступных нет → кнопка как в ветви engine (не закрытый шаг по порядку) */
    const E=await hub(br,'phone','engine',SOLVED([ids[0]]),{rk3:false}), C=await hub(br,'phone','course',SOLVED([ids[0]]),{rk3:false});
    assert.equal(C.arm,'course'); assert.equal(C.href,E.href,'всё доступное решено — как сейчас'); assert.equal(C.text,E.text);
    const C1=await hub(br,'phone','course',null,{rk3:false}); assert.match(C1.href,new RegExp('/p/'+ids[0]+'$'),'шаг 1 открыт — туда');
    /* открыты шаги 1, 4, 6 (FREE), решён шаг 1 → course: шаг 4 (2 и 3 закрыты — пропущены); решён и 4 → шаг 6 */
    for(const [done,want] of [[[0],3],[[0,3],5]]){
      const H=await setup(br,VIEWS.phone,{rk3:false}), p=H.page; try{
        await p.addInitScript(pr=>{ try{ localStorage.setItem('lab_force_e7-next','course'); localStorage.setItem('nch2_rk3p',pr); }catch(e){} },JSON.stringify(SOLVED(done.map(i=>ids[i]))));
        await p.route(/\/api\/rk3\/info/,r=>r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({free:[ids[0],ids[3],ids[5]],member:[]})}));
        await p.goto(H.URL+'new/#/ng/rk3'); await p.reload(); await p.waitForSelector('.rkq-hero .rkp-go',{timeout:20000}); await p.waitForTimeout(2500);
        const R=await p.evaluate(()=>{ const a=document.querySelector('.rkq-hero .rkp-go'); return {href:a.getAttribute('href'),text:a.textContent.trim()}; });
        assert.match(R.href,new RegExp('/p/'+ids[want]+'$'),'done='+done+' → '+R.href); assert.equal(R.text,'Продолжить: шаг '+(want+1)+' →');
      } finally { await H.close(); } }
  } finally { await br.close(); } });
