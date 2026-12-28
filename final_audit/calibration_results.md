# Are the forecasts too high, and can they be corrected?

> Worked out **after** the final test, which was run once and is unchanged. These numbers describe the submitted system. Nothing in it was chosen from them.
> Every correction was fitted on practice weeks only, using creators the models may learn from, and compared there on creators left out.

## Short answer
- **Single posts:** well calibrated. No correction we tried lowered the typical error, and most raised it. The existing model stays.
- **Plan dates:** forecasts run high against what the model was trained to predict, which is results capped at 12 times usual. In multiples of each creator's usual that is about **8% on practice weeks and 15% on the final weeks**. Counted in views it is 6% and 8%, with wide intervals. Counted in views with no cap, the final forecasts were 13% **low**. One 237 million post makes that difference: without it they were right on average (ratio 1.01). No correction we could fit on practice weeks was reliable enough to adopt.
- **The ranges hold:** 78.6% of posts and 80.2% of plan-date results landed inside an 80% range. The brief asks for 75 to 85%.

## Single posts, final weeks
| Method | Mean bias (log) | Median bias (log) | MAE (log) | RMSE (log) | MAE, views | Inside the range | Range width |
|---|---|---|---|---|---|---|---|
| existing | -0.005 | +0.045 | 0.6350 | 0.9333 | 64,247 | 78.6% | 2.016 |
| bias corrected | +0.069 | +0.120 | 0.6434 | 0.9358 | 64,848 | 78.6% | 2.016 |
| log-scale line | +0.069 | +0.119 | 0.6435 | 0.9362 | 64,961 | 77.7% | 2.060 |
| log-scale curve | +0.070 | +0.123 | 0.6454 | 0.9375 | 65,038 | 76.4% | 2.016 |
| quantile | -0.005 | +0.045 | 0.6350 | 0.9333 | 64,247 | 78.7% | 1.999 |
| by creator size | -0.005 | +0.045 | 0.6350 | 0.9331 | 64,296 | 78.6% | 2.017 |

36,967 posts from 2,093 creators. Bias is predicted minus actual. A log error of 0.635 means a typical post is off by about 1.9 times.

By creator size, existing model: 10k to 50k 78.3% (15,612 posts); 50k to 250k 78.3% (11,894 posts); 250k to 1M 79.4% (5,942 posts); 1M or more 79.9% (3,519 posts). All four sit inside 75 to 85%, so a separate correction for each size has nothing to fix.

## Plan dates: how high do forecasts run?
Expected divided by earned. 1 is right on average, above 1 is too high. Results are capped at 12 times a creator's usual, as in training. Intervals draw whole creators again.

| Period and creators | In views | In multiples of each creator's usual | In views, nothing capped |
|---|---|---|---|
| practice, all creators | 1.06 (0.89 to 1.27) | 1.08 (1.04 to 1.13) | 0.92 (0.76 to 1.13) |
| practice, all creators, without ST-1499 | 1.05 (0.88 to 1.27) | 1.08 (1.04 to 1.13) | 0.92 (0.76 to 1.12) |
| practice, fit the headset brief, five dates | 1.12 (1.01 to 1.23) | 1.14 (1.05 to 1.23) | 1.08 (0.95 to 1.20) |
| practice, fit the headset brief, five dates, without ST-1499 | 1.10 (1.00 to 1.21) | 1.14 (1.05 to 1.23) | 1.06 (0.94 to 1.18) |
| final, all creators | 1.08 (0.87 to 1.32) | 1.15 (1.11 to 1.20) | 0.87 (0.62 to 1.19) |
| final, all creators, without ST-1499 | 1.24 (1.14 to 1.34) | 1.15 (1.11 to 1.20) | 1.10 (0.99 to 1.22) |
| final, fit the headset brief, five dates | 0.77 (0.56 to 1.30) | 1.16 (1.08 to 1.25) | 0.52 (0.34 to 1.25) |
| final, fit the headset brief, five dates, without ST-1499 | 1.23 (1.15 to 1.33) | 1.17 (1.09 to 1.26) | 1.17 (1.07 to 1.27) |

Counted in views, one creator decides the answer. ST-1499 earned so far above forecast that it hides a 24% excess across everyone else on the final weeks. Counting in multiples of each creator's usual removes that problem. The cap changes 2.6% of the final results. It has to be kept in mind: cutting off high results always makes forecasts look higher, so these figures judge the model against its own target, not against every view earned.

## "28% high once the top 1% of results is set aside"
The first version of our report said this (`original/`). The number is true, but it says little about bias. Dropping the best *results* makes any forecast look too high, even a perfect one. We checked with a simulation in which every forecast is right on average: after the same trim it shows **29% too high, with a range from 13% to 55%**. Ours, measured the same way, shows 30%. So this figure cannot tell a good forecast from one that runs high. The table above is a better guide, and we replaced the sentence in the report.

## Corrections tried on plan dates
| Method | Practice, creators left out: RMSE | Final: expected ÷ earned | Final: RMSE | Final: inside the range | Final: middle width, times usual |
|---|---|---|---|---|---|
| existing | 885,566 | 1.084 | 1,700,301 | 80.2% | 3.03 |
| bias corrected | 927,493 | 1.026 | 1,707,514 | 80.2% | 3.03 |
| log-scale line | 1,039,558 | 1.021 | 1,691,650 | 80.2% | 3.03 |
| quantile | 885,566 | 1.084 | 1,700,301 | 80.5% | 2.77 |
| by creator size | 987,712 | 1.027 | 1,711,654 | 80.1% | 3.02 |

- **One scale for all forecasts:** 0.946, but its interval is 0.80 to 1.14, which includes no change, and squared error got worse on left-out creators. Not adopted. We do not judge an average forecast by its absolute error: that keeps improving as a forecast is pushed down, right or wrong.
- **A separate correction for each side of the range** ("quantile"): ranges about 9% narrower with the same coverage. A real but small gain for display. In the planner it changed one of 20 plans, for slightly fewer views, so it is not adopted there either.
- The existing row was already calibrated on these practice weeks, so its practice score is not held out. Judge it on the final weeks.

## Does the planner pick the luckiest forecasts?
Expected divided by capped earned, without ST-1499:

|  | Practice | Final |
|---|---|---|
| headset picks | 0.77 (0.57 to 1.11) | 2.02 (1.65 to 2.87) |
| picks of the two other campaigns | 0.66 (0.53 to 0.90) | 1.16 (1.01 to 1.62) |
| ranked 1 to 10 for value on each date | 0.89 (0.65 to 1.10) | 1.49 (1.20 to 1.82) |
| ranked 11 to 40 | 1.30 (1.12 to 1.51) | 1.27 (1.17 to 1.38) |
| ranked below 40 | 1.01 (0.88 to 1.17) | 1.03 (0.85 to 1.23) |

The two periods disagree. On practice weeks picks earned **more** than forecast, though for the headset the interval includes no difference. On the final weeks, without ST-1499, the headset picks earned about half of forecast and the other campaigns' picks about 86%. On the final weeks forecasts also ran higher for the best-ranked creators, which is what picking the luckiest would do. We call it a possible cause, not a proven one.

![Post calibration](plots/calibration_posts.png)
![Plan-date calibration](plots/calibration_plan.png)

Source: `results/calibration.json` and `results/selection.json`, made by `code/b2_calibration.py` and `code/b3_selection.py`.
