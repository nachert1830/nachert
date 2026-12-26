/* Живая речь, живые названия понятий (server/lib/mm/aliases.json): «где тень от солнца сверху» → тема базы знаний. Только совпадение целой фразы.
   Почему не «похожая фраза»: на 552 разговорных описаниях, спрятанных по одному, ближайшая по словам верна в 30–35 % ответов — уверенно объяснить
   не то понятие хуже, чем сказать «не понял» (замер 26.12). find(q) → {id, title, text} | null. */
'use strict';
const nm=s=>String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[^а-яa-zπα-ω₀-₉0-9]+/g,' ').trim();
let IX=null;
function build(){ const M=new Map(); try{ const A=require('../../../mm/aliases.json'), by=new Map(require('../../../mm/kb.json').units.map(u=>[u.id,u]));
    for(const id in A){ const u=by.get(id); if(u&&u.kind==='term') for(const x of [].concat(A[id].say,A[id].typo)) M.set(nm(x),{id:u.id, title:u.title, text:u.text}); } }catch(e){} return M; }
const find=q=>(IX||(IX=build())).get(nm(q).replace(/^(а|и|ну|что такое|что значит|объясни) /,''))||(IX.get(nm(q)))||null;
const byId=id=>{ if(!IX) IX=build(); for(const c of IX.values()) if(c.id===id) return c; return null; };
module.exports={find, byId};
