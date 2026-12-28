"""Download the slice of YouNiverse this project uses.

YouNiverse (Ribeiro & West, ICWSM 2021) is published on Zenodo under CC BY 4.0:
https://zenodo.org/records/4650046

The video file is one 13.6 GB gzip stream grouped by channel. We only need the
first SLICE_MB of it, so we ask for that byte range, split into independent
chunks that download at the same time. Finished chunks are kept, so an
interrupted run carries on where it stopped.

    python3 engine/fetch_data.py
"""
from __future__ import annotations

import hashlib
import json
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

BASE = "https://zenodo.org/api/records/4650046/files/{}/content"
ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"

SLICE_MB = 448
CHUNK_MB = 8
WORKERS = 10
CHUNK = CHUNK_MB * 1024 * 1024


def get(url: str, dest: Path, start: int | None = None, end: int | None = None) -> int:
    """Fetch one file or byte range, retrying a few times on a dropped connection."""
    want = None if start is None else end - start + 1
    if dest.exists() and (want is None or dest.stat().st_size == want):
        return dest.stat().st_size
    tmp = dest.with_suffix(dest.suffix + ".part")
    for attempt in range(6):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "research-download/1.0"})
            if start is not None:
                req.add_header("Range", f"bytes={start}-{end}")
            with urllib.request.urlopen(req, timeout=60) as r, open(tmp, "wb") as f:
                while block := r.read(1 << 16):
                    f.write(block)
            size = tmp.stat().st_size
            if want is not None and size != want:
                raise IOError(f"short read: {size} of {want}")
            tmp.rename(dest)
            return size
        except Exception as e:  # network errors are expected; anything persistent surfaces below
            print(f"  retry {attempt + 1} {dest.name}: {e}", flush=True)
            time.sleep(3 * (attempt + 1))
    raise SystemExit(f"could not download {dest.name}")


def main() -> None:
    (RAW / "channels").mkdir(parents=True, exist_ok=True)
    chunks = RAW / "videos" / "chunks"
    chunks.mkdir(parents=True, exist_ok=True)

    get(BASE.format("df_channels_en.tsv.gz"), RAW / "channels" / "df_channels_en.tsv.gz")

    url = BASE.format("yt_metadata_en.jsonl.gz")
    n = SLICE_MB // CHUNK_MB
    t0 = time.time()
    done = 0
    with ThreadPoolExecutor(WORKERS) as pool:
        jobs = {
            pool.submit(get, url, chunks / f"{i:04d}.bin", i * CHUNK, (i + 1) * CHUNK - 1): i
            for i in range(n)
        }
        for job in as_completed(jobs):
            job.result()
            done += 1
            rate = done * CHUNK_MB / max(time.time() - t0, 1e-6)
            print(f"{done}/{n} chunks  {rate:.2f} MB/s", flush=True)

    out = RAW / "videos" / "yt_metadata_en.slice.jsonl.gz"
    sha = hashlib.sha256()
    with open(out, "wb") as f:
        for i in range(n):
            b = (chunks / f"{i:04d}.bin").read_bytes()
            sha.update(b)
            f.write(b)
    meta = {
        "source": "YouNiverse, Zenodo record 4650046",
        "licence": "CC BY 4.0",
        "file": "yt_metadata_en.jsonl.gz",
        "byte_range": [0, n * CHUNK - 1],
        "sha256": sha.hexdigest(),
    }
    (RAW / "videos" / "slice.json").write_text(json.dumps(meta, indent=2))
    print("done", json.dumps(meta), flush=True)


if __name__ == "__main__":
    sys.exit(main())
