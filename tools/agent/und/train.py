#!/usr/bin/env python3
"""Обучение «понимальщика» с нуля: (1) TF-IDF(char n-gram)+логрегрессия, (2) char-CNN (PyTorch, много головок). Цель — анкета sw/form.js.
Обучающие данные: синтетические перефразы (synth.py) + set-v1 (реальные вопросы стенда), метки — правила понимальщика (учитель).
Проверка утечки против blind-v2 и dialog-v1 — leak.py (вызывается здесь): совпавшее удаляется из обучения.
  python3 train.py --work=DIR [--quick]   (DIR: synth-lab.json, ctx-*.json, tasks.json — см. run-und.sh)"""
import argparse, json, os, sys, time, pickle, re
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import scipy.sparse as sp
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.multiclass import OneVsRestClassifier
import torch, torch.nn as nn
torch.set_num_threads(4)


def prep_text(r): return ("¤ " if r.get("sel") else "") + r["text"]


# ───────────────────────── LR ─────────────────────────
class LRModel:
    name = "tfidf_lr"
    def __init__(self, sp_, C=8.0): self.S = sp_; self.C = C
    def fit(self, rows, quick=False):
        t0 = time.time(); texts = [prep_text(r) for r in rows]
        self.v1 = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), lowercase=True, sublinear_tf=True, min_df=2, max_features=120000)
        self.v2 = TfidfVectorizer(analyzer="char", ngram_range=(1, 2), lowercase=False, sublinear_tf=True, min_df=2)
        X = sp.hstack([self.v1.fit_transform(texts), self.v2.fit_transform(texts)]).tocsr(); self.nfeat = X.shape[1]
        T = [self.S.targets(r) for r in rows]; M = np.stack([self.S.mask(r) for r in rows])
        mk = lambda: LogisticRegression(C=self.C, solver="liblinear", max_iter=200)
        def fit_bin(y, rows_idx=None):
            idx = np.arange(len(y)) if rows_idx is None else rows_idx; yy = y[idx]
            if yy.sum() < 1 or yy.sum() == len(yy): return float(yy.mean() if len(yy) else 0)
            return mk().fit(X[idx], yy)
        def fit_multi(y):
            u = np.unique(y)
            if len(u) == 1: return int(u[0])
            return OneVsRestClassifier(mk()).fit(X, y)
        self.h = {"intent": fit_multi(np.array([t["intent"] for t in T])), "step": fit_multi(np.array([t["step"] for t in T])), "dkind": fit_multi(np.array([t["dkind"] for t in T])),
                  "cpt": fit_multi(np.array([t["cpt"] for t in T]))}
        for name, dim in (("parts", len(PARTS)), ("kw", len(self.S.lex)), ("terms", len(self.S.terms))):
            Y = np.stack([t[name] for t in T]); self.h[name] = [fit_bin(Y[:, j]) for j in range(dim)]
        for name in ("deix", "unk"): self.h[name] = fit_bin(np.array([t[name] for t in T]))
        Ys = np.stack([t["slots"] for t in T]); Ya = np.stack([t["arg"] for t in T]); self.h["slots"] = []; self.h["arg"] = []
        for j in range(len(self.S.slots)):
            idx = np.where(M[:, j] > 0)[0]; self.h["slots"].append(fit_bin(Ys[:, j], idx))
            pos = np.where((M[:, j] > 0) & (Ys[:, j] > 0))[0]
            self.h["arg"].append(fit_bin(Ya[:, j], pos) if Ya[pos, j].sum() >= 3 else 0.0)
        self.fit_s = time.time() - t0; return self
    def compile(self):
        """логрегрессии → плотные матрицы: один умножитель на группу (в 30 раз быстрее поэлементных predict_proba; результат тот же)"""
        F = self.nfeat; self.C_ = {}
        def lin(m):   # (w: F, b) или константа
            return (m.coef_[0].astype(np.float32), float(m.intercept_[0])) if not isinstance(m, float) else (None, m)
        for name in ("parts", "kw", "terms", "slots", "arg"):
            ms = [lin(m) for m in self.h[name]]; W = np.zeros((F, len(ms)), np.float32); b = np.zeros(len(ms), np.float32); c = np.full(len(ms), np.nan, np.float32)
            for j, (w, bb) in enumerate(ms):
                if w is None: c[j] = bb
                else: W[:, j] = w; b[j] = bb
            self.C_[name] = (W, b, c)
        for name in ("deix", "unk"):
            w, bb = lin(self.h[name]); self.C_[name] = (w if w is not None else np.zeros(F, np.float32), bb if w is not None else 0.0, np.nan if w is not None else bb)
        for name, K in (("intent", len(INTENTS)), ("step", len(REL)), ("dkind", len(KINDS)), ("cpt", len(self.S.cpt_ids))):
            m = self.h[name]
            if isinstance(m, int): self.C_[name] = (m, K); continue
            W = np.zeros((F, K), np.float32); b = np.full(K, -30.0, np.float32); ests = m.estimators_
            if len(m.classes_) == 2 and len(ests) == 1: W[:, m.classes_[1]] = ests[0].coef_[0]; b[m.classes_[1]] = ests[0].intercept_[0]; b[m.classes_[0]] = 0.0; self.C_[name] = (W, b, "bin", m.classes_); continue
            for e, c in zip(ests, m.classes_): W[:, c] = e.coef_[0]; b[c] = e.intercept_[0]
            self.C_[name] = (W, b, "ovr", m.classes_)
        return self
    def predict(self, rows):
        if not hasattr(self, "C_"): self.compile()
        texts = [prep_text(r) for r in rows]; X = sp.hstack([self.v1.transform(texts), self.v2.transform(texts)]).tocsr(); n = X.shape[0]; P = {}
        sg = lambda z: 1 / (1 + np.exp(-z))
        for name in ("parts", "kw", "terms", "slots", "arg"):
            W, b, c = self.C_[name]; p = sg(X @ W + b); P[name] = np.where(np.isnan(c)[None, :], p, c[None, :])
        for name in ("deix", "unk"):
            w, b, c = self.C_[name]; P[name] = np.full(n, c) if not np.isnan(c) else sg(X @ w + b)
        for name, K in (("intent", len(INTENTS)), ("step", len(REL)), ("dkind", len(KINDS)), ("cpt", len(self.S.cpt_ids))):
            t = self.C_[name]
            if len(t) == 2: o = np.zeros((n, K)); o[:, t[0]] = 1; P[name] = o; continue
            W, b, kind, cls = t
            if kind == "bin": p = sg(X @ W + b); o = np.zeros((n, K)); o[:, cls[1]] = p[:, cls[1]]; o[:, cls[0]] = 1 - p[:, cls[1]]; P[name] = o; continue
            z = sg(X @ W + b); z[:, [i for i in range(K) if i not in set(cls)]] = 0; P[name] = z / np.maximum(z.sum(1, keepdims=True), 1e-9)
        return P


# ───────────────────────── char-CNN ─────────────────────────
class Net(nn.Module):
    def __init__(s, V, S, emb=48, ch=96, hid=256, drop=0.25):
        super().__init__(); s.emb = nn.Embedding(V, emb, padding_idx=0)
        s.convs = nn.ModuleList([nn.Conv1d(emb, ch, k, padding=k // 2) for k in (3, 5, 7)])
        s.mix = nn.Sequential(nn.Linear(len(s.convs) * ch * 2, hid), nn.ReLU(), nn.Dropout(drop))
        dims = {"intent": len(INTENTS), "parts": len(PARTS), "step": len(REL), "kw": len(S.lex), "terms": len(S.terms), "slots": len(S.slots), "arg": len(S.slots), "deix": 1, "unk": 1, "dkind": len(KINDS), "cpt": len(S.cpt_ids)}
        s.heads = nn.ModuleDict({k: nn.Linear(hid, d) for k, d in dims.items()})
    def forward(s, x):
        m = (x > 0).float().unsqueeze(1); e = s.emb(x).transpose(1, 2); z = []
        for c in s.convs:
            h = torch.relu(c(e)); z.append((h - 1e4 * (1 - m)).max(2).values); z.append((h * m).sum(2) / m.sum(2).clamp(min=1))
        h = s.mix(torch.cat(z, 1)); return {k: l(h) for k, l in s.heads.items()}


class CNNModel:
    name = "char_cnn"
    def __init__(self, sp_, seed=0, quick=False): self.S, self.seed, self.quick = sp_, seed, quick; self.L = 96
    def _enc(self, rows):
        X = np.zeros((len(rows), self.L), np.int64)
        for i, r in enumerate(rows):
            for j, ch in enumerate(prep_text(r)[:self.L]): X[i, j] = self.c2i.get(ch, 1)
        return torch.tensor(X)
    def _tg(self, rows):
        T = [self.S.targets(r) for r in rows]; M = np.stack([self.S.mask(r) for r in rows]); g = lambda k, dt=np.float32: torch.tensor(np.stack([np.asarray(t[k], dt) for t in T]))
        return {"intent": torch.tensor([t["intent"] for t in T]), "step": torch.tensor([t["step"] for t in T]), "dkind": torch.tensor([t["dkind"] for t in T]), "cpt": torch.tensor([t["cpt"] for t in T]),
                "parts": g("parts"), "kw": g("kw"), "terms": g("terms"), "slots": g("slots"), "arg": g("arg"), "deix": g("deix"), "unk": g("unk"), "mask": torch.tensor(M)}
    def _loss(self, o, t):
        ce, bce = nn.functional.cross_entropy, nn.functional.binary_cross_entropy_with_logits; L = 0
        for k in ("intent", "step", "cpt"): L = L + ce(o[k], t[k])
        L = L + ce(o["dkind"], t["dkind"]) * 0.3
        for k in ("parts", "kw", "terms"): L = L + bce(o[k], t[k], reduction="none").sum(1).mean()   # сумма по меткам: редкие положительные не тонут в среднем
        for k in ("deix", "unk"): L = L + bce(o[k].squeeze(1), t[k])
        m = t["mask"]; L = L + (bce(o["slots"], t["slots"], reduction="none") * m).sum(1).mean()
        pm = t["slots"]; L = L + (bce(o["arg"], t["arg"], reduction="none") * pm).sum(1).mean()
        return L
    def fit(self, rows, val, quick=False):
        t0 = time.time(); torch.manual_seed(self.seed); rng = np.random.RandomState(self.seed)
        cnt = {}
        for r in rows:
            for ch in prep_text(r): cnt[ch] = cnt.get(ch, 0) + 1
        self.c2i = {c: i + 2 for i, c in enumerate(sorted(c for c, n in cnt.items() if n >= 3))}
        self.net = Net(len(self.c2i) + 2, self.S); opt = torch.optim.AdamW(self.net.parameters(), lr=2e-3, weight_decay=1e-4)
        Xt, Tt = self._enc(rows), self._tg(rows); Xv, Tv = self._enc(val), self._tg(val)
        E = 6 if self.quick else 60; best = (1e9, None, 0); self.hist = []
        for ep in range(E):
            self.net.train(); idx = rng.permutation(len(rows))
            for b in range(0, len(idx), 128):
                j = torch.tensor(idx[b:b + 128]); o = self.net(Xt[j]); L = self._loss(o, {k: v[j] for k, v in Tt.items()}); opt.zero_grad(); L.backward(); opt.step()
            self.net.eval()
            with torch.no_grad(): v = float(self._loss(self.net(Xv), Tv))
            self.hist.append(v)
            if v < best[0] - 1e-3: best = (v, {k: t.clone() for k, t in self.net.state_dict().items()}, ep)
            elif ep - best[2] >= 7: break
        self.net.load_state_dict(best[1]); self.net.eval(); self.best_ep = best[2]; self.fit_s = time.time() - t0; return self
    def predict(self, rows):
        with torch.no_grad(): o = self.net(self._enc(rows))
        P = {k: torch.softmax(v, 1).numpy() for k, v in o.items() if k in ("intent", "step", "dkind", "cpt")}
        for k in ("parts", "kw", "terms", "slots", "arg"): P[k] = torch.sigmoid(o[k]).numpy()
        for k in ("deix", "unk"): P[k] = torch.sigmoid(o[k]).squeeze(1).numpy()
        return P
    def nparams(self): return sum(p.numel() for p in self.net.parameters())


def decode_all(model, S, rows, thr=0.5):
    P = model.predict(rows); out = []
    for i, r in enumerate(rows):
        Pi = {k: v[i] for k, v in P.items()}; f, c = S.decode(Pi, r, thr); out.append((f, c))
    return out


def agreement(pairs, rows):
    """совпадение с учителем: intent, parts (множество), step, objs.l (множество), точная анкета"""
    a = {"intent": 0, "parts": 0, "step": 0, "objs": 0, "exact": 0}
    for (f, _), r in zip(pairs, rows):
        g = r["form"]; a["intent"] += f["intent"] == g["intent"]; a["parts"] += set(f["parts"]) == set(g["parts"]); a["step"] += f["step"] == g["step"]
        so = lambda x: sorted((str(o["l"]), str(o["pr"]), str(o["term"]), o["deix"], o["unk"]) for o in x["objs"]); a["objs"] += so(f) == so(g)
        a["exact"] += (f["intent"] == g["intent"] and set(f["parts"]) == set(g["parts"]) and f["step"] == g["step"] and so(f) == so(g))
    return {k: round(100 * v / max(1, len(rows)), 1) for k, v in a.items()}


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("--work", required=True); ap.add_argument("--quick", action="store_true"); ap.add_argument("--seeds", type=int, default=3)
    a = ap.parse_args(); W = a.work; T0 = time.time()
    data = json.load(open(os.path.join(W, "tasks.json"))); syn = json.load(open(os.path.join(W, "synth-lab.json")))
    if a.quick: syn = syn[:4000]
    v1 = json.load(open(os.path.join(W, "lab-v1.json")))   # реальные вопросы set-v1 с метками учителя (только те, где учитель дал верный ответ по судье)
    test = {n: json.load(open(os.path.join(W, "ctx-%s.json" % n))) for n in ("blind-v2", "dialog-v1")}
    # ── проверка утечки: n-граммы тест ↔ обучение ──
    tg = {n: [cgrams(r["text"]) for r in rows] for n, rows in test.items()}; tnorm = {n: {norm(r["text"]) for r in rows} for n, rows in test.items()}
    alltn = set().union(*tnorm.values()); allg = [g for v in tg.values() for g in v]
    def leak_of(rows, thr=0.7):
        ex = [i for i, r in enumerate(rows) if norm(r["text"]) in alltn]; near = []
        for i, r in enumerate(rows):
            if i in set(ex): continue
            g = cgrams(r["text"]);
            if any(jac(g, h) >= thr for h in allg): near.append(i)
        return ex, near
    train_all = syn + v1
    ex, near = leak_of(train_all); drop = set(ex) | set(near)
    # доля тестовых реплик, у которых есть обучающая реплика с Jaccard(4-грамм) ≥ 0.7 (до фильтра) — характеристика пересечения
    trg = [cgrams(r["text"]) for r in train_all]
    cover = {n: round(100 * np.mean([any(jac(g, h) >= 0.7 for h in trg) for g in tg[n]]), 1) for n in test}
    train = [r for i, r in enumerate(train_all) if i not in drop]; trg2 = [g for i, g in enumerate(trg) if i not in drop]
    cover_after = {n: round(100 * np.mean([any(jac(g, h) >= 0.7 for h in trg2) for g in tg[n]]), 1) for n in test}
    maxj = {n: round(float(np.mean([max(jac(g, h) for h in trg2) for g in tg[n]])), 3) for n in test}
    leak = {"train_before": len(train_all), "exact_dups_removed": len(ex), "near_dups_removed(jaccard4gram>=0.7)": len(near), "train_after": len(train),
            "test_with_near_train_before_pct": cover, "test_with_near_train_after_pct": cover_after, "mean_max_jaccard_after": maxj,
            "test_sizes": {n: len(r) for n, r in test.items()}, "train_synth": len(syn), "train_real_v1": len(v1)}
    print("LEAK", json.dumps(leak, ensure_ascii=False), flush=True)
    rng = np.random.RandomState(1); perm = rng.permutation(len(train)); nv = max(200, len(train) // 15)
    val = [train[i] for i in perm[:nv]]; tr = [train[i] for i in perm[nv:]]
    S = Space(tr, data["lex"], data["terms"], data["cpt"]); print("slots", len(S.slots), "train", len(tr), "val", len(val), flush=True)
    models = {}
    lr = LRModel(S).fit(tr, a.quick); models["tfidf_lr"] = lr; print("LR fit %.0fs, features %d" % (lr.fit_s, lr.nfeat), flush=True)
    cnns = [CNNModel(S, seed=s, quick=a.quick).fit(tr, val) for s in range(1 if a.quick else a.seeds)]
    for i, c in enumerate(cnns): models["char_cnn_s%d" % i] = c
    print("CNN fit %s s, params %d, best_ep %s" % ([round(c.fit_s) for c in cnns], cnns[0].nparams(), [c.best_ep for c in cnns]), flush=True)
    agr = {n: agreement(decode_all(m, S, val), val) for n, m in models.items()}; print("val agreement with teacher", json.dumps(agr), flush=True)
    pickle.dump({"S": S, "lr": lr, "cnn_state": [(c.c2i, c.net.state_dict()) for c in cnns], "leak": leak, "agree_val": agr, "fit_s": {"lr": lr.fit_s, "cnn": [c.fit_s for c in cnns]},
                 "cnn_params": cnns[0].nparams(), "lr_feats": lr.nfeat}, open(os.path.join(W, "und-models.pkl"), "wb"))
    pickle.dump({"lr": lr, "cnns": cnns}, open(os.path.join(W, "und-live.pkl"), "wb"))
    print("done %.0fs" % (time.time() - T0))
