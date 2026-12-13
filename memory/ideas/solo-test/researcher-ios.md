# Solo Test (Peg Solitaire) — iOS App Store Researcher, Steps 1–3

**Niche:** peg solitaire / solo test / marble solitaire (Brainvita, Solo Noble, Hi-Q)
**Product context:** Solo Test: Şaka Sezonu — peg solitaire, shipping Android/web, Turkey-first. This report covers the **iOS App Store side only**, per `app-store-product-researcher` SKILL.md Steps 1–3 (competitors → reviews → gap). Steps 4–5 are out of scope for this run.
**Research date:** 2026-12-13 (results retrieved 2026-12-13, US storefront unless stated)
**Skill:** `C:\Users\nitro\.agents\skills\app-store-product-researcher\SKILL.md`

---

## Method, script log, and failures (read first)

All bundled scripts were run with Git Bash (`C:\Program Files\Git\bin\bash.exe`) from the skill directory, output redirected to files and parsed with Python. Raw outputs were kept outside the repo (temp dir); nothing below is fabricated.

| Run | Command (skill dir) | Result |
|---|---|---|
| Search 1 | `bash scripts/search_apps.sh "peg solitaire" us 25` | Exit 0. Saved run: `resultCount=23`, 23 returned. (An initial interactive run returned 22 with a different top hit — iTunes Search ranking is unstable between calls; see Peggle Blast note in Step 1.) |
| Search 2 | `bash scripts/search_apps.sh "solo test" us 25` | Exit 0. `resultCount=25`, 25 returned. |
| Search 3 | `bash scripts/search_apps.sh "marble solitaire brainvita" us 25` | Exit 0. `resultCount=25`, 25 returned — but 23 of 25 are **card** solitaire (Klondike) noise; only 2 are peg games. Keyword pollution is severe. |
| Supplemental (bias check only) | `search_apps.sh "solo test" tr 25` and `"peg solitaire" tr 25` | Exit 0, 24 each. Used only for the Turkey-bias note in §Limitations. |
| Stats | `bash scripts/fetch_app_stats.sh "964875744,286027047,321809587,1104743784,1437042801,1515455246,853834250,1103438575"` | Exit 0, 47 KB JSON. Sensor Tower public endpoint **worked**. All download/revenue figures below are **Sensor Tower estimates** and coarse buckets (skill warning applies: several apps share the "< 5k" floor bucket). |
| Reviews (RSS) | `bash scripts/fetch_reviews.sh <id> us 1` for the top-3 direct apps, plus `gb/ca/au/tr/de/br/in` variants | **FAILED — endpoint dead.** US feed returned an empty `<feed>` with no `entry` array (~873 bytes) for every app tested. Control test: the same empty result for Microsoft Solitaire Collection (id 1103438575, 258k US ratings) and Brain Test (id 1486214495, ~1.49M US ratings). Conclusion: Apple's public RSS customer-reviews endpoint returns no entries regardless of app popularity; this is an endpoint failure, not niche evidence. One partial exception: AU storefront for Peg Jump returned 2 reviews (both 5-star, quoted in Step 2). |
| Reviews (fallback) | Apple product-page "see-all reviews" pages fetched via webfetch + websearch snippets of the same pages | Used as fallback, explicitly labelled. These are Apple's displayed review set (appears curated / most-helpful, **not** a recent-50 sample) — see Step 2 limitations. No recent-50 average could be computed. |

**Recent-sentiment check verdict (skill Step 2 requirement): NOT COMPUTABLE** from the RSS endpoint (dead, control-verified). Substituted with: (a) newest visible review date per app on the Apple US product page, (b) visible-review tone. Do not treat either as a recent-50 average.

---

## Step 1 — Top competitors (iOS, US storefront)

Classification: **Direct** = built specifically for the peg-jump solitaire puzzle. **Adjacent** = broader app that overlaps (multi-game bundles, card solitaire, peg-shooter name collisions). Adjacent giants are shown only to prevent ceiling inflation.

Rating/count = iTunes Search API, US storefront, 2026-12-13. Global rating count from Sensor Tower where fetched. Revenue/downloads = **Sensor Tower estimates, worldwide last month**, bucketed.

| App | trackId | Type | Rating / count (US iTunes) | Downloads/mo (Sensor Tower est.) | Revenue/mo (Sensor Tower est.) | Pricing model | One-line value prop (from store description) | Why it leads |
|---|---|---|---|---|---|---|---|---|
| **Peg Jump** (Seventy Nine Lines / Jerry Jones) | 286027047 | Direct | 4.09 / 511 (global 734) | < 5k (Sensor Tower est.) | < $5k (Sensor Tower est.) | Freemium — free + IAP "Peg Jump Pro" $1.99 (English board, 30 puzzles, no ads) | "The Original Peg Jump" — triangle peg game plus English-board Pro add-on | First mover (released 2008-07-23); nostalgia branding ("Downloaded by Millions"); the name users remember from the physical/Cracker Barrel triangle game. **Last updated 2019-02-12** — leads on legacy, not momentum. |
| **Peg Solitaire by FT Apps** (Felipe Tumonis) | 321809587 | Direct | 4.63 / 224 (global 2,619) | < 5k (Sensor Tower est.) | < $5k (Sensor Tower est.) | Freemium — free + IAP "Remove Ad" $3.99, "New Boards" $3.99 | Classic peg solitaire with 11 board types and colour-theme customisation, Game Center | Longevity + breadth since 2009 and the largest **global** Direct rating count (2,619) despite only 224 US ratings — its traction is ex-US (Sensor Tower top country: BR). Updated 2024-01-31. |
| **Peg Solitaire Brainvita** (Chienfu Huang) | 1104743784 | Direct | 3.79 / 53 (global 868) | < 5k (Sensor Tower est.) | < $5k (Sensor Tower est.) | Free — no IAP listed on the US product page | "Most beautiful Peg Solitaire game in app store" with a Game Center leaderboard | Owns the India search term "Brainvita" in the title; global count 868 vs US 53 (Sensor Tower top countries CN/BR/IN). Updated 2020-10-01. Weakest rating of the top 3 (3.79). |
| **Peg Solitaire Ultra** (F Permadi) | 1437042801 | Direct | 4.94 / 16 (global 31) | < 5k (Sensor Tower est.) | < $5k (Sensor Tower est.) | Free with advertising; no IAP listed | 500–600+ puzzles across English/German/European/Diamond boards, all unlocked, unlimited undo, replay saving | Content-depth leader and the only top Direct app still actively updated (Sensor Tower: updated 2026-11-17; live page at fetch showed v7.1.0). Proof that depth alone ≠ traction: 4.94★ but only 16 US ratings in 8 years. |
| **Marble Solitaire – Peg Puzzles** (MOBILE ALCHEMY LTD) | 1515455246 | Direct | 2.00 / 1 (global 3) | < 5k (Sensor Tower est.) | < $5k (Sensor Tower est.) | Freemium (IAP present; items not itemised in fetched data) | 8 boards / 70+ challenges, unlimited undo, "automatically find the best move" | It doesn't lead — included to show the floor: a 2020 Direct entrant with 1 US rating. The Direct niche has no functioning middle class. |
| **Cracker Barrel Games** (Cracker Barrel Old Country Store, Inc.) | 964875744 | **Adjacent** (bundle; peg game is 1 of 7 minigames) | 4.77 / 3,862 (global 3,988) | < 5k (Sensor Tower est.) | < $5k (Sensor Tower est.) | Free — no IAP, "no third party advertising" per description | Restaurant-brand bundle: Letter Blocks, Solitaire (cards), Trivia, **Peg Game**, Checkers, Memory Match, Spot the Difference | By far the most US ratings of any app containing peg solitaire — but that is brand/restaurant distribution, not peg-game demand. Peg reviews inside it are incidental. Last updated 2020-06-23. Do **not** use as the niche ceiling. |
| **Peggle Blast** (EA / PopCap) | 853834250 | **Adjacent — name-collision trap** | 2.52 / 5,791 (global 10,356) | < 5k (Sensor Tower est.) | < $5k (Sensor Tower est.) | Freemium — IAP virtual currency | Peg-**shooter** (aim-and-bounce), not the peg-jump puzzle | Surfaced at rank 1 in the first interactive "peg solitaire" search run (absent from the saved second run — API ranking instability). Included only as documentation that search-name matches are not competitors. Its 2.52★ shows even EA's peg brand does not convert on iOS US. |
| **Microsoft Solitaire Collection** | 1103438575 | **Adjacent — card-solitaire trap** | 4.70 / 258,352 (global 530,314) | 5k–50k (Sensor Tower est.) | $5k–$50k (Sensor Tower est.) | Freemium + subscription (Premium) | Klondike/Spider/FreeCell/TriPeaks/Pyramid card solitaire | Dominates every "solitaire" keyword search (17 of the 25 results for "marble solitaire brainvita" are card games). Its revenue bucket is 5–50× the Direct floor — exactly why the skill forbids using adjacent giants as the ceiling. |

### Realistic Revenue Ceiling

> **For Direct peg-solitaire apps on iOS: < $5k/month and < 5k downloads/month (Sensor Tower estimates, worldwide last month)** — the floor bucket, i.e. below Sensor Tower's minimum reporting threshold, for **every** Direct app tested including the 2008 category leader. The raw bucket value returned is 1k; Sensor Tower rounds it to "< 5k", so the true figure could be anywhere from ~$0 to ~$4.9k/mo per app — the API cannot distinguish. Lifetime US rating counts corroborate thinness: Peg Jump 511 ratings accumulated since 2008, FT Apps 224 since 2009, Brainvita 53 since 2016.

Contrast for calibration only: the adjacent card-solitaire giant sits at $5k–$50k/mo (Sensor Tower est.). **Anyone budgeting this niche off "solitaire" search volume or adjacent revenue is over-forecasting by at least an order of magnitude on iOS/US.**

### What the searches also revealed (niche structure)

1. **The Direct US niche is effectively 3 legacy apps** (2008 / 2009 / 2016), all < 5k/mo (Sensor Tower est.), none in the top tier updated recently except FT (2024-01-31, "small improvements and bug fixes").
2. **A 2025–26 wave of near-identical "Solo Test" entrants with 0 US ratings** surfaces under "solo test" (e.g. Solo Test: Peg Solitaire id 6802033816; Peg Solitaire: Solo Test id 6759331814, claiming 200+ levels and special peg types; Solo Test: Levels id 6822358917; Solo Test – Peg Solitaire id 6753305888; plus a polished FLATISLER entry, SoloTest: Brain Puzzle id 6744575006, 0 US / 3.6★ from 5 TR ratings, listing subscription IAPs on its product page). Zero ratings after launch indicates either very recent release or no traction yet — but the "solo test" keyword in TR/US is already crowded with clones. (These IDs/descriptions are from the iTunes Search API output of 2026-12-13; track ownership was not investigated.)
3. **Keyword pollution:** "solitaire" ≈ card games. Peg-solitare demand must be bought with peg/marble/brainvita/solo-test terms, not "solitaire" alone. The marble search returned only 2 Direct apps in its top 25.

---

## Step 2 — Review synthesis (top 3 Direct: Peg Jump, FT Apps, Brainvita)

**Sample honesty box.** The intended recent-50 RSS pull failed (dead endpoint, control-verified — see Method). The synthesis below uses, per app, the reviews visible on Apple's US "see-all reviews" product page at fetch time (Peg Jump: 10 reviews, 2011-08-13…2019-08-13 visible window; FT Apps: 10 reviews, 2011-03-25…2025-08-02; Brainvita: 4 reviews, 2022-07-16…2024-06-09), plus 2 AU RSS reviews for Peg Jump. Apple does not label this set as "most recent"; treat it as a **small, visibility-biased sample (n=24 US + 2 AU)**, useful for recurring themes and verbatim voice, **not** for population frequencies. Star values per review were not reliably extractable from the page markup, so reviews are classified by text tone. Frequencies below are counts **within this visible sample** unless stated.

### Recent-sentiment check (substitute, since recent-50 is not computable)

| App | Overall US rating | Newest visible review | Signal |
|---|---|---|---|
| Peg Jump | 4.09 / 511 | 2019-08-13 ("Fine") | **No recent signal exists.** App last updated 2019-02-12; the 2 AU RSS reviews are both 5★ but undated in the feed. Verdict: abandoned leader — sentiment is frozen in 2019, which is itself the finding. Top-3 Direct competitor by US ratings, by neglect. |
| Peg Solitaire by FT Apps | 4.63 / 224 | 2025-08-02 ("Buggy", negative) | The **only** recent (2025) negative review in the whole sample targets the paid ad-removal not working — see complaints. n=1 recent review; insufficient to declare decline, but it is the freshest uninstall-grade signal in the niche. |
| Peg Solitaire Brainvita | 3.79 / 53 | 2024-06-09 ("Poor interface", negative) | All 4 visible US reviews are negative-leaning (2022–2024) against a 3.79 overall — consistent with a stale (2020-10-01) app accumulating friction complaints. Global ratings (868) come mostly from CN/BR/IN per Sensor Tower top countries, so US sentiment ≠ global sentiment here. |

### Peg Jump (286027047) — visible sample n=12 (10 US page + 2 AU RSS)

- **Top compliments:** "fun/classic, just like the original physical game" (3 of 12); beautiful redo/visuals (1: "completely redone… amongst the most beautiful board games on the app store"); useful extras — extra board select and random-gap button (1); works great with touch / "great layout for fat fingers" (2 incl. AU).
- **Core emotional win:** beating-your-own-time mastery on a childhood object — "just have to try to beat it on here… can beat it in 18 secs" / AU: "Loved it as a kid and it is now even better on the iPhone!"
- **Top complaints:** opaque scoring (2 of 12: "scoring makes no sense… no explanation of how the scoring is determined" — a 5.68s perfect solve scoring 2,000+ points *below* the user's high score; "weird scoring… not sure what the algorithm behind it is"); sound that cannot actually be turned off (1: noise persists with 'Sound Off' — must lower ring volume); leaderboard exploit via retake button keeping bonus points (1 detailed bug report); ads introduced where free version existed, pay-to-remove resentment (1, 2011); unresponsive top peg after an update (1); new camera view "clunky" for fast/speed play vs the old overhead view (1).
- **Uninstall triggers:** broken tap target after update; leaderboard cheating destroying the point of competing.
- **Wishlist (explicit):** personal best-times scoreboard; head-to-head racing/comparison; explanation of the scoring algorithm; optional old overhead view.

### Peg Solitaire by FT Apps (321809587) — visible sample n=10

- **Top compliments:** polished/cleanest interface (2: "very well polished"; "cleanest and least complicated interface"); customisation — "huge number of colour choices" and multiple board styles English/French/Square (2); addictive replayability (1: "I can play it for hours and not get bored").
- **Core emotional win:** the "exactly what I was looking for" faithful port — pride at finally leaving 2 pegs ("Though I still can't seem to get less than 3" is framed as a challenge, not a defect).
- **Top complaints:** **no How-To-Play for beginners (4 of 10)** — "i dont get how do playy… u should have an instruction for us i mean we r just kids", "Wish there was a 'How-To-Play' screen. I had to download a similar game & read their instructions"; ads between matches (1 title complaint; 2025 review: "Paid to remove ads but ads remain"); notification-permission popup spam (same 2025 review: "What does a peg solitaire game need to notify me of?"); redesign anger after a bad update (1: "WORST UPDATE EVER"); sound-FX cannot be muted (1 — recurring 2011 wishlist).
- **Uninstall triggers:** update that changes the game wholesale (2013 review); paying for ad-removal that doesn't remove ads (2025).
- **Wishlist (explicit):** how-to-play screen; sound off switch.

### Peg Solitaire Brainvita (1104743784) — visible sample n=4 (all US page)

- **Top compliments:** none in the visible US sample. (Its 3.79★ / 868 global ratings imply satisfaction elsewhere; the US-visible set is uniformly critical — do not generalise beyond the sample.)
- **Core emotional win:** none expressed in sample — the visible voice is entirely about being blocked from playing.
- **Top complaints (4 of 4):** forced progression — "you can't just play [the standard board] without going through the others first. Then it will reset" (1); forced choices before play can begin (1, 2024); clipboard-copying distrust — "Beware: Spyware! App copies data from your clipboard. I don't trust it." (1); direct competitor referral (1: "Just download ft apps version — youll save so much time").
- **Uninstall/switch triggers:** menus/progression standing between the user and the standard board; trust incident (clipboard).
- **Wishlist (explicit):** jump straight into the standard board.

### Cross-app synthesis (visible sample n=26)

- **Top compliments overall:** faithful-to-the-physical-game feel and nostalgia (Peg Jump, FT); clean/polished touch layout; board variety + colour customisation (FT); free/cheap.
- **Top complaints overall:** (1) friction before/during play — forced menus & progression (Brainvita 2/4), ads between matches and ad-removal that doesn't work (FT 2/10 incl. the 2025 paid-but-ads-remain review; Peg Jump 1/12 on pay-to-remove); (2) missing beginner onboarding (FT 4/10 — the single most repeated complaint in the sample); (3) opaque/broken scoring and leaderboards (Peg Jump 3/12 incl. the bonus-point exploit); (4) unmutable sound (Peg Jump 1/12 + FT 1/10); (5) bad-update regressions — redesigns and tap bugs (Peg Jump 2/12, FT 1/10); (6) trust (Brainvita clipboard, 1/4).
- **Core emotional win (shared):** quiet mastery over a nostalgic object — solving to one peg, then shaving seconds / chasing the perfect centre finish. Several FT complainers who "can't get less than 3" pegs stay engaged precisely because the near-miss stings.
- **The "just plain fun / home-like escape" adjacent evidence** (Cracker Barrel Games page reviews, bundle users): "Downloaded this game during COVID when CB had to remove all the peg games from their tables… I play it all the time now"; a 69-year-old reviewer begging for untimed, leisurely play. Timers are a recognised irritant in this audience.
- **Verbatim quotes (strongest patterns):**

> "Paid to remove ads but ads remain. Constant, never ending 'open settings' pop up to turn on notifications. What does a peg solitaire game need to notify me of?" — FT Apps, "Buggy", 2025-08-02

> "I only like playing the standard board but you can't just play it without going through the others first. Then it will reset." — Peg Solitaire Brainvita, "Would Be Perfect…", 2022-07-16

> "This is a fun game but the scoring makes no sense. My best times have lower scores than slower times. There is no explanation of how the scoring is determined." — Peg Jump, "Fun", 2015-03-04

> "Just download ft apps version — youll save so much time" — Peg Solitaire Brainvita review, 2023-04-12 (users cross-refer competitors by name — switching is normalised in this niche)

> "Wish there was a 'How-To-Play' screen. I had to download a similar game & read their instructions to play this one." — FT Apps, "Fun, missing a 'How-To-Play' screen", 2011-03-31

---

## Step 3 — Gap analysis

Each answer is tied to the evidence above. Where the sample is too thin, it says so rather than inventing a gap.

1. **The single biggest unmet need — "let me play the board I came for, immediately, and trust what happens next."**
   Every complaint cluster reduces to friction between intent and play: Brainvita forces board progression and pre-play choices (2 of its 4 visible reviews, incl. the newest, 2024); FT's free players hit ads between matches and its *paying* player reports ads remaining after paying (2025-08-02, the freshest review in the niche); Peg Jump speed players lost their overhead view and can't decode its scoring. No top Direct app offers a clean, instant, ad-honest path from tap-to-icon to the standard board with learnable rules. Beginner onboarding is the sharpest single sub-need (4 of 10 FT visible reviews, all "no instructions"), but even those reviewers already knew the physical game — the need is *friction-free entry*, not education alone. **Caveat:** the 2025–26 clone wave (§Step 1) is already marketing exactly this promise ("no ads, ever", daily challenges, smart hints — per their store descriptions, all at 0 US ratings). The gap is real but is being contested *now*, on the "solo test" keyword, with no proven winner yet.
2. **The consistent failure across ALL top apps — maintenance decay + monetisation friction.**
   (a) All three leaders are legacy builds: Peg Jump last updated 2019-02-12, Brainvita 2020-10-01, FT 2024-01-31 ("small improvements and bug fixes") — iOS polish and store presence have been abandoned while ratings slowly fossilise. (b) All three monetise via ads/IAP in ways users experience as broken or resented (pay-to-remove anger 2011→2025, ads-remaining-after-payment 2025, forced menus as a soft paywall-substitute). (c) Scoring/leaderboard integrity is untrustworthy where it exists (Peg Jump's retake-bonus exploit made the top-5 wholly illegitimate per a detailed 2013 report). No leader combines *maintained + honest monetisation + trustworthy scoring*.
3. **The switching trigger — a single trust/friction incident, named competitors included.**
   Users switch when (i) they pay and ads remain (FT 2025), (ii) an update redesigns/breaks the game (FT "WORST UPDATE EVER" 2013; Peg Jump unresponsive top peg), or (iii) menus block the standard board (Brainvita 2024). Switching is socially normalised: a Brainvita reviewer explicitly tells strangers to download the FT version instead. Implication: churn moments are *episodic and capture-able* (bad-update windows, ad-policy changes) rather than gradual — store monitoring of leader-review spikes matters more than brand advertising, *if* this niche is pursued on iOS at all.
4. **The emotional pain — nostalgia betrayed.**
   The audience's attachment is to a childhood physical object (grandparent's living room, Cracker Barrel table, "half the houses in Turkey" per a clone's description). The recurring sting in reviews is that the app *degrades* that object: clunky views, nonsense scoring on a game whose whole point is a knowable perfect finish, corny unmutable sounds, clipboard copying. Near-miss ego ("can't get less than 3 pegs") is pleasurable; *unexplainable* scores and blocked boards are not — they convert pride into suspicion. Apps treat these as edge cases; reviewers experience them as betrayals of the object they love.

**No-gap check:** Is there a *feature* gap users beg for that nobody built? In the visible sample: no — wishlist items are small (how-to-play, sound-off, personal-best board, race-a-friend, scoring explanation, direct board select). The gap is execution/trust/maintenance, not invention. And the market underneath it is tiny on iOS/US (Step 1 ceiling). "Build a trustworthy, instantly-playable peg solitaire" is a real opening; "build it and iOS money follows" is not supported by any number in this report.

---

## Limitations — iOS/US data vs. our Turkey/Android-first target (mandatory bias note)

1. **Platform bias:** All Step 1–2 numbers are iOS, mostly US storefront. Our target is Turkey/Android-first. The one directly comparable data point found (websearch snippet, **not** script-verified — treat as directional only): a Turkish "SOLO TEST – Gülme Efektli" listing on Google Play shows 500K+ downloads and ~2.9k reviews — two orders of magnitude above any iOS Direct app's lifetime US ratings (≤511). If that snippet is accurate, demand for this game in Turkey lives on Android, and this iOS report **understates** the true niche by a lot. Do not import the iOS ceiling (< $5k/mo, Sensor Tower est.) into Turkey/Android forecasts.
2. **Country bias within iOS:** Supplemental TR-storefront searches (2026-12-13) show the same thinness: the top TR iOS Direct app by ratings is Solo Test – Nostalji (id 1500958887) at 3.32★ / 41 TR ratings; Peg Jump has 7 TR ratings (2.14★). Turkey's solo-test demand clearly does not express itself through iOS ratings either. US-based leaders (FT: global 2,619 vs US 224) also warn that US counts understate global Direct traction by ~10×.
3. **Sensor Tower granularity:** "< 5k / < $5k" is a floor bucket (raw value 1k returned for every Direct app). It proves "small", not "zero" and not "$4.9k". Ranking within the bucket was done by rating counts, per the skill.
4. **Review sample bias:** RSS recent-50 was unobtainable (dead endpoint, control-verified on 258k- and 1.49M-rating apps). The visible Apple-page set skews old (Peg Jump reviews span 2011–2019) and unknown-curation. Frequencies are sample counts, not population estimates. Brainvita's US-visible set (n=4, all negative) contradicts its 868 global ratings — non-US sentiment was not sampled.
5. **Search-API instability:** Two identical "peg solitaire" US searches returned different result sets (22 vs 23, different #1). Storefront, timing, and personalisation affect rankings; treat rank claims as snapshots of 2026-12-13.
6. **Clone-wave uncertainty:** The many 0-rating "Solo Test" iOS listings (ids in the 674–683M range) appeared in search results but were not individually audited (no stats/reviews exist to fetch). Their descriptions claim modern features (daily puzzles, solver-backed hints, subscriptions). Whether they gain traction is a monitoring question, not answerable from this run.

## Bottom line for Steps 1–3 (no Step 4/5 verdict in this run)

- iOS/US Direct niche: 3 legacy leaders, all Sensor Tower-est. < 5k downloads/mo and < $5k revenue/mo; lifetime US ratings ≤ 511. **Realistic iOS ceiling: below the $5k/mo reporting floor per app.**
- Users are satisfied with the *game*, dissatisfied with *friction, ads-after-paying, opaque scoring, forced menus, missing how-to-play, and abandoned apps*. The opening is trust + instant play + maintenance — currently being contested by a 2025–26 clone wave aiming at the same keywords.
- For our Turkey/Android-first product, this iOS report is a *competitor-mechanics and complaint-taxonomy* input. It must not be used as a market-size input; that requires Play Store (TR) data, which this run did not collect beyond the one directional snippet flagged above.

*Sources: iTunes Search API via `search_apps.sh` (US 2026-12-13; TR supplemental); Sensor Tower public API via `fetch_app_stats.sh` (all figures labelled "Sensor Tower estimate"); iTunes RSS via `fetch_reviews.sh` (empty — endpoint failure, control-verified); Apple US product pages (see-all reviews) fetched 2026-12-13 for fallback quotes; websearch snippets only where flagged.*
