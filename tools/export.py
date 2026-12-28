"""Collect the final results into the data files the deck and the live app read.

Creators appear as codes. The Auditor's flags are statistical, and tying a public name to one
could harm a real person. data/work/creator_key.csv maps codes to channels and stays local.

    .venv/bin/python tools/export.py
"""
import json
import pickle
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "engine"))
import auditor as A
import config as C
import plantest as PT
from content import AVOID
from evaluate import CODE, audit_facts, code, intel_rows, iso
from features import VCATS
from planner import most_followed
from prepare import TEST1, TUNE0
from system import context, get, pools

L = lambda n: json.loads((C.RESULTS / n).read_text())
r3 = lambda x: float(f"{x:.3g}")
FEATURED = 4                     # the last plan date, fixed before any outcome was seen


def creators(ctx, s, chosen_only=None):
    """One compact row per creator on a plan date."""
    cr, lg = ctx["cr"], ctx["forecast"](s["D"])
    S = ctx["panel"].outcome(s["c"], s["D"])
    ex, fit, out = ctx["exposure"], ctx["fit"], []
    for i, c in enumerate(s["c"]):
        c = int(c)
        a = ex.start[c]
        j = a + int(np.searchsorted(ex.day[a:ex.start[c + 1]], s["D"], side="left"))
        recent = [sorted({int(t) for t in ex.ti[ex.ptr[k]:ex.ptr[k + 1]]}) for k in range(max(a, j - 20), j)]
        mix, bad = fit.look(c, s["D"])
        f = float(cr.followers.iat[c])
        row = {"id": code(cr, c), "cat": int(list(CODE).index(cr.category.iat[c])), "f": int(float(f"{f:.2g}")), "p": int(cr.price.iat[c]),
               "u": r3(s["u"][i]), "e": [r3(x) for x in s["pred"]["expected"][i]], "l": [r3(x) for x in s["pred"]["low"][i]], "h": [r3(x) for x in s["pred"]["high"][i]],
               "t": round(float(s["trend"][i]), 3), "r": round(float(s["risk"][i]), 2), "a": [int(x) for x in S[i]],
               "m": [int(round(100 * x)) for x in mix], "b": round(bad, 2), "n28": int(np.sum((ex.day[a:j] >= s["D"] - 28))), "k": recent}
        if row["r"] >= 0.15:
            why = s["why"][i]
            row["w"] = {"kind": max(("burst", "gap", "swap"), key=lambda q: why.get(q, 0)), "facts": audit_facts(s["M"][i], why)}
        out.append(row)
    return out


def main():
    ctx = context(TEST1)
    clean = pickle.load(open(C.WORK / "states_final_clean.pkl", "rb"))
    I, T, U, P, R, Z, F = (L(f"final/{n}.json") for n in ("intel", "trend", "auditor", "plan", "plan_repeat", "analysis", "scorecard"))
    N, S, Q = L("data_note.json"), L("settle/final_decisions.json"), L("freeze.json")
    s = clean[FEATURED]

    # one thousand real posts from the final test: what we predicted, what happened
    m = intel_rows("final")
    pick = m.iloc[np.sort(np.random.default_rng(C.SEED).choice(len(m), 1000, replace=False))]
    posts = [[round(float(a), 2), round(float(b), 2), int(l <= b <= h)] for a, b, l, h in zip(pick.mid, pick.y, pick.lo, pick.hi)]

    # the auditor's first test draw, shown whole
    _, held = pools(ctx["cr"])
    A.prepare(ctx["posts"], ctx["cr"], np.load(C.WORK / "proba.npy")[ctx["posts"].index])
    H, kind, _ = A.draw(held, TEST1, 9000)
    risk = get("auditor").risk(np.stack(A.pmap(A.measure, H)))
    top = set(np.argsort(-risk, kind="stable")[:10].tolist())
    draw = [[str(k), int(i in top)] for i, k in enumerate(kind)]

    price, fol = ctx["price"][s["c"]], ctx["followers"][s["c"]]
    mf = most_followed(price, fol, ctx["limits"])
    rows = creators(ctx, s)
    fits = set(int(x) for x in s["c"])

    from intel import load_rows
    M = load_rows(("c", "day"))
    keep = ("model", "usual", "vs_usual", "three_posts_only", "posts", "inside", "width")
    deck = {
        "data": {"fitted_on": int(((M.day < TUNE0) & ~M.unseen).sum())} | {k: N[k] for k in ("creators", "posts", "posts_by_window", "unseen_creators", "split", "collected", "posts_cover", "bands")},
        "intel": {g: {k: I[g][k] for k in keep} for g in ("later_posts", "unseen_creators")} | {"ranges": I["ranges_all_posts"], "llm": I["language_model"], "errors": I["errors_by"]},
        "sample": posts,
        "trend": {"scout": T["scout"], "last_month": T["last_month"], "random": T["random"],
                  "dates": [{"date": d["date"], "scout": d["scout"], "last_month": d["last_month"], "picks": [[p["topic"], int(p["hit"]), round(p["actual"], 2)] for p in d["picks"]]} for d in T["dates"]]},
        "auditor": {"mean": U["mean"], "without_likes": U["mean_without_likes"], "draw": draw},
        "running": {**L("running_cost.json"), "conversation": L("demo/conversation.json")["dollars_text_only"]},
        "after": (lambda q: {"practice_rulings": {"right": q["language_model_rulings"]["practice"]["right"], "of": len(q["language_model_rulings"]["practice"]["rulings"])}, "likes_too": q["auditor_if_likes_are_bought_too"]["caught"], "win_seeds": q["language_model_win"]["unseen_creators"]["seeds_where_it_holds"], "risk_changed": sum(not x["same_plan"] for x in q["weighing_risk"]),
                             "st_1499": q["st_1499"], "shares": q["share_of_the_total_from_one_creator"]})(L("final/afterwards.json")),
        "plan": {"others": {k: sum(x[k] for d in P["clean"]["dates"] for x in d["full_plan"] if x["creator"] != "ST-1499") for k in ("expected", "earned")}, "top_share": sum(x["earned"]["full"] for d in Z["dates"] for x in d["in_every_plan"] if x["creator"] == "ST-1499") / P["clean"]["total"]["full"]} | {q: {"total": P[q]["total"], "dates": [{k: d[k] for k in ("date", "eligible", "damaged", "earned", "creators", "posts", "spend", "money_on_damaged", "seconds")} for d in P[q]["dates"]]} for q in ("clean", "planted")},
        "rest": {"total": Z["rest_total"], "spend": Z["rest_spend"]},
        "repeat": R, "settled": [{k: d[k] for k in ("date", "creator", "decision", "sided_with", "reason")} for d in S["decisions"]],
        "score": F, "freeze": {"at": Q["frozen_at"], "print": Q["fingerprint"][:12], "files": len(Q["files"])},
        "featured": {"date": iso(s["D"]), "creators": [{k: r[k] for k in ("id", "f", "p", "u", "e", "l", "h", "t", "r", "a")} for r in rows], "most_followed": [int(x) for x in mf]},
    }
    (ROOT / "deck" / "src" / "data.json").write_text(json.dumps(deck, separators=(",", ":")))

    # the app can plan for any brief, so it carries every active creator, not only those who fit this one
    D = s["D"]
    everyone = ctx["panel"].active(D)
    if fits == set(int(x) for x in everyone):
        big = s
    else:
        X, u = ctx["panel"].rows(everyone, D)
        Hs = [A.history(int(c), D, D - C.EMBARGO_DAYS) for c in everyone]
        M = np.stack(A.pmap(A.measure, Hs))
        lg = ctx["forecast"](D)
        big = {"D": D, "c": everyone, "u": u, "pred": ctx["planintel"].predict(X, u), "risk": ctx["auditor"].risk(M), "why": ctx["auditor"].reason(M), "M": M,
               "trend": np.array([ctx["exposure"].score(int(c), D, lg) for c in everyone])}
    fc = ctx["scout"].forecast(ctx["counts"], D)
    names = json.loads((C.RESULTS / "topics.json").read_text())
    avoid = {}
    from brief import Fit
    proba = np.load(C.WORK / "proba.npy")[ctx["posts"].index]
    for k in AVOID:
        f = Fit(ctx["posts"], len(ctx["cr"]), proba, [k])
        avoid[k] = [round(f.look(int(c), D)[1], 2) for c in everyone]
    app = {"date": iso(D), "categories": VCATS, "codes": list(CODE.values()), "avoid": avoid,
           "topics": [{"n": t["topic"], "c": VCATS.index(t["category"]) if t["category"] in VCATS else -1, "chance": None if not ok else round(float(p), 2), "g": None if not ok else round(float(g), 2)}
                      for t, ok, p, g in zip(names, fc.ok, fc.chance, fc.growth)],
           "creators": creators(ctx, big), "fits_headset": sorted(code(ctx["cr"], int(c)) for c in s["c"])}
    (ROOT / "app" / "src" / "data.json").write_text(json.dumps(app, separators=(",", ":")))

    key = ctx["cr"][["c", "channel_id", "category", "followers"]].copy()
    key.insert(0, "code", [code(ctx["cr"], int(c)) for c in key.c])
    key.to_csv(C.WORK / "creator_key.csv", index=False)

    # real plans solved in Python, for checking the browser planner
    cases = []
    for q in clean:
        p, fo = ctx["price"][q["c"]], ctx["followers"][q["c"]]
        for lim in (dict(), dict(budget=600_000), dict(budget=1_500_000, max_mega=1)):
            from planner import Limits, solve
            v = PT.value(q["u"], ctx["base_range"], q["pred"], q["trend"], PT.VARIANTS["full"])
            n = solve(v, p, fo, Limits(**lim), np.where(q["risk"] >= PT.BLOCK, 0, 3))
            i = np.flatnonzero(n)
            cases.append({"name": f"{iso(q['D'])} {lim}", "limits": {"budget": lim.get("budget", 1_000_000), "maxMega": lim.get("max_mega", 2)}, "opt": {"caution": PT.CAUTION, "trendSay": PT.TREND_SAY},
                          "python_value": float(v[i, n[i] - 1].sum()),
                          "creators": [{"price": int(p[k]), "followers": float(fo[k]), "expected": q["pred"]["expected"][k].tolist(), "low": q["pred"]["low"][k].tolist(),
                                        "high": q["pred"]["high"][k].tolist(), "trend": float(q["trend"][k]), "cap": 0 if q["risk"][k] >= PT.BLOCK else 3} for k in range(len(p))]})
    (C.WORK / "planner_cases.json").write_text(json.dumps(cases))
    for f in ("deck/src/data.json", "app/src/data.json"):
        print(f, round((ROOT / f).stat().st_size / 1e3), "KB")
    print("active creators", len(everyone), "| fit the headset brief", len(s["c"]), "| draw caught", sum(1 for k, t in draw if k != "clean" and t), "of 10")


if __name__ == "__main__":
    main()
