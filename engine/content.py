"""Content classifier: what is a post about, judged only from its caption and tags?

Trained by us on YouTube's own category labels, using training weeks and leaving out the
unseen creators. Two jobs: deciding who fits a brief, and helping the Auditor notice when a
creator's recent posts stop looking like their own.
"""
from __future__ import annotations

import multiprocessing as mp

import numpy as np
from sklearn.feature_extraction.text import HashingVectorizer
from sklearn.linear_model import SGDClassifier

from features import VCATS

_V = HashingVectorizer(n_features=2 ** 18, ngram_range=(1, 2), token_pattern=r"(?u)[^\W_]+",
                       alternate_sign=False, norm="l2", binary=True, dtype=np.float32)
_G: dict = {}

# Words that suggest violent or adult content, for the "avoid" part of the gaming brief.
# Everyday game words (battle, kill, shooter) are not here: they describe a genre, not gore.
AVOID = {
    "violent or adult content": [
        "gore", "gory", "blood", "bloody", "brutal", "murder", "murders", "torture", "execution", "decapitated",
        "suicide", "rape", "nude", "nudes", "naked", "sexy", "sex", "porn", "nsfw", "18+", "uncensored", "strip",
        "stripper", "boobs", "ass", "bitch", "fuck", "fucking", "drugs", "weed", "drunk", "massacre", "slaughter"],
    "medical claims": [
        "cure", "cures", "cured", "heal", "heals", "miracle", "treatment", "remedy", "remedies", "eczema", "psoriasis",
        "cancer", "doctor", "medicine", "detox"],
    "extreme dieting": [
        "lose weight fast", "crash diet", "starvation", "water fast", "10 kg", "flat belly", "appetite", "diet pills",
        "keto", "fasting", "detox", "skinny", "extreme weight loss"],
}


def _text(a: int, b: int) -> list[str]:
    return [t + " , " + g for t, g in zip(_G["title"][a:b], _G["tags"][a:b])]


def _score(span):
    """Class probabilities for a run of posts (one-vs-rest scores, normalised)."""
    z = _V.transform(_text(*span)) @ _G["coef"].T + _G["bias"]
    p = 1 / (1 + np.exp(-z))
    return (p / p.sum(1, keepdims=True)).astype(np.float32)


class ContentModel:
    """Linear classifier over caption and tag words, 12 categories."""

    def fit(self, titles, tags, y):
        text = [t + " , " + g for t, g in zip(titles, tags)]
        m = SGDClassifier(loss="log_loss", alpha=2e-6, max_iter=10, tol=None, average=True, random_state=0)
        m.fit(_V.transform(text), y)
        k = len(VCATS)
        self.coef = np.zeros((k, _V.n_features), np.float32)
        self.bias = np.full(k, -20.0, np.float32)
        self.coef[m.classes_.astype(int)] = m.coef_
        self.bias[m.classes_.astype(int)] = m.intercept_
        return self

    def proba(self, title, tags, workers: int = 4) -> np.ndarray:
        _G.update(title=title, tags=tags, coef=self.coef, bias=self.bias)
        e = np.linspace(0, len(title), 4 * workers + 1).astype(int)
        with mp.get_context("fork").Pool(workers) as pool:
            return np.vstack(pool.map(_score, list(zip(e[:-1], e[1:]))))
