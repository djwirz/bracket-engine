# ADR-0007: Round robin groups into a bracket

- Status: accepted
- Date: 2026-12-23

## Context
The fourth format: the field plays round-robin groups, and the best of each group go into a bracket. It combines ADR 0005 (round robin) with ADR 0004 or 0006 (the brackets). Dan decided on 2026-12-23: entrants are dealt into groups snake-wise over the supplied order, and advancers are seeded place first, then record. The steer is unchanged: no edge-case machinery, the director can alter anything, options are settings, the caller supplies the order.

## Options considered
1. **Two tournaments the consumer chains**: run a round robin, then call `generate` for the bracket with the ordered qualifiers. Simple, but the app must do the joining, and the bracket cannot appear (or be corrected) in the same state as the groups.
2. **One structure** where bracket seats are references to "the rank-th qualifier", resolved from the group results like any other slot, so a corrected group result moves the bracket by itself.
3. **Group assignment given by the caller** instead of dealt by the engine.

## Decision
- **Option 2.** `generate` deals the entrants snake-wise, builds each group with the round-robin schedule, and builds the bracket by calling the existing single or double generator over placeholder seats, rewriting each seed reference to a new slot reference `{ kind: 'qualifier', rank }`. Bracket ids and stages are unchanged; group matches are stage `group` with ids `G{g}R{round}M{n}` and a `group` index. `Structure` gains optional `groups`, `advance` and `bracket`; `rounds` is the bracket's.
- **Qualifiers** (`qualifiersOf`): once every group match is done, each group's table is ranked as in ADR 0005 and the entrant in each place up to `advance` qualifies if that place is unshared. All qualifiers are then ordered by place, wins, game difference, then group order. A shared or missing place leaves that seat `null` for the director (a `setSlot` override, or a tiebreak match). Until the groups are done, no seat is filled.
- **Champion** comes from the bracket as for the chosen format; with fewer than two qualifiers it is the lone resolved qualifier.
- **Places:** qualifiers take the bracket's places; everyone out in the groups shares the place just below the qualifiers once the groups are done. Records count all matches.
- **Settings:** `groups`, `advance`, `bracket`, `raceToGroup`, and the bracket's own (`raceToByRound`, `raceToByLosersRound`, `raceToGrandFinal`, `thirdPlaceMatch`, `grandFinalReset`) pass through. `groups` or `advance` that is not a positive whole number becomes 1 with a `badSetting` warning; more groups than entrants is capped.
- **Shared code:** the circle-method schedule, the tally and the round-robin table are extracted so groups, round robin and the brackets use the same functions.

## Why
Seeds in the bracket depend on every group, so they cannot be named at generation time; a reference resolved at run time keeps `generate` a function of config and entries and keeps the director's corrections flowing through to the bracket like any other result.

## Consequences
- Consumers must expect empty bracket seats until the groups finish, and a possible empty seat afterwards if a tie could not be broken. Showing these is the app's job.
- Not avoiding same-group rematches in round one, the group-order fallback across groups, the wait for the last group, and the shared place below the qualifiers are defaults pending Dan (`docs/spec.md`). Each changes derived output only.
- The `qualifier` reference and the `group` stage are new shapes; stored data is unaffected because nothing derived is stored.
- A group-stage tiebreak play-off is `generate` over the tied entrants, as in ADR 0005, and its result is folded in by the director.
