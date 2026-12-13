/* Цифровой двойник класса — ТАБЛИЦЫ ГИПОТЕЗ о том, как учатся студенты. Это допущения симулятора, а не знание агента:
   агент (политика, память опыта) их не видит и получает только исходы ядра. Вывод «агент учит» верен ровно настолько,
   насколько верна таблица (Doroudi, Aleven, Brunskill 2019) — поэтому таблиц несколько, и вывод сверяется по всем.

   Поля таблицы:
     pop     — популяция: theta, spatial — N(mu, sd); k0 — стартовое знание KC = k0.base + k0.theta·θ + N(0, k0.sd);
               s0 — стартовая устойчивость памяти (сут); floor — доля знания, что не забывается; spacing — прирост устойчивости
               за повтор после паузы (× (1 − R)); guess, slip; gain — крутизна σ по знанию; pTheta, pSpatial — вклад θ и θ_sp в логит;
               misc — вероятность держать типовую ошибку темы (слабые ×2); miscPen — штраф логита, пока держит;
               watch — доля «Смотрю» (разбор) у θ = 0, watchTheta — сдвиг логита по θ (слабые чаще смотрят).
     attempt — чему учит своя попытка: ok — успех без помощи, fail — неудача, assisted — успех с помощью (× (1 − depth/3)).
     acts    — действие политики → {now — прибавка к шансу решить ЭТОТ шаг сейчас (доля от 1 − p), learn — прочное знание,
               weak — добавка learn при θ < 0, strong — добавка при θ ≥ 0, stab — прибавка устойчивости (сут), cure — шанс снять
               типовую ошибку темы, sp — прибавка θ_sp}. Неуказанное — 0.
     beh     — поведение (только при run({beh:true}); свой поток случайных чисел — прежние прогоны не сдвигаются):
               gamer — доля «прокликивающих» (у слабых ×2): ошибаются за секунды, просят подсказки подряд; gameLearn — множитель прочного знания
               от дорогих подсказок (bits ≥ 2) у них (списывают, а не учатся); tiredBase + tiredPer·j — шанс устать к j-му открытию дня
               (сайт видит простой ≥ 150 с); abandonLong — шанс, что уставший бросит шаг, если ему дали длинный приём (без попытки).
     hc      — сила гиперкоррекции (Butterfield & Metcalfe 2001; Metcalfe 2017): ошибка, сделанная уверенно (conf 3), после разбора
               снимается с шансом cure + hc·(1 − cure) и даёт +0,05·hc прочного знания; 0 — эффекта не существует (одна из гипотез). */
'use strict';

const POP=Object.freeze({theta:{mu:0,sd:1}, spatial:{mu:0,sd:1}, k0:{base:0.3,theta:0.12,sd:0.08}, s0:1.5, floor:0.35, spacing:1.2,
  guess:0.05, slip:0.07, gain:6, pTheta:0.6, pSpatial:0.5, misc:0.2, miscPen:1.2, watch:0.35, watchTheta:-0.8});
const ATTEMPT=Object.freeze({ok:0.07, fail:0.025, assisted:0.03});
/* поведение: допущение двойника (Baker 2004 — прокликивание и слабое знание; усталость и уход — по сигналам лаборатории idle/back), не знание агента */
const BEH=Object.freeze({gamer:0.15, gameLearn:0.2, tiredBase:0.05, tiredPer:0.12, abandonLong:0.7});
/* вовлечение (только при run({eng})): допущения двойника о том, как студент приходит и уходит, — НЕ знание агента и не награда.
   День: студент приходит с шансом σ(logit(studyDays/7) + бонусы) — бонусы только от включённых механик (weeklyRet — ждёт подборка недели,
   streakRet — идёт серия ≥ 2, recapRet — итоги прошлой недели с освоенным, stopRet — прошлое занятие закончилось на подъёме (стоп),
   bossRet — прошлое занятие — побеждённый вызов) и frustRet (< 0) — прошлое занятие брошено сразу после ошибки.
   Сессия: до maxOpen задач; перед j-й (j ≥ 1) уходит с риском σ(q0ᵢ + qJ·j + qFail·[прошлая неверна]·(1 − normCut·[показана норма])
   + qTired·[устал] − радость), q0ᵢ = q0 + qSd·N(0,1) — склонность бросать; радость — joyᵢ за побеждённый вызов (Schultz: неожиданная
   награда), joyᵢ = bossJoy + joySd·N(0,1) − bossWeak·[θ < 0] (слабым вызов радует меньше); проигранный вызов — как ошибка.
   Стоп: принимает с шансом takeᵢ = stopTake + 0,15·N(0,1) (усталый — stopTakeTired). Усталый учится хуже: прочное знание × tiredLearn.
   Числа — умеренные (порядка малых эффектов мета-анализов геймификации, Sailer & Homner 2020: g ≈ 0,36 на мотивацию) и одни на все гипотезы. */
const ENG=Object.freeze({maxOpen:4, q0:-2.2, qSd:0.5, qJ:0.5, qFail:0.9, qTired:0.8, tiredLearn:0.6, normCut:0.4,
  weeklyRet:0.15, streakRet:0.15, recapRet:0.1, stopRet:0.3, bossRet:0.15, frustRet:-0.3,
  bossJoy:0.6, joySd:0.4, bossWeak:0.4, stopTake:0.35, stopTakeTired:0.7});

/* H1 «Бастани»: полный разбор решает шаг сейчас, но знание не держится через сутки (Bastani 2025, PNAS: GPT-4 tutor без ограждений −17 %);
   генеративные приёмы (предсказать, объяснить, найти ошибку) учат прочнее, «предсказать» особенно помогает слабым (Brod 2021). */
const bastani={name:'bastani', desc:'разбор решает сейчас, но не держится; генеративные приёмы прочнее, «предсказать» — слабым', pop:POP, attempt:ATTEMPT, hc:0.5, beh:BEH,
  acts:{
    none:{},
    attempt:{learn:0.02},
    predict:{now:0.05, learn:0.04, weak:0.08, stab:1.0},
    self_explain_menu:{now:0.05, learn:0.07, stab:1.5, cure:0.2},
    find_error:{learn:0.05, stab:1.0, cure:0.4},
    retrieval:{learn:0.05, stab:2.0},
    prerequisite:{learn:0.04},
    spatial_warmup:{sp:0.15, weak:0.02},
    hint_idea:{now:0.15, learn:0.05, stab:0.5},
    hint_short:{now:0.3, learn:0.035, cure:0.1},
    hint_full:{now:0.6, learn:0.015},
    faded_example:{now:0.35, learn:0.07, stab:1.0, cure:0.15},
    worked_example:{now:0.85, learn:0.01, cure:0.05},
    /* «По памяти» (эффект проверки, Roediger & Karpicke 2006; мысленная картинка — θ_sp): прочнее разбора, но только тем, кому разрешено маской */
    recall:{learn:0.05, stab:1.5, sp:0.1}}};

/* H2 «Плоско»: приёмы почти не различаются по прочному знанию (только по «решить сейчас»). Агенту здесь нечему учиться —
   проверка, что консервативная политика не хуже базовой и не выдумывает выигрыш из шума. */
const flat={name:'flat', desc:'приёмы почти равны по прочному знанию; различие только «сейчас»', pop:POP, attempt:ATTEMPT, hc:0.2, beh:Object.assign({},BEH,{gameLearn:1}),
  acts:Object.fromEntries(Object.entries(bastani.acts).map(([a,e])=>[a,{now:e.now||0, learn:a==='none'?0.02:0.035, stab:0.5, cure:0.1, sp:e.sp||0}]))};

/* H3 «Пример-эффект» (Sweller; Renkl): новичкам разобранный пример полезнее, чем самостоятельный поиск; «предсказать» у слабых
   без опоры — фрустрация и почти ноль. Здесь «всегда разбор» не обязан проигрывать — граница применимости вывода. */
const worked={name:'worked', desc:'разобранный пример полезен слабым (эффект примера), «предсказать» слабым почти бесполезно', pop:POP, attempt:Object.assign({},ATTEMPT,{fail:0.01}), hc:0.3, beh:BEH,
  acts:Object.assign({},bastani.acts,{
    predict:{now:0.02, learn:0.01, strong:0.06, stab:0.5},
    self_explain_menu:{now:0.05, learn:0.03, strong:0.04, stab:1.0},
    hint_full:{now:0.6, learn:0.05, weak:0.03, stab:1.0},
    faded_example:{now:0.35, learn:0.07, weak:0.03, stab:1.5, cure:0.15},
    worked_example:{now:0.85, learn:0.06, weak:0.06, stab:1.5, cure:0.2},
    recall:{learn:0.02, strong:0.04, stab:1.0}})};

/* H0 «Ноль»: ни один приём не меняет ни знания, ни шанса решить сейчас; помощь учит так же, как своя попытка. Выигрыша нет ни у кого —
   проверка ворот ρ на ложное открытие (агент не должен «найти» выигрыш в шуме). */
const zero={name:'null', desc:'приёмы ничего не меняют — выигрыша нет', pop:POP, attempt:Object.assign({},ATTEMPT,{assisted:ATTEMPT.ok}), hc:0, beh:Object.assign({},BEH,{gameLearn:1, abandonLong:0}),
  acts:Object.fromEntries(Object.keys(bastani.acts).map(a=>[a,{}]))};

const ALL={bastani, flat, worked, null:zero};
/* та же таблица с другой силой гиперкоррекции (в т. ч. 0 — эффекта нет) */
const withHc=(H,hc)=>Object.assign({},H,{name:H.name+'/hc'+hc, hc:+hc});
module.exports={ALL, POP, ATTEMPT, BEH, ENG, get:n=>ALL[n]||null, withHc};
