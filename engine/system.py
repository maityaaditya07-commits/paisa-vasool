"""Train and load everything except Influencer Intel's post model (that is intel.py).

    python3 engine/system.py content      caption classifier, then scores every post
    python3 engine/system.py topics       the fixed topic list
    python3 engine/system.py trend        Trend Scout
    python3 engine/system.py auditor      Campaign Auditor
    python3 engine/system.py plan         Influencer Intel's plan-date view

content and topics come first; the other three can then run side by side.
"""
from __future__ import annotations

import json
import pickle
import sys
import time

import numpy as np
import pandas as pd

import auditor as A
import config as C
import plantest
import topics as topic_mod
import trend as T
from brief import HEADSET, Fit
from content import ContentModel
from features import VCATS, load
from planner import Limits
from planview import Panel, PlanIntel
from prepare import TEST0, TEST1, TUNE0


def save(obj, name: str) -> None:
    C.MODELS.mkdir(exist_ok=True)
    pickle.dump(obj, open(C.MODELS / f"{name}.pkl", "wb"))


def get(name: str):
    return pickle.load(open(C.MODELS / f"{name}.pkl", "rb"))


def pools(cr: pd.DataFrame) -> tuple[np.ndarray, np.ndarray]:
    """Creators the Auditor learns from, and creators kept back for its test draws."""
    seen = np.flatnonzero(~cr.unseen.to_numpy())
    p = np.random.default_rng(C.SEED + 1).permutation(seen)
    q = len(p) // 4
    return np.sort(p[q:]), np.sort(np.concatenate([p[:q], np.flatnonzero(cr.unseen.to_numpy())]))


def truncated(end: int):
    """Posts published before `end` only. Tuning runs never even load the test weeks."""
    posts, cr = load()
    keep = posts.day.to_numpy() < end
    proba = np.load(C.WORK / "proba.npy")[keep]
    pairs = T.topic_pairs(posts, T.load_topics())
    new = np.cumsum(keep) - 1
    m = keep[pairs[0]]
    pairs = np.array([new[pairs[0][m]], pairs[1][m]])
    return posts[keep].reset_index(drop=True), cr, proba, pairs


def train_content() -> None:
    posts, cr = load()
    d, vc = posts.day.to_numpy(), posts.vc.to_numpy()
    seen = ~cr.unseen.to_numpy()[posts.c]
    i = np.flatnonzero((d < TUNE0) & (d >= TUNE0 - 730) & seen & (vc < len(VCATS)))
    i = np.random.default_rng(1).choice(i, 160_000, replace=False)
    ti, tg = posts.title.to_numpy(), posts.tags.to_numpy()
    m = ContentModel().fit(ti[i], tg[i], vc[i])
    save(m, "content")
    np.save(C.WORK / "proba.npy", m.proba(ti, tg))


def train_trend() -> None:
    posts, cr, _, pairs = truncated(TUNE0)
    k = T.Counts(posts, cr.unseen.to_numpy(), T.load_topics(), pairs, end=TUNE0)
    save(T.TrendScout().fit(k, last=TUNE0, weeks=104), "trend")


def train_auditor() -> None:
    posts, cr, proba, _ = truncated(TUNE0)
    A.prepare(posts, cr, proba)
    build, _ = pools(cr)
    save(A.Auditor(use_likes=True).fit(build, TUNE0, seed=11, rounds=2), "auditor")
    save(A.Auditor(use_likes=False).fit(build, TUNE0, seed=11, rounds=1), "auditor_views_only")


def train_plan() -> None:
    posts, cr, _, _ = truncated(TEST0)
    t = Panel(posts, cr).table([TUNE0 + 7 * w for w in range(-78, 5)])
    seen = ~cr.unseen.to_numpy()[t["c"]]
    m = PlanIntel().fit(t, np.flatnonzero(seen & (t["D"] + C.HORIZON_DAYS <= TUNE0)))
    save(m.calibrate(t, np.flatnonzero(seen & (t["D"] >= TUNE0) & (t["D"] + C.HORIZON_DAYS <= TEST0 - C.EMBARGO_DAYS + 1))), "plan")


def base_range() -> tuple[float, float]:
    """The brief's baseline range: 10th to 90th percentile of the training values."""
    from intel import load_rows
    m = load_rows(("c", "day", "y"))
    return tuple(np.quantile(m.y[(m.day < TUNE0) & ~m.unseen], [0.1, 0.9]))


def context(end: int) -> dict:
    """Everything a plan needs, with no post from `end` onwards in memory."""
    posts, cr, proba, pairs = truncated(end)
    A.prepare(posts, cr, proba)
    counts = T.Counts(posts, cr.unseen.to_numpy(), T.load_topics(), pairs, end=end)
    scout = get("trend")

    def forecast(D: int) -> np.ndarray:
        g = np.log(scout.forecast(counts, D).growth.to_numpy())
        return g - np.nanmedian(g)

    return {"practice": end <= TEST0, "posts": posts, "cr": cr, "panel": Panel(posts, cr), "brief": HEADSET, "counts": counts, "scout": scout,
            "fit": Fit(posts, len(cr), proba, HEADSET.avoid), "exposure": T.Exposure(posts, len(cr), pairs),
            "forecast": forecast, "planintel": get("plan"), "auditor": get("auditor"), "base_range": base_range(),
            "price": cr.price.to_numpy(), "followers": cr.followers.to_numpy(), "limits": Limits(),
            "pool": np.flatnonzero(~cr.unseen.to_numpy())}


if __name__ == "__main__":
    t0 = time.time()
    {"content": train_content, "topics": topic_mod.main, "trend": train_trend,
     "auditor": train_auditor, "plan": train_plan}[sys.argv[1]]()
    print(sys.argv[1], f"{time.time() - t0:.0f}s")
