"""Who fits a brief? One fixed rule, used for every plan and every baseline.

A creator fits when, over their latest 20 posts before the plan date,
  - the content classifier puts at least 60% of their posting in the brief's categories
  - at most 10% of posts mention something on the brief's avoid list
  - they published at least three posts in the previous 28 days (checked in planview)
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

import numpy as np
import pandas as pd

import config as C
from content import AVOID
from features import VCATS

FIT_MIN, AVOID_MAX, LAST = 0.60, 0.10, 20


@dataclass
class Brief:
    name: str
    goal: str
    audience: str
    categories: list[str]
    avoid: list[str] = field(default_factory=list)
    budget: int = C.BUDGET


HEADSET = Brief("Budget gaming headset", "Launch awareness", "Students; gaming, technology reviews",
                ["Gaming", "Science & Technology"], ["violent or adult content"])


def _pattern(words: list[str]) -> re.Pattern:
    return re.compile(r"(?<!\w)(" + "|".join(re.escape(w) for w in sorted(words, key=len, reverse=True)) + r")(?!\w)", re.I)


class Fit:
    def __init__(self, posts: pd.DataFrame, n_creators: int, proba: np.ndarray, avoid: list[str]):
        self.day = posts.day.to_numpy()
        self.start = np.searchsorted(posts.c.to_numpy(), np.arange(n_creators + 1))
        self.cum = np.vstack([np.zeros(proba.shape[1]), np.cumsum(proba, axis=0, dtype=np.float64)])
        words = [w for a in avoid for w in AVOID[a]]
        flag = np.zeros(len(posts), bool)
        if words:
            pat = _pattern(words)
            flag = (posts.title.str.contains(pat, regex=True) | posts.tags.str.contains(pat, regex=True)).to_numpy()
        self.flag = np.concatenate([[0], np.cumsum(flag)])

    def look(self, c: int, D: int) -> tuple[np.ndarray, float]:
        """Category mix and avoid share over the latest posts before D."""
        a = self.start[c]
        i = a + np.searchsorted(self.day[a:self.start[c + 1]], D, side="left")
        lo = max(a, i - LAST)
        n = max(i - lo, 1)
        return (self.cum[i] - self.cum[lo]) / n, float(self.flag[i] - self.flag[lo]) / n

    def fits(self, creators: np.ndarray, D: int, brief: Brief) -> np.ndarray:
        cols = [VCATS.index(x) for x in brief.categories]
        out = []
        for c in creators:
            mix, bad = self.look(c, D)
            out.append(mix[cols].sum() >= FIT_MIN and bad <= AVOID_MAX)
        return np.array(out, bool)
