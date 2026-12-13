# Retention — Solo Test: Şaka Sezonu (pre-launch)

Skill: `retention-predictor` · JSON: `retention.json` · Date: 2026-12-13
Market frame: Türkiye / Android primary. The skill's category benchmarks are
US/iOS-flavoured and its D1/D7/D30 table is still a TODO in the skill file —
estimates below are priors to replace with closed-test telemetry, not measured
benchmarks. Prior cross-check: existing validation
(`memory/ideas/solo-test-saka-sezonu/scores.json`) used a RAT pass bar of
D1 ≥ %25, D7 ≥ %8; retention dimension scored 42/100 there.

## Verdict

| Field | Value |
|---|---|
| Natural usage frequency | weekly (episodic boredom play; daily is *manufactured* by the daily scenario) |
| External trigger | calendar rollover + streak-at-risk, via opt-in evening local notification (native only) |
| Habit formation score | **2.5 / 5** (sum of six factors 15/30) |
| Estimated D1 / D7 / D30 | %32 / %12 / %5 (priors, not benchmarks) |
| Churn risk | medium |
| Retention verdict | **moderate** — engineered daily habit wrapper around an episodic core |

## The six skill factors (1–5 each)

| Factor | Score | Evidence |
|---|---|---|
| Usage frequency | 3 | Designed daily: deterministic scenario for all players (`src/core/daily.ts`, date-hash, 9 scenarios), daily reward +10 coins, daily missions. But natural frequency is episodic — no recurring *need* — and the daily occasion is one board, then done. |
| External trigger | 2 | No life-event trigger (meal/workout/payday analogue). The only cue is an evening local notification (`src/game/notifications.ts`): native-only, permission requested only from the explicit settings toggle, no-op on web. Permission deniers get zero trigger. |
| Progress / reward loop | 4 | Strongest factor: stars/score/XP/achievements, 20-tier free season track (`src/core/missions.ts`, tier n = n×10 stars, max 200 of 252), mission chests, coin/joker inventory, streak calendar. Progress is always visible. |
| Network effects | 1 | **Weakest factor.** Leaderboard is local-only (`src/core/leaderboard.ts`, localStorage "Enler" = self-history). Identical daily board for everyone creates latent comparability that the product never surfaces. Gets no better with more users. |
| Data lock-in | 3 | History, streak, inventory and freezes accumulate — but in localStorage. Optional Google/Firebase sync exists; without it, a device switch/clear wipes the attachment. Lock-in is habit, not purchased assets (v1 is free). |
| Habit stack | 2 | Fits commute/idle micro-sessions and the evening reminder tries to stack onto the day's end, but nothing anchors play to an existing routine. Requires building a new habit against incumbent casual games. |

Total 15/30 → habit formation **2.5/5**, verdict **moderate** (not sticky,
not disposable). Desire cross-ref (skill TODO note): primary driver is control
(mastery) which supports retention, but belonging/network at 1–2/5 caps it.

## Loop-by-loop scoring

| # | Loop | Mechanics (verified in repo) | Score /5 | Retention read |
|---|---|---|---|---|
| 1 | Core chapter loop | 84 chapters, 7 seasons × 12, solver-verified pass ≤ limit, 3-star/score per chapter, map progression (`src/content/levels.ts`) | 4 | Satisfying session engine; undo-with-penalty + hints + Watch Solution cut dead-end quits. Finite: completable before D30 by engaged users → relies on replay-for-stars mastery. |
| 2 | Daily + streak | 9 deterministic scenarios (speed/precision/purist/chaos…), streak, freeze stock max 3 (+1 per 7-day streak, buyable 50 coins), first-win bonus only (`src/core/daily.ts`) | 4 | Best-engineered loop. Forgiving streak design (freeze bridging, loss-doesn't-break-streak-same-day) removes the classic guilt-quit. One-and-done per day caps session frequency. |
| 3 | Daily/weekly missions + chests | 3 deterministic missions/period fed by real play events (anti-farm by design), daily chest 25, weekly chest 150 (`src/core/missions.ts`) | 3 | Good secondary objectives, but weekly targets (8 wins, 60 captures, 2 perfect clears) overshoot a 1-board/day casual pace → unclaimed chests read as grind, not progress. |
| 4 | Season track / meta | 20 free tiers by lifetime stars, coins + joker every 5th tier (`src/core/missions.ts`) | 3 | Tier 1 at 10 stars rewards early; tier 20 at 200/252 stars is a completionist long-tail. Right shape, mostly invisible to casuals after tier ~5. |
| 5 | Economy (coins → jokers/hints/freeze) | Start 20 coins; jokers 10–20, hint 10 after 3 free/day, freeze 50; earn 10/day + missions (`src/core/economy.ts`, `src/core/hint.ts`, `src/core/daily.ts`) | 3 | Real sink/source tension. Untested: earn pace vs sink has no live telemetry, and the rewarded top-up path is still a demo provider (`src/game/ads.ts`) — scarcity could feel punitive at launch. Any economy re-tune needs approval (AGENTS.md rule 2). |
| 6 | Chaos mastery (S2+) | Mechanical chaos events from chapter 13, countered by 9 targeted jokers; season teases/slogans count down to it (`src/content/levels.ts`, `src/core/chaos.ts`) | 3 | Well-timed mid-game novelty exactly when classic-board fatigue peaks — if the player reaches ch.13 before churning. Perceived-fairness risk must be watched in closed test (events are mechanical, but timers/luck-cut variants can *feel* random). |
| 7 | Social / status | Local leaderboard only; 1080×1350 share-card PNG (`src/game/share-card.ts`); no friends, groups, global board, challenges or deep links | **1** | **Weakest loop.** Status exists (stars, streak, share card) but is private or one-way broadcast. Nothing pulls a second person in, and nothing gives today's result an audience. |
| 8 | Re-engagement | Comeback reward 10/25/50 coins at 2+/3+/7+ day gaps, streak-freeze bridging, evening local notifications (`src/core/daily.ts`, `src/game/notifications.ts`) | 3 | Comeback + freeze are genuinely good anti-churn design. Notification leg is opt-in/native-only, so web and permission-deniers fall back to memory alone. |

## The single highest-leverage retention fix

**Make the deterministic daily socially comparable: a friend daily duel built
on the share card.** The daily scenario is already identical for everyone on a
given date (date-hash, no backend) and a share card already exists — what is
missing is the closed loop: card carries date+scenario code → friend opens the
same board (WhatsApp is the natural TR transport; validate in closed test) →
both results visible to each other → tomorrow's rematch cue.

Why this one fix, over alternatives:

- It attacks the two weakest factors at once — network effects (1/5) and
  external trigger (2/5) — by turning "a friend already played today" into the
  reminder, which is stronger than a local notification and needs no
  permission prompt.
- It costs no new content and no economy/balance change (AGENTS.md rule 2 safe):
  determinism, profile names and the share card are already shipped.
- It feeds the secondary desire (status, 3/5) that retention currently wastes
  on a local-only board.

Deliberately *not* a global leaderboard first: rival peg-solitaire apps draw
<5k downloads/month globally (`memory/market_insights/…2026-12.md`), so a
global board would launch visibly empty and signal a dead product. Small-group
duels stay meaningful at any scale. A global *daily* board (today-only,
opt-in sync) is the phase-2 option once the duel proves sharing behaviour.

Success metric for closed test: % of D1 users who send or accept a duel, and
D7 retention of duel participants vs non-participants. Kill/iterate threshold
to set before the test, not after.

Runner-up (do second, cheap): contextual notification opt-in right after the
first daily win on day 1–2 (commitment moment) instead of relying on the
settings toggle.

## Estimates and how to replace them

D1 %32 / D7 %12 / D30 %5 are priors: D1 is carried by forgiving onboarding
(hints, undo, solution playback); D7 requires the daily+streak habit and the
ch.13 chaos unlock to land inside week 1–2; D30 depends almost entirely on the
endless daily calendar after the 84 chapters are done. The Play closed test
(already the next step per product facts) replaces all three with observed
cohorts — track chapter reached at churn, daily-completion streak lengths,
freeze usage, notification opt-in rate, and mission-chest claim rate by week 1.

## Open decisions (not changed here)

- Duel transport and comparison surface (share-code vs account-based) — needs a
  product decision before building; both reuse existing determinism.
- Whether weekly mission targets scale down for 1-board/day players (balance
  change → approval required, AGENTS.md rule 2).
- Notification opt-in moment (settings toggle today vs post-first-win prompt).
