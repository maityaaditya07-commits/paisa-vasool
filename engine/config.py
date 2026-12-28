"""Every fixed choice in one place. These are the values declared in the data note.

Nothing here may change after the freeze (see freeze.py), because the final test
is only fair if the split, the seed and the unseen creators were set beforehand.
"""
from __future__ import annotations

from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
WORK = ROOT / "data" / "work"
MODELS = ROOT / "models"
RESULTS = ROOT / "results"

SEED = 20270115
RESULT = "views"  # the one result measure used throughout

# --- Calendar -----------------------------------------------------------------
# Results were collected between 2019-10-29 and 2019-11-23. The brief says to count
# back from 30 days before the collection date; we use the earliest one.
# prepare.py stops if the data disagrees with this date.
COLLECTED_FROM = date(2019, 10, 29)
TEST_END = COLLECTED_FROM - timedelta(days=30)  # 2019-09-29, exclusive
TEST_START = TEST_END - timedelta(weeks=8)      # 2019-08-04
TUNE_START = TEST_START - timedelta(weeks=8)    # 2019-06-09
HISTORY_START = date(2016, 1, 1)                # older posts are not used at all
EMBARGO_DAYS = 7                                # earlier results usable after 7 days

PLAN_DATES = [TEST_START + timedelta(weeks=k) for k in range(5)]
TUNE_PLAN_DATES = [TUNE_START + timedelta(weeks=k) for k in range(5)]
HORIZON_DAYS = 28

# --- Creators -----------------------------------------------------------------
MIN_POSTS = 40
MIN_MONTHS = 12
MAX_POSTS_PER_DAY = 3     # above this a channel is a broadcast feed, not a creator to brief
UNSEEN_SHARE = 0.10
USUAL_N = 10

# --- Rate card and limits, straight from the brief -------------------------------
BUDGET = 1_000_000
BANDS = [  # (min followers, max followers exclusive, price per post, label)
    (0, 10_000, 5_000, "Under 10k"),
    (10_000, 50_000, 12_000, "10k to 50k"),
    (50_000, 250_000, 40_000, "50k to 250k"),
    (250_000, 1_000_000, 120_000, "250k to 1M"),
    (1_000_000, 10**12, 300_000, "1M or more"),
]
MIN_CREATORS = 4
MAX_MEGA = 2              # creators with 1,000,000 or more followers
MAX_POSTS = 3             # posts bought from any one creator
MAX_SHARE = 0.35          # share of the budget on any one creator


def price(followers: float) -> int:
    for lo, hi, p, _ in BANDS:
        if lo <= followers < hi:
            return p
    raise ValueError(followers)


def band(followers: float) -> int:
    for i, (lo, hi, _, _) in enumerate(BANDS):
        if lo <= followers < hi:
            return i
    raise ValueError(followers)
