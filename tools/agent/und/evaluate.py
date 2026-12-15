#!/usr/bin/env python3
"""Оценка понимальщиков на стенде sandwich тем же судьёй (офлайн, шаблонный рассказчик, без платных вызовов).
Наборы: blind-v1 (валидация: выбор порога гибрида; в обучение НЕ входит), blind-v2 и dialog-v1 (тест). Бутстрэп 95 % ДИ — по вопросам (dialog — по цепочкам).
  python3 evaluate.py --work=DIR --out=DIR2 [--taus=0.6,0.7,0.8,0.9]"""
import argparse, json, os, subprocess, sys, glob
import numpy as np
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, "../../.."))
ap = argparse.ArgumentParser(); ap.add_argument("--work", required=True); ap.add_argument("--out", required=True); ap.add_argument("--taus", default="0.6,0.7,0.8,0.9"); ap.add_argument("--boot", type=int, default=2000)
a = ap.parse_args(); W, O = a.work, a.out; os.makedirs(O, exist_ok=True); taus = ["%.2f" % float(t) for t in a.taus.split(",")]
SETS = {"blind-v1": ("blind", "a", "blind-v1"), "blind-v2": ("blind2", "a", "blind-v2"), "dialog-v1/a": ("dialog", "a", "dialog-v1"), "dialog-v1/d": ("dialog", "d", "dialog-v1")}
variants = ["rules", "lr", "cnn"] + ["%s+rules%s" % (b, t) for b in ("lr", "cnn") for t in taus]
def run(v, sname):
    sset, mode, cname = SETS[sname]; cmd = ["node", os.path.join(HERE, "evalrun.js"), "--set=" + sset, "--mode=" + mode]
    if v != "rules": cmd.append("--und=" + os.path.join(W, "und-%s-%s.json" % (v, cname)))
    r = subprocess.run(cmd, capture_output=True, text=True, cwd=ROOT)
    if r.returncode: raise RuntimeError(r.stderr[-400:])
    return (v, sname), json.loads(r.stdout)
jobs = [(v, s) for v in variants for s in SETS]
with ThreadPoolExecutor(3) as ex: R = dict(ex.map(lambda j: run(*j), jobs))
json.dump({"%s|%s" % k: v["summary"] for k, v in R.items()}, open(os.path.join(O, "und-summaries.json"), "w"), ensure_ascii=False, indent=1)
def flat(r):  # единицы бутстрэпа: вопросы (или цепочки)
    j = r["judged"]; return [c for c in j] if isinstance(j[0], list) else [[o] for o in j]
def stat(chains, key, cond=None):
    num = np.array([sum(1 for o in c if o[key] and (cond is None or cond(o))) for c in chains], float); den = np.array([sum(1 for o in c if cond is None or cond(o)) for c in chains], float); return num, den
def pct(num, den): return 100 * num.sum() / max(1, den.sum())
rs = np.random.RandomState(5)
def ci(num, den, B):
    n = len(num); idx = rs.randint(0, n, (B, n)); v = 100 * num[idx].sum(1) / np.maximum(1, den[idx].sum(1)); return [round(float(np.percentile(v, 2.5)), 1), round(float(np.percentile(v, 97.5)), 1)]
def metrics_of(r):
    ch = flat(r); b = lambda o: o["gold"] == "build"; out = {}
    for name, key, cond in (("stepOk", "stepOk", b), ("partsOk", "partsOk", b), ("all", "ok", None), ("confErr", "confErr", None)):
        num, den = stat(ch, key, cond); out[name] = {"pct": round(pct(num, den), 1), "ci95": ci(num, den, a.boot)}
    out["n"] = sum(len(c) for c in ch); out["leaks"] = sum(1 for c in ch for o in c if o.get("leak")); out["src_rules_share"] = round(float(np.mean([o.get("src") == "rules" for c in ch for o in c if "src" in o])) * 100, 1) if "src" in ch[0][0] else None
    out["missing"] = r["summary"]["calls"].get("missing", 0); return out
M = {"%s|%s" % k: metrics_of(v) for k, v in R.items()}
# выбор порога гибрида по blind-v1 (валидация)
sel = {}
for b in ("lr", "cnn"):
    best = max(taus, key=lambda t: (M["%s+rules%s|blind-v1" % (b, t)]["stepOk"]["pct"], M["%s+rules%s|blind-v1" % (b, t)]["all"]["pct"], -M["%s+rules%s|blind-v1" % (b, t)]["confErr"]["pct"])); sel[b] = best
# парные сравнения с правилами (общие вопросы; бутстрэп разности)
def paired(v1, v2, sname, key="stepOk", cond=lambda o: o["gold"] == "build"):
    c1, c2 = flat(R[(v1, sname)]), flat(R[(v2, sname)]); n1, d1 = stat(c1, key, cond); n2, d2 = stat(c2, key, cond); n = len(n1); idx = rs.randint(0, n, (a.boot, n))
    d = 100 * n1[idx].sum(1) / np.maximum(1, d1[idx].sum(1)) - 100 * n2[idx].sum(1) / np.maximum(1, d2[idx].sum(1))
    return {"a": v1, "b": v2, "set": sname, "metric": key, "delta_pp": round(pct(n1, d1) - pct(n2, d2), 1), "ci95": [round(float(np.percentile(d, 2.5)), 1), round(float(np.percentile(d, 97.5)), 1)], "p_a_not_better": round(float(np.mean(d <= 0)), 3)}
P = []
for sname in SETS:
    for b in ("lr", "cnn"):
        h = "%s+rules%s" % (b, sel[b]); P += [paired(b, "rules", sname), paired(h, "rules", sname)]
    P.append(paired("cnn", "lr", sname))
json.dump({"metrics": M, "selected_tau_by_blind_v1": sel, "paired": P}, open(os.path.join(O, "und-eval.json"), "w"), ensure_ascii=False, indent=1)
print("%-16s %-12s %7s %7s %7s %7s" % ("variant", "set", "stepOk", "partsOk", "all", "confErr"))
for s in SETS:
    for v in ["rules", "lr", "cnn", "lr+rules" + sel["lr"], "cnn+rules" + sel["cnn"]]:
        m = M["%s|%s" % (v, s)]; print("%-16s %-12s %5.1f %s %5.1f %5.1f %5.1f   n=%d miss=%d" % (v, s, m["stepOk"]["pct"], m["stepOk"]["ci95"], m["partsOk"]["pct"], m["all"]["pct"], m["confErr"]["pct"], m["n"], m["missing"]))
print("tau", sel)
