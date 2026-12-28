"""The brief's tampering 100 times: the submitted Auditor against the wider version, on the same tampered creators as the project's own test.   python c4_hundred.py"""
import sys, time
import pickle
from common import *
import numpy as np, pandas as pd, config as C, evaluate as E, plantest as PT, scenarios as S, auditor as A
from system import context
from sklearn.ensemble import HistGradientBoostingClassifier as HGB
au = load("auditor"); doubt, block = au["thresholds"]["wider"]["doubt"], au["thresholds"]["wider"]["block"]
z = np.load(WORK / "auditor_fit.npz"); y = z["kind"] != "untouched"; w = np.where(y, .2 * (~y).sum() / y.sum() / .8, 1.0); models = [HGB(max_iter=200, learning_rate=.05, max_leaf_nodes=15, min_samples_leaf=25, l2_regularization=5, max_features=.5, random_state=s).fit(z["X"], y, sample_weight=w) for s in range(3)]
def job(h): return S.look(S.Hist(h.day, h.views, h.row, h.known))
R = {}; t0 = time.time()
# the brief's tampering 100 times, as in the project's own test: 20 draws on each final date, forecasts as submitted
from system import pools
ctx = context(E.WINDOW["final"][1]); S.ready(ctx["posts"], ctx["cr"], A._P["proba"]); states = pickle.load(open(C.WORK / "states_final_clean.pkl", "rb")); lg = [ctx["forecast"](s["D"]) for s in states]; base2 = [np.mean([m.predict_proba(np.stack(A.pmap(job, s["H"], workers=4)))[:, 1] for m in models], 0) for s in states]
def one(a):
    w_, seed = a; s = states[w_]; c, D = s["c"], s["D"]; H, kind = PT.plant(s["H"], c, ctx["pool"], D, seed); bad = np.flatnonzero(kind != "clean"); L = A._P["likes"].base
    sw = {int(c[i]): (H[i].day, H[i].views, L[H[i].row], A._P["dur"][H[i].row], ctx["panel"].vc[H[i].row]) for i in bad}; X, u = ctx["panel"].rows(c[bad], D, sw); pr = ctx["planintel"].predict(X, u); pred = {q: v.copy() for q, v in s["pred"].items()}; U, tr, r1, r2 = s["u"].copy(), s["trend"].copy(), s["risk"].copy(), base2[w_].copy()
    for q in pred: pred[q][bad] = pr[q]
    U[bad] = u; tr[bad] = [ctx["exposure"].score(int(c[i]), D, lg[w_], H[i].row) for i in bad]; M = np.stack([job(H[i]) for i in bad]); r1[bad] = ctx["auditor"].risk(M[:, :len(A.COLS)]); r2[bad] = np.mean([m.predict_proba(M)[:, 1] for m in models], 0); Q, good, price, fol = ctx["panel"].outcome(c, D), kind == "clean", ctx["price"][c], ctx["followers"][c]; out = []
    for r, a_, b_ in ((r1, .4, .8), (r2, doubt, block)): n = PT.solve(PT.value(U, ctx["base_range"], pred, tr, PT.VARIANTS["full_by_rule"]), price, fol, ctx["limits"], np.where(r >= b_, 0, np.where(r >= a_, 1, 3))); q = np.flatnonzero(n); out.append((float((Q[q, n[q] - 1] * good[q]).sum()), int((n * price)[~good].sum())))
    return out
if len(sys.argv) > 1: t1 = time.time(); one((0, 90000)); raise SystemExit(f"setup {t1 - t0:.0f} s, one plan {time.time() - t1:.1f} s")
Z_ = np.array(A.pmap(one, [(w_, 90000 + 100 * w_ + k_) for w_ in range(5) for k_ in range(20)], workers=4, chunk=2)); saved = json.loads((C.RESULTS / "final" / "plan_repeat.json").read_text()); assert abs(Z_[:, 0, 0].mean() - saved["earned"]["full_by_rule"]) < 1 and abs(Z_[:, 0, 1].mean() - saved["money_on_damaged"]["full_by_rule"]) < 1          # the locked version must give the saved result
d_ = Z_[:, 1, 0] - Z_[:, 0, 0]; R["hundred_tampered_plans"] = {"note": "the brief's three kinds only, which is what the locked Auditor was built for", "views_per_plan": {"original": Z_[:, 0, 0].mean(), "wider Auditor": Z_[:, 1, 0].mean()}, "rupees_to_tampered_per_plan": {"original": Z_[:, 0, 1].mean(), "wider Auditor": Z_[:, 1, 1].mean()}, "difference_in_views": d_.mean(), "standard_error": d_.std(ddof=1) / 10, "wider_better": int((d_ > 0).sum()), "wider_worse": int((d_ < 0).sum()), "same": int((d_ == 0).sum())}
_, held = pools(ctx["cr"]); c_ = np.concatenate([s["c"] for s in states]); new = np.isin(c_, held); R["untouched_creator_dates_flagged_among_creators_neither_trained_on"] = {"creator_dates": int(new.sum()), "original": int((np.concatenate([s["risk"] for s in states])[new] >= .4).sum()), "wider Auditor": int((np.concatenate(base2)[new] >= doubt).sum())}; print(R["hundred_tampered_plans"], R["untouched_creator_dates_flagged_among_creators_neither_trained_on"])
save("hundred_plans", R)
