# How good is the Campaign Auditor?

> Worked out **after** the final test, which was run once and is unchanged. These numbers describe the submitted system. Nothing in it was chosen from them.
> **All tampering here is synthetic.** We altered real records ourselves, with fixed random seeds. This shows how the detector behaves. It does not show how common fraud is, or that real fraud would be caught. "Untouched" means we did not alter a record, not that the creator is proven honest.

## In the brief's own test
20 draws of 50 creators with 10 altered: 1,000 records, 200 altered.

| Rule | Accuracy | Precision | Recall | F1 | False positives | False negatives |
|---|---|---|---|---|---|---|
| ten least trusted | 94% | 0.85 | 0.85 | 0.85 | 3.8% | 15.0% |
| risk of 40% or more | 94% | 0.85 | 0.87 | 0.86 | 3.8% | 13.0% |
| risk of 80% or more | 93% | 0.93 | 0.69 | 0.79 | 1.4% | 31.5% |

## How often is an untouched creator wrongly flagged?
- **On 764 creators its risk model never learned from: 3.8% are doubted or blocked** (risk of 40% or more), and 1.0% are blocked outright (80% or more). Its text classifier had seen posts from 529 of them. Among the 235 creators no model had seen, it is 3.4% and 0.9%.
- On real plan dates 2.4% were flagged. That is flattering: 70% of those creators were in the Auditor's own training. Among the rest it is 3.0%.
- It happened in the final test: on 4 August the Auditor blocked GA-2318, an untouched creator with a 182-day silence.

## Sixteen kinds of tampering
Share caught at the doubt line, on creators no version learned from. The jump rule is the brief's baseline, set to the same false alarm rate.

| Tampering | Auditor in the submission | Wider version | Jump rule |
|---|---|---|---|
| **The brief's three kinds** | **85%** | **73%** | **4%** |
| views x5 for two weeks (the brief's burst) | 59% | 50% | 4% |
| a third of the history deleted (the brief's gap) | 98% | 77% | 3% |
| last five posts from someone else (the brief's swap) | 99% | 91% | 7% |
| **Kinds only the wider version was trained on** | **9%** | **46%** | **4%** |
| views x2 for two weeks | 6% | 6% | 4% |
| views x3 for two weeks | 33% | 24% | 4% |
| views and likes x5 for two weeks | 4% | 4% | 4% |
| views x3 for the whole last third | 4% | 6% | 4% |
| likes fall 85% for 20 posts | 4% | 45% | 4% |
| a fifth of the history deleted | 5% | 63% | 3% |
| a quarter of the posts in one week | 13% | 80% | 4% |
| 20 posts with nearly the same count | 5% | 87% | 4% |
| ten counts copied from ten other posts | 4% | 99% | 4% |
| **Kinds neither was trained on** | **30%** | **21%** | **4%** |
| views x10 for two weeks | 64% | 35% | 5% |
| views x5 for one day or two | 11% | 8% | 4% |
| views x5 for four weeks | 40% | 37% | 4% |
| a tenth of the history deleted | 4% | 4% | 4% |

**The submitted Auditor learned the brief's recipes, and mostly only those.** It misses views bought together with likes, slow steady buying, copied counts and flat counts.

Deleted history shows it best. It learned the brief's gap of a third as a threshold:

| Share of the history deleted | 10% | 15% | 20% | 25% | 30% | 33% | 36% | 40% | 50% |
|---|---|---|---|---|---|---|---|---|---|
| Auditor in the submission | 4% | 5% | 7% | 8% | 26% | 96% | 96% | 93% | 82% |
| Wider version | 4% | 9% | 59% | 60% | 68% | 79% | 70% | 72% | 72% |

It catches deletions of a third or more and misses most shorter ones.

## Can it be improved?
We trained a **wider version**: the same method, eight more measurements, twelve kinds of tampering. Its cut-offs were chosen on practice weeks, on creators it had not trained on: the lowest cut-off that flags at most 5% of untouched records to doubt, and at most 1% to block.

| Version, at its doubt line | Accuracy | Precision | Recall | F1 | False positives | False negatives |
|---|---|---|---|---|---|---|
| Submitted: the brief's three kinds | 94% | 0.85 | 0.85 | 0.85 | 3.8% | 14.7% |
| Wider: the brief's three kinds | 91% | 0.81 | 0.73 | 0.77 | 4.2% | 27.2% |
| Submitted: kinds only the wider version was trained on | 79% | 0.36 | 0.09 | 0.14 | 3.8% | 91.4% |
| Wider: kinds only the wider version was trained on | 86% | 0.73 | 0.46 | 0.57 | 4.2% | 54.0% |
| Submitted: kinds neither was trained on | 83% | 0.66 | 0.30 | 0.41 | 3.8% | 70.1% |
| Wider: kinds neither was trained on | 81% | 0.56 | 0.21 | 0.31 | 4.2% | 78.7% |

Precision, accuracy and F1 assume one record in five is altered, as in the brief. If tampering is rarer, precision is lower.

- On the nine extra kinds together it is better (46% against 9%), though it still misses three of them almost entirely. On the brief's own three it is worse (73% against 85%). On kinds neither version was trained on, it is **worse** (21% against 30%). It did not learn to generalise.
- In 100 tampered plans it let ₹70,760 a plan reach tampered creators, against ₹46,920. In views it earned more in 17 plans, less in 33 and the same in 50: 0.06 million less on average (standard error 0.03). That test plants only the brief's three kinds, which favours the submitted version.
- Neither flags more untouched creators than the other on fair ground: 15 against 16 of 492 creator-dates that neither trained on.

**It is not adopted.** The lesson for next time: a detector trained on recipes learns recipes. Real progress needs real, confirmed cases.

![Auditor results](plots/auditor.png)

Source: `results/auditor.json` and `results/hundred_plans.json`, made by `code/scenarios.py`, `a4_auditor.py`, `b4_auditor.py` and `c4_hundred.py`.
