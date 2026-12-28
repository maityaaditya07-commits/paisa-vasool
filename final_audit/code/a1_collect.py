"""Collect every prediction and purchase once, so all later experiments read the same tables.
   python a1_collect.py posts        post-level predictions, tuning and final weeks
   python a1_collect.py plan tune|final   plan-date forecasts, and what each plan variant bought
"""
import pickle, sys, json
from common import *
import numpy as np, pandas as pd, config as C, evaluate as E, plantest as PT
from prepare import TUNE0, TEST0, TEST1
if sys.argv[1] == "posts":
    from intel import Intel, load_rows
    from features import FEATURES, SHORT
    m = load_rows(); i = np.flatnonzero((m.day >= TUNE0) & ~(m.unseen & (m.day < TEST0))); m = m.iloc[i].copy()
    X = pd.read_parquet(C.WORK / "features.parquet", columns=FEATURES).to_numpy(np.float32)[i]; S = pd.read_parquet(C.WORK / "features_short.parquet").iloc[i]
    I = Intel(); m["mid"], m["lo"], m["hi"] = I.predict(X); m["lo_raw"], m["hi_raw"] = I.m["lo"].predict(X), I.m["hi"].predict(X)
    m["short"] = I.predict_short(S[SHORT].to_numpy(np.float32), S.base.to_numpy(), m.usual.to_numpy())
    cr = pd.read_parquet(C.WORK / "creators.parquet"); m["band"] = cr.band.to_numpy()[m.c]; m["window"] = np.where(m.day < TEST0, "tune", "final")
    m.to_parquet(WORK / "posts.parquet"); print(m.groupby(["window", "unseen"]).size())
else:
    from system import context
    w = sys.argv[2]; a, b = E.WINDOW[w]; ctx = context(b); cr, P = ctx["cr"], ctx["panel"]
    # every active creator on each weekly date whose 28 days end inside the window
    last = TEST0 - C.EMBARGO_DAYS + 1 if w == "tune" else TEST1; rows = []
    for D in range(a, last - C.HORIZON_DAYS + 1, 7):
        c = P.active(D); c = c if w == "final" else c[~P.unseen[c]]; X, u = P.rows(c, D); pr = ctx["planintel"].predict(X, u); S = P.outcome(c, D); fit = ctx["fit"].fits(c, D, ctx["brief"])
        for n in (0, 1, 2): rows.append(pd.DataFrame({"D": D, "c": c, "n": n + 1, "usual": u, "expected": pr["expected"][:, n], "low": pr["low"][:, n], "high": pr["high"][:, n], "earned": S[:, n], "fits": fit}))
    t = pd.concat(rows); t["band"] = cr.band.to_numpy()[t.c]; t["unseen"] = cr.unseen.to_numpy()[t.c]; t.to_parquet(WORK / f"plan_{w}.parquet")
    f = C.RESULTS / "settle" / f"{w}_decisions.json"; dec = json.loads(f.read_text())["decisions"]; saved = json.loads((C.RESULTS / w / "plan.json").read_text()); buys = []
    day, views, start, vid = P.day, P.views, P.start, ctx["posts"].vid.to_numpy()
    for r in ("clean", "planted"):
        for k, s in enumerate(pickle.load(open(C.WORK / f"states_{w}_{r}.pkl", "rb"))):
            D = s["D"]; dd = {int(x["index"]): x["decision"] for x in dec if x["round"] == r and x["date"] == E.iso(D)}; ch = PT.plans(ctx, s, dd); S = P.outcome(s["c"], D); got = PT.score(ctx, s, ch)
            for v, n in ch.items():
                assert abs(got[v] - saved[r]["dates"][k]["earned"][v]) < 1e-6, (w, r, k, v)          # must reproduce the saved result exactly
                for i in np.flatnonzero(n):
                    c = int(s["c"][i]); q = start[c] + np.searchsorted(day[start[c]:start[c + 1]], D); z = start[c] + np.searchsorted(day[start[c]:start[c + 1]], D + 28); each = [float(x) for x in views[q:min(z, q + n[i])]]; ids = [vid[x] for x in range(q, min(z, q + n[i]))]; ids += [None] * (n[i] - len(each)); each += [0.0] * (n[i] - len(each)); ids += [None] * (3 - len(ids))
                    buys.append(dict(window=w, round=r, date=E.iso(D), variant=v, creator=E.code(cr, c), c=c, posts=int(n[i]), price=int(ctx["price"][c]), followers=int(cr.followers[c]), band=int(cr.band[c]), usual=float(s["u"][i]), expected=float(s["pred"]["expected"][i, n[i]-1]), low=float(s["pred"]["low"][i, n[i]-1]), high=float(s["pred"]["high"][i, n[i]-1]), risk=float(s["risk"][i]), damaged=bool(s["kind"][i] != "clean"), id1=ids[0], id2=ids[1], id3=ids[2], post1=each[0], post2=each[1] if n[i] > 1 else np.nan, post3=each[2] if n[i] > 2 else np.nan))
    pd.DataFrame(buys).to_parquet(WORK / f"buys_{w}.parquet"); print(w, len(t), "forecast rows;", len(buys), "purchases; every saved plan total reproduced exactly")
