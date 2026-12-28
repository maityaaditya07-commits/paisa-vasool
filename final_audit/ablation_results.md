# What does each agent add?

> Worked out **after** the final test, which was run once and is unchanged. These numbers describe the submitted system. Nothing in it was chosen from them.
> Doubts are settled by the fixed rule in every row, so the rows differ only in their agents. The rows that also appear in the report match it exactly.

## Every agent alone, removed and combined
Million views earned over five dates, and the share of money that went to tampered creators.

| Agents in the planner | Final, honest | Final, tampered | Money to tampered | Practice, honest | Practice, tampered | Money to tampered |
|---|---|---|---|---|---|---|
| no agents | 307.17 | 65.65 | 25.5% | 37.17 | 31.04 | 7.1% |
| Influencer Intel only | 307.58 | 66.97 | 23.1% | 42.12 | 34.55 | 10.2% |
| Trend Scout only | 307.28 | 65.75 | 25.5% | 38.45 | 32.92 | 5.2% |
| Campaign Auditor only | 307.33 | 68.85 | 5.0% | 36.34 | 34.10 | 4.3% |
| without Influencer Intel | 307.51 | 68.97 | 5.0% | 36.54 | 35.16 | 3.7% |
| without Trend Scout | 307.52 | 69.23 | 3.1% | 42.51 | 35.35 | 2.9% |
| without Campaign Auditor | 307.63 | 67.02 | 23.1% | 43.64 | 34.92 | 8.4% |
| all three | 307.67 | 69.02 | 3.1% | 43.51 | 35.99 | 3.1% |

- **On total views with honest records, the agents make almost no difference on the final weeks** (307.67 against 307.17 million). We do not claim otherwise.
- **Campaign Auditor** earns its place when records are false. Over 100 tampered plans it cut the money reaching tampered creators from ₹1,81,600 to ₹46,920 a plan, and added 0.39 million views (standard error 0.05). That error covers only which creators were altered: the 100 plans reuse five dates. On practice weeks the money saved was similar (₹1,92,280 to ₹74,120), but the gain in views was 0.19 million with an error of 0.11, so it is not clear there.
- **Influencer Intel shows no gain for plans.** On practice weeks plans with it earned 19% more, but most of that is one post of 4.3 million views bought on two dates. Counting every post once it is 3%, and both intervals include zero. On the final weeks it is 0.05%. Its clear value is on single posts and in giving honest ranges.
- **Trend Scout** predicts topics well but hardly moves a plan, by design: it may shift a creator's worth by 10% at most.

## Influencer Intel on its own job
|  | Posts | MAE (log) | Usual result | RMSE (log) | Mean bias | Inside 80% range |
|---|---|---|---|---|---|---|
| later posts | 34,045 | 0.630 | 0.788 | 0.925 | -0.003 | 78.7% |
| unseen creators | 2,922 | 0.692 | 0.836 | 1.023 | -0.026 | 77.5% |

## Trend Scout on its own job
Right picks out of 10. "Same weeks last year" is a harder baseline we added.

| Date | Trend Scout | Last month's top 10 | Same weeks last year | Luck | Chance of this many by luck |
|---|---|---|---|---|---|
| 2019-06-09 | 3 | 0 | 1 | 2.0 | 0.3231 |
| 2019-06-16 | 4 | 0 | 1 | 2.0 | 0.1186 |
| 2019-06-23 | 7 | 0 | 1 | 2.0 | 0.0007 |
| 2019-06-30 | 5 | 3 | 6 | 2.0 | 0.0309 |
| 2019-07-07 | 6 | 3 | 5 | 2.0 | 0.0057 |
| 2019-08-04 | 8 | 1 | 4 | 2.0 | 0.0001 |
| 2019-08-11 | 4 | 2 | 4 | 2.0 | 0.1186 |
| 2019-08-18 | 7 | 2 | 3 | 2.0 | 0.0007 |
| 2019-08-25 | 4 | 1 | 4 | 2.0 | 0.1186 |
| 2019-09-01 | 6 | 2 | 3 | 2.0 | 0.0057 |

Final average: **5.8** against 1.6 for last month's growers, 3.6 for the same weeks last year and 2.0 by luck. Better than last month's growers on 5 of 5 final dates. On two of the five dates the result could be luck. The dates overlap, so we do not combine them into one p-value.

## Campaign Auditor on its own job
See [fraud_evaluation.md](fraud_evaluation.md).

Source: `results/agents.json`, made by `code/b5_agents.py`.
