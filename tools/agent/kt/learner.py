"""Наш ученик (server/lib/agent/learner: ACT-R/FSRS + Elo) через node-мост. Два варианта: параметры по умолчанию и подобранные на обучающих.
Подбираемые параметры (11): b (смещение), k (вес памяти), K (скорость θ студента), Ks (скорость ψ по KC), c, alpha (распад ACT-R),
q.clean, q.fail (сила следа после успеха/ошибки), W1..W3 (вес попытки после подсказки idea/short/full).
Метод: Powell с границами на log-loss обучающих студентов (≤ budget вычислений), старт — значения по умолчанию;
выбор «подобранный или по умолчанию» — по валидационным студентам (подобранный берётся, только если не хуже на валидации)."""
import json, subprocess, os, numpy as np
from scipy.optimize import minimize
HERE = os.path.dirname(os.path.abspath(__file__))
NAMES = ["b", "k", "K", "Ks", "c", "alpha", "q.clean", "q.fail", "W1", "W2", "W3"]
X0 = np.array([0.9, 1.5, 0.25, 0.35, 0.25, 0.3, 1.0, 0.1, 0.6, 0.35, 0.1])
LO = np.array([-2.0, 0.05, 0.0, 0.0, 0.02, 0.02, 0.1, 0.0, 0.0, 0.0, 0.0])
HI = np.array([3.0, 4.0, 1.5, 1.5, 1.0, 1.0, 3.0, 1.0, 1.0, 1.0, 1.0])


def to_params(x, mem="actr"):
    x = np.clip(x, LO, HI)
    P = {"b": x[0], "k": x[1], "K": x[2], "Ks": x[3], "c": x[4], "alpha": x[5], "q": {"clean": x[6], "fail": x[7]}, "W": [1, x[8], x[9], x[10]]}
    if mem != "actr": P["mem"] = mem
    return json.loads(json.dumps(P, default=float))


class Bridge:
    def __init__(self):
        self.p = subprocess.Popen(["node", os.path.join(HERE, "bridge.js")], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, bufsize=1)
        self.n = 0
    def call(self, q):
        self.p.stdin.write(json.dumps(q) + "\n"); self.p.stdin.flush()
        r = json.loads(self.p.stdout.readline())
        if "err" in r: raise RuntimeError(r["err"])
        return r
    def load(self, seqs):
        self.n += 1; sid = "d%d" % self.n
        self.call({"cmd": "load", "id": sid, "seqs": [[{"ref": x["ref"], "kc": [x["kc"]], "t": x["ts"], "ok": x["ok"], "assist": min(3, x["h"])} for x in s] for s in seqs]})
        return sid
    def close(self):
        try: self.p.stdin.close(); self.p.wait(5)
        except Exception: self.p.kill()


_B = None
def bridge():
    global _B
    if _B is None: _B = Bridge()
    return _B


class Learner:
    def __init__(self, tuned=False, mem="actr", budget=350):
        self.tuned, self.mem, self.budget = tuned, mem, budget
        self.name = "learner_" + ("tuned" if tuned else "default") + ("" if mem == "actr" else "_" + mem)
        self.x = X0.copy(); self.params = None; self.info = {}
    def fit(self, tr, va):
        B = bridge()
        if not self.tuned:
            self.params = {"mem": self.mem} if self.mem != "actr" else None; return self
        dt, dv = B.load(tr), B.load(va)
        f = lambda x: B.call({"cmd": "ll", "id": dt, "params": to_params(x, self.mem)})["ll"]
        l0 = f(X0)
        res = minimize(f, X0, method="Powell", bounds=list(zip(LO, HI)), options={"maxfev": self.budget, "xtol": 1e-2, "ftol": 1e-5})
        xt = np.clip(res.x, LO, HI)
        v0 = B.call({"cmd": "ll", "id": dv, "params": to_params(X0, self.mem)})["ll"]
        v1 = B.call({"cmd": "ll", "id": dv, "params": to_params(xt, self.mem)})["ll"]
        use = v1 <= v0
        self.x = xt if use else X0.copy()
        self.params = to_params(self.x, self.mem)
        self.info = {"train_ll_default": l0, "train_ll_tuned": float(res.fun), "val_ll_default": v0, "val_ll_tuned": v1, "used_tuned": bool(use),
                     "nfev": int(res.nfev), "x": dict(zip(NAMES, map(float, self.x)))}
        return self
    def predict(self, seqs):
        return bridge().call({"cmd": "p", "params": self.params, "seqs": [[{"ref": x["ref"], "kc": [x["kc"]], "t": x["ts"], "ok": x["ok"], "assist": min(3, x["h"])} for x in s] for s in seqs]})["p"]
