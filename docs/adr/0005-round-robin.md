# ADR-0005: Round robin: schedule, ranking and places

- Status: accepted
- Date: 2026-12-23

## Context
Round robin is the second format (ADR 0002). Dan's rules, recorded in `docs/spec.md`: rank by wins, then head-to-head (repeated for a three-way tie), then game difference; if players are still level they play a tiebreak match the engine can generate; anything else is the TD's call. On 2026-12-23 Dan said game difference counts all of a player's matches. The steer from ADR 0004 holds: no edge-case machinery, never block, never guess.

## Options considered
1. **A separate result type and state for round robin.** Clear, but then a consumer handles two shapes, and forfeits, flags, overrides and diff would be written twice.
2. **The same structure, result and state shapes**, with only seed references (no winner or loser references), and ranking as a separate pure function.
3. **Restart head-to-head after game difference splits a group**, versus **go through the chain once**.

## Decision
- **Option 2.** `Structure.format` widens to `'single-elimination' | 'round-robin'`; `generate` dispatches on the config's format. `resolve`, `diff` and the facts are unchanged.
- **Schedule:** the circle method over the seed order. Every pair plays once; nobody plays twice in a round; an odd field has one resting player per round and no bye match. Ids are `R{round}M{n}`, with n counting real matches in the round. Slot order in a match means nothing.
- **Ranking** (`src/rank.ts`): group by match wins. Within a group of two or more, count wins in matches among its members only and split on that; rerun the same step on each smaller group it produces. A group it cannot split (a cycle, or a match not yet played) is split by overall game difference. What is still level shares a place. The chain is run once; head-to-head is not tried again after game difference.
- **Places** are 1 plus the number of entrants ahead (1, 2, 2, 4), the same convention as single elimination. In a round robin a place is the current rank, **provisional until every match is complete**.
- **Champion:** the sole leader once every match is complete and first place is not shared; otherwise none.
- **Tiebreak play-off:** no new function. `generate` with a round-robin config over the tied entries makes it; the consumer runs it as its own tournament and the TD decides how it settles the table.
- **Forfeits** behave as in ADR 0004: a win and a loss, left out of games. A withdrawn player forfeits all unplayed matches.

## Why
One shape for results and state means the director's tools, flags and diff work for every format without extra code. Ranking by repeating head-to-head on smaller groups is the reading of "repeats for three-way ties" that needs no further rules.

## Consequences
- Not restarting after game difference, provisional places, and no double round robin are my defaults, marked to confirm in the spec. Each changes derived output only.
- Standings are recomputed from facts every time, so a corrected result reorders the table with no migration.
- A consumer that wants "decided" must check that every match is complete.
- Groups feeding a bracket (a later format) will use the same ranking, with its places as seeds.
