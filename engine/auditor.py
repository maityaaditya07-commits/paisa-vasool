"""Campaign Auditor: can we trust this creator's numbers, and are they still posting
what they are known for?

It looks for three kinds of trouble in a creator's history:
  burst   results that jump together for a short spell, then fall back
  gap     a long silence that does not match the creator's own rhythm
  swap    recent posts that do not look like the creator's earlier ones

Each check gives a few measurements. A small classifier, trained on histories we
damaged ourselves, turns them into one chance that something is wrong.

Bought views rarely bring likes with them, so a burst where views jump and the like rate
collapses counts for more than a jump alone. In the test only views are multiplied, because
views are our one result measure. A seller who also buys likes would weaken this check, so
we report the score without it as well (LIKE_COLS).

A shortcut we found and refused: the planted bursts multiply views by exactly five, so
every altered count is divisible by five. Checking for that would score well here and
catch nobody in real life. The detector never looks at the digits of a count.
"""
from __future__ import annotations

import math
import multiprocessing as mp
import re

import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier

import config as C

W = re.compile(r"[^\W_]+")
KINDS = ["burst"] * 3 + ["gap"] * 3 + ["swap"] * 4
LAST = 5            # posts checked for a swap
REF = 60            # earlier posts they are compared with
LIKE_COLS = ["like_llr", "like_shift", "like_sd", "both_llr", "both_views", "both_likes", "both_n", "both_second",
             "all_drop", "all_jump", "all_n", "all_edge", "all_second", "all_z"]
COLS = ["burst_llr", "burst_n", "burst_shift", "burst_sd", "burst_fall", "burst_second", "jump"] + LIKE_COLS + [
        "gap_share", "gap_ratio", "gap_second", "gap_inside", "gap_level", "span", "posts",
        "swap_tags", "swap_tags_z", "swap_words", "swap_words_z", "swap_len", "swap_cat", "swap_level", "swap_best"]
_P: dict = {}


class History:
    """One creator's posts, cheap to copy and damage."""

    __slots__ = ("day", "views", "row", "known")

    def __init__(self, day, views, row, known=None):
        self.day, self.views, self.row = np.asarray(day), np.asarray(views, float), np.asarray(row)
        self.known = np.ones(len(self.day), bool) if known is None else np.asarray(known)

    def damage(self, kind: str, rng: np.random.Generator, donor_rows: np.ndarray) -> "History | None":
        d, v, r, k = self.day, self.views.copy(), self.row.copy(), self.known
        if kind == "burst":
            starts = [a for a in np.unique(d) if ((d >= a) & (d < a + 14)).sum() >= 2]
            if not starts:
                return None
            a = rng.choice(starts)
            v[(d >= a) & (d < a + 14)] *= 5
            return History(d, v, r, k)
        if kind == "gap":
            span = d[-1] - d[0]
            a = d[0] + rng.uniform(0, 2 / 3) * span
            keep = ~((d >= a) & (d < a + span / 3))
            if keep.all() or keep.sum() < 15:
                return None
            return History(d[keep], v[keep], r[keep], k[keep])
        if kind == "swap":
            if len(donor_rows) < LAST:
                return None
            r[-LAST:] = donor_rows[-LAST:]
            v[-LAST:] = _P["views"][donor_rows[-LAST:]]
            return History(d, v, r, k)
        raise ValueError(kind)


def _bags(rows):
    """Word and tag sets for some posts. Whole tags are kept, since creators reuse them."""
    out = []
    for i in rows:
        words = {w for w in W.findall(_P["title"][i].lower()) if len(w) > 2}
        tags = {t.strip().lower() for t in _P["tags"][i].split(",") if t.strip()}
        out.append((words, tags))
    return out


def _overlap(a: set, b: set) -> float:
    return len(a & b) / math.sqrt(len(a) * len(b)) if a and b else 0.0


def _llr(e: np.ndarray, shift: float, s: float) -> np.ndarray:
    """How much better a shifted, heavy-tailed noise model explains each value."""
    return 2.5 * (np.log1p((e / s) ** 2 / 4) - np.log1p(((e - shift) / s) ** 2 / 4))


def _local(x: np.ndarray, width: int = 21) -> tuple[np.ndarray, float]:
    """Each value minus the median of its neighbours, and the usual size of that difference."""
    w = min(width, len(x) // 2 * 2 - 1)
    pad = np.pad(x, w // 2, mode="reflect")
    e = x - np.median(np.lib.stride_tricks.sliding_window_view(pad, w), axis=1)
    return e, 1.4826 * float(np.median(np.abs(e))) + 0.12


def _cum(g: np.ndarray) -> np.ndarray:
    return np.concatenate([np.zeros((len(g), 1)), np.cumsum(g, 1)], 1)


def measure(h: History) -> np.ndarray:
    d = h.day
    k = h.known
    L = np.log1p(h.views[k])
    dk = d[k]
    n = len(L)

    # burst: compare each short window with the posts around it
    best = (-9.0, 0, 0.0, 0.0, -9.0)
    like = [np.nan] * len(LIKE_COLS)
    jump = 0.0
    if n >= 8:
        e, s = _local(L)
        end = np.searchsorted(dk, dk + 14, side="left")
        start = np.arange(n)
        many = end - start >= 2
        start, end = start[many], end[many]
        fall = 0.0
        if len(start):
            cs = _cum(np.stack([_llr(e, sh, s) for sh in (1.2, 1.6, 2.0)]))
            views_g = (cs[:, end] - cs[:, start]).max(0)
            q = int(views_g.argmax())
            i, j = start[q], end[q]
            apart = (end <= i) | (start >= j)
            around = np.concatenate([L[max(0, i - 8):i], L[j:j + 8]])
            base = np.median(around) if len(around) else np.median(L)
            best = (views_g[q], j - i, float(np.median(L[i:j]) - base), s,
                    views_g[apart].max() if apart.any() else -9.0)
            fall = float(np.median(L[i:j]) - np.median(L[j:j + 6])) if j < n else 0.0

            lk = _P["likes"][h.row[k]].astype(float)
            if (lk >= 0).mean() > 0.7 and np.median(lk) >= 3:
                rate = np.log(lk.clip(0) + 1) - np.log(h.views[k] + 1)
                r, sr = _local(rate)
                cl = _cum(np.stack([_llr(-r, sh, sr) for sh in (1.2, 1.6, 2.0)]))
                likes_g = (cl[:, end] - cl[:, start]).max(0)
                a = int(likes_g.argmax())
                both = views_g + likes_g
                b = int(both.argmax())
                away = (end <= start[b]) | (start >= end[b])
                like = [likes_g[a], float(np.median(-r[start[a]:end[a]])), sr, both[b], views_g[b], likes_g[b],
                        end[b] - start[b], both[away].max() if away.any() else -9.0]
                # in a planted burst every post shifts together; a viral hit is usually alone
                pair = np.column_stack([start, end]).ravel()
                low = np.minimum.reduceat(np.append(-r, np.inf), pair)[::2]
                ce = _cum(e[None])[0]
                mean_e = (ce[end] - ce[start]) / (end - start)
                size = np.log(end - start)
                sc = low / sr + 0.8 * size + np.minimum(mean_e, 2.0) / s * 0.5
                f = int(sc.argmax())
                edge = np.concatenate([-r[max(0, start[f] - 3):start[f]], -r[end[f]:end[f] + 3]])
                off = (end <= start[f]) | (start >= end[f])
                like += [low[f], mean_e[f], end[f] - start[f], float(edge.max()) if len(edge) else 0.0,
                         sc[off].max() if off.any() else -9.0, sc[f]]
        usual = np.array([np.median(h.views[k][max(0, i - 10):i]) if i >= 5 else np.nan for i in range(max(0, n - 400), n)])
        rr = np.log((h.views[k][max(0, n - 400):] + 1) / (usual + 1))
        both = np.minimum(rr[1:], rr[:-1])
        jump = float(np.nanmax(both)) if np.isfinite(both).any() else 0.0
    else:
        fall = 0.0
        s = 1.0

    # gap: the longest silence against the creator's own rhythm
    g = np.diff(d).astype(float)
    span = float(max(d[-1] - d[0], 1))
    o = np.argsort(-g)
    m = o[0]
    typical = np.quantile(np.delete(g, m), 0.95) + 1 if len(g) > 3 else 1.0
    seen = np.cumsum(k)[m]            # how many known results come before the gap
    lv = 0.0
    if 5 <= seen <= n - 5:
        lv = float(np.median(L[seen:seen + 8]) - np.median(L[max(0, seen - 8):seen]))
    gap = [g[m] / span, math.log(g[m] + 1) - math.log(typical), g[o[1]] / span if len(g) > 1 else 0.0,
           min(m + 1, len(g) - m) / len(g), abs(lv), math.log(span), math.log(len(d))]

    # swap: do the last five posts still look like this creator?
    ref = np.arange(max(0, len(d) - LAST - REF), len(d) - LAST)
    B = _bags(h.row[ref])
    A = _bags(h.row[-LAST:])
    m_tag = np.array([[_overlap(a[1], b[1]) for b in B] for a in A])
    m_wrd = np.array([[_overlap(a[0], b[0]) for b in B] for a in A])
    top = lambda M: np.sort(M, axis=1)[:, -5:].mean(1)
    own_t, own_w = [], []
    for q in range(max(len(B) - 20, 5), len(B)):       # how similar this creator's posts usually are
        own_t.append(np.sort([_overlap(B[q][1], b[1]) for b in B[:q]])[-5:].mean())
        own_w.append(np.sort([_overlap(B[q][0], b[0]) for b in B[:q]])[-5:].mean())
    ot, ow = np.array(own_t or [0.0]), np.array(own_w or [0.0])
    t5, w5 = top(m_tag).mean(), top(m_wrd).mean()
    P = _P["proba"]
    pa, pb = P[h.row[-LAST:]].mean(0), P[h.row[ref]].mean(0)
    mix = (pa + pb) / 2
    js = 0.5 * float((pa * np.log((pa + 1e-6) / (mix + 1e-6))).sum() + (pb * np.log((pb + 1e-6) / (mix + 1e-6))).sum())
    ld = np.log1p(_P["dur"][h.row].astype(float))
    kl = h.known[-LAST:]
    lev = 0.0
    if kl.any() and n > 15:
        lev = abs(float(np.median(np.log1p(h.views[-LAST:][kl])) - np.median(L[:-kl.sum()][-15:])))
    swap = [t5, (t5 - ot.mean()) / (ot.std() + 0.08), w5, (w5 - ow.mean()) / (ow.std() + 0.08),
            abs(float(np.median(ld[-LAST:]) - np.median(ld[ref]))), js, lev, float(max(top(m_tag).max(), top(m_wrd).max()))]

    return np.array([best[0], best[1], best[2], best[3], fall, best[4], jump] + like + gap + swap, np.float32)


def rule_of_thumb(h: History) -> float:
    """The brief's baseline: the largest jump held by two posts in a row.

    Each post is divided by the usual result as the brief defines it: the median of the latest
    ten posts that were at least 7 days old when it was published.
    """
    v, d = h.views[h.known], h.day[h.known]
    if len(v) < C.USUAL_N + 2:
        return 0.0
    med = np.median(np.lib.stride_tricks.sliding_window_view(v, C.USUAL_N), axis=1)
    k = np.searchsorted(d, d - C.EMBARGO_DAYS, side="right")
    ok = k >= C.USUAL_N
    r = np.where(ok, (v + 1) / (med[np.maximum(k - C.USUAL_N, 0)] + 1), 0.0)
    return float(np.minimum(r[1:], r[:-1]).max())


def prepare(posts, cr, proba: np.ndarray) -> None:
    c = posts.c.to_numpy()
    _P.update(title=posts.title.to_numpy(), tags=posts.tags.to_numpy(), dur=posts.dur.to_numpy(),
              views=posts.views.to_numpy(float), likes=posts.likes.to_numpy(), day=posts.day.to_numpy(), proba=proba,
              start=np.searchsorted(c, np.arange(len(cr) + 1)), category=cr.category.to_numpy())


def history(c: int, until: int, results_until: int | None = None) -> History:
    """A creator's posts before day `until`; results only for posts up to results_until."""
    a, b = _P["start"][c], _P["start"][c + 1]
    day = _P["day"][a:b]
    m = day < until
    rows = np.arange(a, b)[m]
    known = np.ones(m.sum(), bool) if results_until is None else day[m] <= results_until
    return History(day[m], _P["views"][rows], rows, known)


def unrelated(c: int, pool: np.ndarray, rng: np.random.Generator, until: int) -> np.ndarray:
    """Recent posts from a random creator in a different category."""
    cat = _P["category"]
    others = pool[cat[pool] != cat[c]]
    o = history(int(rng.choice(others)), until)
    return o.row


def _train_job(a):
    c, until, seed, pool = a
    rng = np.random.default_rng(seed)
    h = history(c, until)
    if len(h.day) < 30:
        return []
    out = [(measure(h), "clean")]
    for kind in ("burst", "gap", "swap"):
        x = h.damage(kind, rng, unrelated(c, pool, rng, until))
        if x is not None and len(x.day) >= 20:
            out.append((measure(x), kind))
    return out


def pmap(fn, jobs, workers=5, chunk=8):
    with mp.get_context("fork").Pool(workers) as pool:
        return pool.map(fn, jobs, chunksize=chunk)


class Auditor:
    def __init__(self, use_likes: bool = True):
        self.use_likes = use_likes

    def _x(self, X: np.ndarray) -> np.ndarray:
        if not self.use_likes:
            X = X.copy()
            X[:, [COLS.index(c) for c in LIKE_COLS]] = np.nan
        return X

    def fit(self, creators: np.ndarray, until: int, seed: int, rounds: int = 2):
        jobs = [(int(c), until - 91 * r, seed + 7919 * r + int(c), creators) for r in range(rounds) for c in creators]
        rows = [x for part in pmap(_train_job, jobs) for x in part]
        X = self._x(np.stack([r[0] for r in rows]))
        kind = np.array([r[1] for r in rows])
        # in a test draw 40 of 50 are clean and 3, 3 and 4 are damaged
        w = np.select([kind == "clean", kind == "swap"], [40.0, 4.0], 3.0)
        kw = dict(max_iter=200, learning_rate=0.05, max_leaf_nodes=15, min_samples_leaf=25, l2_regularization=5, max_features=0.5)
        self.any = [HistGradientBoostingClassifier(random_state=s, **kw).fit(X, kind != "clean", sample_weight=w) for s in range(3)]
        self.kind = HistGradientBoostingClassifier(random_state=0, **kw).fit(X, kind, sample_weight=w)
        return self

    def risk(self, X: np.ndarray) -> np.ndarray:
        return np.mean([m.predict_proba(self._x(X))[:, 1] for m in self.any], axis=0)

    def reason(self, X: np.ndarray) -> list[dict]:
        P = self.kind.predict_proba(self._x(X))
        return [dict(zip(self.kind.classes_, map(float, p))) for p in P]


def draw(pool: np.ndarray, until: int, seed: int) -> tuple[list[History], np.ndarray, np.ndarray]:
    """One test draw: 50 creators, 10 of them damaged as the brief describes."""
    rng = np.random.default_rng(seed)
    ids = rng.choice(pool, 50, replace=False)
    H = [history(int(c), until) for c in ids]
    kind = np.array(["clean"] * 50, dtype=object)
    order = list(rng.permutation(50))
    for want in KINDS:
        while order:
            i = order.pop()
            x = H[i].damage(want, rng, unrelated(int(ids[i]), pool, rng, until))
            if x is not None and len(x.day) >= 20:
                H[i], kind[i] = x, want
                break
    assert (kind != "clean").sum() == 10
    return H, kind, ids


def _measure_job(h):
    return measure(h), rule_of_thumb(h)


def score_draws(auditor: Auditor, pool: np.ndarray, until: int, seeds: list[int]) -> list[dict]:
    out = []
    draws = [draw(pool, until, s) for s in seeds]
    flat = pmap(_measure_job, [h for H, _, _ in draws for h in H])
    for q, (H, kind, _) in enumerate(draws):
        part = flat[q * 50:(q + 1) * 50]
        r = auditor.risk(np.stack([p[0] for p in part]))
        b = np.array([p[1] for p in part])
        a, z = kind[np.argsort(-r, kind="stable")[:10]], kind[np.argsort(-b, kind="stable")[:10]]
        row = {"seed": seeds[q], "caught": int((a != "clean").sum()), "baseline": int((z != "clean").sum())}
        for t in ("burst", "gap", "swap"):
            row[t], row["baseline_" + t] = int((a == t).sum()), int((z == t).sum())
        out.append(row)
    return out
