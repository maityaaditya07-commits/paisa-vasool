"""Outlier-resistant and statistical checks of the spending plan. The original totals are repeated first, untouched.
Everything else was added AFTER the final test and is descriptive: nothing is chosen from it."""
from common import *
import numpy as np, pandas as pd
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
from itertools import product
B = {w: pd.read_parquet(WORK / f"buys_{w}.parquet") for w in ("tune", "final")}
X = pd.concat([pd.read_parquet(WORK / f"briefs_{w}.parquet") for w in ("tune", "final")]); H = pd.concat([b[b["round"] == "clean"].assign(brief="Budget gaming headset") for b in B.values()])
P3 = ["post1", "post2", "post3"]; VAR = ["full", "most_followed", "planner_only", "no_trend", "no_intel", "no_audit"]; BASE = ["most_followed", "planner_only"]
SIZE = {1: "10k to 50k", 2: "50k to 250k", 3: "250k to 1M", 4: "1M or more"}
def long(t):                                                     # one row per bought post, keyed by the real post: overlapping dates can buy the same one twice
    keep = [c for c in t.columns if c not in P3 and c not in ("id1", "id2", "id3")]; l = pd.concat([t[keep].assign(slot=k, views=t[f"post{k}"], key=t[f"id{k}"]) for k in (1, 2, 3)]); l = l[l.views.notna()].reset_index(drop=True); gone = l.key.isna(); l.loc[gone, "key"] = "never published " + l.creator[gone] + l.date[gone] + l.slot[gone].astype(str); l["published"] = ~gone; return l
def once(l): return l.drop_duplicates(["variant", "key"])        # each real post counted one time in each plan
def boot(l, a, b, n=2000, seed=1, col="views"):
    """95% interval for total(a) - total(b), drawing whole creators again. The plans stay fixed: this asks how much rests on which creators happened to be there."""
    ids = np.unique(l.creator); d = l[l.variant == a].groupby("creator")[col].sum().reindex(ids).fillna(0).to_numpy() - l[l.variant == b].groupby("creator")[col].sum().reindex(ids).fillna(0).to_numpy()
    base = l[l.variant == b].groupby("creator")[col].sum().reindex(ids).fillna(0).to_numpy(); W = np.random.default_rng(seed).multinomial(len(ids), np.full(len(ids), 1 / len(ids)), size=n); g = W @ d
    return {"gain": float(d.sum()), "relative": float(d.sum() / base.sum()), "low": float(np.quantile(g, .025)), "high": float(np.quantile(g, .975)), "creators": len(ids), "share_of_draws_above_zero": float((g > 0).mean())}
def ways(l):
    """The same purchases counted in different ways."""
    top = l.sort_values("views", ascending=False).drop_duplicates("key"); viral = top.key.iloc[0]; k3 = set(top.key[:3]); o = {}
    o["as scored"] = l.assign(v=l.views)
    o["without the largest post"] = l.assign(v=np.where(l.key == viral, 0, l.views))
    o["largest post counted as that creator's usual"] = l.assign(v=np.where(l.key == viral, l.usual, l.views))
    o["without the three largest posts"] = l.assign(v=np.where(l.key.isin(k3), 0, l.views))
    o["each real post counted once"] = once(l).assign(v=lambda z: z.views)
    o["every post capped at 10 times its creator's usual"] = l.assign(v=np.minimum(l.views, 10 * (l.usual + 1)))
    o["without the creator of the largest post"] = l[l.creator != top.creator.iloc[0]].assign(v=lambda z: z.views)
    return o, {"creator": top.creator.iloc[0], "date": top.date.iloc[0], "views": float(top.views.iloc[0]), "that_creators_usual": float(top.usual.iloc[0])}
def table(l):
    o, big = ways(l); r = {"largest_post": big, "bought_posts": {v: {"bought": int((l.variant == v).sum()), "different_real_posts": int(l[(l.variant == v) & l.published].key.nunique()), "never_published": int(((l.variant == v) & ~l.published).sum()), "creators": int(l[l.variant == v].creator.nunique())} for v in VAR if v in set(l.variant)}}; r["views"] = {}
    for name, z in o.items():
        r["views"][name] = {"total": {v: float(z[z.variant == v].v.sum()) for v in VAR}, "against": {b: boot(z.assign(views=z.v), "full", b) for b in BASE}}
    c = l.groupby(["variant", "creator", "date"]).agg(views=("views", "sum"), price=("price", "sum")).reset_index()
    r["median_views_per_bought_post"] = {v: float(l[l.variant == v].views.median()) for v in VAR}; r["median_views_per_rupee_per_purchase"] = {v: float((c[c.variant == v].views / c[c.variant == v].price).median()) for v in VAR}
    r["mean_views_after_dropping_top_and_bottom_10_percent_of_posts"] = {v: float(np.mean(np.sort(l[l.variant == v].views)[int(.1 * (l.variant == v).sum()): int(np.ceil(.9 * (l.variant == v).sum()))])) for v in VAR}
    r["posts_that_beat_the_creators_usual"] = {v: float((l[l.variant == v].views > l[l.variant == v].usual).mean()) for v in VAR}
    r["by_date"] = {d: {n: {v: float(z[(z.variant == v) & (z.date == d)].v.sum()) for v in VAR} for n, z in o.items() if n in ("as scored", "without the largest post", "without the creator of the largest post", "every post capped at 10 times its creator's usual")} for d in sorted(l.date.unique())}
    r["by_creator_size"] = {SIZE[b]: {v: {"posts": int(((l.variant == v) & (l.band == b)).sum()), "rupees": int(l[(l.variant == v) & (l.band == b)].price.sum()), "views_as_scored": float(l[(l.variant == v) & (l.band == b)].views.sum()), "views_without_largest_post": float(o["without the largest post"].query("variant == @v and band == @b").v.sum())} for v in ("full", *BASE)} for b in SIZE}
    r["dates_won"] = {n: {b: int(sum(z[(z.variant == "full") & (z.date == d)].v.sum() > z[(z.variant == b) & (z.date == d)].v.sum() for d in l.date.unique())) for b in BASE} for n, z in o.items()}
    r["leave_one_date_out_relative_gain"] = {b: {d: float(l[(l.variant == "full") & (l.date != d)].views.sum() / l[(l.variant == b) & (l.date != d)].views.sum() - 1) for d in sorted(l.date.unique())} for b in BASE}; return r
R = {"final": {r: table(long(B["final"][B["final"]["round"] == r].assign(**({} if r == "clean" else {})))) for r in ("clean",)}, "practice": {"clean": table(long(B["tune"][B["tune"]["round"] == "clean"]))}}
R["what_one_agent_adds_to_plans"] = {}
for w, n in (("tune", "practice"), ("final", "final")):
    l = long(B[w][B[w]["round"] == "clean"]); R["what_one_agent_adds_to_plans"][n] = {a: {"as scored": boot(l, "full_by_rule", v), "each real post counted once": boot(once(l), "full_by_rule", v)} for a, v in (("Influencer Intel", "no_intel"), ("Trend Scout", "no_trend"), ("Campaign Auditor", "no_audit"))}
q = B["tune"]; q = long(q[(q["round"] == "clean") & (q.variant == "full_by_rule")]); q = q[q.published]; t_ = q.groupby("key").views.agg(["size", "max"]); t_ = t_[t_["size"] > 1].sort_values("max").iloc[-1]; R["what_one_agent_adds_to_plans"]["largest_practice_post_bought_twice"] = float(t_["max"])
# faked round: money given to altered creators earns nothing
z = B["final"][B["final"]["round"] == "planted"].copy(); z.loc[z.damaged, P3] = z.loc[z.damaged, P3].where(z.loc[z.damaged, P3].isna(), 0.0); R["final"]["faked"] = table(long(z))
# three campaigns, two periods, five dates each: 30 plan-dates
A = pd.concat([H, X[X.variant != "full_by_rule"]]); A = A[A.variant.isin(VAR)]; l = long(A); g = l.groupby(["window", "brief", "date", "variant"]).views.sum().unstack().fillna(0)
capd = l.assign(v=np.minimum(l.views, 10 * (l.usual + 1))).groupby(["window", "brief", "date", "variant"]).v.sum().unstack().fillna(0)
R["three_campaigns"] = {}
for name, t in (("as scored", g), ("every post capped at 10 times its creator's usual", capd)):
    R["three_campaigns"][name] = {b: {"plan_dates": len(t), "won": int((t.full > t[b]).sum()), "tied": int((t.full == t[b]).sum()), "median_relative_gain": float((t.full / t[b] - 1).median()), "by_campaign_and_period": {f"{k[1]}, {'practice' if k[0] == 'tune' else 'final'}": {"ours": float(q.full.sum()), "baseline": float(q[b].sum()), "won": int((q.full > q[b]).sum())} for k, q in t.groupby(level=[0, 1])}} for b in BASE}
# the two extra campaigns are nearly one: say how nearly, and do not pretend to an interval
R["how_different_are_the_campaigns"] = {}
for w, q in A.groupby("window"):
    f = lambda br, v: set(map(tuple, q[(q.brief == br) & (q.variant == v)][["date", "creator", "posts"]].to_numpy())); a_, b_ = "Sunscreen for daily use", "High-protein snack"; R["how_different_are_the_campaigns"]["practice" if w == "tune" else "final"] = {v: {"shared_purchases": len(f(a_, v) & f(b_, v)), "sunscreen": len(f(a_, v)), "snack": len(f(b_, v))} for v in ("full", "most_followed")}
R["reading_notes"] = {"dates_are_not_independent": "each date's 28 days overlap the next date's by 21 days, so five dates hold roughly two separate months", "smallest_possible_p_value_from_five_dates": 0.0625, "both_plans_bought_the_viral_post": "so it adds nothing to the difference; on the final weeks the ways of counting that change it are not separate evidence", "campaigns": "sunscreen and snack share the whole most-followed baseline and most of our picks, so the 30 plan-dates are nearer to four independent blocks", "added_after_the_final_test": True}
save("robustness", R)
f = R["final"]["clean"]; print(json.dumps(f["largest_post"])); 
for n, q in f["views"].items(): print(f"{n:52s}", {v: round(t / 1e6, 2) for v, t in q["total"].items()}, {b: (round(100 * x["relative"], 1), round(x["low"] / 1e6, 2), round(x["high"] / 1e6, 2), round(x["share_of_draws_above_zero"], 2)) for b, x in q["against"].items()}, f["dates_won"][n])
print("median/post", f["median_views_per_bought_post"]); print("beat usual", {k: round(v, 2) for k, v in f["posts_that_beat_the_creators_usual"].items()}); print("trimmed mean", f["mean_views_after_dropping_top_and_bottom_10_percent_of_posts"]); print(json.dumps(R["three_campaigns"], indent=0)[:3800])
# plots
C = {"full": "#1F3BC2", "planner_only": "#B08A5B", "most_followed": "#8D0F12"}; N = {"full": "Our plan", "planner_only": "Planner, no agents", "most_followed": "Most-followed"}
fig, ax = plt.subplots(1, 2, figsize=(11, 4.2))
for a, w in zip(ax, ("as scored", "without the creator of the largest post")):
    ds = list(f["by_date"]); 
    for i, v in enumerate(C): a.bar(np.arange(5) + (i - 1) * .27, [f["by_date"][d][w][v] / 1e6 for d in ds], .25, color=C[v], label=N[v])
    a.set_xticks(range(5), [d[5:] for d in ds]); a.set_ylabel("million views"); a.set_title({"as scored": "As scored", "without the creator of the largest post": "Without ST-1499"}[w], loc="left", fontsize=11); a.spines[["top", "right"]].set_visible(False)
ax[0].legend(frameon=False); fig.tight_layout(); fig.savefig(AUDIT / "plots/robustness_by_date.png", dpi=150)
