"""Choose the topics Trend Scout follows, once, from training weeks only.

A topic is a phrase of one to three words found in captions or tags. A phrase becomes
a topic when
  - at least 15 creators used it, in at least 130 posts, in the last training year
  - it is concentrated in some categories. Filler such as "best" or "part 2" is spread
    evenly, so its category mix looks like everyone else's and it is dropped
  - it is not a fragment of a longer phrase ("of duty" always means "call of duty")
  - it is not a near-duplicate of a bigger topic
  - it is not on the short stop list below (words the rules above let through)

    python3 engine/topics.py     writes results/topics.json
"""
from __future__ import annotations

import json
import multiprocessing as mp
import re
from collections import Counter, defaultdict

import numpy as np
import pandas as pd

import config as C
from features import VCATS
from prepare import TUNE0

W = re.compile(r"[^\W_]+")
MIN_CREATORS, MIN_POSTS_YEAR, MAX_TOPICS = 15, 130, 320
STOP = set("""
a an and are as at be by for from has have i in is it its me my not of on or our so that the them they this to up us
was we what when who why will with you your do does did can could get got go going gonna just like let lets s t re ve ll m d
amp com www http https youtube youtuber youtubers video videos channel subscribe subscriber subscribers sub official new
best top full episode ep part season series first last next vs feat ft day days week weeks today year years time times
make making made how try trying good great big small real one two three four five six seven eight nine ten
people man men woman women guy guys boy boys girl girls friend friends family friendly kid child children son daughter
mom dad brother sister wife husband baby babies life love happy sad crazy insane epic awesome amazing cute cool nice bad
angeles los san york john chris mike michael david james paul jake logan ryan jack tom ben alex matt nick sam kevin
entertainment show shows live world watch right back never ever really still more most much many every everyone thing things
hd 1080p 60fps 4k hq ps let_s commentary interview clips clip compilation funny lol wtf omg moments highlights
english hindi spanish america american usa uk india indian canada canadian australia british pakistan korea korean japan japanese
china chinese russian german french african africa europe european asian london texas chicago california florida
sony interactive interactive_entertainment high kill share off pro plus mode play plays playing player players played
fun sweet cry give voice very trap latest fan fans her his him she he screen young eng train group lee press web facts photos audio
figure mother father report kim ideas idea price simple natural use used using beautiful sounds sound couple fat female male round cross
details strong media cup team stream streaming streamer opening update updates game games gameplay gaming gamer level edition map dead
sim ending role pass starter beat location 2nd 1st 3rd gen global chapter tube cube content draft impressions beta server release date
sunday monday friday saturday july june may march april august september october november december january february
johnson national word development advice truth service breaking laugh showcase khan ray austin case sale morning news learn learning
lesson lessons basics state president yourself celebration sweet jump attack wild bird birth surprise tree instagram technical moto
solo battle guide download diamond pack patch shadow legendary dream arts teen mixed electric art style routine
story stories part1 2019 2018 2017 2020 minute minutes hour hours second seconds ways way tip hack easy fast quick size
color colors black white red blue green pink gold silver dark light hot cold fire water sky star stars sun night summer winter
king queen prince princess boss hero master super ultra mega ultimate secret hidden lost final ultimate rare
room house home box bag table door wall hand hands head face eyes body heart
event events party group meet talk talking chat question questions answer answers reason reasons problem problems
sir singh kumar raj ali khan jr mr mrs miss dr
bought order united north south east west international flat stock lives human drive limit base features evil hearts rank ranked combo
quest program saga trial goals goal prep preview prediction install holland smart products paper everyday pakistani prime hoa display
walking booster walkthrough_part inspiration trip gain culture teams highlight interviews success adventures comparison unlimited
brandon jason rede billy omega rise station angry practice traps mixing dirt bros order
trump politics military jesus church bible president abraham islam muslim christian god gods prayer
""".split())
_P: dict = {}


def grams(title: str, tags: str) -> set[str]:
    out = set()
    for part in [title] + tags.split(","):
        w = W.findall(part.lower())
        for n in (1, 2, 3):
            for i in range(len(w) - n + 1):
                out.add(" ".join(w[i:i + n]))
    return out


def _creator(c_list):
    posts, creators, cats = Counter(), Counter(), defaultdict(Counter)
    for c in c_list:
        loc = Counter()
        for i in _P["by_c"][c]:
            g = grams(_P["title"][i], _P["tags"][i])
            loc.update(g)
            for k in g:
                cats[k][_P["vc"][i]] += 1
        posts.update(loc)
        creators.update(k for k, v in loc.items() if v >= 2)
    keep = {k for k in posts if len(k) > 2}
    return posts, creators, {k: cats[k] for k in keep if posts[k] >= 3}


def _member(span):
    """Which topics each post belongs to."""
    a, b = span
    return [[_P["tid"][k] for k in grams(t, g) if k in _P["tid"]] for t, g in zip(_P["title"][a:b], _P["tags"][a:b])]


def membership(title, tags, topics: list[str]) -> tuple[np.ndarray, np.ndarray]:
    """(post index, topic index) pairs."""
    _P.update(title=list(title), tags=list(tags), tid={t: i for i, t in enumerate(topics)})
    e = np.linspace(0, len(_P["title"]), 41).astype(int)
    with mp.get_context("fork").Pool(4) as pool:
        parts = pool.map(_member, list(zip(e[:-1], e[1:])))
    lists = [m for p in parts for m in p]
    n = np.array([len(m) for m in lists])
    return np.repeat(np.arange(len(lists)), n), np.fromiter((t for m in lists for t in m), int, n.sum())


def choose(posts: pd.DataFrame, unseen: np.ndarray) -> list[dict]:
    p = posts[(posts.day >= TUNE0 - 364) & (posts.day < TUNE0) & ~unseen[posts.c]].reset_index(drop=True)
    _P.update(title=p.title.tolist(), tags=p.tags.tolist(), vc=p.vc.tolist(),
              by_c=p.groupby("c").indices)
    chunks = np.array_split(np.random.default_rng(0).permutation(p.c.unique()), 12)
    with mp.get_context("fork").Pool(4) as pool:
        parts = pool.map(_creator, chunks)
    cre, n_posts, cats = Counter(), Counter(), defaultdict(Counter)
    for _, b, _ in parts:
        cre.update(b)
    cand = {k for k, v in cre.items() if v >= MIN_CREATORS and len(k) > 2 and not k.replace(" ", "").isdigit()}
    for a, _, m in parts:
        for k in cand:
            n_posts[k] += a.get(k, 0)
            if k in m:
                cats[k].update(m[k])
    cand = {k for k in cand if n_posts[k] >= MIN_POSTS_YEAR
            and not any(w in STOP for w in ([k] if " " not in k else [k.split()[0], k.split()[-1]]))}

    base = np.bincount(p.vc, minlength=len(VCATS) + 1) / len(p)
    score = {}
    for k in cand:
        q = np.array([cats[k][i] for i in range(len(VCATS) + 1)], float) + base * 20
        q /= q.sum()
        score[k] = float((q * np.log(q / base.clip(1e-4))).sum())
    cand = sorted((k for k in cand if score[k] >= 0.45), key=lambda k: -n_posts[k])

    # near-duplicates and fragments: compare the sets of posts directly
    pi, ti = membership(p.title, p.tags, cand)
    sets = [set() for _ in cand]
    for a, b in zip(pi.tolist(), ti.tolist()):
        sets[b].add(a)
    keep: list[int] = []
    for i in range(len(cand)):
        frag = any(j != i and cand[i] in cand[j] and len(sets[i] & sets[j]) > 0.7 * len(sets[i]) for j in range(len(cand)))
        dup = any(len(sets[i] & sets[j]) > 0.55 * len(sets[i] | sets[j]) for j in keep)
        if not frag and not dup:
            keep.append(i)
        if len(keep) == MAX_TOPICS:
            break
    return [{"topic": cand[i], "posts_last_year": len(sets[i]), "creators": cre[cand[i]],
             "category": VCATS[max(cats[cand[i]], key=cats[cand[i]].get)] if max(cats[cand[i]], key=cats[cand[i]].get) < len(VCATS) else "Other",
             "focus": round(score[cand[i]], 2)} for i in keep]


def main() -> None:
    from features import load
    posts, cr = load()
    t = choose(posts, cr.unseen.to_numpy())
    (C.RESULTS / "topics.json").write_text(json.dumps(t, indent=1))
    print(len(t), "topics")
    by = defaultdict(list)
    for x in t:
        by[x["category"]].append(x["topic"])
    for k, v in by.items():
        print(f"{k} ({len(v)}): {', '.join(v)}")


if __name__ == "__main__":
    main()
