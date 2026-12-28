"""Change the future and check that nothing the models see moves."""
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "engine"))
import config as C
import features as F
from prepare import TEST0, TEST1, TUNE0


@pytest.fixture(scope="module")
def small():
    posts, cr = F.load()
    pick = np.sort(np.random.default_rng(5).choice(len(cr), 60, replace=False))
    p = posts[posts.c.isin(pick)].copy()
    p["c"] = np.searchsorted(pick, p.c)
    return p.reset_index(drop=True), cr.iloc[pick].reset_index(drop=True).assign(c=range(60))


def shuffled_future(p, day, rng, own_caption_known=True):
    """Scramble every result that could not be known on `day`, and every later caption.

    A result counts as known when its post is at least 7 days old. When predicting a real
    post its own caption is known; on a plan date nothing published that day is known yet.
    """
    q = p.copy()
    late = (q.day > day - C.EMBARGO_DAYS).to_numpy()
    q.loc[late, "views"] = rng.integers(0, 10**7, late.sum())
    q.loc[late, "likes"] = rng.integers(0, 10**5, late.sum())
    after = (q.day > day if own_caption_known else q.day >= day).to_numpy()
    q.loc[after, "title"] = "a completely different caption"
    q.loc[after, "tags"] = "nothing"
    q.loc[after, "dur"] = 1
    return q


def test_post_features_ignore_the_future(small):
    p, cr = small
    base, short = F.build(p, cr, workers=2)
    rng = np.random.default_rng(1)
    for day in (TUNE0 + 3, TEST0 - 10, TEST0 + 20):
        q = shuffled_future(p, day, rng)
        new, new_short = F.build(q, cr, workers=2)
        i = (base.day == day).to_numpy()
        assert i.sum() > 0
        assert np.array_equal(base.loc[i, F.FEATURES].to_numpy(), new.loc[i, F.FEATURES].to_numpy(), equal_nan=True)
        assert np.array_equal(base.loc[i, "usual"], new.loc[i, "usual"])
        assert np.array_equal(short.loc[i].to_numpy(), new_short.loc[i].to_numpy(), equal_nan=True)


def test_usual_result_follows_the_brief(small):
    p, cr = small
    base, _ = F.build(p, cr, workers=2)
    for r in base.sample(200, random_state=0).itertuples():
        h = p[(p.c == r.c) & (p.day <= r.day - 7)].views.to_numpy()[-10:]
        assert len(h) == 10 and np.median(h) == r.usual
        assert np.isclose(r.y, np.log((p.views[r.row] + 1) / (r.usual + 1)), atol=1e-5)


def test_plan_view_ignores_the_future(small):
    from planview import Panel
    p, cr = small
    rng = np.random.default_rng(2)
    for D in (TUNE0, TEST0, TEST0 + 28):
        a = Panel(p, cr)
        c = a.active(D)
        q = shuffled_future(p, D, rng, own_caption_known=False)
        b = Panel(q, cr)
        assert np.array_equal(c, b.active(D))
        x, u = a.rows(c, D)
        y, v = b.rows(c, D)
        assert np.array_equal(x, y, equal_nan=True) and np.array_equal(u, v)


def test_trend_features_ignore_the_future(small):
    import trend as T
    p, cr = small
    topics = ["minecraft", "diy", "food", "tech"]
    pairs = np.array(T.membership(p.title, p.tags, topics))
    un = np.zeros(len(cr), bool)
    D = TEST0
    full = T.features(T.Counts(p, un, topics, pairs), D)
    keep = p.day.to_numpy()[pairs[0]] < D
    cut = T.features(T.Counts(p, un, topics, pairs[:, keep]), D)
    pd.testing.assert_frame_equal(full, cut)


def test_followers_and_unseen_creators_stay_out():
    assert not any("follow" in f or "subs" in f or "price" in f for f in F.FEATURES + F.SHORT)
    from planview import COLS
    assert not any("follow" in f or "subs" in f or "price" in f for f in COLS)
    from intel import load_rows
    m = load_rows()
    train = m[(m.day < TUNE0) & ~m.unseen]
    assert not set(train.c) & set(m[m.unseen].c)
    assert train.day.max() < TUNE0 and m.day.max() < TEST1


def test_the_auditor_and_the_fit_rule_ignore_the_future(small):
    """Later posts, later results and later captions must not move a risk measurement or the fit of a creator."""
    import auditor as A
    from brief import HEADSET, Fit
    p, cr = small
    rng = np.random.default_rng(3)
    proba = rng.dirichlet(np.ones(12), len(p)).astype(np.float32)
    checked = 0
    for D in (TUNE0, TEST0, TEST0 + 28):
        q = shuffled_future(p, D, rng, own_caption_known=False)
        other = proba.copy()
        other[(p.day >= D).to_numpy()] = 1 / 12
        A.prepare(p, cr, proba)
        fit = Fit(p, len(cr), proba, HEADSET.avoid)
        was = {c: A.measure(h) for c in range(len(cr)) if len((h := A.history(c, D, D - C.EMBARGO_DAYS)).day) >= 30}
        seen = [fit.look(c, D) for c in range(len(cr))]
        A.prepare(q, cr, other)
        fit = Fit(q, len(cr), other, HEADSET.avoid)
        for c, m in was.items():
            assert np.array_equal(m, A.measure(A.history(c, D, D - C.EMBARGO_DAYS)), equal_nan=True)
            checked += 1
        for c, (mix, bad) in enumerate(seen):
            now_mix, now_bad = fit.look(c, D)
            assert np.allclose(mix, now_mix, atol=1e-6) and bad == now_bad
    assert checked > 100

