/* Офлайн: сначала сеть (чтобы обновления приходили), при отсутствии сети — копия из кэша.
   06.12: при установке кэшируется основной сайт /new/ (браузер уже скачал его — запрос берётся из HTTP-кэша), а не старый
   корневой index.html (4 МБ лишней загрузки у каждого нового посетителя). Без сети и без копии — переход на /new/. */
const C='nachert-v172';
self.addEventListener('install',e=>{ e.waitUntil(caches.open(C).then(c=>c.addAll(['./new/','./manifest.webmanifest','./icon-192.png','./apple-touch-icon.png','./kernel/dz.js','./kernel/prep.js','./prep/engine.js','./prep/x.js','./prep/x-b.js','./prep/t.js','./prep/base.js','./prep/sm.js','./prep/more.js','./prep/rest.js','./prep/space.js','./prep/plans.js','./prep/world.js','./dz/ng/lib.js','./dz/ng/1/variants.js','./dz/ng/1/method.js','./dz/ng/1/solver.js','./dz/ng/2/variants.js','./dz/ng/2/method.js','./dz/ng/2/solver.js','./dz/ng/3/variants.js','./dz/ng/3/method.js','./dz/ng/3/solver.js','./dz/ng/4/variants.js','./dz/ng/4/method.js','./dz/ng/4/surf.js','./dz/ng/4/solver.js','./dz/ng/5/variants.js','./dz/ng/5/method.js','./dz/ng/5/solver-cone.js','./dz/ng/5/solver.js','./dz/ig/2/variants.js','./dz/ig/3/variants.js','./dz/ig/3/method.js','./dz/ig/3/models.js','./dz/ig/4/variants.js','./dz/ig/4/method.js','./dz/ig/4/models.js','./dz/ig/4/steps.js','./dz/ig/5/variants.js','./dz/ig/5/method.js','./dz/ig/5/models.js','./dz/ig/8/variants.js','./dz/ig/8/method.js','./dz/ig/8/models.js','./kernel/sheet.js','./dz/deck.css','./dz/deck.js'])).then(()=>self.skipWaiting())); });
self.addEventListener('activate',e=>{ e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())); });
self.addEventListener('fetch',e=>{
  const r=e.request; if(r.method!=='GET'||new URL(r.url).origin!==location.origin) return;
  const pth=new URL(r.url).pathname;
  /* страницу — всегда свежую, мимо HTTP-кэша; так же — модули пульта, кабинета и голограммы (иначе старые и новые файлы смешиваются),
     кроме неизменных 22 МБ hands/vendor/ */
  const fresh=r.mode==='navigate'||/\/(index\.html)?$/.test(pth)||(/^\/(me|lk|hands)\//.test(pth)&&!/^\/hands\/vendor\//.test(pth));
  e.respondWith((fresh?fetch(r.url,{cache:'no-cache'}):fetch(r)).then(res=>{ if(res&&res.ok){ const cp=res.clone(); caches.open(C).then(c=>c.put(r,cp)); } return res; }).catch(()=>caches.match(r).then(m=>{ if(m) return m; if(r.mode!=='navigate') return undefined;
    /* страница без копии: в /new/ — копия /new/, иначе — переход на /new/ (относительные пути старой страницы с адресом /new/ не сработают) */
    if(pth.startsWith('/new/')) return caches.match('./new/');
    return caches.match('./new/').then(n=>n?Response.redirect('./new/',302):caches.match('./index.html')); })));
});
