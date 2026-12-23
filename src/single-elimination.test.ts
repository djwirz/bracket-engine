import { describe, expect, it } from 'vitest';
import { generate } from './single-elimination.ts';
import type { Config } from './types.ts';

const config: Config = { format: 'single-elimination', raceTo: 5 };
const people = (n: number): { id: string }[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${String(i + 1)}` }));

describe('generate', () => {
  it('makes no matches for 0 or 1 entrants', () => {
    expect(generate(config, []).matches).toEqual([]);
    const one = generate(config, people(1));
    expect(one.matches).toEqual([]);
    expect(one.entries).toEqual(['p1']);
  });

  it('makes one final for 2', () => {
    const s = generate(config, people(2));
    expect(s.rounds).toBe(1);
    expect(s.matches.map((m) => m.id)).toEqual(['R1M1']);
  });

  it('makes n - 1 matches for every size, with byes making none', () => {
    for (let n = 2; n <= 33; n++) {
      expect(generate(config, people(n)).matches).toHaveLength(n - 1);
    }
  });

  it('gives the byes to the first entrants in the supplied order', () => {
    const s = generate(config, people(5));
    expect(s.matches.map((m) => m.id)).toEqual(['R1M2', 'R2M1', 'R2M2', 'R3M1']);
    expect(s.matches[0]?.slots).toEqual([
      { kind: 'seed', seed: 4 },
      { kind: 'seed', seed: 5 },
    ]);
    expect(s.matches[1]?.slots).toEqual([
      { kind: 'seed', seed: 1 },
      { kind: 'winnerOf', match: 'R1M2' },
    ]);
  });

  it('uses per-round lengths, falling back to raceTo', () => {
    const s = generate({ ...config, raceToByRound: { 3: 9 } }, people(8));
    expect(s.matches.map((m) => m.raceTo)).toEqual([5, 5, 5, 5, 5, 5, 9]);
  });

  it('adds a third-place match only when asked and with four or more entrants', () => {
    const on: Config = { ...config, thirdPlaceMatch: true, raceToByRound: { 2: 7 } };
    const s = generate(on, people(4));
    expect(s.matches.at(-1)).toEqual({
      id: 'TP',
      stage: 'third',
      round: 2,
      slots: [
        { kind: 'loserOf', match: 'R1M1' },
        { kind: 'loserOf', match: 'R1M2' },
      ],
      raceTo: 7,
    });
    expect(generate(on, people(3)).matches.some((m) => m.id === 'TP')).toBe(false);
    expect(generate(config, people(4)).matches.some((m) => m.id === 'TP')).toBe(false);
  });

  it('drops duplicate entries and bad lengths with a warning, and never throws', () => {
    const s = generate({ ...config, raceTo: 0, raceToByRound: { 1: 2.5 } }, [
      { id: 'a' },
      { id: 'a' },
      { id: 'b' },
    ]);
    expect(s.entries).toEqual(['a', 'b']);
    expect(s.warnings).toEqual([
      { kind: 'duplicateEntry', entrant: 'a' },
      { kind: 'badLength', round: null },
      { kind: 'badLength', round: 1 },
    ]);
    expect(s.matches[0]?.raceTo).toBe(1);
    const junk: unknown = null;
    expect(() => generate(junk as Config, junk as [])).not.toThrow();
  });
});
