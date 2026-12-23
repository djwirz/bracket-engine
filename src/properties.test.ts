import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { diff } from './diff.ts';
import { resolve } from './resolve.ts';
import { generate } from './generate.ts';
import { standings } from './standings.ts';
import type { Config, Override, Result, State, Structure } from './types.ts';

const config = (raceTo: number, thirdPlaceMatch: boolean): Config => ({
  format: 'single-elimination',
  raceTo,
  thirdPlaceMatch,
});

const field = fc.record({
  n: fc.integer({ min: 0, max: 33 }),
  raceTo: fc.integer({ min: 1, max: 9 }),
  third: fc.boolean(),
});

const people = (n: number): { id: string }[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${String(i + 1)}` }));

/** Ids the facts may name: real matches and entrants, plus ones that do not exist. */
const matchId = (s: Structure) =>
  fc.oneof(
    fc.constantFrom(...(s.matches.length ? s.matches.map((m) => m.id) : ['none'])),
    fc.constantFrom('nope', ''),
  );
const entrantId = (s: Structure) =>
  fc.oneof(
    fc.constantFrom(...(s.entries.length ? s.entries : ['none'])),
    fc.constantFrom('stranger', ''),
  );

const facts = (s: Structure) => {
  const result: fc.Arbitrary<Result> = fc.record(
    {
      match: matchId(s),
      winner: entrantId(s),
      score: fc.record({
        winner: fc.integer({ min: 0, max: 9 }),
        loser: fc.integer({ min: 0, max: 9 }),
      }),
      forfeit: fc.boolean(),
    },
    { requiredKeys: ['match', 'winner'] },
  );
  const override: fc.Arbitrary<Override> = fc.oneof(
    fc.record({
      kind: fc.constant('setSlot' as const),
      match: matchId(s),
      slot: fc.constantFrom(0 as const, 1 as const),
      entrant: entrantId(s),
    }),
    fc.record({ kind: fc.constant('withdraw' as const), entrant: entrantId(s) }),
    fc.record({
      kind: fc.constant('setLength' as const),
      match: matchId(s),
      raceTo: fc.integer({ min: -2, max: 12 }),
    }),
    fc.record({
      kind: fc.constant('setDeadline' as const),
      match: matchId(s),
      due: fc.integer({ min: 0, max: 1000 }),
    }),
  );
  return fc.record({
    results: fc.array(result, { maxLength: 40 }),
    overrides: fc.array(override, { maxLength: 20 }),
    now: fc.option(fc.integer({ min: 0, max: 1000 }), { nil: undefined }),
  });
};

const scenario = field.chain((f) => {
  const structure = generate(config(f.raceTo, f.third), people(f.n));
  return facts(structure).map((x) => ({ structure, ...x }));
});

const entrantsOf = (s: State, i: number): (string | null)[] => (s.matches[i]?.slots ?? []).slice();

describe('properties', () => {
  it('generates a consistent structure for any field', async () => {
    await fc.assert(
      fc.property(field, ({ n, raceTo, third }) => {
        const s = generate(config(raceTo, third), people(n));
        const main = s.matches.filter((m) => m.stage === 'main');
        expect(main).toHaveLength(Math.max(0, n - 1));
        expect(s.matches.length - main.length).toBe(third && n >= 4 ? 1 : 0);

        const earlier = new Set<string>();
        const feeds = new Map<string, number>();
        const seeds: number[] = [];
        for (const m of s.matches) {
          expect(earlier.has(m.id)).toBe(false);
          for (const ref of m.slots) {
            if (ref.kind === 'seed') {
              seeds.push(ref.seed);
              expect(ref.seed).toBeGreaterThanOrEqual(1);
              expect(ref.seed).toBeLessThanOrEqual(n);
            } else if (ref.kind !== 'qualifier') {
              expect(earlier.has(ref.match)).toBe(true);
              const key = `${ref.kind}:${ref.match}`;
              feeds.set(key, (feeds.get(key) ?? 0) + 1);
            }
          }
          earlier.add(m.id);
        }
        for (const count of feeds.values()) expect(count).toBe(1);
        // Every seed enters the bracket exactly once (a bye'd seed enters in a later round).
        expect(seeds.sort((a, b) => a - b)).toEqual(
          Array.from({ length: n < 2 ? 0 : n }, (_, i) => i + 1),
        );
        expect(new Set(seeds).size).toBe(seeds.length);
        // Winners of main matches feed one match each, except the final.
        expect([...feeds.keys()].filter((k) => k.startsWith('winnerOf')).length).toBe(
          Math.max(0, n - 2),
        );
      }),
    );
  });

  it('never throws, whatever the facts', async () => {
    await fc.assert(
      fc.property(scenario, ({ structure, results, overrides, now }) => {
        const state = resolve(structure, results, overrides, now);
        standings(structure, state);
        diff(resolve(structure, [], []), state);
        const junk: unknown = [null, 1, 'x', { kind: 'setSlot' }, { match: 5 }];
        resolve(structure, junk as Result[], junk as Override[], NaN);
      }),
    );
  });

  it('is deterministic, also through a JSON round trip', async () => {
    await fc.assert(
      fc.property(scenario, ({ structure, results, overrides, now }) => {
        const a = resolve(structure, results, overrides, now);
        expect(resolve(structure, results, overrides, now)).toEqual(a);
        const copy = JSON.parse(JSON.stringify({ structure, results, overrides })) as {
          structure: Structure;
          results: Result[];
          overrides: Override[];
        };
        expect(resolve(copy.structure, copy.results, copy.overrides, now)).toEqual(a);
        expect(standings(copy.structure, a)).toEqual(standings(structure, a));
      }),
    );
  });

  it('never seats one player twice in a match', async () => {
    await fc.assert(
      fc.property(scenario, ({ structure, results, overrides, now }) => {
        const state = resolve(structure, results, overrides, now);
        state.matches.forEach((m, i) => {
          const [a, b] = entrantsOf(state, i);
          if (a !== null) expect(a).not.toBe(b);
          expect(m.winner === null || m.winner === a || m.winner === b).toBe(true);
          expect(m.loser === null || m.loser !== m.winner).toBe(true);
        });
      }),
    );
  });

  it('can always be completed, whatever came before', async () => {
    await fc.assert(
      fc.property(scenario, ({ structure, results, overrides }) => {
        let all = results;
        for (let pass = 0; pass < structure.matches.length + 1; pass++) {
          const state = resolve(structure, all, overrides);
          const open = state.matches.find(
            (m) => m.status !== 'complete' && m.slots.some((e) => e !== null),
          );
          if (!open) break;
          all = [...all, { match: open.id, winner: open.slots.find((e) => e !== null) ?? '' }];
        }
        const done = resolve(structure, all, overrides);
        if (structure.entries.length >= 1) expect(done.champion).not.toBeNull();
        else expect(done.champion).toBeNull();
      }),
    );
  });

  it('diffs a state with itself to nothing, and agrees with a comparison', async () => {
    await fc.assert(
      fc.property(
        scenario,
        fc.integer({ min: 0, max: 39 }),
        ({ structure, results, overrides }, cut) => {
          const before = resolve(structure, results.slice(0, cut), overrides);
          const after = resolve(structure, results, overrides);
          expect(diff(after, after)).toEqual({ changes: [], undone: [] });
          const d = diff(before, after);
          const same = JSON.stringify(before.matches) === JSON.stringify(after.matches);
          if (same) expect(d.changes.filter((c) => c.kind !== 'champion')).toEqual([]);
          for (const id of d.undone) {
            expect(before.matches.find((m) => m.id === id)?.status).toBe('complete');
          }
          expect(d.changes.some((c) => c.kind === 'champion')).toBe(
            before.champion !== after.champion,
          );
        },
      ),
    );
  });
});

const rrField = fc.record({
  n: fc.integer({ min: 0, max: 12 }),
  raceTo: fc.integer({ min: 1, max: 9 }),
});
const rrConfig = (raceTo: number): Config => ({ format: 'round-robin', raceTo });
const rrScenario = rrField.chain((f) => {
  const structure = generate(rrConfig(f.raceTo), people(f.n));
  return facts(structure).map((x) => ({ structure, ...x }));
});

describe('round robin properties', () => {
  it('plays every pair exactly once, nobody twice in a round', async () => {
    await fc.assert(
      fc.property(rrField, ({ n, raceTo }) => {
        const s = generate(rrConfig(raceTo), people(n));
        expect(s.matches).toHaveLength((n * (n - 1)) / 2);
        const pairs = new Set<string>();
        for (const round of new Set(s.matches.map((m) => m.round))) {
          const seats: number[] = [];
          for (const m of s.matches.filter((x) => x.round === round)) {
            for (const ref of m.slots) if (ref.kind === 'seed') seats.push(ref.seed);
          }
          expect(new Set(seats).size).toBe(seats.length);
        }
        for (const m of s.matches) {
          const [a, b] = m.slots.map((r) => (r.kind === 'seed' ? r.seed : 0)).sort((x, y) => x - y);
          pairs.add(`${String(a)}-${String(b)}`);
        }
        expect(pairs.size).toBe(s.matches.length);
      }),
    );
  });

  it('never throws, is deterministic, and keeps places consistent', async () => {
    await fc.assert(
      fc.property(rrScenario, ({ structure, results, overrides, now }) => {
        const state = resolve(structure, results, overrides, now);
        expect(resolve(structure, results, overrides, now)).toEqual(state);
        const rows = standings(structure, state);
        // A place is one more than the number of rows strictly ahead.
        for (const row of rows) {
          expect(row.place).toBe(1 + rows.filter((r) => (r.place ?? 0) < (row.place ?? 0)).length);
        }
        expect(rows.map((r) => r.place)).toEqual(
          [...rows.map((r) => r.place)].sort((a, b) => (a ?? 0) - (b ?? 0)),
        );
        // Every win has at most one loss to go with it (walkovers have none).
        expect(rows.reduce((t, r) => t + r.wins, 0)).toBeGreaterThanOrEqual(
          rows.reduce((t, r) => t + r.losses, 0),
        );
        state.matches.forEach((m) => {
          if (m.slots[0] !== null) expect(m.slots[0]).not.toBe(m.slots[1]);
        });
      }),
    );
  });

  it('ranks the same whatever order the matches come in', async () => {
    await fc.assert(
      fc.property(rrScenario, ({ structure, results, overrides }) => {
        const state = resolve(structure, results, overrides);
        const reversed: State = { ...state, matches: [...state.matches].reverse() };
        const places = (s: State): Record<string, number | null> =>
          Object.fromEntries(standings(structure, s).map((r) => [r.entrant, r.place]));
        expect(places(reversed)).toEqual(places(state));
      }),
    );
  });

  it('can always be completed, and has a champion only with a sole leader', async () => {
    await fc.assert(
      fc.property(rrScenario, ({ structure, results, overrides }) => {
        let all = results;
        for (let pass = 0; pass <= structure.matches.length; pass++) {
          const open = resolve(structure, all, overrides).matches.find(
            (m) => m.status !== 'complete' && m.slots.some((e) => e !== null),
          );
          if (!open) break;
          all = [...all, { match: open.id, winner: open.slots.find((e) => e !== null) ?? '' }];
        }
        const done = resolve(structure, all, overrides);
        const rows = standings(structure, done);
        if (done.champion !== null) {
          expect(rows.filter((r) => r.place === 1)).toHaveLength(1);
          expect(rows[0]?.entrant).toBe(done.champion);
        }
        if (structure.entries.length >= 2 && done.matches.every((m) => m.status === 'complete')) {
          expect(done.champion === null).toBe(rows.filter((r) => r.place === 1).length > 1);
        }
      }),
    );
  });
});

const deField = fc.record({
  n: fc.integer({ min: 0, max: 17 }),
  raceTo: fc.integer({ min: 1, max: 9 }),
  reset: fc.boolean(),
});
const deConfig = (raceTo: number, reset: boolean): Config => ({
  format: 'double-elimination',
  raceTo,
  grandFinalReset: reset,
});
const deScenario = deField.chain((f) => {
  const structure = generate(deConfig(f.raceTo, f.reset), people(f.n));
  return facts(structure).map((x) => ({ structure, ...x }));
});

describe('double elimination properties', () => {
  it('generates a consistent structure for any field', async () => {
    await fc.assert(
      fc.property(deField, ({ n, raceTo, reset }) => {
        const s = generate(deConfig(raceTo, reset), people(n));
        const earlier = new Set<string>();
        const used = new Map<string, number>();
        const seeds: number[] = [];
        for (const m of s.matches) {
          for (const r of m.slots) {
            if (r.kind === 'seed') seeds.push(r.seed);
            else if (r.kind !== 'qualifier') {
              expect(earlier.has(r.match)).toBe(true);
              const key = `${r.kind}:${r.match}`;
              used.set(key, (used.get(key) ?? 0) + 1);
            }
          }
          earlier.add(m.id);
        }
        // Each outcome of a match feeds at most one slot, and every winners-bracket loss goes on.
        for (const count of used.values()) expect(count).toBe(1);
        for (const m of s.matches.filter((x) => x.stage === 'main'))
          expect(used.get(`loserOf:${m.id}`)).toBe(1);
        expect(seeds.sort((a, b) => a - b)).toEqual(
          Array.from({ length: n < 2 ? 0 : n }, (_, i) => i + 1),
        );
        const count = (stage: string): number => s.matches.filter((m) => m.stage === stage).length;
        if (n >= 2)
          expect([count('main'), count('losers'), count('grand')]).toEqual([
            n - 1,
            n - 2,
            reset ? 2 : 1,
          ]);
      }),
    );
  });

  it('never throws, is deterministic, and never seats a player twice', async () => {
    await fc.assert(
      fc.property(deScenario, ({ structure, results, overrides, now }) => {
        const state = resolve(structure, results, overrides, now);
        standings(structure, state);
        diff(resolve(structure, [], []), state);
        expect(resolve(structure, results, overrides, now)).toEqual(state);
        const copy = JSON.parse(JSON.stringify({ structure, results, overrides })) as {
          structure: Structure;
          results: Result[];
          overrides: Override[];
        };
        expect(resolve(copy.structure, copy.results, copy.overrides, now)).toEqual(state);
        for (const m of state.matches) {
          if (m.slots[0] !== null) expect(m.slots[0]).not.toBe(m.slots[1]);
          if (m.status === 'skipped') {
            expect(m.slots).toEqual([null, null]);
            expect(m.winner).toBeNull();
            expect(m.overdue).toBe(false);
          }
        }
      }),
    );
  });

  it('can always be completed to a champion, with an ordered table once everything is done', async () => {
    await fc.assert(
      fc.property(deScenario, ({ structure, results, overrides }) => {
        let all = results;
        for (let pass = 0; pass <= structure.matches.length; pass++) {
          const open = resolve(structure, all, overrides).matches.find(
            (m) =>
              (m.status === 'waiting' || m.status === 'ready') && m.slots.some((e) => e !== null),
          );
          if (!open) break;
          all = [...all, { match: open.id, winner: open.slots.find((e) => e !== null) ?? '' }];
        }
        const done = resolve(structure, all, overrides);
        if (structure.entries.length >= 1) expect(done.champion).not.toBeNull();
        else expect(done.champion).toBeNull();
        const rows = standings(structure, done);
        if (done.matches.every((m) => m.status === 'complete' || m.status === 'skipped')) {
          // A player the director took out of every match has no place; the table is in order.
          const seated = new Set(done.matches.flatMap((m) => m.slots));
          for (const row of rows) {
            if (!seated.has(row.entrant) && row.entrant !== done.champion) {
              expect(row.place).toBeNull();
            }
          }
          const order = rows.flatMap((r) => (r.place === null ? [] : [r.place]));
          expect(order).toEqual([...order].sort((a, b) => a - b));
          if (done.champion !== null)
            expect(rows.find((r) => r.place === 1)?.entrant).toBe(done.champion);
        }
      }),
    );
  });
});

const groupsField = fc.record({
  n: fc.integer({ min: 0, max: 20 }),
  groups: fc.integer({ min: 1, max: 5 }),
  advance: fc.integer({ min: 1, max: 3 }),
  double: fc.boolean(),
});
const groupsConfig = (f: { groups: number; advance: number; double: boolean }): Config => ({
  format: 'groups-to-bracket',
  groups: f.groups,
  advance: f.advance,
  raceTo: 3,
  bracket: f.double ? 'double-elimination' : 'single-elimination',
});
const groupsScenario = groupsField.chain((f) => {
  const structure = generate(groupsConfig(f), people(f.n));
  return facts(structure).map((x) => ({ structure, ...x }));
});

describe('groups into a bracket properties', () => {
  it('deals every entrant into one group, evenly, and every pair plays once', async () => {
    await fc.assert(
      fc.property(groupsField, (f) => {
        const s = generate(groupsConfig(f), people(f.n));
        const groups = s.groups ?? [];
        expect(groups.flat().sort()).toEqual(s.entries.slice().sort());
        const sizes = groups.map((g) => g.length);
        expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
        const inGroups = s.matches.filter((m) => m.stage === 'group');
        expect(inGroups).toHaveLength(sizes.reduce((t, k) => t + (k * (k - 1)) / 2, 0));
        const pairs = inGroups.map((m) =>
          m.slots
            .map((r) => (r.kind === 'seed' ? r.seed : 0))
            .sort((a, b) => a - b)
            .join('-'),
        );
        expect(new Set(pairs).size).toBe(pairs.length);
        // Qualifier ranks run 1..Q, each used once.
        const total = sizes.reduce((t, k) => t + Math.min(f.advance, k), 0);
        const ranks = s.matches
          .flatMap((m) => m.slots.flatMap((r) => (r.kind === 'qualifier' ? [r.rank] : [])))
          .sort((a, b) => a - b);
        expect(ranks).toEqual(Array.from({ length: total < 2 ? 0 : total }, (_, i) => i + 1));
      }),
    );
  });

  it('never throws, is deterministic, and never seats a player twice', async () => {
    await fc.assert(
      fc.property(groupsScenario, ({ structure, results, overrides, now }) => {
        const state = resolve(structure, results, overrides, now);
        standings(structure, state);
        diff(resolve(structure, [], []), state);
        expect(resolve(structure, results, overrides, now)).toEqual(state);
        const copy = JSON.parse(JSON.stringify({ structure, results, overrides })) as {
          structure: Structure;
          results: Result[];
          overrides: Override[];
        };
        expect(resolve(copy.structure, copy.results, copy.overrides, now)).toEqual(state);
        for (const m of state.matches) {
          if (m.slots[0] !== null) expect(m.slots[0]).not.toBe(m.slots[1]);
        }
      }),
    );
  });

  it('can always be completed to a champion unless a seat is left empty, with an ordered table', async () => {
    await fc.assert(
      fc.property(groupsScenario, ({ structure, results, overrides }) => {
        let all = results;
        for (let pass = 0; pass <= structure.matches.length; pass++) {
          const open = resolve(structure, all, overrides).matches.find(
            (m) =>
              (m.status === 'waiting' || m.status === 'ready') && m.slots.some((e) => e !== null),
          );
          if (!open) break;
          all = [...all, { match: open.id, winner: open.slots.find((e) => e !== null) ?? '' }];
        }
        const done = resolve(structure, all, overrides);
        const emptySeat = done.matches.some(
          (m) => m.status === 'waiting' && m.slots.every((e) => e === null),
        );
        // With no bracket (one qualifier) a group winner tie is the director's to settle.
        const hasBracket = structure.matches.some((m) => m.stage !== 'group');
        if (structure.entries.length >= 1 && !emptySeat && hasBracket)
          expect(done.champion).not.toBeNull();
        const order = standings(structure, done).flatMap((r) =>
          r.place === null ? [] : [r.place],
        );
        expect(order).toEqual([...order].sort((a, b) => a - b));
      }),
    );
  });
});
