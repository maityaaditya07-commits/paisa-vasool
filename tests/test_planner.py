"""The planner must respect every limit and be truly optimal."""
import itertools
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "engine"))
from planner import Limits, check, most_followed, solve, worth


def random_case(rng, n):
    f = np.exp(rng.uniform(np.log(5e3), np.log(5e6), n))
    p = np.select([f < 1e4, f < 5e4, f < 25e4, f < 1e6], [5000, 12000, 40000, 120000], 300000)
    e = np.exp(rng.normal(np.log(f) - 1, 1))[:, None] * np.array([1, 1.9, 2.7])
    return f, p, e


def test_matches_brute_force():
    rng = np.random.default_rng(0)
    lim = Limits(budget=400_000)
    for _ in range(25):
        f, p, e = random_case(rng, 6)
        n = solve(e, p, f, lim)
        best = max((sum(e[i, k - 1] for i, k in enumerate(c) if k) for c in itertools.product(range(4), repeat=6)
                    if not check(np.array(c), p, f, lim)), default=0)
        got = sum(e[i, k - 1] for i, k in enumerate(n) if k)
        assert not n.any() and best == 0 or not check(n, p, f, lim) and np.isclose(got, best, rtol=1e-6)


def test_every_limit_holds_on_large_cases():
    rng = np.random.default_rng(1)
    for budget in (300_000, 600_000, 1_000_000, 2_500_000):
        f, p, e = random_case(rng, 350)
        lim = Limits(budget=budget)
        assert not check(solve(e, p, f, lim), p, f, lim)
        assert not check(most_followed(p, f, lim), p, f, lim)


def test_same_expected_result_lower_risk_wins():
    f, p = np.full(8, 20_000.0), np.full(8, 12_000)
    e = np.full(8, 50_000.0)
    low = np.array([10_000, 40_000] * 4, float)
    v = np.column_stack([worth(e, low, 0.25)] * 3)
    n = solve(v, p, f, Limits(budget=48_000, max_share=1))
    assert (n[1::2] == 1).all() and not n[::2].any()
