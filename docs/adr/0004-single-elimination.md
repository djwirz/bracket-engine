# ADR-0004: Single elimination: layout, forfeits and places

- Status: accepted
- Date: 2026-12-23

## Context
Single elimination is the first format (ADR 0002). Dan's steer: don't invent edge-case machinery; the director can alter anything, so the engine never blocks or guesses; every option is a setting chosen with the tournament type. The rules as answered are in `docs/spec.md`.

## Options considered
1. **Byes as matches** that complete themselves. Uniform, but the structure fills with matches nobody plays, and every consumer has to hide them.
2. **Byes as an absence:** a seed with no opponent in round one is named directly by a later round's slot. Fewer matches (N-1 for N entrants); a consumer sees only real matches.
3. **Results keyed by slot** (score for "slot 0") versus **keyed by entrant** (the winner and the winner's games). By slot, a director replacing a player silently re-points a score; by entrant, the old result no longer matches and is flagged.

## Decision
- **Option 2 and entrant-keyed results.** `generate` lays the bracket out in the standard order for the next power of two P, so seed s meets seed P+1-s in round one, and seeds above N are byes that go to the first entrants in the supplied order. Match ids follow bracket position (`R1M2`, `TP` for third place) and so stay stable; round 1 can have gaps in its numbering.
- **The caller orders the field.** The engine does no shuffling. A duplicate entry id is dropped (first wins) with a warning.
- **A third-place match** is a setting (`thirdPlaceMatch`, default off), only for four or more entrants, at the final's length.
- **Lengths** are per round (`raceTo`, `raceToByRound`); a length that is not a positive whole number becomes 1 with a warning. The director can set one match's length with an override.
- **Flags, not errors.** A result whose winner is not in the match is ignored and flagged `staleResult`, but kept, so undoing the change restores it. A result for an unknown match, or an override for one, is ignored and flagged `unknownMatch`. `setSlot` that would seat one player in both slots leaves the second empty and flags `duplicateEntrant`. The engine never throws on these.
- **Withdrawal:** if exactly one of two seated players has withdrawn and no result exists, the other wins by forfeit, flagged `forfeit`. If both have withdrawn, the match stays ready for the director. An explicit result always wins over the derived forfeit.
- **Forfeits** count as a match win and a loss but are left out of games and game difference.
- **Places** are set only when decided: losers of round r get `1 + N - (entrants out by round r)` once every main match up to round r is complete, so places can be shared. With a third-place match, its winner is 3rd and its loser 4th. The champion is 1st.
- **Deadlines** are an override (`setDeadline`), and a match is `overdue` when `now` (passed in) is past it. Nothing happens on an overdue match; the director is told.

## Why
Leaving byes out keeps the structure to real matches. Keying results by entrant makes a correction visible (a flag and a diff) rather than silently wrong. Flags instead of errors is the only choice consistent with "the director is never blocked".

## Consequences
- A consumer must treat `flags` and `warnings` as things to show the director, not as failures.
- The bye placement and the shared-places rule are defaults Dan has not confirmed (`docs/spec.md`); changing either later changes derived output only, never stored facts, so no migration.
- Double elimination will reuse the slot references (`winnerOf`, `loserOf`) and add a loser bracket; its ADR will record the grand-final reset.
