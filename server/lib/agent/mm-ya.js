/* Мост «старый чат (server/lib/mm) → доступ Мармелада-2 к Yandex AI Studio».
   Рантайм агента грузится лениво — только когда включён флаг MM_YA=on (по умолчанию выкл.: модули агента не загружаются). */
'use strict';
let M=null, R=null;
const models=()=>M||(M=require('./runtime/models')), reader=()=>R||(R=require('./runtime/reader'));
module.exports={
  defPlanner:()=>models().DEF.planner,
  planner:(env,deps)=>models().yandex(env,deps).planner,
  manip:q=>reader().RX.manip.test(String(q||''))
};
