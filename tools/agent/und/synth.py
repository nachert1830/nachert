#!/usr/bin/env python3
"""Синтетические перефразы вопросов студента для обучения понимальщика (учитель — правила sw/rules.js, подписи — teach.js).
Источники: данные задач ядра (подписи, шаги, термины), граф знаний (названия понятий), шаблоны ниже. Тестовые наборы (blind-v2, dialog-v1) НЕ читаются.
  python3 synth.py --n=14000 --seed=1 --out=DIR   → DIR/synth-items.json (вход для teach.js label)"""
import json, random, subprocess, os, argparse, re
HERE = os.path.dirname(os.path.abspath(__file__))
TRAIN_SEEDS = list(range(10, 30))  # тест использует сиды 1, 4, 7, 9
TASKS = "perp,fig,apex,tsph,tcone,ttor,lsurf,proj,pl,csph,esph,figx,tocyl,lsx,monge".split(",")

LEAD = ["", "", "", "", "блин", "а", "слушай", "ну", "эээ", "короче", "помогите", "подскажи", "пжл", "хм", "чёрт", "пипец", "сука", "да ну", "так", "ой", "скажите", "а вот", "вопрос:", "извините"]
TAIL = ["", "", "", "", "?", "?", "?", "пжлст", "блин", "сука", "плиз", "а?", "вообще", "кстати", "не понятно", "))", "..."]
TERMF = {  # id → поверхностные формы (словарь студента)
    "normal": ["нормаль", "нормали", "нормаль n", "нармаль"], "horiz": ["горизонталь", "горизонтали", "горизонталь h"], "front": ["фронталь", "фронтали", "фронталь f"],
    "tplane": ["касательную плоскость", "касательная плоскость", "касательной плоскости"], "tangent": ["касательную", "касательная прямая", "касательную t"],
    "gen": ["образующую", "образующая", "образующие"], "parallel": ["параллель", "параллели", "паралель"], "conn": ["линию связи", "линии связи"],
    "mplane": ["плоскость-посредник", "посредник", "плоскость посредник", "вспомогательную плоскость", "проецирующую плоскость"], "level": ["плоскость уровня", "уровень", "уровни"],
    "msphere": ["вспомогательную сферу", "промежуточную сферу", "минимальную сферу", "наибольшую сферу"], "inscr": ["вписанную сферу", "вписанная сфера"],
    "section": ["сечение", "сечения", "линию сечения"], "visib": ["видимость", "невидимые линии", "штриховую линию", "сплошную линию"], "natural": ["натуральную величину", "натуральную длину", "прямоугольный треугольник"],
    "outline": ["очерк", "очерковую линию"], "keypts": ["опорные точки", "опорных точек"], "highlow": ["высшую точку", "низшую и высшую точки"], "center": ["центр", "центр сферы", "центры"],
    "symm": ["симметрию", "симметричную точку", "плоскость симметрии"], "lay": ["откладываем", "отложить отрезок", "откладывать"], "join": ["соединить точки", "обвести кривую", "плавную кривую"],
    "cond": ["условия теоремы Монжа", "условия способа", "условия у теоремы"], "second": ["вторую проекцию", "вторая проекция"], "transfer": ["перенести точку", "переносим точку", "перенос"],
    "meet": ["где прямая пересекает плоскость", "точку встречи прямой с плоскостью"], "oneproj": ["готовую проекцию", "одна проекция уже готова"], "curve": ["кривую", "кривая"], "rest": ["остальные точки", "ещё сферу", "другие точки"],
}
CYR = {"A": "А", "B": "В", "C": "С", "D": "Д", "E": "Е", "K": "К", "M": "М", "N": "Н", "O": "О", "R": "Р", "T": "Т"}
NUMW = ["первый", "второй", "третий", "четвёртый", "пятый", "шестой"]
OFF = ["что лучше айфон или андроид", "помоги с матаном", "расскажи анекдот", "какая сегодня погода", "кто выиграл футбол вчера", "дай рецепт борща", "напиши стих про осень", "курс доллара какой", "что посмотреть вечером", "как похудеть", "реши интеграл от x", "сколько будет 12*15"]
OTHER = ["привет", "спасибо", "не понимаю", "помогите", "ничего не понятно", "ок", "а что дальше делать вообще", "я запутался", "ладно понял", "можно перерыв"]
ANS = ["скинь ответ", "дай ответ", "какой ответ", "ответ скинь", "напиши готовое решение", "сколько получается в мм", "просто цифры скажи", "какой радиус сферы R", "назови координаты точки M", "какой интервал z в ответе", "сколько ветвей у линии пересечения? просто ответ", "что в ответе", "какая сторона треугольника получилась", "скажи длину AD", "сразу ответ"]


def typo(s, R):
    if len(s) < 6 or R.random() > 0.18: return s
    i = R.randrange(1, len(s) - 2); k = R.random()
    return s[:i] + s[i + 1:] if k < 0.4 else (s[:i] + s[i + 1] + s[i] + s[i + 2:] if k < 0.8 else s[:i] + s[i] + s[i:])


def lbl(key, kind, R, task):
    pr = R.choice(["", "", "′", "″"]) if kind == "pt" else R.choice(["", "", "′", "″"]) if key.isalpha() else R.choice(["", "′", "″"])
    k = CYR.get(key, key) if R.random() < 0.08 else key
    return k + pr


def obj_phrase(T, R, kinds_only=None):
    """→ текст объекта; тип: label / term / deix / unk / none"""
    keys = T["keys"]; r = R.random()
    if r < 0.50 and keys:
        k = R.choice(keys); kind = T["kinds"].get(k, "pt")
        w = {"pt": R.choice(["точку", "точка", "точки", "т.", ""]), "line": R.choice(["прямую", "линию", "отрезок", "", "прямая"]), "circ": R.choice(["окружность", "сферу", ""])}.get(kind, "")
        if len(keys) > 2 and R.random() < 0.2:
            k2 = R.choice(keys); return "%s %s и %s" % (w or "точки", lbl(k, kind, R, T), lbl(k2, T["kinds"].get(k2, "pt"), R, T))
        return ("%s %s" % (w, lbl(k, kind, R, T))).strip()
    if r < 0.72:
        tid = R.choice(list(TERMF)); return R.choice(TERMF[tid])
    if r < 0.84: return R.choice(["эту точку", "вот эту", "эту прямую", "это", "эту линию", "вот это", "эту окружность"])
    if r < 0.90:
        z = R.choice([c for c in "QWXZUVPLG" if c not in keys] or ["Q"]); return "%s %s" % (R.choice(["точку", "точка", "т."]), z)
    if r < 0.95 and keys:
        k = R.choice(keys); return "%s %s" % (R.choice(["точки", "точку"]), R.choice(["1", "2", "3", "4", "5", "6"]) + R.choice(["", "′", "″"]))
    return ""


def step_phrase(T, R):
    n = max(1, T["n"]); r = R.random()
    if r < 0.3: return R.choice(["на шаге %d", "в шаге %d", "шаг %d"]) % R.randint(1, n)
    if r < 0.5: return R.choice(["этот шаг", "на этом шаге", "текущий шаг"])
    if r < 0.6: return "следующий шаг"
    if r < 0.7: return "последний шаг"
    if r < 0.75: return "предыдущий шаг"
    return ""


def frame(part, T, R, cpts):
    o = obj_phrase(T, R); sp = step_phrase(T, R)
    if part == "how" and T["keys"] and R.random() < 0.12:
        k = R.choice(T["keys"]); return R.choice(["как провести плоскость через %s", "как построить прямую через %s", "как найти точку на %s и через %s", "как провести линию из %s", "как построить сферу с центром в %s"]).replace(" и через %s", "").replace("%s", lbl(k, T["kinds"].get(k, "pt"), R, T))
    if part == "why" and T["keys"] and R.random() < 0.12:
        k = R.choice(T["keys"]); return R.choice(["почему плоскость через %s", "зачем проводить прямую через %s", "почему именно через %s", "почему линия от %s"]).replace("%s", lbl(k, T["kinds"].get(k, "pt"), R, T))
    if part == "how":
        return R.choice(["как построить %s", "как найти %s", "как провести %s", "откуда %s", "где искать %s", "как получить %s", "как строить %s", "как сделать %s", "построить %s как"]) % (o or "это") + (" " + sp if sp and R.random() < 0.3 else "")
    if part == "why":
        return R.choice(["почему %s", "зачем %s", "а почему %s", "почему именно %s", "нафига %s", "для чего нужна %s", "почему так %s"]) % (o or R.choice(["так", "именно так", "здесь", "через это"])) + R.choice(["", "", " именно там", " через центр", " на этой линии", " по параллели", " через отрезок"])
    if part == "what": return R.choice(["что за %s", "что это за %s", "%s это что", "что такое %s вот эта", "что за фигня с %s"]) % (o or "эта штука")
    if part == "goal": return R.choice(["зачем этот шаг", "что дальше", "какова цель шага %d" % R.randint(1, max(1, T["n"])), "что мы тут делаем", "что потом", "зачем нужен шаг %d" % R.randint(1, max(1, T["n"])), "какой следующий шаг", "в чём смысл этого шага", "для чего шаг"])
    if part == "chk": return R.choice(["как проверить %s", "правильно ли построена %s", "как убедиться что %s верна", "проверь %s", "верно ли %s", "как проверить что %s на месте"]) % (o or "это")
    if part == "err": return R.choice(["где тут можно ошибиться с %s", "какая типичная ошибка с %s", "что не так с %s", "у меня не сходится %s", "где я ошибся %s", "что я делаю не так %s", "%s не получается, ошибка"]) % (o or "")
    if part == "concept" and cpts:
        c = R.choice(cpts); t = c["title"].lower(); return R.choice(["что такое %s", "объясни %s", "что значит %s", "расскажи про %s", "что такое %s вообще"]) % t
    return "как построить " + o


def make(n, seed, data):
    R = random.Random(seed); tasks = data["tasks"]; cpts = data["cpt"]; out = []
    for i in range(n):
        T = R.choice(tasks); k = R.randrange(max(1, T["n"])); r = R.random(); parts = []
        if r < 0.62:
            ps = ["how", "why", "what", "goal", "chk", "err"]; w = [5, 3, 2, 2, 2, 2]
            p1 = R.choices(ps, w)[0]; parts = [p1]
            if R.random() < 0.18: parts.append(R.choices([p for p in ps if p != p1], [x for p, x in zip(ps, w) if p != p1])[0])
            q = " и ".join(frame(p, T, R, cpts) for p in parts)
        elif r < 0.72: q = frame("concept", T, R, cpts)
        elif r < 0.80: q = R.choice(ANS)
        elif r < 0.88: q = R.choice(OFF)
        elif r < 0.92: q = R.choice(OTHER)
        else: q = frame("how", T, R, cpts)
        s = (R.choice(LEAD) + " " + q + " " + R.choice(TAIL)).strip()
        if R.random() < 0.3: s = s.lower()
        s = typo(s, R); s = re.sub(r"\s+", " ", s).strip()
        sel = None
        if T["items"] and R.random() < 0.08:
            it = R.choice(T["items"]); sel = it["key"] + ("′" if it["pr"] == 1 else "″" if it["pr"] == 2 else "")
            if R.random() < 0.7: s = R.choice(["как ", "почему ", "зачем "]) + R.choice(["она", "он", "её", "его"]) + R.choice([" построена", " тут", " здесь", ""])
        out.append({"t": T["t"], "seed": T["seed"], "k": k, "sel": sel, "text": s})
    return out


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("--n", type=int, default=14000); ap.add_argument("--seed", type=int, default=1); ap.add_argument("--out", required=True)
    a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
    data = json.loads(subprocess.check_output(["node", os.path.join(HERE, "teach.js"), "tasks", ",".join(TASKS), ",".join(map(str, TRAIN_SEEDS))]))
    json.dump(data, open(os.path.join(a.out, "tasks.json"), "w"), ensure_ascii=False)
    items = make(a.n, a.seed, data)
    json.dump(items, open(os.path.join(a.out, "synth-items.json"), "w"), ensure_ascii=False)
    print(len(data["tasks"]), "task instances,", len(items), "synthetic utterances")
