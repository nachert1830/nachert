#!/usr/bin/env python3
"""Кривая обучения моделей студента по объёму данных: почему простая модель обходит GRU (DKT).
python3 tools/agent/kt/curve.py --data=PATH.jsonl [--fracs=0.1,0.25,0.5,1] [--reps=2] [--quick]
Фиксированный тест — 20 % студентов; обучение — на доле f остальных (повторы — разные подвыборки). Модели: kc_mean, Elo, learner_tuned,
DKT на исходных KC (шаг задачи) и DKT на укрупнённых KC (тема: ссылка без последнего сегмента). Плюс описательная статистика «данных на навык».
Вывод — только агрегаты (строки CURVE …), выгрузка не печатается."""
import argparse, json, os, sys, time, random
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from data import load
from models import KCMean, Elo
from learner import Learner, bridge
from dkt import DKT
from metrics import metrics

ap = argparse.ArgumentParser()
ap.add_argument("--data", required=True); ap.add_argument("--fracs", default="0.1,0.25,0.5,1"); ap.add_argument("--reps", type=int, default=2)
ap.add_argument("--seed", type=int, default=7); ap.add_argument("--quick", action="store_true"); ap.add_argument("--budget", type=int, default=200)
a = ap.parse_args(); T0 = time.time()
S, _ = load(a.data)
lids = sorted(l for l in S if len(S[l]) >= 2); R = random.Random(a.seed); R.shuffle(lids)
nte = max(5, len(lids) // 5); te, pool = lids[:nte], lids[nte:]

def coarse(k):
    p = k.split(":"); return ":".join(p[:-1]) if len(p) >= 3 else k
def recode(seqs): return [[dict(x, kc=coarse(x["kc"])) for x in s] for s in seqs]

# ── данные на навык ──
def kcstats(seqs):
    c = {}; st = {}
    for i, s in enumerate(seqs):
        for x in s: c[x["kc"]] = c.get(x["kc"], 0) + 1; st.setdefault(x["kc"], set()).add(i)
    v = np.array(sorted(c.values())); u = np.array([len(st[k]) for k in c])
    return {"kcs": len(c), "obs": int(v.sum()), "obs_per_kc_median": float(np.median(v)), "obs_per_kc_mean": float(v.mean()), "share_kc_lt10_obs": float((v < 10).mean()),
            "share_kc_lt5_students": float((u < 5).mean()), "obs_in_kc_lt10": float(v[v < 10].sum() / v.sum())}
allseq = [S[l] for l in lids]; L = np.array([len(s) for s in allseq])
print("CURVE data " + json.dumps({"students": len(lids), "interactions": int(L.sum()), "seq_len_median": float(np.median(L)), "seq_len_p90": float(np.percentile(L, 90)),
      "base_rate": float(np.mean([x["ok"] for s in allseq for x in s])), "fine": kcstats(allseq), "coarse": kcstats(recode(allseq)), "test_students": len(te)}), flush=True)
# сколько KC теста не встречались в обучении (полный пул) — DKT отдаёт им общую «прочее»-ячейку
trk = {x["kc"] for l in pool for x in S[l]}; tek = [x["kc"] for l in te for x in S[l]]
trkc = {coarse(x["kc"]) for l in pool for x in S[l]}
print("CURVE unseen " + json.dumps({"fine_share_test_obs_unseen_kc": float(np.mean([k not in trk for k in tek])), "coarse_share": float(np.mean([coarse(k) not in trkc for k in tek]))}), flush=True)

Yte = np.array([x["ok"] for l in te for x in S[l]], float); TE = [S[l] for l in te]; TEc = recode(TE)
fr = [float(x) for x in a.fracs.split(",")]; res = []
for f in fr:
    for rep in range(a.reps if f < 1 else 1):
        rr = random.Random(1000 * rep + int(f * 100)); sub = pool[:]; rr.shuffle(sub); sub = sub[:max(10, int(round(f * len(pool))))]
        nva = max(3, len(sub) // 7); va, tr = sub[:nva], sub[nva:]
        g = lambda ls: [S[l] for l in ls]
        models = [("kc_mean", KCMean(), False), ("elo", Elo(), False), ("learner_tuned", Learner(tuned=True, budget=a.budget), False),
                  ("dkt_fine", DKT(0, quick=a.quick), False), ("dkt_coarse", DKT(0, quick=a.quick), True)]
        for name, m, cz in models:
            t = time.time()
            if cz: m.fit(recode(g(tr)), recode(g(va))); P = m.predict(TEc)
            else: m.fit(g(tr), g(va)); P = m.predict(TE)
            r = metrics(Yte, np.concatenate([np.array(p, float) for p in P]))
            row = {"frac": f, "rep": rep, "train_students": len(tr), "train_obs": int(sum(len(S[l]) for l in tr)), "model": name, "auc": round(float(r["auc"]), 4), "logloss": round(float(r["logloss"]), 4),
                   "ece": round(float(r["ece"]), 4), "sec": round(time.time() - t, 1)}
            if name.startswith("dkt"): row["best_epoch"] = m.info.get("best_epoch")
            print("CURVE fit " + json.dumps(row), flush=True); res.append(row)
# свод: среднее по повторам
for f in fr:
    for name in ("kc_mean", "elo", "learner_tuned", "dkt_fine", "dkt_coarse"):
        rs = [r for r in res if r["frac"] == f and r["model"] == name]
        if rs: print("CURVE mean " + json.dumps({"frac": f, "model": name, "train_obs": int(np.mean([r["train_obs"] for r in rs])), "auc": round(float(np.mean([r["auc"] for r in rs])), 4),
                                                  "auc_sd": round(float(np.std([r["auc"] for r in rs])), 4), "logloss": round(float(np.mean([r["logloss"] for r in rs])), 4)}), flush=True)
print("CURVE total_sec %.0f" % (time.time() - T0)); bridge().close()
