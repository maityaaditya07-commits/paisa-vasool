"""A closer look at the final result, done after the test. Nothing here feeds back into a model.

    .venv/bin/python tools/analyse.py     writes results/final/analysis.json
"""
import json
import pickle
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "engine"))
import config as C
import plantest as PT
from evaluate import code, iso
from prepare import TEST1
from system import context


def main():
    ctx = context(TEST1)
    out = {"dates": []}
    for s in pickle.load(open(C.WORK / "states_final_clean.pkl", "rb")):
        ch = PT.plans(ctx, s, None)
        S = ctx["panel"].outcome(s["c"], s["D"])
        got = {k: {int(i): float(S[i, n[i] - 1]) for i in np.flatnonzero(n)} for k, n in ch.items()}
        three = ("full", "most_followed", "planner_only")
        shared = set.intersection(*(set(got[k]) for k in three))
        a = s["c"]
        row = {"date": iso(s["D"]), "in_every_plan": [{"creator": code(ctx["cr"], int(a[i])), "earned": {k: got[k][i] for k in three}} for i in shared],
               "total": {k: sum(got[k].values()) for k in three}, "rest": {k: sum(v for i, v in got[k].items() if i not in shared) for k in three},
               "rest_spend": {k: int(sum(ch[k][i] * ctx["price"][a[i]] for i in got[k] if i not in shared)) for k in three},
               "biggest": {k: max(got[k].values()) / sum(got[k].values()) for k in three},
               "plans": {k: [{"creator": code(ctx["cr"], int(a[i])), "band": int(ctx["cr"].band.iat[a[i]]), "posts": int(ch[k][i]), "earned": got[k][i],
                              "expected": float(s["pred"]["expected"][i, ch[k][i] - 1])} for i in got[k]] for k in three}}
        out["dates"].append(row)
    k3 = ("full", "most_followed", "planner_only")
    out["rest_total"] = {k: sum(d["rest"][k] for d in out["dates"]) for k in k3}
    out["rest_spend"] = {k: sum(d["rest_spend"][k] for d in out["dates"]) for k in k3}
    (C.RESULTS / "final" / "analysis.json").write_text(json.dumps(out, indent=1))
    for d in out["dates"]:
        print(d["date"], "shared", [(x["creator"], {k: round(v / 1e6, 2) for k, v in x["earned"].items()}) for x in d["in_every_plan"]],
              "| rest", {k: round(v / 1e6, 2) for k, v in d["rest"].items()}, "spend", d["rest_spend"], "| biggest share", {k: round(v, 2) for k, v in d["biggest"].items()})
        print("    ours", [(p["creator"], p["band"], p["posts"], round(p["earned"] / 1e6, 2), round(p["expected"] / 1e6, 2)) for p in sorted(d["plans"]["full"], key=lambda p: -p["earned"])])
        print("    top ", [(p["creator"], p["band"], p["posts"], round(p["earned"] / 1e6, 2)) for p in d["plans"]["most_followed"]])
    print("REST TOTAL", {k: round(v / 1e6, 2) for k, v in out["rest_total"].items()}, out["rest_spend"])


if __name__ == "__main__":
    main()
