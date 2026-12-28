"""Lock the code and models before the final test.

    python3 engine/freeze.py write     record a fingerprint of everything that affects results
    python3 engine/freeze.py verify    stop if anything changed since

evaluate.py calls verify() before every final run, so the final test cannot be run
with code that was changed after the lock.
"""
from __future__ import annotations

import hashlib
import json
import sys
from datetime import datetime, timezone

import config as C

F = C.RESULTS / "freeze.json"
WATCH = ["engine/*.py", "models/*", "results/topics.json", "results/data_note.json", "results/unseen_creators.txt",
         "results/llm_baseline/prompt.txt", "results/settle/prompt.txt", "data/work/posts.parquet", "data/work/creators.parquet",
         "data/work/features*.parquet", "data/work/proba.npy", "data/work/topic_pairs.npz"]


def fingerprint() -> dict[str, str]:
    files = sorted({f for w in WATCH for f in C.ROOT.glob(w) if f.is_file()})
    return {str(f.relative_to(C.ROOT)): hashlib.sha256(f.read_bytes()).hexdigest() for f in files}


def verify() -> None:
    if not F.exists():
        raise SystemExit("Nothing is frozen yet. Run: python3 engine/freeze.py write")
    was, now = json.loads(F.read_text())["files"], fingerprint()
    changed = sorted(k for k in was.keys() | now.keys() if was.get(k) != now.get(k))
    if changed:
        raise SystemExit("Changed since the freeze: " + ", ".join(changed))


if __name__ == "__main__":
    if sys.argv[1] == "write":
        files = fingerprint()
        whole = hashlib.sha256(json.dumps(files, sort_keys=True).encode()).hexdigest()
        F.write_text(json.dumps({"frozen_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                                 "fingerprint": whole, "files": files}, indent=1))
        print("frozen", whole[:16], len(files), "files")
    else:
        verify()
        print("unchanged since the freeze")
