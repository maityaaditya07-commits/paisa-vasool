"""Influencer Intel on a plan date: what will this creator's next posts earn?

On a plan date nobody knows the future captions, so this view reads the creator's history
only. For one, two or three bought posts it predicts
  expected   the average total we should count on. A bought post that is never published
             earns nothing, and that possibility is inside this number
  low, high  an 80% range for that total
"""
from __future__ import annotations

import multiprocessing as mp

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor as HGB

import config as C
from features import FIRST_ROW_DAY, HISTORY, heat_table, history_block, usual_at

EXTRA = ["avg10", "avg30", "short_share", "live_share", "n"]
COLS = HISTORY + EXTRA
CAP = 12.0      # a single result above 12x the usual is counted as 12x while learning


class Panel:
    """Creators' histories, arranged so any plan date can be read quickly."""

    def __init__(self, posts: pd.DataFrame, cr: pd.DataFrame, views: np.ndarray | None = None):
        self.start = np.searchsorted(posts.c.to_numpy(), np.arange(len(cr) + 1))
        self.day = posts.day.to_numpy().astype(np.int64)
        self.views = posts.views.to_numpy() if views is None else views
        self.likes, self.dur, self.vc = posts.likes.to_numpy(), posts.dur.to_numpy(), posts.vc.to_numpy()
        self.cr = cr
        self.unseen = cr.unseen.to_numpy()
        self.heat0 = FIRST_ROW_DAY - 60
        resid = np.full(len(posts), np.nan)
        for c in range(len(cr)):
            a, b = self.start[c], self.start[c + 1]
            k = np.searchsorted(self.day[a:b], self.day[a:b] - C.EMBARGO_DAYS, side="right")
            resid[a:b] = np.log1p(self.views[a:b]) - np.log1p(usual_at(self.views[a:b])[k])
        self.heat = heat_table(posts.assign(resid=resid), ~self.unseen[posts.c.to_numpy()], self.heat0)

    def _slice(self, c: int):
        a, b = self.start[c], self.start[c + 1]
        return self.day[a:b], self.views[a:b], self.likes[a:b], self.dur[a:b], self.vc[a:b]

    def active(self, D: int) -> np.ndarray:
        """Creators with at least three posts in the 28 days before D and ten usable results."""
        return np.array([c for c in range(len(self.cr)) if _is_active(self._slice(c)[0], D)], int)

    def rows(self, creators: np.ndarray, D: int, histories: dict | None = None):
        """One feature row per creator on day D, and each creator's usual result.

        histories can replace a creator's posts, for the test with damaged histories.
        """
        X, U = [], []
        for c in creators:
            h = histories[c] if histories and c in histories else self._slice(c)
            x, u = _rows(h, np.array([D]), self.heat, self.heat0)
            X.append(x[0]); U.append(u[0])
        return np.array(X, np.float32), np.array(U)

    def outcome(self, creators: np.ndarray, D: int) -> np.ndarray:
        """What one, two and three bought posts went on to earn. Missing posts earn nothing."""
        return np.array([_outcome(*self._slice(c)[:2], D) for c in creators])

    def table(self, days: list[int], workers: int = 5) -> dict[str, np.ndarray]:
        """Every active creator on every given day: features, usual result and outcome."""
        _G.update(panel=self, days=np.array(sorted(days)))
        with mp.get_context("fork").Pool(workers) as pool:
            parts = [p for p in pool.map(_table_job, range(len(self.cr)), chunksize=20) if p is not None]
        return {k: np.concatenate([p[i] for p in parts]) for i, k in enumerate(("c", "D", "X", "U", "S"))}


_G: dict = {}


def _is_active(day: np.ndarray, D: int) -> bool:
    i = np.searchsorted(day, D, side="left")
    return bool(i - np.searchsorted(day, D - 28, side="left") >= 3
                and np.searchsorted(day, D - C.EMBARGO_DAYS, side="right") >= C.USUAL_N)


def _outcome(day, views, D: int) -> np.ndarray:
    i, j = np.searchsorted(day, [D, D + C.HORIZON_DAYS], side="left")
    v = views[i:min(j, i + 3)].astype(float)
    return np.cumsum(np.concatenate([v, np.zeros(3 - len(v))]))


def _rows(h, days: np.ndarray, heat, heat0) -> tuple[np.ndarray, np.ndarray]:
    """Plan-date features for one creator on several days."""
    day, views, likes, dur, vc = h
    k = np.searchsorted(day, days - C.EMBARGO_DAYS, side="right")
    seen = np.searchsorted(day, days, side="left")
    main = np.array([np.bincount(vc[max(0, i - 20):i].astype(int)).argmax() if i else 0 for i in seen])
    H, u = history_block(day, views, likes, days, heat[main, days - heat0])
    v = np.concatenate([[0.0], np.cumsum(views.astype(float))])
    lu = np.log1p(u)
    back = lambda w: np.log1p((v[k] - v[np.maximum(k - w, 0)]) / np.maximum(np.minimum(k, w), 1)) - lu
    cs, cl = (np.concatenate([[0.0], np.cumsum(m)]) for m in (dur < 90, dur > 3600))
    share = lambda q: (q[seen] - q[np.maximum(seen - 30, 0)]) / np.maximum(np.minimum(seen, 30), 1)
    X = np.column_stack([H, back(10), back(30), share(cs), share(cl)]).astype(np.float32)
    short = np.isnan(u)                      # a damaged history can fall short of ten results
    u = np.where(short, [np.median(views[:i]) if i else 0.0 for i in k], u)
    return X, u


def _table_job(c: int):
    p, days = _G["panel"], _G["days"]
    h = p._slice(c)
    use = np.array([D for D in days if _is_active(h[0], D)], int)
    if not len(use):
        return None
    X, u = _rows(h, use, p.heat, p.heat0)
    S = np.array([_outcome(h[0], h[1], D) for D in use])
    return np.full(len(use), c), use, X, u, S


def _stack(X, U, S):
    """One row for each number of posts bought."""
    XX, avg, uu = [], [], []
    for n in (1, 2, 3):
        XX.append(np.column_stack([X, np.full(len(X), n, np.float32)]))
        avg.append(S[:, n - 1] / n)
        uu.append(U)
    return np.vstack(XX), np.concatenate(avg), np.concatenate(uu)


class PlanIntel:
    def fit(self, t: dict[str, np.ndarray], use: np.ndarray, seed: int = 0):
        """Learn from table rows. The caller makes sure their 28-day outcomes are all in the past."""
        X, avg, U = _stack(t["X"][use], t["U"][use], t["S"][use])
        ratio = (avg + 1) / (U + 1)
        kw = dict(max_iter=260, learning_rate=0.05, max_leaf_nodes=24, min_samples_leaf=250,
                  l2_regularization=10, max_features=0.4)
        self.mean = [HGB(loss="poisson", random_state=seed + s, **kw).fit(X, ratio.clip(0, CAP)) for s in range(2)]
        ly = np.log(ratio)
        self.lo = HGB(loss="quantile", quantile=0.10, random_state=seed, **kw).fit(X, ly)
        self.hi = HGB(loss="quantile", quantile=0.90, random_state=seed, **kw).fit(X, ly)
        self.shift = 0.0
        return self

    def calibrate(self, t: dict[str, np.ndarray], use: np.ndarray):
        """Widen or narrow the range so 80% of these outcomes fall inside."""
        XX, avg, uu = _stack(t["X"][use], t["U"][use], t["S"][use])
        ly = np.log((avg + 1) / (uu + 1))
        self.shift = float(np.quantile(np.maximum(self.lo.predict(XX) - ly, ly - self.hi.predict(XX)), 0.80))
        return self

    def predict(self, X: np.ndarray, U: np.ndarray) -> dict[str, np.ndarray]:
        """Totals for one, two and three posts: arrays of shape (creators, 3)."""
        out = {k: np.zeros((len(X), 3)) for k in ("expected", "low", "high")}
        for n in (1, 2, 3):
            Z = np.column_stack([X, np.full(len(X), n, np.float32)])
            r = np.mean([m.predict(Z) for m in self.mean], axis=0)
            lo, hi = self.lo.predict(Z) - self.shift, self.hi.predict(Z) + self.shift
            out["expected"][:, n - 1] = n * r * (U + 1)
            out["low"][:, n - 1] = n * np.maximum(np.exp(np.minimum(lo, hi)) * (U + 1) - 1, 0)
            out["high"][:, n - 1] = n * np.exp(np.maximum(lo, hi)) * (U + 1)
        out["expected"] = np.clip(out["expected"], out["low"], None)
        return out
