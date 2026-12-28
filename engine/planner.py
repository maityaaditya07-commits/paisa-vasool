"""The planner: which creators, how many posts each, inside every limit in the brief.

Each creator offers up to three options (one, two or three posts). The planner picks the
set with the highest total worth, where worth is the expected result pulled down towards
the low estimate:

    worth = (1 - caution) * expected + caution * low

Two creators with the same expected result therefore rank by risk: the one with the
higher low estimate wins. The choice is solved exactly, not greedily.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from scipy.optimize import Bounds, LinearConstraint, milp
from scipy.sparse import csr_matrix

import config as C

MEGA = 1_000_000


@dataclass
class Limits:
    budget: int = C.BUDGET
    min_creators: int = C.MIN_CREATORS
    max_mega: int = C.MAX_MEGA
    max_posts: int = C.MAX_POSTS
    max_share: float = C.MAX_SHARE


def solve(worth: np.ndarray, price: np.ndarray, followers: np.ndarray, lim: Limits = Limits(),
          cap: np.ndarray | None = None) -> np.ndarray:
    """Posts to buy from each creator. worth[i, n-1] is the value of n posts from creator i.

    cap[i] limits the posts allowed from creator i (0 removes them).
    """
    N = len(price)
    cap = np.full(N, lim.max_posts) if cap is None else np.minimum(cap, lim.max_posts)
    opt = [(i, n) for i in range(N) for n in range(1, int(cap[i]) + 1)
           if n * price[i] <= lim.max_share * lim.budget + 1e-9 and worth[i, n - 1] > 0]
    out = np.zeros(N, int)
    if not opt:
        return out
    i, n = np.array(opt).T
    v = worth[i, n - 1]
    m = len(opt)
    j = np.arange(m)
    one = csr_matrix((np.ones(m), (i, j)), shape=(N, m))
    A = [LinearConstraint(one, -np.inf, 1),
         LinearConstraint((n * price[i])[None], -np.inf, lim.budget),
         LinearConstraint((followers[i] >= MEGA).astype(float)[None], -np.inf, lim.max_mega),
         LinearConstraint(np.ones((1, m)), lim.min_creators, np.inf)]
    r = milp(-v / v.max(), constraints=A, integrality=np.ones(m), bounds=Bounds(0, 1),
             options={"mip_rel_gap": 1e-6, "time_limit": 20})
    if r.x is None:
        return out
    for q in np.flatnonzero(r.x > 0.5):
        out[i[q]] = n[q]
    return out


def most_followed(price: np.ndarray, followers: np.ndarray, lim: Limits = Limits()) -> np.ndarray:
    """The brief's first baseline: walk down the follower ranking, one post at a time."""
    out = np.zeros(len(price), int)
    left = lim.budget
    order = np.argsort(-followers, kind="stable")
    for _ in range(lim.max_posts):          # one pass per post, as the brief describes
        for i in order:
            if out[i] >= lim.max_posts or price[i] > left:
                continue
            if (out[i] + 1) * price[i] > lim.max_share * lim.budget:
                continue
            if out[i] == 0 and followers[i] >= MEGA and ((out > 0) & (followers >= MEGA)).sum() >= lim.max_mega:
                continue
            out[i] += 1
            left -= price[i]
    return out


def check(posts: np.ndarray, price: np.ndarray, followers: np.ndarray, lim: Limits = Limits()) -> list[str]:
    """Every limit the plan breaks. An empty list means the plan is legal."""
    bad = []
    spend = posts * price
    if spend.sum() > lim.budget:
        bad.append("over budget")
    if (posts > 0).sum() < lim.min_creators:
        bad.append("too few creators")
    if ((posts > 0) & (followers >= MEGA)).sum() > lim.max_mega:
        bad.append("too many creators with a million followers")
    if posts.max(initial=0) > lim.max_posts:
        bad.append("too many posts from one creator")
    if spend.max(initial=0) > lim.max_share * lim.budget + 1e-9:
        bad.append("too much of the budget on one creator")
    return bad


def worth(expected: np.ndarray, low: np.ndarray, caution: float) -> np.ndarray:
    return (1 - caution) * expected + caution * low
