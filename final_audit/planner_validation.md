# Is the planner correct?

**Yes, in every check we made.** We compared it with a second exact method that shares no code with it (dynamic programming over money, creators and big names).

| Check | Result |
|---|---|
| 1,200 random cases with random limits | 0 limits broken, 0 disagreements about whether a plan exists |
| Distance from the best possible score | 3e-16 at most, which is rounding |
| 20 real plans (practice and final, honest and tampered), with doubts settled by the fixed rule | 0 limits broken, distance from the best 2e-16 at most |
| Every creator bought in those plans | fits the brief and had posted at least 3 times in 28 days |
| Highest spend, largest share on one creator | ₹10,00,000 of ₹10,00,000, and 30% of 35% allowed |
| Browser planner, 400 random cases | 0 limits broken, best plan found every time |
| 300 random conversations, 3,600 steps | 0 illegal plans on screen, 0 crashes |
| 16 strange briefs (empty, emoji, Hindi, ₹0, a huge budget, code, 21,000 letters) | none crashed. 8 got a legal plan, 2 were told no plan fits, 6 were asked for topics |

A second AI reviewer (Claude Opus 5.6) repeated the first check by brute force on 1,500 small cases and found no mismatch. Where the language model's rulings changed a plan (5 of the 20), that plan was checked for limits but not by the second method.

The browser checks used the plain rules, without Claude. A budget outside ₹60,000 to ₹20,00,000 is moved to the nearest limit, and a missing or zero budget becomes ₹10,00,000, so "legal plan" for a ₹0 brief means a legal plan for ₹10,00,000.

## The limits
Total of ₹10,00,000, at least 4 creators, at most 35% on one creator, at most 2 creators with a million followers, at most 3 posts from one creator. All are constraints of an integer program solved exactly, not checks made afterwards. Prices are whole rupees, so rounding cannot push a plan over budget. In 408 of the random cases there was no legal plan, and the planner said so with an empty plan. One rule to know: it never buys a creator whose worth is exactly zero, even to reach the minimum number. No real creator has zero worth.

## The score
Written in full: `(0.75 x expected + 0.25 x low) x (1 + 0.10 x tanh(topic growth / 0.05))`. The report describes the last part in words: Trend Scout may move a creator's worth by at most 10%.

- **Units agree.** Expected is total views from n posts. Low is the 10th percentile of the same total. Both are views, for the same number of posts. Low is never above expected.
- **Low counts for less than it sounds.** The middle low estimate is 22% of the expected one, so it makes up about 7% of a typical score.

## Is 0.25 the right weight?
Views earned on five practice dates, headset campaign, million:

| Weight on the low estimate | 0 | 0.1 | 0.25 | 0.4 | 0.6 | 0.8 | 1 |
|---|---|---|---|---|---|---|---|
| Million views | 42.41 | 43.17 | 43.51 | 43.12 | 42.34 | 40.46 | 25.74 |

0.25 is the best of the seven, but 0.1 to 0.6 differ by about 3%, on only five overlapping dates. We found no reason to change it, and no proof that it is best.

Source: `results/planner.json` and `results/planner_browser.json`, made by `code/c1_planner.py`, `dp.py` and `c2_browser_planner.mjs`.
