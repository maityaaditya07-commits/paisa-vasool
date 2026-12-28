"""The spending-plan test: build a plan on each date from earlier information only, then
add up what the bought posts went on to earn.

Two rounds, because the brief asks a separate question of the Auditor:
  clean    the data as it is
  planted  20% of eligible creators are damaged first; money given to them earns zero

Each round runs in two steps so the language model can settle doubts in between and
nobody, human or model, sees an outcome before the plans are fixed:
  1. propose()  predictions, provisional plans and a list of doubtful creators
  2. settle()   applies the recorded decisions, finalises every plan, then scores them
"""
from __future__ import annotations

import numpy as np

import auditor as A
import config as C
from planner import Limits, check, most_followed, solve, worth

CAUTION = 0.25          # how far worth is pulled from the expected towards the low estimate
# On past weeks a creator's rising topics did not predict more views per post, so Trend Scout gets a
# small say: enough to decide between near-equals (2 of 5 practice plans), not enough to cost views.
TREND_SAY = 0.10        # Trend Scout can move a creator's worth by at most 10% either way
TREND_SCALE = 0.05
# Set from 100 simulated fraud draws on tuning weeks. Dropping creators already at 15% risk threw
# away good ones and earned 6.77m views a plan; dropping only from 80% earned 7.16m, against 6.61m
# with no Auditor. Between 40% and 80% the evidence is mixed, so that zone is argued case by case.
DOUBT = 0.40            # the Auditor raises a doubt from here
BLOCK = 0.80            # from here a creator is out without debate
ACTIONS = {"back": 3, "cap": 1, "drop": 0}

# Which agents have a say. Only `full` uses the language model's decisions: they were made with
# all three agents' evidence in view, so the versions with an agent removed settle doubts by the
# house rule instead. `full_by_rule` is the like-for-like partner for those comparisons.
VARIANTS = {
    "full": dict(intel=True, trend=True, audit=True, settled="model"),
    "full_by_rule": dict(intel=True, trend=True, audit=True, settled="rule"),
    "no_trend": dict(intel=True, trend=False, audit=True, settled="rule"),
    "no_intel": dict(intel=False, trend=True, audit=True, settled="rule"),
    "no_audit": dict(intel=True, trend=True, audit=False, settled=None),
    "planner_only": dict(intel=False, trend=False, audit=False, settled=None),
}


def value(u, base_range, pred, trend, use) -> np.ndarray:
    """Worth of one, two and three posts from each creator, before any doubt is settled."""
    n = np.array([1, 2, 3])
    if use["intel"]:
        v = worth(pred["expected"], pred["low"], CAUTION)
    else:                                               # each creator's usual result and the baseline range
        v = worth(u[:, None] * n, u[:, None] * n * np.exp(base_range[0]), CAUTION)
    if use["trend"]:
        v = v * (1 + TREND_SAY * np.tanh(trend / TREND_SCALE))[:, None]
    return v


def plant(H: list, creators: np.ndarray, pool: np.ndarray, D: int, seed: int):
    """Damage 20% of the eligible creators in the brief's three ways, before the plan date only."""
    rng = np.random.default_rng(seed)
    n = round(0.20 * len(creators))
    kind = np.array(["clean"] * len(creators), dtype=object)
    H = list(H)
    order = list(rng.permutation(len(creators)))
    for q in range(n):
        want = A.KINDS[q % len(A.KINDS)]
        while order:
            i = order.pop()
            x = H[i].damage(want, rng, A.unrelated(int(creators[i]), pool, rng, D))
            if x is not None and len(x.day) >= 20:
                H[i], kind[i] = x, want
                break
    return H, kind


def propose(ctx: dict, D: int, seed: int | None) -> dict:
    """Everything known on day D. Never touches an outcome."""
    panel, fit, brief = ctx["panel"], ctx["fit"], ctx["brief"]
    c = panel.active(D)
    if ctx["practice"]:                       # unseen creators stay out of everything before the final test
        c = c[~panel.unseen[c]]
    c = c[fit.fits(c, D, brief)]
    H = [A.history(int(x), D, D - C.EMBARGO_DAYS) for x in c]
    kind = np.array(["clean"] * len(c), dtype=object)
    swapped = None
    if seed is not None:
        H, kind = plant(H, c, ctx["pool"], D, seed)
        P = A._P
        swapped = {int(x): (h.day, h.views, P["likes"][h.row], P["dur"][h.row], panel.vc[h.row])
                   for x, h, k in zip(c, H, kind) if k != "clean"}
    X, u = panel.rows(c, D, swapped)
    M = np.stack(A.pmap(A.measure, H))
    lg = ctx["forecast"](D)
    return {"D": D, "c": c, "kind": kind, "u": u, "pred": ctx["planintel"].predict(X, u),
            "trend": np.array([ctx["exposure"].score(int(x), D, lg, h.row if k != "clean" else None) for x, h, k in zip(c, H, kind)]),
            "risk": ctx["auditor"].risk(M), "why": ctx["auditor"].reason(M), "M": M, "H": H}


def doubts(ctx: dict, s: dict) -> list[int]:
    """Creators the Auditor doubts who would receive money in some version of the plan."""
    price, fol = ctx["price"][s["c"]], ctx["followers"][s["c"]]
    hot = set()
    for name, use in VARIANTS.items():
        if use["audit"]:
            v = value(s["u"], ctx["base_range"], s["pred"], s["trend"], use)
            cap = np.where(s["risk"] >= BLOCK, 0, 3)
            for _ in range(6):        # dropping one doubt can bring in another, so look a few layers down
                n = solve(v, price, fol, ctx["limits"], cap)
                new = [int(i) for i in np.flatnonzero((n > 0) & (s["risk"] >= DOUBT) & (cap > 0))]
                if not new:
                    break
                hot.update(new)
                cap[new] = 0
    return sorted(hot)


def house_rule(risk: float) -> str:
    """Used when no language model has recorded a decision: keep the mistake small."""
    return "drop" if risk >= BLOCK else "cap"


def plans(ctx: dict, s: dict, decisions: dict[int, str] | None) -> dict[str, np.ndarray]:
    """Final posts per creator for every variant and both baselines."""
    price, fol, lim = ctx["price"][s["c"]], ctx["followers"][s["c"]], ctx["limits"]
    out = {"most_followed": most_followed(price, fol, lim)}
    hot = doubts(ctx, s)
    for name, use in VARIANTS.items():
        v = value(s["u"], ctx["base_range"], s["pred"], s["trend"], use)
        cap = np.full(len(price), 3)
        if use["audit"]:
            cap[s["risk"] >= BLOCK] = 0
            for i in hot:
                act = (decisions or {}).get(int(s["c"][i])) if use["settled"] == "model" else None
                act = act or house_rule(s["risk"][i])
                cap[i] = min(cap[i], ACTIONS[act])
        out[name] = solve(v, price, fol, lim, cap)
    for name, n in out.items():
        bad = check(n, price, fol, lim)
        if bad:
            raise AssertionError(f"{name} breaks a limit: {bad}")
    return out


def score(ctx: dict, s: dict, chosen: dict[str, np.ndarray]) -> dict[str, float]:
    """What each plan's posts went on to earn. Damaged creators earn nothing."""
    S = ctx["panel"].outcome(s["c"], s["D"])
    good = s["kind"] == "clean"
    out = {}
    for name, n in chosen.items():
        i = np.flatnonzero(n)
        out[name] = float((S[i, n[i] - 1] * good[i]).sum())
    return out
