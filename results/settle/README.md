# How each dispute was settled

- `prompt.txt` is the only instruction the language model got. It was locked before the final test.
- `tune/` and `final/` hold the evidence files, one per plan date and round. Every file went to a separate call. The calls were not told which round had faked records.
- `*_packs.json` is the same evidence as our code reads it. `*_decisions.json` holds every ruling with its reason, and any figure the locked checker could not find in the evidence.
- `tune_decisions.json` lists five such figures. They are false alarms: all five are in the evidence with a minus sign, which the locked checker cannot read. The full recount in `results/final/afterwards.json` finds none invented.
- The practice rulings were made again on 28 December 2026 with the locked prompt and the locked risk thresholds, because the first practice round had used earlier ones. The final test's rulings were made once and never repeated.
- One practice file, `tune/date4_A.json`, timed out three times without an answer. We asked it again with less thinking time and kept that answer.
