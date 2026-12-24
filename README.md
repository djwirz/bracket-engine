# bracket-engine

[![CI](https://github.com/djwirz/bracket-engine/actions/workflows/ci.yml/badge.svg)](https://github.com/djwirz/bracket-engine/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@djwirzz/bracket-engine)](https://www.npmjs.com/package/@djwirzz/bracket-engine)
[![licence: MIT](https://img.shields.io/badge/licence-MIT-blue)](LICENSE)
[![demo](https://img.shields.io/badge/try-the%20demo-1f7a4d)](https://djwirz.github.io/bracket-engine/)

**Work out a tournament bracket from the facts (who is playing, who beat whom, who dropped out), so an organiser can fix any result and everything after it follows.**

Most bracket tools keep a bracket and update it as results come in, so a wrong score entered three rounds ago is a mess to untangle. This library does it the other way around. It stores only the facts (who is playing, who beat whom, who dropped out) and works the bracket out from those facts every time. Correct an old result and everything after it follows. The engine never throws and never rejects what it is given: anything odd comes back as a flag to look at, not an error. Property tests (fast-check) check that it never throws, gives the same answer for the same facts, and never seats a player twice; they do not prove every bracket is what a human would expect, which is why odd cases are flagged.

**[Try it in your browser](https://djwirz.github.io/bracket-engine/)**: pick a format, click a winner, take it back, and watch the bracket redraw. The players are made up.

It handles four formats: **single elimination**, **double elimination**, **round robin**, and **round robin groups feeding a bracket**. It is plain TypeScript with no dependencies and no game in it: a "game" could be a rack of pool, a frame, a set, a round of cards.

## Where it fits

It is one of four small repositories, each depending only on the ones below it, never the other way round. rack-tournaments uses this package today (pinned to an exact version) to draw its bracket. It does not use pool-match yet; that is planned for when results can be reported, shown as the dashed arrow.

```mermaid
flowchart TD
    friends["Friends playing, on their phones"]
    clock["rack-clock<br/>a pool scoreboard"]
    tournaments["rack-tournaments<br/>the tournament app"]
    match["pool-match<br/>the match contract: racks, score, who confirms"]
    engine["bracket-engine<br/>(this repo) brackets, tables, seeding"]
    friends --> clock
    friends --> tournaments
    clock --> match
    tournaments -.->|planned, not yet| match
    tournaments --> engine
```

If you are a player rather than a programmer, the [friends' guide](https://djwirz.github.io/rack-clock/guide/) is the place to start.

## A worked example

Four players, single elimination, first to 5 wins a match. Two semifinals are played; then Falcon, who won one, drops out before the final.

```ts
import { generate, resolve, standings } from '@djwirzz/bracket-engine';

const entries = [{ id: 'heron' }, { id: 'otter' }, { id: 'falcon' }, { id: 'badger' }];
const structure = generate({ format: 'single-elimination', raceTo: 5 }, entries);
// R1M1: seed 1 v seed 4    R1M2: seed 2 v seed 3    R2M1: the two winners

const results = [
  { match: 'R1M1', winner: 'heron', score: { winner: 5, loser: 2 } },
  { match: 'R1M2', winner: 'falcon', score: { winner: 5, loser: 4 } },
];
resolve(structure, results, []);
// R2M1 is "ready": heron v falcon

const state = resolve(structure, results, [{ kind: 'withdraw', entrant: 'falcon' }]);
// R2M1 is complete: heron wins by forfeit, flagged so the organiser can see it
state.champion; // 'heron'
standings(structure, state);
```

The standings, as returned:

| Place | Player | Wins | Losses | Games +/− |
|---|---|---|---|---|
| 1 | heron | 2 | 0 | +3 |
| 2 | falcon | 1 | 1 | +1 |
| 3 | otter | 0 | 1 | −1 |
| 3 | badger | 0 | 1 | −3 |

The same steps run as a test ([`src/readme-example.test.ts`](src/readme-example.test.ts)), so this page cannot drift from what the code does.

## What it does and does not do

- **Seeding and byes:** you supply the players in seed order, so you decide whether it is random or earned. A field that is not a power of two gets byes.
- **Match length** (first to N games) can differ by round.
- **Third-place match** and **grand-final reset** (a second grand final when the losers-bracket champion wins the first) are settings.
- **Round robin** ties are broken by wins, then head-to-head, then game difference; players still level share a place.
- **Groups** are dealt snake-wise, and the best of each group enter the bracket seeded by place first, then record.
- **The organiser can change anything** after the fact: replace a player in a seat, withdraw someone, change a match length or deadline.
- **Not built:** handicaps, chips, Calcutta. Second chance is next, once its rules are answered. Swiss and ladder much later.

The rules, as decided and as still defaulted, are in [docs/spec.md](docs/spec.md). [docs/decisions.md](docs/decisions.md) explains the decisions behind them and lists the questions still open.

## Install

```bash
pnpm add --save-exact @djwirzz/bracket-engine
```

Before 1.0 a minor version may change the stored shapes, so pin the exact version and update by a reviewed pull request. ESM only; no dependencies.

## For programmers

`generate(config, entries)` makes the structure, `resolve(structure, results, overrides, now)` makes the state, `standings(structure, state)` the table, and `diff(before, after)` what changed. All four are pure: no clock, no randomness, no DOM; ids and the time come in as arguments, and the same input always gives the same output. Structures, results and overrides are plain JSON with a version number (`v`).

```ts
generate({ format: 'single-elimination', raceTo: 5, raceToByRound: { 3: 7 }, thirdPlaceMatch: true }, entries);
generate({ format: 'double-elimination', raceTo: 5, grandFinalReset: true }, entries);
generate({ format: 'round-robin', raceTo: 5 }, entries);
generate({ format: 'groups-to-bracket', groups: 2, advance: 2, bracket: 'double-elimination', raceTo: 5 }, entries);
```

`contractFixtures` is a set of worked examples, one per format, for a consumer to run in its own CI. Problems are flags on the state (`forfeit`, `staleResult`, `duplicateEntrant`, `unknownMatch`) and warnings on the structure; the engine never throws.

Tests are Vitest, with fast-check property tests for the invariants: any sequence of results and overrides leaves a consistent structure, `resolve` is deterministic, no match has the same player twice, and a bracket can always be completed.

```bash
pnpm install
pnpm lint && pnpm format:check && pnpm typecheck && pnpm test && pnpm build
```

More: [decisions](docs/decisions.md) and the [ADRs](docs/adr), [how releases work](docs/release.md), [how Claude works here](CLAUDE.md). Every pull request says how AI was used, including what Claude got wrong.

## Licence

MIT.
