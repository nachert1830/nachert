#!/usr/bin/env python3
"""Подготовка данных понимальщика: синтетика → разметка учителем (правила) → контексты наборов → lab-v1.json (set-v1, только где учитель верен по судье).
  python3 prep.py --work=DIR [--n=16000]"""
import argparse, json, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, "../../.."))
ap = argparse.ArgumentParser(); ap.add_argument("--work", required=True); ap.add_argument("--n", type=int, default=16000); a = ap.parse_args(); W = a.work; os.makedirs(W, exist_ok=True)
subprocess.check_call([sys.executable, os.path.join(HERE, "synth.py"), "--n=%d" % a.n, "--out=" + W])
with open(os.path.join(W, "synth-items.json"), "rb") as i, open(os.path.join(W, "synth-lab.json"), "wb") as o: subprocess.check_call(["node", os.path.join(HERE, "teach.js"), "label"], stdin=i, stdout=o, cwd=ROOT)
for s in ("blind-v2", "dialog-v1", "blind-v1", "v1"):
    with open(os.path.join(W, "ctx-%s.json" % s), "wb") as o: subprocess.check_call(["node", os.path.join(HERE, "teach.js"), "ctx", "--set=" + s], stdout=o, cwd=ROOT)
c = json.load(open(os.path.join(W, "ctx-v1.json"))); r = json.load(open(os.path.join(ROOT, "tools/bench/sandwich/result-v1.json")))
ok = {x["id"]: x["ok"] for x in r["a"]["items"]}; lab = [x for x in c if ok.get(x["id"]) and x["form"]]
json.dump(lab, open(os.path.join(W, "lab-v1.json"), "w"), ensure_ascii=False); print("lab-v1:", len(lab), "из", len(c))
