"""Базовые модели: глобальное среднее, среднее по KC, Elo/IRT, BKT (EM). Интерфейс: fit(train_seqs, val_seqs) → predict(seqs)→[[p…]…]."""
import numpy as np, math, itertools

EPS = 1e-6
sig = lambda z: 1 / (1 + math.exp(-z))
logit = lambda p: math.log(p / (1 - p))
def ll(y, p):
    p = np.clip(np.asarray(p, float), EPS, 1 - EPS); y = np.asarray(y, float)
    return float(-np.mean(y * np.log(p) + (1 - y) * np.log(1 - p)))
def flat_y(seqs): return [x["ok"] for s in seqs for x in s]


class GlobalMean:
    name = "global"
    def fit(self, tr, va):
        y = flat_y(tr); self.m = (sum(y) + 1) / (len(y) + 2); return self
    def predict(self, seqs): return [[self.m] * len(s) for s in seqs]


class KCMean:
    name = "kc_mean"
    def fit(self, tr, va):
        y = flat_y(tr); self.m = (sum(y) + 1) / (len(y) + 2); a = {}
        for s in tr:
            for x in s: c = a.setdefault(x["kc"], [0, 0]); c[0] += x["ok"]; c[1] += 1
        self.k = 2.0  # сглаживание к глобальному среднему (2 псевдонаблюдения)
        self.t = {kc: (v[0] + self.k * self.m) / (v[1] + self.k) for kc, v in a.items()}; return self
    def predict(self, seqs): return [[self.t.get(x["kc"], self.m) for x in s] for s in seqs]


class Elo:
    """p = σ(b + θ_s + β_kc): θ_s онлайн (стартует с 0 у каждого студента), β_kc учится на обучающих и замораживается."""
    name = "elo_irt"
    def _run(self, seqs, beta, Kt, Kb, b, learn_beta):
        out = []
        for s in seqs:
            th = 0.0; o = []
            for x in s:
                z = b + th + beta.get(x["kc"], 0.0); p = sig(z); o.append(p); g = x["ok"] - p
                th += Kt * g
                if learn_beta: beta[x["kc"]] = beta.get(x["kc"], 0.0) + Kb * g
            out.append(o)
        return out
    def fit(self, tr, va):
        y = flat_y(tr); m = (sum(y) + 1) / (len(y) + 2); self.b = logit(m); best = None
        for Kt, Kb in itertools.product([0.03, 0.06, 0.1, 0.2, 0.35, 0.5], [0.005, 0.02, 0.05]):
            beta = {}
            for _ in range(3): self._run(tr, beta, Kt, Kb, self.b, True)   # 3 прохода по обучающим
            v = ll(flat_y(va), sum(self._run(va, dict(beta), Kt, Kb, self.b, False), []))
            if best is None or v < best[0]: best = (v, Kt, Kb, dict(beta))
        _, self.Kt, self.Kb, self.beta = best; return self
    def predict(self, seqs): return self._run(seqs, self.beta, self.Kt, self.Kb, self.b, False)


class BKT:
    """Классический BKT: на каждый KC — p0, learn, slip, guess; EM (Баум–Велч) по обучающим последовательностям (студент × KC).
    Забывания нет (так в классическом BKT). KC с <15 наблюдений — общие параметры."""
    name = "bkt"
    @staticmethod
    def _em(seqs, iters=40):
        th = np.array([0.3, 0.15, 0.1, 0.2])  # p0, learn, slip, guess
        for _ in range(iters):
            p0, l, s, g = th
            A = np.array([[1 - l, l], [0, 1]])   # состояния: 0 не знает, 1 знает
            num = np.zeros(4); den = np.zeros(4)
            n0 = d0 = nl = dl = ns = ds = ng = dg = 0.0
            for o in seqs:
                T = len(o); E = np.zeros((T, 2))
                for t, y in enumerate(o):
                    E[t, 0] = g if y else 1 - g; E[t, 1] = 1 - s if y else s
                al = np.zeros((T, 2)); c = np.zeros(T)
                al[0] = np.array([1 - p0, p0]) * E[0]; c[0] = al[0].sum() or 1e-12; al[0] /= c[0]
                for t in range(1, T):
                    al[t] = (al[t - 1] @ A) * E[t]; c[t] = al[t].sum() or 1e-12; al[t] /= c[t]
                be = np.ones((T, 2))
                for t in range(T - 2, -1, -1):
                    be[t] = (A @ (E[t + 1] * be[t + 1])) / c[t + 1]
                gm = al * be
                n0 += gm[0, 1]; d0 += 1
                for t in range(T - 1):
                    xi = al[t][:, None] * A * (E[t + 1] * be[t + 1])[None, :] / c[t + 1]
                    nl += xi[0, 1]; dl += gm[t, 0]
                for t, y in enumerate(o):
                    ns += gm[t, 1] * (1 - y); ds += gm[t, 1]; ng += gm[t, 0] * y; dg += gm[t, 0]
            th = np.array([n0 / max(d0, 1e-9), nl / max(dl, 1e-9), ns / max(ds, 1e-9), ng / max(dg, 1e-9)])
            th = np.clip(th, [0.01, 0.01, 0.01, 0.01], [0.99, 0.6, 0.3, 0.3])   # ограничение «вырождения» (slip, guess < 0.3 — как в литературе)
        return th
    def fit(self, tr, va):
        by = {}
        for s in tr:
            d = {}
            for x in s: d.setdefault(x["kc"], []).append(x["ok"])
            for kc, o in d.items(): by.setdefault(kc, []).append(o)
        self.pool = self._em([o for v in by.values() for o in v])
        self.th = {kc: (self._em(v) if sum(map(len, v)) >= 15 else self.pool) for kc, v in by.items()}; return self
    def predict(self, seqs):
        out = []
        for s in seqs:
            L = {}; o = []
            for x in s:
                p0, l, sl, g = self.th.get(x["kc"], self.pool); pl = L.get(x["kc"], p0)
                o.append(pl * (1 - sl) + (1 - pl) * g)
                y = x["ok"]
                post = pl * ((sl if not y else 1 - sl)) / max(1e-12, pl * (1 - sl if y else sl) + (1 - pl) * (g if y else 1 - g))
                L[x["kc"]] = post + (1 - post) * l
            out.append(o)
        return out
