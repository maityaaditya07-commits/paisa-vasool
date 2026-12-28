"""Every final-test prediction in one small file, so the headline errors can be checked without the data.
    .venv/bin/python tools/predictions.py     writes results/final/predictions.csv.gz
Columns: creator code, date, whether the creator was kept out of training, usual result, our prediction with its
low and high, and what the post went on to earn. All in views."""
import json, os, sys
from pathlib import Path
os.environ.setdefault("OMP_NUM_THREADS", "3")
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "engine"))
import numpy as np, pandas as pd
import config as C
from evaluate import code, intel_rows, iso

m, cr = intel_rows("final"), pd.read_parquet(C.WORK / "creators.parquet")
back = lambda v: np.maximum(np.exp(v) * (m.usual + 1) - 1, 0)
out = pd.DataFrame({"creator": [code(cr, int(c)) for c in m.c], "date": [iso(int(d)) for d in m.day], "unseen": m.unseen.astype(int).to_numpy(), "usual": m.usual.to_numpy(),
                    "predicted": back(m.mid).round(1).to_numpy(), "low": back(m.lo).round(1).to_numpy(), "high": back(m.hi).round(1).to_numpy(), "earned": back(m.y).round().astype(int).to_numpy()}).sort_values(["date", "creator"])
f = C.RESULTS / "final" / "predictions.csv.gz"; out.to_csv(f, index=False, compression={"method": "gzip", "mtime": 0})

# read it back and work the errors out again from the file alone
d = pd.read_csv(f); L = lambda x: np.log((x + 1) / (d.usual + 1)); e, saved = (L(d.predicted) - L(d.earned)).abs(), json.loads((C.RESULTS / "final" / "intel.json").read_text())
for name, k in (("later_posts", d.unseen == 0), ("unseen_creators", d.unseen == 1)):
    print(f"{name}: {k.sum()} posts, error {e[k].mean():.4f} from the file, {saved[name]['model']:.4f} saved; usual {L(d.earned)[k].abs().mean():.4f}, {saved[name]['usual']:.4f} saved")
    assert abs(e[k].mean() - saved[name]["model"]) < 5e-4
print(f"inside the range: {((d.earned >= d.low) & (d.earned <= d.high)).mean():.4f} from the file, {saved['ranges_all_posts']['inside']:.4f} saved;", f.stat().st_size // 1024, "KB")
