# Technical audit of Paisa vasool

28 December 2026. The submitted system, its models and its final-test results are **unchanged**. The lock in `results/freeze.json` still verifies. Everything here is new, kept in `final_audit/`, and worked out after the final test.

## Executive summary
**What holds up**
- The original result reproduces exactly: 40 of 40 automatic points, by our own scoring of the brief's table.
- Our plan beats the most-followed plan by 9.8 million views (95% interval 3.2 to 17.0), and by 6.1 million when each real post counts once. The viral post adds nothing to that lead, because both plans bought it.
- Ranges are honest: 78.6% of posts and 80.2% of plan-date results inside an 80% range.
- No leak into any model. The planner is exact and never broke a limit.

**What does not**
- **Against our own planner without agents we show no difference** in views: +0.5 million, with an interval from -8.6 to +7.7.
- **Plan-date forecasts run high** against results capped at 12 times usual, which is what the model was trained to predict: on the final weeks by 15% in multiples of each creator's usual, and 8% in views. With no cap they were 13% low in views. One 237 million post makes that difference.
- **The Auditor learned the brief's recipes.** It catches 85% of the brief's three kinds of tampering, but on average only 9% of nine other kinds and 30% of four more. Single kinds run from 4% to 64%. It flags 3.8% of untouched creators.
- **The language model's rulings were poor on practice weeks:** 3 of 10 right.

**What we tried to improve, and did not adopt**

| Change | Result | Decision |
|---|---|---|
| Correct single-post forecasts (five methods) | None lowered the typical error, and three raised it | Keep the original |
| Scale plan-date forecasts by 0.95 | Interval 0.80 to 1.14, worse squared error | Not adopted |
| A separate correction for each side of the range | 9% narrower ranges, same coverage. One of 20 plans changed, for slightly fewer views | Not adopted. Fine for display |
| A wider Auditor (12 kinds of tampering) | Better on nine extra kinds together (46% against 9%), worse on the brief's three (73% against 85%) and on kinds neither was shown (21% against 30%) | Not adopted |

**Still unresolved**
- Whether the agents raise views at all needs more independent dates than this data holds.
- Real fraud: we have no confirmed cases, so nothing here measures it.
- The final test was run before a commit ID was sent. That cannot be undone, and the report says so.

## Before and after
| | Submitted | After the audit |
|---|---|---|
| Models, planner, final results | locked | the same, byte for byte |
| Evidence that the plan beats famous names | one total, dominated by one post | an interval, each post counted once, three campaigns, creator sizes |
| Claim about forecasts | "28% high once the top 1% is set aside" | in views, 8% high against the capped target and 13% low with no cap. The 28% cannot tell good from bad |
| Auditor | 8.5 of 10 in the brief's test | precision, recall, F1, false alarms, 16 kinds, and its blind spots |
| Leakage tests | 6 | the same 6 and 16 more, some of which plant a leak and check that it is caught |
| Planner check | brute force on small cases | a second exact method on 1,200 cases and all 20 real plans |

## How the audit was checked
Two reviewers who had not seen the work were asked to refute it. They raised 18 points, including wrong conclusions of ours about forecast bias and the wider Auditor. Each was fixed or is stated as a limit, and the main corrected numbers are close to the reviewers' own calculations. The reviewers were Claude Opus 5.6, the same model that did the work, so this is not a substitute for a human check.

A second pair then checked the finished papers and raised 23 more points, all fixed. The main ones: the audit could not run on a fresh copy, a practice gain for Influencer Intel was mostly one post counted twice, and the 15% was given without saying that results were capped.

## The papers
[robustness_results.md](robustness_results.md) · [calibration_results.md](calibration_results.md) · [ablation_results.md](ablation_results.md) · [fraud_evaluation.md](fraud_evaluation.md) · [leakage_audit.md](leakage_audit.md) · [planner_validation.md](planner_validation.md) · [final_metrics.json](final_metrics.json) · [judge_defence.md](judge_defence.md) · [team_guide.md](team_guide.md) · [technical_documentation.md](technical_documentation.md)

## Run it again
```bash
.venv/bin/python -m pip install -r final_audit/requirements.txt    # or: uv pip install -r final_audit/requirements.txt
.venv/bin/python final_audit/run_audit.py                          # after reproduce.py; about 15 minutes; needs Node 24; compares every number
```
