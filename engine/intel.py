"""Influencer Intel: how will this creator's next post do, compared with their usual?

Gradient-boosted trees trained by us from scratch on training weeks only.
  middle  three models of the median, averaged
  range   models of the 10th and 90th percentile, then widened or narrowed on tuning
          weeks until 80% of results fall inside
  short   the same task when only the latest three earlier posts are visible

Training is split into parts that can run side by side:
    python3 engine/intel.py mid0 | mid1 | mid2 | lo | hi | short
    python3 engine/intel.py join
"""
from __future__ import annotations

import json
import pickle
import sys
import time

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor as HGB

import config as C
from features import FEATURES, SHORT
from prepare import TEST0, TUNE0

KW = dict(max_iter=500, learning_rate=0.05, max_leaf_nodes=63, min_samples_leaf=200, l2_regularization=5, max_features=0.4)
PARTS = ["mid0", "mid1", "mid2", "lo", "hi", "short"]


def load_rows(cols=("row", "c", "day", "y", "usual")):
    df = pd.read_parquet(C.WORK / "features.parquet", columns=list(cols))
    unseen = pd.read_parquet(C.WORK / "creators.parquet", columns=["unseen"]).unseen.to_numpy()
    df["unseen"] = unseen[df.c]
    return df


def train_part(part: str) -> None:
    t = time.time()
    meta = load_rows()
    use = np.flatnonzero((meta.day < TUNE0) & ~meta.unseen)
    y = meta.y.to_numpy()
    if part == "short":
        X = pd.read_parquet(C.WORK / "features_short.parquet")
        y = y + np.log1p(meta.usual.to_numpy()) - X.base.to_numpy()      # result against the median of three
        m = HGB(loss="absolute_error", random_state=C.SEED, **KW).fit(X[SHORT].to_numpy(np.float32)[use], y[use])
    else:
        X = pd.read_parquet(C.WORK / "features.parquet", columns=FEATURES).to_numpy(np.float32)[use]
        kw = {"lo": dict(loss="quantile", quantile=0.10), "hi": dict(loss="quantile", quantile=0.90)}.get(part, dict(loss="absolute_error"))
        m = HGB(random_state=C.SEED + (int(part[-1]) if part[-1].isdigit() else 0), **kw, **KW).fit(X, y[use])
    C.MODELS.mkdir(exist_ok=True)
    pickle.dump(m, open(C.MODELS / f"intel_{part}.pkl", "wb"))
    print(part, len(use), "rows", f"{time.time() - t:.0f}s", flush=True)


class Intel:
    """The trained models plus the two small corrections learned on tuning weeks."""

    def __init__(self):
        self.m = {p: pickle.load(open(C.MODELS / f"intel_{p}.pkl", "rb")) for p in PARTS}
        f = C.MODELS / "intel_tuning.json"
        self.t = json.loads(f.read_text()) if f.exists() else {"offset": 0.0, "widen": 0.0, "short_offset": 0.0}

    def predict(self, X: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        mid = np.mean([self.m[f"mid{i}"].predict(X) for i in range(3)], axis=0) + self.t["offset"]
        lo, hi = self.m["lo"].predict(X) - self.t["widen"], self.m["hi"].predict(X) + self.t["widen"]
        return mid, np.minimum(lo, mid), np.maximum(hi, mid)

    def predict_short(self, X: np.ndarray, base: np.ndarray, usual: np.ndarray) -> np.ndarray:
        """Put the three-post prediction on the same scale as the main target."""
        return self.m["short"].predict(X) + self.t["short_offset"] + base - np.log1p(usual)


def join() -> None:
    """Learn the offset and the range width from tuning weeks (seen creators only)."""
    meta = load_rows()
    # results from the last week before the test were not yet a week old on its first day
    i = np.flatnonzero((meta.day >= TUNE0) & (meta.day <= TEST0 - C.EMBARGO_DAYS) & ~meta.unseen)
    X = pd.read_parquet(C.WORK / "features.parquet", columns=FEATURES).to_numpy(np.float32)[i]
    S = pd.read_parquet(C.WORK / "features_short.parquet").iloc[i]
    y, usual = meta.y.to_numpy()[i], meta.usual.to_numpy()[i]
    (C.MODELS / "intel_tuning.json").unlink(missing_ok=True)
    m = Intel()
    mid, lo, hi = m.predict(X)
    short = m.predict_short(S[SHORT].to_numpy(np.float32), S.base.to_numpy(), usual)
    t = {"offset": float(np.median(y - mid)), "short_offset": float(np.median(y - short)),
         "widen": float(np.quantile(np.maximum(lo - y, y - hi), 0.80))}
    (C.MODELS / "intel_tuning.json").write_text(json.dumps(t, indent=1))
    print(t)


if __name__ == "__main__":
    join() if sys.argv[1] == "join" else train_part(sys.argv[1])
