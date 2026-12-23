# ADR-0006: Double elimination: one pairing rule, a skippable second grand final

- Status: accepted
- Date: 2026-12-23

## Context
Double elimination is the third format (ADR 0002). A player is out on a second loss: a winners bracket (WB) catches wins, a losers bracket (LB) catches each WB loser, and the two champions meet in a grand final. The WB is single elimination (ADR 0004). The steer is unchanged: no edge-case machinery, the director can alter anything, options are settings. The home session relayed the grand-final reset: when the LB champion beats the undefeated WB champion both have one loss, so a second grand final is played. It is a setting, on by default, which Dan has yet to confirm.

## Options considered
1. **Hand-written layouts per bracket size.** Familiar, but each size and each bye pattern is a special case.
2. **One pairing rule** over references: adjacent references pair up; a lone reference passes through; two absent ones stay absent. The WB and LB share it, so byes anywhere need no extra code.
3. **The second grand final** as (a) a match always in the structure, played only if needed, or (b) added later by the director. (a) keeps `generate` pure and the structure fixed; (b) makes the structure depend on results.

## Decision
- **Option 2.** The WB is the single-elimination builder, extracted unchanged into `src/winners.ts`. The LB pairs the WB round-1 losers; then for each later WB round it pairs the survivors with that round's WB losers (a drop-in round, drop-ins in reverse order), and, unless that was the WB final, pairs the survivors with each other (a consolidation round). That gives N-1 WB matches, N-2 LB matches and the grand final(s), 2N-2 in all without the reset.
- **Option 3(a).** `GF` is `[winnerOf(WB final), LB champion]`; `GF2` is `[winnerOf(GF), loserOf(GF)]` and carries `playedIf: { match: 'GF', winnerInSlot: 1 }`. `resolve` gives it the new status **`skipped`** (no entrants, never overdue, counts as done) unless the LB champion won `GF`. A result recorded for a skipped match is kept as a fact, ignored, and flagged `staleResult`; correcting `GF` later restores it. With `grandFinalReset: false`, `GF2` is not generated.
- **Ids** are position-based: `R1M1` (WB, as before), `L{round}M{n}` (LB), `GF`, `GF2`. `Structure.rounds` counts WB rounds. Config adds `raceToByLosersRound`, `raceToGrandFinal` (default: the WB final's length) and `grandFinalReset`.
- **Two entrants:** the WB final, then `GF` between the same two (the loser has one loss), then `GF2` if on. No special case.
- **Places:** a player is out on an LB loss or on losing the deciding grand-final match; a WB loss does not eliminate. A place is `1 + (entrants seated) - (entrants out up to that round)`, set once every LB match up to that round is done, so eight entrants finish 1, 2, 3, 4, then 5 and 5, then 7 and 7. The champion is never counted as out, and a player the director removed from every match has no place. (This also fixes single elimination, which counted every entry rather than every seated player.)
- **Forfeits and withdrawals** work through `winnerOf` and `loserOf` unchanged: a withdrawn WB player forfeits there, drops, and forfeits again in the LB.

## Why
One rule for byes means no bye logic is written twice and every field size works. Keeping `GF2` in the structure with a condition keeps `generate` a function of config and entries only, and the derived `skipped` status is how a correction to the grand final undoes or restores the reset with no special case.

## Consequences
- Consumers must handle a fourth status, `skipped`, and treat it as finished.
- Drop-in reversal, byes by pass-through, places and the reset default are defaults pending Dan (`docs/spec.md`). All change derived output only, never stored facts.
- The layout is checked against hand-drawn brackets for 4, 5 and 8 entrants; other sizes rely on the pairing rule and the property tests (counts, references, completability), not on drawings.
- Second chance and groups feeding a bracket can reuse the pairing rule and `winnerOf`/`loserOf`.
