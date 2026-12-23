# bracket-engine

A game-agnostic tournament formats engine. Pure TypeScript, no dependencies, no DOM, no clock, no randomness. Built in the open with Claude Code.

**Status: scaffold only.** Nothing is released and no format exists yet; `src/index.ts` is a placeholder. Single elimination is next. Part of a set of four repositories: `rack-clock` (a pool scoreboard), `pool-match` (the match contract), this engine, and `rack-tournaments` (the app). Dependencies point one way; this package depends on nothing and knows nothing about pool.

## The idea
Results are facts, and the bracket is **derived**. The engine stores no bracket, so a director can correct anything, even after later matches were played, and is never blocked. The engine never throws on surprising input; every edit is accepted and problems come back as flags.

## Planned shape (not final; see [ADR 0002](docs/adr/0002-package-shape-and-derived-state.md))
```ts
generate(config, entries)               // structure: matches whose slots are a seed, the winner of, or the loser of a match
resolve(structure, results, overrides)  // state: who is in each slot, status, overdue
standings(...)                          // the table, for formats that have one
diff(before, after)                     // what a correction would change, before it is saved
```
A match is two entrants, a length (race to N: first to N games, set per round) and a status. Seeds, ids and the time are arguments.

## Formats, in order
Single elimination (byes, random or manual seeding), round robin (tiebreaks: wins, head-to-head, game difference; head-to-head repeats for three-way ties), double elimination, round robin groups into a bracket, second chance. Swiss and ladder much later. No handicaps, chips or Calcutta.

## Develop
Node 22 and pnpm.
```
pnpm install
pnpm lint && pnpm format:check && pnpm typecheck && pnpm test && pnpm build
```
Tests are Vitest, with fast-check property tests for the invariants (any sequence of results and overrides stays consistent; `resolve` is deterministic; no match has the same entrant twice; the structure is always completable).

## More
- Decisions: [docs/adr](docs/adr). Releases: [docs/release.md](docs/release.md). How Claude works here: [CLAUDE.md](CLAUDE.md).
- Every pull request says how AI was used, including what Claude got wrong.

MIT licence.
