# Paisa vasool: setup and technical guide

The short introduction is in [README.md](README.md).

**A spending plan a brand can question.** Give it a campaign brief and ₹10,00,000. It picks which creators to back, how many posts to buy from each and what to expect, with a low and a high estimate and the reasons. A person approves every plan.

Built for EnCode, UDGAM 27 (E-Cell, IIT Guwahati). Problem: *Spend It Right*, by Live2.ai.

| Open this | To see |
|---|---|
| `deck/dist/index.html` | the deck, live, with 1,000 coins in 3D. Arrow keys move, `N` shows notes, `O` shows all slides |
| `app/dist/index.html` | the website: seven pages, each the colour of an Indian banknote, with the working planner |
| `submission/Paisa-vasool-report.pdf` | the report: data, method, results, errors, running cost |
| `submission/Paisa-vasool-demo.mp4` | one brief, followed from plain words to an approved plan |
| `submission/Paisa-vasool-deck.pdf`, `.pptx` | the same slides on paper and in PowerPoint |
| `final_audit/technical_audit.md` | our own audit after the final test: what holds up, what does not, and 20 hard questions |

## Results of the final test

Run once, after 41 files of code, models and data were locked (`results/freeze.json`). The rules ask for a GitHub commit ID before the final test. We ran the test before sending one, so the lock file, with its time and fingerprints, is our own record.

| Test | Ours | Baselines | Points |
|---|---|---|---|
| Error on later posts | 0.630 | 0.788 usual result; 0.713 against 0.977 for a prompted language model, on the same 100 posts | 12 of 12 |
| Error on unseen creators | 0.692 | 0.836 usual result; 0.585 against 0.676 on the same 100 posts. This last win is narrow: with other random seeds it holds 76 times in 100 | 6 of 6 |
| Results inside the 80% range | 78.6% | 75 to 85% asked, and our range is 32% narrower than the baseline's | 4 of 4 |
| Trend Scout, right of 10 | 5.8 | 1.6 last month's growers, 2.0 random | 4 of 4 |
| Campaign Auditor, caught of 10 | 8.5 | 2.0 sudden-jump rule | 4 of 4 |
| Spending plan, five dates | 307.7m views | 297.8m most-followed, 307.2m our planner without agents | 10 of 10 |

**Read the last line with care.** One creator is in every plan and made 96% of our total. The most-followed plan bought that creator too, so it does not explain our lead: 9.8 million views, with a 95% interval from 3.2 to 17.0. Leaving out the two creators both plans bought, it is 9.1 against 1.4 million. Against our own planner without agents we show no difference. The agents earn their place when records are false: over 100 plans with one creator in five faked, and doubts settled by a fixed rule, 4.7% of our money reached them, against 17.2% with no agents.

**What did not work.** The language model settles disputes, as the brief asks, but in practice weeks only three of its ten rulings were right, and a fixed rule of one post at most earned more. In the final test the two were about equal.

## An audit after the final test

`final_audit/` checks the submitted system without changing it. In short: the lead over the most-followed plan holds when each real post is counted once (6.1 million views, 1.5 to 11.1). The agents show no gain in views over our plain planner. Counted in views, plan-date forecasts on the final weeks ran 8% high against results capped at 12 times usual, which is what they were trained on, and 13% low with no cap. One 237 million post makes that difference. The Auditor catches 85% of the brief's kinds of tampering, but on average only 9% of nine other kinds and 30% of four more, all of it tampering we made ourselves. We tried to improve the forecasts and the Auditor, and adopted neither change.

```bash
.venv/bin/pip install -r final_audit/requirements.txt
.venv/bin/python final_audit/run_audit.py      # after reproduce.py; about 15 minutes; needs Node 24; compares every number
```

## Set up

macOS or Linux (on Windows, use WSL). Python 3.13. Node 24 is needed for the audit in `final_audit/`, for `npm run check`, and to rebuild the deck, the prototype or the video. FFmpeg is only needed for the video.

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
```

## One command

```bash
.venv/bin/python reproduce.py
```

The first run downloads 470 MB from Zenodo and prepares it. Then it runs the whole final test again with the locked models and compares every number with the saved results. On our laptop (Apple A18 Pro, 8 GB) that takes 5 to 7 minutes in all, after the download. It ends with `Every number matches the saved results`. If the download is cut off, run it again and it carries on. It needs about 1.4 GB of disk.

Add `--all` to train every model again too (about 20 minutes on our laptop). Retrained models come out slightly different: when we did it, two neighbouring trend topics swapped places, every other part of the final test matched to within a few digits, and the score was again 40 of 40. The locked ones are set aside first and put back at the end.

No time to download? `results/final/predictions.csv.gz` holds all 36,967 final predictions with their ranges and what happened: enough to work out the errors against the usual result. `results/llm_baseline/final_scored.csv` does the same for the 200 posts the language model was asked about.

## How it works

1. **Influencer Intel** (`engine/intel.py`, `features.py`, `planview.py`) predicts a post against the creator's usual result, with an 80% range. Gradient-boosted trees, trained from scratch on 380,395 posts.
2. **Trend Scout** (`engine/trend.py`, `topics.py`) forecasts which of 320 fixed topics will grow over four weeks.
3. **Campaign Auditor** (`engine/auditor.py`, `content.py`, `brief.py`) looks for bursts, deleted stretches and swapped posts, and checks that a creator fits the brief: on average over their latest 20 posts, a text classifier must give the brief's categories at least 60%.
4. **The planner** (`engine/planner.py`, `shared/planner.js`) finds the best split of the money inside every limit, exactly. A creator's worth is three quarters expected result and one quarter low estimate, so of two equal forecasts the steadier one wins.
5. **A language model** (Claude Opus 5.6) reads the brief, settles cases where the Auditor doubts a creator the others want, and answers the manager. It supplies no forecast. In the prototype, a reply with a figure that is not in the evidence is refused and asked again, and under every reply the page itself states what changed (`app/src/talk.js`). In the final test its rulings were checked afterwards: 13 figures quoted, none invented (`tools/afterwards.py`).

The prototype runs in the browser on predictions made for one plan date, 1 September 2019. The brief of our final test keeps the settings locked for that test. Every other brief starts with a stricter topic check, which the final test did not cover. Opened from disk it has no language model, so plain rules read your words and the page says so. Published as a claude.ai artifact it uses Claude, and claude.ai chooses which Claude model answers. The final test and the recorded demo used Claude Opus 5.6.

## Checks

```bash
.venv/bin/python -m pytest -q              # nothing sees the future; the planner matches brute force
cd tools && npm install && npm run check   # the browser planner, 670 checks on wording, and the page itself
```

Run the one command first, because the tests need the prepared data. `reproduce.py` checks the lock itself. `engine/freeze.py verify` passes only on the computer that made the lock: one rebuilt file lists the same topics in another order.

`npm run all` rebuilds the deck, the prototype, the PDF, the PowerPoint file and the report. `npm run video` redraws the demo video.

## Put the website online

`site/` is ready for any static host: the website, the live deck at `/deck/`, a 404 page and a picture for shared links. There is no server, no key and no outside request.

- **Vercel or Netlify:** import the repository. `vercel.json` and `netlify.toml` already point at `site/`, so there is nothing to build.
- **Netlify without GitHub:** drag the `site` folder onto app.netlify.com/drop.
- **GitHub Pages:** in Settings, Pages, choose the source "GitHub Actions". Every push to `main` that changes `site/` then updates it.

Once you know the address, run `cd tools && npm install && npm run site -- https://your-address` and deploy again, so shared links show a picture. Run the same command after any change to the website or deck.

On these hosts the planner reads briefs with plain rules, and says so. Claude answers only on the claude.ai version of the page.

## What is where

| Folder | Holds |
|---|---|
| `engine/` | data, features, the three agents, the planner and the test. Locked |
| `models/` | the trained models. Locked |
| `results/final/` | the final test. `results/tune/` holds the practice results. The prediction, trend and Auditor scores are from before the lock. The plan files were worked out again afterwards with the locked settings |
| `results/llm_baseline/` | the language model baseline: prompt, the 200 posts and every answer |
| `results/settle/` | the evidence and the language model's ruling in every dispute, in the final test and in practice weeks |
| `results/demo/` | a recorded conversation with Claude through the prototype, used in the video |
| `deck/`, `app/`, `shared/` | the deck, the prototype and what they share |
| `final_audit/` | the audit: papers, code, results, plots, tests, and the first version of the report and deck |
| `site/` | the website and deck, ready to deploy |
| `tools/` | builders and exports. `tools/analyse.py`, `afterwards.py`, `claims.py`, `importance.py`, `cost.mjs` and `timing.py` produce the figures quoted in the report |

The data note (sources, licence, gaps, split dates, seed, unseen creators) is in [DATA.md](DATA.md).

## Running cost

About $0.04 of language model text for a plan (reading a brief, one dispute, one question). The whole conversation in our video, a brief and six messages, comes to about $0.19. The model's own thinking is billed on top, and we could not measure it. 2.2 seconds to predict, audit and plan for 326 creators once the data is loaded. About 0.02 seconds to plan again after a change.

## Declared

scikit-learn, SciPy (HiGHS), NumPy, pandas, pyarrow, orjson, pytest, Matplotlib, pypdf, Pillow, fontTools, Brotli, Typst, three.js, esbuild, @napi-rs/canvas, pptxgenjs, JSZip, scroll-craft by Nate Herk (MIT, runs the scroll sections of the website), FFmpeg. Language model: Claude Opus 5.6, for the baseline, the disputes, the recorded conversation and reviews of our code. AI coding tool: Claude Code wrote the code, the report and the deck. Typeface: Anek by Ek Type, open licence. Data: YouNiverse, CC BY 4.0.

## Limits

Past posts suggest what may work; they do not prove what will. The data is YouTube in English, 2016 to 2019, and says nothing about who is watching. Leaving out the one runaway creator, our plans earned half of what we forecast. We saw practice scores for the unseen creators once, before the lock; nothing was fitted on them. The report has the rest.
