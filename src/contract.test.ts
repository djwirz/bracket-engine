import { describe, expect, it } from 'vitest';
import * as api from './index.ts';
import { contractFixtures, diff, generate, resolve, SCHEMA_VERSION, standings } from './index.ts';

describe('the public surface', () => {
  it('exports exactly these values', () => {
    expect(Object.keys(api).sort()).toEqual([
      'SCHEMA_VERSION',
      'contractFixtures',
      'diff',
      'generate',
      'resolve',
      'standings',
    ]);
    expect(SCHEMA_VERSION).toBe(1);
  });
});

describe.each(contractFixtures)('fixture: $name', (f) => {
  const structure = generate(f.config, f.entries);
  const state = resolve(structure, f.results, f.overrides);

  it('makes a versioned structure with the expected matches', () => {
    expect(structure.v).toBe(1);
    expect(state.v).toBe(1);
    expect(structure.matches.map((m) => m.id)).toEqual(f.expected.matchIds);
  });

  it('gives the expected champion and places, with no flags', () => {
    expect(state.champion).toBe(f.expected.champion);
    expect(standings(structure, state).map((r) => `${r.entrant}:${String(r.place)}`)).toEqual(
      f.expected.places,
    );
    expect(state.flags).toEqual([]);
  });

  it('survives a trip through JSON and resolves identically', () => {
    const copy = JSON.parse(JSON.stringify({ structure, results: f.results })) as {
      structure: typeof structure;
      results: typeof f.results;
    };
    expect(copy.structure).toEqual(structure);
    expect(resolve(copy.structure, copy.results, f.overrides)).toEqual(state);
  });

  it('reports nothing changed when nothing changed, and something when a result is dropped', () => {
    expect(diff(state, resolve(structure, f.results, f.overrides))).toEqual({
      changes: [],
      undone: [],
    });
    const fewer = resolve(structure, f.results.slice(0, -1), f.overrides);
    expect(diff(state, fewer).changes.length).toBeGreaterThan(0);
  });
});

describe('garbage in', () => {
  it('never throws, whatever it is given', () => {
    const junk: unknown[] = [null, undefined, 7, 'x', [], {}, { format: 'nope' }, { format: 1 }];
    for (const config of junk) {
      for (const entries of junk) {
        const s = generate(config as never, entries as never);
        for (const results of junk) {
          for (const overrides of junk) {
            const st = resolve(s, results as never, overrides as never);
            standings(s, st);
            diff(st, st);
          }
        }
      }
    }
  });
});
