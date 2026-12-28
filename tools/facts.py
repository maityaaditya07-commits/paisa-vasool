"""Figures shown on the website, read from the saved results so that nothing is typed by hand.
    .venv/bin/python tools/facts.py     writes app/src/facts.json"""
import json
from pathlib import Path
R = Path(__file__).resolve().parent.parent; J = lambda p: json.loads((R / p).read_text())
I, T, P, RP, S, N, Z = (J(f"results/final/{n}.json") for n in ("intel", "trend", "plan", "plan_repeat", "scorecard", "analysis", "auditor")); D = J("results/data_note.json"); A = J("final_audit/results/robustness.json"); q = A["final"]["clean"]["views"]["as scored"]["against"]
lp = I["later_posts"]; full = P["clean"]["dates"]; rest = [x for d in full for x in d["full_plan"] if x["creator"] != "ST-1499"]
O = {"error_ours": round(lp["model"], 3), "error_usual": round(lp["usual"], 3), "error_cut": round(100 * (1 - lp["model"] / lp["usual"])), "later_posts": lp["posts"], "inside": round(100 * I["ranges_all_posts"]["inside"], 1), "ours_rest": round(N["rest_total"]["full"] / 1e6, 1), "famous_rest": round(N["rest_total"]["most_followed"] / 1e6, 1),
     "lead": round(q["most_followed"]["gain"] / 1e6, 1), "lead_low": round(q["most_followed"]["low"] / 1e6, 1), "lead_high": round(q["most_followed"]["high"] / 1e6, 1), "topics": T["scout"], "topics_last_month": T["last_month"], "caught": Z["mean"]["caught"], "lost": round(RP["money_on_damaged"]["full_by_rule"] / 1e4, 1), "lost_no_agents": round(RP["money_on_damaged"]["planner_only"] / 1e4, 1),
     "points": S["total"], "of": S["of"], "creators": D["creators"], "posts": D["posts"], "windows": D["posts_by_window"]}
(R / "app/src/facts.json").write_text(json.dumps(O)); print(json.dumps(O, indent=1))
