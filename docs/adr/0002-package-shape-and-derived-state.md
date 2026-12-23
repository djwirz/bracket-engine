# ADR-0002: A pure, dependency-free package that derives the bracket from facts

- Status: accepted
- Date: 2026-12-23

## Context
Dan's friend-group tournaments are asynchronous and played on the clock (rack-clock ADR 0010). Players report late, report wrong, withdraw, or never report; the director must be able to fix anything, at any time, including after later matches were played, and must never be blocked. The tournament app (`rack-tournaments`) runs the same rules on a phone and on a server, so the rules need to run identically in both. The clock must never import a bracket, and this package must know nothing about pool, so it can serve any game.

## Options considered
1. **Store the bracket and mutate it** (advance a winner into the next match when a result arrives). Simple to read; a correction made after later matches were played needs undo logic and special cases, and the stored bracket can drift from the results.
2. **Event sourcing**: store every action and replay it. Auditable; but a director's fix is then an event that must make sense in order, which is the special-casing again.
3. **Store only facts; derive the rest** with pure functions. Corrections are just changed or added facts; there is no stored bracket to repair.

## Decision
Option 3, in one package, `@djwirzz/bracket-engine`:
- **Pure TypeScript, ESM, no dependencies, no DOM, no clock, no randomness.** Seeds, ids and "now" are arguments. Lint enforces it (no imports of packages, no `Date`, no `Math.random` in `src/`).
- **Game-agnostic vocabulary.** An *entrant* plays a *match* against another; a match has a *length* (race to N: first to N *games*) and a *status*. No pool words.
- **Facts are stored; everything else is derived.** The facts are: the tournament config, the entries, the results, and the director's overrides. Plain, JSON-serialisable data with a schema version (`v: 1`).
- **The functions:**
  - `generate(config, entries)` gives the *structure*: matches whose slots refer to a seed, the winner of a match, or the loser of a match. No players are placed by results here.
  - `resolve(structure, results, overrides, now)` gives the *state*: who is in each slot, each match's status, and what is overdue.
  - `standings(...)` gives the table for formats that have one.
  - `diff(before, after)` says what a correction would change, so the director can see what saving it would undo.
- **Total functions.** Surprising input (a result for a match that doesn't exist, a winner who isn't in the match, a duplicate, an override that contradicts a result) never throws. It becomes a flagged, still-completable state. Every edit is accepted.
- **Deterministic.** The same inputs always give the same output.
- **Properties the tests hold it to** (fast-check): any sequence of results and overrides yields a consistent structure; `resolve` is deterministic; no match has the same entrant twice; the structure is always completable.
- **Formats arrive one per pull request,** in this order: single elimination, round robin, double elimination, round robin groups into a bracket, second chance. Swiss and ladder much later; no handicaps, chips or Calcutta.
- **Rules are not decided here.** Tiebreak orders beyond Dan's stated ones, bye handling, seeding details and the grand-final reset are Dan's to answer, and each is recorded where its format lands.

## Why
Making the bracket a function of the facts removes the class of bug where a stored bracket disagrees with the results, and makes "fix anything" the default rather than a feature. Sharing the same code on client and server means they cannot disagree. At under about 30 entrants, recomputing everything on every change costs nothing noticeable.

## Consequences
- No derived state is stored, so changing a rule never needs a data migration, only a new engine version. A stored shape change bumps `v`.
- A consumer must pass `now` and seeds in; it cannot ask the engine for them.
- Because every edit is accepted, the engine reports problems as flags on the state rather than rejecting input; the app decides how to show them.
- Before 1.0, consumers pin exact versions; consumer-driven contract tests live here and run against each release.
- The recomputation cost is fine at this scale and should be re-measured if a format ever needs hundreds of entrants.
