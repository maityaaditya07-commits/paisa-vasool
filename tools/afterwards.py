"""Facts looked at after the final test, so that nothing in the report rests on memory. Nothing here is trained,
chosen or fed back into a model.

    .venv/bin/python tools/afterwards.py     writes results/final/afterwards.json and results/llm_baseline/final_scored.csv
"""
import csv, json, os, pickle, sys, tempfile
from pathlib import Path
os.environ.setdefault("OMP_NUM_THREADS", "1")                     # some steps fork, and a second thread would freeze them
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "engine"))
import numpy as np, pandas as pd
import auditor as A, config as C, evaluate as E, plantest as PT
from brief import HEADSET, LAST
from features import VCATS
from prepare import TEST1, TUNE0
from system import context, get, pools

out, R = {}, C.RESULTS
ctx = context(TEST1); cr, aud = ctx["cr"], ctx["auditor"]; build, held = pools(cr); unseen = np.flatnonzero(cr.unseen.to_numpy())

# 1. The Auditor against a cheat who buys likes as well as views, on the same 20 draws
P, five, kinds = A._P, [], []
for seed in range(9000, 9020):
    H, kind, _ = A.draw(held, TEST1, seed); M = np.stack(A.pmap(A.measure, H))
    for i in np.flatnonzero(kind == "burst"):
        h, was = H[i], P["likes"]; hit = (h.views > 0) & np.isclose(h.views, 5 * P["views"][h.row]) & (P["views"][h.row] > 0)
        P["likes"] = was.copy(); rows = h.row[hit]; P["likes"][rows] = np.where(was[rows] > 0, was[rows] * 5, was[rows]); M[i] = A.measure(h); P["likes"] = was
    top = kind[np.argsort(-aud.risk(M), kind="stable")[:10]]; five.append((top != "clean").sum()); kinds.append([(top == k).sum() for k in ("burst", "gap", "swap")])
out["auditor_if_likes_are_bought_too"] = {"caught": float(np.mean(five)), **dict(zip(("burst", "gap", "swap"), np.mean(kinds, 0).tolist()))}

# 2. The Auditor on creators no part of it has ever seen
d = A.score_draws(aud, unseen, TEST1, list(range(9000, 9020))); out["auditor_on_unseen_creators_only"] = float(np.mean([x["caught"] for x in d]))
posts = ctx["posts"]; day, vc, c = posts.day.to_numpy(), posts.vc.to_numpy(), posts.c.to_numpy()
i = np.flatnonzero((day < TUNE0) & (day >= TUNE0 - 730) & ~cr.unseen.to_numpy()[c] & (vc < len(VCATS))); i = np.random.default_rng(1).choice(i, 160_000, replace=False)
out["auditor_test_pool"] = {"creators": len(held), "whose_posts_the_text_classifier_had_seen": int(np.isin(held, np.unique(c[i])).sum())}

# 3. Where the Auditor overruled the plan outright (80% risk or more), and whether it was right to
solve = lambda s, use, cap: PT.solve(PT.value(s["u"], ctx["base_range"], s["pred"], s["trend"], PT.VARIANTS[use]), ctx["price"][s["c"]], ctx["followers"][s["c"]], ctx["limits"], cap)
block, risk_weight = [], []
for r in ("clean", "planted"):
    for s in pickle.load(open(C.WORK / f"states_final_{r}.pkl", "rb")):
        free = solve(s, "full", np.full(len(s["c"]), 3)); S = ctx["panel"].outcome(s["c"], s["D"])
        for j in np.flatnonzero((free > 0) & (s["risk"] >= PT.BLOCK)):
            block.append({"round": r, "date": E.iso(s["D"]), "creator": E.code(cr, int(s["c"][j])), "risk": round(float(s["risk"][j]), 3), "altered": bool(s["kind"][j] != "clean"), "posts_wanted": int(free[j]), "evidence": E.audit_facts(s["M"][j], s["why"][j])})
        if r == "clean":                                          # 4. did weighing risk change the plan at all?
            cap = np.where(s["risk"] >= PT.BLOCK, 0, np.where(s["risk"] >= PT.DOUBT, 1, 3)); a = solve(s, "full", cap); was, PT.CAUTION = PT.CAUTION, 0.0; b = solve(s, "full", cap); PT.CAUTION = was
            got = lambda n: float(sum(S[q, n[q] - 1] for q in np.flatnonzero(n))); risk_weight.append({"date": E.iso(s["D"]), "same_plan": bool((a == b).all()), "earned": got(a), "earned_ignoring_risk": got(b)})
out["blocked_outright"], out["weighing_risk"] = block, risk_weight

# 5. How firm the win over the language model is: the same interval with 1,000 other seeds, and a longer one
with tempfile.TemporaryDirectory() as tmp:
    C.RESULTS = Path(tmp); (C.RESULTS / "llm_baseline").mkdir(); m = E.intel_rows("final"); s = E.llm_sample(m, "final"); C.RESULTS = R
pred = {a["id"]: float(a["predicted_views"]) for a in json.loads((R / "llm_baseline" / "final_answers.json").read_text())["answers"]}
lm = np.array([np.log((max(pred[q], 0) + 1) / (u + 1)) for q, u in zip(s.id, s.usual)]); y, mid, who, un = s.y.to_numpy(), s.mid.to_numpy(), s.c.to_numpy(), s.unseen.to_numpy()
for name, k in (("later_posts", ~un), ("unseen_creators", un)):
    g, b = np.abs(y - lm)[k] - np.abs(y - mid)[k], who[k]; lows = [E.bootstrap(g, b, seed=q)["low"] for q in range(1000)]; keep, E.BOOT = E.BOOT, 100_000; long = E.bootstrap(g, b, seed=1); E.BOOT = keep
    out.setdefault("language_model_win", {})[name] = {"seeds_where_it_holds": float(np.mean(np.array(lows) > 0)), "low_with_100000_resamples": long["low"], "high_with_100000_resamples": long["high"]}
_, local = np.unique(who, return_inverse=True)                    # a number that only means something inside this file
with open(R / "llm_baseline" / "final_scored.csv", "w", newline="") as f:
    w = csv.writer(f); w.writerow(["id", "creator_in_this_file", "unseen_creator", "usual_views", "actual_log", "ours_log", "language_model_log"])
    for q in np.argsort(s.id.to_numpy()): w.writerow([s.id.iloc[q], int(local[q]) + 1, int(un[q]), int(s.usual.iloc[q]), round(float(y[q]), 5), round(float(mid[q]), 5), round(float(lm[q]), 5)])

# 6. Why ST-1499 passes the fit rule: its latest 20 posts before 1 September, with and without the iPhone tag
D = E.TEST0 + 28; a = np.searchsorted(c, 1499); b = a + np.searchsorted(day[a:np.searchsorted(c, 1500)], D); r = np.arange(b - LAST, b); cols = [VCATS.index(x) for x in HEADSET.categories]; model = get("content")
tags = posts.tags.to_numpy()[r]; bare = np.array([",".join(t for t in g.split(",") if "iphone" not in t.lower()) for g in tags], object); score = lambda g: float(model.proba(posts.title.to_numpy()[r], g, workers=1)[:, cols].sum(1).mean())
exact = pd.Series([t.strip().lower() for g in tags for t in set(g.split(",")) if "iphone" in t.lower()]).value_counts()
out["st_1499"] = {"fit": score(tags), "fit_without_iphone_tags": score(bare), "needed": 0.6, "posts_with_the_tag": {k: int(v) for k, v in exact.items()}}

# 7. What share of each plan one creator made
an = json.loads((R / "final" / "analysis.json").read_text()); top = {k: sum(x["earned"][k] for q in an["dates"] for x in q["in_every_plan"] if x["creator"] == "ST-1499") for k in ("full", "most_followed", "planner_only")}; tot = {k: sum(q["total"][k] for q in an["dates"]) for k in top}
out["share_of_the_total_from_one_creator"] = {k: top[k] / tot[k] for k in top}
# 8. The language model's rulings: was each one right, and did it quote a figure the evidence does not have? The locked guard skips
# figures with a minus sign, so this count reads them too.
import re
def numbers(t): return [(m, abs(float(m.replace(",", "")))) for m in re.findall(r"-?\d[\d,]*(?:\.\d+)?", re.sub(r"[A-Z]{2}-\d{4}", " ", t))]
def rulings(window):
    did, rows, quoted, missing = {(r, E.iso(s["D"])): s for r in ("clean", "planted") for s in pickle.load(open(C.WORK / f"states_{window}_{r}.pkl", "rb"))}, [], 0, 0
    for x in json.loads((R / "settle" / f"{window}_decisions.json").read_text())["decisions"]:
        ev = next(e for q in json.loads((R / "settle" / f"{window}_{x['round']}_packs.json").read_text()) if q["date"] == x["date"] for e in q["doubts"] if e["creator"] == x["creator"])
        have = {v for _, v in numbers(json.dumps(ev))}; have |= {round(v * 100, 6) for v in have if v <= 1}
        for t, v in numbers(x["reason"]): quoted += 1; missing += not any(abs(v - h) < 1e-9 or round(h, len(t.split(".")[1]) if "." in t else 0) == v for h in have)
        s = did[x["round"], x["date"]]; altered = bool(s["kind"][int(np.flatnonzero(s["c"] == x["index"])[0])] != "clean")
        rows.append({"round": x["round"], "date": x["date"], "creator": x["creator"], "decision": x["decision"], "altered": altered, "verdict": "half right" if x["decision"] == "cap" else "right" if (x["decision"] == "drop") == altered else "wrong"})
    return {"rulings": rows, **{k: sum(q["verdict"] == k for q in rows) for k in ("right", "half right", "wrong")}, "dropped_though_honest": sum(q["decision"] == "drop" and not q["altered"] for q in rows), "figures_quoted": quoted, "figures_not_in_the_evidence": missing}
out["language_model_rulings"] = {"practice": rulings("tune"), "final": rulings("final")}
(R / "final" / "afterwards.json").write_text(json.dumps(out, indent=1)); print(json.dumps(out, indent=1))
