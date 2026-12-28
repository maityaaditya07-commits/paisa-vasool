"""Trend Scout: which topics will grow over the next four weeks?

Growth is defined by the brief: (posts in the next 4 weeks + 5) / (posts in the last 4 + 5).
The forecaster is a gradient-boosted model over each topic's weekly post counts. It sees
recent momentum, how far the topic sits from its own long-run level, and what the topic
did at the same time in the previous one and two years. It ranks topics by their chance of
landing among the fastest-growing 20%.

Only captions and dates are used, never results, so nothing here needs the 7-day wait.
"""
from __future__ import annotations

import json

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier, HistGradientBoostingRegressor

import config as C
from prepare import HIST0, TEST1, TUNE0, dnum
from topics import membership

W4 = 28
MIN_RECENT = 10        # posts in the previous 8 weeks for a topic to count
TOP_SHARE = 0.20
PICKS = 10
COLS = ["g1", "g2", "g3", "half", "last_week", "vs26", "vs52", "vs104", "ly", "ly2", "ly_slope", "ly_level",
        "ly2_level", "c1", "c8", "creators", "creators_g", "breadth", "noise", "vol", "sin", "cos"]


class Counts:
    """Daily post and creator counts per topic, from creators the models may learn from."""

    def __init__(self, posts: pd.DataFrame, unseen: np.ndarray, topics: list[str], pairs: np.ndarray, end: int = TEST1):
        c, day = posts.c.to_numpy(), posts.day.to_numpy()
        pi, ti = pairs
        keep = ~unseen[c[pi]] & (day[pi] < end)
        pi, ti = pi[keep], ti[keep]
        self.topics, self.day0 = topics, HIST0
        d = day[pi] - HIST0
        self.end = end
        n = np.zeros((len(topics), end - HIST0 + 1))
        np.add.at(n, (ti, d + 1), 1)
        self.cum = np.cumsum(n, axis=1)
        o = np.argsort(d, kind="stable")
        self.t, self.d, self.c = ti[o], d[o], c[pi][o]

    def posts(self, a: int, b: int) -> np.ndarray:
        """Posts per topic published in [a, b)."""
        hi = np.clip(b - self.day0, 0, self.cum.shape[1] - 1)
        lo = np.clip(a - self.day0, 0, self.cum.shape[1] - 1)
        return self.cum[:, hi] - self.cum[:, lo]

    def creators(self, a: int, b: int) -> np.ndarray:
        i, j = np.searchsorted(self.d, [a - self.day0, b - self.day0])
        pairs = np.unique(self.t[i:j] * 100_000 + self.c[i:j])
        return np.bincount(pairs // 100_000, minlength=len(self.topics)).astype(float)


def growth(k: Counts, D: int) -> np.ndarray:
    if D + W4 > k.end:
        raise ValueError("growth would need posts after the end of the data")
    return (k.posts(D, D + W4) + 5) / (k.posts(D - W4, D) + 5)


def features(k: Counts, D: int) -> pd.DataFrame:
    """Everything known on day D. Reads no post published on or after D."""
    P = k.posts
    c1, c2, c3, c4 = (P(D - W4 * (i + 1), D - W4 * i) for i in range(4))
    lg = lambda a, b: np.log((a + 5) / (b + 5))
    wk = np.stack([P(D - 7 * (i + 1), D - 7 * i) for i in range(12)])
    Y, Y2 = D - 364, D - 728
    avg = lambda w: P(D - 7 * w, D) * 4 / w
    f = {
        "g1": lg(c1, c2), "g2": lg(c2, c3), "g3": lg(c3, c4),
        "half": np.log((P(D - 14, D) + 3) / (P(D - 28, D - 14) + 3)),
        "last_week": np.log((wk[0] + 2) / (c1 / 4 + 2)),
        "vs26": lg(avg(26), c1), "vs52": lg(avg(52), c1), "vs104": lg(avg(104), c1),
        "ly": lg(P(Y, Y + W4), P(Y - W4, Y)), "ly2": lg(P(Y2, Y2 + W4), P(Y2 - W4, Y2)),
        "ly_slope": lg(P(Y + W4, Y + 2 * W4), P(Y, Y + W4)),
        "ly_level": lg(P(Y, Y + W4), avg(52)), "ly2_level": lg(P(Y2, Y2 + W4), avg(104)),
        "c1": np.log(c1 + 5), "c8": np.log(c1 + c2 + 5),
        "creators": np.log(k.creators(D - W4, D) + 1),
        "vol": np.log(wk + 1).std(0),
    }
    f["creators_g"] = np.log((k.creators(D - W4, D) + 3) / (k.creators(D - 2 * W4, D - W4) + 3))
    f["breadth"] = f["creators"] - np.log(c1 + 1)
    f["noise"] = 1 / np.sqrt(c1 + 5)
    a = 2 * np.pi * ((D % 365.25) / 365.25)
    f["sin"], f["cos"] = np.full(len(c1), np.sin(a)), np.full(len(c1), np.cos(a))
    out = pd.DataFrame(f)[COLS]
    out["ok"] = (c1 + c2) >= MIN_RECENT
    # compare topics with each other on the same day, so an overall rise or fall cancels out
    for c in ("g1", "g2", "g3", "vs26", "vs52", "vs104", "ly", "ly2", "creators_g"):
        out[c] -= out.loc[out.ok, c].median()
    return out


def fastest(g: np.ndarray, ok: np.ndarray) -> np.ndarray:
    """True for topics among the fastest-growing 20% of those that count."""
    n = int(round(TOP_SHARE * ok.sum()))
    top = np.zeros(len(g), bool)
    idx = np.flatnonzero(ok)
    top[idx[np.argsort(-g[idx], kind="stable")[:n]]] = True
    return top


_CACHE: dict = {}


def panel(k: Counts, days: list[int]):
    X, T, G = [], [], []
    for D in days:
        if (id(k), D) in _CACHE:
            x, t, g = _CACHE[id(k), D]
            X.append(x); T.append(t); G.append(g)
            continue
        f = features(k, D)
        g = growth(k, D)
        ok = f.ok.to_numpy()
        lg = np.log(g)
        X.append(f.loc[ok, COLS].to_numpy(np.float32))
        T.append(fastest(g, ok)[ok])
        G.append(lg[ok] - np.median(lg[ok]))
        _CACHE[id(k), D] = X[-1], T[-1], G[-1]
    return np.vstack(X), np.concatenate(T), np.concatenate(G)


class TrendScout:
    def fit(self, k: Counts, last: int = TUNE0, step: int = 7, weeks: int = 104):
        days = [last - W4 - step * i for i in range(weeks * 7 // step)]
        X, t, g = panel(k, days)
        kw = dict(max_iter=220, learning_rate=0.04, max_leaf_nodes=12, min_samples_leaf=120,
                  l2_regularization=10, max_features=0.5)
        self.clf = [HistGradientBoostingClassifier(random_state=s, **kw).fit(X, t) for s in range(3)]
        self.reg = [HistGradientBoostingRegressor(loss="absolute_error", random_state=s, **kw).fit(X, g) for s in range(3)]
        return self

    def forecast(self, k: Counts, D: int) -> pd.DataFrame:
        f = features(k, D)
        X = f[COLS].to_numpy(np.float32)
        p = np.mean([m.predict_proba(X)[:, 1] for m in self.clf], axis=0)
        g = np.mean([m.predict(X) for m in self.reg], axis=0)
        return pd.DataFrame({"topic": k.topics, "ok": f.ok, "chance": np.where(f.ok, p, np.nan),
                             "growth": np.where(f.ok, np.exp(g), np.nan), "posts4": np.exp(f.c1) - 5})


def hits(score: np.ndarray, g: np.ndarray, ok: np.ndarray, n: int = PICKS) -> float:
    s = np.where(ok & np.isfinite(score), score, -np.inf)
    return float(fastest(g, ok)[np.argsort(-s, kind="stable")[:n]].sum())


def topic_pairs(posts: pd.DataFrame, topics: list[str]) -> np.ndarray:
    """(post, topic) pairs for every post, built once and kept on disk."""
    f = C.WORK / "topic_pairs.npz"
    key = json.dumps([len(posts), topics])
    if f.exists():
        z = np.load(f, allow_pickle=False)
        if str(z["key"]) == key:
            return z["pairs"]
    pairs = np.array(membership(posts.title, posts.tags, topics))
    np.savez(f, pairs=pairs, key=key)
    return pairs


class Exposure:
    """How much of a creator's recent posting sits in topics that are about to grow."""

    def __init__(self, posts: pd.DataFrame, n_creators: int, pairs: np.ndarray):
        c = posts.c.to_numpy()
        self.day = posts.day.to_numpy()
        self.start = np.searchsorted(c, np.arange(n_creators + 1))
        o = np.argsort(pairs[0], kind="stable")
        self.pi, self.ti = pairs[0][o], pairs[1][o]
        self.ptr = np.searchsorted(self.pi, np.arange(len(posts) + 1))

    def recent(self, c: int, D: int, last: int = 20, rows: np.ndarray | None = None) -> tuple[np.ndarray, int]:
        """Topic ids mentioned in the creator's latest posts before D, one entry per mention.

        rows replaces the creator's own posts when their history was damaged for a test."""
        if rows is not None:
            r = rows[-last:]
            return np.concatenate([self.ti[self.ptr[i]:self.ptr[i + 1]] for i in r]) if len(r) else np.zeros(0, int), len(r)
        a = self.start[c]
        i = a + np.searchsorted(self.day[a:self.start[c + 1]], D, side="left")
        lo = max(a, i - last)
        return self.ti[self.ptr[lo]:self.ptr[i]], i - lo

    def score(self, c: int, D: int, log_growth: np.ndarray, rows: np.ndarray | None = None) -> float:
        """Average forecast growth over the topics this creator posts about, shrunk to zero
        when they mention few topics. log_growth is relative to the typical topic."""
        t, n = self.recent(c, D, rows=rows)
        g = log_growth[t]
        g = g[np.isfinite(g)]
        return float(g.sum() / (len(g) + 5)) if len(g) else 0.0


def load_topics() -> list[str]:
    return [t["topic"] for t in json.loads((C.RESULTS / "topics.json").read_text())]
