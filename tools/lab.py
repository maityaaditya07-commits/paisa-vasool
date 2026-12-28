"""Real records for the three small games on the website, on the plan date the prototype uses (1 September 2019).
Everything is drawn with a fixed seed and shown whatever it turns out to be. The one hand-picked case is GA-2318 on 4 August,
because it is the honest creator our Auditor blocked in the final test, and the page says so.
    .venv/bin/python tools/lab.py     writes app/src/lab.json"""
import json, os, sys
from pathlib import Path
os.environ.setdefault("OMP_NUM_THREADS", "1")
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "engine"))
import numpy as np, auditor as A, config as C, evaluate as E, trend as T
from system import get, pools, truncated
from prepare import TEST0, TEST1
D = TEST0 + 28; rng = np.random.default_rng(2026); posts, cr, proba, pairs = truncated(TEST1); A.prepare(posts, cr, proba); aud = get("auditor"); app = json.loads((ROOT / "app/src/data.json").read_text())
code = lambda c: E.code(cr, int(c)); fits = app["fits_headset"]; num = {x: int(x[3:]) for x in fits}
def record(c, h):
    m = A.measure(h); x = m[None]; like = A._P["likes"][h.row]
    return {"id": code(c), "day": (h.day - h.day[0]).tolist(), "v": [round(float(np.log10(v + 1)), 3) for v in h.views], "l": [round(float(100 * max(a, 0) / max(b, 1)), 2) for a, b in zip(like, h.views)], "risk": round(float(aud.risk(x)[0]), 3), "facts": E.audit_facts(m, aud.reason(x)[0]) if aud.risk(x)[0] >= .15 else []}
pool, _ = pools(cr); ok = [c for c in num.values() if c != 2318 and 80 <= len(A.history(c, D).day) <= 300]; pick = rng.choice(ok, 6, replace=False); rounds = []
for k, (kind, three) in enumerate((("burst", pick[:3]), ("gap", pick[3:]))):
    bad = int(rng.integers(0, 3)); R = []
    for i, c in enumerate(three):
        h = A.history(int(c), D, D - C.EMBARGO_DAYS)
        was = h
        if i == bad: h = h.damage(kind, rng, None) or h
        r = record(c, h); g = int(np.argmax(np.diff(h.day))); r["mark"] = [] if i != bad else np.flatnonzero(h.views != was.views).tolist() if kind == "burst" else [g, g + 1]; R.append(r)
    rounds.append({"kind": kind, "tampered": bad, "records": R})
c = 2318; h = A.history(c, TEST0, TEST0 - C.EMBARGO_DAYS); more = [x for x in ok if x not in set(pick)]; other = rng.choice(more, 2, replace=False); rounds.append({"kind": "none", "tampered": -1, "records": [record(other[0], A.history(int(other[0]), D, D - C.EMBARGO_DAYS)), record(c, h), record(other[1], A.history(int(other[1]), D, D - C.EMBARGO_DAYS))]})
k = T.Counts(posts, cr.unseen.to_numpy(), T.load_topics(), pairs, end=TEST1); f, g, fc = T.features(k, D), T.growth(k, D), get("trend").forecast(k, D); okt = f.ok.to_numpy(); top = T.fastest(g, okt); order = np.argsort(-np.where(okt, fc.chance, -1), kind="stable"); mine = order[:6]; rest = rng.choice([i for i in np.flatnonzero(okt) if i not in set(order[:10])], 6, replace=False)
tiles = [{"n": k.topics[i], "scout": bool(i in set(mine)), "chance": round(float(fc.chance[i]), 2), "grew": round(float(g[i]), 2), "top": bool(top[i])} for i in rng.permutation(np.concatenate([mine, rest]))]
out = {"date": E.iso(D), "auditor": rounds, "trend": tiles, "intel": [fits[int(i)] for i in rng.choice(len(fits), 6, replace=False)]}
(ROOT / "app/src/lab.json").write_text(json.dumps(out, separators=(",", ":"))); print((ROOT / "app/src/lab.json").stat().st_size // 1024, "KB")
for r in rounds: print(r["kind"], r["tampered"], [(x["id"], len(x["v"]), x["risk"], x["facts"][:1]) for x in r["records"]])
print([(t["n"], t["scout"], t["grew"], t["top"]) for t in tiles]); print(out["intel"])
