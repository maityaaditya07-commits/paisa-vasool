"""Run the whole audit again and compare every number with the saved results.
   .venv/bin/python final_audit/run_audit.py            about 15 minutes on a laptop. Run reproduce.py first: it prepares the data. Needs Node 24 too.
   .venv/bin/python final_audit/run_audit.py --tests    the tests only
Reads the locked engine, models and results; writes only inside final_audit/."""
import json, math, os, shutil, subprocess, sys, tempfile, time
from pathlib import Path
R = Path(__file__).resolve().parent; PY = sys.executable; ENV = {**os.environ, "PYTHONWARNINGS": "ignore", "OMP_NUM_THREADS": "1", "MPLCONFIGDIR": str(R / "work" / "mpl")}
STEPS = [["a1_collect.py", "posts"], ["a1_collect.py", "plan", "tune"], ["a1_collect.py", "plan", "final"], ["a2_leakage.py"], ["a3_briefs.py", "tune"], ["a3_briefs.py", "final"], ["b1_robustness.py"], ["b2_calibration.py"], ["b3_selection.py"], ["a4_auditor.py", "fit"], ["a4_auditor.py", "choose"], ["a4_auditor.py", "test"], ["a4_auditor.py", "sweep"], ["b4_auditor.py"], ["b5_agents.py"], ["c1_planner.py"], ["c2_browser_planner.mjs"], ["c3_before_after.py"], ["c4_hundred.py"], ["d1_metrics.py"], ["d2_papers.py"]]
SKIP = {"seconds"}
def differ(a, b, p=""):
    if isinstance(a, dict) and isinstance(b, dict): return [d for k in a.keys() | b.keys() if k not in SKIP for d in (differ(a[k], b[k], f"{p}.{k}") if k in a and k in b else [f"{p}.{k} missing"])]
    if isinstance(a, list) and isinstance(b, list): return [f"{p} length"] if len(a) != len(b) else [d for i, (x, y) in enumerate(zip(a, b)) for d in differ(x, y, f"{p}[{i}]")]
    if isinstance(a, (int, float)) and isinstance(b, (int, float)): return [] if math.isclose(a, b, rel_tol=1e-6, abs_tol=1e-9) else [f"{p}: {a} saved, {b} now"]
    return [] if a == b else [f"{p}: {a!r} saved, {b!r} now"]
RUN = "import sys; sys.path.insert(0, {e!r}); import pathlib, config; config.RESULTS = pathlib.Path({r!r}); import evaluate; evaluate.plan_propose({w!r}, {k!r})"
def practice_states():
    """What each agent said on every plan date. reproduce.py makes the final ones; the practice ones are made here. results/ is copied first, so nothing in it changes."""
    P = R.parent; need = [(w, k) for w in ("tune", "final") for k in ("clean", "planted") if not (P / "data" / "work" / f"states_{w}_{k}.pkl").exists()]
    if not need: return
    with tempfile.TemporaryDirectory() as tmp:
        c = os.path.join(tmp, "results"); shutil.copytree(P / "results", c)
        for i in range(0, len(need), 2):
            runs = [subprocess.Popen([PY, "-c", RUN.format(e=str(P / "engine"), r=c, w=w, k=k)], env=ENV, cwd=P, stdout=subprocess.DEVNULL) for w, k in need[i:i + 2]]
            if any([q.wait() for q in runs]): raise SystemExit("Could not prepare the plan dates. Run reproduce.py first.")
    print("  prepared:", ", ".join(" ".join(x) for x in need), flush=True)
def main():
    t0 = time.time(); (R / "work").mkdir(exist_ok=True); practice_states()
    if "--tests" not in sys.argv:
        files = sorted((R / "results").glob("*.json")); saved = {f.name: json.loads(f.read_text()) for f in files}
        for s in STEPS:
            t = time.time(); p = subprocess.run((["node"] if s[0].endswith(".mjs") else [PY]) + [str(R / "code" / s[0]), *s[1:]], env=ENV, capture_output=True, text=True)
            if p.returncode: raise SystemExit(f"{' '.join(s)} failed\n{p.stderr[-1500:]}")
            print(f"  done: {' '.join(s)}  {time.time() - t:.0f} s", flush=True)
        bad = [d for n, a in saved.items() for d in differ(a, json.loads((R / "results" / n).read_text()), n)]; print("\n".join(bad[:15])); print("Every audit number matches" if not bad else f"{len(bad)} numbers differ", f"({len(saved)} files, {time.time() - t0:.0f} seconds)")
        if bad: return 1
    slow = "whole_plan"; runs = [subprocess.Popen([PY, "-m", "pytest", "-q", "-p", "no:cacheprovider", str(R / "tests"), "-k", k], env=ENV) for k in (slow, f"not ({slow})")]      # two halves side by side
    return max(q.wait() for q in runs)
if __name__ == "__main__": sys.exit(main())
