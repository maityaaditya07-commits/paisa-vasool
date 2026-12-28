# Does any model see the future?

**We found no leak into any model input, label or correction.** One had been found and fixed before the final test. Two limits of the dataset remain and are stated below.

A second AI reviewer (Claude Opus 5.6) repeated the main check in a stronger form, rebuilding the 4 August plan with every later post physically deleted, and got the same plan.

| Question | Finding | How it is tested |
|---|---|---|
| Features from future posts | None. A row dated D reads results of posts at least 7 days old and captions from before D | Later posts and young results are scrambled, and no feature moves |
| Rolling averages | Windows end before the prediction date | Same test |
| A whole plan, end to end | Identical when no later post exists at all | Future posts, their content scores and topics are deleted, for two dates |
| Follower counts | Used only for prices and the most-followed baseline, as the brief allows | No feature is named after followers, subscribers or price |
| Unseen creators | 235 creators, drawn with a published seed, in no training or tuning rows | The rows handed to each learner are caught and compared with the published list |
| Topic growth labels | Every label ends before tuning opens | The learner's dates are caught just before training |
| Plan-date labels | Every 28-day outcome used in training ends before tuning opens | Same |
| Calibration | Corrections use practice weeks only | Worked out again from practice rows alone, and equal |
| Work done before the split | Word weights use training weeks only. The topic list uses the last training year | Changing unseen creators' data moves no other creator's features |
| Duplicate posts | 0 | Counted |
| Do these tests work? | Yes: planted leaks are caught | A feature that skips the 7-day wait fails the feature check. Topics that know their true growth, and a fit rule that reads four weeks ahead, each fail the whole-plan check |

## Issues found, and what happened to them
1. **A clue saw the future (before the lock).** A feature weighed similar posts by results not yet known. Fixed, retrained, and a test now fails if it comes back.
2. **Practice scores for the unseen creators were seen once, before the lock.** Nothing was fitted or chosen on them. In the report's limits.
3. **Older results kept growing after the prediction date.** All views were read in October and November 2019, at least 31 days after publishing. So a creator's earlier posts include views earned after our plan date. The brief allows this for posts at least 7 days old. In real use those numbers would be a little lower.
4. **Who is in the data was partly decided later.** A channel is included only if it appears in a 2019 list of channels with at least 10,000 subscribers, and only posts still online were collected. Creators who shrank, left or deleted posts are missing. This touches our plan and the baselines alike, but the results describe **creators who survived**. The channel category used for selection is a late snapshot too.
5. **The practice scores of the Auditor reuse creators it trained on.** The final test does not. The audit adds creators kept out for choosing cut-offs.
6. **A note in the locked code is too strong.** `engine/prepare.py` says nothing about the test weeks can influence who is studied. Because of point 4 that is not strictly true. The file is locked, so we correct it here and in `DATA.md`.

Tests: `final_audit/tests/test_leakage.py` and `tests/test_no_leaks.py`. Numbers: `results/leakage.json`.
