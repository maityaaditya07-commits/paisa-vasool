"""Three facts the report states that the main tests do not save. Writes results/tune/claims.json.

  - how often the caption classifier names the right category, in tuning weeks
  - whether creators on growing topics went on to get more views for each post
  - how well Influencer Intel's plan-date view orders creators, against the usual result

Nothing is trained or chosen here.   .venv/bin/python tools/claims.py"""
import json, os, sys
from pathlib import Path
os.environ.setdefault("OMP_NUM_THREADS", "2")
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "engine"))
import numpy as np
from scipy.stats import spearmanr
import config as C
from features import VCATS
from prepare import TEST0, TEST1, TUNE0
from system import context

ctx = context(TEST1); posts, cr, panel = ctx["posts"], ctx["cr"], ctx["panel"]
day, vc = posts.day.to_numpy(), posts.vc.to_numpy()
p = np.load(C.WORK / "proba.npy", mmap_mode="r"); i = np.flatnonzero((day >= TUNE0) & (day < TEST0) & (vc < len(VCATS)))
right, unseen = np.asarray(p[i]).argmax(1) == vc[i], cr.unseen.to_numpy()[posts.c.to_numpy()[i]]
out = {"classifier": {"categories": len(VCATS), "seen_creators": float(right[~unseen].mean()), "unseen_creators": float(right[unseen].mean()), "posts": [int((~unseen).sum()), int(unseen.sum())]}}

def look(days):
    """One post from every creator that fits, on each date. A post that never appears earns nothing."""
    T, G, E, L, H, U, S = ([] for _ in range(7))
    for D in days:
        c = panel.active(D); c = c[ctx["fit"].fits(c, D, ctx["brief"])]
        if D < TEST0: c = c[~panel.unseen[c]]
        X, u = panel.rows(c, D, None); q = ctx["planintel"].predict(X, u); lg = ctx["forecast"](D)
        T.append([ctx["exposure"].score(int(x), D, lg, None) for x in c]); E.append(q["expected"][:, 0]); L.append(q["low"][:, 0]); H.append(q["high"][:, 0]); U.append(u); S.append(panel.outcome(c, D)[:, 0])
    T, E, L, H, U, S = map(np.concatenate, (T, E, L, H, U, S)); on = S > 0
    r = spearmanr(T[on], np.log((S[on] + 1) / (U[on] + 1))); keep = S < np.quantile(S, 0.99)
    return {"dates": len(days), "creators": len(S), "who_posted_again": int(on.sum()), "trend_rank_correlation": float(r.statistic), "p_value": float(r.pvalue),
            "order_right_ours": float(spearmanr(E, S).statistic), "order_right_usual": float(spearmanr(U, S).statistic), "inside_80": float(((S >= L) & (S <= H)).mean()),
            "expected_over_earned_without_top_1_percent": float(E[keep].sum() / S[keep].sum()), "usual_over_earned_without_top_1_percent": float(U[keep].sum() / S[keep].sum()), "expected_over_earned": float(E.sum() / S.sum()), "usual_over_earned": float(U.sum() / S.sum())}

out["before_tuning"] = look([TUNE0 - 28 * k for k in range(1, 9)])
out["tuning"] = look([TUNE0 + 7 * w for w in range(5)])
out["final"] = look([TEST0 + 7 * w for w in range(5)])
(C.RESULTS / "tune" / "claims.json").write_text(json.dumps(out, indent=1)); print(json.dumps(out, indent=1))
