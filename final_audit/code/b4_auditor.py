"""How good is the Campaign Auditor, and whom does it wrongly reject? Synthetic tampering only.
locked     the Auditor in the submission
same, refit   the same design trained on two thirds of its creators, so that thresholds can be chosen on creators it has not seen
wider      the same method with eight more measurements, also trained on more kinds of tampering. A proposal, not part of the submission"""
from common import *
import numpy as np, pandas as pd, auditor as A, pickle, scenarios as S, config as C
from system import get, truncated, pools
from sklearn.ensemble import HistGradientBoostingClassifier as HGB
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
Z = {w: np.load(WORK / f"auditor_{w}.npz") for w in ("fit", "choose", "test")}; N0 = len(A.COLS); BRIEF = [k for k in S.KIND if "the brief's" in k]; R = {"note": "every tampered record is one we altered ourselves; untouched means we did not alter it, not that it is proven honest"}
def train(kinds, cols, seed0=0):
    z = Z["fit"]; k = z["kind"]; use = np.isin(k, ["untouched", *kinds]); X, y = z["X"][use][:, cols], k[use] != "untouched"; w = np.where(y, .2 * (~y).sum() / y.sum() / .8, 1.0)        # one record in five tampered, as in the brief's draws
    m = [HGB(max_iter=200, learning_rate=.05, max_leaf_nodes=15, min_samples_leaf=25, l2_regularization=5, max_features=.5, random_state=s).fit(X, y, sample_weight=w) for s in range(3)]; return lambda X: np.mean([q.predict_proba(X[:, cols])[:, 1] for q in m], 0)
lock = get("auditor"); base = np.arange(N0); wide = np.arange(N0 + len(S.EXTRA)); trained = [k for k, v in S.KIND.items() if v[2]]; ONLY_WIDER = [k for k in trained if k not in BRIEF]; NEITHER = [k for k in S.KIND if k not in trained]
D = {"locked": lambda X: lock.risk(X[:, :N0]), "same, refit": train(BRIEF, base), "wider": train(trained, wide)}; risk = {d: {w: f(Z[w]["X"]) for w in ("choose", "test")} for d, f in D.items()}
rule = {w: Z[w]["rule"] for w in ("choose", "test")}
def scores(r, w, t, kinds):
    k = Z[w]["kind"]; clean = r[k == "untouched"]; fpr = float((clean >= t).mean()); per = {n: float((r[k == n] >= t).mean()) for n in kinds}; rec = float(np.mean([(r[k == n] >= t).mean() for n in kinds])); tp, fp, fn, tn = .2 * rec, .8 * fpr, .2 * (1 - rec), .8 * (1 - fpr); pr = tp / max(tp + fp, 1e-9)
    return {"threshold": float(t), "accuracy": tp + tn, "precision": pr, "recall": rec, "f1": 2 * pr * rec / max(pr + rec, 1e-9), "false_positive_rate": fpr, "false_negative_rate": 1 - rec, "untouched_records": int(len(clean)), "untouched_flagged": int((clean >= t).sum()), "caught_by_kind": per}
R["assumes"] = "accuracy, precision and F1 are stated for a world where one record in five is tampered, the brief's own share; precision falls if tampering is rarer"
grid = np.round(np.arange(.05, .96, .05), 2)
R["thresholds_on_practice_weeks"] = {d: [{q: v for q, v in scores(risk[d]["choose"], "choose", t, BRIEF).items() if q != "caught_by_kind"} for t in grid] for d in ("same, refit", "wider")}
pick = {}
for d in ("same, refit", "wider"):                               # chosen on practice weeks only: doubt = lowest cut that flags at most 5% of untouched records; block = at most 1%
    c = risk[d]["choose"][Z["choose"]["kind"] == "untouched"]; f = np.round(np.arange(.02, 1, .01), 2); pick[d] = {"doubt": float(next(t for t in f if (c >= t).mean() <= .05)), "block": float(next(t for t in f if (c >= t).mean() <= .01)), "best_f1": float(max(f, key=lambda t: scores(risk[d]["choose"], "choose", t, BRIEF)["f1"]))}
pick["locked"] = {"doubt": .40, "block": .80}; R["thresholds"] = pick
GROUPS = {"the brief's three kinds": BRIEF, "kinds only the wider version was trained on": ONLY_WIDER, "kinds neither was trained on": NEITHER, "all kinds": list(S.KIND)}; R["kinds"] = {k: v for k, v in GROUPS.items() if k != "all kinds"}
R["final"] = {d: {name: {g: scores(risk[d]["test"], "test", t, ks) for g, ks in GROUPS.items()} for name, t in pick[d].items()} for d in D}
# the same comparison with both set to exactly the same false alarm rate
R["at_equal_false_alarms"] = {}
for f_ in (.02, .038, .05): R["at_equal_false_alarms"][str(f_)] = {d: {g: scores(risk[d]["test"], "test", float(np.quantile(risk[d]["test"][Z["test"]["kind"] == "untouched"], 1 - f_)), ks)["recall"] for g, ks in GROUPS.items()} for d in ("locked", "wider")}
z_ = np.load(WORK / "auditor_sweep.npz"); R["share_deleted"] = {n: {d: float((D[d](z_["X"][z_["kind"] == n]) >= pick[d]["doubt"]).mean()) for d in ("locked", "wider")} for n in sorted(map(str, set(z_["kind"]) - {"untouched"}))}
# the jump rule given the same false alarm rate as the locked doubt line
k = Z["test"]["kind"]; fp = R["final"]["locked"]["doubt"]["all kinds"]["false_positive_rate"]; cut = float(np.quantile(rule["test"][k == "untouched"], 1 - fp)); R["final"]["jump rule at the same false alarm rate"] = {"doubt": {g: scores(rule["test"], "test", cut, ks) for g, ks in GROUPS.items()}}
# the brief's own draws, counted per creator: the top ten of 50 are flagged, so false alarms = misses
R["read_this_first"] = "the honest false alarm rate is the one on test creators (untouched_flagged); the lower rate on plan dates includes creators whose untouched records the Auditor was trained on"
_cr = pd.read_parquet(C.WORK / "creators.parquet"); _u = _cr.unseen.to_numpy()[Z["test"]["c"]] & (Z["test"]["kind"] == "untouched"); R["untouched_unseen_creators"] = {"creators": int(_u.sum()), "flagged": float((risk["locked"]["test"][_u] >= .4).mean()), "blocked": float((risk["locked"]["test"][_u] >= .8).mean())}; print("unseen only", R["untouched_unseen_creators"])
posts, cr, proba, _ = truncated(E1 := __import__("prepare").TEST1); A.prepare(posts, cr, proba); _, held = pools(cr); TT = []
for s in range(9000, 9020): H, kd, _ = A.draw(held, E1, s); r = lock.risk(np.stack(A.pmap(A.measure, H))); TT.append((r, kd != "clean"))
r, y = np.concatenate([a for a, _ in TT]), np.concatenate([b for _, b in TT]); top = np.concatenate([np.isin(np.arange(50), np.argsort(-a, kind="stable")[:10]) for a, _ in TT])
def pr(f): tp, fp, fn, tn = int((f & y).sum()), int((f & ~y).sum()), int((~f & y).sum()), int((~f & ~y).sum()); p, q = tp / max(tp + fp, 1), tp / (tp + fn); return {"caught": tp, "missed": fn, "false_alarms": fp, "correctly_passed": tn, "accuracy": (tp + tn) / len(y), "precision": p, "recall": q, "f1": 2 * p * q / (p + q), "false_positive_rate": fp / (fp + tn), "false_negative_rate": fn / (tp + fn)}
R["brief_draws_locked"] = {"creators": len(y), "tampered": int(y.sum()), "ten least trusted": pr(top), "risk of 40% or more": pr(r >= .4), "risk of 80% or more": pr(r >= .8)}
# untouched creators who could really have been bought on the plan dates
R["untouched_creators_on_plan_dates"] = {}
for w, n in (("final", "final"), ("tune", "practice")):
    st = pickle.load(open(C.WORK / f"states_{w}_clean.pkl", "rb")); a = np.concatenate([s["risk"] for s in st]); c = np.concatenate([s["c"] for s in st]); new = np.isin(c, held); R["untouched_creators_on_plan_dates"][n] = {"flagged_among_creators_the_auditor_never_trained_on": float((a[new] >= .4).mean()), "flagged_among_creators_it_trained_on": float((a[~new] >= .4).mean()), "creator_dates_of_creators_it_never_trained_on": int(new.sum()), "creator_dates": len(a), "creators": len(set(c)), "doubted_40_to_80": float(((a >= .4) & (a < .8)).mean()), "blocked_80_or_more": float((a >= .8).mean()), "creators_ever_doubted_or_blocked": int(len(set(c[a >= .4]))), "creators_ever_blocked": int(len(set(c[a >= .8])))}
rp = json.loads((C.RESULTS / "final" / "plan_repeat.json").read_text()); R["money"] = {"plans": rp["draws"], "rupees_per_plan": 1000000, "to_tampered_creators": rp["money_on_damaged"], "views_per_plan": rp["earned"], "auditor_gain_views": rp["auditor_gain"], "standard_error": rp["auditor_gain_se"], "note": "a tampered creator's posts are counted as earning nothing, as the brief asks"}
save("auditor", R)
for d, v in R["final"].items():
    for n, x in v.items():
        for s_, q in x.items(): print(f"{d:40s}{n:8s}{s_:26s} t={q['threshold']:.2f} P {q['precision']:.2f} R {q['recall']:.2f} F1 {q['f1']:.2f} FPR {q['false_positive_rate']:.3f} acc {q['accuracy']:.2f}")
print(pick); print("by kind (locked .4, wider doubt, jump)"); [print(f"{n:55s}", *(f"{R['final'][d]['doubt']['all kinds']['caught_by_kind'][n]:.2f}" for d in ("locked", "wider", "jump rule at the same false alarm rate"))) for n in S.KIND]; print(json.dumps(R["brief_draws_locked"])); print(R["untouched_creators_on_plan_dates"]); print(R["money"])
print("groups", {d: {g: round(q["recall"], 3) for g, q in R["final"][d]["doubt"].items()} for d in ("locked", "wider")}); print("equal", R["at_equal_false_alarms"]["0.038"]); print("sweep", R["share_deleted"])
names = BRIEF + ONLY_WIDER + NEITHER; yy = np.arange(len(names)) + np.repeat([0, .8, 1.6], [len(BRIEF), len(ONLY_WIDER), len(NEITHER)]); fig, ax = plt.subplots(1, 2, figsize=(13, 5.6), gridspec_kw={"width_ratios": [1.5, 1]})
for i, (d, col, lab) in enumerate((("locked", "#1F3BC2", "Auditor in the submission"), ("wider", "#C8932B", "Wider version (not adopted)"))): ax[0].barh(yy + (i - .5) * .36, [R["final"][d]["doubt"]["all kinds"]["caught_by_kind"][n] for n in names], .34, color=col, label=f"{lab}: {100 * R['final'][d]['doubt']['all kinds']['false_positive_rate']:.1f}% false alarms")
for y_, t_ in ((-.72, "Both trained on these"), (len(BRIEF) + .08, "Only the wider version trained on these"), (len(BRIEF) + len(ONLY_WIDER) + .88, "Neither trained on these")): ax[0].text(0, y_, t_, fontsize=8.5, fontweight="bold", va="center")
ax[0].set_yticks(yy, names, fontsize=8); ax[0].set_ylim(yy[-1] + .7, -1.1); ax[0].set_xlabel("share caught"); ax[0].legend(frameon=False, fontsize=8, loc="upper center", bbox_to_anchor=(.35, -.09), ncol=2)
q_ = sorted([(float(n.split("%")[0]), v) for n, v in R["share_deleted"].items()], key=lambda x: x[0]); [ax[1].plot([a for a, _ in q_], [100 * v[d] for _, v in q_], "o-", color=c_, label=l_) for d, c_, l_ in (("locked", "#1F3BC2", "Auditor in the submission"), ("wider", "#C8932B", "Wider version"))]; ax[1].axvline(33.3, color="#777", ls="--", lw=.8); ax[1].text(33.9, 3, "the brief's third", fontsize=8); ax[1].set_xlabel("% of the history deleted"); ax[1].set_ylabel("% caught"); ax[1].set_title("Each learned the smallest gap it was shown", loc="left", fontsize=11); ax[1].legend(frameon=False, fontsize=8)
for a in ax: a.spines[["top", "right"]].set_visible(False)
fig.tight_layout(); fig.savefig(AUDIT / "plots/auditor.png", dpi=150)
