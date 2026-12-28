# Twenty hard questions, answered honestly

1. **Your total is one viral video. Did you just get lucky?**
   The total is. The lead does not come from that video: the famous-names plan bought it too. Our lead is 9.8 million views, 3.2 to 17.0 when creators are drawn again. Counting each real post once, it is 6.1 million. Five overlapping dates cannot rule out a lucky two months.
2. **Do the agents beat a plain optimiser?**
   Not on views, as far as we can show: +0.5 million, with an interval from -8.6 to +7.7. They earn their place when records are false. Then the money lost falls from ₹1,72,280 with the plain optimiser to ₹46,920 in a ₹10,00,000 plan.
3. **So why keep three agents?**
   Each does a separate job that can be tested: ranges that hold, topics better than last month's list, and tampered records caught. Trend Scout is held to a 10% say because it did not raise views.
4. **Is five dates enough?**
   No. They overlap by three weeks in four, so they hold about two separate months. That is why we give intervals and add practice dates and two more campaigns, and why we make no significance claim.
5. **Why did you not report a p-value?**
   With five dates the smallest possible one is 0.06, even if we win every time. An interval over creators says more.
6. **Your forecasts were twice what you earned. Is the model broken?**
   Leaving out ST-1499, our final picks were forecast about twice what they earned. Over all creators, counted in views, forecasts ran 8% high against results capped at 12 times usual, which is what we trained on, and 13% low with no cap. One 237 million post makes that difference. The ranges still held: 80% landed inside. On practice weeks picks earned more than forecast, so we do not have one clean explanation.
7. **Why not simply scale the forecasts down?**
   We tried. The scale fitted on practice weeks was 0.95, with an interval of 0.80 to 1.14. That includes no change at all. Choosing a scale from the final weeks would be cheating.
8. **Your first report said forecasts were 28% high. Why did that change?**
   That figure left out the best 1% of results. Our audit showed that this makes even a perfect forecast look 29% too high, so it said little. We replaced it and kept the old report in `final_audit/original/`.
9. **Does your fraud detector work on real fraud?**
   We do not know. We have no confirmed cases. It finds records we altered ourselves.
10. **What does it miss?**
    Views bought together with likes (4% caught), slow steady buying, copied counts, and deletions under a third of the history. It learned the recipes in the brief.
11. **Can you fix that?**
    We trained a wider version. It caught 46% of the nine new kinds, against 9%. But it fell from 85% to 73% on the brief's three, and did worse on kinds neither version was shown. So we did not adopt it.
12. **How many honest creators do you reject?**
    3.8% of creators its risk model never learned from are doubted or blocked, and 1.0% are blocked. Among creators no model had seen it is 3.4% and 0.9%. We cannot prove those creators are honest, only that we did not alter them.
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
    It reads the brief, explains, and settles cases between 40% and 80% risk. On practice weeks 3 of its 10 rulings were right, and a fixed rule earned more. Next time the rule would set the money and the model would explain it.
19. **How do you know the plan is the best one?**
    An integer program solves it exactly. A second method that shares no code agreed on 1,200 random cases and on 20 real plans. "Best" means best for our score, not best in the real world.
20. **Who checked all this?**
    AI reviewers, several rounds, working from the raw files. They found real mistakes, including in this audit. No outside human has checked it yet.
