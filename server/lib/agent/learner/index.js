/* Модель ученика «Мармелада-2» (слой 2): журнал с двойным временем, четыре слоя, перенос из лаборатории. К живым маршрутам не подключена. */
'use strict';
module.exports=Object.assign({},require('./model'),{events:require('./events'),migrate:require('./migrate')});
