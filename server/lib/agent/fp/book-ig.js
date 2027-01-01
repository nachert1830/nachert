/* Темы пробелов по инженерной графике: {id:{title, kc, ref}}. book.js добавляет их к своим TOPICS.
   kc — узлы графа знаний (agent/kg), ref — к какому ДЗ отнести запись о повторении (ДЗ 2 в графе нет, его темы — на ДЗ 3). Задачи на эти темы — task-ig.js. */
(function(root){
'use strict';
const B={
  'ig-glubina':{title:'Глубина на виде слева',kc:['concept:vid-sleva'],ref:'dz:ig3:ans'},
  'ig-polovina':{title:'Половина вида и половина разреза',kc:['concept:razrez'],ref:'dz:ig3:ans'},
  'ig-volna':{title:'Ребро на оси: волнистая линия',kc:['method:how/edge'],ref:'dz:ig3:ans'},
  'ig-shtrih':{title:'Штриховка',kc:['concept:shtrihovka'],ref:'dz:ig3:ans'},
  'ig-stupen':{title:'Ступенчатый разрез',kc:['concept:razrez'],ref:'dz:ig3:ans'},
  'ig-oboznach':{title:'Обозначение разреза',kc:['concept:razrez'],ref:'dz:ig4:ans'},
  'ig-za-plosk':{title:'Что видно за секущей плоскостью',kc:['concept:sechenie','concept:vidimost'],ref:'dz:ig3:ans'},
  'ig-razmery':{title:'Размеры',kc:['concept:razmernaya-vynosnaya-linii'],ref:'dz:ig4:ans'},
  'ig-linii':{title:'Типы линий',kc:['concept:osevaya-liniya','concept:shtrihovaya-liniya'],ref:'dz:ig3:ans'},
  'ig-vyrez':{title:'Линии выреза на поверхности',kc:['concept:konus','concept:parallel'],ref:'dz:ig4:ans'},
  'ig-shar':{title:'Срез шара',kc:['concept:sfera'],ref:'dz:ig6:ans'},
  'ig-naklon':{title:'Наклонное сечение',kc:['concept:sechenie'],ref:'dz:ig3:ans'}
};
if(typeof module!=='undefined'&&module.exports) module.exports=B; else root.FPBOOK_IG=B;
})(typeof self!=='undefined'?self:this);
