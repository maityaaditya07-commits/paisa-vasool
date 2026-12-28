"""How long loading and one plan take on this machine. Adds both to results/running_cost.json.
    .venv/bin/python tools/timing.py"""
import json, os, sys, time
from pathlib import Path
os.environ.setdefault("OMP_NUM_THREADS", "2")
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "engine"))
start = time.perf_counter()
import numpy as np
import config as C, plantest as PT
from prepare import TEST0, TEST1
from system import context

ctx = context(TEST1)
load = time.perf_counter() - start
D = TEST0 + 28                                   # 1 September 2019, the plan shown in the deck and the app
runs = []
for _ in range(5):
    t = time.perf_counter()
    s = PT.propose(ctx, D, None)                 # predict, audit and look up topics for every creator that fits
    cap = np.where(s["risk"] >= PT.BLOCK, 0, np.where(s["risk"] >= PT.DOUBT, 1, 3))
    n = PT.solve(PT.value(s["u"], ctx["base_range"], s["pred"], s["trend"], PT.VARIANTS["full"]), ctx["price"][s["c"]], ctx["followers"][s["c"]], ctx["limits"], cap)
    runs.append(time.perf_counter() - t)
f = C.RESULTS / "running_cost.json"
r = {**(json.loads(f.read_text()) if f.exists() else {}), "load_seconds": round(load, 1), "plan_seconds": round(float(np.median(runs)), 1),
     "plan_seconds_each": [round(x, 2) for x in runs], "creators_considered": int(len(s["c"])), "spend_check": int((n * ctx["price"][s["c"]]).sum())}
f.write_text(json.dumps(r, indent=1))
print({k: r[k] for k in ("load_seconds", "plan_seconds", "plan_seconds_each", "creators_considered", "spend_check")})
