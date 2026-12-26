/* Офлайн и скорость повторного захода.
   06.12: при установке кэшируется основной сайт /new/ (браузер уже скачал его — запрос берётся из HTTP-кэша), а не старый
   корневой index.html (4 МБ лишней загрузки у каждого нового посетителя). Без сети и без копии — переход на /new/.
   07.12, скорость: повторный заход показывается сразу из кэша, обновление качается в фоне и видно со следующего захода:
   · страница /new/ — сначала сеть (до 2,5 с), без сети — копия (09.12); файлы сайта (скрипты, стили, данные задач) — копия из кэша сразу,
     свежая версия — в фоне (stale-while-revalidate);
   · файлы с хэшем в имени (new/b/<хэш>.js|css — сборка tools/site-build.js), шрифты, картинки — только из кэша, если есть: их содержимое
     под этим адресом не меняется;
   · модули пульта, кабинета и голограммы (/me/, /lk/, /hands/ кроме vendor) и остальные страницы — как раньше: сначала сеть
     (иначе старые и новые файлы смешиваются), без сети — копия.
   · 25.12: список ниже — для несобранного сайта; на витрине сборка (tools/site-build.js, swList) ставит вместо отдельных ядер то, что страница
     действительно подключает: связки и поздние части new/b/<хэш>. Поэтому после первого же захода без сети открываются все разделы.
   Новая версия этого файла (C) стирает старый кэш целиком: страница и её файлы никогда не берутся из разных выпусков кэша. */
const C='nachert-v180';
self.addEventListener('install',e=>{ e.waitUntil(caches.open(C).then(c=>c.addAll(['./new/','./manifest.webmanifest','./icon-192.png','./apple-touch-icon.png','./kernel/dz.js','./kernel/prep.js','./prep/engine.js','./prep/x.js','./prep/x-b.js','./prep/t.js','./prep/base.js','./prep/sm.js','./prep/more.js','./prep/rest.js','./prep/space.js','./prep/plans.js','./prep/world.js','./dz/ng/lib.js','./dz/ng/1/variants.js','./dz/ng/1/method.js','./dz/ng/1/solver.js','./dz/ng/2/variants.js','./dz/ng/2/method.js','./dz/ng/2/solver.js','./dz/ng/3/variants.js','./dz/ng/3/method.js','./dz/ng/3/solver.js','./dz/ng/4/variants.js','./dz/ng/4/method.js','./dz/ng/4/surf.js?v=2','./dz/ng/4/solver.js?v=2','./dz/ng/5/variants.js','./dz/ng/5/method.js','./dz/ng/5/solver-cone.js','./dz/ng/5/solver.js','./dz/ig/2/variants.js','./dz/ig/3/variants.js','./dz/ig/3/method.js','./dz/ig/3/models.js','./dz/ig/4/variants.js','./dz/ig/4/method.js','./dz/ig/4/models.js','./dz/ig/4/steps.js','./dz/ig/5/variants.js','./dz/ig/5/method.js','./dz/ig/5/models.js','./dz/ig/8/variants.js','./dz/ig/8/method.js','./dz/ig/8/models.js','./kernel/sheet.js','./dz/deck.css','./dz/deck.js'])).then(()=>self.skipWaiting())); });
self.addEventListener('activate',e=>{ e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())); });
const put=(r,res)=>{ if(res&&res.ok&&res.type==='basic'){ const cp=res.clone(); caches.open(C).then(c=>c.put(r,cp)).catch(()=>{}); } return res; };
/* без сети и без копии: страница /new/ — копия /new/, другая страница — переход на /new/ */
const offline=(r,pth)=>caches.match(r).then(m=>{ if(m) return m; if(r.mode!=='navigate') return undefined;
  if(pth.startsWith('/new/')) return caches.match('./new/');
  return caches.match('./new/').then(n=>n?Response.redirect('./new/',302):caches.match('./index.html')); });
self.addEventListener('fetch',e=>{
  const r=e.request; if(r.method!=='GET'||new URL(r.url).origin!==location.origin) return;
  const u=new URL(r.url), pth=u.pathname;
  const page=r.mode==='navigate'||/\/(index\.html)?$/.test(pth);
  const fresh=/^\/(me|lk|hands)\//.test(pth)&&!/^\/hands\/vendor\//.test(pth);
  if(page&&/^\/new\/(index\.html)?$/.test(pth)){
    /* 09.12 (fix1): страница сайта — сначала сеть (73 КБ, мимо HTTP-кэша), копия — если сети нет или она не ответила за 2,5 с.
       Раньше копия отдавалась сразу, а свежая качалась в фоне: после выкладки исправления студент видел прошлую версию
       до следующего захода («починили — а у меня по-старому»). Файлы new/b/<хэш> по-прежнему из кэша — меняется только страница */
    const net=fetch(r.url,{cache:'no-cache'}).then(res=>{ if(res&&res.ok){ const cp=res.clone(); caches.open(C).then(c=>c.put('./new/',cp)).catch(()=>{}); } return res; });
    e.waitUntil(net.then(()=>{},()=>{}));
    const late=new Promise(ok=>setTimeout(ok,2500)).then(()=>caches.match('./new/')).then(m=>m||net);
    e.respondWith(Promise.race([net.then(res=>res&&res.ok?res:Promise.reject()),late]).catch(()=>caches.match('./new/').then(m=>m||net)).catch(()=>offline(r,pth)));
    return; }
  if(page||fresh){ e.respondWith((page?fetch(r.url,{cache:'no-cache'}):fetch(r)).then(res=>put(r,res)).catch(()=>offline(r,pth))); return; }
  if(/^\/new\/b\/[0-9a-f]{8,}\.(js|css)$/.test(pth)||/^\/(fonts|img|hands\/vendor)\//.test(pth)){
    /* содержимое по этому адресу не меняется */
    e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>put(r,res))).catch(()=>offline(r,pth))); return; }
  /* остальные файлы сайта: копия сразу, свежая — в фоне */
  const net=fetch(r).then(res=>put(r,res));
  e.waitUntil(net.then(()=>{},()=>{}));
  e.respondWith(caches.match(r).then(m=>m||net).catch(()=>offline(r,pth)));
});
