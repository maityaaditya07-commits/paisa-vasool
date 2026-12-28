"""Is the forecast biased, and does a correction help? Corrections are fitted on tuning weeks (seen creators only) and
compared there by leaving creators out. The final weeks are only used to report, once, after everything is fixed.
Two forecasts are studied: posts (log scale, a median) and plan dates (views, an average for 1, 2 or 3 posts)."""
from common import *
import numpy as np, pandas as pd, config as C
from prepare import TEST0
from sklearn.isotonic import IsotonicRegression
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
SIZE = {1: "10k to 50k", 2: "50k to 250k", 3: "250k to 1M", 4: "1M or more"}
rng = np.random.default_rng(C.SEED); R = {"reading_note": "final-week numbers were worked out after the final test. They are a report, not a choice."}
def ci(v, c, f=np.mean, n=1000):                                 # interval drawing whole creators
    ids, inv = np.unique(c, return_inverse=True); s, k = np.bincount(inv, v), np.bincount(inv).astype(float); W = np.random.default_rng(2).multinomial(len(ids), np.full(len(ids), 1 / len(ids)), size=n); b = (W @ s) / (W @ k); return [float(np.quantile(b, .025)), float(np.quantile(b, .975))]
def ratio(a, b, c, n=2000):                                      # sum(a) / sum(b) with an interval, drawing whole creators
    ids, inv = np.unique(c, return_inverse=True); x, y = np.bincount(inv, a), np.bincount(inv, b); W = np.random.default_rng(3).multinomial(len(ids), np.full(len(ids), 1 / len(ids)), size=n); r = (W @ x) / np.maximum(W @ y, 1e-9); return {"value": float(a.sum() / b.sum()), "low": float(np.quantile(r, .025)), "high": float(np.quantile(r, .975)), "forecasts": len(a), "creators": len(ids)}
STAR = 1499                                                      # ST-1499: more than half of all views among creators who fit the headset brief
# ------------------------------------------------------------------ 1. posts
P = pd.read_parquet(WORK / "posts.parquet"); fit = P[(P.window == "tune") & (P.day <= TEST0 - C.EMBARGO_DAYS)].copy(); fin = P[P.window == "final"].copy()
class Post:                                                      # every method returns middle, low and high on the log scale
    def __init__(s, name): s.name = name
    def fit(s, t):
        e = (t.y - t.mid).to_numpy(); s.k = 0.0; s.w = 0.0; s.by = {}
        if s.name == "bias corrected": s.k = float(np.mean(e))                                       # zero mean error on the log scale
        if s.name == "log-scale line": s.a = np.polyfit(t.mid, t.y, 1)
        if s.name == "log-scale curve": s.iso = IsotonicRegression(out_of_bounds="clip").fit(t.mid, t.y)
        if s.name == "quantile": s.w = float(np.quantile(np.maximum(t.lo - t.y, t.y - t.hi), .8)); s.q = (float(np.quantile(t.lo - t.y, .9)), float(np.quantile(t.y - t.hi, .9)))
        if s.name == "by creator size": s.by = {b: (float(np.median(x.y - x.mid)), float(np.quantile(np.maximum(x.lo - x.y, x.y - x.hi), .8))) for b, x in t.groupby("band")}
        return s
    def predict(s, t):
        m, l, h = (t[c].to_numpy().astype(float) for c in ("mid", "lo", "hi"))
        if s.name == "bias corrected": m = m + s.k; return m, np.minimum(l, m), np.maximum(h, m)
        if s.name == "log-scale line": f = lambda z: np.polyval(s.a, z); return f(m), f(l), f(h)
        if s.name == "log-scale curve": n = s.iso.predict(m); return n, l + (n - m), h + (n - m)
        if s.name == "quantile": return m, np.minimum(l - s.q[0], m), np.maximum(h + s.q[1], m)       # each side gets its own correction
        if s.name == "by creator size": k = t.band.map(lambda b: s.by[b][0]).to_numpy(); w = t.band.map(lambda b: s.by[b][1]).to_numpy(); return m + k, np.minimum(l - w, m + k), np.maximum(h + w, m + k)
        return m, l, h
def post_scores(t, p):
    m, l, h = p; y = t.y.to_numpy().astype(float); u = t.usual.to_numpy(); v = np.exp(y) * (u + 1) - 1; vh = np.exp(m) * (u + 1) - 1; e = m - y; c = t.c.to_numpy(); ins = (y >= l) & (y <= h)
    return {"posts": len(t), "creators": int(t.c.nunique()), "mean_bias_log": float(e.mean()), "mean_bias_log_interval": ci(e, c), "median_bias_log": float(np.median(e)), "mae_log": float(np.abs(e).mean()), "rmse_log": float(np.sqrt((e ** 2).mean())),
            "median_error_views": float(np.median(vh - v)), "mae_views": float(np.abs(vh - v).mean()), "coverage": float(ins.mean()), "coverage_interval": ci(ins.astype(float), c), "below": float((y < l).mean()), "above": float((y > h).mean()), "width_log": float((h - l).mean()),
            "coverage_by_size": {SIZE[b]: {"posts": int((t.band == b).sum()), "coverage": float(ins[(t.band == b).to_numpy()].mean()), "width": float((h - l)[(t.band == b).to_numpy()].mean()), "median_bias": float(np.median(e[(t.band == b).to_numpy()]))} for b in SIZE}}
def folds(c, k=5): ids = np.unique(c); f = np.random.default_rng(5).permutation(len(ids)) % k; return f[np.searchsorted(ids, c)]
METHODS = ["existing", "bias corrected", "log-scale line", "log-scale curve", "quantile", "by creator size"]; R["posts"] = {}
g = folds(fit.c.to_numpy())
for n in METHODS:
    parts = [np.column_stack(Post(n).fit(fit[g != k]).predict(fit[g == k])) for k in range(5)]; M = np.empty((len(fit), 3))
    for k in range(5): M[g == k] = parts[k]
    full = Post(n).fit(fit); R["posts"][n] = {("tuning_already_calibrated_here" if n == "existing" else "tuning_left_out_creators"): post_scores(fit, M.T), "final": post_scores(fin, full.predict(fin)), "final_later_posts": post_scores(fin[~fin.unseen], full.predict(fin[~fin.unseen])), "final_unseen_creators": post_scores(fin[fin.unseen], full.predict(fin[fin.unseen]))}
# ------------------------------------------------------------------ 2. plan dates
T = pd.read_parquet(WORK / "plan_tune.parquet"); F = pd.read_parquet(WORK / "plan_final.parquet"); T = T[~T.unseen].reset_index(drop=True); F = F.reset_index(drop=True); CAP = 12
def capped(t): return np.minimum(t.earned, CAP * t.n * (t.usual + 1))
class Plan:
    def __init__(s, name): s.name = name
    def fit(s, t):
        z = capped(t).to_numpy(); e = t.expected.to_numpy(); s.k = 1.0; s.w = 0.0
        if s.name == "bias corrected": s.k = float(z.sum() / e.sum())
        if s.name == "log-scale line": x, y = np.log1p(e), np.log1p(z); s.a = np.polyfit(x, y, 1); s.sm = float(z.sum() / np.expm1(np.polyval(s.a, x)).sum())     # smearing brings the average back
        if s.name == "quantile": ly = np.log((t.earned / t.n + 1) / (t.usual + 1)); L, H = (np.log((t[c] / t.n + 1) / (t.usual + 1)) for c in ("low", "high")); s.q = (float(np.quantile(L - ly, .9)), float(np.quantile(ly - H, .9)))
        if s.name == "by creator size": s.b = {b: float(capped(x).sum() / x.expected.sum()) for b, x in t.groupby("band")}; s.wb = {}; ly = np.log((t.earned / t.n + 1) / (t.usual + 1)); L, H = (np.log((t[c] / t.n + 1) / (t.usual + 1)) for c in ("low", "high")); r = np.maximum(L - ly, ly - H); s.wb = {b: float(np.quantile(r[t.band == b], .8)) for b in SIZE}
        return s
    def predict(s, t):
        e, l, h = (t[c].to_numpy().astype(float) for c in ("expected", "low", "high")); one = lambda v, d: t.n.to_numpy() * np.maximum((v / t.n.to_numpy() + 1) * np.exp(d) - 1, 0)
        if s.name == "bias corrected": e = e * s.k
        if s.name == "log-scale line": e = np.maximum(np.expm1(np.polyval(s.a, np.log1p(e))), 0) * s.sm
        if s.name == "quantile": l, h = one(l, -s.q[0]), one(h, s.q[1])
        if s.name == "by creator size": e = e * t.band.map(s.b).to_numpy(); w = t.band.map(s.wb).to_numpy(); l, h = one(l, -w), one(h, w)
        return e, l, h
def plan_scores(t, p):
    e, l, h = p; y = t.earned.to_numpy(); z = capped(t).to_numpy(); c = t.c.to_numpy(); ins = (y >= l - 1e-9) & (y <= h + 1e-9); top = y > np.quantile(y, .99); topc = e > np.quantile(e, .99)
    return {"forecasts": len(t), "creators": int(t.c.nunique()), "dates": int(t.D.nunique()), "expected_over_earned_all": float(e.sum() / y.sum()), "expected_over_earned_results_capped_at_12_times_usual": float(e.sum() / z.sum()), "expected_over_earned_dropping_top_1_percent_of_RESULTS": float(e[~top].sum() / y[~top].sum()), "expected_over_earned_dropping_top_1_percent_of_FORECASTS": float(e[~topc].sum() / z[~topc].sum()),
            "median_of_expected_minus_earned": float(np.median(e - y)), "share_where_expected_is_above_earned": float((e > y).mean()), "mae_views": float(np.abs(e - y).mean()), "mae_capped": float(np.abs(e - z).mean()), "rmse_capped": float(np.sqrt(((e - z) ** 2).mean())), "mae_log": float(np.abs(np.log1p(e) - np.log1p(y)).mean()), "coverage": float(ins.mean()), "coverage_interval": ci(ins.astype(float), c), "median_width_times_usual": float(np.median((h - l) / (t.n * (t.usual + 1)))),
            "by_size": {SIZE[b]: {"forecasts": int((t.band == b).sum()), "coverage": float(ins[(t.band == b).to_numpy()].mean()), "expected_over_capped_earned": float(e[(t.band == b).to_numpy()].sum() / z[(t.band == b).to_numpy()].sum())} for b in SIZE}}
g = folds(T.c.to_numpy()); R["plan_dates"] = {}; PM = [m for m in METHODS if m != "log-scale curve"]
for n in PM:
    M = np.empty((len(T), 3))
    for k in range(5): M[g == k] = np.column_stack(Plan(n).fit(T[g != k]).predict(T[g == k]))
    full = Plan(n).fit(T); ff = F[F.fits]; R["plan_dates"][n] = {"fitted": {k: v for k, v in vars(full).items() if k != "name"}, ("tuning_already_calibrated_here" if n == "existing" else "tuning_left_out_creators"): plan_scores(T, M.T), "final": plan_scores(F, full.predict(F)), "final_fitting_creators_first_five_dates": plan_scores(ff[ff.D < TEST0 + 35], full.predict(ff[ff.D < TEST0 + 35]))}
# ------------------------------------------------------------------ 3. how far off are the plan-date forecasts, really?
FIVE = lambda t: t[t.fits & (t.D <= t.D.min() + 28)]; R["how_high_do_forecasts_run"] = {}
for w, t in (("practice", T), ("final", F)):
    for g_, q in (("all creators", t), ("fit the headset brief, five dates", FIVE(t))):
        for h, x in (("everyone", q), ("without ST-1499", q[q.c != STAR])):
            z = capped(x).to_numpy(); u = (x.n * (x.usual + 1)).to_numpy(); R["how_high_do_forecasts_run"].setdefault(w, {}).setdefault(g_, {})[h] = {"views, results capped at 12 times usual": ratio(x.expected.to_numpy(), z, x.c.to_numpy()), "in multiples of each creator's usual": ratio(x.expected.to_numpy() / u, z / u, x.c.to_numpy()), "views, nothing capped": ratio(x.expected.to_numpy(), x.earned.to_numpy(), x.c.to_numpy()), "share_of_results_the_cap_touches": float((x.earned.to_numpy() > z + 1e-6).mean())}
_m = F[~((F.c == STAR) & (F.earned > 2e8))]; assert len(F) - len(_m) in range(1, 7); R["without_the_one_237_million_post"] = {"rows_left_out": int(len(F) - len(_m)), "expected_over_earned_in_views_nothing_capped": float(_m.expected.sum() / _m.earned.sum())}; print(R["without_the_one_237_million_post"])
# a scale fitted on practice weeks: does it hold for other creators, and does it help an average forecast?
k_ = np.array([(np.bincount(inv, capped(T)) @ w_) / (np.bincount(inv, T.expected) @ w_) for ids, inv in [np.unique(T.c, return_inverse=True)] for w_ in np.random.default_rng(6).multinomial(len(ids), np.full(len(ids), 1 / len(ids)), size=1500)]); R["scale"] = {"fitted_on_practice": float(capped(T).sum() / T.expected.sum()), "low": float(np.quantile(k_, .025)), "high": float(np.quantile(k_, .975)), "verdict": "the interval includes 1 and the squared error gets worse on left-out creators, so no scale is adopted"}
# ------------------------------------------------------------------ 4. what dropping the top 1% of results does to a PERFECT forecast
# Draw each result from practice-week residuals of forecasts of a similar size, scaled so that every size group is right on average.
def perfect(src, to, n=600):
    src, to = src[src.n == 1], to[to.n == 1]; e = src.expected.clip(lower=1).to_numpy(); cut = np.quantile(e, [.2, .4, .6, .8]); g1 = np.searchsorted(cut, e); g2 = np.searchsorted(cut, to.expected.to_numpy()); r = (capped(src) / e).to_numpy(); pools = [r[g1 == k] * (e[g1 == k].sum() / (r * e)[g1 == k].sum()) for k in range(5)]; b_ = to.expected.to_numpy(); out = []
    for _ in range(n):
        y = np.zeros(len(b_)); [y.__setitem__(g2 == k, b_[g2 == k] * rng.choice(pools[k], (g2 == k).sum())) for k in range(5)]; m = y <= np.quantile(y, .99); out.append(b_[m].sum() / y[m].sum())
    z = capped(to).to_numpy(); m = z <= np.quantile(z, .99); return {"a_perfect_forecast": float(np.median(out)), "range": [float(np.quantile(out, .025)), float(np.quantile(out, .975))], "ours": float(b_[m].sum() / z[m].sum())}, np.array(out)
pf, sim = perfect(T, FIVE(F)); pt, _ = perfect(T, FIVE(T)); R["what_trimming_does_to_a_perfect_forecast"] = {"final": pf, "check_on_practice": pt, "note": "one post, results capped on both sides, residuals drawn within five groups of forecast size"}
save("calibration", R)
print("POSTS"); 
for n in METHODS: 
    for w in [k for k in R["posts"][n] if k.startswith("tuning")] + ["final"]: x = R["posts"][n][w]; print(f"{n:16s}{w[:6]:8s} bias {x['mean_bias_log']:+.3f} med {x['median_bias_log']:+.3f} mae {x['mae_log']:.4f} rmse {x['rmse_log']:.4f} cov {x['coverage']:.3f} width {x['width_log']:.3f}", [round(v["coverage"], 3) for v in x["coverage_by_size"].values()])
print("PLAN")
for n in PM:
    for w in [k for k in R["plan_dates"][n] if k.startswith("tuning")] + ["final"]: x = R["plan_dates"][n][w]; print(f"{n:16s}{w[:12]:13s} all {x['expected_over_earned_all']:.3f} cap {x['expected_over_earned_results_capped_at_12_times_usual']:.3f} -top1%res {x['expected_over_earned_dropping_top_1_percent_of_RESULTS']:.3f} -top1%fc {x['expected_over_earned_dropping_top_1_percent_of_FORECASTS']:.3f} maecap {x['mae_capped']:.0f} rmsecap {x['rmse_capped']:.0f} maelog {x['mae_log']:.3f} cov {x['coverage']:.3f} w {x['median_width_times_usual']:.2f}", [round(v["coverage"], 2) for v in x["by_size"].values()], [round(v["expected_over_capped_earned"], 2) for v in x["by_size"].values()])
print(json.dumps(R["what_trimming_does_to_a_perfect_forecast"])); print(R["scale"]); [print(w, g_, h, {k[:12]: (round(v["value"], 3), round(v["low"], 2), round(v["high"], 2)) for k, v in y.items() if isinstance(v, dict)}) for w, a_ in R["how_high_do_forecasts_run"].items() for g_, b_ in a_.items() for h, y in b_.items()]
# ------------------------------------------------------------------ plots
blue, tan, red = "#1F3BC2", "#B08A5B", "#8D0F12"
fig, ax = plt.subplots(1, 3, figsize=(14, 4.3)); q = pd.qcut(fin.mid, 20, labels=False); z = fin.groupby(q); ax[0].plot([-1.5, 1.5], [-1.5, 1.5], color="#999", lw=1); ax[0].plot(z.mid.mean(), z.y.median(), "o-", color=blue, ms=4, label="existing"); n2 = Post("log-scale curve").fit(fit).predict(fin)[0]; zz = pd.DataFrame({"m": n2, "y": fin.y.to_numpy()}); qq = pd.qcut(zz.m, 20, labels=False, duplicates="drop"); ax[0].plot(zz.groupby(qq).m.mean(), zz.groupby(qq).y.median(), "s-", color=tan, ms=4, label="log-scale curve"); ax[0].set_xlabel("predicted (log of times usual)"); ax[0].set_ylabel("actual, median of group"); ax[0].set_title("Post forecasts, final weeks", loc="left", fontsize=11); ax[0].legend(frameon=False)
e = (fin.mid - fin.y).clip(-4, 4); ax[1].hist(e, 80, color=blue, alpha=.85); ax[1].axvline(0, color="#222", lw=1); ax[1].set_xlabel("predicted minus actual (log)"); ax[1].set_ylabel("posts"); ax[1].set_title(f"Errors: median {np.median(fin.mid - fin.y):+.3f}, mean {np.mean(fin.mid - fin.y):+.3f}", loc="left", fontsize=11)
lv = np.arange(.1, .95, .1); w = 0.14
for i, n in enumerate(["existing", "quantile", "by creator size"]): x = R["posts"][n]["final"]["coverage_by_size"]; ax[2].bar(np.arange(4) + (i - 1) * .27, [v["coverage"] for v in x.values()], .25, color=[blue, tan, red][i], label=n)
ax[2].axhspan(.75, .85, color="#DDE6C8", zorder=0); ax[2].axhline(.8, color="#555", lw=.8, ls="--"); ax[2].set_ylim(.6, .95); ax[2].set_xticks(range(4), SIZE.values(), fontsize=8); ax[2].set_title("Results inside the 80% range, by followers", loc="left", fontsize=11); ax[2].legend(frameon=False, fontsize=8, ncol=3)
for a in ax: a.spines[["top", "right"]].set_visible(False)
fig.tight_layout(); fig.savefig(AUDIT / "plots/calibration_posts.png", dpi=150)
fig, ax = plt.subplots(1, 2, figsize=(11, 4.3)); f1 = F[F.n == 1]; q = pd.qcut(f1.expected, 12, labels=False); z = f1.assign(z=capped(f1)).groupby(q); ax[0].plot([1e2, 1e7], [1e2, 1e7], color="#999", lw=1); ax[0].loglog(z.expected.mean(), z.z.mean(), "o-", color=blue, label="average result (capped)"); ax[0].loglog(z.expected.mean(), z.earned.median(), "s--", color=tan, label="middle result"); ax[0].legend(frameon=False); ax[0].set_xlabel("expected views, one post"); ax[0].set_ylabel("earned"); ax[0].set_title("Plan-date forecasts, final weeks", loc="left", fontsize=11)
H_ = R["how_high_do_forecasts_run"]; rows_ = [(f"{w}, {g_.split(',')[0]}{'' if h == 'everyone' else ', no ST-1499'}", H_[w][g_][h]["views, results capped at 12 times usual"]) for w in H_ for g_ in H_[w] for h in H_[w][g_]][::-1]
for i_, (n_, v_) in enumerate(rows_): ax[1].plot([v_["low"], v_["high"]], [i_, i_], color=blue if "no ST" in n_ else tan, lw=3); ax[1].plot(v_["value"], i_, "o", color=blue if "no ST" in n_ else tan, ms=7)
ax[1].axvline(1, color="#222", lw=1); ax[1].set_yticks(range(len(rows_)), [r_[0] for r_ in rows_], fontsize=8); ax[1].set_xlabel("expected ÷ earned (above 1 is too high)"); ax[1].set_title("One star creator hides how high forecasts run", loc="left", fontsize=11)
for a in ax: a.spines[["top", "right"]].set_visible(False)
fig.tight_layout(); fig.savefig(AUDIT / "plots/calibration_plan.png", dpi=150)
