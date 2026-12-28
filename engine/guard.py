"""Number guard: a language model may only repeat figures it was given.

Every figure in a sentence is looked up in the evidence. Rounding is allowed (15.2 can be
quoted as 15), arithmetic is not: a difference or a percentage the model worked out itself
is reported, because the brief wants every number to come from the models, data or planner.
"""
from __future__ import annotations

import json
import re

NUM = re.compile(r"(?<![A-Za-z\d-])\d[\d,]*(?:\.\d+)?(?:\s?(?:million|lakh|k|m)\b)?", re.I)
UNIT = {"million": 1e6, "m": 1e6, "k": 1e3, "lakh": 1e5}


def figures(text: str) -> list[tuple[str, float]]:
    out = []
    for t in NUM.findall(text):
        m = re.match(r"([\d,]*\.?\d+|[\d,]+)\s?([A-Za-z]+)?", t)
        raw = m.group(1).replace(",", "")
        if raw:
            out.append((t.strip().rstrip(","), float(raw) * UNIT.get((m.group(2) or "").lower(), 1)))
    return out


def allowed(evidence) -> set[float]:
    text = evidence if isinstance(evidence, str) else json.dumps(evidence, ensure_ascii=False)
    have = {v for _, v in figures(re.sub(r"[A-Z]{2}-\d{4}", " ", text))}
    return have | {round(v * 100, 6) for v in have if v <= 1}      # a risk of 0.76 may be quoted as 76%


def invented(sentence: str, evidence) -> list[str]:
    """Figures in the sentence that the evidence does not contain."""
    have = allowed(evidence)
    bad = []
    for t, v in figures(re.sub(r"[A-Z]{2}-\d{4}", " ", sentence)):
        dec = len(t.split(".")[1].split()[0]) if "." in t else 0
        big = bool(re.search(r"million|lakh|\dk|\dm|\s[km]\b", t, re.I))
        ok = any(abs(v - h) < 1e-9 or round(h, dec) == v or (big and h and abs(v - h) / h < 0.06) for h in have)
        if not ok:
            bad.append(t)
    return bad
