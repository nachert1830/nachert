/* Точки входа Yandex Cloud Functions (среда nodejs22, зависимостей нет).
   index.handler — HTTP: API Gateway → вся страница клуба и /api/* (спецификация шлюза — server/apigw.yaml).
   index.remind  — таймер каждые 15 минут: напоминания в Telegram и уборка просроченных записей. */
'use strict';
const {fromEnv}=require('./lib/config');
const {createApp}=require('./lib/app');
const {fromEvent}=require('./lib/http');
const {ydbStore}=require('./lib/store/ydb');
const {botClient}=require('./lib/telegram');
const {postbox}=require('./lib/mail');
const {eyesFromEnv}=require('./lib/eyes');
/* IAM-токен сервисного аккаунта функции (Yandex Cloud кладёт его в context.token) — для модели зрения в AI Studio */
let app=null, iam='';
function get(){ if(app) return app; const cfg=fromEnv(process.env);
  app=createApp({cfg,store:ydbStore(cfg.ydb),bot:botClient({token:cfg.botToken,base:cfg.tgApi}),
    mail:postbox({from:process.env.MAIL_FROM||'',accessKeyId:cfg.ydb.accessKeyId,secretAccessKey:cfg.ydb.secretAccessKey}),
    eyes:eyesFromEnv(process.env),iamToken:()=>iam}); return app; }
/* прямой вызов «yc serverless function invoke … --data {"club":"owner-login"}» → одноразовая ссылка входа владельца.
   Запросы через шлюз всегда приходят с httpMethod, поэтому из интернета сюда не попасть. */
exports.handler=async(event,context)=>{ if(context&&context.token&&context.token.access_token) iam=context.token.access_token;
  if(event&&!event.httpMethod&&event.club==='owner-login') return get().ownerLink();
  const req=fromEvent(event); if(req.method==='HEAD') req.method='GET'; return get().handle(req); };
/* таймер club-tgpull (раз в минуту, payload «tgpull»): бот забирает обновления у Telegram сам — ~55 с длинного опроса (lib/app.js → pullBot) */
const isPull=ev=>!!(ev&&Array.isArray(ev.messages)&&ev.messages.some(m=>m&&m.details&&m.details.payload==='tgpull'));
exports.remind=async(event)=>{ if(isPull(event)){ const pay=await get().sweepPay(); if(pay) console.log('оплаты: выдано',pay); const r=await get().pullBot(50e3); console.log('бот: опрос',JSON.stringify(r)); return {statusCode:200,body:JSON.stringify(r)}; }
  const r=await get().remind(); console.log('напоминания',JSON.stringify(r)); return {statusCode:200,body:JSON.stringify(r)}; };
