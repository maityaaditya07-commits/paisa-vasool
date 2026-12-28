"""Numbers for the leakage audit: what later information the data itself carries, and how much it could matter."""
from common import *
import numpy as np, pandas as pd, config as C
from features import load as L; from prepare import TUNE0, TEST0, TEST1
posts, cr = L(); post = pd.read_parquet(WORK / "posts.parquet"); d = posts.day.to_numpy(); r = {}
r["posts"] = len(posts); r["duplicate_post_ids"] = int(posts.vid.duplicated().sum())
age = posts.crawl - posts.day; r["youngest_result_at_collection_days"] = int(age.min()); r["test_posts_median_age_at_collection_days"] = float(age[d >= TEST0].median()); r["training_posts_median_age_at_collection_days"] = float(age[d < TUNE0].median())
r["training_rows_in_last_week_before_tuning"] = int(((d < TUNE0) & (d > TUNE0 - 7) & ~cr.unseen.to_numpy()[posts.c]).sum())
r["embargo_days"] = C.EMBARGO_DAYS
# results are read at collection, so an earlier post's views include growth after the prediction date. Allowed by the brief; here is how old they are.
u = cr.unseen.to_numpy(); r["unseen"] = {"creators": int(u.sum()), "posts": int(u[posts.c].sum()), "posts_in_tuning_weeks": int((u[posts.c] & (d >= TUNE0) & (d < TEST0)).sum())}
r["category_label_is_a_later_snapshot"] = "the channel category used to choose who is studied comes from the 2019 channel list, like the follower count"
save("leakage", r); print(r)
