// One page for the day 7 mentor call: baselines and our results on the tuning weeks. Read from results/tune/.
#let R(p) = json("/results/tune/" + p)
#let I = R("intel.json"); #let T = R("trend.json"); #let U = R("auditor.json"); #let P = R("plan.json"); #let RP = R("plan_repeat.json"); #let N = json("/results/data_note.json"); #let team = json("team.json")
#let red = rgb("#C4006A"); #let pink = rgb("#E0087C"); #let ink = rgb("#1B1030"); #let soft = rgb("#5D566C"); #let rule = rgb("#CBCCC5")
#let f(x, d: 2) = { let s = str(calc.round(x, digits: d)); if d == 0 { s } else { let p = s.split("."); let q = if p.len() > 1 { p.at(1) } else { "" }; p.at(0) + "." + q + "0" * (d - q.len()) } }
#let pc(x, d: 1) = f(100 * x, d: d) + "%"; #let m(x, d: 1) = f(x / 1e6, d: d)
#let mon = ("Jan", "Feb", "Mar", "Apr", "May", "June", "July", "Aug", "Sept", "Oct", "Nov", "Dec"); #let day(d) = { let q = d.split("-"); str(int(q.at(2))) + " " + mon.at(int(q.at(1)) - 1) }
#set document(title: "Paisa vasool: practice results", author: team.team)
#set page(paper: "a4", margin: (x: 1.8cm, y: 1.6cm)); #set text(font: ("Anek Report", "Anek Report Ext"), size: 10pt, fill: ink, lang: "en", region: "IN"); #set par(leading: 0.55em, spacing: 0.8em)
#show heading: it => block(above: 1.2em, below: 0.6em, text(font: ("Anek Poster", "Anek Poster Ext"), size: 17pt, fill: red, it.body))
#set table(stroke: none, inset: (x: 4pt, y: 3.6pt)); #set list(body-indent: 5pt, spacing: 0.55em)
#let tab(cols, ..c) = block(above: 0.7em, below: 0.9em, table(columns: cols, align: (x, y) => if x == 0 { left } else { right }, table.hline(stroke: 1pt + ink), ..c, table.hline(stroke: 0.6pt + rule)))
#let th(..c) = (..c.pos().map(x => table.cell(text(weight: "bold", x))), table.hline(stroke: 0.6pt + ink))
#block(width: 100%, fill: pink, radius: 5pt, inset: (x: 14pt, y: 11pt), { set text(fill: white); text(font: ("Anek Poster", "Anek Poster Ext"), size: 27pt)[Paisa vasool: practice results]; linebreak(); text(10pt)[#team.team. Baselines and our models on the tuning weeks, #day(N.split.tuning_from) to 3 August 2019. The 235 unseen creators are left out.] })
= Each part against its baselines
#tab((1fr, auto, auto, auto), ..th[Test][Ours][Baseline][Change],
  [Prediction error, #{ let t = str(I.later_posts.posts); t.slice(0, t.len() - 3) + "," + t.slice(t.len() - 3) } later posts], [#f(I.later_posts.model, d: 3)], [#f(I.later_posts.usual, d: 3) usual result], [#pc(1 - I.later_posts.model / I.later_posts.usual, d: 0) lower],
  [The same, seeing only three earlier posts], [#f(I.later_posts.three_posts_only, d: 3)], [#f(I.later_posts.usual, d: 3) usual result], [#pc(1 - I.later_posts.three_posts_only / I.later_posts.usual, d: 0) lower],
  [Results inside the 80% range], [#pc(I.ranges_all_posts.inside)], [#pc(I.ranges_all_posts.baseline_inside)], [#pc(1 - I.ranges_all_posts.width / I.ranges_all_posts.baseline_width, d: 0) narrower],
  [Trend Scout, right of 10], [#f(T.scout, d: 1)], [#f(T.last_month, d: 1) last month, 2.0 random], [],
  [Campaign Auditor, caught of 10], [#f(U.mean.caught, d: 1)], [#f(U.mean.baseline, d: 1) jump rule], [],
  [The same, without using likes], [#f(U.mean_without_likes.caught, d: 1)], [#f(U.mean.baseline, d: 1) jump rule], [])
#text(8.6pt, fill: soft)[The Auditor's practice draws reuse creators its risk model was trained on, so 9.0 is flattering. The final test uses creators kept out of it.]
= The spending plan, million views
#let row(n, k, q) = (n, ..P.at(q).dates.map(d => m(d.earned.at(k))), m(P.at(q).total.at(k)))
#tab((1fr, ..range(5).map(x => auto), auto), ..th([Clean records], ..P.clean.dates.map(d => day(d.date)), [Total]), ..row([Our plan], "full", "clean"), ..row([The same, doubts settled by a fixed rule], "full_by_rule", "clean"), ..row([Without Trend Scout], "no_trend", "clean"), ..row([Without Influencer Intel], "no_intel", "clean"), ..row([Without Campaign Auditor], "no_audit", "clean"), ..row([Our planner, no agents], "planner_only", "clean"), ..row([Most-followed creators], "most_followed", "clean"),
  table.hline(stroke: 0.6pt + ink), table.cell(colspan: 7, align: left, text(weight: "bold")[With 20% of creators faked]), ..row([Our plan], "full", "planted"), ..row([The same, doubts settled by a fixed rule], "full_by_rule", "planted"), ..row([Without Campaign Auditor], "no_audit", "planted"), ..row([Our planner, no agents], "planner_only", "planted"), ..row([Most-followed creators], "most_followed", "planted"))
Versions without an agent use the fixed rule (one post at most), so compare them with the second row. The language model judged worse than that rule here: it dropped honest creators five times because of a long silence.

Over #RP.draws faked plans, with the fixed rule, #pc(RP.money_on_damaged.full_by_rule / 1e6) of our money reached faked creators, against #pc(RP.money_on_damaged.planner_only / 1e6) with no agents. The Auditor added #m(RP.auditor_gain, d: 2) million views a plan (standard error #m(RP.auditor_gain_se, d: 2)).
= What these results changed
- Our own review found a clue that read results from after the prediction date. It was fixed and the models were trained again. Every number here is from after the fix.
- The Auditor first blocked creators from 15% risk, which threw out honest ones. It now raises a doubt from 40% and blocks from 80%.
- Creators on growing topics did not get more views for each post, so Trend Scout may move a creator's worth by 10% at most. In these five plans it added #pc(P.clean.total.full_by_rule / P.clean.total.no_trend - 1, d: 0).
#text(8.6pt, fill: soft)[The prediction, trend and Auditor scores were measured before the lock. The plan figures were worked out again on 28 December 2026 with the locked settings, after the final test. Nothing was changed because of them.]
= Planned before the lock
- Compare with a prompted language model, and score the unseen creators, in the final test. We saw a practice score for them once and tuned nothing on it.
- Lock code, models and data, and send the commit ID.
