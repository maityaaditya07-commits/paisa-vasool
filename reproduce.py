"""Rebuild every test result from the locked models and the saved language model answers,
then compare each number with the results in this repository.

    .venv/bin/python reproduce.py            5 to 7 minutes; the first run also downloads 470 MB of data
    .venv/bin/python reproduce.py --all      trains every model again as well (about 20 minutes)

Needs macOS or Linux. A download that is cut off carries on where it stopped when you run this again.
`--all` sets the locked models aside, tests the new ones, and puts the locked ones back.
The language model steps cannot be repeated word for word, so their recorded answers are used.
"""
from __future__ import annotations

import json
import math
import os
import shutil
import signal
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PY, ENGINE, SAVED = sys.executable, ROOT / "engine", ROOT / "results"
WORK = ROOT / "data" / "work"
RUN = "import sys; sys.path.insert(0, {e!r}); import pathlib, config, freeze; {o} config.RESULTS = pathlib.Path({r!r}); sys.argv = ['evaluate.py'] + {a!r}; import runpy; runpy.run_path({f!r}, run_name='__main__')"


# This step predicts inside forked workers. If its parent has already used a second thread, the workers
# wait forever for a thread pool that was not copied to them, so it must run on one thread.
ONE_THREAD = {"plan-repeat"}


def step(jobs: list[tuple[str, list[str]]], threads: int = 2, minutes: float = 30, show: bool = False) -> None:
    """Run independent commands side by side. Stop with a message if one fails or never finishes."""
    env = lambda name: {**os.environ, "OMP_NUM_THREADS": "1" if name in ONE_THREAD else str(threads), "PYTHONWARNINGS": "ignore"}
    # each command gets its own process group, so nothing it started is left running
    live = [(n, subprocess.Popen(c, cwd=ROOT, env=env(n), stdout=None if show else subprocess.DEVNULL, stderr=None if show else subprocess.PIPE, text=True, start_new_session=True)) for n, c in jobs]
    end = time.time() + 60 * minutes
    try:
        for name, p in live:
            try:
                _, err = p.communicate(timeout=max(1, end - time.time()))
            except subprocess.TimeoutExpired:
                raise SystemExit(f"{name} did not finish within {minutes:g} minutes")
            if p.returncode:
                raise SystemExit(f"{name} failed\n{(err or '')[-1500:]}")
            print("  done:", name, flush=True)
    finally:
        for _, p in live:
            if p.poll() is None:
                os.killpg(p.pid, signal.SIGKILL)


def engine(name: str, *args: str) -> tuple[str, list[str]]:
    return " ".join([name, *args]), [PY, str(ENGINE / name), *args]


def differences(a, b, path="") -> list[str]:
    if isinstance(a, dict) and isinstance(b, dict):
        return [d for k in sorted(a.keys() | b.keys()) if k != "seconds" for d in (differences(a[k], b[k], f"{path}.{k}") if k in a and k in b else [f"{path}.{k} missing"])]
    if isinstance(a, list) and isinstance(b, list):
        return [f"{path} length"] if len(a) != len(b) else [d for i, (x, y) in enumerate(zip(a, b)) for d in differences(x, y, f"{path}[{i}]")]
    if isinstance(a, (int, float)) and isinstance(b, (int, float)) and not isinstance(a, bool):
        return [] if math.isclose(a, b, rel_tol=1e-6, abs_tol=1e-9) else [f"{path}: {a} saved, {b} now"]
    return [] if a == b else [f"{path}: {a!r} saved, {b!r} now"]


SCORE = """import sys; sys.path.insert(0, {e!r})
import numpy as np, config as C, trend
from features import load
from system import get
posts, _ = load()
np.save(C.WORK / "proba.npy", get("content").proba(posts.title.to_numpy(), posts.tags.to_numpy()))
trend.topic_pairs(posts, trend.load_topics())"""


def get_data() -> None:
    """Download the data and prepare it. Nothing is trained here."""
    print("Downloading and preparing the data")
    f = SAVED / "data_note.json"
    locked = f.read_bytes()
    try:
        step([engine("fetch_data.py")], 4, minutes=240, show=True)   # 470 MB: progress on screen, and time for a slow line
        for name in ("prepare.py", "features.py"):
            step([engine(name)], 4)
        new = json.loads(f.read_text())
    finally:                                                         # preparing the data writes the note again; the locked one always comes back
        f.write_bytes(locked)
    old = json.loads(locked)                                         # apart from how long it took, both must say the same
    if {**old, "seconds": 0} != {**new, "seconds": 0}:
        raise SystemExit("The downloaded data is not the data this project was built on: " + "; ".join(differences({**old, "seconds": 0}, {**new, "seconds": 0})[:4]))


def changed_since_lock() -> list[str]:
    sys.path.insert(0, str(ENGINE))
    import freeze
    was, now = json.loads((SAVED / "freeze.json").read_text())["files"], freeze.fingerprint()
    return sorted(k for k in was.keys() | now.keys() if was.get(k) != now.get(k))


ASIDE = ROOT / "data" / "locked"


def put_back() -> None:
    """Bring the locked files back after --all, also when an earlier --all was cut off."""
    if ASIDE.exists():
        for f in [f for f in ASIDE.rglob("*") if f.is_file()]:
            shutil.copy2(f, ROOT / f.relative_to(ASIDE))
        shutil.rmtree(ASIDE)
        if not (ROOT / "data" / "locked.whole").exists():             # caption scores made by the retrained model, not the locked one
            for n in ("proba.npy", "topic_pairs.npz"):
                (WORK / n).unlink(missing_ok=True)
        (ROOT / "data" / "locked.whole").unlink(missing_ok=True)


def set_aside() -> None:
    """Training writes over the locked models, so they are kept safe first."""
    part = ASIDE.with_name("locked.part")
    shutil.rmtree(part, ignore_errors=True)
    for k in json.loads((SAVED / "freeze.json").read_text())["files"]:
        if not k.startswith("engine/") and (ROOT / k).exists():
            (part / k).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(ROOT / k, part / k)
    if all((part / "data" / "work" / n).exists() for n in ("proba.npy", "topic_pairs.npz")):
        (ROOT / "data" / "locked.whole").touch()
    part.rename(ASIDE)                                               # complete, or not there at all


def train() -> None:
    get_data()
    print("Training")
    step([engine("intel.py", p) for p in ("mid0", "mid1", "mid2")])
    step([engine("intel.py", p) for p in ("lo", "hi", "short")])
    step([engine("intel.py", "join"), engine("system.py", "content")])
    step([engine("system.py", "topics")], 1)
    step([engine("system.py", "trend")])                              # these two build the same file when it is missing, so one goes first
    step([engine("system.py", "plan")])
    step([engine("system.py", "auditor")])


def main() -> int:
    t0, unlock = time.time(), ""
    put_back()
    (ROOT / "models" / ".DS_Store").unlink(missing_ok=True)          # Finder leaves these behind, and the lock would count them
    if "--all" in sys.argv:
        set_aside()
        train()
        print("The models were trained again and come out slightly different, so the lock is not checked in this mode.")
        unlock = "freeze.verify = lambda: None;"
    else:
        if not (WORK / "topic_pairs.npz").exists():
            get_data()
            step([("caption scores from the locked model", [PY, "-c", SCORE.format(e=str(ENGINE))])], 4)
        moved = changed_since_lock()
        if [k for k in moved if not k.startswith("data/work/")]:
            raise SystemExit("Code or models have changed since the lock: " + ", ".join(moved))
        if moved:
            # topic_pairs.npz lists each post's topics in an order Python shuffles on every run; the counts do not depend on it.
            # Other processors or library versions can also change last digits in the other data files.
            print("Code and models are the locked ones. Rebuilt data files with other bytes than the locked copy:", ", ".join(k.split("/")[-1] for k in moved) + ". The comparison below is the check")
            unlock = "freeze.verify = lambda: None;"
        else:
            print("Code, models and data are the locked ones")
    with tempfile.TemporaryDirectory() as tmp:
        fresh = Path(tmp) / "results"
        shutil.copytree(SAVED, fresh, ignore=shutil.ignore_patterns("final", "tune"))
        ev = lambda *a: (" ".join(a), [PY, "-c", RUN.format(e=str(ENGINE), o=unlock, r=str(fresh), a=["final", *a], f=str(ENGINE / "evaluate.py"))])
        print("Running the final test again")
        step([ev("intel"), ev("trend"), ev("auditor")], minutes=10)
        step([ev("plan-propose", "clean"), ev("plan-propose", "planted")], minutes=10)
        step([ev("plan"), ev("plan-repeat")], minutes=10)
        step([("closer look", [PY, "-c", RUN.format(e=str(ENGINE), o=unlock, r=str(fresh), a=[], f=str(ROOT / "tools" / "analyse.py"))])], minutes=10)
        step([ev("score")], minutes=10)
        bad, n = [], 0
        for name in ("intel", "trend", "auditor", "plan", "plan_repeat", "analysis", "scorecard"):
            a, b = (json.loads((d / "final" / f"{name}.json").read_text()) for d in (SAVED, fresh))
            d = differences(a, b, name)
            n += 1
            bad += d
            print(f"  {name}: {'matches' if not d else f'{len(d)} differences'}")
        s = json.loads((fresh / "final" / "scorecard.json").read_text())
    print(f"\nScore under the brief's rules: {s['total']:g} of {s['of']}")
    for d in bad[:12]:
        print("  ", d)
    print(f"{'Every number matches the saved results' if not bad else 'Some numbers differ'} ({n} files, {time.time() - t0:.0f} seconds)")
    return 1 if bad and "--all" not in sys.argv else 0


if __name__ == "__main__":
    for s in (signal.SIGTERM, signal.SIGHUP):                         # closing the terminal must also stop the training and restore the models
        signal.signal(s, lambda *_: sys.exit(1))
    try:
        code = main()
    finally:
        put_back()
    sys.exit(code)
