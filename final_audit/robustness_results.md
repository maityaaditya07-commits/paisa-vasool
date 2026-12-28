# Does the plan still win when one viral post is set aside?

> Worked out **after** the final test, which was run once and is unchanged. These numbers describe the submitted system. Nothing in it was chosen from them.

## The original result, unchanged
Million views earned by the posts each plan bought, five dates, honest records.

| Plan | 08-04 | 08-11 | 08-18 | 08-25 | 09-01 | Total |
|---|---|---|---|---|---|---|
| Our plan | 26.41 | 6.32 | 240.62 | 11.34 | 22.97 | **307.67** |
| Without Trend Scout | 26.27 | 6.32 | 240.62 | 11.34 | 22.97 | **307.52** |
| Without Influencer Intel | 26.40 | 6.32 | 239.71 | 11.82 | 23.26 | **307.51** |
| Without Campaign Auditor | 26.38 | 6.32 | 240.62 | 11.34 | 22.97 | **307.63** |
| Planner, no agents | 26.32 | 6.16 | 239.61 | 11.82 | 23.26 | **307.17** |
| Most-followed | 23.85 | 4.15 | 237.73 | 10.35 | 21.75 | **297.83** |

One post by ST-1499 on 2019-08-18 earned 237 million views, against a usual 5.9 million. **Both our plan and the most-followed plan bought it.** So it adds nothing to the difference between them, and it hides how large that difference is.

## Our lead, counted in different ways
Million views more than each baseline, with a 95% interval from drawing whole creators again 2,000 times.

| How the same purchases are counted | Ours | Against most-followed | Against our planner without agents |
|---|---|---|---|
| as scored | 307.67 | +9.84 (+3.2 to +17.0) | +0.50 (-8.6 to +7.7) |
| without the largest post | 70.67 | +9.84 (+3.2 to +17.0) | +0.50 (-8.6 to +7.7) |
| largest post counted as that creator's usual | 76.52 | +9.84 (+3.2 to +17.0) | +0.50 (-8.6 to +7.7) |
| without the three largest posts | 26.61 | +9.84 (+3.2 to +17.0) | +0.50 (-8.6 to +7.7) |
| each real post counted once | 303.73 | +6.12 (+1.5 to +11.1) | +1.12 (-5.1 to +6.5) |
| every post capped at 10 times its creator's usual | 125.66 | +9.84 (+3.2 to +17.0) | +0.50 (-8.6 to +7.7) |
| without the creator of the largest post | 13.50 | +9.84 (+3.2 to +17.4) | +0.50 (-9.3 to +7.6) |

On the final weeks most rows show the same lead, because both plans own the posts being removed. They are not separate proofs. The rows that carry new information are the interval itself and **each real post counted once**: neighbouring dates overlap by three weeks, so the same post can be bought twice. Our 98 purchases are 61 different posts, plus 12 that were never published and count as zero.

- **Against the most-followed plan we win**, on 5 of 5 dates and with an interval above zero in every row.
- **Against our own planner without agents we show no difference.** The intervals run well below and well above zero. That is not proof that they are equal: the test is too small to tell.

## Where the lead comes from
Our posts are not better one by one. We buy about three times as many cheaper ones.

|  | Our plan | Planner, no agents | Most-followed |
|---|---|---|---|
| Middle result of a bought post, views | 95,766 | 110,118 | 131,967 |
| Average after dropping the top and bottom 10% of posts | 141,086 | 172,834 | 698,964 |
| Posts that beat their creator's usual | 23% | 17% | 43% |
| Middle views for each rupee of a purchase | 4.45 | 4.23 | 0.52 |

## By creator size
| Followers | Our posts | Our spend | Our views, million | Without the viral post | Most-followed: posts | Views, million |
|---|---|---|---|---|---|---|
| 10k to 50k | 40 | ₹4,80,000 | 3.80 | 3.80 | 0 | 0.00 |
| 50k to 250k | 42 | ₹16,80,000 | 4.92 | 4.92 | 5 | 0.00 |
| 250k to 1M | 11 | ₹13,20,000 | 4.78 | 4.78 | 15 | 2.98 |
| 1M or more | 5 | ₹15,00,000 | 294.17 | 57.17 | 10 | 294.85 |

## Other campaigns and earlier weeks
The same planner on the brief's three sample campaigns, on five practice dates and five final dates each.

| Campaign and period | Ours | Most-followed | Dates won | Planner, no agents | Dates won |
|---|---|---|---|---|---|
| Budget gaming headset, final | 307.67 | 297.83 | 5 of 5 | 307.17 | 3 of 5 |
| High-protein snack, final | 55.63 | 17.73 | 5 of 5 | 50.91 | 3 of 5 |
| Sunscreen for daily use, final | 60.89 | 17.73 | 5 of 5 | 61.41 | 1 of 5 |
| Budget gaming headset, practice | 42.94 | 9.93 | 5 of 5 | 37.17 | 4 of 5 |
| High-protein snack, practice | 78.07 | 30.01 | 5 of 5 | 73.79 | 3 of 5 |
| Sunscreen for daily use, practice | 71.34 | 30.01 | 5 of 5 | 69.99 | 2 of 5 |

On practice weeks the headset lead over the planner without agents (+5.8 million) comes mostly from one post bought on two dates. Counting every post once it is -0.82 (-9.2 to +5.4). The lead over most-followed holds: +18.33 (+3.4 to +35.7).

Two practice figures appear for the headset plan. 42.94 million is with the language model settling doubts, as here. 43.51 million, in the ablation, is with the fixed rule.

Our plan beats the most-followed plan on all 30 plan-dates. Read that with care: the sunscreen and snack campaigns share the whole most-followed baseline and 19 of 30 of our own final purchases, and the dates overlap. It is closer to four independent blocks than to thirty. Against the planner without agents: 16 won, 5 tied, 9 lost.

## What we do not claim
With five overlapping dates, even winning all five has a smallest possible p-value of 0.0625. The intervals draw creators again, not dates, so they cannot rule out a lucky two months. We make no significance claim for the plan beyond them.

![Views by date](plots/robustness_by_date.png)

Source: `results/robustness.json`, made by `code/b1_robustness.py` and `code/a3_briefs.py`.
