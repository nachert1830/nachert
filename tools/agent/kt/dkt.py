"""DKT: GRU по токенам (kc, ok, подсказка?) → вероятность верного ответа на КАЖДЫЙ KC; на шаге t берём выход для kc_t (Piech 2015).
Стартовый токен даёт прогноз первого шага. Ранняя остановка по log-loss валидационных студентов; ансамбль сидов — отдельная строка."""
import numpy as np, torch, torch.nn as nn
torch.set_num_threads(4)


class Net(nn.Module):
    def __init__(s, nk, emb=32, hid=48, drop=0.2):
        super().__init__(); s.nk = nk
        s.emb = nn.Embedding(nk * 4 + 2, emb, padding_idx=nk * 4 + 1); s.gru = nn.GRU(emb, hid, batch_first=True)
        s.drop = nn.Dropout(drop); s.out = nn.Linear(hid, nk)
    def forward(s, x): h, _ = s.gru(s.emb(x)); return s.out(s.drop(h))


class DKT:
    def __init__(self, seed=0, quick=False, hid=48):
        self.seed, self.quick, self.hid = seed, quick, hid; self.name = "dkt_s%d" % seed
        self.epochs = 12 if quick else 80; self.patience = 4 if quick else 8; self.info = {}
    def _enc(self, seqs):
        nk = self.nk; L = max(len(s) for s in seqs)
        X = np.full((len(seqs), L + 1), nk * 4 + 1, dtype=np.int64); K = np.zeros((len(seqs), L), dtype=np.int64)
        Y = np.zeros((len(seqs), L), dtype=np.float32); M = np.zeros((len(seqs), L), dtype=np.float32)
        for i, s in enumerate(seqs):
            X[i, 0] = nk * 4
            for t, x in enumerate(s):
                k = self.kc2i.get(x["kc"], nk - 1)   # неизвестный KC → общая «прочее» ячейка
                K[i, t] = k; Y[i, t] = x["ok"]; M[i, t] = 1; X[i, t + 1] = k * 4 + x["ok"] * 2 + (1 if x["h"] > 0 else 0)
        return [torch.tensor(a) for a in (X, K, Y, M)]
    def _loss(self, net, seqs):
        X, K, Y, M = self._enc(seqs); lo = net(X[:, :-1]).gather(2, K.unsqueeze(2)).squeeze(2)
        l = nn.functional.binary_cross_entropy_with_logits(lo, Y, reduction="none"); return (l * M).sum() / M.sum(), lo
    def fit(self, tr, va):
        torch.manual_seed(self.seed); rng = np.random.RandomState(self.seed)
        names = sorted({x["kc"] for s in tr for x in s}); self.kc2i = {k: i for i, k in enumerate(names)}; self.nk = len(names) + 1
        net = Net(self.nk, hid=self.hid); opt = torch.optim.Adam(net.parameters(), lr=4e-3, weight_decay=1e-5)
        best = (1e9, None, 0); self.hist = []
        for ep in range(self.epochs):
            net.train(); idx = rng.permutation(len(tr))
            for b in range(0, len(idx), 16):
                l, _ = self._loss(net, [tr[i] for i in idx[b:b + 16]]); opt.zero_grad(); l.backward()
                nn.utils.clip_grad_norm_(net.parameters(), 1.0); opt.step()
            net.eval()
            with torch.no_grad(): v = float(self._loss(net, va)[0])
            self.hist.append(v)
            if v < best[0] - 1e-4: best = (v, {k: t.clone() for k, t in net.state_dict().items()}, ep)
            elif ep - best[2] >= self.patience: break
        net.load_state_dict(best[1]); net.eval(); self.net = net; self.info = {"best_epoch": best[2], "val_ll": best[0], "epochs_run": len(self.hist)}
        return self
    def predict(self, seqs):
        out = []
        with torch.no_grad():
            for b in range(0, len(seqs), 32):
                ch = seqs[b:b + 32]; X, K, Y, M = self._enc(ch); p = torch.sigmoid(self.net(X[:, :-1]).gather(2, K.unsqueeze(2)).squeeze(2)).numpy()
                out += [list(map(float, p[i, :len(s)])) for i, s in enumerate(ch)]
        return out
