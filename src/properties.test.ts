import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { diff } from './diff.ts';
import { resolve } from './resolve.ts';
import { generate } from './single-elimination.ts';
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
            } else {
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
