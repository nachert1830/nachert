#!/usr/bin/env python3
"""Предсказания обученных понимальщиков для контекстов тестовых наборов → файлы {ключ: анкета} для run.js --und=…, плюс размер и задержка.
  python3 predict.py --work=DIR [--sets=blind-v1,blind-v2,dialog-v1] [--taus=0.5,0.6,0.7,0.8,0.9]"""
import argparse, json, os, sys, pickle, time, io
import numpy as np, torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from train import LRModel, CNNModel, Net, decode_all, agreement   # noqa

ap = argparse.ArgumentParser(); ap.add_argument("--work", required=True); ap.add_argument("--sets", default="blind-v1,blind-v2,dialog-v1"); ap.add_argument("--taus", default="0.6,0.7,0.8,0.9")
a = ap.parse_args(); W = a.work
L = pickle.load(open(os.path.join(W, "und-live.pkl"), "rb")); lr, cnns = L["lr"], L["cnns"]; S = lr.S
def ens(rows):
    Ps = [c.predict(rows) for c in cnns]; return {k: np.mean([P[k] for P in Ps], 0) for k in Ps[0]}
def decode_P(P, rows): return [S.decode({k: v[i] for k, v in P.items()}, r) for i, r in enumerate(rows)]
out = {}; stats = {}
for name in a.sets.split(","):
    rows = json.load(open(os.path.join(W, "ctx-%s.json" % name)))
    V = {"lr": decode_P(lr.predict(rows), rows), "cnn": decode_P(ens(rows), rows)}
    for v, d in V.items():
        f = {r["key"]: x[0] for r, x in zip(rows, d)}; json.dump(f, open(os.path.join(W, "und-%s-%s.json" % (v, name)), "w"), ensure_ascii=False)
        for tau in map(float, a.taus.split(",")):   # гибрид: модель, а при низкой уверенности — правила (анкета учителя)
            h = {r["key"]: (x[0] if x[1] >= tau else r["form"]) for r, x in zip(rows, d)}; json.dump(h, open(os.path.join(W, "und-%s+rules%.2f-%s.json" % (v, tau, name)), "w"), ensure_ascii=False)
        stats["%s/%s" % (v, name)] = {"agree_teacher": agreement(d, rows), "conf_mean": round(float(np.mean([x[1] for x in d])), 3),
                                      "frac_conf_ge": {str(t): round(float(np.mean([x[1] >= t for x in d])), 3) for t in map(float, a.taus.split(","))}}
    json.dump({r["key"]: r["form"] for r in rows}, open(os.path.join(W, "und-rules-%s.json" % name), "w"), ensure_ascii=False)
# ── размер и задержка (один запрос, CPU, 1 поток torch; включает признаки + инференс + сборку анкеты) ──
rows = json.load(open(os.path.join(W, "ctx-blind-v2.json"))) + json.load(open(os.path.join(W, "ctx-dialog-v1.json")))
torch.set_num_threads(1)
def lat(fn, rows, reps=1):
    for r in rows[:10]: fn([r])
    t = []
    for r in rows:
        t0 = time.perf_counter(); fn([r]); t.append((time.perf_counter() - t0) * 1000)
    t = np.array(t); return {"p50_ms": round(float(np.percentile(t, 50)), 2), "p95_ms": round(float(np.percentile(t, 95)), 2), "mean_ms": round(float(t.mean()), 2), "n": len(t)}
stats["latency"] = {"tfidf_lr": lat(lambda r: decode_P(lr.predict(r), r), rows), "char_cnn_1seed": lat(lambda r: decode_P(cnns[0].predict(r), r), rows), "char_cnn_ens%d" % len(cnns): lat(lambda r: decode_P(ens(r), r), rows)}
def sz(o): b = io.BytesIO(); pickle.dump(o, b); return len(b.getvalue())
sd = io.BytesIO(); torch.save(cnns[0].net.state_dict(), sd)
stats["size"] = {"tfidf_lr_pickle_MB": round(sz({"v1": lr.v1, "v2": lr.v2, "h": lr.h}) / 1e6, 2), "lr_features": lr.nfeat, "cnn_params": cnns[0].nparams(), "cnn_fp32_MB": round(len(sd.getvalue()) / 1e6, 2)}
# ── ONNX (по желанию) ──
try:
    cnns[0].net.eval(); x = cnns[0]._enc(rows[:2]); p = os.path.join(W, "und-cnn.onnx")
    torch.onnx.export(cnns[0].net, (x,), p, input_names=["chars"], output_names=list(cnns[0].net.heads.keys()), dynamic_axes={"chars": {0: "b"}}, opset_version=17, dynamo=False)
    stats["size"]["onnx_MB"] = round(os.path.getsize(p) / 1e6, 2)
    try:
        import onnxruntime as ort; ss = ort.InferenceSession(p, providers=["CPUExecutionProvider"]); X = x.numpy(); o = ss.run(None, {"chars": X}); ref = cnns[0].net(x)
        stats["size"]["onnx_max_abs_diff"] = float(max(np.abs(o[i] - v.detach().numpy()).max() for i, v in enumerate(ref.values())))
    except Exception as e: stats["size"]["onnx_check"] = "нет onnxruntime: " + str(e)[:60]
except Exception as e: stats["size"]["onnx"] = "не удалось: " + str(e)[:100]
json.dump(stats, open(os.path.join(W, "und-stats.json"), "w"), ensure_ascii=False, indent=1); print(json.dumps(stats, ensure_ascii=False, indent=1)[:3500])
