"""Forecasts of what the planner BUYS, against forecasts of everyone it could have bought. Picking the highest forecasts also picks the luckiest."""
from common import *
import numpy as np, pandas as pd
H = pd.concat([pd.read_parquet(WORK / f"buys_{w}.parquet") for w in ("tune", "final")]); H = H[(H["round"] == "clean")].assign(brief="Budget gaming headset"); X = pd.concat([pd.read_parquet(WORK / f"briefs_{w}.parquet") for w in ("tune", "final")]); A = pd.concat([H, X]); A = A[A.variant == "full_by_rule"].copy()
A["earned"] = A[["post1", "post2", "post3"]].sum(axis=1); A["cap"] = np.minimum(A.earned, 12 * A.posts * (A.usual + 1)); A["inside"] = (A.earned >= A.low) & (A.earned <= A.high); A["below"] = A.earned < A.low; R = {}
P = {w: pd.read_parquet(WORK / f"plan_{w}.parquet") for w in ("tune", "final")}
for w in ("tune", "final"):
    x = A[A.window == w]; n = x[x.creator != "ST-1499"]; e = P[w][P[w].fits & (P[w].n == 1)]
    R["practice" if w == "tune" else "final"] = {k: {"purchases": len(t), "creators": int(t.c.nunique()), "expected_over_capped_earned": float(t.expected.sum() / t.cap.sum()), "median_earned_over_expected": float((t.earned / t.expected).median()), "inside_range": float(t.inside.mean()), "below_range": float(t.below.mean())} for k, t in (("bought, three campaigns", x), ("bought, without ST-1499", n), ("bought, headset campaign only", x[x.brief.str.contains("headset")]), ("bought, headset campaign, without ST-1499", n[n.brief.str.contains("headset")]))}
    c = np.minimum(e.earned, 12 * (e.usual + 1)); R["practice" if w == "tune" else "final"]["everyone who fits the headset brief, one post"] = {"purchases": len(e), "expected_over_capped_earned": float(e.expected.sum() / c.sum()), "median_earned_over_expected": float((e.earned / e.expected.clip(lower=1)).median()), "inside_range": float(((e.earned >= e.low) & (e.earned <= e.high)).mean())}
# intervals, and a test of the "luckiest" idea on everyone who fits: do forecasts run higher where the planner would look first?
def ci(x, z):
    ids, inv = np.unique(x.c, return_inverse=True); a, b = np.bincount(inv, x.expected), np.bincount(inv, z); W = np.random.default_rng(3).multinomial(len(ids), np.full(len(ids), 1 / len(ids)), size=3000); r = (W @ a) / np.maximum(W @ b, 1); return {"value": float(x.expected.sum() / z.sum()), "low": float(np.quantile(r, .025)), "high": float(np.quantile(r, .975)), "purchases": len(x), "creators": len(ids)}
cr = pd.read_parquet(ROOT / "data/work/creators.parquet")
for w, name in (("tune", "practice"), ("final", "final")):
    x = A[(A.window == w) & (A.creator != "ST-1499")]; o = {"headset picks": ci(x[x.brief.str.contains("headset")], x[x.brief.str.contains("headset")].cap), "picks of the two other campaigns": ci(x[~x.brief.str.contains("headset")], x[~x.brief.str.contains("headset")].cap)}
    e = P[w]; e = e[e.fits & (e.n == 1) & (e.c != 1499) & (e.D <= e.D.min() + 28)].copy(); e["cap"] = np.minimum(e.earned, 12 * (e.usual + 1)); e["place"] = (e.expected / cr.price.to_numpy()[e.c]).groupby(e.D).rank(ascending=False)
    for n_, m in (("ranked 1 to 10 for value on each date", e.place <= 10), ("ranked 11 to 40", (e.place > 10) & (e.place <= 40)), ("ranked below 40", e.place > 40)): o[n_] = ci(e[m], e[m].cap)
    R[name]["expected over earned, without ST-1499, with intervals"] = o
R["verdict"] = "the periods disagree. On practice weeks picks earned more than forecast, though for the headset the interval includes no difference. On the final weeks, without ST-1499, headset picks earned about half of forecast and the other campaigns' picks about 86%. On the final weeks forecasts run higher for the best-ranked creators, as picking the luckiest would do. It is a possible cause, not a proven one."
save("selection", R); [print(w, k, round(v["value"], 2), round(v["low"], 2), round(v["high"], 2)) for w in ("practice", "final") for k, v in R[w]["expected over earned, without ST-1499, with intervals"].items()]
