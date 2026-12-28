"""Turn the raw slice into two clean tables: posts and creators.

Who gets in is decided from the training period only, so nothing about the tuning
or test weeks can influence which creators we study:
  - at least 40 posts with a result before the tuning window opens
  - those posts span at least 12 months
  - at least one post in the 8 weeks before the tuning window (still active)
  - no more than 3 posts a day on average over those 8 weeks. Busier channels are TV,
    sports and clip feeds. They are 1.5% of channels but would be 31% of posts.
  - category is not Music, News & Politics or Nonprofits & Activism. Music is mostly
    labels rather than creators a brand would brief; the other two can reveal
    political or religious views, which the rules tell us not to profile.

    python3 engine/prepare.py
"""
from __future__ import annotations

import gzip
import hashlib
import json
import time
from collections import Counter
from datetime import date, timedelta
from multiprocessing import Pool

import numpy as np
import orjson
import pandas as pd

import config as C

EPOCH = date(1970, 1, 1)
EXCLUDED = {"Music", "News & Politics", "Nonprofits & Activism"}


def dnum(d: date) -> int:
    return (d - EPOCH).days


HIST0, TUNE0, TEST0, TEST1 = map(dnum, (C.HISTORY_START, C.TUNE_START, C.TEST_START, C.TEST_END))


def parse(lines: list[bytes]) -> list[tuple]:
    out = []
    for ln in lines:
        try:
            d = orjson.loads(ln)
        except Exception:
            out.append(None)
            continue
        try:
            y, m, dd = d["upload_date"][:10].split("-")
            day = (date(int(y), int(m), int(dd)) - EPOCH).days
            y, m, dd = d["crawl_date"][:10].split("-")
            crawl = (date(int(y), int(m), int(dd)) - EPOCH).days
        except Exception:
            day = crawl = -1
        v = d.get("view_count")
        lk = d.get("like_count")
        out.append((
            d["channel_id"], d["display_id"], day, crawl,
            -1 if v is None else int(v), -1 if lk is None else int(lk),
            int(d.get("duration") or 0), d.get("categories") or "",
            (d.get("title") or "").strip(), (d.get("tags") or "")[:600],
        ))
    return out


def batches(path, size=20_000):
    buf = []
    with gzip.open(path, "rb") as f:
        try:
            for ln in f:
                buf.append(ln)
                if len(buf) == size:
                    yield buf
                    buf = []
        except EOFError:  # the slice stops mid-stream by design
            pass
    if buf:
        yield buf[:-1]  # the last line is cut off


def eligible(day: np.ndarray, ok: np.ndarray) -> bool:
    d = day[ok & (day >= HIST0) & (day < TUNE0)]
    recent = int((d >= TUNE0 - 56).sum())
    return (len(d) >= C.MIN_POSTS and (d.max() - d.min()) >= 365
            and 1 <= recent <= 56 * C.MAX_POSTS_PER_DAY)


def main() -> None:
    t0 = time.time()
    C.WORK.mkdir(parents=True, exist_ok=True)
    C.RESULTS.mkdir(parents=True, exist_ok=True)

    ch = pd.read_csv(C.RAW / "channels" / "df_channels_en.tsv.gz", sep="\t").set_index("channel")
    src = C.RAW / "videos" / "yt_metadata_en.slice.jsonl.gz"

    stats = Counter()
    keep: list[tuple] = []
    creators: list[dict] = []
    cur_id, cur = None, []

    def close(cid, rows):
        """Decide on one finished channel."""
        stats["channels_seen"] += 1
        if cid not in ch.index:
            stats["drop_no_follower_count"] += 1
            return
        cat = ch.at[cid, "category_cc"]
        if not isinstance(cat, str) or cat in EXCLUDED:
            stats["drop_category"] += 1
            return
        day = np.array([r[2] for r in rows])
        ok = np.array([r[4] >= 0 and r[2] >= 0 and len(r[8]) > 0 for r in rows])
        if not eligible(day, ok):
            stats["drop_history_or_feed"] += 1
            return
        idx = len(creators)
        creators.append({"c": idx, "channel_id": cid, "category": cat,
                         "followers": int(ch.at[cid, "subscribers_cc"])})
        for r, o in zip(rows, ok):
            if o and HIST0 <= r[2] < TEST1:
                keep.append((idx, *r[1:]))
            elif not o:
                stats["posts_without_result_or_title"] += 1

    with Pool(4) as pool:
        for part in pool.imap(parse, batches(src), chunksize=1):
            for r in part:
                if r is None:
                    stats["bad_json"] += 1
                    continue
                stats["videos_seen"] += 1
                if r[0] != cur_id:
                    if cur_id is not None:
                        close(cur_id, cur)
                    cur_id, cur = r[0], []
                cur.append(r)
    stats["last_channel_dropped_incomplete"] = 1  # it runs past the end of the slice

    posts = pd.DataFrame(keep, columns=["c", "vid", "day", "crawl", "views", "likes", "dur", "vcat", "title", "tags"])
    del keep
    before = len(posts)
    posts = posts.drop_duplicates("vid")
    stats["duplicate_posts_removed"] = before - len(posts)
    posts = posts.sort_values(["c", "day", "vid"], kind="stable").reset_index(drop=True)
    cr = pd.DataFrame(creators)
    if posts.crawl.min() != dnum(C.COLLECTED_FROM):
        raise SystemExit("earliest collection date does not match config.COLLECTED_FROM")

    rng = np.random.default_rng(C.SEED)
    n_unseen = round(C.UNSEEN_SHARE * len(cr))
    unseen = np.sort(rng.choice(len(cr), n_unseen, replace=False))
    cr["unseen"] = False
    cr.loc[unseen, "unseen"] = True
    cr["price"] = [C.price(f) for f in cr.followers]
    cr["band"] = [C.band(f) for f in cr.followers]
    g = posts.groupby("c").day.agg(["size", "min", "max"])
    cr["posts"], cr["first_day"], cr["last_day"] = g["size"], g["min"], g["max"]

    posts.to_parquet(C.WORK / "posts.parquet")
    cr.to_parquet(C.WORK / "creators.parquet")

    def iso(n):
        return (EPOCH + timedelta(days=int(n))).isoformat()

    win = {
        "training": int((posts.day < TUNE0).sum()),
        "tuning": int(((posts.day >= TUNE0) & (posts.day < TEST0)).sum()),
        "final_test": int((posts.day >= TEST0).sum()),
    }
    note = {
        "seed": C.SEED,
        "result_measure": "view count at collection",
        "source": json.loads((C.RAW / "videos" / "slice.json").read_text()),
        "split": {"training_before": C.TUNE_START.isoformat(), "tuning_from": C.TUNE_START.isoformat(),
                  "final_test_from": C.TEST_START.isoformat(), "final_test_ends_before": C.TEST_END.isoformat()},
        "collected": [iso(posts.crawl.min()), iso(posts.crawl.max())],
        "posts_cover": [iso(posts.day.min()), iso(posts.day.max())],
        "creators": len(cr), "unseen_creators": int(n_unseen), "posts": len(posts), "posts_by_window": win,
        "min_posts_per_creator": int(cr.posts.min()), "median_posts_per_creator": float(cr.posts.median()),
        "bands": {C.BANDS[b][3]: int(n) for b, n in cr.band.value_counts().sort_index().items()},
        "categories": {k: int(v) for k, v in cr.category.value_counts().items()},
        "filter_counts": dict(stats),
        "unseen_sha256": hashlib.sha256("\n".join(cr.channel_id[cr.unseen]).encode()).hexdigest(),
        "seconds": round(time.time() - t0, 1),
    }
    (C.RESULTS / "data_note.json").write_text(json.dumps(note, indent=2))
    (C.RESULTS / "unseen_creators.txt").write_text("\n".join(cr.channel_id[cr.unseen]) + "\n")
    print(json.dumps(note, indent=2))


if __name__ == "__main__":
    main()
