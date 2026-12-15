/* Список id записей пользователя внутри users (как askIds): вместо полного Scan таблицы на пользовательских путях.
   field — поле-список (sessIds, privIds), field+'V' — версия для условного обновления (CAS с повтором).
   Старая запись (поля нет) — не ошибка: add строит список один раз полным сканом (legacy), чтение без списка возвращает null — вызывающий сканирует как раньше. */
'use strict';
const CAP=100;
/* добавить id: legacy() → [id…] (скан для старых записей, вызывается только если списка ещё нет); keep(id) → Promise<bool> — оставить ли старый id (иначе выпадает) */
async function add(store,uid,field,id,o){ o=o||{}; const cap=o.cap||CAP;
  for(let i=0;i<5;i++){ const u=await store.get('users',uid); if(!u) return false;
    let ids=Array.isArray(u[field])?u[field].slice():null;
    if(!ids){ ids=o.legacy?(await o.legacy()).map(String):[]; }
    if(ids.indexOf(id)<0) ids.push(id);
    if(ids.length>cap&&o.keep){ const ok=await Promise.all(ids.map(x=>x===id?true:o.keep(x).catch(()=>true))); ids=ids.filter((x,k)=>ok[k]); }
    ids=ids.slice(-cap); const v=u[field+'V']==null?null:u[field+'V'];
    if(await store.update('users',uid,{[field]:ids,[field+'V']:(v||0)+1},{ifEq:{[field+'V']:v}})) return true; }
  return false; }
/* записи по списку; null — у пользователя списка нет (старая запись), нужен скан */
async function load(store,table,u,field,pred){ if(!u||!Array.isArray(u[field])) return null;
  const rows=await Promise.all(u[field].map(id=>store.get(table,id).catch(()=>null))); return rows.filter(x=>x&&(!pred||pred(x))); }
module.exports={add,load};
