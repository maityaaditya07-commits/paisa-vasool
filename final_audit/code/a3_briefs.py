"""The same planner, limits and baselines on the brief's other two sample campaigns, on the same dates. Clean records only.
Doubts are settled by the fixed rule. Added after the final test: supporting evidence, not part of the scored result.   python a3_briefs.py tune|final"""
import sys
from common import *
import numpy as np, pandas as pd, config as C, evaluate as E, plantest as PT
from system import context
from brief import Brief, Fit
w = sys.argv[1]; a, b = E.WINDOW[w]; ctx = context(b); P, cr = ctx["panel"], ctx["cr"]; proba = np.load(C.WORK / "proba.npy")[: len(ctx["posts"])] if False else None
from system import truncated
posts, _, proba, _ = truncated(b)
BR = [Brief("Sunscreen for daily use", "Reach first-time buyers", "Ages 18 to 30", ["Howto & Style", "People & Blogs"], ["medical claims"]), Brief("High-protein snack", "Repeat purchase", "Working adults", ["Howto & Style", "Sports", "People & Blogs"], ["extreme dieting"])]
import re
js = (ROOT / "app/src/engine.js").read_text(); cats = [re.findall(r'"([^"]+)"', x) for x in re.findall(r"categories: \[([^\]]+)\]", js)][:3]; print("categories from the prototype:", cats)
for i, x in enumerate(BR): x.categories = cats[i + 1]
vid, rows = ctx["posts"].vid.to_numpy(), []
for brf in BR:
    ctx["brief"], ctx["fit"] = brf, Fit(posts, len(cr), proba, brf.avoid)
    for k in range(5):
        D = a + 7 * k; s = PT.propose(ctx, D, None); ch = PT.plans(ctx, s, None)
        for v, n in ch.items():
            for i in np.flatnonzero(n):
                c = int(s["c"][i]); q = P.start[c] + np.searchsorted(P.day[P.start[c]:P.start[c + 1]], D); z = P.start[c] + np.searchsorted(P.day[P.start[c]:P.start[c + 1]], D + 28); e = [float(x) for x in P.views[q:min(z, q + n[i])]]; ids = [vid[x] for x in range(q, min(z, q + n[i]))]; ids += [None] * (3 - len(ids)); e += [0.0] * (n[i] - len(e))
                rows.append(dict(window=w, brief=brf.name, date=E.iso(D), variant=v, creator=E.code(cr, c), c=c, posts=int(n[i]), price=int(ctx["price"][c]), followers=int(cr.followers[c]), band=int(cr.band[c]), usual=float(s["u"][i]), expected=float(s["pred"]["expected"][i, n[i]-1]), low=float(s["pred"]["low"][i, n[i]-1]), high=float(s["pred"]["high"][i, n[i]-1]), risk=float(s["risk"][i]), eligible=len(s["c"]), id1=ids[0], id2=ids[1], id3=ids[2], post1=e[0], post2=e[1] if n[i] > 1 else np.nan, post3=e[2] if n[i] > 2 else np.nan))
pd.DataFrame(rows).to_parquet(WORK / f"briefs_{w}.parquet"); t = pd.DataFrame(rows); t["earned"] = t[["post1", "post2", "post3"]].sum(axis=1); print((t.groupby(["brief", "variant"]).earned.sum() / 1e6).round(2).unstack())
