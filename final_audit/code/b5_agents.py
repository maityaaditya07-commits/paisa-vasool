"""Each agent on its own job, then each alone, removed and combined inside the planner."""
import pickle
from common import *
import numpy as np, pandas as pd, config as C, evaluate as E, plantest as PT, trend as T
from system import context
from scipy.stats import hypergeom
R = {}; VAR = {"no agents": (0, 0, 0), "Influencer Intel only": (1, 0, 0), "Trend Scout only": (0, 1, 0), "Campaign Auditor only": (0, 0, 1), "without Influencer Intel": (0, 1, 1), "without Trend Scout": (1, 0, 1), "without Campaign Auditor": (1, 1, 0), "all three": (1, 1, 1)}
for w, name in (("final", "final"), ("tune", "practice")):
    a, b = E.WINDOW[w]; ctx = context(b); k, scout, rows = ctx["counts"], ctx["scout"], []
    for j in range(5):                                           # Trend Scout, with one more baseline: what grew at the same time last year
        D = a + 7 * j; f, g, fc = T.features(k, D), T.growth(k, D), scout.forecast(k, D); ok = f.ok.to_numpy(); n = int(ok.sum()); top = int(T.fastest(g, ok).sum()); h = T.hits(fc.chance.to_numpy(), g, ok)
        rows.append({"date": E.iso(D), "topics": n, "fastest_fifth": top, "scout": h, "last_month": T.hits(f.g1.to_numpy(), g, ok), "same_weeks_last_year": T.hits(f.ly.to_numpy(), g, ok), "random": 10 * top / n, "chance_of_this_many_by_luck": float(hypergeom.sf(h - 1, n, top, 10))})
    R.setdefault("trend_scout", {})[name] = {"dates": rows, "mean": {q: float(np.mean([r[q] for r in rows])) for q in ("scout", "last_month", "same_weeks_last_year", "random")}, "dates_better_than_last_month": int(sum(r["scout"] > r["last_month"] for r in rows)), "dates_better_than_random": int(sum(r["scout"] > r["random"] for r in rows))}
    for r_, rn in (("clean", "honest records"), ("planted", "one creator in five tampered")):
        tot = {v: {"views": 0.0, "rupees_to_tampered": 0, "spend": 0, "by_date": []} for v in VAR}
        for s in pickle.load(open(C.WORK / f"states_{w}_{r_}.pkl", "rb")):
            S = ctx["panel"].outcome(s["c"], s["D"]); good = s["kind"] == "clean"; price, fol = ctx["price"][s["c"]], ctx["followers"][s["c"]]
            for v, (i, t, u) in VAR.items():
                cap = np.where(s["risk"] >= PT.BLOCK, 0, np.where(s["risk"] >= PT.DOUBT, 1, 3)) if u else np.full(len(price), 3)
                n = PT.solve(PT.value(s["u"], ctx["base_range"], s["pred"], s["trend"], {"intel": i, "trend": t}), price, fol, ctx["limits"], cap); assert not PT.check(n, price, fol, ctx["limits"]); q = np.flatnonzero(n); e = float((S[q, n[q] - 1] * good[q]).sum()); z = tot[v]; z["views"] += e; z["by_date"].append(e); z["spend"] += int((n * price).sum()); z["rupees_to_tampered"] += int((n * price)[~good].sum())
        R.setdefault("ablation", {}).setdefault(name, {})[rn] = tot
c = load("calibration"); p = c["posts"]["existing"]; R["influencer_intel"] = {g: {q: p[k_][q] for q in ("posts", "creators", "mae_log", "rmse_log", "mean_bias_log", "median_bias_log", "mae_views", "coverage", "coverage_interval", "width_log")} for g, k_ in (("later posts", "final_later_posts"), ("unseen creators", "final_unseen_creators"), ("all final posts", "final"), ("practice posts", "tuning_already_calibrated_here"))}
P = pd.read_parquet(WORK / "posts.parquet"); f = P[P.window == "final"]; R["influencer_intel"]["usual result baseline"] = {"later posts": float(f[~f.unseen].y.abs().mean()), "unseen creators": float(f[f.unseen].y.abs().mean())}
save("agents", R)
saved = json.loads((C.RESULTS / "final" / "plan.json").read_text()); A = R["ablation"]["final"]
for mine, theirs in (("no agents", "planner_only"), ("without Influencer Intel", "no_intel"), ("without Trend Scout", "no_trend"), ("without Campaign Auditor", "no_audit"), ("all three", "full_by_rule")):
    for a_, b_ in (("honest records", "clean"), ("one creator in five tampered", "planted")): assert abs(A[a_][mine]["views"] - saved[b_]["total"][theirs]) < 1, (mine, b_)
print("ablation agrees with the saved results")
for w in R["ablation"]:
    for r_ in R["ablation"][w]: print(w, r_, {v: (round(z["views"] / 1e6, 2), round(100 * z["rupees_to_tampered"] / z["spend"], 1)) for v, z in R["ablation"][w][r_].items()})
for w, x in R["trend_scout"].items(): print(w, x["mean"], [(r["scout"], r["last_month"], r["same_weeks_last_year"], round(r["chance_of_this_many_by_luck"], 4)) for r in x["dates"]])
