"""Check the planner with a second exact method that shares no code with it: dynamic programming over money, creators and big names."""
import pickle, subprocess, time
from common import *
import numpy as np, pandas as pd, config as C, evaluate as E, plantest as PT
from planner import Limits, check, solve, worth
from dp import dp, independent_check
rng = np.random.default_rng(C.SEED); R = {}; bad, gaps, infeasible, wrong, js = [], [], 0, 0, []; t0 = time.time(); PR = np.array([5000, 12000, 40000, 120000, 300000]); FO = np.array([5000, 20000, 100000, 500000, 3_000_000])
for k in range(1200):
    N = int(rng.integers(1, 60)); b = rng.choice(5, N, p=rng.dirichlet(np.ones(5))); price, fol = PR[b], FO[b]; lim = Limits(budget=int(rng.choice([15000, 48000, 60000, 100000, 333000, 600000, 1000000, 2000000])), min_creators=int(rng.integers(1, 9)), max_mega=int(rng.integers(0, 4)), max_posts=int(rng.integers(1, 4)), max_share=float(rng.choice([.1, .2, .35, .5, 1.0])))
    v = np.sort(rng.lognormal(10, 2, (N, 3)), 1) * (rng.random((N, 1)) > .1); cap = rng.integers(0, 4, N); n = solve(v, price, fol, lim, cap); z = dp(v, price, fol, lim, cap)
    if len(js) < 400: js.append(dict(price=price.tolist(), followers=fol.tolist(), v=v.tolist(), cap=cap.tolist(), lim=dict(budget=lim.budget, minCreators=lim.min_creators, maxMega=lim.max_mega, maxPosts=lim.max_posts, maxShare=lim.max_share), best=z))
    if z is None: infeasible += 1; wrong += int(n.sum() > 0); continue
    if n.sum() == 0: wrong += 1; continue
    f = [a for a, x in independent_check(n, price, fol, lim, cap).items() if x]; bad += f; q = np.flatnonzero(n); gaps.append(1 - v[q, n[q] - 1].sum() / z)
R["random_cases"] = {"cases": 1200, "with_a_legal_plan": len(gaps), "no_legal_plan_made_only_of_creators_worth_something": infeasible, "limits_broken": len(bad), "disagreements_about_whether_a_plan_exists": wrong, "largest_shortfall_from_the_best_plan": float(max(gaps)), "seconds": round(time.time() - t0, 1)}; print(R["random_cases"], bad[:3])
(WORK / "planner_js_cases.json").write_text(json.dumps(js))
# the real plans: limits, eligibility, optimality, and the score written out by hand
lim = Limits(); rows = []; from system import context
for w in ("tune", "final"):
    ctx = context(E.WINDOW[w][1]); cr = ctx["cr"]
    for r_ in ("clean", "planted"):
        for s in pickle.load(open(C.WORK / f"states_{w}_{r_}.pkl", "rb")):
            price, fol = ctx["price"][s["c"]], ctx["followers"][s["c"]]; use = PT.VARIANTS["full_by_rule"]; v = PT.value(s["u"], ctx["base_range"], s["pred"], s["trend"], use); hand = (.75 * s["pred"]["expected"] + .25 * s["pred"]["low"]) * (1 + .10 * np.tanh(s["trend"] / .05))[:, None]; assert np.allclose(v, hand)
            cap = np.where(s["risk"] >= .8, 0, np.where(s["risk"] >= .4, 1, 3)); n = solve(v, price, fol, lim, cap); q = np.flatnonzero(n); f = [a for a, x in independent_check(n, price, fol, lim, cap).items() if x]
            fit = ctx["fit"].fits(s["c"][q], s["D"], ctx["brief"]).all(); act = np.isin(s["c"][q], ctx["panel"].active(s["D"])).all(); z = dp(v, price, fol, lim, cap)
            rows.append({"window": w, "round": r_, "date": E.iso(s["D"]), "eligible": len(price), "creators": len(q), "posts": int(n.sum()), "spend": int((n * price).sum()), "largest_share": float((n * price).max() / 1e6), "big_names": int((fol[q] >= 1e6).sum()), "limits_broken": f, "all_fit_the_brief_and_posted_3_times": bool(fit and act), "shortfall_from_best": float(1 - v[q, n[q] - 1].sum() / z)})
R["real_plans"] = rows; R["real_plans_summary"] = {"plans": len(rows), "limits_broken": sum(len(x["limits_broken"]) for x in rows), "all_eligible": all(x["all_fit_the_brief_and_posted_3_times"] for x in rows), "highest_spend": max(x["spend"] for x in rows), "largest_share": max(x["largest_share"] for x in rows), "largest_shortfall": max(x["shortfall_from_best"] for x in rows)}; print(R["real_plans_summary"])
# units: both parts of the score are total views for the same number of posts
P = pd.read_parquet(WORK / "plan_final.parquet"); R["score_units"] = {"expected": "total views from n posts", "low": "total views from n posts, 10th percentile", "low_is_never_above_expected": bool((P.low <= P.expected + 1e-6).all()), "median_low_over_expected": float((P.low / P.expected.clip(lower=1)).median()), "share_of_score_from_low_estimate_at_the_median": float((.25 * P.low / (.75 * P.expected + .25 * P.low).clip(lower=1)).median()), "full_formula": "(0.75 x expected + 0.25 x low) x (1 + 0.10 x tanh(topic growth / 0.05))"}; print(R["score_units"])
# the weight on the low estimate: practice weeks only, three campaigns would need their states, so the headset campaign is used
R["weight_on_low_practice_weeks"] = {}; ctx = context(E.WINDOW["tune"][1])
for c_ in (0, .1, .25, .4, .6, .8, 1):
    tot = 0
    for s in pickle.load(open(C.WORK / "states_tune_clean.pkl", "rb")):
        S = ctx["panel"].outcome(s["c"], s["D"]); v = worth(s["pred"]["expected"], s["pred"]["low"], c_) * (1 + .1 * np.tanh(s["trend"] / .05))[:, None]; n = solve(v, ctx["price"][s["c"]], ctx["followers"][s["c"]], lim, np.where(s["risk"] >= .8, 0, np.where(s["risk"] >= .4, 1, 3))); q = np.flatnonzero(n); tot += S[q, n[q] - 1].sum()
    R["weight_on_low_practice_weeks"][str(c_)] = float(tot)
print({k: round(v / 1e6, 2) for k, v in R["weight_on_low_practice_weeks"].items()}); save("planner", R)
