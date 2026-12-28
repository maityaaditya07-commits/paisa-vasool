"""Controlled tampering, wider than the brief's three kinds. All of it is synthetic: we altered records ourselves.
Finding these says how the detector behaves, not how common real fraud is or whether it would be caught."""
from common import *
import numpy as np, auditor as A, config as C
class Hist(A.History):
    __slots__ = ("likes",)
    def __init__(s, day, views, row, known=None, likes=None): super().__init__(day, views, row, known); s.likes = np.asarray(A._P["likes"].base[s.row] if likes is None else likes, float)
class Likes:                                                     # lets one altered history carry its own like counts
    def __init__(s, base): s.base, s.now = base, None
    def __getitem__(s, i): return s.base[i] if s.now is None else s.now
def ready(posts, cr, proba): A.prepare(posts, cr, proba); A._P["likes"] = Likes(A._P["likes"])
def base(c, until, results_until=None): h = A.history(c, until, results_until); return Hist(h.day, h.views, h.row, h.known)
def _window(d, days, rng, least=2):
    s = [a for a in np.unique(d) if ((d >= a) & (d < a + days)).sum() >= least]; return None if not s else (lambda a: (d >= a) & (d < a + days))(rng.choice(s))
def spike(x, days=14, likes=1.0):
    def f(h, rng, donor):
        w = _window(h.day, days, rng); 
        if w is None: return None
        v, l = h.views.copy(), h.likes.copy(); v[w] = np.round(v[w] * x); l[w] = np.where(l[w] > 0, np.round(l[w] * likes), l[w]); return Hist(h.day, v, h.row, h.known, l)
    return f
def slow_views(h, rng, donor):                                   # views bought steadily for the last third: no spike, but likes do not follow
    n = len(h.day); k = np.arange(n) >= n - n // 3; v = h.views.copy(); v[k] = np.round(v[k] * 3); return Hist(h.day, v, h.row, h.known, h.likes)
def lost_likes(h, rng, donor):                                   # like rate collapses for 20 posts in a row while views stay normal
    n = len(h.day)
    if n < 45: return None
    a = rng.integers(0, n - 20); l = h.likes.copy(); l[a:a + 20] = np.where(l[a:a + 20] > 0, np.round(l[a:a + 20] * .15), l[a:a + 20]); return Hist(h.day, h.views, h.row, h.known, l)
def deleted(share):
    def f(h, rng, donor):
        d = h.day; span = d[-1] - d[0]; a = d[0] + rng.uniform(0, 1 - share) * span; k = ~((d >= a) & (d < a + share * span)); return None if k.all() or k.sum() < 20 else Hist(d[k], h.views[k], h.row[k], h.known[k], h.likes[k])
    return f
def bulk(h, rng, donor):                                         # a quarter of the posts shown as published in one week
    n = len(h.day); m = n // 4
    if m < 10: return None
    a = rng.integers(0, n - m); d = h.day.copy(); d[a:a + m] = np.sort(rng.integers(d[a], d[a] + 7, m)); o = np.argsort(d, kind="stable"); return Hist(d[o], h.views[o], h.row[o], h.known[o], h.likes[o])
def flat(h, rng, donor):                                         # 20 posts in a row with almost the same count, as a simple bot would leave
    n = len(h.day)
    if n < 45: return None
    a = rng.integers(0, n - 20); v = h.views.copy(); v[a:a + 20] = np.round(np.median(v) * rng.uniform(.97, 1.03, 20)); return Hist(h.day, v, h.row, h.known, h.likes)
def repeated(h, rng, donor):                                     # ten posts carry the exact counts of ten others
    n = len(h.day)
    if n < 45: return None
    a = rng.integers(0, n - 24); b = rng.integers(a + 10, n - 10); v, l = h.views.copy(), h.likes.copy(); v[b:b + 10], l[b:b + 10] = v[a:a + 10], l[a:a + 10]; return Hist(h.day, v, h.row, h.known, l)
def swap(h, rng, donor):
    if len(donor) < 5: return None
    r, v = h.row.copy(), h.views.copy(); r[-5:] = donor[-5:]; v[-5:] = A._P["views"][donor[-5:]]; l = h.likes.copy(); l[-5:] = A._P["likes"].base[donor[-5:]]; return Hist(h.day, v, r, h.known, l)
KIND = {  # name: (family, the change, used to train the wider detector)
    "views x5 for two weeks (the brief's burst)": ("spike", spike(5), 1), "views x2 for two weeks": ("spike", spike(2), 1), "views x3 for two weeks": ("spike", spike(3), 1), "views x10 for two weeks": ("spike", spike(10), 0),
    "views x5 for one day or two": ("spike", spike(5, 2, 1.0), 0), "views x5 for four weeks": ("spike", spike(5, 28), 0), "views and likes x5 for two weeks": ("spike", spike(5, 14, 5.0), 1),
    "views x3 for the whole last third": ("view to like", slow_views, 1), "likes fall 85% for 20 posts": ("view to like", lost_likes, 1),
    "a third of the history deleted (the brief's gap)": ("posting pattern", deleted(1 / 3), 1), "a fifth of the history deleted": ("posting pattern", deleted(.2), 1), "a tenth of the history deleted": ("posting pattern", deleted(.1), 0), "a quarter of the posts in one week": ("posting pattern", bulk, 1),
    "20 posts with nearly the same count": ("distribution", flat, 1), "ten counts copied from ten other posts": ("repeated records", repeated, 1), "last five posts from someone else (the brief's swap)": ("content", swap, 1)}
EXTRA = ["same_count_share", "copied_run", "flattest", "rate_step", "rate_low_run", "views_step", "crowded_week", "crowded_ratio"]
def extra(h):
    """Eight more measurements, for the kinds of tampering the locked Auditor was never shown. None looks at the digits of a count."""
    k = h.known; v, l, d = h.views[k], h.likes[k], h.day[k]; n = len(v)
    if n < 25: return np.full(len(EXTRA), np.nan, np.float32)
    L = np.log1p(v); big = v >= 100; _, inv, cnt = np.unique(v, return_inverse=True, return_counts=True); dup = big & (cnt[inv] > 1); same = float(dup.mean())
    runs = {}; best = 0                                          # longest stretch of counts that appears twice
    for i in range(n - 2): 
        if v[i] >= 100: runs.setdefault((v[i], v[i + 1], v[i + 2]), []).append(i)
    for q in runs.values():
        for a, b in zip(q, q[1:]):
            m = 3
            while b + m < n and a + m < b and v[a + m] == v[b + m]: m += 1
            best = max(best, m)
    sw = np.lib.stride_tricks.sliding_window_view(np.diff(L), 11); sd = np.median(np.abs(sw), 1); flattest = float(np.log((sd.min() + .02) / (np.median(sd) + .02)))
    ok = (l >= 0).mean() > .7 and np.median(l) >= 3; step = low = np.nan
    r = np.log(l.clip(0) + 1) - np.log(v + 1); w = 15; m = lambda z: np.median(np.lib.stride_tricks.sliding_window_view(z, w), 1)
    ml = m(L); vs = float(np.max(ml[w:] - ml[:-w])) if len(ml) > w else 0.0
    if ok: mr = m(r); s = 1.4826 * np.median(np.abs(r - np.median(r))) + .1; step = float(np.max(np.abs(mr[w:] - mr[:-w])) / s) if len(mr) > w else 0.0; low = float((np.median(r) - mr.min()) / s)
    e = np.searchsorted(h.day, h.day + 7, side="left") - np.arange(len(h.day)); return np.array([same, best, flattest, step, low, vs, np.log(e.max()), np.log(e.max() / (np.median(e) + 1))], np.float32)
def look(h):
    A._P["likes"].now = h.likes[h.known]
    try: return np.concatenate([A.measure(h), extra(h)])
    finally: A._P["likes"].now = None
