import numpy as np
from sklearn.metrics import roc_auc_score
EPS = 1e-6

def metrics(y, p, w=None):
    y = np.asarray(y, float); p = np.clip(np.asarray(p, float), EPS, 1 - EPS); w = np.ones_like(y) if w is None else np.asarray(w, float)
    m = w > 0; y, p, w = y[m], p[m], w[m]; W = w.sum()
    auc = float(roc_auc_score(y, p, sample_weight=w)) if 0 < (w * y).sum() < W else float("nan")
    logl = float(-(w * (y * np.log(p) + (1 - y) * np.log(1 - p))).sum() / W)
    brier = float((w * (p - y) ** 2).sum() / W)
    b = np.minimum((p * 10).astype(int), 9); ece = 0.0
    for k in range(10):
        s = b == k
        if s.any(): ece += w[s].sum() / W * abs((w[s] * p[s]).sum() / w[s].sum() - (w[s] * y[s]).sum() / w[s].sum())
    return {"auc": auc, "logloss": logl, "brier": brier, "ece": float(ece)}

def reliability(y, p, bins=10):
    y = np.asarray(y, float); p = np.asarray(p, float); b = np.minimum((p * bins).astype(int), bins - 1); out = []
    for k in range(bins):
        s = b == k
        if s.any(): out.append((float(p[s].mean()), float(y[s].mean()), int(s.sum())))
    return out

def ci(v):
    v = np.asarray(v, float); v = v[~np.isnan(v)]
    return [float(np.percentile(v, 2.5)), float(np.percentile(v, 97.5))] if len(v) else [float("nan")] * 2
