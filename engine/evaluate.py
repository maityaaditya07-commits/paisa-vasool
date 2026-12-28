"""The brief's tests, rule by rule.

    python3 engine/evaluate.py tune intel|trend|auditor|plan      practice, on tuning weeks
    python3 engine/evaluate.py final intel|trend|auditor|plan     the real thing, once, after the freeze
    python3 engine/evaluate.py final score                        points from the brief's own table

The plan runs in steps so doubts can be settled in between: `plan-propose clean` and
`plan-propose planted` write the evidence, `packs` splits it by date for the language model, and
`plan` applies results/settle/<window>_decisions.json and scores.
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
import plantest as PT
import trend as T
from features import FEATURES, SHORT, VCATS
from prepare import EPOCH, TEST0, TEST1, TUNE0, dnum

WINDOW = {"tune": (TUNE0, TEST0), "final": (TEST0, TEST1)}
BOOT = 1000


def out(window: str, name: str, obj) -> None:
    d = C.RESULTS / window
    d.mkdir(parents=True, exist_ok=True)
    (d / f"{name}.json").write_text(json.dumps(obj, indent=1, default=lambda x: x.item() if hasattr(x, "item") else str(x)))


def iso(d: int) -> str:
    return str(np.datetime64(EPOCH) + np.timedelta64(int(d), "D"))


def bootstrap(gain: np.ndarray, creator: np.ndarray, seed: int = C.SEED) -> dict:
    """95% interval for the average gain, resampling whole creators 1,000 times."""
    ids, inv = np.unique(creator, return_inverse=True)
    s, n = np.bincount(inv, gain), np.bincount(inv).astype(float)
    rng = np.random.default_rng(seed)
    w = rng.multinomial(len(ids), np.full(len(ids), 1 / len(ids)), size=BOOT)
    b = (w @ s) / (w @ n)
    lo, hi = np.quantile(b, [0.025, 0.975])
    return {"gain": float(gain.mean()), "low": float(lo), "high": float(hi), "clear_win": bool(lo > 0), "creators": len(ids)}


# --- Influencer Intel ------------------------------------------------------------
def intel_rows(window: str) -> pd.DataFrame:
    from intel import Intel, load_rows
    a, b = WINDOW[window]
    m = load_rows()
    i = np.flatnonzero((m.day >= a) & (m.day < b) & (~m.unseen | (window == "final")))   # unseen creators wait for the final test
    m = m.iloc[i].copy()
    X = pd.read_parquet(C.WORK / "features.parquet", columns=FEATURES).to_numpy(np.float32)[i]
    S = pd.read_parquet(C.WORK / "features_short.parquet").iloc[i]
    model = Intel()
    m["mid"], m["lo"], m["hi"] = model.predict(X)
    m["short"] = model.predict_short(S[SHORT].to_numpy(np.float32), S.base.to_numpy(), m.usual.to_numpy())
    return m


def llm_sample(m: pd.DataFrame, window: str) -> pd.DataFrame:
    """200 posts at random: 100 from creators used in training, 100 from unseen ones.

    They are cut into batches in which no creator appears twice, and each batch is answered in
    its own call. Otherwise one post's ten earlier results could give away another post's answer.
    """
    rng = np.random.default_rng(C.SEED + 7)
    pick = [rng.choice(np.flatnonzero(m.unseen.to_numpy() == u), 100, replace=False) for u in (False, True) if (m.unseen == u).any()]
    s = m.iloc[np.concatenate(pick)].copy()
    s["id"] = [f"P{i:03d}" for i in rng.permutation(len(s))]
    s = s.sort_values("id")
    posts = pd.read_parquet(C.WORK / "posts.parquet", columns=["c", "day", "views", "title"])
    start = np.searchsorted(posts.c.to_numpy(), np.arange(posts.c.max() + 2))
    day, views, title = posts.day.to_numpy(), posts.views.to_numpy(), posts.title.to_numpy()
    items = []
    for r in s.itertuples():
        a, b = start[r.c], start[r.c + 1]
        k = a + np.searchsorted(day[a:b], r.day - C.EMBARGO_DAYS, side="right")
        ten = views[k - C.USUAL_N:k]
        assert abs(np.median(ten) - r.usual) < 1e-6
        items.append({"id": r.id, "caption": title[r.row], "date": iso(r.day), "earlier_results": [int(v) for v in ten]})
    d = C.RESULTS / "llm_baseline"
    d.mkdir(parents=True, exist_ok=True)
    (d / f"{window}_posts.json").write_text(json.dumps(items, indent=1, ensure_ascii=False))
    turn = s.groupby("c").cumcount().to_numpy()                 # a creator's 1st, 2nd, 3rd post in the sample
    n = max(4, int(turn.max()) + 1)
    first = {c: k for k, c in enumerate(rng.permutation(s.c.unique()))}
    batch = np.array([(first[c] + t) % n for c, t in zip(s.c, turn)])
    (d / window).mkdir(exist_ok=True)
    for old in (d / window).glob("part*.json"):
        old.unlink()
    for b in range(n):
        assert not s.c[batch == b].duplicated().any()
        (d / window / f"part{b + 1}.json").write_text(json.dumps([x for x, q in zip(items, batch) if q == b], indent=1, ensure_ascii=False))
    return s


def intel(window: str) -> dict:
    m = intel_rows(window)
    base = PT_base()
    r = {"window": [iso(WINDOW[window][0]), iso(WINDOW[window][1])], "baseline_range": base}
    e = (m.y - m.mid).abs().to_numpy()
    u = m.y.abs().to_numpy()
    sh = (m.y - m.short).abs().to_numpy()
    for name, mask in (("later_posts", ~m.unseen.to_numpy()), ("unseen_creators", m.unseen.to_numpy())):
        if not mask.any():
            continue
        y = m.y.to_numpy()[mask]
        lo, hi = m.lo.to_numpy()[mask], m.hi.to_numpy()[mask]
        r[name] = {"posts": int(mask.sum()), "model": float(e[mask].mean()), "usual": float(u[mask].mean()),
                   "vs_usual": bootstrap((u - e)[mask], m.c.to_numpy()[mask]),
                   "three_posts_only": float(sh[mask].mean()),
                   "three_posts_vs_usual": bootstrap((u - sh)[mask], m.c.to_numpy()[mask]),
                   "inside": float(((y >= lo) & (y <= hi)).mean()), "width": float((hi - lo).mean()),
                   "baseline_inside": float(((y >= base[0]) & (y <= base[1])).mean()), "baseline_width": base[1] - base[0]}
    y, lo, hi = m.y.to_numpy(), m.lo.to_numpy(), m.hi.to_numpy()
    r["ranges_all_posts"] = {"inside": float(((y >= lo) & (y <= hi)).mean()), "width": float((hi - lo).mean()),
                             "baseline_inside": float(((y >= base[0]) & (y <= base[1])).mean()), "baseline_width": base[1] - base[0]}

    s = llm_sample(m, window)
    f = C.RESULTS / "llm_baseline" / f"{window}_answers.json"
    if f.exists():
        ans = json.loads(f.read_text())
        pred = {a["id"]: float(a["predicted_views"]) for a in ans["answers"]}
        lm = np.array([np.log((max(pred[i], 0) + 1) / (x + 1)) for i, x in zip(s.id, s.usual)])
        el, em, eu = np.abs(s.y - lm).to_numpy(), np.abs(s.y - s.mid).to_numpy(), s.y.abs().to_numpy()
        r["language_model"] = {"model": ans["model"]}
        for name, mask in (("later_posts", ~s.unseen.to_numpy()), ("unseen_creators", s.unseen.to_numpy())):
            if not mask.any():
                continue
            r["language_model"][name] = {"posts": int(mask.sum()), "language_model": float(el[mask].mean()), "model": float(em[mask].mean()),
                                         "usual": float(eu[mask].mean()), "vs_language_model": bootstrap((el - em)[mask], s.c.to_numpy()[mask])}

    # where it goes wrong
    cr = pd.read_parquet(C.WORK / "creators.parquet")
    m["e"], m["u"] = e, u
    m["category"], m["band"] = cr.category.to_numpy()[m.c], [C.BANDS[b][3] for b in cr.band.to_numpy()[m.c]]
    sd = pd.read_parquet(C.WORK / "features.parquet", columns=["sd30"]).sd30.to_numpy()[m.index]
    m["steadiness"] = pd.qcut(sd, 4, labels=["steadiest", "steady", "jumpy", "jumpiest"]).astype(str)
    m["size"] = pd.cut(m.y, [-99, -1.5, -0.5, 0.5, 1.5, 99], labels=["far below usual", "below", "about usual", "above", "far above usual"]).astype(str)
    r["errors_by"] = {k: {str(g): {"posts": len(x), "model": float(x.e.mean()), "usual": float(x.u.mean())}
                          for g, x in m.groupby(k)} for k in ("category", "band", "steadiness", "size")}
    q = pd.qcut(m.mid, 10, labels=False, duplicates="drop")
    r["calibration"] = [{"predicted": float(x.mid.mean()), "actual": float(x.y.median()), "posts": len(x)} for _, x in m.groupby(q)]
    out(window, "intel", r)
    return r


def PT_base() -> list[float]:
    from system import base_range
    return [float(x) for x in base_range()]


# --- Trend Scout ----------------------------------------------------------------
def trend(window: str) -> dict:
    from system import get, truncated
    a, b = WINDOW[window]
    posts, cr, _, pairs = truncated(b)
    k = T.Counts(posts, cr.unseen.to_numpy(), T.load_topics(), pairs, end=b)
    scout = get("trend")
    rows = []
    for w in range(5):
        D = a + 7 * w
        fc, f, g = scout.forecast(k, D), T.features(k, D), T.growth(k, D)
        ok = f.ok.to_numpy()
        top = T.fastest(g, ok)
        order = np.argsort(-np.where(ok, fc.chance, -1), kind="stable")[:T.PICKS]
        rows.append({"date": iso(D), "topics": int(ok.sum()), "scout": T.hits(fc.chance.to_numpy(), g, ok),
                     "last_month": T.hits(f.g1.to_numpy(), g, ok), "random": T.PICKS * T.TOP_SHARE,
                     "picks": [{"topic": k.topics[i], "chance": float(fc.chance[i]), "forecast": float(fc.growth[i]),
                                "actual": float(g[i]), "hit": bool(top[i])} for i in order]})
    r = {"dates": rows, "scout": float(np.mean([x["scout"] for x in rows])),
         "last_month": float(np.mean([x["last_month"] for x in rows])), "random": T.PICKS * T.TOP_SHARE}
    out(window, "trend", r)
    return r


# --- Campaign Auditor -----------------------------------------------------------
def auditor(window: str) -> dict:
    from system import get, pools, truncated
    end = WINDOW[window][1]
    posts, cr, proba, _ = truncated(end)
    A.prepare(posts, cr, proba)
    build, held = pools(cr)
    # practice draws reuse the training creators; the final draws use creators never touched before
    pool, seeds = (build, range(300, 320)) if window == "tune" else (held, range(9000, 9020))
    r = {"pool": len(pool), "draws": A.score_draws(get("auditor"), pool, end, list(seeds))}
    d = pd.DataFrame(r["draws"])
    r["mean"] = {c: float(d[c].mean()) for c in d.columns if c != "seed"}
    v = pd.DataFrame(A.score_draws(get("auditor_views_only"), pool, end, list(seeds)))
    r["mean_without_likes"] = {c: float(v[c].mean()) for c in v.columns if c != "seed" and not c.startswith("baseline")}
    out(window, "auditor", r)
    return r


# --- Spending plan --------------------------------------------------------------
CODE = {"Autos & Vehicles": "AV", "Comedy": "CO", "Education": "ED", "Entertainment": "EN", "Film and Animation": "FA",
        "Gaming": "GA", "Howto & Style": "HS", "People & Blogs": "PB", "Pets & Animals": "PA",
        "Science & Technology": "ST", "Sports": "SP", "Travel & Events": "TE"}


def code(cr: pd.DataFrame, c: int) -> str:
    return f"{CODE[cr.category.iat[c]]}-{c:04d}"


def audit_facts(m: np.ndarray, why: dict) -> list[str]:
    """The Auditor's measurements in plain words. Every number comes from auditor.measure."""
    g = dict(zip(A.COLS, m))
    kind = max(("burst", "gap", "swap"), key=lambda k: why.get(k, 0))
    if kind == "burst":
        n = int(g["all_n"]) if np.isfinite(g["all_n"]) else int(g["burst_n"])
        up = np.exp(g["all_jump"] if np.isfinite(g["all_jump"]) else g["burst_shift"])
        t = [f"{n} posts inside two weeks got about {up:.1f} times the views of the posts around them"]
        if np.isfinite(g["all_drop"]):
            fall = 100 * (1 - np.exp(-max(g["all_drop"], 0)))
            t.append(f"the like rate on every one of them was at least {fall:.0f}% lower than usual" if fall >= 15
                     else "at least one of them kept a normal like rate, which is how an honest hit looks")
        return t
    if kind == "gap":
        return [f"the longest silence lasted {g['gap_share'] * np.exp(g['span']):.0f} days, {100 * g['gap_share']:.0f}% of the history we can see",
                f"that is {np.exp(g['gap_ratio']):.1f} times this creator's usual longest pause"]
    return [f"the last five posts overlap {100 * g['swap_tags']:.0f}% with earlier tags and {100 * g['swap_words']:.0f}% with earlier caption words",
            f"measured against this creator's own habits that is {abs(g['swap_tags_z']):.1f} (tags) and {abs(g['swap_words_z']):.1f} (words) "
            f"standard steps {'below' if g['swap_tags_z'] < 0 else 'above'} normal"]


def pack(ctx: dict, s: dict) -> list[dict]:
    """The evidence on each doubtful creator, with every agent's view and what is at stake."""
    cr, price, fol = ctx["cr"], ctx["price"][s["c"]], ctx["followers"][s["c"]]
    use = PT.VARIANTS["full"]
    v = PT.value(s["u"], ctx["base_range"], s["pred"], s["trend"], use)
    cap = np.where(s["risk"] >= PT.BLOCK, 0, 3)
    n_all = PT.solve(v, price, fol, ctx["limits"], cap)
    hot = PT.doubts(ctx, s)
    E = s["pred"]["expected"]
    tot = lambda n: float(E[np.flatnonzero(n), n[n > 0] - 1].sum())
    lg = ctx["forecast"](s["D"])
    per = E[:, 0] / price
    out_ = []
    for i in hot:
        # someone who only comes in once the other doubtful creators are out is judged in that plan,
        # otherwise the evidence would wrongly say that dropping them costs nothing
        waiting = n_all[i] == 0
        mine = cap.copy()
        if waiting:
            mine[[j for j in hot if j != i]] = 0
        n0 = PT.solve(v, price, fol, ctx["limits"], mine)
        c, n = int(s["c"][i]), int(n0[i])
        cap2 = mine.copy(); cap2[i] = 0
        n2 = PT.solve(v, price, fol, ctx["limits"], cap2)
        cap3 = mine.copy(); cap3[i] = 1
        n3 = PT.solve(v, price, fol, ctx["limits"], cap3)
        ti, _ = ctx["exposure"].recent(c, s["D"], rows=s["H"][i].row if s["kind"][i] != "clean" else None)
        top = [int(t) for t, _ in __import__("collections").Counter(ti.tolist()).most_common(3)]
        kind = max(("burst", "gap", "swap"), key=lambda k: s["why"][i].get(k, 0))
        q = max(n, 1) - 1
        out_.append({
            "creator": code(cr, c), "index": c, "price_per_post": int(price[i]), "posts_in_plan": n, "spend": int(n * price[i]),
            "standing": "enters the plan only if the other doubtful creators are left out" if waiting else "in the plan now",
            "influencer_intel": {"usual_result": round(float(s["u"][i])), "expected": round(float(E[i, q])),
                                 "low": round(float(s["pred"]["low"][i, q])), "high": round(float(s["pred"]["high"][i, q])),
                                 "for_posts": q + 1, "value_rank": int((per > per[i]).sum()) + 1, "of": len(per)},
            "trend_scout": {"score": round(float(s["trend"][i]), 3),
                            "topics": [{"topic": ctx["counts"].topics[t], "growth_compared_with_typical_topic": round(float(np.exp(lg[t])), 2)} for t in top if np.isfinite(lg[t])]},
            "campaign_auditor": {"risk": round(float(s["risk"][i]), 2), "suspects": {"burst": "a burst of inflated results", "gap": "deleted posts", "swap": "posts that are not like this creator's own"}[kind],
                                 "evidence": audit_facts(s["M"][i], s["why"][i])},
            "plan_total_expected": {"if_backed": round(tot(n0)), "if_capped_at_one_post": round(tot(n3)), "if_dropped": round(tot(n2)),
                                    "change_if_capped": round(tot(n3)) - round(tot(n0)), "change_if_dropped": round(tot(n2)) - round(tot(n0))}})
    return out_


def plan_propose(window: str, round_: str) -> None:
    """Plans and evidence for one round. The two rounds are independent, so they can run side by side."""
    from system import context
    a, b = WINDOW[window]
    # data is cut at each plan date inside propose(); here we only load what the window covers
    ctx = context(b)
    packs, states = [], []
    for w in range(5):
        t = time.time()
        D = a + 7 * w
        s = PT.propose(ctx, D, None if round_ == "clean" else 4000 + w + (100 if window == "tune" else 0))
        packs.append({"round": round_, "date": iso(D), "doubts": pack(ctx, s)})
        s["seconds"], s["round"] = time.time() - t, round_
        states.append(s)
    d = C.RESULTS / "settle"
    d.mkdir(parents=True, exist_ok=True)
    (d / f"{window}_{round_}_packs.json").write_text(json.dumps(packs, indent=1, ensure_ascii=False))
    pickle.dump(states, open(C.WORK / f"states_{window}_{round_}.pkl", "wb"))
    print([(p["round"], p["date"], len(p["doubts"])) for p in packs])


def packs_by_date(window: str) -> None:
    """One evidence file per plan date and round for the language model, with no outcome in it.

    The rounds are named A and B and settled in separate calls that never see each other.
    Side by side, a creator whose evidence differs would reveal that they had been altered."""
    d = C.RESULTS / "settle"
    both = {r: json.loads((d / f"{window}_{r}_packs.json").read_text()) for r in ("clean", "planted")}
    (d / window).mkdir(exist_ok=True)
    for old in (d / window).glob("*.json"):
        old.unlink()
    for w in range(5):
        for i, r in enumerate(("clean", "planted")):
            slim = [{q: v for q, v in x.items() if q != "index"} for x in both[r][w]["doubts"]]
            (d / window / f"date{w + 1}_{'AB'[(i + w) % 2]}.json").write_text(
                json.dumps({"plan_date": both[r][w]["date"], "creators": slim}, indent=1, ensure_ascii=False))


def plan(window: str) -> dict:
    from system import context
    ctx = context(WINDOW[window][1])
    states = [s for r in ("clean", "planted") for s in pickle.load(open(C.WORK / f"states_{window}_{r}.pkl", "rb"))]
    f = C.RESULTS / "settle" / f"{window}_decisions.json"
    dec = json.loads(f.read_text())["decisions"] if f.exists() else []
    r = {"settled_by": json.loads(f.read_text())["model"] if f.exists() else "house rule"}
    for round_ in ("clean", "planted"):
        rows = []
        for s in [x for x in states if x["round"] == round_]:
            dd = {int(x["index"]): x["decision"] for x in dec if x["round"] == round_ and x["date"] == iso(s["D"])}
            chosen = PT.plans(ctx, s, dd)
            got = PT.score(ctx, s, chosen)
            price = ctx["price"][s["c"]]
            n = chosen["full"]
            i = np.flatnonzero(n)
            S = ctx["panel"].outcome(s["c"], s["D"])
            rows.append({"date": iso(s["D"]), "eligible": len(s["c"]), "damaged": int((s["kind"] != "clean").sum()), "earned": got,
                         "creators": {k: int((v > 0).sum()) for k, v in chosen.items()}, "posts": {k: int(v.sum()) for k, v in chosen.items()},
                         "spend": {k: int((v * price).sum()) for k, v in chosen.items()},
                         "money_on_damaged": {k: int((v * price)[s["kind"] != "clean"].sum()) for k, v in chosen.items()},
                         "expected": float(s["pred"]["expected"][i, n[i] - 1].sum()),
                         "low": float(s["pred"]["low"][i, n[i] - 1].sum()), "high": float(s["pred"]["high"][i, n[i] - 1].sum()),
                         "seconds": s["seconds"],
                         "full_plan": [{"creator": code(ctx["cr"], int(s["c"][j])), "index": int(s["c"][j]), "posts": int(n[j]), "amount": int(n[j] * price[j]),
                                        "expected": float(s["pred"]["expected"][j, n[j] - 1]), "low": float(s["pred"]["low"][j, n[j] - 1]),
                                        "high": float(s["pred"]["high"][j, n[j] - 1]), "earned": float(S[j, n[j] - 1]), "risk": float(s["risk"][j]),
                                        "kind": str(s["kind"][j])} for j in i]})
        r[round_] = {"dates": rows, "total": {k: float(sum(x["earned"][k] for x in rows)) for k in rows[0]["earned"]}}
    out(window, "plan", r)
    return r


_R: dict = {}


def _repeat_job(a):
    w, seed = a
    ctx, s = _R["ctx"], _R["states"][w]
    c, D = s["c"], s["D"]
    H, kind = PT.plant(s["H"], c, ctx["pool"], D, seed)
    bad = np.flatnonzero(kind != "clean")
    P = A._P
    swapped = {int(c[i]): (H[i].day, H[i].views, P["likes"][H[i].row], P["dur"][H[i].row], ctx["panel"].vc[H[i].row]) for i in bad}
    X, u = ctx["panel"].rows(c[bad], D, swapped)
    pr = ctx["planintel"].predict(X, u)
    q = {**s, "kind": kind, "u": s["u"].copy(), "risk": s["risk"].copy(), "trend": s["trend"].copy(), "pred": {k: v.copy() for k, v in s["pred"].items()}}
    for k in q["pred"]:
        q["pred"][k][bad] = pr[k]
    q["u"][bad] = u
    q["risk"][bad] = ctx["auditor"].risk(np.stack([A.measure(H[i]) for i in bad]))
    lg = _R["growth"][w]
    q["trend"][bad] = [ctx["exposure"].score(int(c[i]), D, lg, H[i].row) for i in bad]
    price, fol = ctx["price"][c], ctx["followers"][c]
    S, good, out_ = ctx["panel"].outcome(c, D), kind == "clean", {}
    for name in ("full_by_rule", "no_audit", "planner_only"):
        use = PT.VARIANTS[name]
        cap = np.full(len(c), 3)
        if use["audit"]:
            cap = np.where(q["risk"] >= PT.BLOCK, 0, np.where(q["risk"] >= PT.DOUBT, PT.ACTIONS[PT.house_rule(PT.DOUBT)], 3))
        n = PT.solve(PT.value(q["u"], ctx["base_range"], q["pred"], q["trend"], use), price, fol, ctx["limits"], cap)
        i = np.flatnonzero(n)
        out_[name] = [float((S[i, n[i] - 1] * good[i]).sum()), int((n * price)[~good].sum())]
    return out_


def plan_repeat(window: str) -> dict:
    """The brief asks for one planted round per date. One draw is noisy, so this repeats it with
    20 different sets of damaged creators per date and compares the plan with and without the Auditor."""
    from system import context
    ctx = context(WINDOW[window][1])
    states = pickle.load(open(C.WORK / f"states_{window}_clean.pkl", "rb"))
    _R.update(ctx=ctx, states=states, growth=[ctx["forecast"](s["D"]) for s in states])
    rows = A.pmap(_repeat_job, [(w, 90000 + 100 * w + k) for w in range(5) for k in range(20)], chunk=2)
    e = {k: np.array([r[k][0] for r in rows]) for k in rows[0]}
    m = {k: np.array([r[k][1] for r in rows]) for k in rows[0]}
    d = e["full_by_rule"] - e["no_audit"]
    r = {"draws": len(rows), "earned": {k: float(v.mean()) for k, v in e.items()}, "money_on_damaged": {k: float(v.mean()) for k, v in m.items()},
         "auditor_gain": float(d.mean()), "auditor_gain_se": float(d.std(ddof=1) / np.sqrt(len(d))), "auditor_better_in": float((d > 0).mean())}
    out(window, "plan_repeat", r)
    return r


# --- Points ---------------------------------------------------------------------
def scorecard(window: str) -> dict:
    d = C.RESULTS / window
    L = lambda n: json.loads((d / f"{n}.json").read_text())
    I, Tr, Au, Pl = L("intel"), L("trend"), L("auditor"), L("plan")
    pts = {}

    def two(name, full, group):
        if group not in I:
            return
        wins = [I[group]["vs_usual"]["clear_win"]]
        lm = I.get("language_model") or {}
        wins.append(bool(group in lm and lm[group]["vs_language_model"]["clear_win"]))
        pts[name] = {"points": full if all(wins) else full / 2 if any(wins) else 0, "of": full, "beat_usual": wins[0], "beat_language_model": wins[1]}

    two("Error on later posts", 12, "later_posts")
    two("Error on unseen creators", 6, "unseen_creators")
    g = I["ranges_all_posts"]
    inside, narrow = 0.75 <= g["inside"] <= 0.85, g["width"] < g["baseline_width"]
    pts["Ranges"] = {"points": 4 if inside and narrow else 2 if inside else 0, "of": 4}
    w = [Tr["scout"] > Tr["last_month"], Tr["scout"] > Tr["random"]]
    pts["Trend Scout"] = {"points": 4 if all(w) else 2 if any(w) else 0, "of": 4}
    m = Au["mean"]
    pts["Campaign Auditor"] = {"points": 4 if m["caught"] > m["baseline"] and m["caught"] >= 6 else 2 if m["caught"] > m["baseline"] else 0, "of": 4}
    t = Pl["clean"]["total"]
    w = [t["full"] > t["most_followed"], t["full"] > t["planner_only"]]
    pts["Spending plan result"] = {"points": 10 if all(w) else 5 if any(w) else 0, "of": 10}
    r = {"parts": pts, "total": sum(p["points"] for p in pts.values()), "of": sum(p["of"] for p in pts.values())}
    out(window, "scorecard", r)
    return r


if __name__ == "__main__":
    window, what = sys.argv[1], sys.argv[2]
    if window == "final":
        from freeze import verify
        verify()
    t0 = time.time()
    if what.startswith("plan-propose"):
        res = plan_propose(window, sys.argv[3])
    else:
        res = {"intel": intel, "trend": trend, "auditor": auditor, "packs": packs_by_date, "plan": plan,
               "plan-repeat": plan_repeat, "score": scorecard}[what](window)
    if res is not None:
        print(json.dumps(res, indent=1, default=float)[:6000])
    print(what, f"{time.time() - t0:.0f}s")
