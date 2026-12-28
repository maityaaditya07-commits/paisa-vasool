// Six-page report. Every result is read from results/ when the file is built.
#let R(p) = json("/results/" + p)
#let num2(n) = { let t = str(int(calc.round(n))); if t.len() > 3 { t.slice(0, t.len() - 3) + "," + t.slice(t.len() - 3) } else { t } }
#let I = R("final/intel.json"); #let T = R("final/trend.json"); #let U = R("final/auditor.json"); #let P = R("final/plan.json")
#let RP = R("final/plan_repeat.json"); #let Z = R("final/analysis.json"); #let S = R("final/scorecard.json"); #let N = R("data_note.json")
#let RC = R("running_cost.json"); #let IMP = R("tune/importance.json"); #let FZ = R("freeze.json"); #let DEC = R("settle/final_decisions.json").decisions
#let team = json("team.json"); #let X = json("example.json"); #let DK = json("/deck/src/data.json"); #let TU = R("tune/plan.json"); #let CL = R("tune/claims.json"); #let AF = R("final/afterwards.json"); #let LR = AF.language_model_rulings; #let DM = R("demo/conversation.json")
#let A(n) = json("/final_audit/results/" + n + ".json"); #let AR = A("robustness").final.clean; #let AC = A("calibration"); #let AU = A("auditor"); #let AG = A("agents"); #let HP = A("hundred_plans").hundred_tampered_plans; #let PL = A("planner").random_cases
#let f2(x) = { let v = calc.round(x / 1e6, digits: 1); (if v < 0 { "−" } else { "" }) + str(calc.abs(v)) + (if calc.fract(calc.abs(v)) == 0 { ".0" } else { "" }) }
#let AV(row, who) = { let q = AR.views.at(row).against.at(who); [#f2(q.gain) million (95% interval #f2(q.low) to #f2(q.high))] }
#let HI(w) = AC.how_high_do_forecasts_run.at(w).at("all creators").everyone.at("in multiples of each creator's usual").value - 1
#let FV(k) = AC.how_high_do_forecasts_run.final.at("all creators").everyone.at(k).value
#let KD(g) = AU.final.locked.doubt.at(g); #let red = rgb("#C4006A"); #let pink = rgb("#E0087C"); #let ink = rgb("#1B1030"); #let blue = rgb("#2440C8"); #let tan = rgb("#A3A49C"); #let soft = rgb("#5D566C"); #let rule = rgb("#CBCCC5"); #let lavender = rgb("#B9A6F2"); #let stone = rgb("#E9EAE6")
#let f(x, d: 2) = { let s = str(calc.round(x, digits: d)); if d == 0 { s } else { let p = s.split("."); let q = if p.len() > 1 { p.at(1) } else { "" }; p.at(0) + "." + q + "0" * (d - q.len()) } }
#let pc(x, d: 1) = f(100 * x, d: d) + "%"
#let m(x, d: 1) = f(x / 1e6, d: d)
#let inr(n) = { let s = str(int(calc.round(n))); let l = s.len(); if l <= 3 { "₹" + s } else { let h = s.slice(0, l - 3); let o = s.slice(l - 3); let g = (); while h.len() > 2 { g.insert(0, h.slice(h.len() - 2)); h = h.slice(0, h.len() - 2) }; if h != "" { g.insert(0, h) }; "₹" + g.join(",") + "," + o } }
#let num(n) = inr(n).slice(3)
#let mon = ("Jan", "Feb", "Mar", "Apr", "May", "June", "July", "Aug", "Sept", "Oct", "Nov", "Dec")
#let day(d, y: false) = { let q = d.split("-"); str(int(q.at(2))) + " " + mon.at(int(q.at(1)) - 1) + if y { " " + q.at(0) } else { "" } }
#let vw(x) = if x >= 999500 { f(x / 1e6, d: if x >= 9.95e6 { 1 } else { 2 }) + "m" } else if x >= 9950 { f(x / 1e3, d: 0) + "k" } else { num2(x) }
#let ci(v) = [#f(v.low, d: 3) to #f(v.high, d: 3)]
#let cut(a) = pc(1 - a.model / a.usual, d: 0)

#set document(title: "Paisa vasool: a spending plan a brand can question", author: team.team)
#set page(paper: "a4", margin: (x: 1.55cm, top: 1.5cm, bottom: 1.45cm), columns: 2, footer: context [#set text(7.6pt, fill: soft); Paisa vasool, report for EnCode, UDGAM 27: Spend It Right #h(1fr) #counter(page).display() of #counter(page).final().first()])
#set columns(gutter: 0.62cm)
#set text(font: ("Anek Report", "Anek Report Ext"), size: 9.15pt, fill: ink, lang: "en", region: "IN")
#set par(justify: false, leading: 0.52em, spacing: 0.72em)
#show heading.where(level: 1): it => block(above: 1.15em, below: 0.6em, text(font: ("Anek Poster", "Anek Poster Ext"), size: 17pt, fill: red, it.body))
#show heading.where(level: 2): it => block(above: 0.95em, below: 0.45em, text(size: 9.8pt, weight: "bold", it.body))
#set table(stroke: none, inset: (x: 3pt, y: 3pt)); #show table: set text(8.2pt); #set list(indent: 0pt, body-indent: 5pt, spacing: 0.5em)
#let tab(cols, ..c) = block(above: 0.7em, below: 0.8em, breakable: false, table(columns: cols, align: (x, y) => if x == 0 { left } else { right }, table.hline(stroke: 1pt + ink), ..c, table.hline(stroke: 0.6pt + rule)))
#let th(..c) = (..c.pos().map(x => table.cell(text(weight: "bold", x))), table.hline(stroke: 0.6pt + ink))
#let bar(name, v, max, col, lab, w: 3.5cm, n: 3.1cm) = grid(columns: (n, auto, auto), gutter: 4pt, align: horizon, text(8.2pt, name), rect(width: calc.max(0.03cm, v / max * w), height: 7pt, fill: col, radius: (right: 1.5pt)), text(8.2pt, weight: "bold", lab))
#let note(b) = text(7.9pt, fill: soft, b)
#let brass = rgb("#E39A12")
// one coin per real test post: what we predicted against what happened
#let scatter = { let w = 7.4cm; let hh = 5.4cm; let lim = 3.2; let c(v) = calc.min(1, calc.max(0, (v + lim) / (2 * lim)))
  block(above: 0.9em, below: 0.7em, breakable: false, [#h(0.95cm)#box(width: w, height: hh + 0.75cm, {
    place(line(start: (0cm, hh), end: (w, 0cm), stroke: 0.6pt + rule)); place(line(start: (0cm, hh), end: (w, hh), stroke: 0.8pt + soft)); place(line(start: (0cm, 0cm), end: (0cm, hh), stroke: 0.8pt + soft))
    for (a, b, k) in DK.sample { place(dx: c(a) * w - 1.05pt, dy: (1 - c(b)) * hh - 1.05pt, circle(radius: 1.05pt, fill: if k == 1 { brass.transparentize(25%) } else { ink.transparentize(25%) })) }
    for (v, t) in ((0.1, "a tenth"), (1, "usual"), (10, "10 times")) { let u = c(calc.ln(v)); place(dx: u * w - 1cm, dy: hh + 3pt, box(width: 2cm, align(center, text(7.6pt, fill: soft, t)))); place(dx: -2.1cm, dy: (1 - u) * hh - 4pt, box(width: 2cm, align(right, text(7.6pt, fill: soft, t)))) }
    place(dx: 5pt, dy: -2pt, text(7.9pt, weight: "bold")[What happened]); place(dx: w - 3cm, dy: hh - 12pt, box(width: 2.9cm, align(right, text(7.9pt, weight: "bold")[What we predicted])))
  }) #v(-6pt) #note[Each dot is one of #num2(DK.sample.len()) test posts, against its creator's usual result. Gold dots (#DK.sample.map(x => x.at(2)).sum()) landed inside our 80% range.]]) }
// the system on one line
#let flow = block(width: 100%, height: 3.35cm, {
  let b(x, y, w, h, fill, col, t, u) = place(dx: x, dy: y, rect(width: w, height: h, radius: 4pt, fill: fill, stroke: none, inset: 5pt, align(horizon, { set text(fill: col); set par(leading: 0.42em, spacing: 0.35em); text(8.6pt, weight: "bold", t); linebreak(); text(7.7pt, u) })))
  let arrow(x0, y0, x1, y1) = { place(line(start: (x0, y0), end: (x1 - 3pt, y1), stroke: 1pt + soft)); place(dx: x1 - 5pt, dy: y1 - 3pt, polygon(fill: soft, (0pt, 0pt), (5pt, 3pt), (0pt, 6pt))) }
  let pale = stone; let cream = white
  b(0cm, 0.72cm, 2.95cm, 1.9cm, pale, ink, "The brief", "in plain words. A language model finds its topics, limits and what to avoid")
  b(3.75cm, 0cm, 4.6cm, 1.0cm, lavender, ink, "Influencer Intel", "expected views, low and high")
  b(3.75cm, 1.17cm, 4.6cm, 1.0cm, lavender, ink, "Trend Scout", "topics that will grow in four weeks")
  b(3.75cm, 2.34cm, 4.6cm, 1.0cm, lavender, ink, "Campaign Auditor", "do they fit, and can we trust them")
  b(9.15cm, 0.95cm, 3.6cm, 1.45cm, ink, cream, "Planner", "the best split of the money inside every limit, solved exactly")
  b(9.15cm, 2.62cm, 3.6cm, 0.72cm, pale, ink, "Doubts", "language model rules")
  b(13.55cm, 0.95cm, 4.35cm, 1.45cm, pink, white, "A person", "asks why, changes a limit, and approves. No money moves before that")
  for y in (0.5cm, 1.67cm, 2.84cm) { arrow(2.95cm, 1.67cm, 3.75cm, y); arrow(8.35cm, y, 9.15cm, if y == 2.84cm { 2.98cm } else { 1.67cm }) }
  arrow(12.75cm, 1.67cm, 13.55cm, 1.67cm); place(line(start: (10.95cm, 2.4cm), end: (10.95cm, 2.62cm), stroke: 1pt + soft))
})

#place(top + left, scope: "parent", float: true, clearance: 0.8em, { block(width: 100%, fill: pink, radius: 5pt, inset: (x: 14pt, y: 12pt), grid(columns: (1fr, 2.7cm), align: horizon, [
  #set text(fill: white); #text(font: ("Anek Poster", "Anek Poster Ext"), size: 34pt, tracking: -0.4pt)[Paisa vasool] #v(-15pt) #text(font: ("Anek Poster", "Anek Poster Ext"), size: 15pt)[A spending plan a brand can question] #v(-4pt)
  #text(9.4pt)[#team.team: #team.members.join(", "). Code: #team.repo. Prototype: #team.prototype]
], align(right, image("thumb.png", height: 2.35cm)))); v(0.15cm); flow })

= The result in short
We built three agents and a planner that turn a brief and #inr(1000000) into a list of creators, posts and amounts, with a range for each and a reason. A person approves the plan before any money is spent. Scored by the brief's own table, the final test gives *#S.total of #S.of* automatic points. We locked #FZ.files.len() files before opening it.

#tab((1fr, auto, auto, auto), ..th[Test][Ours][Baseline][Points],
  [Error, later posts], [#f(I.later_posts.model, d: 3)], [#f(I.later_posts.usual, d: 3) usual], [#S.parts.at("Error on later posts").points of 12],
  [Error, unseen creators], [#f(I.unseen_creators.model, d: 3)], [#f(I.unseen_creators.usual, d: 3) usual], [#S.parts.at("Error on unseen creators").points of 6],
  [Results inside the 80% range], [#pc(I.ranges_all_posts.inside)], [75 to 85% asked], table.cell(rowspan: 2, align: right + horizon)[#S.parts.Ranges.points of 4],
  [Width of that range], [#f(I.ranges_all_posts.width)], [#f(I.ranges_all_posts.baseline_width) baseline],
  [Trend Scout, right of 10], [#f(T.scout, d: 1)], [#f(T.last_month, d: 1) last month], [#S.parts.at("Trend Scout").points of 4],
  [Auditor, caught of 10], [#f(U.mean.caught, d: 1)], [#f(U.mean.baseline, d: 1) jump rule], [#S.parts.at("Campaign Auditor").points of 4],
  [Plan, million views], [#m(P.clean.total.full)], [#m(P.clean.total.most_followed) and #m(P.clean.total.planner_only)], [#S.parts.at("Spending plan result").points of 10])

*Read the last line with care.* One creator is in every plan and earned #pc(P.clean.dates.map(d => d.full_plan.filter(x => x.creator == "ST-1499").map(x => x.earned).sum()).sum() / P.clean.total.full, d: 0) of our total. The most-followed plan bought that creator too, so it does not explain our lead. We lead by #AV("as scored", "most_followed"). Leaving out the two creators both plans bought, it is #m(Z.rest_total.full) against #m(Z.rest_total.most_followed) million. Against our own planner without agents we show no difference. The agents earn their place when records are false (section 4).

= 1. Data
*Source.* YouNiverse (Ribeiro and West, ICWSM 2021), Zenodo record 4650046, licence CC BY 4.0: metadata for videos of English-language YouTube channels. We use the first #calc.round(N.source.byte_range.at(1) / 1e6) MB of the video file. It is ordered by channel ID, which is a random string, so the slice is a random sample of channels. The authors collected the data; we scraped nothing.

*What we kept.* #num(N.creators) creators and #num(N.posts) posts from #day(N.posts_cover.at(0), y: true) to #day(N.posts_cover.at(1), y: true): date, title, tags, length, category, views and likes for each post, and one follower count for each creator. The result measure is views. Creators had to have 40 posts over 12 months, a post in the 8 weeks before tuning and no more than three posts a day. We judged this on training weeks only. We left out music (mostly labels), news and non-profit channels (which can reveal politics or religion).

*Known gaps.* The authors listed channels in 2019 and could only read posts still online. So we see creators who lasted, not those who shrank, left or deleted posts. That touches our plan and the baselines alike. No creator has under 10,000 followers, so four of the five price bands are covered (#N.bands.values().map(x => num(x)).join(", ") from smallest to largest). There is nothing on audiences, places or paid promotion. Titles and tags are as collected and may have been edited. Categories are YouTube's own and are loose.

*Split.* Results were collected from #day(N.collected.at(0)) to #day(N.collected.at(1), y: true). We count back 30 days from the earliest date.
#tab((1fr, auto, auto), ..th[Window][Dates][Posts], [Training], [before #day(N.split.tuning_from, y: true)], [#num(N.posts_by_window.training)], [Tuning], [8 weeks from #day(N.split.tuning_from)], [#num(N.posts_by_window.tuning)], [Final test], [8 weeks from #day(N.split.final_test_from)], [#num(N.posts_by_window.final_test)])
#N.unseen_creators creators (10%), drawn with seed #N.seed, never entered training. Influencer Intel was fitted on #num(DK.data.fitted_on) posts from the last 18 months of training.

*The two exceptions we use.* The follower count was collected later than the posts: it sets the price and the most-followed baseline and is never a model input. Results were collected once, so we use the final results of earlier posts, but only when they were published at least 7 days before the prediction date.

= 2. Method
The three agents never talk to each other. Each hands the planner numbers, and where the Auditor doubts a creator the others want, the case is argued and the ruling kept (figure above).
== Influencer Intel
The target is log((result + 1) / (usual + 1)), where usual is the median of the latest 10 usable posts. Three gradient-boosted tree models of the median are averaged; two more estimate the 10th and 90th percentiles. All were trained from scratch on #IMP.features measurements of the creator's own past and the new caption. On tuning weeks we learned one small offset and widened the range until 80% of results fell inside.

The strongest clue is how the creator's *similar* posts did: those with alike captions, tags and length. Shuffling that group of clues adds #f(IMP.rise_in_error_when_shuffled.values().at(0), d: 2) to the error, ten times more than any other group.
#block(above: 0.5em, below: 0.7em, stack(spacing: 4pt, ..IMP.rise_in_error_when_shuffled.pairs().slice(0, 5).map(((k, v)) => bar(k, v, 0.27, if k.starts-with("How this") { blue } else { tan }, f(v, d: 3), w: 2.35cm, n: 4.55cm))))
#note[Rise in average error on tuning weeks when one group is shuffled between posts.]

On a plan date future captions are unknown, so a second set of models reads history only. For one, two or three posts it predicts the average total, counting posts that never appear as zero, and an 80% range.

== Trend Scout
We fixed 320 topics (keywords from titles and tags) using training weeks. Boosted trees read each topic's weekly post counts: recent momentum, distance from its long-run level, and what it did at the same time one and two years earlier. They rank topics by the chance of landing in the fastest-growing fifth.

== Campaign Auditor
It measures three kinds of trouble. A *burst*: posts in a short spell that jump together, above all when the like rate falls, because bought views rarely bring likes. A *gap*: a silence that breaks the creator's rhythm. A *swap*: recent posts that no longer look like the creator's own. A classifier trained on histories we damaged ourselves turns these into one risk. We noticed that the planted bursts leave every count divisible by five, and chose not to use that: it would score well here and catch nobody real. A linear text classifier, trained on the categories uploaders choose, judges what posts are about. It names the right one of #CL.classifier.categories categories for #pc(CL.classifier.seen_creators, d: 0) of posts in tuning weeks, and for #pc(CL.classifier.unseen_creators, d: 0) when the creator was kept out of training.

== Planner
A creator fits if, on average over their latest 20 posts, our text classifier gives the brief's categories at least 60%, if at most 10% of those posts touch the avoid list, and if they posted at least three times in the last 28 days. Each fitting creator offers one, two or three posts. The planner picks the set with the most worth, solved exactly as an integer program inside every limit:
#align(center, text(9pt)[worth = 0.75 × expected + 0.25 × low estimate])
Two creators with the same expected result therefore rank by risk. #X.pair.at(0).id and #X.pair.at(1).id both cost #inr(X.pair.at(0).price) for one post and should both bring #num(X.pair.at(0).expected) views, but their low estimates are #num(X.pair.at(0).low) and #num(X.pair.at(1).low), so they rank #(X.pair.at(0).rank)th and #(X.pair.at(1).rank)rd for value. On the five test dates this weight changed #(("none", "one", "two", "three", "four", "all five").at(AF.weighing_risk.filter(d => not d.same_plan).len())) of our plans, on #AF.weighing_risk.filter(d => not d.same_plan).map(d => day(d.date)).join(" and "), where it added #m(AF.weighing_risk.map(d => d.earned - d.earned_ignoring_risk).sum(), d: 2) million views. Trend Scout can move a creator's worth by at most 10%. From 80% risk the Auditor blocks a creator; between 40% and 80% the case is argued.

== Where the language model works
Claude Opus 5.6 reads the brief, settles doubtful cases and answers the manager. It supplies no forecast. In the prototype, a reply with a figure that is not in the evidence is refused and asked again. We also checked its #(LR.practice.rulings.len() + LR.final.rulings.len()) rulings afterwards: they quote #(LR.practice.figures_quoted + LR.final.figures_quoted) figures, and none is invented.

For the brief we tested, the categories, topics and avoid list were fixed before the test, and the prototype keeps them for that exact text. Every other brief is read by the language model and starts with a stricter topic check, which the final test did not cover. On claude.ai the site chooses the Claude model. Without one, plain rules step in and the page says so.

= 3. How we tested
Settings were chosen on tuning weeks. Tests in the repository change the future and confirm that nothing the three agents or the fit rule see moves. Before the lock, four reviews of the code by Claude Opus 5.6 looked for mistakes. They found a real one: a feature that read results from after the prediction date. We fixed it, retrained, and confirmed that the test fails when the mistake is put back. Then we locked the files (fingerprint #FZ.fingerprint.slice(0, 12)) and ran the final test once.

*One departure from the timetable.* The rules ask for a GitHub commit ID before the final test. We ran the test before sending one. The lock file, with its time and the fingerprint of every file, is our own record.

= 4. Results
== Influencer Intel
#tab((1fr, auto, auto, auto), ..th[Average error][Ours][Baseline][95% interval of gain],
  [Later posts (#num(I.later_posts.posts))], f(I.later_posts.model, d: 3), [#f(I.later_posts.usual, d: 3) usual], ci(I.later_posts.vs_usual),
  [Unseen creators (#num(I.unseen_creators.posts))], f(I.unseen_creators.model, d: 3), [#f(I.unseen_creators.usual, d: 3) usual], ci(I.unseen_creators.vs_usual),
  [Later, 100 posts], f(I.language_model.later_posts.model, d: 3), [#f(I.language_model.later_posts.language_model, d: 3) Claude], ci(I.language_model.later_posts.vs_language_model),
  [Unseen, 100 posts], f(I.language_model.unseen_creators.model, d: 3), [#f(I.language_model.unseen_creators.language_model, d: 3) Claude], ci(I.language_model.unseen_creators.vs_language_model),
  [Later, three posts seen], f(I.later_posts.three_posts_only, d: 3), [#f(I.later_posts.usual, d: 3) usual], ci(I.later_posts.three_posts_vs_usual),
  [Unseen, three posts seen], f(I.unseen_creators.three_posts_only, d: 3), [#f(I.unseen_creators.usual, d: 3) usual], ci(I.unseen_creators.three_posts_vs_usual))
Error falls by #cut(I.later_posts) on later posts and #cut(I.unseen_creators) on unseen creators. All four scored comparisons are clear wins. The narrowest, against the language model on unseen creators, only just clears zero: with other random seeds it holds #f(100 * AF.language_model_win.unseen_creators.seeds_where_it_holds, d: 0) times in 100. Of all results, #pc(I.ranges_all_posts.inside) fall inside our 80% range, which is #pc(1 - I.ranges_all_posts.width / I.ranges_all_posts.baseline_width, d: 0) narrower than the baseline range. The model name, prompt, 200 posts and every answer of the language model are in `results/llm_baseline`.
#place(top, float: true, clearance: 1.1em, scatter)

== Trend Scout
#tab((1fr, ..range(5).map(x => auto), auto), ..th([Right picks of 10], ..T.dates.map(d => day(d.date)), [Mean]), [Trend Scout], ..T.dates.map(d => f(d.scout, d: 0)), f(T.scout, d: 1), [Last month’s top 10], ..T.dates.map(d => f(d.last_month, d: 0)), f(T.last_month, d: 1), [Random choice], ..T.dates.map(d => [2]), [2.0])
Last month's growers do no better than chance: topics that have just jumped tend to fall back. A harder baseline we added later, the growers of the same weeks last year, gets #f(AG.trend_scout.final.mean.same_weeks_last_year, d: 1).

== Campaign Auditor
Average of 20 draws of 50 creators, 10 of them altered in each draw. None was used to train the risk model. The text classifier had seen posts from #AF.auditor_test_pool.whose_posts_the_text_classifier_had_seen of the #AF.auditor_test_pool.creators in the pool; on unseen creators alone the score is the same, #f(AF.auditor_on_unseen_creators_only, d: 1).
#tab((1fr, auto, auto, auto, auto), ..th[Caught, on average][Bursts][Gaps][Swaps][All], [Our Auditor], f(U.mean.burst), f(U.mean.gap), f(U.mean.swap), f(U.mean.caught, d: 1), [If the cheat buys likes too], f(AF.auditor_if_likes_are_bought_too.burst), f(AF.auditor_if_likes_are_bought_too.gap), f(AF.auditor_if_likes_are_bought_too.swap), f(AF.auditor_if_likes_are_bought_too.caught, d: 2), [A version that ignores likes], f(U.mean_without_likes.burst), f(U.mean_without_likes.gap), f(U.mean_without_likes.swap), f(U.mean_without_likes.caught, d: 1), [Jump rule], f(U.mean.baseline_burst), f(U.mean.baseline_gap), f(U.mean.baseline_swap), f(U.mean.baseline, d: 1), [Altered in each draw], [3], [3], [4], [10])
The planted bursts multiply views but not likes. A cheat who buys likes as well hides most bursts, as the second row shows.

== Spending plan
Million views earned by the posts each plan bought, on five dates, for the gaming headset brief.
#let row(n, k, q) = (n, ..P.at(q).dates.map(d => m(d.earned.at(k))), m(P.at(q).total.at(k)))
#tab((1fr, ..range(5).map(x => auto), auto), ..th([], ..P.clean.dates.map(d => day(d.date)), [Total]), ..row([Our plan], "full", "clean"), ..row([No Trend Scout], "no_trend", "clean"), ..row([No Influencer Intel], "no_intel", "clean"), ..row([No Campaign Auditor], "no_audit", "clean"), ..row([Planner, no agents], "planner_only", "clean"), ..row([Most-followed], "most_followed", "clean"), table.hline(stroke: 0.6pt + ink), table.cell(colspan: 7, align: left, text(weight: "bold")[With faked records]), ..row([Our plan], "full", "planted"), ..row([No Trend Scout], "no_trend", "planted"), ..row([No Influencer Intel], "no_intel", "planted"), ..row([No Campaign Auditor], "no_audit", "planted"), ..row([Planner, no agents], "planner_only", "planted"), ..row([Most-followed], "most_followed", "planted"))
#note[With faked records, 20% of eligible creators were altered before each plan and money given to them earns zero. Versions with an agent removed settle doubts by a fixed rule, because the language model had seen all three agents' evidence.]

*Clean round.* We beat the most-followed plan on all five dates, and the planner without agents on three of five. No single agent moves the total by more than 0.1%.

#block(above: 0.9em, below: 0.6em, breakable: false)[*Faked records, many times.* One round is noisy, so we made 100 faked plans, 20 on each date, with doubts settled by the fixed rule:
#v(-2pt)#stack(spacing: 4pt, bar([No agents], RP.money_on_damaged.planner_only, 200000, tan, [#pc(RP.money_on_damaged.planner_only / 1e6) of money lost], w: 3.1cm, n: 2.6cm), bar([No Auditor], RP.money_on_damaged.no_audit, 200000, tan, [#pc(RP.money_on_damaged.no_audit / 1e6)], w: 3.1cm, n: 2.6cm), bar([All three agents], RP.money_on_damaged.full_by_rule, 200000, blue, [#pc(RP.money_on_damaged.full_by_rule / 1e6)], w: 3.1cm, n: 2.6cm))]
The Auditor added #m(RP.auditor_gain, d: 2) million views a plan (standard error #m(RP.auditor_gain_se, d: 2)) and helped in #pc(RP.auditor_better_in, d: 0) of them.

== Agents that did not help, and why
*Trend Scout* forecasts topics well but hardly changes what a plan earns. Growth counts posts, not views: on eight plan dates before tuning, creators on growing topics did not go on to get more views for each post (rank correlation #f(CL.before_tuning.trend_rank_correlation), over #num(CL.before_tuning.who_posted_again) cases). We kept its say small. *Influencer Intel* helps clearly on single posts, where it sees the caption. On a plan date, where captions are unknown, it added #pc(TU.clean.total.full_by_rule / TU.clean.total.no_intel - 1, d: 0) to the total in practice weeks, mostly from one post bought on two dates (#pc(A("robustness").what_one_agent_adds_to_plans.practice.at("Influencer Intel").at("each real post counted once").relative, d: 0) counting every post once), and #pc(P.clean.total.full_by_rule / P.clean.total.no_intel - 1, d: 2) in the final ones. There it orders creators no better than the usual result does (rank correlation with what they earned #f(CL.final.order_right_ours, d: 3) against #f(CL.final.order_right_usual, d: 3)). What it adds is a range to plan with: #pc(CL.final.inside_80, d: 0) of results fell inside its 80% range.

== Disagreements, settled
#let BL(r, a) = AF.blocked_outright.filter(x => x.round == r and x.altered == a); #let words = ("none", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten")
*From 80% risk the Auditor overrules the plan.* In the clean round it did so once, and wrongly: on 4 August it blocked GA-2318 (85% risk, a 182-day silence), whose record was untouched. The creators bought in its place happened to earn a little more. In the faked round it blocked a creator the plans wanted #words.at(BL("planted", true).len() + BL("planted", false).len()) times. #upper(words.at(BL("planted", true).len()).first())#words.at(BL("planted", true).len()).slice(1) times the record was faked; the other was GA-2318 again.

*Between 40% and 80% the language model rules.* In the final test that happened three times, all in the faked round. It was not told which records were false:
#for d in DEC [- *#d.creator, #(back: "buy as planned", cap: "one post at most", drop: "spend nothing").at(d.decision).* #if d.decision == "back" [Wrong. It put a 432-day silence down to a break. Cost: ₹36,000.] else if d.decision == "drop" [Right: four posts had 7.4 times the views around them, with like rates at least 70% lower. But our plan did not want this creator, so no money moved.] else [Half right. After a 213-day silence it bought one post, not two, which halved the loss.]]
A fixed rule of one post at most did as well (#m(P.planted.total.full_by_rule, d: 2) against #m(P.planted.total.full, d: 2) million).

*In practice weeks the language model judged worse than that rule.* Of #LR.practice.rulings.len() rulings, #LR.practice.right were right, one half right and #LR.practice.wrong wrong. It dropped an honest creator #LR.practice.dropped_though_honest times, trusting the Auditor's warning about a long silence. With clean records its plans earned #m(TU.clean.total.full) million views against #m(TU.clean.total.full_by_rule) for the fixed rule; with faked ones, #m(TU.planted.total.full) against #m(TU.planted.total.full_by_rule). (We worked these practice plans out again after the final test, with the locked settings, and changed nothing because of them.) What it adds is a reason a manager can read and overrule.

== One brief, from words to a plan
#let col3(..c) = grid(columns: (1fr, 1fr, 1fr), gutter: 0.55cm, align: top + left, ..c)
#place(bottom + left, scope: "parent", float: true, clearance: 1em, block(width: 100%, fill: rgb("#F1F2EE"), radius: 5pt, inset: 11pt, {
  text(font: ("Anek Poster", "Anek Poster Ext"), size: 15pt, fill: red)[The plan for #day(X.date, y: true)]
  v(-3pt); text(8.6pt)[*Brief:* "#X.brief"]
  v(-1pt)
  table(columns: (auto, auto, auto, auto, auto, auto, 1fr, auto), align: (left + horizon, right + horizon, right + horizon, right + horizon, right + horizon, right + horizon, left + horizon, right + horizon), table.hline(stroke: 1pt + ink), ..th[Creator][Followers][Posts][Amount][Expected][Low to high][Why][Earned],
    ..X.plan.map(x => ([*#x.id*], vw(x.followers), [#x.posts], inr(x.amount), [*#vw(x.expected)*], [#vw(x.low) to #vw(x.high)], text(7.8pt, x.short), vw(x.earned))).flatten(),
    table.hline(stroke: 0.6pt + ink), [*Total*], [], [*#X.total.posts*], [*#inr(X.total.spend)*], [*#vw(X.total.expected)*], [], text(7.8pt)[#X.eligible creators fit the brief and had posted at least three times in 28 days], [*#vw(X.earned)*], table.hline(stroke: 0.6pt + rule))
  v(2pt); set text(8.3pt)
  col3([*Strongest rejects, by value.* #X.rejected.slice(0, 3).map(r => [#r.id ranks #r.place. A post costs #inr(r.price), and adding one lowers the total by #vw(r.cost) views]).join([. ]).], [*What would change the plan.* #X.tips.map(t => [#t.id leaves if its views come in #pc(t.drop, d: 0) below our estimate, and the money goes to #t.next]).join([. ]). A new doubt from the Auditor would too.], [*When the manager changes it.* #X.changes.map(c => if c.same [#c.name: the same plan] else [#c.name: #vw(c.expected) from #c.creators creators]).join([. ]).])
}))
The box below is what the prototype returns for the brief we tested. It also asks the manager to look twice before approving: ST-1499 brings #pc(X.plan.at(0).expected / X.total.expected, d: 0) of the expected views and posts about cars and candy, and ST-0084 is filed under Science & Technology but posts about history. Turning on the prototype's stricter topic check removes ST-0084 and costs #vw(X.total.expected - X.strict.expected) expected views. Neither warning changes a number by itself. The decision is the manager's.

= 5. Errors
#tab((1fr, auto, auto), ..th[Average error, by group][Ours][Usual],
  ..("steadiest", "steady", "jumpy", "jumpiest").map(k => ([Creators: #k], f(I.errors_by.steadiness.at(k).model), f(I.errors_by.steadiness.at(k).usual))).flatten(),
  table.hline(stroke: 0.4pt + rule), ..("far below usual", "below", "about usual", "above", "far above usual").map(k => ([Posts that landed #k], f(I.errors_by.size.at(k).model), f(I.errors_by.size.at(k).usual))).flatten())
By followers, our error runs from #f(calc.min(..I.errors_by.band.values().map(v => v.model))) to #f(calc.max(..I.errors_by.band.values().map(v => v.model))), against #f(calc.min(..I.errors_by.band.values().map(v => v.usual))) to #f(calc.max(..I.errors_by.band.values().map(v => v.usual))) for the usual result.
- *Ordinary posts.* When a post lands about where the creator usually does, guessing the usual result beats our model. The model earns its keep on posts that miss or take off, and still does not see runaway hits coming.
- *The plan's own forecasts run high.* Leaving out ST-1499, the plans expected 27.2 million views and earned 13.5 million. Across all creators, counted in views, the final forecasts ran #pc(FV("views, results capped at 12 times usual") - 1, d: 0) high against results capped at 12 times usual, which is what the models learned to predict, and #pc(1 - FV("views, nothing capped"), d: 0) low with no cap. One 237 million post makes that difference. Counted in multiples of each creator's usual, with the cap, they ran #pc(HI("final"), d: 0) high. Choosing the highest forecasts may also choose the luckiest ones, but on practice weeks picks beat their forecast, so we cannot be sure. For 33 of 40 purchases the result fell inside its range.
- *One post can outweigh a plan.* A single video with 237 million views is most of every total in the clean round. Nobody predicted it.
- *The fit rule is blunt.* ST-1499 crushes things under a car. The channel files itself under Science & Technology, and our classifier agrees: #pc(AF.st_1499.fit, d: 0) where 60% is needed, #pc(AF.st_1499.fit_without_iphone_tags, d: 0) without its iPhone tags. The stricter topic check passes it too, because #AF.st_1499.posts_with_the_tag.at("iphone x") of its latest 20 posts carry the tag "iphone x". A person has to catch this, and the prototype points it out.

= 6. Running cost and speed
#tab((1fr, auto), ..th[For one plan][Measured],
  [Predict, audit and plan, #RC.creators_considered creators], [#f(RC.plan_seconds, d: 1) s], [Load data and models, once], [about #f(RC.load_seconds, d: 0) s], [Re-plan in the browser after a change], [#f(RC.replan_ms.median / 1000, d: 3) s],
  [Language model text: brief, one dispute, one question], [\$#f(RC.language_model.dollars_per_plan, d: 2)],
  [The conversation in our video: a brief and #words.at(DM.log.len() - 1) messages], [\$#f(DM.dollars_text_only, d: 2)])
#note[On a laptop with an Apple A18 Pro chip and 8 GB of memory. The cost is estimated from text length, counting every round the model reads, at Claude Opus 5.6 list prices (\$4 and \$20 per million tokens). The model's own thinking is billed on top, and we could not measure it.]

*Reproducing this.* `python reproduce.py` rebuilds every scored result, and the 9.1 against 1.4 million, from the locked models and the recorded language model answers, and compares each number. The first run downloads 470 MB. `--all` also trains every model again. The browser planner matches the Python solver on 15 real plans.

= 7. What a manager can do with it
The prototype is a website of seven pages, each the colour of an Indian banknote. Visitors spend the budget themselves, play against the agents, and see what the test showed. The planner is the working tool. A manager types a brief and gets the plan as money on a desk and as a list with ranges. In plain words they can then:
- ask why anyone is in, or why someone is not
- change the budget or any limit, and see the new plan at once
- keep a creator in, leave one out, or play it safer
- try a change first ("what if we cut the budget to 6 lakh?")
Changing the brief makes a new plan. #block(above: 0.7em, below: 0.7em, breakable: false, { box(clip: true, radius: 4pt, stroke: 0.6pt + rule, image("prototype.jpg", width: 100%)); v(-4pt); note[The planner after "Only creators who post about my topics", as drawn for our video from the recorded conversation.] })
Every answer is built from the plan's own figures. A change no legal plan can meet is refused, with the reason, and the plan stays as it was. The manager may go past a campaign rule, such as 35% on one creator, and the page then says so. Before approval the page lists what to look at twice. Approving has its own page and takes a deliberate hold on a thumbprint, and nothing is paid from it. Under every reply the page itself states what changed, worked out from the plan. More than 650 checks on wording and 28 on the page guard against the mistakes our reviews found.

= 8. What went wrong on the way
- *One clue saw the future.* It weighed similar posts by results that were not yet known. Fixing it made our practice results slightly worse.
- *The Auditor was too strict.* Its first cut-off, 15% risk, threw out honest creators. We moved it to 40% and 80% after 100 simulated draws.
- *Our first test of the agents was unfair.* The language model had seen all three agents' evidence, so its rulings could not be used for plans with an agent removed. Those now use a fixed rule.
- *The prototype misread ordinary sentences.* Three reviews found 67 faults in it. For one, "Don't cut the budget" cut it. The plain rules now act at once only when they know every word of a message. Otherwise they show how they read it and wait for a yes.

= 9. An audit after the final test
We then checked our own work, with nothing in the locked system changed. The papers, code and 33 more tests are in `final_audit/`.
- *Is it one lucky video?* The total is. The lead does not come from it, though five overlapping dates cannot rule out a lucky two months. Neighbouring dates can buy the same post twice: our #AR.bought_posts.full.bought purchases are #AR.bought_posts.full.different_real_posts different posts, plus #AR.bought_posts.full.never_published never published. Counting each post once, we lead the most-followed plan by #AV("each real post counted once", "most_followed"). Our posts are not better one by one. We buy more of them, and cheaper.
- *Do the agents beat our plain planner?* Not on views, as far as five dates can show: #AV("as scored", "planner_only").
- *Can the forecasts be corrected?* We fitted corrections on practice weeks. None made the typical error smaller, and one scale for all forecasts came with an interval that includes no change. We adopted none.
- *What does the Auditor miss?* It learned the brief's recipes. At its 40% line it catches #pc(KD("the brief's three kinds").recall, d: 0) of those, but on average only #pc(KD("kinds only the wider version was trained on").recall, d: 0) of nine other kinds and #pc(KD("kinds neither was trained on").recall, d: 0) of four more. It catches #pc(KD("all kinds").caught_by_kind.at("views and likes x5 for two weeks"), d: 0) of views bought with likes, and #pc(KD("all kinds").caught_by_kind.at("a fifth of the history deleted"), d: 0) when a fifth of the history is deleted. It wrongly doubts #pc(KD("all kinds").false_positive_rate) of untouched creators its risk model never learned from. A version trained on nine more recipes did better on those nine, worse on the brief's three and worse on new ones, so we did not adopt it. All of this is tampering we made ourselves. It says nothing about how often real fraud would be caught.
- *Is the planner right?* A second exact method agreed on #num(PL.cases) random cases, with no limit broken.

= 10. Limits
Past posts suggest what may work; they do not prove what will. The data is YouTube, up to 2019, in English. We know nothing about who watches, so we claim nothing about it. We saw practice scores for the unseen creators once, on tuning weeks, before the lock; no model, threshold or correction was fitted on them. Expected totals should be read as an order of preference more than as a promise.

= 11. How we read the rules
- Results were gathered over 26 days; we treat them as one collection and count back from the first.
- Buying _n_ posts means the first _n_ published from the plan date to day 27.
- "A third of the history" is a third of its time span. A two-week burst starts on a day with a post. An unrelated topic is a different category. Only views are multiplied.
- The Auditor's test creators are a quarter of the training creators, kept out of its risk model, plus the unseen ones.
- Topic counts leave out unseen creators. The baseline range uses the 18 months of posts we trained on.
- The language model baseline was asked in five calls of about 40 posts, with no creator twice in a call. Captions were given as published, and 21 of the 200 contain the creator's own name.
- The fit rule was fixed, and reads each creator's latest 20 posts on each date.

= 12. Declarations
*Models and libraries.* scikit-learn, SciPy (HiGHS), NumPy, pandas, pyarrow, orjson, pytest, Matplotlib; three.js, scroll-craft by Nate Herk (MIT), esbuild, \@napi-rs/canvas, pptxgenjs, JSZip, pypdf, Pillow, fontTools, Brotli, Typst, FFmpeg. *Language model.* Claude Opus 5.6, for the baseline, the disputes, the recorded conversation and reviews of our code. *Typeface.* Anek by Ek Type (open licence). *AI coding tool.* Claude Code wrote the code, this report and the deck.

*People.* Creators appear as codes, because a statistical flag should not follow a real person. Creator data is used only for this challenge, and nobody was contacted.
