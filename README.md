# bracket-engine

A game-agnostic tournament formats engine. Pure TypeScript, no dependencies, no DOM, no clock, no randomness. Built in the open with Claude Code.

**Status: single elimination, double elimination, round robin and round robin groups into a bracket are built; version 0.1.0 is being published by hand, then from CI** (see [docs/release.md](docs/release.md)); this line is updated once it is on npm. Part of a set of four repositories: `rack-clock` (a pool scoreboard), `pool-match` (the match contract), this engine, and `rack-tournaments` (the app). Dependencies point one way; this package depends on nothing and knows nothing about pool.

## Install

The first release, 0.1.0, is published by hand by Dan ([docs/release.md](docs/release.md)); until it shows on npm this will not resolve:

```bash
pnpm add --save-exact @djwirzz/bracket-engine
```

Before 1.0 a minor version may change the stored shapes, so pin the exact version and update by a reviewed pull request. ESM only; no dependencies.

```ts
import { generate, resolve, standings, diff } from '@djwirzz/bracket-engine';

const structure = generate({ format: 'single-elimination', raceTo: 5 }, entries);
const state = resolve(structure, results, overrides, now);
const table = standings(structure, state);
const changes = diff(before, state);
```

`contractFixtures` holds worked examples, one per format, for a consumer to run in its own CI.

## The idea
Results are facts, and the bracket is **derived**. The engine stores no bracket, so a director can correct anything, even after later matches were played, and is never blocked. The engine never throws on surprising input; every edit is accepted and problems come back as flags. Each option is a setting chosen with the tournament type; the rules as decided are in [docs/spec.md](docs/spec.md).

## Use (see [ADR 0002](docs/adr/0002-package-shape-and-derived-state.md) and [ADR 0004](docs/adr/0004-single-elimination.md))
```ts
import { generate, resolve, standings, diff } from '@djwirzz/bracket-engine';

// The caller supplies the entries in seed order; the engine never shuffles.
const structure = generate(
  { format: 'single-elimination', raceTo: 5, raceToByRound: { 3: 7 }, thirdPlaceMatch: true },
  [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }, { id: 'e' }],
);

// Facts in, state out. Results and overrides are plain data you store.
const results = [{ match: 'R1M2', winner: 'd', score: { winner: 5, loser: 3 } }];
const overrides = [{ kind: 'withdraw', entrant: 'c' }] as const;
const state = resolve(structure, results, overrides, Date.now()); // pass the time in

standings(structure, state); // wins, losses, games, places
diff(state, resolve(structure, [], overrides)); // what removing that result would undo
```
`generate` takes `{ format: 'round-robin', raceTo }` too: every pair plays once, and `standings` ranks by wins, head-to-head, then game difference (places are provisional until every match is done; [ADR 0005](docs/adr/0005-round-robin.md)).

`{ format: 'double-elimination', raceTo, grandFinalReset }` makes a winners bracket, a losers bracket and a grand final; the second grand final is in the structure but `skipped` unless the losers-bracket champion wins the first ([ADR 0006](docs/adr/0006-double-elimination.md)). A match status is `waiting`, `ready`, `complete` or `skipped`.

`{ format: 'groups-to-bracket', groups, advance, bracket }` deals the entrants snake-wise into round-robin groups and sends the best of each into a single or double elimination bracket, seeded place first and then record. Bracket seats are `qualifier` references that fill when every group match is done ([ADR 0007](docs/adr/0007-groups-into-a-bracket.md)).

A match is two entrants, a length (race to N: first to N games, set per round) and a status. Overrides: `setSlot`, `withdraw`, `setLength`, `setDeadline`.

## Formats, in order
Single elimination (done: byes, the caller supplies the order), round robin (done: tiebreaks wins, head-to-head, game difference; head-to-head repeats for three-way ties; a play-off is another `generate`), double elimination (done: losers-bracket byes by pass-through, the reset a setting), round robin groups into a bracket (done: snake groups, seeded place first, then record), second chance. Swiss and ladder much later. No handicaps, chips or Calcutta.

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
