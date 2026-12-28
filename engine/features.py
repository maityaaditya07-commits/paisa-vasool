"""What the models are allowed to see, for every post and every plan date.

The one rule that matters: a row dated D may only use
  - results of posts published on or before D - 7 days
  - dates and captions of posts published before D
  - for a real post, its own caption, length and date (known when it goes live)
Follower counts are never used here. tests/test_no_leaks.py checks all of this by
changing the future and confirming that no feature moves.

    python3 engine/features.py
"""
from __future__ import annotations

import math
import multiprocessing as mp
import re
import time
from collections import Counter

import numpy as np
import pandas as pd
from numpy.lib.stride_tricks import sliding_window_view
from scipy.signal import lfilter
from scipy.sparse import csr_matrix

import config as C
from prepare import TEST0, TEST1, TUNE0, dnum

FIRST_ROW_DAY = TUNE0 - 540          # rows used for training start 18 months before tuning
SIM_WINDOW = 200                     # how many earlier posts to compare a caption with
WORD = re.compile(r"[^\W_]+", re.UNICODE)
PART = re.compile(r"(?:part|pt|ep|episode|day|#|vol|chapter)\.?\s*#?(\d{1,4})\b", re.I)
EMOJI = re.compile("[\U0001F300-\U0001FAFF\u2600-\u27BF]")
VCATS = ["Autos & Vehicles", "Comedy", "Education", "Entertainment", "Film & Animation", "Gaming",
         "Howto & Style", "People & Blogs", "Pets & Animals", "Science & Technology", "Sports",
         "Travel & Events"]

HISTORY = ["l1", "l2", "l3", "l4", "l5", "mean3", "mean5", "mean10", "ew4", "ew12", "ew40",
           "med20", "med50", "med100", "q25_20", "q75_20", "max10", "min10", "sd10", "sd30",
           "slope10", "slope20", "usual_log", "n_prior", "since_last", "gap10", "posts7", "posts28",
           "posts90", "age_gap", "like_rate10", "like_rate_shift", "resid20_mad", "heat"]
CAPTION = ["dur", "dur_vs_usual", "chars", "words", "caps", "digits", "q", "bang", "hash", "pipe",
           "emoji", "chars_vs_usual", "sim_max", "sim_mass", "sim_level", "sim_resid", "sim_resid_sharp",
           "near_resid", "sim_recent", "sim_length", "length_level", "sim_spread", "sim_length_mass",
           "tag_level", "tag_max", "sim_mid", "sim_all", "same_week", "same_week_n", "part_no",
           "weekday", "month", "vcat"]
FEATURES = HISTORY + CAPTION


def _roll(a: np.ndarray, w: int, fn) -> np.ndarray:
    """out[k] summarises a[k-w:k], the w values before position k."""
    out = np.full(len(a) + 1, np.nan)
    if len(a) >= w:
        out[w:] = fn(sliding_window_view(a, w))
    return out


def usual_at(views: np.ndarray, n: int = C.USUAL_N) -> np.ndarray:
    """Median of the latest n results before position k, in views."""
    return _roll(views.astype(float), n, lambda s: np.median(s, axis=1))


def _ewma(a: np.ndarray, half: float) -> np.ndarray:
    d = 0.5 ** (1 / half)
    num = lfilter([1.0], [1.0, -d], a)
    den = lfilter([1.0], [1.0, -d], np.ones_like(a))
    return np.concatenate([[np.nan], num / den])


def _slope(w: int):
    x = np.arange(w) - (w - 1) / 2
    x = x / (x ** 2).sum()
    return lambda s: s @ x


def history_block(day, views, likes, at_day, heat) -> tuple[np.ndarray, np.ndarray]:
    """History features for one creator at each date in at_day. Returns (rows, usual)."""
    L = np.log1p(views.astype(float))
    k = np.searchsorted(day, at_day - C.EMBARGO_DAYS, side="right")   # results we may read
    seen = np.searchsorted(day, at_day, side="left")                  # posts we know exist
    u = usual_at(views)[k]
    U = np.log1p(u)

    def lag(i):
        out = np.full(len(k), np.nan)
        ok = k >= i
        out[ok] = L[k[ok] - i]
        return out

    lr = np.log((likes.clip(0) + 1.0) / (views + 10.0))
    lr10, lr50 = _roll(lr, 10, lambda s: s.mean(1)), _roll(lr, 50, lambda s: s.mean(1))
    usual_hist = usual_at(views)
    resid = L - np.log1p(usual_hist[np.searchsorted(day, day - C.EMBARGO_DAYS, side="right")])
    med_day = _roll(day.astype(float), 10, lambda s: np.median(s, axis=1))
    gaps = np.diff(day, prepend=day[:1]).astype(float)

    cols = [lag(i) - U for i in range(1, 6)]
    cols += [_roll(L, 3, lambda s: s.mean(1))[k] - U, _roll(L, 5, lambda s: s.mean(1))[k] - U,
             _roll(L, 10, lambda s: s.mean(1))[k] - U]
    cols += [_ewma(L, h)[k] - U for h in (4, 12, 40)]
    cols += [_roll(L, w, lambda s: np.median(s, axis=1))[k] - U for w in (20, 50, 100)]
    cols += [_roll(L, 20, lambda s: np.quantile(s, 0.25, axis=1))[k] - U,
             _roll(L, 20, lambda s: np.quantile(s, 0.75, axis=1))[k] - U]
    cols += [_roll(L, 10, lambda s: s.max(1))[k] - U, _roll(L, 10, lambda s: s.min(1))[k] - U]
    cols += [_roll(L, 10, lambda s: s.std(1))[k], _roll(L, 30, lambda s: s.std(1))[k]]
    cols += [_roll(L, 10, _slope(10))[k], _roll(L, 20, _slope(20))[k]]
    cols += [U, np.log1p(k)]
    last = np.full(len(k), np.nan)
    last[seen > 0] = at_day[seen > 0] - day[seen[seen > 0] - 1]
    cols += [np.log1p(last), np.log1p(_roll(gaps, 10, lambda s: s.mean(1))[seen])]
    cols += [np.log1p(seen - np.searchsorted(day, at_day - w, side="left")) for w in (7, 28, 90)]
    cols += [np.log1p(at_day - med_day[k])]
    cols += [lr10[k], lr10[k] - lr50[k]]
    cols += [_roll(np.abs(np.nan_to_num(resid)), 20, lambda s: np.median(s, axis=1))[k]]
    cols += [heat]
    return np.column_stack(cols).astype(np.float32), u


# --- Caption features ---------------------------------------------------------
_G: dict = {}


def _tokens(title: str) -> list[str]:
    return [w for w in WORD.findall(title.lower()) if len(w) > 1]


def _count(span):
    a, b = span
    c = Counter()
    mask = _G["idf_mask"]
    for t, ok in zip(_G["title"][a:b], mask[a:b]):
        if ok:
            c.update(set(_tokens(t)))
    return c


def _unit_rows(docs: list[list[str]]) -> csr_matrix:
    """TF-IDF rows of length 1. Word weights come from training weeks only."""
    vocab: dict[str, int] = {}
    ind, ptr, val = [], [0], []
    idf, n_docs = _G["idf"], _G["n_docs"]
    for words in docs:
        v = [(vocab.setdefault(w, len(vocab)), (1 + math.log(c)) * math.log((n_docs + 1) / (idf.get(w, 0) + 1)))
             for w, c in Counter(words).items()]
        norm = math.sqrt(sum(x * x for _, x in v)) or 1.0
        ind += [i for i, _ in v]
        val += [x / norm for _, x in v]
        ptr.append(len(ind))
    return csr_matrix((np.array(val, np.float32), np.array(ind, np.int32), np.array(ptr)),
                      shape=(len(docs), max(len(vocab), 1)))


def caption_block(day, views, titles, tags, dur, vcat, rows, k_rows, u_rows) -> np.ndarray:
    """Caption features for the posts in rows, compared with this creator's earlier posts."""
    L = np.log1p(views.astype(float))
    resid = L - np.log1p(usual_at(views)[np.searchsorted(day, day - C.EMBARGO_DAYS, side="right")])
    resid = np.nan_to_num(resid)

    words = [_tokens(t) for t in titles]
    X = _unit_rows(words)
    T = _unit_rows([w + _tokens(g) for w, g in zip(words, tags)])
    ld = np.log1p(dur.astype(float))

    sim = np.full((len(rows), 17), np.nan, np.float32)
    seen_rows = np.searchsorted(day, day[rows], side="left")     # posts that exist, results known or not
    B = 256
    for a in range(0, len(rows), B):
        rr, kk, uu = rows[a:a + B], k_rows[a:a + B], np.log1p(u_rows[a:a + B])
        # posts too fresh to have a usable result: we may read their captions, never their views
        e0, e1 = int(kk.min()), int(seen_rows[a:a + B].max())
        if e1 > e0:
            q = np.arange(e0, e1)
            fresh_ok = (q[None] >= kk[:, None]) & (q[None] < seen_rows[a:a + B][:, None])
            F = np.where(fresh_ok, (X[rr] @ X[e0:e1].T).toarray(), 0.0)
            sim[a:a + B, 15], sim[a:a + B, 16] = F.max(1), np.log1p((F ** 2).sum(1))
        else:
            sim[a:a + B, 15:17] = 0.0
        lo, hi = max(int(kk.min()) - SIM_WINDOW, 0), int(kk.max())
        if hi <= lo:
            continue
        pos = np.arange(lo, hi)
        allowed = (pos[None] < kk[:, None]) & (pos[None] >= kk[:, None] - SIM_WINDOW)
        S = np.where(allowed, (X[rr] @ X[lo:hi].T).toarray(), 0.0)
        G = np.where(allowed, (T[rr] @ T[lo:hi].T).toarray(), 0.0)
        near_len = np.where(allowed, np.exp(-((ld[rr][:, None] - ld[lo:hi][None]) / 0.45) ** 2 / 2), 0.0)
        fresh = 0.5 ** ((day[rr][:, None] - day[lo:hi][None]) / 60.0)
        # masked like the rest: without this, `sim_all` would read results that are not out yet
        order = np.where(allowed, 0.5 ** ((kk[:, None] - pos[None]) / 25.0), 0.0)
        Lh, Rh = L[lo:hi], resid[lo:hi]

        def level(w, v, floor=1e-6):
            m = w.sum(1)
            with np.errstate(invalid="ignore", divide="ignore"):
                return np.where(m > floor, (w @ v) / m, np.nan), m

        w2, w8 = S ** 2, S ** 8
        best = S.max(1)
        lvl, m2 = level(w2, Lh)
        both = w2 * near_len * np.sqrt(fresh)
        lvl_both, m_both = level(both + 1e-3 * near_len * order, Lh)
        with np.errstate(invalid="ignore"):
            var = level(both + 1e-3 * near_len * order, Lh ** 2)[0] - lvl_both ** 2
        out = [best, np.log1p(m2), lvl - uu, level(w2, Rh)[0], level(w8, Rh, 1e-9)[0],
               np.where(best > 0.05, Rh[S.argmax(1)], np.nan),
               level(S ** 3 * fresh, Lh)[0] - uu, lvl_both - uu, level(near_len * order, Lh)[0] - uu,
               np.sqrt(np.clip(var, 0, None)), np.log1p(m_both), level(G ** 3, Lh)[0] - uu, G.max(1)]
        # the middle result among the closest matches, which one viral hit cannot drag upwards
        w = both + 1e-3 * near_len * order
        o = np.argsort(Lh, kind="stable")
        cw = np.cumsum(w[:, o], axis=1)
        mid = np.where(cw[:, -1] > 1e-9, Lh[o][np.minimum((cw < cw[:, -1:] / 2).sum(1), len(o) - 1)], np.nan)
        blend = level(S ** 2 * (0.15 + near_len) * np.sqrt(fresh) + 0.02 * order, Lh)[0]
        sim[a:a + B, :15] = np.column_stack(out + [mid - uu, blend - uu])

    chars = np.array([len(t) for t in titles], float)
    med_ld = _roll(ld, 20, lambda s: np.median(s, axis=1))
    med_ch = _roll(chars, 20, lambda s: np.median(s, axis=1))
    shown = [titles[i] for i in rows]
    flat = np.array([[len(WORD.findall(t)), sum(c.isupper() for c in t) / max(len(t), 1),
                      sum(c.isdigit() for c in t), "?" in t, t.count("!"), t.count("#"),
                      "|" in t, bool(EMOJI.search(t))] for t in shown], np.float32).reshape(len(rows), 8)
    # 1970-01-01 was a Thursday
    dt = pd.to_datetime(day[rows], unit="D")
    part = np.array([math.log1p(int(m.group(1))) if (m := PART.search(t)) else np.nan for t in shown], np.float32)
    out = np.column_stack([
        ld[rows], ld[rows] - med_ld[k_rows], chars[rows], flat, chars[rows] - med_ch[k_rows], sim, part,
        (day[rows] + 3) % 7, dt.month, vcat[rows]])
    return out.astype(np.float32)


SHORT = ["s1", "s2", "s3", "s_mean", "s_sd", "s_usual", "t1", "t2", "t3", "g1", "g2", "g3", "d1", "d2", "d3",
         "lvl_words", "lvl_len", "age1", "age2", "age3", "lr1", "lr2", "lr3", "dur", "chars", "words", "caps",
         "digits", "weekday", "month", "vcat"]


def short_block(day, views, likes, titles, tags, dur, vcat, rows, k) -> tuple[np.ndarray, np.ndarray]:
    """The same task with almost no history: only the latest three usable posts are visible."""
    L = np.log1p(views.astype(float))
    words = [_tokens(t) for t in titles]
    X = _unit_rows(words)
    T = _unit_rows([w + _tokens(g) for w, g in zip(words, tags)])
    ld = np.log1p(dur.astype(float))
    lr = np.log((likes.clip(0) + 1.0) / (views + 10.0))
    P = np.column_stack([k - 1, k - 2, k - 3])
    l3 = L[P]
    base = np.log1p(np.median(views[P].astype(float), axis=1))
    dot = lambda M: np.column_stack([np.asarray(M[rows].multiply(M[P[:, i]]).sum(1)).ravel() for i in range(3)])
    sw, st = dot(X), dot(T)
    dl = np.abs(ld[rows][:, None] - ld[P])
    pull = lambda w: ((w + 0.05) * l3).sum(1) / (w + 0.05).sum(1) - base
    ti = [titles[i] for i in rows]
    flat = np.array([[len(t), len(WORD.findall(t)), sum(c.isupper() for c in t) / max(len(t), 1),
                      sum(c.isdigit() for c in t)] for t in ti], np.float32).reshape(len(rows), 4)
    dt = pd.to_datetime(day[rows], unit="D")
    out = np.column_stack([l3 - base[:, None], l3.mean(1) - base, l3.std(1), base, sw, st, dl,
                           pull(sw), pull(np.exp(-(dl / 0.45) ** 2 / 2)), np.log1p(day[rows][:, None] - day[P]),
                           lr[P], ld[rows], flat, (day[rows] + 3) % 7, dt.month, vcat[rows]])
    return out.astype(np.float32), base


def _one(c: int):
    a, b = _G["start"][c], _G["start"][c + 1]
    day, views, likes = _G["day"][a:b], _G["views"][a:b], _G["likes"][a:b]
    rows = np.flatnonzero(day >= FIRST_ROW_DAY)
    k = np.searchsorted(day, day[rows] - C.EMBARGO_DAYS, side="right")
    rows, k = rows[k >= C.USUAL_N], k[k >= C.USUAL_N]
    if not len(rows):
        return None
    vcat = _G["vcat"][a:b]
    heat = _G["heat"][vcat[rows].astype(int), day[rows] - _G["heat0"]]
    H, u = history_block(day, views, likes, day[rows], heat)
    cap = caption_block(day, views, _G["title"][a:b], _G["tags"][a:b], _G["dur"][a:b], vcat, rows, k, u)
    y = np.log((views[rows] + 1) / (u + 1)).astype(np.float32)
    S, base = short_block(day, views, likes, _G["title"][a:b], _G["tags"][a:b], _G["dur"][a:b], vcat, rows, k)
    return a + rows, np.hstack([H, cap]), u, y, S, base


def heat_table(posts: pd.DataFrame, use: np.ndarray, day0: int) -> np.ndarray:
    """Average recent result vs usual by category, from posts already 7+ days old.

    heat[cat, d] covers posts published in [d-35, d-7]. Unseen creators never feed it.
    """
    n_days = TEST1 + 60 - day0
    num, den = np.zeros((len(VCATS) + 1, n_days)), np.zeros((len(VCATS) + 1, n_days))
    r = posts.resid.to_numpy()
    ok = use & np.isfinite(r) & (posts.day.to_numpy() >= day0)
    np.add.at(num, (posts.vc.to_numpy()[ok], posts.day.to_numpy()[ok] - day0), np.clip(r[ok], -3, 3))
    np.add.at(den, (posts.vc.to_numpy()[ok], posts.day.to_numpy()[ok] - day0), 1)
    cn, cd = np.cumsum(num, 1), np.cumsum(den, 1)
    out = np.zeros_like(num, dtype=np.float32)
    for d in range(n_days):
        hi, lo = d - C.EMBARGO_DAYS, d - C.EMBARGO_DAYS - 28
        if hi >= 0:
            n = cd[:, hi] - (cd[:, lo] if lo >= 0 else 0)
            s = cn[:, hi] - (cn[:, lo] if lo >= 0 else 0)
            out[:, d] = s / (n + 50)
    return out


def load():
    posts = pd.read_parquet(C.WORK / "posts.parquet")
    cr = pd.read_parquet(C.WORK / "creators.parquet")
    code = {v: i for i, v in enumerate(VCATS)}
    posts["vc"] = posts.vcat.map(code).fillna(len(VCATS)).astype(np.int8)
    return posts, cr


def build(posts: pd.DataFrame, cr: pd.DataFrame, workers: int = 5) -> tuple[pd.DataFrame, pd.DataFrame]:
    """All feature rows for the given posts. posts must be sorted by creator, then day."""
    start = np.searchsorted(posts.c.to_numpy(), np.arange(len(cr) + 1))
    day, views = posts.day.to_numpy().astype(np.int64), posts.views.to_numpy()
    resid = np.full(len(posts), np.nan)
    for c in range(len(cr)):
        a, b = start[c], start[c + 1]
        k = np.searchsorted(day[a:b], day[a:b] - C.EMBARGO_DAYS, side="right")
        resid[a:b] = np.log1p(views[a:b]) - np.log1p(usual_at(views[a:b])[k])
    posts = posts.assign(resid=resid)
    seen = ~cr.unseen.to_numpy()[posts.c.to_numpy()]
    day0 = FIRST_ROW_DAY - 60
    _G.update(start=start, day=day, views=views, likes=posts.likes.to_numpy(), dur=posts.dur.to_numpy(),
              vcat=posts.vc.to_numpy(), title=posts.title.tolist(),
              tags=posts.tags.tolist(), heat=heat_table(posts, seen, day0), heat0=day0,
              idf_mask=seen & (day < TUNE0) & (day >= FIRST_ROW_DAY))

    ctx = mp.get_context("fork")
    edges = np.linspace(0, len(posts), 21).astype(int)
    with ctx.Pool(workers) as pool:
        idf = Counter()
        for part in pool.imap_unordered(_count, list(zip(edges[:-1], edges[1:]))):
            idf.update(part)
    _G["idf"] = {w: n for w, n in idf.items() if n > 1}
    _G["n_docs"] = int(_G["idf_mask"].sum())
    order = np.argsort(-(start[1:] - start[:-1]))  # longest histories first keeps workers busy
    with ctx.Pool(workers) as pool:
        parts = [p for p in pool.imap_unordered(_one, order.tolist(), chunksize=4) if p]
    row = np.concatenate([p[0] for p in parts])
    o = np.argsort(row)
    X = np.concatenate([p[1] for p in parts])[o]
    df = pd.DataFrame(X, columns=FEATURES)
    df.insert(0, "y", np.concatenate([p[3] for p in parts])[o])
    df.insert(0, "usual", np.concatenate([p[2] for p in parts])[o])
    row = row[o]
    df.insert(0, "day", day[row])
    df.insert(0, "c", posts.c.to_numpy()[row])
    df.insert(0, "row", row)
    short = pd.DataFrame(np.concatenate([p[4] for p in parts])[o], columns=SHORT)
    short.insert(0, "base", np.concatenate([p[5] for p in parts])[o])
    return df, short


def main() -> None:
    t0 = time.time()
    posts, cr = load()
    df, short = build(posts, cr)
    df.to_parquet(C.WORK / "features.parquet")
    short.to_parquet(C.WORK / "features_short.parquet")
    w = np.select([df.day < TUNE0, df.day < TEST0], ["train", "tune"], "test")
    print(pd.Series(w).value_counts().to_dict(), df.shape, f"{time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()
