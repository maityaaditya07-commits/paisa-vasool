"""Shared helpers for the audit. Reads the locked engine and models; never writes to them."""
import json, os, sys
from pathlib import Path
os.environ.setdefault("OMP_NUM_THREADS", "1")            # some steps fork, and a second thread would freeze them
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "engine"))
AUDIT, WORK = ROOT / "final_audit", ROOT / "final_audit" / "work"
OUT = AUDIT / "results"
WORK.mkdir(exist_ok=True); OUT.mkdir(exist_ok=True); (AUDIT / "plots").mkdir(exist_ok=True)

def save(name, obj):
    (OUT / f"{name}.json").write_text(json.dumps(obj, indent=1, ensure_ascii=False, default=lambda x: x.tolist() if hasattr(x, "tolist") else str(x)))
    print("saved", name)
def load(name): return json.loads((OUT / f"{name}.json").read_text())
