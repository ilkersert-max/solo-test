# Pricing / WTP — Solo Test: Şaka Sezonu (pre-launch)

Skill: `pricing-and-wtp` · JSON: `pricing.json` · Date: 2026-12-13
Planned model under evaluation: **free v1 → opt-in rewarded ads (later, no
interstitials) + possible one-time "remove ads" IAP**. Competitor benchmarks
are the brief-given ones (no re-research, per brief). Primary market:
Türkiye / Android — the skill's tables are US/iOS-centric (subscription-first,
$3–15/mo norms); USD figures below are the paying-minority frame, TRY Play
tiers govern the launch decision.

## Verdict

| Item | Recommendation |
|---|---|
| Model | Freemium, full core free forever + opt-in rewarded (later) + one-time convenience IAP. No subscription, no upfront paywall, no interstitials. |
| WTP range (one-time, USD) | low **$0.99** · target **$1.49** · aspirational **$2.20** |
| Recommended one-time price | **$1.49 / ₺59.99** standard; **₺49.99** launch-intro; ₺79.99 / $1.99 = aspirational test cell only; ceiling ₺119.99 / $2.99 — do not exceed |
| Bare remove-ads-only variant | ₺39.99 / $0.99 floor test (see semantics warning below) |
| Freemium conversion estimate | **~%2 of installs** (bundled convenience); < %1 for bare remove-ads |
| Pricing confidence | **Unvalidated above $0.99** — niche demand proven only at PEG's price point and tiny volumes |

## Competitive anchors (brief-given benchmarks + local market file)

| Competitor class | Price | Read |
|---|---|---|
| PEG (paid, minimalist, 4.3★) | $0.99 one-time | Proves a paying minority exists at exactly $0.99 for a *bare* peg-solitaire. This is the paid modal/min/max in USD. |
| ORELTEK TR clone | ₺19.99 | TR full-game anchor is very low: 2× this price already needs justification, 3–4× needs a bundle story. |
| Leaders Panagola / RC4812 | Free + ads | The revealed modal price for money in this niche is **$0**. For the median user the WTP ceiling is $0 (skill's own note on free-alternative competition) — all VW numbers below describe the paying minority only. |

Local file corroboration (`memory/market_insights/nostalji-zeka-oyunlari-tr-2026-12.md`):
all direct rivals <5k downloads/month globally; TR leader 41 ratings. Demand
above $0.99 is therefore **unvalidated**, per the skill's monetization-evidence
rule, and priced accordingly (target hugs the proven anchor).

## Van Westendorp (one-time, USD, paying-minority frame)

| Threshold | $ | Derivation |
|---|---|---|
| Too cheap | 0.49 | Half the cheapest paid competitor ($0.99). In the free-leader frame the floor is $0 — acknowledged, not used, because this VW prices the IAP for payers. |
| Cheap but acceptable | 0.99 | Paid modal = competitive minimum paid price (PEG; ORELTEK's TRY 19.99 is its regional-tier equivalent). |
| Getting expensive | 1.42 | Paid modal × desire multiplier: 0.99 × 1.30 (control, low-mid) × 1.10 (secondary status ≥3 bonus) = 1.42 (skill formula). |
| Too expensive | 2.99 | Analyst pain cap ≈ 3× PEG. **Flagged override:** the skill's max×1.2 = $1.19 is degenerate here because paid max = paid modal (single US paid point). Above ~$2.99 the paying minority defects to free leaders. |

- `wtp_low` = cheap-but-acceptable = **$0.99**
- `wtp_target` = getting_expensive = $1.42 → rounded to the **$1.49** store tier
- `wtp_aspirational` = midpoint(1.42, 2.99) = **$2.20**

Desire premium discipline: desire strength is only moderate (2.6, control 4 /
status 3 — `desire_scores.json`), so the premium is low-mid (1.30×), not the
1.5× top of band. Curiosity (the tied secondary) would have earned *no* bonus;
status earns +10% legitimately because stars/share-card status is persistent
and visible.

Category sanity check (skill Step 4): no games row exists; closest analogue
utility one-time range is $2–8. Target $1.49 sits **below** that range minimum.
Read correctly, this signals free-alternative price pressure in puzzle games,
not an arithmetic error — the market will not bear utility-tool pricing.

TRY ladder (Play regional tiers, **not** FX conversions — confirm against the
Play Console pricing matrix when the SKU is created):

| Tier | TRY | USD-equiv. tier | Role |
|---|---|---|---|
| Floor test | ₺39.99 | $0.99 | Bare remove-ads-only price; also = 2× ORELTEK anchor |
| Launch intro | ₺49.99 | $1.49 (intro) | Early-bird for closed-test cohort goodwill/reviews |
| **Recommended standard** | **₺59.99** | **$1.49** | Bundled convenience IAP (see below) |
| Aspirational test cell | ₺79.99 | $1.99 | Only if closed test shows high rewarded opt-in; demotes the ₺79.99 figure floated in the earlier pivot file |
| Ceiling | ₺119.99 | $2.99 | VW too-expensive cap — do not exceed |

## Semantics warning: what "remove ads" must mean

`src/game/ads.ts` today is a demo provider with a rewarded-only policy, and
the planned real integration is **opt-in rewarded only, no interstitials**.
Under that policy, literal "remove ads" removes nothing a user is forced to
see — its standalone value and conversion are ~0. The SKU only works
redefined as a **convenience bundle**:

- Rewarded rewards granted instantly, without watching (extra hint beyond
  3/day, bonus coins/joker grant) — sells time, consistent with the policy.
- Any future non-rewarded placement is excluded by policy, so the SKU name in
  store copy should say what it *adds* ("Hızlı Ödül" / instant rewards + no ad
  waits), with "reklamsız" as the shorthand users already understand.

If the bundle is cut to bare ad-removal, price drops to the ₺39.99 / $0.99
floor and expected conversion to < %1. Do not launch the SKU before the real
rewarded SDK exists — today there is no ad load to relieve.

## Free vs gated (the actual gate design)

| Stays free forever (never gate) | Monetizable convenience (opt-in) |
|---|---|
| All 84 chapters / 7 seasons, daily scenario, daily+weekly missions, 20-tier season track, XP/achievements | Extra hint beyond 3 free/day — rewarded ad **or** 10 coins (existing sink, `src/core/hint.ts`); rewarded must not *replace* the coin path without an approval (balance, AGENTS.md rule 2) |
| 3 hints/day, undo, jokers earned/bought with coins | Bonus coin/joker grant via rewarded (opt-in) |
| **Watch Solution playback on result** — gating the teaching moment behind ads monetizes frustration, breaks the fairness brand and raises wall-churn (see `retention.md`); keep free | Instant grant of the above via the one-time IAP — this *is* the paid product |
| Streak freezes earnable in-game (7-day streak) — gating streak survival behind payment punishes the retention loop itself | — |

Rule: the IAP sells speed/convenience, never content access, never
streak survival, never the solution. That is why conversion is low but
complaint/chargeback risk stays low too.

## Conversion estimate (~%2) — skill Step 5 factors

| Factor | Signal | Direction |
|---|---|---|
| Value gating | Core value 100% free; premium = convenience only | Lowers conversion |
| Free-tier generosity | Very generous (whole game free) | Lowers — users form habits, few hit a wall |
| Pain of free | Near zero: rewarded opt-in, no interstitials by policy | Strongly lowers (this is the %1–2 ceiling maker) |
| Social proof | Share card shows the game, not the premium tier | Neutral/low |
| Trial exposure | None; instant-grant value is self-evident once a rewarded ad is watched | Neutral |

Utility-category base is 1–4%; bundled convenience + nostalgia loyalty puts
the estimate at **~%2 lifetime install-to-IAP conversion**, bare remove-ads
< %1. Top-quartile (5–10%) would require manufacturing ad pain the rewarded-only
policy explicitly forbids — do not chase it by adding interstitials.

## Models considered and rejected

- **Subscription** ($3–8/mo indie sweet spot): rejected — finite chapters, no
  recurring-content obligation, TR price sensitivity; $3/mo exceeds PEG's
  whole price in weeks. Highest complaint risk.
- **Upfront paid app** ($0.99, PEG-style): rejected for v1 — forfeits free+ads
  distribution, blocks closed-test learning (retention and rewarded opt-in are
  still unknown), TRY 19.99 anchor caps uptake. Revisit only on strong D7.
- **Consumable coin/joker packs**: deferred — economy exists, but pay-to-clear
  perception undermines solver-verified fairness; also a balance change
  needing approval. Revisit after retention is proven, never for streak items.
- **Lifetime deal as primary**: launch-intro discount only (₺49.99), never the
  standing model (skill rule); there is no annual price to anchor 3–5× maths.

B2B2C: none — solo nostalgic puzzle, no team/school/workplace signal.

## Test plan & open decisions

1. Closed test first with the demo/no-ads build: measure D1/D7, rewarded
   *intent* (tap rate on reward buttons), chapter/streak behaviour. Price
   nothing until the rewarded SDK is integrated and opt-in rate is observed.
2. Sequential pricing, not a fake-precision A/B: intro ₺49.99 → standard
   ₺59.99 ($1.49). Rival volumes (<5k/mo) make a clean multi-cell A/B
   underpowered; test the ₺79.99/$1.99 aspirational cell only if rewarded
   opt-in is high and conversion at standard is ≥ %2.
3. Decisions needing owner sign-off: final SKU bundle contents (instant-grant
   scope), whether rewarded extra hints supplement or replace the 10-coin
   path, and store-copy naming ("reklamsız" shorthand vs "hızlı ödül").
   No game-balance change is proposed as decided here (AGENTS.md rule 2).
