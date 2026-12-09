/* ═══════════ «РК3 за 9 шагов» (копия /new/, #/ng/rk3): генераторы задач, билет, экраны ═══════════
   Проверка НЕЗАВИСИМА от кода построения: своя линейная алгебра и свои уравнения поверхностей.
   1. А — фигура на прямой: вершины на своих прямых, форма фигуры (квадрат, ромб с отношением диагоналей, равносторонний,
      равнобедренный с заданным отношением, прямоугольный равнобедренный, прямоугольник с диагональю L), K — середина / центр,
      AK ⟂ b, ответ = длина по координатам; все точки в I четверти; один номер — одна задача.
   2. Б — касательная плоскость: A на поверхности, нормаль ∥ градиенту, h горизонтальна, f фронтальна, n ⟂ h, n ⟂ f; A видна с той
      проекции, где задана, и спереди; у сферы нормаль через центр, у тора и «лимона» — через центр образующей дуги (|SA| = r).
   3. В — прямая и поверхность: точки на прямой и на поверхности, их 2 (у кольцевого тора 2 или 4); линия пересечения двух
      поверхностей — каждая точка на обеих поверхностях.
   4. Билет: лист 1 — А, лист 2 — Б и В на одном чертеже (условие Б = условие В + точка A), A — на поверхности задачи В,
      вне второго тела; у Б и В есть вопрос теории и ответ.
   5. Экраны: путь — 9 шагов и финал, 2 дополнительных; шаг открывается и проходит до конца; пробный билет — 2 листа, теория
      после «Открыть ответы»; без ошибок JS и без прокрутки вбок.
   7. Наставник (02.12 — РК3, 03.12 — РК2 и ДЗ, new/rk3tutor.js): строка под шагом, окно с шагом в шапке, ответ из разбора без модели,
      кнопки у задач билета, 3D; на РК2 — шаг в шапке и ответ из разбора; на варианте ДЗ — окно и карточка вместо поля, пока наставник не готов.
   6. Платный доступ (02.12, docs/RK3-PAID.md): генераторы — на сервере (server/lib/rk3/gen.js), в коде сайта их нет; гость видит
      замки и бесплатный шаг 1, платный шаг без доступа — «Открыть доступ»; код активируется на странице доступа и открывает всё.
      API — настоящий серверный код (server/lib/app.js, база в памяти), запросы страницы к нему перехватывает Playwright.
   Запуск: из tests/run.js (блок rk3p); отдельно — node tests/rk3.js [--n=40] */
const fs=require('fs'), path=require('path');
/* адрес шлюза — ровно тот, что в connect-src сайта (CSP с 05.12 пускает только свой шлюз, аудит п. 4); запросы перехватывает Playwright */
const API_HOST=(/connect-src 'self' (https:\/\/[^ ;"]*apigw\.yandexcloud\.net)/.exec(require('fs').readFileSync(require('path').join(__dirname,'..','new','index.html'),'utf8'))||[])[1]||'https://rk3-test.apigw.yandexcloud.net';
/* сервер подготовки для страницы: тот же createApp, что в облаке; владелец, студент без доступа и код на 5 мест */
/* поддельная ЮKassa: платёж создаётся pending, тест сам переводит его в succeeded */
function fakeYk(){ const P={}, YK='https://api.yookassa.ru/v3'; let n=0;
  return {P,net:async(url,o)=>{ if(url===YK+'/payments'&&o.method==='POST'){ const b=JSON.parse(o.body), id='pay-ui-'+String(++n).padStart(6,'0'); P[id]={id,status:'pending',paid:false,amount:b.amount,metadata:b.metadata,body:b};
      return {status:200,json:{id,status:'pending',confirmation:{type:'redirect',confirmation_url:'https://yoomoney.ru/checkout/'+id}}}; }
    if(url.startsWith(YK+'/payments/')){ const x=P[url.split('/').pop()]; return x?{status:200,json:x}:{status:404,json:{}}; } return null; }}; }
async function rk3Server(page,siteUrl){ const {club}=require('../server/test/helpers'), RK3S=require('../server/lib/rk3'), PAY=require('../server/lib/pay');
  const Y=fakeYk(), site=siteUrl.replace(/\/$/,''), c=club({cfg:{openSignup:true,rk3:RK3S.fromEnv({}),pay:PAY.fromEnv({YOOKASSA_SHOP_ID:'1',YOOKASSA_SECRET:'s'}),fronts:['http://localhost:8787',site]},net:Y.net});
  await c.owner(); const code=(await c.call('POST','/api/admin/rk3/codes',{seats:5},{as:'owner'})).data.codes[0].code;
  /* сессии создаются с User-Agent этого браузера — как при настоящем входе (сессия с доступом к РК3 привязана к браузеру, аудит п. 2) */
  const UA=await page.evaluate(()=>navigator.userAgent);
  const st=await c.yandex({id:'424242',first_name:'Студент'},{who:'st',ua:UA});
  await page.route(u=>u.pathname.endsWith('/lk/config.js'),r=>r.fulfill({status:200,contentType:'text/javascript',body:"window.CLUB_API='"+API_HOST+"';"}));
  await page.route(API_HOST+'/**',async r=>{ const q=r.request(), u=new URL(q.url()), h={}; Object.entries(q.headers()).forEach(([k,v])=>{ h[k.toLowerCase()]=v; });
    const res=await c.app.handle({method:q.method(),path:u.pathname,query:Object.fromEntries(u.searchParams),headers:h,body:q.postData()||'',ip:'10.9.9.9',cookies:{}});
    await r.fulfill({status:res.statusCode,headers:res.headers,body:res.body}); });
  const buyer=await c.yandex({id:'434343',first_name:'Староста'},{who:'buyer',ua:UA});
  return {code,token:st.data&&st.data.session,buyer:buyer.data&&buyer.data.session,Y,c}; }
/* генератор в браузер — только для этой проверки (на сайте его нет) */
const genScript=()=>{ const rd=f=>fs.readFileSync(path.join(__dirname,'..','server','lib','rk3',f),'utf8');
  /* gen.js подключает explain.js (объяснения шагов) — в браузере подкладываем его вместо require */
  return 'window.RK3GEN=(function(){ const XEM=(function(){ const module={exports:{}}; '+rd('explain.js')+'\n return module.exports; })(); const require=()=>XEM; const module={exports:{}}; '+rd('gen.js')+'\n return module.exports; })();'; };
async function rk3Check(page,URL,o){ o=o||{}; const N=o.n||30;
  const bad=[], add=(name,rule,msg)=>bad.push({name,rule,msg:String(msg).slice(0,220)});
  const errs=[]; const onErr=e=>errs.push(String(e)); page.on('pageerror',onErr);
  const S=await rk3Server(page,URL);
  await page.goto(URL+'new/'); await page.evaluate(()=>{ try{ localStorage.setItem('nch-preview-ok','1'); localStorage.removeItem('nch2_rk3p'); localStorage.removeItem('rk3p'); localStorage.removeItem('lk_tok'); sessionStorage.clear(); }catch(e){} });
  /* сервис-воркер отдаёт lk/config.js из кэша мимо перехвата — в этой вкладке он не нужен: снять и не давать регистрироваться снова */
  await page.addInitScript(()=>{ try{ if(navigator.serviceWorker) navigator.serviceWorker.register=()=>new Promise(()=>{}); }catch(e){} });
  /* 09.12: эксперимент e4-predict случайно (по студенту) ставит вопрос-прогноз перед шагами 2, 4, 6 — проход по шагам «Дальше» на нём
     останавливался, и проверки последнего шага то проходили, то нет. Здесь проверяется сам разбор — ветвь контрольная */
  await page.addInitScript(()=>{ try{ localStorage.setItem('lab_force_e4-predict','next'); }catch(e){} });
  await page.evaluate(()=>navigator.serviceWorker?navigator.serviceWorker.getRegistrations().then(rs=>Promise.all(rs.map(r=>r.unregister()))):null);
  await page.reload();
  await page.goto(URL+'new/#/ng/rk3'); await page.waitForTimeout(1200);
  /* в коде сайта нет генераторов и методики шагов */
  { const leak=await page.evaluate(()=>{ const R=window.RK3P||{}; return ['make','ticket','sheet2','GEN','setFor','trace'].filter(k=>k in R).concat(R.TOPICS&&R.TOPICS.some(T=>T.idea||T.alg)?['методика']:[]); });
    if(leak.length) add('РК3','генератор на сайте','в RK3P есть: '+leak.join(', ')); }
  const html=fs.readFileSync(path.join(__dirname,'..','new','index.html'),'utf8');
  for(const k of ['tanSolve','figPar','sheet2'].map(n=>'function '+n+'(').concat(['const POOL'+'2='])) if(html.includes(k)) add('РК3','генератор на сайте','в new/index.html есть '+k);
  await page.addScriptTag({content:genScript()});
  const r=await page.evaluate((N)=>{ const out=[], A_=(n,r,m)=>out.push([n,r,m]);
    if(!window.RK3P) return [['РК3','модуль','нет RK3P']];
    if(!window.RK3GEN) return [['РК3','генератор','нет RK3GEN']];
    const sub=(a,b)=>a.map((x,i)=>x-b[i]), addv=(a,b)=>a.map((x,i)=>x+b[i]), mul=(a,k)=>a.map(x=>x*k), dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
    const crs=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], nrm=a=>Math.hypot(...a), un=a=>mul(a,1/nrm(a)), dst=(a,b)=>nrm(sub(a,b));
    const dLine=(p,a,b)=>nrm(crs(sub(p,a),sub(b,a)))/nrm(sub(b,a)), near=(a,b,e)=>Math.abs(a-b)<=(e||1e-6), ang=(u,w)=>Math.acos(Math.max(-1,Math.min(1,dot(u,w)/(nrm(u)*nrm(w)))))*180/Math.PI;
    /* свои уравнения поверхностей (по параметрам задачи) */
    const F=s=>{ const rho=(p,c)=>Math.hypot(p[0]-c[0],p[1]-c[1]);
      if(s.k==='sph'||s.k==='hem') return p=>dst(p,s.O)-s.R;
      if(s.k==='cone') return p=>rho(p,s.O)-s.R*(s.O[2]+s.Hc-p[2])/s.Hc;
      if(s.k==='cyl') return p=>{ const d=un(s.d), w=sub(p,s.Q); return nrm(sub(w,mul(d,dot(w,d))))-s.r; };
      if(s.k==='tor') return p=>{ const d=un(s.d), w=sub(p,s.C), h=dot(w,d); return Math.hypot(nrm(sub(w,mul(d,h)))-s.R,h)-s.r; };
      if(s.k==='lem') return p=>Math.hypot(rho(p,s.C)+s.d,p[2]-s.C[2])-s.r;
      return null; };
    const G=(f,p)=>{ const e=1e-5; return un([f(addv(p,[e,0,0]))-f(addv(p,[-e,0,0])),f(addv(p,[0,e,0]))-f(addv(p,[0,-e,0])),f(addv(p,[0,0,e]))-f(addv(p,[0,0,-e]))]); };
    const quad=(nm,ps)=>Object.keys(ps).forEach(k=>{ const p=ps[k]; if(p[1]<2.9||p[2]<-0.01) A_(nm,'четверть',k+' = '+p.map(x=>x.toFixed(1)).join('; ')); });
    const square=(nm,P,sides,eSide)=>{ const [a,b,c,d]=sides.map(k=>P[k]); const L=[dst(a,b),dst(b,c),dst(c,d),dst(d,a)];
      if(Math.max(...L)-Math.min(...L)>1e-6) A_(nm,'фигура','стороны не равны: '+L.map(x=>x.toFixed(2)).join(', '));
      if(eSide!=='rh'&&!near(ang(sub(b,a),sub(d,a)),90,1e-4)) A_(nm,'фигура','угол при '+sides[0]+' не прямой'); return L[0]; };
    const kinds={perp:[null],apex:['iso','eq','rt','sq'],fig:['sqD','sqS','eq','iso','rect','rhomb','par','parR'],tsph:['sph','hem'],tcone:['cone','cyl'],ttor:['lem','tor','tory'],lsurf:['cone','sph','lem','tor'],proj:['sphcyl','hemcyl','conecyl','torcyl','ycyls','ycylc','lemfc','prism','torYprism'],csph:['sc','cc','yy'],pl:['cs','tc','ts','lc','ls'],esph:['cyl','cone','xcyl']};
    for(const ty in kinds) for(const kd of kinds[ty]) for(let s=1;s<=N;s++){ const nm=ty+(kd?':'+kd:'')+' #'+s; let q;
      try{ q=RK3GEN.make(ty,s,s%3===0,kd||undefined); }catch(e){ A_(nm,'генератор','ошибка: '+e.message); continue; }
      if(!q){ A_(nm,'генератор','нет задачи'); continue; }
      const q2=RK3GEN.make(ty,s,s%3===0,kd||undefined); if(q2.answer!==q.answer||q2.cond!==q.cond) A_(nm,'номер','один номер — разные задачи');
      if(!q.steps||q.steps.length<3||q.steps.some(x=>!x.t||!x.it)) A_(nm,'шаги','мало шагов или пустой шаг');
      try{ const svg=RK3P.figHTML(q,'sol'); if(!/<svg/.test(svg)) A_(nm,'чертёж','нет svg'); }catch(e){ A_(nm,'чертёж','ошибка: '+e.message); }
      const M=q.meta;
      if(ty==='perp'){ const a=[q.coords['a: 1'],q.coords['a: 2']]; if(dLine(M.D,a[0],a[1])>1e-6) A_(nm,'перпендикуляр','D не на a');
        if(!near(dot(sub(M.A,M.D),sub(a[1],a[0])),0,1e-6)) A_(nm,'перпендикуляр','AD не ⟂ a'); if(!near(q.ans,dLine(M.A,a[0],a[1]),1e-6)) A_(nm,'ответ','|AD| ≠ расстояние до a'); quad(nm,{A:M.A,D:M.D}); }
      if(ty==='apex'){ const a=M.lines.a, b=M.lines.b, P=Object.assign({A:M.A},M.V), K=M.K;
        if(dLine(M.A,a[0],a[1])>1e-6) A_(nm,'вершина','A не на a'); if(dLine(K,b[0],b[1])>1e-6) A_(nm,'вершина','K не на b');
        if(!near(dot(sub(M.A,K),sub(b[1],b[0])),0,1e-6)) A_(nm,'вершина','AK не ⟂ b');
        ['B',kd==='sq'?'D':'C'].forEach(k=>{ if(dLine(P[k],b[0],b[1])>1e-6) A_(nm,'вершина',k+' не на b'); });
        const B=P.B, C=kd==='sq'?P.D:P.C; if(dst(addv(B,C),mul(K,2))>1e-6) A_(nm,'середина','K не середина основания (диагонали)');
        const h=dst(M.A,K); if(!near(h,M.h,1e-6)) A_(nm,'высота','|AK| ≠ h');
        if(kd==='iso'&&!near(dst(M.A,B),q.k*h,1e-6)) A_(nm,'фигура','боковая ≠ k·AK');
        if(kd==='eq'&&(!near(dst(M.A,B),dst(B,C),1e-6)||!near(dst(M.A,C),dst(B,C),1e-6))) A_(nm,'фигура','не равносторонний');
        if(kd==='rt'&&(!near(ang(sub(B,M.A),sub(C,M.A)),90,1e-4)||!near(dst(M.A,B),dst(M.A,C),1e-6))) A_(nm,'фигура','не прямоугольный равнобедренный');
        if(kd==='sq') square(nm,P,['A','B','C','D']);
        if(!near(q.ans,dst(B,C),1e-6)) A_(nm,'ответ','ответ ≠ |BC|'); quad(nm,P); }
      if(ty==='fig'){ const a=M.lines.a, P=Object.assign({A:M.A},M.V), on=(k,l)=>{ if(dLine(P[k],l[0],l[1])>1e-6) A_(nm,'вершина',k+' не на своей прямой'); };
        if(kd==='par'||kd==='parR'){ const b=M.lines.b; on('A',a); on('D',a); on('B',b); on('C',b);
          if(ang(sub(a[1],a[0]),sub(b[1],b[0]))>1e-4&&ang(sub(a[1],a[0]),sub(b[1],b[0]))<180-1e-4) A_(nm,'параллельность','a ∦ b');
          if(kd==='par') square(nm,P,['A','B','C','D']); else { const L=[dst(P.A,P.B),dst(P.C,P.D)], W=[dst(P.B,P.C),dst(P.D,P.A)];
            if(!near(L[0],L[1],1e-6)||!near(W[0],W[1],1e-6)||!near(ang(sub(P.B,P.A),sub(P.D,P.A)),90,1e-4)) A_(nm,'фигура','не прямоугольник');
            if(!near(dst(P.A,P.C),q.L,1e-6)||!near(dst(P.B,P.D),q.L,1e-6)) A_(nm,'фигура','диагональ ≠ L'); }
          if(!near(q.ans,kd==='par'?dst(P.A,P.B):dst(P.A,P.D),1e-6)) A_(nm,'ответ','не та длина'); }
        else { const d=dLine(M.A,a[0],a[1]);
          if(kd==='sqD'||kd==='rhomb'){ on('B',a); on('D',a); const s=square(nm,P,['A','B','C','D'],kd==='rhomb'?'rh':null);
            if(kd==='rhomb'&&!near(dst(P.A,P.C)/dst(P.B,P.D),q.k,1e-6)) A_(nm,'фигура','AC : BD ≠ k'); if(!near(q.ans,s,1e-6)) A_(nm,'ответ','≠ сторона'); }
          if(kd==='sqS'){ on('B',a); on('C',a); const s=square(nm,P,['A','B','C','D']); if(!near(q.ans,s,1e-6)) A_(nm,'ответ','≠ сторона'); }
          if(kd==='eq'){ on('B',a); on('C',a); if(!near(dst(P.A,P.B),dst(P.B,P.C),1e-6)||!near(dst(P.A,P.C),dst(P.B,P.C),1e-6)) A_(nm,'фигура','не равносторонний'); }
          if(kd==='iso'){ on('B',a); on('C',a); if(!near(dst(P.A,P.B),dst(P.A,P.C),1e-6)) A_(nm,'фигура','не равнобедренный'); if(!near(dst(P.B,P.C),q.k*d,1e-6)) A_(nm,'фигура','основание ≠ k·высота'); }
          if(kd==='rect'){ on('B',a); on('C',a); if(!near(ang(sub(P.A,P.B),sub(P.C,P.B)),90,1e-4)||!near(ang(sub(P.A,P.D),sub(P.C,P.D)),90,1e-4)) A_(nm,'фигура','не прямоугольник');
            if(!near(dst(P.B,P.C),q.k*dst(P.A,P.B),1e-6)) A_(nm,'фигура','BC ≠ k·AB'); } }
        quad(nm,P); }
      if(ty==='tsph'||ty==='tcone'||ty==='ttor'){ const s=q.surf, f=F(s), Ap=q.A; if(!f){ A_(nm,'поверхность','неизвестна'); continue; }
        if(Math.abs(f(Ap))>1e-6) A_(nm,'касательная','A не на поверхности: '+f(Ap));
        const n=G(f,Ap); if(nrm(crs(n,un(q.n)))>1e-3) A_(nm,'касательная','n ∦ нормали поверхности');
        if(Math.abs(q.h[2])>1e-9) A_(nm,'касательная','h не горизонталь'); if(Math.abs(q.f[1])>1e-9) A_(nm,'касательная','f не фронталь');
        if(Math.abs(dot(q.n,q.h))>1e-6||Math.abs(dot(q.n,q.f))>1e-6) A_(nm,'касательная','n не ⟂ h или f');
        if(n[1]<.2) A_(nm,'видимость','A не видна спереди'); if(q.view==='1'&&n[2]<.2) A_(nm,'видимость','A не видна сверху');
        if((s.k==='sph'||s.k==='hem')&&dLine(s.O,Ap,addv(Ap,q.n))>1e-4) A_(nm,'нормаль','не через центр сферы');
        if((s.k==='tor'||s.k==='lem')&&(dLine(q.S,Ap,addv(Ap,q.n))>1e-3||!near(dst(q.S,Ap),s.r,1e-3))) A_(nm,'нормаль','не через центр образующей дуги');
        if(s.k==='hem'&&Ap[2]<s.O[2]) A_(nm,'касательная','A вне полусферы');
        if(!q.th||!q.th.q||!q.th.a) A_(nm,'теория','нет вопроса теории'); }
      /* 02.12: конус — порядок без круга: сначала h и f плоскости (SA, t), f — через точку K = f ∩ t на основании, потом n″ ⟂ f″ */
      if(ty==='tcone'&&q.surf.k==='cone'){ const s=q.surf, Ap=q.A, fu=un(q.f), K=addv(Ap,mul(fu,(s.O[2]-Ap[2])/fu[2]));
        const rad=un([Ap[0]-s.O[0],Ap[1]-s.O[1],0]), B=addv(s.O,mul(rad,s.R));
        if(Math.abs(dot(sub(K,B),rad))>1e-6) A_(nm,'конус','K = f ∩ основание не на касательной t в B');
        const iF=q.steps.findIndex(x=>/f″ = A″K″/.test(x.t)), iN=q.steps.findIndex(x=>/n″ ⟂ f″/.test(x.t));
        if(iF<0||iN<0||iN<iF) A_(nm,'конус','n″ ⟂ f″ раньше, чем построена f (шаги '+iF+', '+iN+')'); }
      /* вопросы шага: прогноз, «почему так?» на шаге разбора, найди ошибку — по 3 варианта, разные */
      { const T=RK3GEN.TOPICS.find(t=>t.id===ty), Qs=RK3GEN.QS[ty], V=(x)=>typeof x==='function'?x(q):x;
        if(!Qs) A_(nm,'вопросы','нет вопросов шага');
        else ['pre','why','fin'].forEach(k=>{ const Q=Qs[k]; if(!Q){ A_(nm,'вопросы','нет '+k); return; } const o=V(Q.o);
          if(!V(Q.q)||!V(Q.e)||!Array.isArray(o)||o.length!==3||new Set(o).size!==3) A_(nm,'вопросы',k+': нужно 3 разных варианта и пояснение');
          if(k==='why'){ const kk=Q.k(q); if(!(kk>=0&&kk<q.steps.length)) A_(nm,'вопросы','why на шаге '+kk+' из '+q.steps.length); } }); }
      if(ty==='lsurf'){ const f=F(q.surf), [P1,P2]=q.line; if(!(q.pts.length===2||(q.surf.k==='tor'&&q.pts.length===4))) A_(nm,'точки','их '+q.pts.length);
        q.pts.forEach((p,i)=>{ if(dLine(p,P1,P2)>1e-6) A_(nm,'точки',i+' не на прямой'); if(Math.abs(f(p))>1e-4) A_(nm,'точки',i+' не на поверхности: '+f(p)); });
        if(!q.steps.some(x=>x.drop==='la')) A_(nm,'видимость','нет шага видимости прямой'); }
      if(['proj','csph','pl','esph'].includes(ty)){ const [S1,S2]=q.surfs, f1=F(S1), f2=F(S2), pts=q.tr.flat();
        for(let i=0;i<pts.length;i+=7){ const p=pts[i]; if(f1&&Math.abs(f1(p))>.02) { A_(nm,'линия','точка не на поверхности 1: '+f1(p).toFixed(3)); break; } if(f2&&Math.abs(f2(p))>.02){ A_(nm,'линия','точка не на поверхности 2: '+f2(p).toFixed(3)); break; } }
        if(ty==='csph'){ const Q=q.Q, d=un(S1.d), w=sub(Q,S1.Q); if(nrm(sub(w,mul(d,dot(w,d))))>1e-6) A_(nm,'сферы','Q не на оси цилиндра');
          if(S2.k==='sph'){ const c=sub(S2.O,Q); if(Math.abs(dot(c,d))>1e-6) A_(nm,'сферы','QO не ⟂ оси цилиндра'); if(Math.abs(c[1])>1e-6||Math.abs(d[1])>1e-6) A_(nm,'сферы','оси не в плоскости ∥ π₂'); } }
        if(!q.th) A_(nm,'теория','нет вопроса теории'); } }
    /* билет */
    for(let s=1;s<=N;s++){ const nm='билет #'+s, qs=RK3GEN.ticket(s); if(qs.length!==3){ A_(nm,'состав','задач '+qs.length); continue; }
      const [a,b,v]=qs; if(a.L!=='А'||b.L!=='Б'||v.L!=='В') A_(nm,'состав','порядок А, Б, В');
      if(!['fig','apex'].includes(a.type)) A_(nm,'лист 1','А — не фигура на прямой: '+a.type);
      if(!RK3GEN.MAIN.filter(T=>T.g==='B').map(T=>T.id).includes(b.type)) A_(nm,'лист 2','Б — не касательная: '+b.type);   /* 09.12: типы Б — все шаги группы B генератора (с tocyl) */
      if(!['lsurf','proj','pl','csph','esph','monge'].includes(v.type)) A_(nm,'лист 2','В — не пересечение: '+v.type);
      if(JSON.stringify(b.given)!==JSON.stringify(v.given)) A_(nm,'лист 2','у Б и В разные чертежи «дано»');
      const surfs=v.surfs||[v.surf]; if(!surfs.includes(b.surf)) A_(nm,'лист 2','точка A не на поверхности задачи В');
      const other=v.surfs?v.surfs.find(x=>x!==b.surf):null; if(other){ const fo=F(other); if(fo&&fo(b.A)<2) A_(nm,'лист 2','A внутри второго тела'); }
      if(!b.th||!v.th) A_(nm,'теория','у Б или В нет вопроса теории');
      const pr=RK3P.prnTicket(qs,'1'); if(pr.length!==2||!/Б\)/.test(pr[1].cond)||!/В\)/.test(pr[1].cond)) A_(nm,'печать','билет не на двух листах'); }
    /* прогресс: все шаги в одном плане (вместе 90 %), шагов «сверх плана» нет — fix1 (09.12): шаги по билетам кафедры в конце плана.
       Состав и порядок на сайте — те же, что на сервере (gen.js), иначе номера шагов разойдутся */
    if(RK3P.EXTRA.length!==0) A_('путь','состав','шаги сверх плана: '+RK3P.EXTRA.map(T=>T.id).join(','));
    if(RK3P.MAIN.map(T=>T.id).join()!==RK3GEN.MAIN.map(T=>T.id).join()) A_('путь','состав','сайт и сервер расходятся: '+RK3P.MAIN.map(T=>T.id).join()+' / '+RK3GEN.MAIN.map(T=>T.id).join());
    /* 02.12: от простого к сложному — фигура на прямой (перпендикуляр + откладывание) раньше вершины на другой прямой */
    { const ids=RK3P.MAIN.map(T=>T.id).join(','); if(ids!=='perp,fig,apex,tsph,tcone,ttor,lsurf,proj,pl,csph,esph,figx,tocyl,lsx,monge') A_('путь','порядок',ids); }
    /* повтор: 1–3–7–16–35 по чистым решениям подряд, «не сошлось» — завтра, не пройденный шаг — без срока */
    { const D=RK3P._.dueDay, d0=1000, c=(st,want,nm)=>{ const g=D(st); if(g!==want) A_('повтор',nm,'срок '+g+' вместо '+want); };
      c({},null,'не пройден'); c({sol:1,w:d0},d0+1,'после разбора'); c({sol:1,w:d0,r:[[d0+1,1,0]]},d0+4,'1 чистое'); c({sol:1,w:d0,r:[[d0+1,1,0],[d0+4,1,0]]},d0+11,'2 чистых');
      c({sol:1,w:d0,r:[[d0+1,1,0],[d0+4,0,0]]},d0+5,'не сошлось'); c({sol:1,w:d0,r:[[d0+1,1,2]]},d0+2,'с подсказкой');
      { const g=D({sol:1}), t=Math.floor((Date.now()-new Date().getTimezoneOffset()*60000)/864e5); if(!(g!=null&&g<=t)) A_('повтор','пройден раньше','без дня разбора срок '+g+' — не наступает никогда'); } }
    /* первое предложение шага — действие */
    { const [a,b]=RK3P._.lead('Через A — горизонталь h (h″ ∥ x, h′ ⟂ a′). Плоскость Γ перпендикулярна a.'); if(a!=='Через A — горизонталь h (h″ ∥ x, h′ ⟂ a′).'||b!=='Плоскость Γ перпендикулярна a.') A_('шаг','действие','первое предложение: '+a); }
    RK3GEN.MAIN.filter(T=>T.g!=='A').forEach(T=>{ if(!T.th||!T.th.q||!T.th.a||!T.th.a.length) A_('шаг '+T.id,'теория','нет теории к билету'); });
    return out; },N);
  r.forEach(x=>add(...x));
  /* экраны */
  const chk=async(hash,fn,what)=>{ await page.goto(URL+'new/'+hash); await page.waitForTimeout(900); const res=await page.evaluate(fn); if(res) add('Экран '+what,'вид',res);
    const w=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth); if(w>1) add('Экран '+what,'прокрутка вбок',w+' px'); };
  /* 03.12 (вечер): завеса снята, продажа включена. Гость видит план; шаг 1 открыт без входа (05.12), остальные шаги
     и пробный РК3 — замок «Открыть доступ» со ссылкой на страницу оплаты; задач и чертежей закрытых шагов на странице нет */
  await chk('#/ng/rk3',()=>{ const N=RK3P.MAIN.length, L=document.querySelectorAll('.rkq-steps li.lock').length, inl=document.querySelectorAll('.rkq-steps .rk3-li-in').length, so=document.querySelectorAll('.rkq-steps .rk3-li-soon').length;
    return document.querySelector('.rk3-veil')?'осталась завеса':L!==N?'замков '+L+' (нужно '+(N-1)+' шагов + пробный РК3; шаг 1 открыт без входа)':inl!==0?'«со входом» '+inl+' (шаг 1 теперь без входа)':so?'«скоро» при включённой продаже: '+so:null; },'план РК3 гостю');
  /* 03.12: без доступа план под блюром, синяя плашка со ссылкой на оплату, глаз «Коснитесь для предпросмотра»; касание — предпросмотр */
  await chk('#/ng/rk3',()=>{ const w=document.querySelector('.rk3-wall'); if(!w) return 'нет стены без доступа'; if(w.classList.contains('pv')) return 'предпросмотр включён сам';
    if(!w.querySelector('.rk3-wall-card a[href$="/ng/rk3/buy"]')) return 'нет ссылки на оплату'; if(!/Коснитесь для предпросмотра/.test(w.innerText)) return 'нет «Коснитесь для предпросмотра»';
    /* 05.12 (решение автора по п. 23): блюр остаётся, но план читаем без касания — все шаги и пробный РК3 в карточке, шаг 1 — ссылкой «бесплатно» */
    const pl=w.querySelectorAll('.rk3-wall-plan li'); if(pl.length!==RK3P.MAIN.length+1) return 'в карточке план из '+pl.length+' пунктов, нужно '+(RK3P.MAIN.length+1);
    if(!w.querySelector('.rk3-wall-plan li.free a[href$="/ng/rk3/p/perp"]')) return 'в плане шаг 1 не ведёт на бесплатный шаг';
    if(document.documentElement.scrollHeight>innerHeight+2) return 'стена не влезает в экран: '+document.documentElement.scrollHeight+' > '+innerHeight;
    w.querySelector('[data-rk3peek]').click(); return w.classList.contains('pv')?null:'касание не включило предпросмотр'; },'стена РК3 гостю');
  /* 05.12 (аудит п. 20): шаг 1 гостю открыт целиком без входа — задача с сервера, вопрос-прогноз, без карточки «Войди» */
  await chk('#/ng/rk3/p/perp',()=>new Promise(r=>setTimeout(()=>r(document.querySelector('.gp-bar')&&document.querySelector('[data-qkey="pre"]')&&!document.querySelector('.rk3-join')?null:'шаг 1 не открылся гостю без входа'),1500)),'шаг 1 гостю');
  await chk('#/ng/rk3/p/apex',()=>document.querySelector('.rk3-lock a[href$="/ng/rk3/buy"]')&&!document.querySelector('.gp-bar,.rk3-fig')?null:'нет «Открыть доступ» (или шаг открылся)','шаг 3 гостю');
  await chk('#/ng/rk3/x',()=>document.querySelector('.rk3-lock a[href$="/ng/rk3/buy"]')&&!document.querySelector('.rkp-fw[data-go]')?null:'пробный РК3 без доступа: нет «Открыть доступ» или открылся','пробный РК3 гостю');
  await page.evaluate(t=>{ localStorage.setItem('lk_tok',t); sessionStorage.clear(); },S.token);
  /* вошёл без доступа: шаг 1 открыт, остальное — «Открыть доступ» */
  await chk('#/ng/rk3/p/perp',()=>new Promise(r=>setTimeout(()=>r(document.querySelector('.gp-bar')&&document.querySelector('[data-qkey="pre"]')?null:'шаг 1 не загрузился вошедшему'),1500)),'шаг 1 у вошедшего');
  await chk('#/ng/rk3/p/fig',()=>document.querySelector('.rk3-lock a[href$="/ng/rk3/buy"]')&&!document.querySelector('.gp-bar')?null:'шаг 2 открылся без доступа (или нет «Открыть доступ»)','шаг 2 у вошедшего');
  /* вошёл без доступа → страница доступа: цены 1 / 5 / 10, неверный код — ошибка, верный — доступ открыт */
  await page.evaluate(t=>{ localStorage.setItem('lk_tok',t); sessionStorage.clear(); },S.token);   /* как кабинет (lk/store.js): токен без кавычек */
  /* 03.12: тарифы — «только я» и группа из 5 (10 мест сняты), у группы честная скидка против 5 × «только я»; даты конца доступа нет */
  await chk('#/ng/rk3/buy',()=>{ const p=[...document.querySelectorAll('[data-rk3plan]')].map(x=>x.dataset.rub).sort((a,b)=>a-b).join(','), t=document.querySelector('#view').innerText;
    return p!=='199,499'?'цены: '+p:/995|−\d+\s*%/.test(t)?'зачёркнутая цена или «−N %» (решение автора 05.12: честное «дешевле, чем 5 × 199 ₽»)':!/дешевле, чем 5 × 199 ₽/.test(t)?'нет «дешевле, чем 5 × 199 ₽»':/10 человек|до \d+ (февраля|июля)/.test(t)?'тариф на 10 или дата конца доступа':!document.querySelector('.rk3-tars~.rk3-cta[data-rk3buy="rk3_5"]')?'нет кнопки «Оплатить» с группой по умолчанию':null; },'страница доступа');
  const enter=k=>page.evaluate(k=>{ document.getElementById('rk3CodeIn').value=k; document.querySelector('[data-rk3code] button').click(); },k);
  await enter('RK3-2222-2222-2222'); await page.waitForTimeout(1500);
  if(!(await page.evaluate(()=>(document.querySelector('[data-rk3code] .rk3-err')||{}).textContent||''))) add('Экран доступ','код','неверный код — без ошибки');
  await enter(S.code.toLowerCase().replace(/-/g,' ')); await page.waitForTimeout(800);
  if(!(await page.evaluate(()=>!!document.querySelector('.rk3-on,.rk3-ok')))) add('Экран доступ','код','верный код не открыл доступ: '+await page.evaluate(()=>(document.querySelector('[data-rk3code] .rk3-err')||{}).textContent));
  /* покупка без автора: «Оплатить 499 ₽» → ЮKassa (СБП) → оплачено → возврат → «Оплачено ✓», доступ и 4 одноразовых промокода */
  await page.evaluate(t=>{ localStorage.setItem('lk_tok',t); sessionStorage.clear(); },S.buyer);
  await page.goto(URL+'new/#/ng/rk3/buy'); await page.reload(); await page.waitForTimeout(1500);   /* другой аккаунт — как после входа: страница заново */
  await chk('#/ng/rk3/buy',()=>document.querySelector('[data-rk3buy="rk3_5"]')&&!document.querySelector('.rk3-on')?null:'нет кнопки «Оплатить» у группы из 5 (или доступ уже есть)','покупка: кнопки оплаты');
  /* 05.12, решение автора: без почты оплата не начинается (чек, 422-ФЗ) */
  { const r=await page.evaluate(()=>new Promise(res=>{ const m=document.querySelector('#rk3Mail'); if(!m) return res('нет поля «Почта для чека»'); m.value='';
      document.querySelector('[data-rk3buy="rk3_5"]').click(); setTimeout(()=>res(/почту/.test((document.querySelector('[data-rk3payerr]')||{}).textContent||'')?null:'без почты нет просьбы указать почту'),600); }));
    if(r) add('Покупка','почта',r); if(Object.keys(S.Y.P).length) add('Покупка','почта','платёж создан без почты'); }
  await page.evaluate(()=>{ window.__go=null; document.querySelector('#rk3Mail').value='buyer@example.ru'; const b=document.querySelector('[data-rk3buy="rk3_5"]'); b.click(); }); await page.waitForTimeout(1500);
  { const ids=Object.keys(S.Y.P); if(ids.length!==1) add('Покупка','платёж','создано платежей: '+ids.length); else {
      const x=S.Y.P[ids[0]]; if(x.amount.value!=='499.00'||x.body.payment_method_data.type!=='sbp') add('Покупка','платёж','сумма '+x.amount.value+', способ '+JSON.stringify(x.body.payment_method_data));
      if(!(x.body.receipt&&x.body.receipt.customer.email==='buyer@example.ru')) add('Покупка','чек','в платеже нет почты для чека');
      x.status='succeeded'; x.paid=true; } }
  await page.goto(URL+'new/#/ng/rk3/paid'); await page.waitForTimeout(3500);
  { const r=await page.evaluate(()=>({h:(document.querySelector('.rkq-th h1')||{}).textContent,n:document.querySelectorAll('.rk3-cd').length,on:!!document.querySelector('.rk3-ok')}));
    if(!/Оплачено/.test(r.h||'')||r.n!==4||!r.on) add('Покупка','возврат с оплаты','заголовок «'+r.h+'», промокодов '+r.n+', доступ '+r.on); }
  /* 01.12 (вечер): план — большая плашка и ровно N шагов (9 типов + пробный РК3), без дополнительных блоков и слова «билет» */
  await chk('#/ng/rk3',()=>{ const n=document.querySelectorAll('.rkq-steps li').length, extra=document.querySelectorAll('.rk3-ext,.rk3-prn,.rkp-more,.lrn-open').length, txt=document.querySelector('#view').innerText;
    /* fix1 (09.12): новые шаги — в общем плане, пометка «new» внутри строки (до 16.12), блока «Новое» нет; сообщение — под синим блоком, с крестиком */
    const N=RK3P.MAIN.length+1, nw=[...document.querySelectorAll('.rkq-steps .rkq-nw')], nn=document.querySelector('[data-rk3nn]'), on=Date.now()<Date.UTC(2026,11,16,21,0);
    if(document.querySelector('.rkq-new')) return 'остался отдельный блок «Новое»';
    const want=['figx','tocyl','lsx','monge'].filter(id=>RK3P.MAIN.some(T=>T.id===id)).length;   /* новые шаги, которые есть в плане */
    if(on&&nw.length!==want) return 'пометок «new» '+nw.length+' (нужно '+want+')';
    for(const x of nw){ const a=x.closest('a').getBoundingClientRect(), r=x.getBoundingClientRect(); if(r.left<a.left||r.right>a.right||r.top<a.top||r.bottom>a.bottom) return 'пометка «new» вылезает за строку'; }
    if(on&&(!nn||nn.closest('.rkq-hero')||!nn.querySelector('[data-rk3nnx]'))) return 'сообщение о новых шагах: нет, внутри синего блока или без крестика';
    return n!==N?'шагов '+n+' (нужно '+(N-1)+' + пробный РК3)':document.querySelector('.rkq-steps li.lock')?'замки при доступе':extra?'лишние блоки на плане: '+extra:/билет/i.test(txt)?'на плане есть слово «билет»':null; },'план РК3');
  /* 05.12, скорость: встроенный снимок плана (мгновенный первый показ, tools/rk3-snap.js) — те же шаги, что у живого плана */
  await chk('#/ng/rk3',()=>{ const t=document.getElementById('rk3snap0'); if(!t) return 'нет встроенного снимка плана';
    const T=x=>[...x.querySelectorAll('.rkq-steps li:not(.rk3-buyrow) b')].map(b=>b.textContent.trim()).join('|'), d=document.createElement('div'); d.innerHTML=t.innerHTML;
    const a=T(d), b=T(document.getElementById('view')); return a&&a===b?null:'снимок плана устарел — запусти node tools/rk3-snap.js'; },'план: встроенный снимок');
  /* 05.12 (критика): плашка cookie не закрывает низ плана — последний шаг докручивается выше неё */
  await chk('#/ng/rk3',()=>new Promise(res=>{ if(!document.querySelector('.ckn')&&window.CONSENT) window.CONSENT.reset();
    setTimeout(()=>{ const c=document.querySelector('.ckn'); if(!c) return res(null); scrollTo(0,1e6);
      setTimeout(()=>{ const L=[...document.querySelectorAll('.rkq-steps li')].pop(); res(L&&L.getBoundingClientRect().bottom>c.getBoundingClientRect().top+1?'плашка cookie закрывает низ плана':null); },400); },300); }),'план: плашка cookie');
  /* 02.12: шаг — условие с вопросом-прогнозом → разбор («почему так?» на ключевом шаге) → «Главное», найди ошибку, без «Ответа» */
  await chk('#/ng/rk3/p/apex',()=>{ const N=+(document.querySelector('.gp-bar')||{}).getAttribute?.('aria-valuemax'); if(!N) return 'нет шагов';
    if(!/Условие/.test(document.querySelector('.gp-bar').innerText)) return 'первый экран — не условие';
    const pre=document.querySelector('[data-qkey="pre"]'); if(!pre||pre.querySelectorAll('[data-qa]').length!==3) return 'нет вопроса-прогноза на условии';
    pre.querySelector('[data-qa]').click(); if(!document.querySelector('.rk3-qe')) return 'нет пояснения после ответа';
    let why=0; for(let i=0;i<N;i++){ const b=document.querySelector('[data-sstep="1"]'); if(b) b.click(); if(document.querySelector('[data-qkey="why"]')) why++; }
    if(!why) return 'нет «почему так?» на шагах разбора';
    const t=document.querySelector('.rkp-solt').innerText; if(/Ответ\./.test(t)) return 'на последнем шаге — «Ответ»';
    if(!document.querySelector('[data-qkey="fin"]')) return 'нет «найди ошибку» в конце';
    return document.querySelector('.rk3-ans')&&/Главное/.test(document.querySelector('.rk3-ans').innerText)?null:'нет «Главного» на последнем шаге'; },'шаг «Вершина на другой прямой»');
  /* «Решу сам» на условии: шаг скрыт до «Сверить», подсказка — действие шага, в конце «Сошлось?» → повтор */
  await chk('#/ng/rk3/p/perp',()=>{ const N=+document.querySelector('.gp-bar').getAttribute('aria-valuemax');
    const ts=document.querySelector('[data-smode="try"]'); if(!ts) return 'нет «Решу сам» на условии'; ts.click();
    if(!document.querySelector('.rk3-sol.try')) return '«Решу сам» — не в режиме «реши сам»';
    /* критика 05.12: в «реши сам» есть данные, чтобы начертить задачу на листе 1 : 1 (координаты A и точек прямой a) */
    { const d=document.querySelector('.rk3-sol.try .rk3-dat'); if(!d||!d.open||!d.offsetParent||d.querySelectorAll('tbody tr').length<3) return '«Реши сам»: нет (или не видно) координат для чертежа на листе';
      /* 05.12: на телефоне таблица видна целиком, без прокрутки окна пояснения; данные — целые мм, неизвестное — «—» */
      const box=d.closest('.rkp-solt'), rs=d.querySelectorAll('tbody tr'), last=rs[rs.length-1];
      if(innerWidth<900&&box&&last.getBoundingClientRect().bottom>box.getBoundingClientRect().bottom+1) return '«Реши сам»: таблица данных обрезана окном пояснения';
      if([...d.querySelectorAll('td')].some(td=>/\d,\d/.test(td.textContent))) return '«Реши сам»: дробные данные в таблице ('+[...d.querySelectorAll('td')].map(x=>x.textContent).join(' ')+')'; }
    const hb=document.querySelector('[data-shint]'); if(!hb||!hb.offsetParent) return 'кнопка «Подсказка» не видна';
    const fig0=document.querySelector('.rk3-fig').innerHTML; const h=document.querySelector('[data-shint]'); if(!h) return 'нет подсказки'; h.click();
    if(!document.querySelector('.rk3-hint')) return 'подсказка не открылась';
    document.querySelector('.rk3-sol .rk3-fig').click(); if(!document.querySelector('[data-sreveal]')) return 'касание чертежа раскрыло шаг в «реши сам»';   /* критика 05.12 */
    const rv=document.querySelector('[data-sreveal]'); if(!rv) return 'нет «Сверить»'; rv.click(); if(document.querySelector('.rk3-fig').innerHTML===fig0) return '«Сверить» не показал построение';
    for(let i=0;i<N;i++){ const r=document.querySelector('[data-sreveal]'); if(r) r.click(); const b=document.querySelector('[data-sstep="1"]'); if(b) b.click(); }
    const r=document.querySelector('[data-sreveal]'); if(r) r.click();
    /* 05.12 (аудит п. 9, 14): у задачи А — ответ числом с допуском ±1,5 мм; мимо допуска — «расхождения», шаг не засчитан; в допуске — засчитан */
    const nf=document.querySelector('[data-snum]'); if(!nf) return 'нет поля ответа числом у задачи А';
    if(RK3P._.TOL!==1.5||!/±1,5 мм/.test(nf.textContent)) return 'допуск не ±1,5 мм (решение автора 05.12)';
    const ans=RK3P._.cur().sq.ans, inp=nf.querySelector('input'), go=v=>{ inp.value=v; nf.dispatchEvent(new Event('submit',{cancelable:true})); };
    const rd=()=>{ const st=JSON.parse(localStorage.getItem('nch2_rk3p')||localStorage.getItem('rk3p')||'{}'); return st.t&&st.t.perp||{}; };
    go(String(Math.round((ans+RK3P._.TOL+0.6)*10)/10).replace('.',','));
    { const t=rd(); if(t.ok) return 'ответ вне допуска засчитал шаг'; if(!t.r||t.r[t.r.length-1][1]!==0) return 'вне допуска не записано «не сошлось»: '+JSON.stringify(t.r); }
    /* 07.12 (H1 e2-socratic, docs/PREREG-2026-12-07.md): после ошибки — карточка без ответа, «Попробовать ещё раз» и «Показать решение» */
    const fc=document.querySelector('[data-labfail]'); if(!fc) return 'нет карточки ошибки (H1)';
    if(!fc.querySelector('[data-labretry]')||!fc.querySelector('[data-labreveal]')) return 'в карточке ошибки нет «Ещё раз» / «Показать решение»';
    if(fc.textContent.includes(String(Math.round(ans*10)/10).replace('.',','))) return 'карточка ошибки выдала ответ';
    if(!LABC.sent.some(x=>x.e==='fail'&&x.t==='perp'&&x.kind==='num'&&x.sd)) return 'нет события fail с вариантом';
    const n0=rd().r.length; fc.querySelector('[data-labretry]').click();
    const nf2=document.querySelector('[data-snum]'); if(!nf2) return '«Попробовать ещё раз» не вернул поле ответа';
    const inp2=nf2.querySelector('input'); inp2.value=String(Math.round((ans+5)*10)/10).replace('.',','); nf2.dispatchEvent(new Event('submit',{cancelable:true}));
    if(rd().r.length!==n0) return 'повтор того же варианта записан в журнал движка (должен быть только retry)';
    if(!LABC.sent.some(x=>x.e==='retry'&&x.t==='perp'&&x.ok===0&&x.n===1)) return 'нет события retry';
    if(LABC.sent.filter(x=>x.e==='res'&&x.t==='perp').length!==1) return 'повтор ушёл как res';
    const fc2=document.querySelector('[data-labfail]'); if(!fc2||!/Попытка 2/.test(fc2.textContent)) return 'после второй ошибки нет карточки «Попытка 2»';
    fc2.querySelector('[data-labreveal]').click();
    if(!LABC.sent.some(x=>x.e==='reveal'&&x.t==='perp')) return 'нет события reveal';
    if(!document.querySelector('.rk3-qe.no')) return 'нет сообщения «Есть расхождения» после «Показать решение»';
    return null; },'реши сам: мимо допуска');
  await chk('#/ng/rk3/p/perp',()=>{ const C=RK3P._.cur(), n0=(JSON.parse(localStorage.getItem('nch2_rk3p')||localStorage.getItem('rk3p')||'{}').t.perp.r||[]).length;
    C.self=null; C.num=null; C.lab={seed:C.seed,open:false,n:1,fb:'plain',kind:'num'}; C.redraw&&C.redraw();
    return new Promise(res=>setTimeout(()=>{ const nf=document.querySelector('[data-snum]'); if(!nf) return res('нет поля ответа');
      const inp=nf.querySelector('input'); inp.value=String(Math.round((C.sq.ans+0.4)*10)/10).replace('.',','); nf.dispatchEvent(new Event('submit',{cancelable:true}));
      const t=JSON.parse(localStorage.getItem('nch2_rk3p')||localStorage.getItem('rk3p')||'{}').t.perp;
      if((t.r||[]).length!==n0) return res('верный повтор записан в журнал движка');
      if(!LABC.sent.some(x=>x.e==='retry'&&x.t==='perp'&&x.ok===1&&x.n===2)) return res('нет retry ok=1');
      res(t.ok?null:'верный повтор того же варианта не засчитал шаг'); },400)); },'реши сам: верный повтор того же варианта (H1)');
  await chk('#/ng/rk3/p/perp',()=>{ const C=RK3P._.cur(); C.self=null; C.num=null; C.lab=null; /* как первая сверка нового варианта (не повтор) */ const N=C.sq.steps.length; C.k=N-1; C.rev={}; for(let i=0;i<N;i++) C.rev[i]=true; C.redraw&&C.redraw();
    return new Promise(res=>setTimeout(()=>{ const nf=document.querySelector('[data-snum]'); if(!nf) return res('нет поля ответа');
      const inp=nf.querySelector('input'); inp.value=String(Math.round((C.sq.ans+0.4)*10)/10).replace('.',','); nf.dispatchEvent(new Event('submit',{cancelable:true}));
      const st=JSON.parse(localStorage.getItem('nch2_rk3p')||localStorage.getItem('rk3p')||'{}'), t=st.t&&st.t.perp||{};
      res(t.ok&&t.r&&t.r[t.r.length-1][1]===1?null:'ответ в допуске не засчитал шаг: '+JSON.stringify(t)); },400)); },'реши сам: в допуске');
  /* Лаборатория обучения (new/lab.js, docs/LAB.md): исходы «Решу сам» уходят событиями; ветвь nudge — тихое предложение первой подсказки
     на скрытом шаге после долгого бездействия, раз на шаг; «Подсказать» открывает ту же подсказку; ветвь wait — без предложения */
  await chk('#/ng/rk3/p/perp',()=>new Promise(res=>{ if(!window.LABC||!window.LAB) return res('нет lab.js / lk/lib/lab.js');
    const S=LABC.sent; if(!S.some(x=>x.e==='start'&&x.t==='perp')) return res('нет события начала «Решу сам»');
    if(!S.some(x=>x.e==='res'&&x.t==='perp'&&x.ok===1&&x.h===1)) return res('нет исхода «сошлось» с числом подсказок: '+JSON.stringify(S.filter(x=>x.e==='res')));
    if(!S.some(x=>x.e==='res'&&x.t==='perp'&&x.ok===0)) return res('нет исхода «не сошлось»');
    const nb=document.querySelector('[data-snew]'); if(!nb) return res('нет «Другая задача этого типа»');
    localStorage.setItem('lab_force_e1-nudge','wait'); nb.click();
    setTimeout(()=>{ const C=RK3P.tutorCtx(); if(!C||C.mode!=='try') return res('не «Решу сам»');
      if(C.k<0){ const b=document.querySelector('[data-sstep="1"]'); if(b) b.click(); }
      LABC._tick(); LABC._idle(9999); LABC._tick();
      if(document.querySelector('.lab-nudge')) return res('ветвь wait: предложение показано');
      localStorage.setItem('lab_force_e1-nudge','nudge'); LABC._tick(); LABC._idle(10); LABC._tick();
      if(document.querySelector('.lab-nudge')) return res('предложение раньше порога бездействия');
      LABC._idle(9999); LABC._tick(); const n=document.querySelector('.lab-nudge');
      if(!n) return res('ветвь nudge: нет предложения на скрытом шаге');
      if(!document.querySelector('[data-sreveal]')) return res('предложение раскрыло шаг');
      if(!S.some(x=>x.e==='nudge')) return res('нет события «предложение показано»');
      n.querySelector('[data-lab="ok"]').click();
      setTimeout(()=>{ if(!document.querySelector('.rk3-hint')) return res('«Подсказать» не открыл подсказку');
        if(!S.some(x=>x.e==='nudge_ok')) return res('нет события «принято»');
        LABC._idle(9999); LABC._tick(); if(document.querySelector('.lab-nudge')) return res('предложение повторилось на том же шаге');
        localStorage.removeItem('lab_force_e1-nudge'); res(null); },300); },1500); }),'лаборатория: исходы и предложение подсказки');
  await chk('#/ng/rk3/p/tsph',()=>{ const N=+document.querySelector('.gp-bar').getAttribute('aria-valuemax'); for(let i=0;i<N;i++){ const b=document.querySelector('[data-sstep="1"]'); if(b) b.click(); }
    return document.querySelector('.rk3-th')?null:'нет теории на последнем шаге'; },'шаг «Касательная к сфере»');
  await chk('#/ng/rk3/x',()=>new Promise(res=>{ document.querySelector('.rkp-fw[data-go]').click(); setTimeout(()=>{ if(!document.querySelector('[data-open]')) return res('билет не пришёл с сервера'); const n=document.querySelectorAll('.rkp-xq').length, ls=document.querySelectorAll('.rk3-ls').length;
      document.querySelector('[data-open]').click(); setTimeout(()=>{ const th=document.querySelectorAll('.rk3-th').length, svg=document.querySelectorAll('.rkp-xq svg.dwg').length;
        if(!(n===3&&ls===2&&th===2&&svg===3)) return res('задач '+n+', листов '+ls+', теорий '+th+', чертежей '+svg);
        /* критика 05.12 (аудит п. 10): задача А — сверка числом (±1,5 мм), а не «Сошлось» на честное слово; Б и В — «Сошлось» */
        const fa=document.querySelector('[data-q="А"] [data-xnumf]'); if(!fa) return res('у задачи А нет сверки числом');
        if(document.querySelector('[data-q="А"] [data-self]')) return res('у задачи А осталась самооценка «Сошлось»');
        fa.querySelector('input').value='0,5'; fa.querySelector('button').click();
        setTimeout(()=>{ const r=document.querySelector('[data-q="А"] .rkp-selfr'); res(r&&/Не сошлось/.test(r.textContent)&&/по задаче/.test(r.textContent)?null:'неверное число А не дало «Не сошлось»: '+(r&&r.textContent)); },300); },300); },900); }),'пробный РК3');
  /* 02.12: репетитор РК3 (new/rk3tutor.js) — строка под шагом, окно, ответ; сервер этой проверки без модели → ответ из разбора */
  await chk('#/ng/rk3/p/apex',()=>new Promise(res=>{ const b=document.querySelector('[data-sstep="1"]'); if(b) b.click();
    if(!document.querySelector('.rk3t-row [data-rk3t="hint"]')!==!document.querySelector('[data-sreveal]')) return res('«Решу сам»: у скрытого шага нет «Подсказки репетитора»');
    const rv=document.querySelector('[data-sreveal]'); if(rv) rv.click();
    const ex=document.querySelector('.rk3t-row [data-rk3t="explain"]'); if(!ex) return res('нет строки репетитора под шагом');
    ex.click(); setTimeout(()=>{ const w=document.querySelector('.rk3t.on'), m=w&&w.querySelector('.rk3t-m.ai'), t=m?m.innerText:'';
      if(!w) return res('окно репетитора не открылось'); if(!/шаг 1 из/i.test(w.querySelector('[data-where]').textContent)) return res('в шапке не тот шаг: '+w.querySelector('[data-where]').textContent);
      if(!m||!m.classList.contains('loc')||!/Шаг 1/.test(t)) return res('без модели нет ответа из разбора: '+t.slice(0,120));
      if(w.querySelectorAll('.rk3t-ch').length<4) return res('мало подсказок-кнопок');
      if(document.querySelector('.mmg-b:not([hidden])')&&getComputedStyle(document.querySelector('.mmg-b')).display!=='none') return res('рядом второй помощник');
      RK3T.close(); res(null); },1500); }),'репетитор на шаге');
  /* «Покажи в 3D» без модели: открывается 3D задачи на этом шаге, окно репетитора уходит в сторону и возвращается после закрытия 3D */
  await chk('#/ng/rk3/p/perp',()=>new Promise(res=>{ const C=RK3P.tutorCtx(); if(!C||!C.d3) return res('у задачи нет 3D для репетитора'); if(C.go) C.go(1);
    setTimeout(()=>{ RK3T.ask('Покажи это в 3D'); setTimeout(()=>{ const t=document.querySelector('.t3d'), w=document.querySelector('.rk3t');
      if(!t) return res('3D не открылось по просьбе'); if(!w.classList.contains('park')) return res('окно репетитора закрывает 3D');
      /* 08.12: кнопки под ответом появляются, когда ответ допечатан (плавная печать) — ждём до 10 с */
      let n=0; const wb=()=>{ if(!document.querySelector('.rk3t-a.d3')){ if(++n<40) return setTimeout(wb,250); return res('нет кнопки «Показать в 3D» под ответом'); }
      t.querySelector('.t3d-x').click(); setTimeout(()=>{ res(w.classList.contains('park')||!w.classList.contains('on')?'репетитор не вернулся после 3D':null); RK3T.close(); },1200); }; wb(); },1500); },500); }),'репетитор: покажи в 3D');
  await chk('#/ng/rk3/x',()=>new Promise(res=>{ const g=document.querySelector('.rkp-fw[data-go]'); if(g) g.click(); setTimeout(()=>{ const n=document.querySelectorAll('[data-rk3t="L"]').length;
      if(n!==3) return res('кнопок «Спросить наставника» у задач билета: '+n); document.querySelector('[data-rk3t="L"][data-l="В"]').click();
      const w=document.querySelector('.rk3t.on'); res(w&&/задача В/.test(w.querySelector('[data-where]').textContent)&&w.querySelectorAll('.rk3t-tabs button').length===3?null:'окно билета: '+(w?w.querySelector('[data-where]').textContent:'не открылось')); RK3T.close(); },900); }),'репетитор в билете');
  /* 03.12: теория к билету (вопросы Б и В + определения, самопроверка), правила оформления, «Потренироваться ещё» на шаге */
  await chk('#/ng/rk3/t',()=>new Promise(res=>setTimeout(()=>{ const c=document.querySelectorAll('.rk3-thc').length, d=document.querySelectorAll('.rk3-def').length;
    if(c<6) return res('вопросов теории: '+c); if(d<15) return res('определений: '+d); const b=document.querySelector('.rk3-thc button'); if(!b) return res('нет кнопок у вопроса'); res(null); },1500)),'теория к РК3');
  await chk('#/ng/rk3/r',()=>/ГОСТ 2\.303/.test(document.querySelector('#view').innerText)&&/основн/i.test(document.querySelector('#view').innerText)&&document.querySelectorAll('[data-rchk]').length>=6?null:'нет правил оформления (линии ГОСТ 2.303, чек-лист перед сдачей)','как оформить РК3');
  await chk('#/ng/rk3/p/proj',()=>new Promise(res=>setTimeout(()=>{ const m=document.querySelector('.rk3-more'); res(m&&/ДЗ №4/.test(m.innerText)?null:'нет «Потренироваться ещё» со ссылкой на ДЗ №4'); },1500)),'шаг 8: ещё задачи');
  /* 03.12: Наставник — одно окно на РК2 и ДЗ. РК2: ответ из разбора без модели (у сервера проверки её нет), шаг в шапке, «Открыть шаг» */
  await chk('#/ng/rk2/p/ang',()=>new Promise(res=>{ const C=RKP.tutorCtx&&RKP.tutorCtx(); if(!C||C.kind!=='rk2') return res('нет контекста РК2'); C.go(1);
    setTimeout(()=>{ RK3T.ask('Почему так?'); setTimeout(()=>{ const w=document.querySelector('.rk3t.on'), m=w&&w.querySelector('.rk3t-m.ai'), t=m?m.innerText:'';
      if(!w) return res('окно наставника не открылось на РК2'); if(!/РК2 · .*шаг 2 из/.test(w.querySelector('[data-where]').textContent)) return res('шапка РК2: '+w.querySelector('[data-where]').textContent);
      if(!/Шаг 2/.test(t)) return res('РК2 без модели: нет ответа из разбора: '+t.slice(0,120));
      RK3T.close(); res(null); },1500); },400); }),'наставник на РК2');
  /* ДЗ: окно на варианте. 06.12 (один агент): у чертежа отвечает разбор (luka.js) без сервера — карточки «скоро» нет,
     поле ввода и кнопки по шагу видны сразу; сервер наставника нужен только фото и вопросам вне разбора */
  await chk('#/ng4/13',()=>new Promise(res=>{ const f=document.querySelector('.rk3t-fab:not([hidden])'); if(!f) return res('на варианте ДЗ нет кнопки «Спросить»'); f.click();
    setTimeout(()=>{ const w=document.querySelector('.rk3t.on'); if(!w) return res('окно не открылось на ДЗ'); if(!/ДЗ №4 · вариант 13/.test(w.querySelector('[data-where]').textContent)) return res('шапка ДЗ: '+w.querySelector('[data-where]').textContent);
      if(w.querySelector('[data-form]').hidden) return res('у чертежа ДЗ нет поля ввода'); if(!/Объясни шаг|Что делаем|Что тут дано/.test(w.querySelector('[data-chips]').innerText)) return res('нет кнопок по шагу: '+w.querySelector('[data-chips]').innerText.slice(0,120));
      RK3T.close(); res(null); },1500); }),'наставник на ДЗ');
  page.off('pageerror',onErr);
  errs.forEach(e=>add('РК3','ошибка JS',e));
  return bad; }
module.exports={rk3Check,_srv:rk3Server};
if(require.main===module){ (async()=>{ const http=require('http'), fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'..');
  const T={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'};
  const srv=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html'; const p=path.join(ROOT,f);
    if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end(); } r.writeHead(200,{'content-type':T[path.extname(p)]||'application/octet-stream'}); fs.createReadStream(p).pipe(r); });
  await new Promise(res=>srv.listen(0,'127.0.0.1',res)); const URL='http://127.0.0.1:'+srv.address().port+'/';
  const {chromium}=require('playwright'), br=await chromium.launch(), page=await br.newPage({viewport:{width:390,height:844}});
  await page.route(u=>!u.href.startsWith(URL),r=>r.abort());
  const n=+((process.argv.find(a=>a.startsWith('--n='))||'').slice(4))||30, t0=Date.now();
  const bad=await rk3Check(page,URL,{n}); await br.close(); srv.close();
  /* 05.12: после выреза чисел на сайте (blue.js) в текстах шагов нет обрывков и не съедены номера точек (tests/rk3-numchk.js) */
  { const r=require('./rk3-numchk').numchk(Math.max(10,n)); r.bad.forEach(v=>bad.push({name:'Тексты РК3 без чисел',rule:v.why,msg:v.where+' → '+v.after.slice(0,140)})); console.log('РК3 numchk: задач '+r.tasks+', текстов '+r.texts); }
  bad.forEach(b=>console.log('✗',b.name,'|',b.rule,'|',b.msg)); console.log('РК3: '+bad.length+' замечаний · '+Math.round((Date.now()-t0)/1000)+' с');
  process.exit(bad.length?1:0); })(); }
