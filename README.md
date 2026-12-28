# Paisa vasool

**A spending plan a brand can question.** Give it a campaign brief and ₹10,00,000. It picks which creators to back, how many posts to buy from each and what to expect, with reasons. A person approves every plan.

Built for EnCode, UDGAM 27 (E-Cell, IIT Guwahati). Problem: *Spend It Right*, by Live2.ai.

- **Team:** [Team name]: [Member 1], [Member 2], [Member 3], [Member 4]
- **Code:** [GitHub link]
- **Prototype:** [Prototype link]

## What to open

| File | What it is |
|---|---|
| `submission/Paisa-vasool-report.pdf` | The report, 5 pages: data, method, results, errors, limits |
| `submission/Paisa-vasool-deck.pdf` | The slides, 21 pages |
| `submission/Paisa-vasool-deck.pptx` | The same slides, editable in PowerPoint |
| `submission/Day-7-practice-results.pdf` | Practice results for the day 7 milestone |
| `submission/Paisa-vasool-demo.mp4` | A 2-minute demo: one brief, followed to an approved plan |
| `submission/Paisa-vasool-demo.srt` | Subtitles for the video |
| `site/index.html` | The website, with the working planner |
| [SETUP.md](SETUP.md) | How to run, test, reproduce and deploy everything |
| [final_audit/technical_audit.md](final_audit/technical_audit.md) | Our own audit after the final test |

Short of time? Watch the video, then read page 1 of the report.

## How it works

1. **Influencer Intel** predicts the views of a creator's next posts, with a low and a high estimate.
2. **Trend Scout** finds topics likely to grow in the next four weeks.
3. **Campaign Auditor** checks whether a creator's record can be trusted.
4. **The planner** finds the best split of the money inside every limit.
5. **A person** asks questions, changes the plan and approves it. Nothing is paid by the system.

We trained the three agents ourselves on public YouTube data (YouNiverse, 2016 to 2019). Claude reads the brief, settles doubtful cases and answers questions. It never makes a forecast.

## Results of the final test

| Test | Ours | Baseline |
|---|---|---|
| Prediction error, later posts (lower is better) | 0.630 | 0.788 |
| Prediction error, unseen creators (lower is better) | 0.692 | 0.836 |
| Results inside the 80% range | 78.6% | 75 to 85% asked |
| Growing topics found, of 10 | 5.8 | 1.6 |
| Tampered records caught, of 10 | 8.5 | 2.0 |
| Views earned by the plan, five dates | 307.7 million | 297.8 million, most-followed creators |

By our own scoring of the brief's table, that is 40 of 40 automatic points.

## What we do not claim

- One creator made 96% of our total views. The most-followed plan bought that creator too.
- The agents did not earn more views than our own planner without them. Their clear value is catching tampered records.
- We made the tampered records ourselves. We have not tested on real fraud.
- We ran the final test before sending a commit ID, which the rules ask for first.

## The charts in `final_audit/plots/`

| File | Shows |
|---|---|
| `calibration_posts.png` | How close single-post forecasts were |
| `calibration_plan.png` | How high the plan's forecasts ran |
| `robustness_by_date.png` | Views on each test date, with and without the largest creator |
| `auditor.png` | Which kinds of tampering the Auditor catches and misses |

Creators appear only as codes, such as GA-1202.
