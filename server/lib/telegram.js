/* Telegram: бот клуба — вход (подтверждение в чате) и напоминания. Только Bot API; данные от браузера не принимаются. */
'use strict';
/* Bot API. dev — без сети: сообщения складываются в outbox (видно на /dev/outbox) */
/* base — адрес Bot API: по умолчанию api.telegram.org; TG_API — посредник (relay/tg): из Yandex Cloud Telegram не открывается */
function botClient(o){ const {token,fetchImpl=fetch,dev,outbox}=o, base=String(o.base||'https://api.telegram.org').replace(/\/$/,'');
  async function api(method,body,opt){
    if(dev){ outbox&&outbox.push({to:'telegram',method,body,at:Date.now()}); if(body&&String(body.chat_id)==='403') return {ok:false,error_code:403,description:'Forbidden: bot can\'t initiate conversation'}; return {ok:true,result:{}}; }
    if(!token) return {ok:false,description:'бот не настроен'};
    /* из облака Telegram может не открываться: не ждём дольше 8 секунд, ошибку возвращаем как ответ, без токена в тексте */
    let r; try{ r=await fetchImpl(base+'/bot'+token+'/'+method,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout((opt&&opt.ms)||8000)}); }
    catch(e){ return {ok:false,description:'нет связи с '+base.replace(/^https?:\/\//,'')+' ('+String(e&&e.cause&&e.cause.code||e&&e.name||'ошибка')+')'}; }
    try{ return await r.json(); }catch(e){ return {ok:false,error_code:r.status}; } }
  return {api,send:(chat,text,extra)=>api('sendMessage',Object.assign({chat_id:chat,text,disable_web_page_preview:true},extra||{}))}; }
module.exports={botClient};
