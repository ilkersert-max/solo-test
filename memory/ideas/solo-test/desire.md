# Desire — Solo Test: Şaka Sezonu (pre-launch)

Skill: `desire-evaluator` · JSON: `desire_scores.json` · Date: 2026-12-13
Market frame: Türkiye / Android primary (25–45 nostalgia cohort,
`memory/ideas/solo-test-saka-sezonu/idea.md`). Desire dimensions themselves
are universal; the skill's US/iOS-flavoured pricing-power implications do not
transfer 1:1 to TR/Android — see `pricing.md` for TRY anchors.

## Verdict

| Dimension | Score /5 |
|---|---|
| Survival | 1 |
| Status | 3 |
| Belonging | 2 |
| Control | **4 — primary driver** |
| Curiosity | 3 |
| **Desire strength (mean = 13/5)** | **2.6 — moderate** |
| Secondary driver | status (tied with curiosity at 3; tie-break rationale below) |
| Virality potential | medium |

Passes the skill's floor test (at least one dimension ≥ 4 — control), but this
is a **moderate**, single-peaked desire profile, not a strong one. That caps
pricing power (`pricing.md`: low-mid control premium) and means retention must
be engineered via the daily habit loop (`retention.md`), not assumed from pull.

## Evidence per desire

### Control — 4/5 (primary)

The core fantasy is mastery over a deterministic system:

- Every chapter is a planning problem with a solver-verified pass target
  (leave ≤ limit pegs, `src/content/levels.ts`) — the player is promised the
  board is beatable by reasoning, not luck.
- Agency-restoring tools everywhere: undo with a score penalty (75 pts,
  `src/core/score.ts`), hints that explain *why* (mobility/connectedness,
  `src/core/hint.ts`), 9 targeted jokers, shields/reversals against chaos.
- `Watch Solution` playback on the result screen converts failure into
  learning ("now I see the line") — mastery repair, not just an answer key.
- Skill-testing daily variants stress control directly: `purist` (no jokers),
  `precision` (≤3 pegs, no jokers), `speed` (75s timer) — `src/core/daily.ts`.
- Chaos events from season 2 are best read as *threats to control* that jokers
  answer; beating them feels like regained command, which is why control stays
  primary even as novelty fades.

Counter-evidence (why 4, not 5): timers and luck-flavoured chaos variants
(`luckCut` in the daily chaos pool) periodically *remove* control, and the
solution playback can substitute watching-for-solving if overused.

### Status — 3/5 (secondary)

- Visible achievement currency: 3 stars/chapter (252 max), score breakdown in
  the HUD, XP/level, achievements, lifetime-star season track
  (`src/core/missions.ts`), streak calendar, best-combo records.
- Purist/no-joker wins and perfect clears are credible mastery signals.
- The 1080×1350 result share card (`src/game/share-card.ts`) is a genuine
  status-broadcast artefact: stars, score, remaining pegs, slogan.

Counter-evidence (why capped at 3): the in-app leaderboard is **local-only**
(`src/core/leaderboard.ts`) — competing against your own past self. Status
needs an audience; today the audience exists only if the player voluntarily
shares the card externally. This is the same gap named weakest loop in
`retention.md`.

### Curiosity — 3/5 (tied secondary)

- Novelty is real but parametric: 7 board shapes (classic → triangle → hexagon
  → square → random → star → round), per-season joker decks and chaos pools,
  season teases and slogan countdowns (`src/content/levels.ts`), 9 rotating
  daily scenarios, procedural music in 4 styles.
- The "how many pegs can I leave?" question (down to the 1-peg classic ideal)
  is a durable puzzle-community curiosity hook, and solution playback feeds it.

Counter-evidence (why 3, not 4): core jump/capture rules never change after
the tutorial chapters. Once the rules are learned, curiosity must be re-earned
by shapes/chaos reskins — it decays. Status was chosen as secondary over
curiosity because status is the monetizable, persistent signal and the one
`pricing.md`'s secondary-bonus rule can legitimately use; curiosity is noted
as tied.

### Belonging — 2/5

- Latent ingredients exist: a defined nostalgia cohort that played "solo test"
  as children in TR, a daily board identical for every player on a given date
  ("we all faced the same board today"), and shareable result cards.
- But there is no in-app social surface at all — no friends, groups, comments,
  global board or challenges. Belonging is a distribution hook (nostalgia
  content on TikTok/Reels, diaspora sharing), not a product mechanic.

### Survival — 1/5

- No health, safety, financial-security or productivity stakes. Scores and
  coins are play currency. Equally important: **no "brain training" benefit
  claim is made or should be added** — the product is entertainment, and
  survival-adjacent marketing would be both dishonest and off-brand vs the
  solver-verified fairness promise.

## Implications

- **Retention:** control (mastery) + status (self-competition) can carry a
  daily habit, but belonging/network at 2/5 is exactly the retention model's
  weakest factor — hence the friend-duel fix in `retention.md`.
- **Virality (medium, not high):** the share card and nostalgia are real
  broadcast assets, but there is no referral/challenge loop. Expect
  content-driven discovery (short-form video of solutions/near-misses) to
  outperform in-app virality until the duel loop exists.
- **Pricing:** moderate desire with a control primary ⇒ low-mid premium only
  (1.30×, +10% secondary-status bonus = 1.42× effective in `pricing.json`).
  There is no survival/status scarcity to justify subscription or premium
  tiers; see `pricing.md`.

## Bias note

The skill's dimensions and example apps (fitness leaderboards, portfolio
trackers) assume US/iOS monetization contexts where status displays are
default-public. In this TR/Android, local-first product, status is private by
architecture, so the 3/5 is *structural*, not a tuning problem — raising it
requires the social surfacing work in `retention.md`, not more badges.
