"""Measure every scenario on every creator once.   python a4_auditor.py fit|choose|test
fit     two thirds of the Auditor's training creators, on the day tuning starts: trains the wider detector
choose  the other third, on the day the final test starts: picks thresholds (these creators train nothing here)
test    creators the locked Auditor never learned from, at the end of the final test
sweep   300 of the test creators, deleting from 10% to 50% of the history"""
import sys
from common import *
import numpy as np, scenarios as S, auditor as A, config as C
from system import truncated, pools
from prepare import TUNE0, TEST0, TEST1
what = sys.argv[1]; until = {"fit": TUNE0, "choose": TEST0, "test": TEST1, "sweep": TEST1}[what]; posts, cr, proba, _ = truncated(until); S.ready(posts, cr, proba)
build, held = pools(cr); p = np.random.default_rng(C.SEED + 2).permutation(build); q = len(p) // 3; ids = {"fit": p[q:], "choose": p[:q], "test": held, "sweep": np.sort(np.random.default_rng(C.SEED + 3).choice(held, 300, replace=False))}[what]; KIND = {f"{x:.0%} deleted": ("gap", S.deleted(x), 1) for x in (.1, .15, .2, .25, .3, 1 / 3, .36, .4, .5)} if what == "sweep" else S.KIND; names = [k for k, v in KIND.items() if what != "fit" or v[2]]
def job(c):
    rng = np.random.default_rng([C.SEED, int(c), {"fit": 1, "choose": 2, "test": 3, "sweep": 4}[what]]); h = S.base(int(c), until); out = []
    if len(h.day) < 30: return out
    out.append((int(c), "untouched", S.look(h), A.rule_of_thumb(h)))
    for n in names:
        x = KIND[n][1](h, rng, A.unrelated(int(c), ids, rng, until))
        if x is not None and len(x.day) >= 20: out.append((int(c), n, S.look(x), A.rule_of_thumb(x)))
    return out
rows = [r for part in A.pmap(job, [int(c) for c in ids], workers=4, chunk=4) for r in part]; np.savez(WORK / f"auditor_{what}.npz", c=[r[0] for r in rows], kind=[r[1] for r in rows], X=np.stack([r[2] for r in rows]), rule=[r[3] for r in rows]); print(what, len(ids), "creators", len(rows), "histories")
