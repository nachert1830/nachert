"""Общее для обучения понимальщика: пространства меток, цели из анкеты учителя, сборка анкеты из предсказаний, проверка схемы (через node)."""
import json, re, numpy as np

INTENTS = ["build", "concept", "answer", "off", "other"]
PARTS = ["how", "why", "what", "goal", "chk", "err", "concept"]
KINDS = ["pt", "line", "circ", "plane", "any"]
REL = ["none", "this", "next", "prev", "last"] + ["abs%d" % i for i in range(10)]
EXPL = re.compile(r"шаг\S*\s*(?:№\s*)?\d|\d\s*-?\s*(?:й|ом|м|ый)?\s+шаг|(перв|втор|трет|четв|пят|шест|седьм|восьм|девят|десят)\S*\s+шаг", re.I)
PART_ORDER = ["goal", "err", "chk", "concept"]
POSRX = {"how": re.compile(r"как(?![а-я])|откуда|где\s+\S+\s*(искать|найти)|постро|провест|провед|найти|получ", re.I), "why": re.compile(r"почему|пачему|зачем|нафиг|для чего|на кой", re.I), "what": re.compile(r"что\s+(это\s+)?(за|такое)|это\s+что", re.I)}


def step_class(form, k, n, text):
    s = form.get("step")
    if s is None: return "none"
    if not EXPL.search(text):
        if s == k: return "this"
        if s == k + 1: return "next"
        if s == k - 1: return "prev"
        if s == n - 1: return "last"
    return "abs%d" % min(s, 9)


def step_from(cls, k, n):
    v = {"none": None, "this": k, "next": k + 1, "prev": k - 1, "last": n - 1}.get(cls)
    if cls.startswith("abs"): v = int(cls[3:])
    return v if v is not None and 0 <= v < n else None


class Space:
    """Пространства меток по обучающим строкам."""
    def __init__(self, rows, lex, terms, cpt):
        self.lex, self.terms, self.cpt_ids = lex, list(terms), ["null"] + [c["id"] for c in cpt]
        self.tl = {t: v.get("l") for t, v in terms.items()}
        cnt = {}
        for r in rows:
            for o in r["form"]["objs"]:
                if o["l"] and not o["term"]: cnt[(o["l"], o["pr"])] = cnt.get((o["l"], o["pr"]), 0) + 1
        self.slots = sorted([s for s, c in cnt.items() if c >= 2], key=lambda s: (s[0], s[1] or 0))
        self.sidx = {s: i for i, s in enumerate(self.slots)}
        self.keys_of_slot = [s[0] for s in self.slots]

    def mask(self, r):
        ks = set(r["keys"]); return np.array([1.0 if s[0] in ks else 0.0 for s in self.slots], dtype=np.float32)

    def targets(self, r):
        f, k, n = r["form"], r["k"], r["n"]; T = {}
        T["intent"] = INTENTS.index(f["intent"]); T["parts"] = np.array([1.0 if p in f["parts"] else 0.0 for p in PARTS], np.float32)
        T["step"] = REL.index(step_class(f, k, n, r["text"]))
        T["kw"] = np.array([1.0 if w in f["kw"] else 0.0 for w in self.lex], np.float32)
        T["terms"] = np.array([1.0 if any(o["term"] == t for o in f["objs"]) else 0.0 for t in self.terms], np.float32)
        sl = np.zeros(len(self.slots), np.float32); ar = np.zeros(len(self.slots), np.float32)
        for o in f["objs"]:
            if o["l"] and not o["term"]:
                i = self.sidx.get((o["l"], o["pr"]))
                if i is not None: sl[i] = 1; ar[i] = 1.0 if o.get("arg") else 0.0
        T["slots"], T["arg"] = sl, ar
        T["deix"] = 1.0 if any(o["deix"] for o in f["objs"]) else 0.0; T["unk"] = 1.0 if any(o["unk"] for o in f["objs"]) else 0.0
        dk = [o["kind"] for o in f["objs"] if o["deix"]]; T["dkind"] = KINDS.index(dk[0]) if dk else 4
        T["cpt"] = self.cpt_ids.index(f["cpt"]) if f.get("cpt") in self.cpt_ids else 0
        return T

    def decode(self, P, r, thr=0.5):
        """P — словарь вероятностей головок для ОДНОЙ реплики → анкета (схема sw/form.js) и уверенность."""
        text, keys, kinds, k, n = r["text"], r["keys"], r["kinds"], r["k"], r["n"]; low = text.lower()
        it = INTENTS[int(np.argmax(P["intent"]))]; conf = [float(np.max(P["intent"]))]
        pr = P["parts"]; parts = [p for p, v in zip(PARTS, pr) if v >= thr]
        conf += [float(max(v, 1 - v)) for v in pr]
        sc = REL[int(np.argmax(P["step"]))]; conf.append(float(np.max(P["step"])))
        if it == "concept": parts = ["concept"]
        if it == "build":
            if "concept" in parts and len(parts) > 1 and False: pass
            if not parts: parts = [PARTS[int(np.argmax(pr[:6]))]]   # build без частей → самая вероятная (у учителя — how)
            def pos(p):
                if p in PART_ORDER: return -100 + PART_ORDER.index(p)
                m = POSRX[p].search(text); return m.start() if m else 999
            parts = sorted(set(parts), key=pos)[:3]
        else: parts = ["concept"] if it == "concept" else []
        objs = []; ks = set(keys)
        if it == "build":
            pos = lambda s: (low.find(s[0].lower()) if s[0].lower() in low else 999)
            sel = [(i, P["slots"][i]) for i in range(len(self.slots)) if self.keys_of_slot[i] in ks and P["slots"][i] >= thr]
            conf += [float(max(P["slots"][i], 1 - P["slots"][i])) for i in range(len(self.slots)) if self.keys_of_slot[i] in ks]
            if P["deix"] >= thr: objs.append({"l": None, "pr": None, "term": None, "kind": KINDS[int(np.argmax(P["dkind"]))], "deix": True, "unk": False})
            conf += [float(max(P["deix"], 1 - P["deix"])), float(max(P["unk"], 1 - P["unk"]))]
            ob = []
            for i, p in sel:
                key, prr = self.slots[i]; o = {"l": key, "pr": prr, "term": None, "kind": kinds.get(key, "pt"), "deix": False, "unk": False}
                if P["arg"][i] >= thr: o["arg"] = True
                ob.append((pos(self.slots[i]), o))
            for j, t in enumerate(self.terms):
                conf.append(float(max(P["terms"][j], 1 - P["terms"][j])))
                if P["terms"][j] >= thr:
                    l = self.tl.get(t); has = l and l in ks
                    ob.append((low.find(t[:4]) if t[:4] in low else 998, {"l": l if has else None, "pr": None, "term": t, "kind": kinds.get(l, "any") if has else "any", "deix": False, "unk": False}))
            if P["unk"] >= thr: ob.append((997, {"l": None, "pr": None, "term": None, "kind": "pt", "deix": False, "unk": True}))
            ob.sort(key=lambda x: x[0]); objs += [o for _, o in ob]
            dd = []; [dd.append(o) for o in objs if not any((o["l"], o["pr"], o["term"]) == (q["l"], q["pr"], q["term"]) and o["l"] for q in dd)]; objs = dd[:4]
        step = step_from(sc, k, n) if it == "build" else None
        kw = [w for w, v in zip(self.lex, P["kw"]) if v >= thr][:8] if it == "build" else []
        cid = self.cpt_ids[int(np.argmax(P["cpt"]))]; cpt = None
        if it == "concept" or (it == "build" and "concept" in parts): cpt = None if cid == "null" else cid
        form = {"v": 1, "intent": it, "parts": parts, "objs": objs, "step": step, "conf": 0.5, "src": "model", "kw": kw, "cpt": cpt}
        c = float(min(conf)) if conf else 0.5; form["conf"] = round(max(0.0, min(1.0, c)), 2)
        return form, c


def norm(s): return re.sub(r"[^a-zа-я0-9]+", " ", s.lower().replace("ё", "е")).strip()
def cgrams(s, n=4):
    s = " " + norm(s) + " "; return {s[i:i + n] for i in range(max(1, len(s) - n + 1))}
def jac(a, b): return len(a & b) / max(1, len(a | b))
