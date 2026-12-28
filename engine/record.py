"""File the language model's answers in the results folder, checked and ready to score.

    python3 engine/record.py baseline <window> <workflow output> <model name>
    python3 engine/record.py settle   <window> <workflow output> <model name>
"""
from __future__ import annotations

import json
import re
import sys

import config as C
from guard import invented


def read(path: str):
    text = open(path).read()
    try:
        d = json.loads(text)
    except json.JSONDecodeError:
        d = json.loads(text[text.index("{") if text.lstrip().startswith("{") else text.index("["):])
    return d.get("result", d) if isinstance(d, dict) else d


def baseline(window: str, path: str, model: str) -> None:
    ans = read(path)["answers"]
    want = {x["id"] for x in json.loads((C.RESULTS / "llm_baseline" / f"{window}_posts.json").read_text())}
    got = {a["id"] for a in ans}
    if got != want or len(ans) != len(want):
        raise SystemExit(f"answers do not match the posts: missing {want - got}, extra {got - want}")
    (C.RESULTS / "llm_baseline" / f"{window}_answers.json").write_text(
        json.dumps({"model": model, "prompt": "results/llm_baseline/prompt.txt", "answers": sorted(ans, key=lambda a: a["id"])}, indent=1))
    print(len(ans), "answers filed")


def settle(window: str, path: str, model: str) -> None:
    d = C.RESULTS / "settle"
    packs = {r: json.loads((d / f"{window}_{r}_packs.json").read_text()) for r in ("clean", "planted")}
    rows, bad, figures = [], [], 0
    for day in read(path):
        w = day["date"] - 1
        r = {"AB"[(i + w) % 2]: r for i, r in enumerate(("clean", "planted"))}[day["set"]]
        for x in day["decisions"]:
            ev = next(e for e in packs[r][w]["doubts"] if e["creator"] == x["creator"])
            wrong = invented(x["reason"], ev)
            figures += len(re.findall(r"\d[\d,.]*", re.sub(r"[A-Z]{2}-\d{4}", "", x["reason"])))
            row = {"round": r, "date": packs[r][w]["date"], "creator": x["creator"], "index": ev["index"], "decision": x["decision"],
                   "sided_with": x["sided_with"], "reason": x["reason"], "invented_figures": wrong}
            rows.append(row)
            if wrong:
                bad.append((x["creator"], wrong, x["reason"]))
    want = sorted((r, p["date"], x["index"]) for r, ps in packs.items() for p in ps for x in p["doubts"])
    got = sorted((x["round"], x["date"], x["index"]) for x in rows)
    if got != want:
        raise SystemExit(f"decisions do not match the doubts: missing {set(want) - set(got)}, extra {set(got) - set(want)}, {len(got)} for {len(want)}")
    (d / f"{window}_decisions.json").write_text(json.dumps(
        {"model": model, "prompt": "results/settle/prompt.txt", "figures_quoted": figures, "figures_invented": sum(len(b[1]) for b in bad),
         "decisions": rows}, indent=1, ensure_ascii=False))
    print(len(rows), "decisions filed;", figures, "figures quoted;", "invented:", bad or "none")


if __name__ == "__main__":
    {"baseline": baseline, "settle": settle}[sys.argv[1]](*sys.argv[2:5])
