# Technical documentation

How the submitted system is built, trained and tested. It describes the locked version. File names are in brackets.

## 1. Architecture
1. **Brief** → categories, things to avoid and a budget. For the tested brief these were fixed by hand (`brief.py`). In the prototype a language model reads free text and also finds topics and limits (`app/src/talk.js`).
2. **Three agents** work apart, on data up to the plan date only.
   - Influencer Intel: expected views and an 80% range (`intel.py`, `planview.py`).
   - Trend Scout: topics likely to grow in four weeks (`trend.py`, `topics.py`).
   - Campaign Auditor: a risk between 0 and 1, and whether the creator fits the brief (`auditor.py`, `content.py`, `brief.py`).
3. **Planner**: an integer program over creators and one, two or three posts (`planner.py`; the same rules in the browser, `shared/planner.js`).
4. **Doubts**: from 80% risk a creator is blocked. Between 40% and 80% a language model rules: buy, one post at most, or nothing.
5. **A person** questions, changes and approves. Nothing is paid by the system.

## 2. Data and split
YouNiverse (Ribeiro and West, 2021), CC BY 4.0. Details and known gaps: [DATA.md](../DATA.md).

| Window | Dates | Used for |
|---|---|---|
| Training | January 2016 to 8 June 2019 | fitting every model |
| Practice (tuning) | 9 June to 3 August 2019 | offsets, range widths, thresholds, the caution weight |
| Final test | 4 August to 28 September 2019 | opened once, after the lock |

235 creators (10%, seed 20270115) are kept out of training and tuning. Results count as known only when a post is at least 7 days old.

## 3. Features
**Influencer Intel, single post: 67.**
- 34 from the creator's history: their latest five results, means, medians and quartiles over 3 to 100 posts, spread, slope, posting rhythm, like rate, and how posts in the same category had recently done, over four weeks ending a week earlier.
- 33 from the new caption: length, words, punctuation, time of posting, category, and how the creator's *similar* earlier posts did.

**Influencer Intel, plan date: 39.** The same 34 history features and 5 more, one of them the number of posts bought. Future captions are unknown, so none are used.

**Trend Scout: 22.** Recent growth, distance from the level of the past 26, 52 and 104 weeks, the same weeks one and two years ago, number and variety of creators, noise, and the season.

**Campaign Auditor: 36.** Bursts (7), likes (14), gaps, length and level of the history (7), and swapped posts (8).

Follower counts are never a model input. They set prices and the most-followed baseline.

## 4. Models and training
All are trained from scratch with scikit-learn on a laptop. No pre-trained model makes a forecast.

| Model | Type | Main settings |
|---|---|---|
| Single post, middle | average of 3 boosted-tree models of the median | 500 trees, 63 leaves, at least 200 rows a leaf, rate 0.05 |
| Single post, range | 2 models, 10th and 90th percentile | the same |
| Plan date, expected | average of 2 Poisson models of the average total | 260 trees, 24 leaves, results capped at 12 times usual |
| Plan date, range | 2 models, 10th and 90th percentile | 260 trees, 24 leaves, results not capped |
| Trend Scout | 3 classifiers, averaged, rank the topics; 3 regressors estimate the growth | 220 trees, 12 leaves, rate 0.04 |
| Auditor | average of 3 classifiers; one more names the kind of trouble | at most 200 trees, stopped early (98 to 123 used), 15 leaves, at least 25 rows a leaf |
| What a post is about | linear classifier on hashed words and word pairs | 262,144 columns, trained on uploaders' categories |

The target for a single post is `log((views + 1) / (usual + 1))`, where usual is the median of the latest 10 usable posts. The post models learn from 3,80,395 posts of the last 18 months of training. The Auditor learns from histories we altered ourselves.

## 5. Validation strategy
- Choices were made on practice weeks: one offset and one width for the ranges, the 40% and 80% lines, the 0.25 caution weight and Trend Scout's 10% say.
- 41 files were locked with fingerprints (`results/freeze.json`), then the final test ran once.
- Audit corrections were fitted on practice weeks, and compared there on creators left out (5 groups).

## 6. Baselines
| For | Baseline |
|---|---|
| Views of a post | the creator's usual result; a prompted language model on the same 200 posts |
| Range | one fixed range from training errors |
| Topics | last month's fastest growers; random choice; in the audit, the same weeks last year |
| Tampering | the brief's sudden-jump rule |
| Plan | the most-followed creators who fit; our own planner without agents |

## 7. Metrics
- **Error:** mean absolute error of the log result (MAE). RMSE and bias are added in the audit.
- **Range:** share of results inside an 80% range, and its width.
- **Topics:** right picks out of 10. A pick is right if the topic lands in the fastest-growing fifth.
- **Auditor:** altered creators among the 10 riskiest of 50. The audit adds precision, recall, F1 and false alarms.
- **Plan:** views earned by the posts bought. A post never published earns zero, and so does money given to an altered creator.
- **Uncertainty:** 95% intervals from drawing whole creators again. Posts by one creator are not independent, so drawing posts would make intervals too narrow.

## 8. Test methodology
| Tests | What they check |
|---|---|
| `tests/` | the original tests: nothing sees the future, and the planner matches brute force |
| `final_audit/tests/test_leakage.py` | what each learner is handed, a plan rebuilt with the future deleted, and planted leaks |
| `final_audit/tests/test_audit.py` | the audit's own numbers, worked out a second way |
| `tools/check_planner.mjs`, `check_app.mjs`, `check_page.mjs` | the browser planner, the wording and the page |
| `reproduce.py`, `final_audit/run_audit.py` | rebuild every saved number and compare |

## 9. Software and AI declarations
**Software:** Python 3.13, scikit-learn, SciPy (HiGHS), NumPy, pandas, pyarrow, orjson, pytest, Matplotlib, Typst, pypdf, Pillow, fontTools, Brotli. Node 24, three.js, scroll-craft by Nate Herk (MIT), esbuild, @napi-rs/canvas, pptxgenjs, JSZip, FFmpeg. Typeface: Anek by Ek Type (open licence).

**AI:** Claude Opus 5.6 gave the language model baseline, settled the doubtful cases, answered in the recorded conversation and reviewed the work. Claude Code wrote the code, the report, the deck and this audit. No language model supplies a forecast, and none replaced a trained model.
