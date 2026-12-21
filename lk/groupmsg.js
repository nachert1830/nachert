/* Кабинет: значок новых сообщений от преподавателя (группа преподавателя, server/lib/teacher; флаг TEACHER_PANEL).
   Без входа, без флага (/api/group/me → 404) или вне группы — ничего не показывает. Проверка — при открытии и при возврате на вкладку. */
(function(){ 'use strict';
var API=String(self.CLUB_API||self.LK_API||'').replace(/\/$/,''), last=0;
function tok(){ try{ var v=localStorage.getItem('lk_tok'); try{ return JSON.parse(v)||v||''; }catch(_){ return v||''; } }catch(e){ return ''; } }
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function paint(g){ var top=document.getElementById('tchMsg'), box=document.getElementById('tchBox');
  if(!g){ if(top) top.hidden=true; if(box) box.hidden=true; return; }
  var n=+g.unread||0, hd=document.querySelector('header.top'), av=document.getElementById('topAv');
  if(!top&&hd){ top=document.createElement('a'); top.id='tchMsg'; top.className='chip'; top.href='teacher/#group'; hd.insertBefore(top,av||null); }
  if(top){ top.hidden=!n; top.innerHTML='✉ Преподаватель <span class="badge">'+n+'</span>'; top.setAttribute('aria-label','Новых сообщений от преподавателя: '+n); }
  var me=document.querySelector('#v-me .idc');
  if(!box&&me){ box=document.createElement('a'); box.id='tchBox'; box.className='card'; box.href='teacher/#group'; box.style.cssText='display:flex;justify-content:space-between;align-items:center;gap:10px;text-decoration:none;color:inherit'; me.insertAdjacentElement('afterend',box); }
  if(box){ box.hidden=false; box.innerHTML='<span><b>Группа «'+esc(g.name)+'»</b><br><small>Сообщения преподавателю, объявления'+(g.named?', поимённый вид включён':'')+'</small></span>'+(n?'<span class="badge">'+n+'</span>':'<span aria-hidden="true">›</span>'); } }
function check(){ if(!API||!tok()||Date.now()-last<30e3) return; last=Date.now();
  fetch(API+'/api/group/me',{headers:{authorization:'Bearer '+tok()},cache:'no-store'}).then(function(r){ return r.ok?r.json():null; })
    .then(function(j){ paint(j&&j.group||null); }).catch(function(){}); }
document.addEventListener('visibilitychange',function(){ if(!document.hidden) check(); });
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',check); else check();
})();
