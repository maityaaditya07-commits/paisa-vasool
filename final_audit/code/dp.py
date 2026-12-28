"""A second exact planner that shares no code with the submission's: dynamic programming over money, creators and big names.
Like the planner, it never buys a creator whose worth is zero."""
import numpy as np
def dp(v, price, fol, lim, cap):
    """Best total worth, or None if no plan is legal. Money in steps of 1,000 rupees (every price is a multiple of that)."""
    B, K, M = int(lim.budget // 1000), lim.min_creators, lim.max_mega; best = np.full((M + 1, K + 1, B + 1), -np.inf); best[0, 0, :] = 0.0          # best[big names][creators, counted up to the minimum][money allowed]
    for i in range(len(price)):
        if cap[i] < 1: continue
        big = int(fol[i] >= 1e6); new = best
        for n in range(1, min(int(cap[i]), lim.max_posts) + 1):
            c = int(n * price[i] // 1000)
            if n * price[i] > lim.max_share * lim.budget + 1e-9 or not v[i, n - 1] > 0 or c > B: continue
            t = np.full_like(best, -np.inf); src = best[:M + 1 - big] if big else best; g = src[:, :, :B + 1 - c] + v[i, n - 1]; dst = t[big:]; dst[:, 1:, c:] = g[:, :-1]; dst[:, K, c:] = np.maximum(dst[:, K, c:], g[:, K]); new = np.maximum(new, t)
        best = new
    z = best[:, K, B].max(); return None if not np.isfinite(z) else float(z)
def independent_check(n, price, fol, lim, cap):                   # written again from the brief, not from planner.check
    spend = [int(a) * int(b) for a, b in zip(n, price)]; who = [i for i, a in enumerate(n) if a > 0]
    return {"over budget": sum(spend) > lim.budget, "too few creators": len(who) < lim.min_creators, "too many big names": sum(fol[i] >= 1_000_000 for i in who) > lim.max_mega, "too many posts": any(n[i] > lim.max_posts for i in who), "over 35% on one": any(spend[i] * 100 > round(100 * lim.max_share, 6) * lim.budget for i in who), "blocked creator bought": any(n[i] > cap[i] for i in who)}
