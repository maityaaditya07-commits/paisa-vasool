"""How much each group of clues matters to Influencer Intel, on tuning weeks.
One group at a time is shuffled between posts; the rise in error is its importance.
    .venv/bin/python tools/importance.py     writes results/tune/importance.json"""
import json, sys
from pathlib import Path
import numpy as np, pandas as pd
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "engine"))
import config as C
from features import FEATURES
from intel import Intel, load_rows
from prepare import TEST0, TUNE0

GROUPS = {"How this creator's similar posts did": ["sim_max", "sim_mass", "sim_level", "sim_resid", "sim_resid_sharp", "near_resid", "sim_recent", "sim_length", "length_level", "sim_spread", "sim_length_mass", "tag_level", "tag_max", "sim_mid", "sim_all"],
          "Length of the video": ["dur", "dur_vs_usual"], "How often they post": ["n_prior", "since_last", "gap10", "posts7", "posts28", "posts90", "age_gap", "same_week", "same_week_n"],
          "Recent results": ["l1", "l2", "l3", "l4", "l5", "mean3", "mean5", "mean10", "ew4", "ew12", "ew40", "med20", "med50", "med100", "q25_20", "q75_20", "max10", "min10", "sd10", "sd30", "slope10", "slope20", "usual_log", "resid20_mad", "heat", "like_rate10", "like_rate_shift"],
          "Wording of the caption": ["chars", "words", "caps", "digits", "q", "bang", "hash", "pipe", "emoji", "chars_vs_usual", "part_no"], "Category, weekday and month": ["vcat", "weekday", "month"]}
assert sorted(f for g in GROUPS.values() for f in g) == sorted(FEATURES)
m = load_rows(); i = np.flatnonzero((m.day >= TUNE0) & (m.day < TEST0) & ~m.unseen); rng = np.random.default_rng(3); i = rng.choice(i, 9000, replace=False)
X = pd.read_parquet(C.WORK / "features.parquet", columns=FEATURES).to_numpy(np.float32)[i]; y = m.y.to_numpy()[i]; M = Intel(); base = float(np.abs(y - M.predict(X)[0]).mean()); out = {}
for name, cols in GROUPS.items():
    rise = []
    for r in range(2):
        Z = X.copy(); j = [FEATURES.index(c) for c in cols]; Z[:, j] = Z[rng.permutation(len(Z))][:, j]; rise.append(float(np.abs(y - M.predict(Z)[0]).mean()) - base)
    out[name] = float(np.mean(rise))
res = {"posts": len(i), "error": base, "features": len(FEATURES), "rise_in_error_when_shuffled": dict(sorted(out.items(), key=lambda kv: -kv[1]))}
(C.RESULTS / "tune" / "importance.json").write_text(json.dumps(res, indent=1)); print(json.dumps(res, indent=1))
