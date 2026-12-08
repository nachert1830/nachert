/* ═══ E7N — W3 e7-next: куда ведёт главная кнопка раздела РК3 (#/ng/rk3) ═══
   docs/lab/WAVE2-SPEC.md §4; запись — lk/lib/lab.js, id e7-next, was='engine'.
   engine — шаг, выбранный движком готовности (RK3E.next, вперемешку): так сайт сейчас, этот модуль ничего не меняет.
   course — первый нерешённый шаг по порядку курса 1→11 среди доступных студенту (открытых и оплаченных; закрытые пропускает).
   Все доступные решены — как сейчас (движок). Вид кнопки не меняется — только адрес. Событий нет (visit pg=rk3 и res уже есть).
   Ошибка внутри — движок. В new/index.html: <script defer> и одна точка в hubView (S4-W3). */
(function(){ 'use strict';
const ID='e7-next';
/* L — шаги страницы [{ok, lock}] (первые n — шаги курса, дальше пробный РК3); → индекс первого нерешённого доступного шага или -1 */
function course(L,n){ try{ for(let i=0;i<n&&i<L.length;i++) if(!L[i].ok&&!L[i].lock) return i; }catch(e){} return -1; }
function arm(){ try{ const C=self.LABC; return C&&typeof C.pick==='function'?C.pick(ID):null; }catch(e){ return null; } }
/* → индекс шага для кнопки в ветви course или -1 (ветвь engine, ошибка, всё доступное решено) */
function idx(L,n){ try{ return arm()==='course'?course(L,n):-1; }catch(e){ return -1; } }
self.E7N={ID,course,arm,idx};
})();
