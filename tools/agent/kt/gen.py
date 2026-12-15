#!/usr/bin/env python3
"""Генератор СИНТЕТИЧЕСКОЙ выгрузки событий лаборатории (тот же формат строк, что у реальной).
Скрытая модель: p = σ(θ_s + β_kc + 2.2·m_kc(t) − 0.35·hint), m — «знание» (растёт после попыток, забывается со временем).
Реальных данных тут нет — это проверка конвейера, не вывод о студентах.
  python3 gen.py --n=220 --seed=1 --out=PATH.jsonl"""
import json, math, random, argparse

TOPICS = ["par", "cone", "sect", "proj", "axo", "ang", "dist", "rot", "mir", "poly"]
SEC = [("tasks", 6, 4), ("figs", 5, 3), ("trace", 4, 3)]  # секция, задач, шагов
SKILLS = ["svz", "pln", "tri", "msr", "cmp"]
DAY = 864e5


def gen(n=220, seed=1):
    R = random.Random(seed)
    beta = {t: R.gauss(0, 0.7) for t in TOPICS}
    beta.update({s: R.gauss(0, 0.6) for s in SKILLS})
    rows = []
    for i in range(n):
        lid = "L%05d%s" % (i, "".join(R.choice("abcdef0123456789") for _ in range(4)))
        theta = R.gauss(-0.1, 0.9)
        learn = max(0.05, R.gauss(0.22, 0.08))
        forget = max(0.01, R.gauss(0.05, 0.02))
        m = {}
        last = {}
        t = 1.7e12 + R.random() * 5 * DAY
        n_ev = max(6, int(R.expovariate(1 / 50)))
        sd_i = 0

        def p_of(kc, h):
            mm = m.get(kc, 0.0)
            if kc in last:
                mm *= math.exp(-forget * (t - last[kc]) / DAY)
            return 1 / (1 + math.exp(-(theta + beta[kc] - 0.6 + 2.2 * mm - 0.35 * h))), mm

        def learn_step(kc, ok, h):
            _, mm = p_of(kc, h)
            g = learn * (1.0 if ok else 0.6) * (0.5 if h else 1.0)
            m[kc] = mm + g * (1 - mm)
            last[kc] = t

        for _ in range(n_ev):
            t += R.expovariate(1 / 0.4) * DAY if R.random() < 0.25 else R.expovariate(1 / 4e4)
            r = R.random()
            if r < 0.40:  # res
                kc = R.choice(TOPICS); h = R.choice([0, 0, 0, 1, 2]); sd_i += 1
                p, _ = p_of(kc, h); ok = int(R.random() < p)
                rows.append({"lid": lid, "e": "res", "ts": int(t), "t": kc, "sd": "a%d" % (sd_i % 6), "ok": ok, "h": h})
                learn_step(kc, ok, h)
            elif r < 0.55:  # retry
                kc = R.choice(TOPICS); p, _ = p_of(kc, 0); ok = int(R.random() < p)
                rows.append({"lid": lid, "e": "retry", "ts": int(t), "t": kc, "sd": "a%d" % (sd_i % 6), "ok": ok, "n": R.randint(1, 3)})
                learn_step(kc, ok, 0)
            elif r < 0.85:  # gs
                sec, nt, ns = R.choice(SEC); tid = R.randrange(nt); k = R.randrange(ns)
                sk = R.choice(SKILLS) if R.random() < 0.8 else None
                kc = sk or "%s:%d:%d" % (sec, tid, k)
                beta.setdefault(kc, R.gauss(0, 0.6))
                p, _ = p_of(kc, 0); ok = int(R.random() < p)
                row = {"lid": lid, "e": "gs", "ts": int(t), "sec": sec, "id": str(tid), "k": k, "ok": ok, "ms": int(R.gauss(5000, 1500)), "sa": R.choice(["off", "on"])}
                if sk: row["sk"] = sk
                rows.append(row); learn_step(kc, ok, 0)
            elif r < 0.93:  # stp (не оценка)
                rows.append({"lid": lid, "e": "stp", "ts": int(t), "t": "tasks:%d" % R.randrange(6), "sd": "q%02d" % R.randrange(20), "k": R.randrange(4), "n": 4, "m": "sol", "h": R.randrange(2)})
            elif r < 0.97:
                rows.append({"lid": lid, "e": "fail", "ts": int(t), "t": R.choice(TOPICS), "sd": "a0"})
            else:
                rows.append({"lid": lid, "e": "conf", "ts": int(t), "t": "cone", "L": "a", "c": R.randint(0, 1)})
    return rows


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=220); ap.add_argument("--seed", type=int, default=1); ap.add_argument("--out", required=True)
    a = ap.parse_args()
    rows = gen(a.n, a.seed)
    with open(a.out, "w", encoding="utf-8") as f:
        for r in rows: f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(len(rows), "rows")
