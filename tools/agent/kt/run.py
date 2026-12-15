#!/usr/bin/env python3
"""Бенчмарк модели студента (knowledge tracing). python3 tools/agent/kt/run.py --data=PATH.jsonl --out=DIR [--quick]
Вход — JSONL-выгрузка лаборатории (см. data.py). Выход — DIR/kt-result.json и PNG (reliability, cold-start)."""
import argparse, json, os, sys, time, random, platform
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from data import load
from models import GlobalMean, KCMean, Elo, BKT
from learner import Learner, bridge
from dkt import DKT
from metrics import metrics, reliability, ci

ap = argparse.ArgumentParser()
ap.add_argument("--data", required=True); ap.add_argument("--out", required=True); ap.add_argument("--quick", action="store_true")
ap.add_argument("--seed", type=int, default=7); ap.add_argument("--folds", type=int, default=5)
ap.add_argument("--dkt-seeds", type=int, default=None); ap.add_argument("--boot", type=int, default=None)
a = ap.parse_args()
T0 = time.time(); os.makedirs(a.out, exist_ok=True)
seeds = a.dkt_seeds or (2 if a.quick else 3); B = a.boot or (200 if a.quick else 1000)
S, skipped = load(a.data)
lids = sorted(l for l in S if len(S[l]) >= 2)
R = random.Random(a.seed); R.shuffle(lids)
nf = max(3, min(a.folds, len(lids))); fold = {l: i % nf for i, l in enumerate(lids)}
print("students %d, interactions %d, folds %d" % (len(lids), sum(len(S[l]) for l in lids), nf), flush=True)

# ── внешняя кросс-валидация по студентам: test=fold f, val=fold f+1, train=остальные ──
P = {}; infos = {}; times = {}
def put(name, l, p): P.setdefault(name, {})[l] = list(map(float, p))
for f in range(nf):
    te = [l for l in lids if fold[l] == f]; va = [l for l in lids if fold[l] == (f + 1) % nf]; tr = [l for l in lids if fold[l] not in (f, (f + 1) % nf)]
    g = lambda ls: [S[l] for l in ls]
    models = [GlobalMean(), KCMean(), Elo(), BKT(), Learner(), Learner(mem="fsrs"), Learner(tuned=True, budget=200 if a.quick else 500)]
    models += [DKT(s, quick=a.quick) for s in range(seeds)]
    for m in models:
        t = time.time(); m.fit(g(tr), g(va)); pr = m.predict(g(te)); times[m.name] = times.get(m.name, 0) + time.time() - t
        for l, p in zip(te, pr): put(m.name, l, p)
        if getattr(m, "info", None): infos.setdefault(m.name, []).append(m.info)
    print("fold %d/%d done, %.0fs" % (f + 1, nf, time.time() - T0), flush=True)
# ансамбль DKT по сидам
dn = ["dkt_s%d" % s for s in range(seeds)]
for l in lids: put("dkt_ens", l, np.mean([P[n][l] for n in dn], 0))
names = [n for n in P if n not in dn] + dn

# ── плоские массивы ──
Y = np.concatenate([[x["ok"] for x in S[l]] for l in lids]).astype(float)
POS = np.concatenate([np.arange(len(S[l])) for l in lids]); SID = np.concatenate([[i] * len(S[l]) for i, l in enumerate(lids)])
PR = {n: np.concatenate([P[n][l] for l in lids]) for n in names}
point = {n: metrics(Y, PR[n]) for n in names}

# ── бутстрэп по студентам (веса = сколько раз студент попал в выборку) ──
rs = np.random.RandomState(a.seed); N = len(lids)
Wb = [np.bincount(rs.randint(0, N, N), minlength=N)[SID].astype(float) for _ in range(B)]
main = [n for n in names if n not in dn]
boot = {n: [metrics(Y, PR[n], w) for w in Wb] for n in main}
res_main = {}
for n in main:
    r = dict(point[n])
    for k in ("auc", "logloss", "brier", "ece"): r[k + "_ci95"] = ci([b[k] for b in boot[n]])
    res_main[n] = r
sd = {k: {"mean": float(np.mean([point[n][k] for n in dn])), "sd": float(np.std([point[n][k] for n in dn])), "min": float(min(point[n][k] for n in dn)), "max": float(max(point[n][k] for n in dn))} for k in ("auc", "logloss", "brier", "ece")}

# ── парные сравнения ──
def pair(x, y_):
    out = {"a": x, "b": y_}
    for k, sign in (("logloss", -1), ("auc", 1), ("brier", -1)):
        d = np.array([sign * (boot[x][i][k] - boot[y_][i][k]) for i in range(B)])   # >0 — x лучше
        out[k] = {"delta_point_x_better": float(sign * (point[x][k] - point[y_][k])), "ci95": ci(d), "p_x_not_better": float(np.mean(d <= 0))}
    return out
base = [n for n in ("global", "kc_mean", "elo_irt", "bkt") if n in main]
ranked = sorted([n for n in main], key=lambda n: point[n]["logloss"])
pairs = [pair(ranked[0], ranked[1])]
best_base = min(base, key=lambda n: point[n]["logloss"])
for x, y_ in (("learner_tuned", "learner_default"), ("learner_tuned", best_base), ("dkt_ens", "learner_tuned"), ("dkt_ens", best_base), ("learner_default", "kc_mean")):
    if x in main and y_ in main and (x, y_) != (ranked[0], ranked[1]): pairs.append(pair(x, y_))

# ── холодный старт: качество по длине истории ──
BK = [(0, 0), (1, 2), (3, 5), (6, 10), (11, 20), (21, 40), (41, 10 ** 9)]
bl = lambda lo, hi: "%d" % lo if lo == hi else ("%d+" % lo if hi >= 10 ** 9 else "%d-%d" % (lo, hi))
cold = {"buckets": [bl(*b) for b in BK], "n": [int(((POS >= lo) & (POS <= hi)).sum()) for lo, hi in BK], "models": {}}
for n in main:
    cold["models"][n] = {"auc": [], "logloss": [], "logloss_ci95": []}
    for lo, hi in BK:
        m = (POS >= lo) & (POS <= hi)
        if m.sum() < 5: cold["models"][n]["auc"].append(None); cold["models"][n]["logloss"].append(None); cold["models"][n]["logloss_ci95"].append(None); continue
        mm = metrics(Y[m], PR[n][m]); bb = [metrics(Y[m], PR[n][m], w[m])["logloss"] for w in Wb[:min(B, 200)]]
        cold["models"][n]["auc"].append(None if mm["auc"] != mm["auc"] else mm["auc"]); cold["models"][n]["logloss"].append(mm["logloss"]); cold["models"][n]["logloss_ci95"].append(ci(bb))

# ── графики ──
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
pal = ["#4c78a8", "#f58518", "#54a24b", "#e45756", "#72b7b2", "#b279a2", "#9d755d", "#bab0ac", "#eeca3b"]
plot_names = [n for n in main if n != "global"] 
fig, ax = plt.subplots(2, 4, figsize=(16, 8), sharex=True, sharey=True)
for a_, n in zip(ax.ravel(), main[:8]):
    rel = reliability(Y, PR[n]); a_.plot([0, 1], [0, 1], "--", c="#888", lw=1)
    if rel: a_.plot([r[0] for r in rel], [r[1] for r in rel], "o-", c="#4c78a8"); [a_.annotate(str(r[2]), (r[0], r[1]), fontsize=6, xytext=(2, -8), textcoords="offset points", color="#555") for r in rel]
    a_.set_title("%s  ECE=%.3f" % (n, point[n]["ece"]), fontsize=10); a_.grid(alpha=.2)
for a_ in ax[-1]: a_.set_xlabel("предсказанная p")
for a_ in ax[:, 0]: a_.set_ylabel("доля верных")
fig.suptitle("Reliability (out-of-fold, подписи — число наблюдений в корзине)"); fig.tight_layout(); fig.savefig(os.path.join(a.out, "kt-reliability.png"), dpi=130); plt.close(fig)
fig, ax = plt.subplots(1, 2, figsize=(13, 4.5)); x = np.arange(len(BK))
for i, n in enumerate(plot_names):
    c = cold["models"][n]
    for j, key in enumerate(("logloss", "auc")):
        v = [np.nan if q is None else q for q in c[key]]; ax[j].plot(x, v, "o-", label=n, c=pal[i % len(pal)], lw=1.6, ms=4)
for j, t in enumerate(("log-loss (меньше — лучше)", "AUC (больше — лучше)")):
    ax[j].set_xticks(x); ax[j].set_xticklabels(cold["buckets"]); ax[j].set_xlabel("число прошлых взаимодействий студента"); ax[j].set_title(t); ax[j].grid(alpha=.2)
ax[0].set_ylim(0.55, 0.95); ax[0].text(0.01, 0.01, "шкала обрезана: learner_default_fsrs (log-loss > 1) вне графика", transform=ax[0].transAxes, fontsize=7, color="#666"); ax[0].legend(fontsize=7); fig.suptitle("Холодный старт: качество по длине истории"); fig.tight_layout(); fig.savefig(os.path.join(a.out, "kt-coldstart.png"), dpi=130); plt.close(fig)

out = {"data": {"path": os.path.basename(a.data), "students": len(lids), "interactions": int(len(Y)), "base_rate": float(Y.mean()), "kcs": len({x["kc"] for l in lids for x in S[l]}),
                "skipped_rows_by_event": skipped, "note": "оценённые события: res, gs, retry; студенты с <2 взаимодействиями исключены"},
       "protocol": {"folds": nf, "split": "по студентам; test=fold f, val=fold f+1 (ранняя остановка, подбор K, выбор tuned/default), train=остальные; out-of-fold предсказания", "seed": a.seed,
                    "dkt_seeds": seeds, "bootstrap": B, "quick": a.quick, "ece_bins": 10, "positions": "все, включая первое взаимодействие студента"},
       "results": res_main, "dkt_seed_spread": sd, "dkt_per_seed": {n: point[n] for n in dn}, "pairs": pairs, "cold_start": cold,
       "learner_tuning": {"params_tuned": ["b", "k", "K", "Ks", "c", "alpha", "q.clean", "q.fail", "W1", "W2", "W3"], "per_fold": infos.get("learner_tuned")},
       "dkt_training": infos.get("dkt_s0"), "fit_predict_seconds": {k: round(v, 1) for k, v in times.items()}, "total_seconds": round(time.time() - T0, 1),
       "env": {"python": platform.python_version(), "cpus": os.cpu_count()}}
json.dump(out, open(os.path.join(a.out, "kt-result.json"), "w"), ensure_ascii=False, indent=1)
print("%-18s %6s %8s %7s %6s" % ("model", "AUC", "logloss", "Brier", "ECE"))
for n in main: r = res_main[n]; print("%-18s %.3f %8.3f %7.3f %6.3f   AUC ci [%.3f,%.3f]" % (n, r["auc"], r["logloss"], r["brier"], r["ece"], *r["auc_ci95"]))
print("total %.0fs" % (time.time() - T0))
bridge().close()
