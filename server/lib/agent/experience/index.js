/* Мармелад-2, слой 5: цикл опыта. К живым маршрутам, расписанию и деплою не подключён.
     reward.run({store, policy, now, qmatrix})  — честная задержанная награда по ag_dec (окно 1–7 суток, исход ядра, без подсказок), идемпотентно;
     reward.link(store, {decision_id, sid, ref, kc?, rules?}) — связь решения с учеником (пишет рантайм, слой 4);
     createMemory({store, now, minStudents, minN, ttl}) — память правил: propose → curate (ядро → поддержка → OPE/A/B → admit → expire/откат);
     retrieve(store, ctx, {budget}) — допущенные правила рантайму;
     report(...) — ночной отчёт (tools/agent-nightly.js). */
'use strict';
const reward=require('./reward'), memory=require('./memory'), {retrieve}=require('./retrieve'), {report}=require('./report');
module.exports={reward, memory, createMemory:memory.createMemory, retrieve, report};
