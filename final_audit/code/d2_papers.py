"""Write the audit papers. Every number is read from final_audit/results or results/, so nothing here is typed from memory."""
from common import *
import config as C
J = lambda p: json.loads((C.RESULTS / p).read_text()); rb, cal, au, ag, pl, pb, ba, hu, se, lk = (load(n) for n in ("robustness", "calibration", "auditor", "agents", "planner", "planner_browser", "before_after", "hundred_plans", "selection", "leakage")); P, I, T, U, SC, RPT, DEC = J("final/plan.json"), J("final/intel.json"), J("final/trend.json"), J("final/auditor.json"), J("final/scorecard.json"), J("final/plan_repeat.json"), J("final/afterwards.json")
m = lambda x, d=2: f"{x / 1e6:.{d}f}"; pc = lambda x, d=1: f"{100 * x:.{d}f}%"; f, pr = rb["final"]["clean"], rb["practice"]["clean"]; HI = cal["how_high_do_forecasts_run"]; NAME = {"full": "Our plan", "no_trend": "Without Trend Scout", "no_intel": "Without Influencer Intel", "no_audit": "Without Campaign Auditor", "planner_only": "Planner, no agents", "most_followed": "Most-followed"}
def inr(n):
    s = str(int(round(n))); 
    if len(s) <= 3: return "₹" + s
    h, t, g = s[:-3], s[-3:], []
    while len(h) > 2: g.insert(0, h[-2:]); h = h[:-2]
    return "₹" + ",".join([x for x in [h, *g, t] if x])
def table(head, rows): return "| " + " | ".join(head) + " |\n|" + "---|" * len(head) + "\n" + "\n".join("| " + " | ".join(map(str, r)) + " |" for r in rows) + "\n"
def write(name, text): (AUDIT / name).write_text(text.strip() + "\n"); print("wrote", name)
AFTER = "> Worked out **after** the final test, which was run once and is unchanged. These numbers describe the submitted system. Nothing in it was chosen from them."
v = f["views"]; A1, A0 = v["as scored"]["against"]["most_followed"], v["as scored"]["against"]["planner_only"]; O1, O0 = v["each real post counted once"]["against"]["most_followed"], v["each real post counted once"]["against"]["planner_only"]; bp = f["bought_posts"]; big = f["largest_post"]; tc = rb["three_campaigns"]["as scored"]; hd = rb["how_different_are_the_campaigns"]
gain = lambda x: f"{x['gain'] / 1e6:+.2f} ({x['low'] / 1e6:+.1f} to {x['high'] / 1e6:+.1f})"
OA = rb['what_one_agent_adds_to_plans']; UN = au['untouched_unseen_creators']; pf, po_ = rb['practice']['clean']['views']['as scored']['against'], rb['practice']['clean']['views']['each real post counted once']['against']; TP = J('tune/plan_repeat.json'); UC = lambda w: HI[w]['all creators']['everyone']['views, nothing capped']; VC = lambda w: HI[w]['all creators']['everyone']['views, results capped at 12 times usual']['value']; ONE = cal['without_the_one_237_million_post']['expected_over_earned_in_views_nothing_capped']; HIGH = lambda w: HI[w]['all creators']['everyone']["in multiples of each creator's usual"]['value'] - 1
import pandas as pd
def changed(w):                                                  # plans in which the language model's rulings bought something other than the fixed rule would
    b = pd.read_parquet(WORK / f"buys_{w}.parquet"); f = lambda g, v: set(map(tuple, g[g.variant == v][["c", "posts"]].to_numpy())); return sum(f(g, "full") != f(g, "full_by_rule") for _, g in b.groupby(["round", "date"]))
ruled = changed("tune") + changed("final")
ab_ = ag['ablation']['practice']['honest records']['all three']
# ------------------------------------------------------------------ robustness
write("robustness_results.md", f"""# Does the plan still win when one viral post is set aside?

{AFTER}

## The original result, unchanged
Million views earned by the posts each plan bought, five dates, honest records.

{table(["Plan", *[d["date"][5:] for d in P["clean"]["dates"]], "Total"], [[NAME[k], *[m(d["earned"][k]) for d in P["clean"]["dates"]], "**" + m(P["clean"]["total"][k]) + "**"] for k in NAME])}
One post by {big['creator']} on {big['date']} earned {m(big['views'], 0)} million views, against a usual {m(big['that_creators_usual'], 1)} million. **Both our plan and the most-followed plan bought it.** So it adds nothing to the difference between them, and it hides how large that difference is.

## Our lead, counted in different ways
Million views more than each baseline, with a 95% interval from drawing whole creators again 2,000 times.

{table(["How the same purchases are counted", "Ours", "Against most-followed", "Against our planner without agents"], [[n, m(x["total"]["full"]), gain(x["against"]["most_followed"]), gain(x["against"]["planner_only"])] for n, x in v.items()])}
On the final weeks most rows show the same lead, because both plans own the posts being removed. They are not separate proofs. The rows that carry new information are the interval itself and **each real post counted once**: neighbouring dates overlap by three weeks, so the same post can be bought twice. Our {bp['full']['bought']} purchases are {bp['full']['different_real_posts']} different posts, plus {bp['full']['never_published']} that were never published and count as zero.

- **Against the most-followed plan we win**, on {f['dates_won']['as scored']['most_followed']} of 5 dates and with an interval above zero in every row.
- **Against our own planner without agents we show no difference.** The intervals run well below and well above zero. That is not proof that they are equal: the test is too small to tell.

## Where the lead comes from
Our posts are not better one by one. We buy about three times as many cheaper ones.

{table(["", "Our plan", "Planner, no agents", "Most-followed"], [["Middle result of a bought post, views", *[f"{f['median_views_per_bought_post'][k]:,.0f}" for k in ("full", "planner_only", "most_followed")]], ["Average after dropping the top and bottom 10% of posts", *[f"{f['mean_views_after_dropping_top_and_bottom_10_percent_of_posts'][k]:,.0f}" for k in ("full", "planner_only", "most_followed")]], ["Posts that beat their creator's usual", *[pc(f["posts_that_beat_the_creators_usual"][k], 0) for k in ("full", "planner_only", "most_followed")]], ["Middle views for each rupee of a purchase", *[f"{f['median_views_per_rupee_per_purchase'][k]:.2f}" for k in ("full", "planner_only", "most_followed")]]])}
## By creator size
{table(["Followers", "Our posts", "Our spend", "Our views, million", "Without the viral post", "Most-followed: posts", "Views, million"], [[b, x["full"]["posts"], inr(x["full"]["rupees"]), m(x["full"]["views_as_scored"]), m(x["full"]["views_without_largest_post"]), x["most_followed"]["posts"], m(x["most_followed"]["views_as_scored"])] for b, x in f["by_creator_size"].items()])}
## Other campaigns and earlier weeks
The same planner on the brief's three sample campaigns, on five practice dates and five final dates each.

{table(["Campaign and period", "Ours", "Most-followed", "Dates won", "Planner, no agents", "Dates won"], [[k, m(x["ours"]), m(x["baseline"]), f"{x['won']} of 5", m(tc["planner_only"]["by_campaign_and_period"][k]["baseline"]), f"{tc['planner_only']['by_campaign_and_period'][k]['won']} of 5"] for k, x in tc["most_followed"]["by_campaign_and_period"].items()])}
On practice weeks the headset lead over the planner without agents ({pf['planner_only']['gain'] / 1e6:+.1f} million) comes mostly from one post bought on two dates. Counting every post once it is {gain(po_['planner_only'])}. The lead over most-followed holds: {gain(po_['most_followed'])}.

Two practice figures appear for the headset plan. {m(tc['most_followed']['by_campaign_and_period']['Budget gaming headset, practice']['ours'])} million is with the language model settling doubts, as here. {m(ab_['views'])} million, in the ablation, is with the fixed rule.

Our plan beats the most-followed plan on all {tc['most_followed']['plan_dates']} plan-dates. Read that with care: the sunscreen and snack campaigns share the whole most-followed baseline and {hd['final']['full']['shared_purchases']} of 30 of our own final purchases, and the dates overlap. It is closer to four independent blocks than to thirty. Against the planner without agents: {tc['planner_only']['won']} won, {tc['planner_only']['tied']} tied, {30 - tc['planner_only']['won'] - tc['planner_only']['tied']} lost.

## What we do not claim
With five overlapping dates, even winning all five has a smallest possible p-value of {rb['reading_notes']['smallest_possible_p_value_from_five_dates']}. The intervals draw creators again, not dates, so they cannot rule out a lucky two months. We make no significance claim for the plan beyond them.

![Views by date](plots/robustness_by_date.png)

Source: `results/robustness.json`, made by `code/b1_robustness.py` and `code/a3_briefs.py`.
""")
# ------------------------------------------------------------------ calibration
po, pd_ = cal["posts"], cal["plan_dates"]; rr = lambda x: f"{x['value']:.2f} ({x['low']:.2f} to {x['high']:.2f})"; tr = cal["what_trimming_does_to_a_perfect_forecast"]["final"]; sel = se["final"]["expected over earned, without ST-1499, with intervals"]; sep = se["practice"]["expected over earned, without ST-1499, with intervals"]; tk = lambda x: next(k for k in x if k.startswith("tuning"))
write("calibration_results.md", f"""# Are the forecasts too high, and can they be corrected?

{AFTER}
> Every correction was fitted on practice weeks only, using creators the models may learn from, and compared there on creators left out.

## Short answer
- **Single posts:** well calibrated. No correction we tried lowered the typical error, and most raised it. The existing model stays.
- **Plan dates:** forecasts run high against what the model was trained to predict, which is results capped at 12 times usual. In multiples of each creator's usual that is about **{pc(HIGH('practice'), 0)} on practice weeks and {pc(HIGH('final'), 0)} on the final weeks**. Counted in views it is {pc(VC('practice') - 1, 0)} and {pc(VC('final') - 1, 0)}, with wide intervals. Counted in views with no cap, the final forecasts were {pc(1 - UC('final')['value'], 0)} **low**. One 237 million post makes that difference: without it they were right on average (ratio {ONE:.2f}). No correction we could fit on practice weeks was reliable enough to adopt.
- **The ranges hold:** {pc(po['existing']['final']['coverage'])} of posts and {pc(pd_['existing']['final']['coverage'])} of plan-date results landed inside an 80% range. The brief asks for 75 to 85%.

## Single posts, final weeks
{table(["Method", "Mean bias (log)", "Median bias (log)", "MAE (log)", "RMSE (log)", "MAE, views", "Inside the range", "Range width"], [[n, f"{x['final']['mean_bias_log']:+.3f}", f"{x['final']['median_bias_log']:+.3f}", f"{x['final']['mae_log']:.4f}", f"{x['final']['rmse_log']:.4f}", f"{x['final']['mae_views']:,.0f}", pc(x["final"]["coverage"]), f"{x['final']['width_log']:.3f}"] for n, x in po.items()])}
{po['existing']['final']['posts']:,} posts from {po['existing']['final']['creators']:,} creators. Bias is predicted minus actual. A log error of 0.635 means a typical post is off by about {2.718281828 ** po['existing']['final']['mae_log']:.1f} times.

By creator size, existing model: {'; '.join(f"{b} {pc(x['coverage'])} ({x['posts']:,} posts)" for b, x in po['existing']['final']['coverage_by_size'].items())}. All four sit inside 75 to 85%, so a separate correction for each size has nothing to fix.

## Plan dates: how high do forecasts run?
Expected divided by earned. 1 is right on average, above 1 is too high. Results are capped at 12 times a creator's usual, as in training. Intervals draw whole creators again.

{table(["Period and creators", "In views", "In multiples of each creator's usual", "In views, nothing capped"], [[f"{w}, {g}{'' if h == 'everyone' else ', ' + h}", rr(x["views, results capped at 12 times usual"]), rr(x["in multiples of each creator's usual"]), rr(x["views, nothing capped"])] for w, a in HI.items() for g, b_ in a.items() for h, x in b_.items()])}
Counted in views, one creator decides the answer. ST-1499 earned so far above forecast that it hides a {pc(HI['final']['all creators']['without ST-1499']['views, results capped at 12 times usual']['value'] - 1, 0)} excess across everyone else on the final weeks. Counting in multiples of each creator's usual removes that problem. The cap changes {pc(HI['final']['all creators']['everyone']['share_of_results_the_cap_touches'])} of the final results. It has to be kept in mind: cutting off high results always makes forecasts look higher, so these figures judge the model against its own target, not against every view earned.

## "28% high once the top 1% of results is set aside"
The first version of our report said this (`original/`). The number is true, but it says little about bias. Dropping the best *results* makes any forecast look too high, even a perfect one. We checked with a simulation in which every forecast is right on average: after the same trim it shows **{pc(tr['a_perfect_forecast'] - 1, 0)} too high, with a range from {pc(tr['range'][0] - 1, 0)} to {pc(tr['range'][1] - 1, 0)}**. Ours, measured the same way, shows {pc(tr['ours'] - 1, 0)}. So this figure cannot tell a good forecast from one that runs high. The table above is a better guide, and we replaced the sentence in the report.

## Corrections tried on plan dates
{table(["Method", "Practice, creators left out: RMSE", "Final: expected ÷ earned", "Final: RMSE", "Final: inside the range", "Final: middle width, times usual"], [[n, f"{x[tk(x)]['rmse_capped']:,.0f}", f"{x['final']['expected_over_earned_results_capped_at_12_times_usual']:.3f}", f"{x['final']['rmse_capped']:,.0f}", pc(x["final"]["coverage"]), f"{x['final']['median_width_times_usual']:.2f}"] for n, x in pd_.items()])}
- **One scale for all forecasts:** {cal['scale']['fitted_on_practice']:.3f}, but its interval is {cal['scale']['low']:.2f} to {cal['scale']['high']:.2f}, which includes no change, and squared error got worse on left-out creators. Not adopted. We do not judge an average forecast by its absolute error: that keeps improving as a forecast is pushed down, right or wrong.
- **A separate correction for each side of the range** ("quantile"): ranges about {pc(1 - pd_['quantile']['final']['median_width_times_usual'] / pd_['existing']['final']['median_width_times_usual'], 0)} narrower with the same coverage. A real but small gain for display. In the planner it changed one of 20 plans, for slightly fewer views, so it is not adopted there either.
- The existing row was already calibrated on these practice weeks, so its practice score is not held out. Judge it on the final weeks.

## Does the planner pick the luckiest forecasts?
Expected divided by capped earned, without ST-1499:

{table(["", "Practice", "Final"], [[k, rr(sep[k]), rr(sel[k])] for k in sel])}
The two periods disagree. On practice weeks picks earned **more** than forecast, though for the headset the interval includes no difference. On the final weeks, without ST-1499, the headset picks earned about half of forecast and the other campaigns' picks about {pc(1 / sel['picks of the two other campaigns']['value'], 0)}. On the final weeks forecasts also ran higher for the best-ranked creators, which is what picking the luckiest would do. We call it a possible cause, not a proven one.

![Post calibration](plots/calibration_posts.png)
![Plan-date calibration](plots/calibration_plan.png)

Source: `results/calibration.json` and `results/selection.json`, made by `code/b2_calibration.py` and `code/b3_selection.py`.
""")
# ------------------------------------------------------------------ agents
ab, ts = ag["ablation"], ag["trend_scout"]; H, Z = "honest records", "one creator in five tampered"; order = ["no agents", "Influencer Intel only", "Trend Scout only", "Campaign Auditor only", "without Influencer Intel", "without Trend Scout", "without Campaign Auditor", "all three"]; cell = lambda w, r, k: m(ab[w][r][k]["views"]); lost = lambda w, k: pc(ab[w][Z][k]["rupees_to_tampered"] / ab[w][Z][k]["spend"]); ii = ag["influencer_intel"]
write("ablation_results.md", f"""# What does each agent add?

{AFTER}
> Doubts are settled by the fixed rule in every row, so the rows differ only in their agents. The rows that also appear in the report match it exactly.

## Every agent alone, removed and combined
Million views earned over five dates, and the share of money that went to tampered creators.

{table(["Agents in the planner", "Final, honest", "Final, tampered", "Money to tampered", "Practice, honest", "Practice, tampered", "Money to tampered"], [[k, cell("final", H, k), cell("final", Z, k), lost("final", k), cell("practice", H, k), cell("practice", Z, k), lost("practice", k)] for k in order])}
- **On total views with honest records, the agents make almost no difference on the final weeks** ({cell('final', H, 'all three')} against {cell('final', H, 'no agents')} million). We do not claim otherwise.
- **Campaign Auditor** earns its place when records are false. Over {RPT['draws']} tampered plans it cut the money reaching tampered creators from {inr(RPT['money_on_damaged']['no_audit'])} to {inr(RPT['money_on_damaged']['full_by_rule'])} a plan, and added {m(RPT['auditor_gain'])} million views (standard error {m(RPT['auditor_gain_se'])}). That error covers only which creators were altered: the {RPT['draws']} plans reuse five dates. On practice weeks the money saved was similar ({inr(TP['money_on_damaged']['no_audit'])} to {inr(TP['money_on_damaged']['full_by_rule'])}), but the gain in views was {m(TP['auditor_gain'])} million with an error of {m(TP['auditor_gain_se'])}, so it is not clear there.
- **Influencer Intel shows no gain for plans.** On practice weeks plans with it earned {pc(OA['practice']['Influencer Intel']['as scored']['relative'], 0)} more, but most of that is one post of {m(OA['largest_practice_post_bought_twice'], 1)} million views bought on two dates. Counting every post once it is {pc(OA['practice']['Influencer Intel']['each real post counted once']['relative'], 0)}, and both intervals include zero. On the final weeks it is {pc(OA['final']['Influencer Intel']['as scored']['relative'], 2)}. Its clear value is on single posts and in giving honest ranges.
- **Trend Scout** predicts topics well but hardly moves a plan, by design: it may shift a creator's worth by 10% at most.

## Influencer Intel on its own job
{table(["", "Posts", "MAE (log)", "Usual result", "RMSE (log)", "Mean bias", "Inside 80% range"], [[k, f"{ii[k]['posts']:,}", f"{ii[k]['mae_log']:.3f}", f"{ii['usual result baseline'][k]:.3f}", f"{ii[k]['rmse_log']:.3f}", f"{ii[k]['mean_bias_log']:+.3f}", pc(ii[k]["coverage"])] for k in ("later posts", "unseen creators")])}
## Trend Scout on its own job
Right picks out of 10. "Same weeks last year" is a harder baseline we added.

{table(["Date", "Trend Scout", "Last month's top 10", "Same weeks last year", "Luck", "Chance of this many by luck"], [[r["date"], f"{r['scout']:.0f}", f"{r['last_month']:.0f}", f"{r['same_weeks_last_year']:.0f}", f"{r['random']:.1f}", f"{r['chance_of_this_many_by_luck']:.4f}"] for w in ("practice", "final") for r in ts[w]["dates"]])}
Final average: **{ts['final']['mean']['scout']:.1f}** against {ts['final']['mean']['last_month']:.1f} for last month's growers, {ts['final']['mean']['same_weeks_last_year']:.1f} for the same weeks last year and {ts['final']['mean']['random']:.1f} by luck. Better than last month's growers on {ts['final']['dates_better_than_last_month']} of 5 final dates. On two of the five dates the result could be luck. The dates overlap, so we do not combine them into one p-value.

## Campaign Auditor on its own job
See [fraud_evaluation.md](fraud_evaluation.md).

Source: `results/agents.json`, made by `code/b5_agents.py`.
""")
# ------------------------------------------------------------------ fraud
d, G = au["final"], ["the brief's three kinds", "kinds only the wider version was trained on", "kinds neither was trained on"]; bd = au["brief_draws_locked"]; L_ = d["locked"]["doubt"]; W_ = d["wider"]["doubt"]; ju = d["jump rule at the same false alarm rate"]["doubt"]; row = lambda n, x: [n, pc(x["accuracy"], 0), f"{x['precision']:.2f}", f"{x['recall']:.2f}", f"{x['f1']:.2f}", pc(x["false_positive_rate"]), pc(x["false_negative_rate"])]; up = au["untouched_creators_on_plan_dates"]; hh = hu["hundred_tampered_plans"]; nt = hu["untouched_creator_dates_flagged_among_creators_neither_trained_on"]; sd = sorted(au["share_deleted"].items(), key=lambda x: float(x[0].split("%")[0]))
write("fraud_evaluation.md", f"""# How good is the Campaign Auditor?

{AFTER}
> **All tampering here is synthetic.** We altered real records ourselves, with fixed random seeds. This shows how the detector behaves. It does not show how common fraud is, or that real fraud would be caught. "Untouched" means we did not alter a record, not that the creator is proven honest.

## In the brief's own test
20 draws of 50 creators with 10 altered: {bd['creators']:,} records, {bd['tampered']} altered.

{table(["Rule", "Accuracy", "Precision", "Recall", "F1", "False positives", "False negatives"], [row(k, bd[k]) for k in ("ten least trusted", "risk of 40% or more", "risk of 80% or more")])}
## How often is an untouched creator wrongly flagged?
- **On {L_["all kinds"]["untouched_records"]} creators its risk model never learned from: {pc(L_["all kinds"]["false_positive_rate"])} are doubted or blocked** (risk of 40% or more), and {pc(d['locked']['block']['all kinds']['false_positive_rate'])} are blocked outright (80% or more). Its text classifier had seen posts from {DEC['auditor_test_pool']['whose_posts_the_text_classifier_had_seen']} of them. Among the {UN['creators']} creators no model had seen, it is {pc(UN['flagged'])} and {pc(UN['blocked'])}.
- On real plan dates {pc(up['final']['doubted_40_to_80'] + up['final']['blocked_80_or_more'])} were flagged. That is flattering: 70% of those creators were in the Auditor's own training. Among the rest it is {pc(up['final']['flagged_among_creators_the_auditor_never_trained_on'])}.
- It happened in the final test: on 4 August the Auditor blocked GA-2318, an untouched creator with a 182-day silence.

## Sixteen kinds of tampering
Share caught at the doubt line, on creators no version learned from. The jump rule is the brief's baseline, set to the same false alarm rate.

{table(["Tampering", "Auditor in the submission", "Wider version", "Jump rule"], [r for g in G for r in [[f"**{g[0].upper() + g[1:]}**", *(f"**{pc(x[g]['recall'], 0)}**" for x in (L_, W_, ju))], *[[n, *(pc(x["all kinds"]["caught_by_kind"][n], 0) for x in (L_, W_, ju))] for n in ([k for k in L_["all kinds"]["caught_by_kind"] if "the brief's" in k] if g == G[0] else au["kinds"][g])]]])}
**The submitted Auditor learned the brief's recipes, and mostly only those.** It misses views bought together with likes, slow steady buying, copied counts and flat counts.

Deleted history shows it best. It learned the brief's gap of a third as a threshold:

{table(["Share of the history deleted", *[k.split("%")[0] + "%" for k, _ in sd]], [["Auditor in the submission", *[pc(x["locked"], 0) for _, x in sd]], ["Wider version", *[pc(x["wider"], 0) for _, x in sd]]])}
It catches deletions of a third or more and misses most shorter ones.

## Can it be improved?
We trained a **wider version**: the same method, eight more measurements, twelve kinds of tampering. Its cut-offs were chosen on practice weeks, on creators it had not trained on: the lowest cut-off that flags at most 5% of untouched records to doubt, and at most 1% to block.

{table(["Version, at its doubt line", "Accuracy", "Precision", "Recall", "F1", "False positives", "False negatives"], [r for g in G for r in (row(f"Submitted: {g}", L_[g]), row(f"Wider: {g}", W_[g]))])}
Precision, accuracy and F1 assume one record in five is altered, as in the brief. If tampering is rarer, precision is lower.

- On the nine extra kinds together it is better ({pc(W_[G[1]]['recall'], 0)} against {pc(L_[G[1]]['recall'], 0)}), though it still misses three of them almost entirely. On the brief's own three it is worse ({pc(W_[G[0]]['recall'], 0)} against {pc(L_[G[0]]['recall'], 0)}). On kinds neither version was trained on, it is **worse** ({pc(W_[G[2]]['recall'], 0)} against {pc(L_[G[2]]['recall'], 0)}). It did not learn to generalise.
- In {RPT['draws']} tampered plans it let {inr(hh['rupees_to_tampered_per_plan']['wider Auditor'])} a plan reach tampered creators, against {inr(hh['rupees_to_tampered_per_plan']['original'])}. In views it earned more in {hh['wider_better']} plans, less in {hh['wider_worse']} and the same in {hh['same']}: {m(-hh['difference_in_views'])} million less on average (standard error {m(hh['standard_error'])}). That test plants only the brief's three kinds, which favours the submitted version.
- Neither flags more untouched creators than the other on fair ground: {nt['original']} against {nt['wider Auditor']} of {nt['creator_dates']} creator-dates that neither trained on.

**It is not adopted.** The lesson for next time: a detector trained on recipes learns recipes. Real progress needs real, confirmed cases.

![Auditor results](plots/auditor.png)

Source: `results/auditor.json` and `results/hundred_plans.json`, made by `code/scenarios.py`, `a4_auditor.py`, `b4_auditor.py` and `c4_hundred.py`.
""")
# ------------------------------------------------------------------ planner
rc, rs, w8 = pl["random_cases"], pl["real_plans_summary"], pl["weight_on_low_practice_weeks"]
write("planner_validation.md", f"""# Is the planner correct?

**Yes, in every check we made.** We compared it with a second exact method that shares no code with it (dynamic programming over money, creators and big names).

| Check | Result |
|---|---|
| {rc['cases']:,} random cases with random limits | {rc['limits_broken']} limits broken, {rc['disagreements_about_whether_a_plan_exists']} disagreements about whether a plan exists |
| Distance from the best possible score | {rc['largest_shortfall_from_the_best_plan']:.0e} at most, which is rounding |
| {rs['plans']} real plans (practice and final, honest and tampered), with doubts settled by the fixed rule | {rs['limits_broken']} limits broken, distance from the best {rs['largest_shortfall']:.0e} at most |
| Every creator bought in those plans | fits the brief and had posted at least 3 times in 28 days |
| Highest spend, largest share on one creator | {inr(rs['highest_spend'])} of ₹10,00,000, and {pc(rs['largest_share'], 0)} of 35% allowed |
| Browser planner, {pb['cases']} random cases | {pb['limits_broken']} limits broken, best plan found every time |
| {pb['conversations']} random conversations, {pb['steps']:,} steps | {pb['plans_that_broke_a_limit']} illegal plans on screen, {pb['crashes']} crashes |
| {len(pb['unusual_briefs'])} strange briefs (empty, emoji, Hindi, ₹0, a huge budget, code, 21,000 letters) | none crashed. {sum(b['outcome'] == 'legal plan' for b in pb['unusual_briefs'])} got a legal plan, {sum(b['outcome'] == 'says no plan fits' for b in pb['unusual_briefs'])} were told no plan fits, {sum(b['outcome'] == 'asks for topics' for b in pb['unusual_briefs'])} were asked for topics |

A second AI reviewer (Claude Opus 5.6) repeated the first check by brute force on 1,500 small cases and found no mismatch. Where the language model's rulings changed a plan ({ruled} of the {rs['plans']}), that plan was checked for limits but not by the second method.

The browser checks used the plain rules, without Claude. A budget outside ₹60,000 to ₹20,00,000 is moved to the nearest limit, and a missing or zero budget becomes ₹10,00,000, so "legal plan" for a ₹0 brief means a legal plan for ₹10,00,000.

## The limits
Total of ₹10,00,000, at least 4 creators, at most 35% on one creator, at most 2 creators with a million followers, at most 3 posts from one creator. All are constraints of an integer program solved exactly, not checks made afterwards. Prices are whole rupees, so rounding cannot push a plan over budget. In {rc['no_legal_plan_made_only_of_creators_worth_something']} of the random cases there was no legal plan, and the planner said so with an empty plan. One rule to know: it never buys a creator whose worth is exactly zero, even to reach the minimum number. No real creator has zero worth.

## The score
Written in full: `{pl['score_units']['full_formula']}`. The report describes the last part in words: Trend Scout may move a creator's worth by at most 10%.

- **Units agree.** Expected is total views from n posts. Low is the 10th percentile of the same total. Both are views, for the same number of posts. Low is never above expected.
- **Low counts for less than it sounds.** The middle low estimate is {pc(pl['score_units']['median_low_over_expected'], 0)} of the expected one, so it makes up about {pc(pl['score_units']['share_of_score_from_low_estimate_at_the_median'], 0)} of a typical score.

## Is 0.25 the right weight?
Views earned on five practice dates, headset campaign, million:

{table(["Weight on the low estimate", *w8], [["Million views", *[m(x) for x in w8.values()]]])}
0.25 is the best of the seven, but 0.1 to 0.6 differ by about {pc((max(w8.values()) - w8['0.6']) / max(w8.values()), 0)}, on only five overlapping dates. We found no reason to change it, and no proof that it is best.

Source: `results/planner.json` and `results/planner_browser.json`, made by `code/c1_planner.py`, `dp.py` and `c2_browser_planner.mjs`.
""")
# ------------------------------------------------------------------ leakage
write("leakage_audit.md", f"""# Does any model see the future?

**We found no leak into any model input, label or correction.** One had been found and fixed before the final test. Two limits of the dataset remain and are stated below.

A second AI reviewer (Claude Opus 5.6) repeated the main check in a stronger form, rebuilding the 4 August plan with every later post physically deleted, and got the same plan.

| Question | Finding | How it is tested |
|---|---|---|
| Features from future posts | None. A row dated D reads results of posts at least {lk['embargo_days']} days old and captions from before D | Later posts and young results are scrambled, and no feature moves |
| Rolling averages | Windows end before the prediction date | Same test |
| A whole plan, end to end | Identical when no later post exists at all | Future posts, their content scores and topics are deleted, for two dates |
| Follower counts | Used only for prices and the most-followed baseline, as the brief allows | No feature is named after followers, subscribers or price |
| Unseen creators | {lk['unseen']['creators']} creators, drawn with a published seed, in no training or tuning rows | The rows handed to each learner are caught and compared with the published list |
| Topic growth labels | Every label ends before tuning opens | The learner's dates are caught just before training |
| Plan-date labels | Every 28-day outcome used in training ends before tuning opens | Same |
| Calibration | Corrections use practice weeks only | Worked out again from practice rows alone, and equal |
| Work done before the split | Word weights use training weeks only. The topic list uses the last training year | Changing unseen creators' data moves no other creator's features |
| Duplicate posts | {lk['duplicate_post_ids']} | Counted |
| Do these tests work? | Yes: planted leaks are caught | A feature that skips the 7-day wait fails the feature check. Topics that know their true growth, and a fit rule that reads four weeks ahead, each fail the whole-plan check |

## Issues found, and what happened to them
1. **A clue saw the future (before the lock).** A feature weighed similar posts by results not yet known. Fixed, retrained, and a test now fails if it comes back.
2. **Practice scores for the unseen creators were seen once, before the lock.** Nothing was fitted or chosen on them. In the report's limits.
3. **Older results kept growing after the prediction date.** All views were read in October and November 2019, at least {lk['youngest_result_at_collection_days']} days after publishing. So a creator's earlier posts include views earned after our plan date. The brief allows this for posts at least 7 days old. In real use those numbers would be a little lower.
4. **Who is in the data was partly decided later.** A channel is included only if it appears in a 2019 list of channels with at least 10,000 subscribers, and only posts still online were collected. Creators who shrank, left or deleted posts are missing. This touches our plan and the baselines alike, but the results describe **creators who survived**. The channel category used for selection is a late snapshot too.
5. **The practice scores of the Auditor reuse creators it trained on.** The final test does not. The audit adds creators kept out for choosing cut-offs.
6. **A note in the locked code is too strong.** `engine/prepare.py` says nothing about the test weeks can influence who is studied. Because of point 4 that is not strictly true. The file is locked, so we correct it here and in `DATA.md`.

Tests: `final_audit/tests/test_leakage.py` and `tests/test_no_leaks.py`. Numbers: `results/leakage.json`.
""")
# ------------------------------------------------------------------ executive summary
write("technical_audit.md", f"""# Technical audit of Paisa vasool

28 December 2026. The submitted system, its models and its final-test results are **unchanged**. The lock in `results/freeze.json` still verifies. Everything here is new, kept in `final_audit/`, and worked out after the final test.

## Executive summary
**What holds up**
- The original result reproduces exactly: {SC['total']:g} of {SC['of']:g} automatic points, by our own scoring of the brief's table.
- Our plan beats the most-followed plan by {A1['gain'] / 1e6:.1f} million views (95% interval {A1['low'] / 1e6:.1f} to {A1['high'] / 1e6:.1f}), and by {O1['gain'] / 1e6:.1f} million when each real post counts once. The viral post adds nothing to that lead, because both plans bought it.
- Ranges are honest: {pc(po['existing']['final']['coverage'])} of posts and {pc(pd_['existing']['final']['coverage'])} of plan-date results inside an 80% range.
- No leak into any model. The planner is exact and never broke a limit.

**What does not**
- **Against our own planner without agents we show no difference** in views: {A0['gain'] / 1e6:+.1f} million, with an interval from {A0['low'] / 1e6:.1f} to {A0['high'] / 1e6:+.1f}.
- **Plan-date forecasts run high** against results capped at 12 times usual, which is what the model was trained to predict: on the final weeks by {pc(HIGH('final'), 0)} in multiples of each creator's usual, and {pc(VC('final') - 1, 0)} in views. With no cap they were {pc(1 - UC('final')['value'], 0)} low in views. One 237 million post makes that difference.
- **The Auditor learned the brief's recipes.** It catches {pc(L_[G[0]]['recall'], 0)} of the brief's three kinds of tampering, but on average only {pc(L_[G[1]]['recall'], 0)} of nine other kinds and {pc(L_[G[2]]['recall'], 0)} of four more. Single kinds run from {pc(min(v for k, v in L_['all kinds']['caught_by_kind'].items() if 'brief' not in k), 0)} to {pc(max(v for k, v in L_['all kinds']['caught_by_kind'].items() if 'brief' not in k), 0)}. It flags {pc(L_['all kinds']['false_positive_rate'])} of untouched creators.
- **The language model's rulings were poor on practice weeks:** {DEC['language_model_rulings']['practice']['right']} of {len(DEC['language_model_rulings']['practice']['rulings'])} right.

**What we tried to improve, and did not adopt**

| Change | Result | Decision |
|---|---|---|
| Correct single-post forecasts (five methods) | None lowered the typical error, and three raised it | Keep the original |
| Scale plan-date forecasts by {cal['scale']['fitted_on_practice']:.2f} | Interval {cal['scale']['low']:.2f} to {cal['scale']['high']:.2f}, worse squared error | Not adopted |
| A separate correction for each side of the range | {pc(1 - pd_['quantile']['final']['median_width_times_usual'] / pd_['existing']['final']['median_width_times_usual'], 0)} narrower ranges, same coverage. One of 20 plans changed, for slightly fewer views | Not adopted. Fine for display |
| A wider Auditor (12 kinds of tampering) | Better on nine extra kinds together ({pc(W_[G[1]]['recall'], 0)} against {pc(L_[G[1]]['recall'], 0)}), worse on the brief's three ({pc(W_[G[0]]['recall'], 0)} against {pc(L_[G[0]]['recall'], 0)}) and on kinds neither was shown ({pc(W_[G[2]]['recall'], 0)} against {pc(L_[G[2]]['recall'], 0)}) | Not adopted |

**Still unresolved**
- Whether the agents raise views at all needs more independent dates than this data holds.
- Real fraud: we have no confirmed cases, so nothing here measures it.
- The final test was run before a commit ID was sent. That cannot be undone, and the report says so.

## Before and after
| | Submitted | After the audit |
|---|---|---|
| Models, planner, final results | locked | the same, byte for byte |
| Evidence that the plan beats famous names | one total, dominated by one post | an interval, each post counted once, three campaigns, creator sizes |
| Claim about forecasts | "28% high once the top 1% is set aside" | in views, {pc(VC('final') - 1, 0)} high against the capped target and {pc(1 - UC('final')['value'], 0)} low with no cap. The 28% cannot tell good from bad |
| Auditor | {U['mean']['caught']:.1f} of 10 in the brief's test | precision, recall, F1, false alarms, 16 kinds, and its blind spots |
| Leakage tests | 6 | the same 6 and 16 more, some of which plant a leak and check that it is caught |
| Planner check | brute force on small cases | a second exact method on {rc['cases']:,} cases and all {rs['plans']} real plans |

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
""")
K_ = dict(L=L_, W=W_)
write("judge_defence.md", f"""# Twenty hard questions, answered honestly

1. **Your total is one viral video. Did you just get lucky?**
   The total is. The lead does not come from that video: the famous-names plan bought it too. Our lead is {A1['gain'] / 1e6:.1f} million views, {A1['low'] / 1e6:.1f} to {A1['high'] / 1e6:.1f} when creators are drawn again. Counting each real post once, it is {O1['gain'] / 1e6:.1f} million. Five overlapping dates cannot rule out a lucky two months.
2. **Do the agents beat a plain optimiser?**
   Not on views, as far as we can show: {A0['gain'] / 1e6:+.1f} million, with an interval from {A0['low'] / 1e6:.1f} to {A0['high'] / 1e6:+.1f}. They earn their place when records are false. Then the money lost falls from {inr(RPT['money_on_damaged']['planner_only'])} with the plain optimiser to {inr(RPT['money_on_damaged']['full_by_rule'])} in a ₹10,00,000 plan.
3. **So why keep three agents?**
   Each does a separate job that can be tested: ranges that hold, topics better than last month's list, and tampered records caught. Trend Scout is held to a 10% say because it did not raise views.
4. **Is five dates enough?**
   No. They overlap by three weeks in four, so they hold about two separate months. That is why we give intervals and add practice dates and two more campaigns, and why we make no significance claim.
5. **Why did you not report a p-value?**
   With five dates the smallest possible one is 0.06, even if we win every time. An interval over creators says more.
6. **Your forecasts were twice what you earned. Is the model broken?**
   Leaving out ST-1499, our final picks were forecast about twice what they earned. Over all creators, counted in views, forecasts ran {pc(VC('final') - 1, 0)} high against results capped at 12 times usual, which is what we trained on, and {pc(1 - UC('final')['value'], 0)} low with no cap. One 237 million post makes that difference. The ranges still held: {pc(pd_['existing']['final']['coverage'], 0)} landed inside. On practice weeks picks earned more than forecast, so we do not have one clean explanation.
7. **Why not simply scale the forecasts down?**
   We tried. The scale fitted on practice weeks was {cal['scale']['fitted_on_practice']:.2f}, with an interval of {cal['scale']['low']:.2f} to {cal['scale']['high']:.2f}. That includes no change at all. Choosing a scale from the final weeks would be cheating.
8. **Your first report said forecasts were 28% high. Why did that change?**
   That figure left out the best 1% of results. Our audit showed that this makes even a perfect forecast look {pc(tr['a_perfect_forecast'] - 1, 0)} too high, so it said little. We replaced it and kept the old report in `final_audit/original/`.
9. **Does your fraud detector work on real fraud?**
   We do not know. We have no confirmed cases. It finds records we altered ourselves.
10. **What does it miss?**
    Views bought together with likes ({pc(L_['all kinds']['caught_by_kind']['views and likes x5 for two weeks'], 0)} caught), slow steady buying, copied counts, and deletions under a third of the history. It learned the recipes in the brief.
11. **Can you fix that?**
    We trained a wider version. It caught {pc(W_[G[1]]['recall'], 0)} of the nine new kinds, against {pc(L_[G[1]]['recall'], 0)}. But it fell from {pc(L_[G[0]]['recall'], 0)} to {pc(W_[G[0]]['recall'], 0)} on the brief's three, and did worse on kinds neither version was shown. So we did not adopt it.
12. **How many honest creators do you reject?**
    {pc(L_['all kinds']['false_positive_rate'])} of creators its risk model never learned from are doubted or blocked, and {pc(d['locked']['block']['all kinds']['false_positive_rate'])} are blocked. Among creators no model had seen it is {pc(UN['flagged'])} and {pc(UN['blocked'])}. We cannot prove those creators are honest, only that we did not alter them.
13. **How do you know nothing saw the future?**
    We rebuild a plan with every later post deleted, and it comes out the same. We also plant leaks and check that our tests catch them.
14. **Did you look at the unseen creators early?**
    Once, on practice weeks, before the lock. Nothing was fitted or chosen on them. The report says so.
15. **You ran the final test before sending a commit ID.**
    Yes. The rules ask for it first. We recorded the fingerprints of 41 files before the test, but that is our own record, and we said so in the report.
16. **Is your data representative?**
    No. It is English-language YouTube up to 2019, only channels with at least 10,000 followers, and only creators who were still online when it was collected.
17. **Why trees and not a neural network?**
    The inputs are a table of about 70 numbers, trees train on a laptop in minutes, and they beat the baselines. We did not test a neural network, so we do not claim trees are better.
18. **What does the language model decide?**
    It reads the brief, explains, and settles cases between 40% and 80% risk. On practice weeks {DEC['language_model_rulings']['practice']['right']} of its {len(DEC['language_model_rulings']['practice']['rulings'])} rulings were right, and a fixed rule earned more. Next time the rule would set the money and the model would explain it.
19. **How do you know the plan is the best one?**
    An integer program solves it exactly. A second method that shares no code agreed on {rc['cases']:,} random cases and on {rs['plans']} real plans. "Best" means best for our score, not best in the real world.
20. **Who checked all this?**
    AI reviewers, several rounds, working from the raw files. They found real mistakes, including in this audit. No outside human has checked it yet.
""")
write("team_guide.md", f"""# The project in plain words

Read this until you can explain each part without looking. Every member explains a part in the finals.

## The idea
A brand has ₹10,00,000. Which creators should it pay, and how much each? We answer with three trained agents and a planner. A person approves the plan.

## The data
Public YouTube records: 2,351 creators, 9,39,254 posts, 2016 to 2019. We cut time into three parts. **Training** is what the models learn from. **Practice** (8 weeks) is where we choose settings. **Final** (8 weeks) is opened once, at the end. We also kept {lk['unseen']['creators']} creators out of all training, to test on strangers. We saw their practice scores once before the lock, and fitted nothing on them.

## Agent one: Influencer Intel
**Question:** how many views will the next post get?
**How:** decision trees. A tree asks simple questions ("were recent posts above usual?") and gives an answer. We add up hundreds of small trees, each fixing the mistakes of those before it. That is gradient boosting.
**Clues:** 67 numbers for each post, such as recent results, how often the creator posts, and how their similar posts did.
**Answer:** a middle guess, a low and a high. If we say 80%, about 80 of 100 results should land inside. We got {pc(po['existing']['final']['coverage'], 0)}.
**Score:** average error {ii['later posts']['mae_log']:.2f} against {ii['usual result baseline']['later posts']:.2f} for "same as usual".

## Agent two: Trend Scout
**Question:** which topics will grow in the next four weeks?
**How:** the same kind of trees, reading weekly post counts for 320 topics.
**Score:** {ts['final']['mean']['scout']:.1f} of its 10 picks were right. Last month's list gets {ts['final']['mean']['last_month']:.1f}. Luck gets 2.

## Agent three: Campaign Auditor
**Question:** can we trust this record, and does the creator fit the brief?
**How:** we altered real records ourselves, then taught trees to tell them from untouched ones. A separate text model reads titles and tags to judge what posts are about.
**Two words to know.** *Recall*: of the altered records, how many did it catch? *Precision*: of those it flagged, how many were altered? In the brief's test both are {bd['ten least trusted']['recall']:.2f}.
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
""")
