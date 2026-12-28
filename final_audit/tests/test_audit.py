"""Tests for the parts the audit looked at: ranges, corrections, the planner, the agents together, tampering, and that the original is untouched."""
import hashlib, json, pickle, subprocess
import numpy as np, pandas as pd, pytest
import common as K, config as C, evaluate as E, plantest as PT, auditor as A
from planner import Limits, check, solve
ROOT = K.ROOT
@pytest.fixture(scope="module")
def posts(): return pd.read_parquet(K.WORK / "posts.parquet")
@pytest.fixture(scope="module")
def ctx():
    from system import context
    from prepare import TEST1
    return context(TEST1)

# ---- ranges and corrections
def test_low_middle_high_are_in_order(posts):
    assert (posts.lo <= posts.mid + 1e-9).all() and (posts.mid <= posts.hi + 1e-9).all()
    for w in ("tune", "final"): p = pd.read_parquet(K.WORK / f"plan_{w}.parquet"); assert (p.low <= p.expected + 1e-6).all() and (p.low <= p.high + 1e-6).all() and (p.low >= 0).all()
def test_reported_coverage_can_be_worked_out_again(posts):
    f = posts[posts.window == "final"]; got = float(((f.y >= f.lo) & (f.y <= f.hi)).mean()); saved = json.loads((C.RESULTS / "final/intel.json").read_text())["ranges_all_posts"]["inside"]; assert abs(got - saved) < 1e-12 and .75 <= got <= .85
def test_the_range_corrections_come_from_tuning_weeks_alone(posts):
    """Work both side corrections out again from the tuning table only. They must equal the ones the audit reports."""
    from prepare import TEST0
    f = K.load("calibration")["plan_dates"]["quantile"]["fitted"]["q"]; t = pd.read_parquet(K.WORK / "plan_tune.parquet"); t = t[~t.unseen]; assert (t.D + 28).max() <= TEST0 - C.EMBARGO_DAYS + 1; g = lambda v: np.log((v / t.n + 1) / (t.usual + 1)); y = g(t.earned)
    assert abs(np.quantile(g(t.low) - y, .9) - f[0]) < 1e-9 and abs(np.quantile(y - g(t.high), .9) - f[1]) < 1e-9; assert not posts[posts.window == "tune"].unseen.any()

# ---- planner
def test_the_checker_notices_every_broken_limit():
    price, fol = np.array([300000, 300000, 300000, 12000, 12000, 120000]), np.array([2e6, 2e6, 2e6, 2e4, 2e4, 5e5]); lim = Limits()
    for n, word in (([1, 1, 1, 1, 0, 0], "million"), ([1, 0, 0, 1, 0, 0], "few"), ([2, 0, 0, 1, 1, 1], "budget on one"), ([0, 0, 0, 4, 1, 1], "posts"), ([1, 1, 0, 1, 1, 4], "over budget")): assert any(word in b for b in check(np.array(n), price, fol, lim)), word
def test_impossible_briefs_give_no_plan():
    p, f = np.full(3, 12000), np.full(3, 20000); v = np.ones((3, 3)); assert solve(v, p, f).sum() == 0                                   # three creators, four needed
    p = np.full(9, 300000); f = np.full(9, 3_000_000); assert solve(np.ones((9, 3)), p, f).sum() == 0                                       # only big names
    p, f = np.full(9, 12000), np.full(9, 20000); assert solve(np.ones((9, 3)), p, f, Limits(budget=30000)).sum() == 0                       # too little money
    assert solve(np.zeros((9, 3)), p, f).sum() == 0 and solve(np.ones((0, 3)), np.zeros(0), np.zeros(0)).sum() == 0                          # nothing worth buying, nobody there
def test_spending_the_whole_budget_never_rounds_over():
    rng = np.random.default_rng(1)
    for _ in range(40): N = 30; b = rng.choice([12000, 40000, 120000, 300000], N); f = np.where(b == 300000, 3e6, b * 1.0); n = solve(np.sort(rng.random((N, 3)), 1) * b[:, None], b, f); assert (n * b).sum() <= 1_000_000 and not check(n, b, f)
def test_the_planner_finds_the_best_plan_every_time():
    """Live: 80 new random cases against a method that shares no code with the planner."""
    from dp import dp, independent_check
    rng = np.random.default_rng(77); had = 0
    for _ in range(80):
        n_ = int(rng.integers(4, 40)); b = rng.choice(4, n_); price, fol = np.array([12000, 40000, 120000, 300000])[b], np.array([2e4, 1e5, 5e5, 3e6])[b]; lim = Limits(budget=int(rng.choice([60000, 200000, 600000, 1000000])), min_creators=int(rng.integers(1, 7))); v = np.sort(rng.lognormal(10, 2, (n_, 3)), 1); cap = rng.integers(0, 4, n_); n = solve(v, price, fol, lim, cap); z = dp(v, price, fol, lim, cap)
        if z is None: assert n.sum() == 0; continue
        q = np.flatnonzero(n); had += 1; assert abs(v[q, n[q] - 1].sum() / z - 1) < 1e-6 and not any(independent_check(n, price, fol, lim, cap).values())
    assert had > 40
def test_the_saved_planner_results_are_clean():
    s = K.load("planner"); r, q = s["random_cases"], s["real_plans_summary"]; assert r["limits_broken"] == r["disagreements_about_whether_a_plan_exists"] == q["limits_broken"] == 0 and q["all_eligible"] and max(r["largest_shortfall_from_the_best_plan"], q["largest_shortfall"]) < 1e-6
def test_browser_planner_and_conversations():
    out = subprocess.run(["node", str(ROOT / "final_audit/code/c2_browser_planner.mjs")], capture_output=True, text=True, timeout=170); assert out.returncode == 0, out.stderr[-500:]
    r = K.load("planner_browser"); assert r["limits_broken"] == r["wrong_about_whether_a_plan_exists"] == r["plans_that_broke_a_limit"] == r["crashes"] == 0 and not any("CRASH" in b["outcome"] or "BROKE" in b["outcome"] for b in r["unusual_briefs"])

# ---- the agents together
def test_a_saved_plan_can_be_built_again(ctx):
    s = PT.propose(ctx, C.PLAN_DATES[4].toordinal() - 719163, None); n = PT.plans(ctx, s, None)["full"]; got = PT.score(ctx, s, {"full": n})["full"]; saved = json.loads((C.RESULTS / "final/plan.json").read_text())["clean"]["dates"][4]["earned"]["full"]; assert abs(got - saved) < 1e-6
def test_each_agent_can_change_the_plan():
    a = K.load("agents")["ablation"]; assert any(a[w][r]["all three"]["by_date"] != a[w][r][v]["by_date"] for w in a for r in a[w] for v in ("without Trend Scout",)) and all(any(a[w][r]["all three"]["by_date"] != a[w][r][v]["by_date"] for w in a for r in a[w]) for v in ("without Influencer Intel", "without Campaign Auditor"))
def test_a_blocked_creator_is_never_bought(ctx):
    for r in ("clean", "planted"):
        for s in pickle.load(open(C.WORK / f"states_final_{r}.pkl", "rb")): assert not (PT.plans(ctx, s, None)["full_by_rule"][s["risk"] >= PT.BLOCK] > 0).any()

# ---- tampering
@pytest.fixture(scope="module")
def tamper(ctx):
    import scenarios as S
    A.prepare(ctx["posts"], ctx["cr"], A._P["proba"]); S.ready(ctx["posts"], ctx["cr"], A._P["proba"]); return S
def test_every_kind_of_tampering_changes_the_record_and_repeats_with_its_seed(tamper):
    from prepare import TEST1
    S = tamper; pool = np.arange(200); done = 0
    for name, (_, f, _t) in S.KIND.items():
        for c in range(5, 40):
            h = S.base(c, TEST1); donor = np.arange(500)
            if len(h.day) < 60: continue
            a, b = (f(S.base(c, TEST1), np.random.default_rng(3), donor) for _ in range(2))
            if a is None: continue
            assert np.array_equal(a.views, b.views) and np.array_equal(a.day, b.day) and np.array_equal(a.likes, b.likes); assert len(a.day) != len(h.day) or not (np.array_equal(a.views, h.views) and np.array_equal(a.likes, h.likes) and np.array_equal(a.day, h.day)), name; done += 1; break
    assert done == len(S.KIND)
def test_an_untouched_copy_measures_the_same(tamper):
    from prepare import TEST1
    for c in (7, 31, 88): h = A.history(c, TEST1); x = tamper.look(tamper.base(c, TEST1))[:len(A.COLS)]; assert np.array_equal(x, A.measure(h), equal_nan=True)
def test_cut_offs_were_chosen_on_creators_that_trained_nothing():
    f, c, t = (set(np.load(K.WORK / f"auditor_{w}.npz")["c"]) for w in ("fit", "choose", "test")); assert not f & c and not f & t and not c & t

# ---- the original submission
def test_the_original_is_untouched():
    for line in (K.OUT / "original_fingerprints.txt").read_text().splitlines():
        h, name = line.split(maxsplit=1)
        if name.startswith("results/"): assert hashlib.sha256((ROOT / name).read_bytes()).hexdigest() == h, name
def test_the_locked_code_models_and_results_are_unchanged():
    """Data files are left out: reproduce.py rebuilds them, and their bytes can differ on another computer though the numbers do not."""
    f = json.loads((ROOT / "results/freeze.json").read_text())["files"]; kept = {k: h for k, h in f.items() if not k.startswith("data/")}; assert len(kept) > 25
    for k, h in kept.items(): assert hashlib.sha256((ROOT / k).read_bytes()).hexdigest() == h, k
