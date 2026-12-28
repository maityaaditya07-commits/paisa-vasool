"""Original against improved, inside the planner. The improved parts were fitted and chosen on practice weeks (a2 to b4); the final weeks are reported after the fact.
Improved forecast: one correction for each side of the range (the scale was dropped: it was not reliable). Improved trust check: the wider Auditor at its practice-week cut-offs."""
import pickle
from common import *
import numpy as np, pandas as pd, config as C, evaluate as E, plantest as PT, scenarios as S, auditor as A
from system import context
from sklearn.ensemble import HistGradientBoostingClassifier as HGB
cal, au = load("calibration"), load("auditor"); ql, qh = cal["plan_dates"]["quantile"]["fitted"]["q"]; doubt, block = au["thresholds"]["wider"]["doubt"], au["thresholds"]["wider"]["block"]
z = np.load(WORK / "auditor_fit.npz"); y = z["kind"] != "untouched"; w = np.where(y, .2 * (~y).sum() / y.sum() / .8, 1.0); models = [HGB(max_iter=200, learning_rate=.05, max_leaf_nodes=15, min_samples_leaf=25, l2_regularization=5, max_features=.5, random_state=s).fit(z["X"], y, sample_weight=w) for s in range(3)]
def better(pred):
    n = np.array([1, 2, 3]); one = lambda v, d: n * np.maximum((v / n + 1) * np.exp(d) - 1, 0); lo, hi = one(pred["low"], -ql), one(pred["high"], qh); e = pred["expected"]; return {"expected": np.maximum(e, lo), "low": lo, "high": np.maximum(hi, lo)}
def job(h): return S.look(S.Hist(h.day, h.views, h.row, h.known))
R = {"range_correction_log": {"low": ql, "high": qh}, "wider_auditor_cut_offs": {"doubt": doubt, "block": block}, "plans": {}}
for win, name in (("tune", "practice"), ("final", "final")):
    ctx = context(E.WINDOW[win][1]); S.ready(ctx["posts"], ctx["cr"], A._P["proba"])
    for r_, rn in (("clean", "honest records"), ("planted", "one creator in five tampered")):
        t = {v: {"views": 0.0, "rupees_to_tampered": 0, "untouched_creator_dates_doubted_or_blocked": 0, "same_plan_as_original": 0} for v in ("original", "corrected ranges", "corrected ranges and wider Auditor")}
        for s in pickle.load(open(C.WORK / f"states_{win}_{r_}.pkl", "rb")):
            Q = ctx["panel"].outcome(s["c"], s["D"]); good = s["kind"] == "clean"; price, fol = ctx["price"][s["c"]], ctx["followers"][s["c"]]; r2 = np.mean([m.predict_proba(np.stack(A.pmap(job, s["H"], workers=4)))[:, 1] for m in models], 0); first = None
            for v, pred, risk, a, b in (("original", s["pred"], s["risk"], .4, .8), ("corrected ranges", better(s["pred"]), s["risk"], .4, .8), ("corrected ranges and wider Auditor", better(s["pred"]), r2, doubt, block)):
                n = PT.solve(PT.value(s["u"], ctx["base_range"], pred, s["trend"], PT.VARIANTS["full_by_rule"]), price, fol, ctx["limits"], np.where(risk >= b, 0, np.where(risk >= a, 1, 3))); q = np.flatnonzero(n); first = n if first is None else first; x = t[v]
                x["views"] += float((Q[q, n[q] - 1] * good[q]).sum()); x["rupees_to_tampered"] += int((n * price)[~good].sum()); x["untouched_creator_dates_doubted_or_blocked"] += int(((risk >= a) & good).sum()); x["same_plan_as_original"] += int((n == first).all())
        R["plans"].setdefault(name, {})[rn] = t; print(name, rn, {v: (round(x["views"] / 1e6, 2), x["rupees_to_tampered"], x["untouched_creator_dates_doubted_or_blocked"], x["same_plan_as_original"]) for v, x in t.items()})
save("before_after", R)
