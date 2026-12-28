# The project in plain words

Read this until you can explain each part without looking. Every member explains a part in the finals.

## The idea
A brand has ₹10,00,000. Which creators should it pay, and how much each? We answer with three trained agents and a planner. A person approves the plan.

## The data
Public YouTube records: 2,351 creators, 9,39,254 posts, 2016 to 2019. We cut time into three parts. **Training** is what the models learn from. **Practice** (8 weeks) is where we choose settings. **Final** (8 weeks) is opened once, at the end. We also kept 235 creators out of all training, to test on strangers. We saw their practice scores once before the lock, and fitted nothing on them.

## Agent one: Influencer Intel
**Question:** how many views will the next post get?
**How:** decision trees. A tree asks simple questions ("were recent posts above usual?") and gives an answer. We add up hundreds of small trees, each fixing the mistakes of those before it. That is gradient boosting.
**Clues:** 67 numbers for each post, such as recent results, how often the creator posts, and how their similar posts did.
**Answer:** a middle guess, a low and a high. If we say 80%, about 80 of 100 results should land inside. We got 79%.
**Score:** average error 0.63 against 0.79 for "same as usual".

## Agent two: Trend Scout
**Question:** which topics will grow in the next four weeks?
**How:** the same kind of trees, reading weekly post counts for 320 topics.
**Score:** 5.8 of its 10 picks were right. Last month's list gets 1.6. Luck gets 2.

## Agent three: Campaign Auditor
**Question:** can we trust this record, and does the creator fit the brief?
**How:** we altered real records ourselves, then taught trees to tell them from untouched ones. A separate text model reads titles and tags to judge what posts are about.
**Two words to know.** *Recall*: of the altered records, how many did it catch? *Precision*: of those it flagged, how many were altered? In the brief's test both are 0.85.
**Weak spot:** it knows the tricks it was shown, not new ones.

## The planner
Each creator can sell one, two or three posts. The planner looks for the set worth the most inside every limit. It uses integer programming, which finds the true best answer, not a guess.
**Score:** three quarters expected views and one quarter low estimate, so a shaky promise counts for less.

## How the parts connect
1. **The brief** gives topics, categories and what to avoid.
2. **The fit rule.** Over a creator's latest 20 posts, the text model must give the brief's categories at least 60% on average, at most 10% of posts may touch the avoid list, and they must have posted at least 3 times in 28 days.
3. **The agents.** Influencer Intel gives expected views and a low estimate. Trend Scout may raise or lower a creator's worth by 10% at most. The Auditor gives a risk.
4. **The risk lines.** Under 40% the planner buys as normal. From 80% it buys nothing. In between, the case is argued: buy, one post at most, or nothing.
5. **The planner's five limits.** ₹10,00,000 in all, at least 4 creators, at most 2 with a million followers, at most 3 posts each, at most 35% of the budget on one.
6. **A person** approves.

Judges change one limit live, so know these five.

## The language model
Claude reads the brief, settles doubts and answers questions. **It never makes a forecast.** The page checks its figures and states what really changed.

## How we test honestly
- **Baselines:** simple rules we must beat.
- **Interval:** we draw the creators again 1,000 times (2,000 in the audit) and see how much the answer moves. If the whole interval is above zero, we call it a win.
- **Ablation:** remove one agent and see what changes.
- **Leakage:** a model that peeks at the future looks brilliant and is useless. We delete the future and check that nothing changes.

## What to say when you do not know
"We did not test that." It is a good answer. Never guess a number.

## Who explains what
| Part | Learn from |
|---|---|
| Data and testing | `DATA.md`, [leakage_audit.md](leakage_audit.md) |
| Influencer Intel and ranges | [calibration_results.md](calibration_results.md) |
| Trend Scout and Auditor | [ablation_results.md](ablation_results.md), [fraud_evaluation.md](fraud_evaluation.md) |
| Planner, website and Claude | [planner_validation.md](planner_validation.md), then use the planner live |
