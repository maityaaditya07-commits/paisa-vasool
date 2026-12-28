"""Leakage tests added by the audit. Each one damages data a step must not see and checks that nothing moves.
The older tests in tests/test_no_leaks.py cover the features themselves; these cover labels, training rows,
unseen creators, calibration and a whole plan."""
import json
import numpy as np, pandas as pd, pytest
import config as C, features as F
from prepare import TEST0, TEST1, TUNE0

@pytest.fixture(scope="module")
def data():
    return F.load()

@pytest.fixture(scope="module")
def small(data):
    posts, cr = data; pick = np.sort(np.concatenate([np.random.default_rng(8).choice(np.flatnonzero(~cr.unseen), 60, False), np.random.default_rng(9).choice(np.flatnonzero(cr.unseen), 20, False)]))
    p = posts[posts.c.isin(pick)].copy(); p["c"] = np.searchsorted(pick, p.c); return p.reset_index(drop=True), cr.iloc[pick].reset_index(drop=True)

def test_split_is_by_date_with_no_shared_post(data):
    posts, _ = data; assert not posts.vid.duplicated().any() and posts.day.max() < TEST1
    assert TEST0 - TUNE0 == TEST1 - TEST0 == 56 and (C.COLLECTED_FROM - C.TEST_END).days == 30

def test_the_unseen_list_is_the_seeded_draw_and_matches_the_published_file(data):
    _, cr = data; want = np.sort(np.random.default_rng(C.SEED).choice(len(cr), round(0.1 * len(cr)), replace=False))
    assert np.array_equal(np.flatnonzero(cr.unseen), want) and len(want) == 235
    assert set((C.RESULTS / "unseen_creators.txt").read_text().split()) == set(cr.channel_id[cr.unseen])

def test_unseen_creators_cannot_move_a_seen_creators_features(small):
    p, cr = small; un = cr.unseen.to_numpy()[p.c]; q = p.copy(); rng = np.random.default_rng(1)
    q.loc[un, "views"] = rng.integers(0, 10**8, un.sum()); q.loc[un, "title"] = "zebra quantum pancake"; q.loc[un, "tags"] = "zebra"
    a, sa = F.build(p, cr, workers=2); b, sb = F.build(q, cr, workers=2); keep = ~cr.unseen.to_numpy()[a.c]
    assert np.array_equal(a[keep][F.FEATURES + ["y"]].to_numpy(), b[keep][F.FEATURES + ["y"]].to_numpy(), equal_nan=True)
    assert np.array_equal(sa[keep].to_numpy(), sb[keep].to_numpy(), equal_nan=True)

class Caught(Exception): pass
@pytest.fixture(scope="module")
def allowed(data):
    """Worked out here from the published list and the declared dates, not from the engine's own filters."""
    posts, cr = data; names = set((C.RESULTS / "unseen_creators.txt").read_text().split()); return {"creators": set(np.flatnonzero(~cr.channel_id.isin(names))), "tuning_opens": (pd.Timestamp("2019-06-09") - pd.Timestamp("1970-01-01")).days, "test_opens": (pd.Timestamp("2019-08-04") - pd.Timestamp("1970-01-01")).days}

def trap(monkeypatch, owner, name, box):
    """Run the real training code, but catch what it hands to the learner instead of learning."""
    def fit(self, *a, **k): box.append((a, k)); raise Caught
    monkeypatch.setattr(owner, name, fit)

def test_influencer_intel_learns_only_from_allowed_rows(monkeypatch, allowed):
    import intel
    m = intel.load_rows(("c", "day", "y")); want = m[m.c.isin(allowed["creators"]) & (m.day < allowed["tuning_opens"])].y.to_numpy()
    for part in ("mid0", "lo", "hi"):
        box = []; trap(monkeypatch, intel.HGB, "fit", box)
        with pytest.raises(Caught): intel.train_part(part)
        X, y = box[0][0]; assert len(X) == len(y) == 380395 and np.array_equal(y, want)

def test_the_plan_view_learns_only_from_finished_outcomes(monkeypatch, allowed):
    import system as S
    box = []; trap(monkeypatch, S.PlanIntel, "fit", box)
    with pytest.raises(Caught): S.train_plan()
    t, use = box[0][0]; assert set(t["c"][use]) <= allowed["creators"] and (t["D"][use] + 28).max() <= allowed["tuning_opens"] and len(use) > 50000

def test_the_plan_ranges_are_set_on_tuning_weeks_only(monkeypatch, allowed):
    import system as S
    box = []; monkeypatch.setattr(S.PlanIntel, "fit", lambda self, *a, **k: self); trap(monkeypatch, S.PlanIntel, "calibrate", box)
    with pytest.raises(Caught): S.train_plan()
    t, use = box[0][0]; assert set(t["c"][use]) <= allowed["creators"] and t["D"][use].min() >= allowed["tuning_opens"] and (t["D"][use] + 28).max() <= allowed["test_opens"] - 6

def test_trend_scout_learns_only_from_the_past(monkeypatch, allowed):
    import system as S, trend as T
    seen = []; monkeypatch.setattr(T, "panel", lambda k, days: (seen.append((k, days)), (_ for _ in ()).throw(Caught))[1])
    with pytest.raises(Caught): S.train_trend()
    k, days = seen[0]; assert set(k.c) <= allowed["creators"] and k.d.max() + k.day0 < allowed["tuning_opens"] and max(days) + 28 <= allowed["tuning_opens"]

def test_the_auditor_learns_only_from_its_own_creators(monkeypatch, allowed, data):
    import system as S, auditor as A
    box = []; trap(monkeypatch, A.Auditor, "fit", box)
    with pytest.raises(Caught): S.train_auditor()
    creators, until = box[0][0]; _, held = S.pools(data[1]); assert set(creators) <= allowed["creators"] and not set(creators) & set(held) and until <= allowed["tuning_opens"] and A._P["day"].max() < allowed["tuning_opens"]

def test_the_caption_classifier_never_reads_an_unseen_creator(monkeypatch, allowed, data):
    import system as S
    posts, _ = data; box = []; trap(monkeypatch, S.ContentModel, "fit", box)
    with pytest.raises(Caught): S.train_content()
    ti, tg, _ = box[0][0]; ok = posts.c.isin(allowed["creators"]) & (posts.day < allowed["tuning_opens"]); good = set(zip(posts.title[ok], posts.tags[ok])); assert len(ti) == 160000 and all(x in good for x in zip(ti, tg))

def test_the_saved_correction_comes_from_tuning_weeks_only():
    """Work the correction out again from tuning rows alone; it must equal the locked one."""
    from common import WORK
    m = pd.read_parquet(WORK / "posts.parquet"); m = m[(m.window == "tune") & (m.day <= TEST0 - C.EMBARGO_DAYS) & ~m.unseen]; t = json.loads((C.MODELS / "intel_tuning.json").read_text())
    raw = m.mid - t["offset"]; lo, hi = np.minimum(m.lo_raw, raw), np.maximum(m.hi_raw, raw)          # low, middle and high are put in order first
    assert abs(np.quantile(np.maximum(lo - m.y, m.y - hi), 0.80) - t["widen"]) < 1e-6
    assert abs(np.median(m.y - (m.mid - t["offset"])) - t["offset"]) < 1e-6

def test_trend_counts_ignore_every_later_post(small):
    import trend as T
    p, cr = small; topics = ["gaming", "makeup", "food", "tech", "iphone"]; un = np.zeros(len(cr), bool); q = p.copy(); late = (q.day >= TEST0).to_numpy()
    q.loc[late, "title"] = "gaming makeup food"; q.loc[late, "tags"] = "iphone,tech"
    a, b = (T.features(T.Counts(x, un, topics, np.array(T.membership(x.title, x.tags, topics))), TEST0) for x in (p, q)); pd.testing.assert_frame_equal(a, b)

def no_future(S, F, D, seed=3):
    """Everything a plan can read, with every later post gone (and its content scores and topics), and results under a week old scrambled."""
    real, rng = F.load, np.random.default_rng(seed)
    def scrambled():
        posts, cr = real(); late = (posts.day > D - 7).to_numpy(); posts.loc[late, "views"] = rng.integers(0, 10**7, late.sum()); posts.loc[late, "likes"] = rng.integers(0, 10**5, late.sum()); return posts, cr
    S.load = scrambled
    try: ctx = S.context(D)
    finally: S.load = real
    ctx["practice"] = False; assert ctx["posts"].day.max() < D and ctx["counts"].d.max() + ctx["counts"].day0 < D; return ctx

def same_plan(ctx, cut, D):
    """Plan the date in both worlds. True only if creators, risks, trends, forecasts and every version of the plan are identical."""
    import plantest as PT
    s, s2 = PT.propose(ctx, D, None), PT.propose(cut, D, None)
    if not (np.array_equal(s["c"], s2["c"]) and np.array_equal(s["risk"], s2["risk"]) and np.allclose(s["trend"], s2["trend"], equal_nan=True) and all(np.array_equal(s["pred"][k], s2["pred"][k]) for k in ("expected", "low", "high"))): return False
    a, b = PT.plans(ctx, s, None), PT.plans(cut, s2, None); return all(np.array_equal(a[k], b[k]) for k in a)

@pytest.fixture(scope="module")
def two_worlds():
    import system as S
    return S.context(TEST1), no_future(S, F, TEST0)

def test_a_whole_plan_is_the_same_when_the_future_does_not_exist(two_worlds): assert same_plan(*two_worlds, TEST0)
def test_a_whole_plan_later_in_the_test_is_the_same_too():
    import system as S
    D = TEST0 + 14; assert same_plan(S.context(TEST1), no_future(S, F, D), D)

def test_the_whole_plan_check_catches_a_leak_in_the_topics(two_worlds):
    """Give the plan the true growth of the next four weeks wherever the data holds it. The check must fail."""
    import trend as T
    full, cut = two_worlds
    def leaky(ctx, honest):
        def f(D):
            try: g = np.log(T.growth(ctx["counts"], D))
            except ValueError: return honest(D)                                 # no future in this world
            return np.where(np.isfinite(honest(D)), g, honest(D))
        return f
    assert not same_plan(*({**ctx, "forecast": leaky(ctx, ctx["forecast"])} for ctx in (full, cut)), TEST0)

def test_the_whole_plan_check_catches_a_fit_rule_that_reads_ahead(two_worlds, monkeypatch):
    import brief
    real = brief.Fit.look; monkeypatch.setattr(brief.Fit, "look", lambda self, c, D: real(self, c, D + 28)); assert not same_plan(*two_worlds, TEST0)

def test_a_planted_leak_is_caught(small, monkeypatch):
    """Let the features read results the moment a post goes up. The scrambling check must now notice."""
    p, cr = small; monkeypatch.setattr(C, "EMBARGO_DAYS", 0); day = TEST0 + 20; q = p.copy(); late = (q.day > day - 7).to_numpy(); q.loc[late & (q.day < day).to_numpy(), "views"] = 9_999_999
    a, _ = F.build(p, cr, workers=2); b, _ = F.build(q, cr, workers=2); i = (a.day == day).to_numpy(); assert i.sum() and not np.array_equal(a.loc[i, F.FEATURES].to_numpy(), b.loc[i, F.FEATURES].to_numpy(), equal_nan=True)
