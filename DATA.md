# Data note

Fixed before any model was trained. The machine-readable version is `results/data_note.json`.

## Source

| | |
|---|---|
| Dataset | YouNiverse: metadata for videos of English-language YouTube channels |
| Authors | Manoel Horta Ribeiro and Robert West, ICWSM 2021 |
| Where | https://zenodo.org/records/4650046 |
| Licence | CC BY 4.0. It allows sharing and reuse with credit |
| What we use | the first 470 MB of `yt_metadata_en.jsonl.gz` (bytes 0 to 469,762,047, SHA-256 `a3acccaa972a…`) and the channel file |
| Collected by the authors | 29 October to 23 November 2019 |

We scraped nothing. The video file is ordered by channel ID, a random string, so its first part is a random sample of channels, not of the biggest or the oldest.

## What we kept

2,351 creators and 9,39,254 posts, published from 1 January 2016 to 28 September 2019. Each post has a date, title, tags, length, category, views and likes. Each creator has one follower count.

A channel stayed if, judged on training weeks only, it had at least 40 posts over 12 months, a post in the 8 weeks before tuning, and no more than three posts a day. Music (mostly labels), news and non-profit channels were left out. The last two can reveal politics or religion.

| Followers | Creators | Price per post |
|---|---|---|
| Under 10,000 | 0 | ₹5,000 |
| 10,000 to 49,999 | 1,144 | ₹12,000 |
| 50,000 to 249,999 | 734 | ₹40,000 |
| 250,000 to 999,999 | 332 | ₹1,20,000 |
| 1,000,000 or more | 141 | ₹3,00,000 |

## The split

The result measure is the view count at collection. Everything was collected at one time, so the last day we use is 30 days before the first collection day.

| Window | Dates | Posts |
|---|---|---|
| Training | before 9 June 2019 | 8,65,292 |
| Tuning | 9 June to 3 August 2019 | 36,995 |
| Final test | 4 August to 28 September 2019 | 36,967 |

Random seed: 20270115. 235 unseen creators (10%), chosen at random with that seed, are listed in `results/unseen_creators.txt`. No model was trained or tuned on them. We did see practice scores for them once, on tuning weeks, before the lock.

## Two exceptions the rules allow, and we use

1. The follower count was collected after the posts. It sets the price and the most-followed baseline and is never a model input.
2. Results were collected once, so we use the final results of earlier posts, but only when they were published at least 7 days before the prediction date.

## Known gaps

- No creator has under 10,000 followers, so four of the five price bands are covered.
- Who is in the data was partly decided later. The authors listed channels in 2019, all with at least 10,000 followers, and could only read posts still online. Creators who shrank, left or deleted posts are missing. This touches our plan and the baselines alike, but the results describe creators who lasted. A comment in the locked `engine/prepare.py` says the test weeks cannot influence who is studied. Because of this, that is not strictly true.
- Nothing about audiences: no ages, places or genders. We make no claim about them.
- Nothing about paid promotion, so sponsored posts look like any other.
- Titles and tags are as they stood at collection and may have been edited after a post went up.
- Categories are chosen by the uploader and are loose. A channel that crushes objects under a car is filed under Science & Technology.
- The data ends in 2019 and covers English-language YouTube only.
- Views were counted up to 25 days apart between the first and last channel collected.

## People

Creators are public channels. In the deck, the report and the prototype they appear as codes such as GA-1202, so that a statistical flag is not shown next to a name. The codes are not secret: the number is the creator's row in a table that `reproduce.py` rebuilds from the public dataset, so please do not use them to single anyone out. Nobody was contacted, and the data is used only for this challenge.
