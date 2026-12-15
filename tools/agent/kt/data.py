"""Загрузка выгрузки лаборатории → последовательности оценённых взаимодействий по студентам."""
import json, collections


def load(path):
    """→ {lid: [dict(kc, ok, h, ts, ref, e)]}, упорядочено по ts. Оценённые: res, gs, retry (ok 0/1)."""
    seqs = collections.defaultdict(list)
    skipped = collections.Counter()
    with open(path, encoding="utf-8") as f:
        for ln in f:
            ln = ln.strip()
            if not ln: continue
            try: r = json.loads(ln)
            except Exception: skipped["bad"] += 1; continue
            e = r.get("e")
            if e not in ("res", "gs", "retry") or r.get("ok") not in (0, 1) or "lid" not in r or "ts" not in r:
                skipped[e or "?"] += 1; continue
            if e == "gs":
                kc = r.get("sk") or "%s:%s:%s" % (r.get("sec"), r.get("id", r.get("tid")), r.get("k"))
                h = 0
            else:
                kc = r.get("t")
                if not kc: skipped["nokc"] += 1; continue
                h = int(r.get("h") or 0)
            seqs[r["lid"]].append(dict(kc=str(kc), ok=int(r["ok"]), h=h, ts=float(r["ts"]), e=e, ref="%s:%s" % (e, kc)))
    for v in seqs.values(): v.sort(key=lambda x: x["ts"])
    return dict(seqs), dict(skipped)
