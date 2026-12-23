import { describe, expect, it } from 'vitest';
import { diff } from './diff.ts';
import { generate } from './generate.ts';
import { resolve } from './resolve.ts';
import { standings } from './standings.ts';
import type { Config, Result, SlotRef, State } from './types.ts';

const config: Config = { format: 'double-elimination', raceTo: 5 };
const noReset: Config = { format: 'double-elimination', raceTo: 5, grandFinalReset: false };
const people = (n: number): { id: string }[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${String(i + 1)}` }));
const win = (match: string, winner: string): Result => ({ match, winner });
const byId = (s: State, id: string) => s.matches.find((m) => m.id === id);
const ref = (r: SlotRef): string =>
  r.kind === 'seed'
    ? `s${String(r.seed)}`
    : r.kind === 'qualifier'
      ? `Q${String(r.rank)}`
      : `${r.kind === 'winnerOf' ? 'W' : 'L'}:${r.match}`;
const layout = (n: number): Record<string, string[]> => {
  const s = generate(config, people(n));
  return Object.fromEntries(s.matches.map((m) => [m.id, m.slots.map(ref)]));
};

describe('generate (double elimination)', () => {
  it('has no matches for 0 or 1 entrants', () => {
    expect(generate(config, people(0)).matches).toEqual([]);
    expect(generate(config, people(1)).matches).toEqual([]);
  });

  it('counts N-1 winners matches, N-2 losers matches and the grand final(s)', () => {
    for (let n = 2; n <= 33; n++) {
      for (const [c, grand] of [
        [config, 2],
        [noReset, 1],
      ] as const) {
        const s = generate(c, people(n));
        const by = (stage: string): number => s.matches.filter((m) => m.stage === stage).length;
        expect([by('main'), by('losers'), by('grand')]).toEqual([n - 1, n - 2, grand]);
      }
    }
  });

  it('lays out eight entrants like the standard bracket', () => {
    expect(layout(8)).toEqual({
      R1M1: ['s1', 's8'],
      R1M2: ['s4', 's5'],
      R1M3: ['s2', 's7'],
      R1M4: ['s3', 's6'],
      R2M1: ['W:R1M1', 'W:R1M2'],
      R2M2: ['W:R1M3', 'W:R1M4'],
      R3M1: ['W:R2M1', 'W:R2M2'],
      L1M1: ['L:R1M1', 'L:R1M2'],
      L1M2: ['L:R1M3', 'L:R1M4'],
      L2M1: ['W:L1M1', 'L:R2M2'],
      L2M2: ['W:L1M2', 'L:R2M1'],
      L3M1: ['W:L2M1', 'W:L2M2'],
      L4M1: ['W:L3M1', 'L:R3M1'],
      GF: ['W:R3M1', 'W:L4M1'],
      GF2: ['W:GF', 'L:GF'],
    });
  });

  it('gives a losers-bracket bye to a player with no opponent (five entrants)', () => {
    expect(layout(5)).toEqual({
      R1M2: ['s4', 's5'],
      R2M1: ['s1', 'W:R1M2'],
      R2M2: ['s2', 's3'],
      R3M1: ['W:R2M1', 'W:R2M2'],
      // The lone round-one loser meets a drop-in; the other drop-in has no opponent and moves on.
      L2M1: ['L:R1M2', 'L:R2M2'],
      L3M1: ['W:L2M1', 'L:R2M1'],
      L4M1: ['W:L3M1', 'L:R3M1'],
      GF: ['W:R3M1', 'W:L4M1'],
      GF2: ['W:GF', 'L:GF'],
    });
  });

  it('plays the winners final again as a grand final with two entrants', () => {
    expect(layout(2)).toEqual({
      R1M1: ['s1', 's2'],
      GF: ['W:R1M1', 'L:R1M1'],
      GF2: ['W:GF', 'L:GF'],
    });
  });

  it('uses the losers-bracket and grand-final lengths, falling back sensibly', () => {
    const s = generate(
      { ...config, raceToByRound: { 2: 7 }, raceToByLosersRound: { 2: 9 }, raceToGrandFinal: 11 },
      people(4),
    );
    expect(Object.fromEntries(s.matches.map((m) => [m.id, m.raceTo]))).toEqual({
      R1M1: 5,
      R1M2: 5,
      R2M1: 7,
      L1M1: 5,
      L2M1: 9,
      GF: 11,
      GF2: 11,
    });
    const plain = generate({ ...config, raceToByRound: { 2: 7 } }, people(4));
    expect(plain.matches.find((m) => m.id === 'GF')?.raceTo).toBe(7);
  });
});

describe('resolve and standings (double elimination)', () => {
  const four = generate(config, people(4));
  // R1: p1>p4, p2>p3. Final: p1>p2. Losers: p3>p4, then p2>p3.
  const toTheFinal: Result[] = [
    win('R1M1', 'p1'),
    win('R1M2', 'p2'),
    win('R2M1', 'p1'),
    win('L1M1', 'p3'),
    win('L2M1', 'p2'),
  ];
  const table = (s: State): [string, number | null][] =>
    standings(four, s).map((r) => [r.entrant, r.place]);

  it('drops winners-bracket losers into the losers bracket', () => {
    const s = resolve(four, toTheFinal.slice(0, 3), []);
    expect(byId(s, 'L1M1')?.slots).toEqual(['p4', 'p3']);
    expect(byId(s, 'L2M1')?.slots).toEqual([null, 'p2']);
    expect(byId(s, 'GF')?.slots).toEqual(['p1', null]);
  });

  it('ends at the first grand final when the undefeated player wins it (the reset is skipped)', () => {
    const s = resolve(four, [...toTheFinal, win('GF', 'p1')], []);
    expect(byId(s, 'GF2')).toMatchObject({ status: 'skipped', slots: [null, null] });
    expect(s.champion).toBe('p1');
    expect(table(s)).toEqual([
      ['p1', 1],
      ['p2', 2],
      ['p3', 3],
      ['p4', 4],
    ]);
  });

  it('plays the reset when the losers-bracket champion wins the grand final', () => {
    const first = resolve(four, [...toTheFinal, win('GF', 'p2')], []);
    expect(byId(first, 'GF2')).toMatchObject({ status: 'ready', slots: ['p2', 'p1'] });
    expect(first.champion).toBeNull();
    const second = resolve(four, [...toTheFinal, win('GF', 'p2'), win('GF2', 'p1')], []);
    expect(second.champion).toBe('p1');
    expect(table(second).slice(0, 2)).toEqual([
      ['p1', 1],
      ['p2', 2],
    ]);
  });

  it('has no second final when the reset is switched off', () => {
    const plain = generate(noReset, people(4));
    const s = resolve(plain, [...toTheFinal, win('GF', 'p2')], []);
    expect(s.matches.some((m) => m.id === 'GF2')).toBe(false);
    expect(s.champion).toBe('p2');
  });

  it('does not eliminate a player for a winners-bracket loss, and shares places below', () => {
    const early = resolve(four, toTheFinal.slice(0, 2), []);
    expect(table(early).every(([, place]) => place === null)).toBe(true);
    const eight = generate(config, people(8));
    const results: Result[] = [
      win('R1M1', 'p1'),
      win('R1M2', 'p4'),
      win('R1M3', 'p2'),
      win('R1M4', 'p3'),
      win('R2M1', 'p1'),
      win('R2M2', 'p2'),
      win('R3M1', 'p1'),
      win('L1M1', 'p5'),
      win('L1M2', 'p7'),
      win('L2M1', 'p5'),
      win('L2M2', 'p4'),
      win('L3M1', 'p5'),
      win('L4M1', 'p2'),
      win('GF', 'p1'),
    ];
    const s = resolve(eight, results, []);
    const place = Object.fromEntries(standings(eight, s).map((r) => [r.entrant, r.place]));
    // p2 reaches the grand final and loses it; p5 is out in L4 (3rd) and p4 in L3 (4th).
    expect(s.champion).toBe('p1');
    expect(place['p1']).toBe(1);
    expect(place['p2']).toBe(2);
    expect(place['p5']).toBe(3);
    expect(Object.values(place).sort()).toEqual([1, 2, 3, 4, 5, 5, 7, 7]);
  });

  it('chains a withdrawal through both brackets as flagged forfeits', () => {
    const s = resolve(four, [win('R1M2', 'p2')], [{ kind: 'withdraw', entrant: 'p4' }]);
    expect(byId(s, 'R1M1')).toMatchObject({ winner: 'p1', forfeit: true });
    expect(byId(s, 'L1M1')).toMatchObject({ slots: ['p4', 'p3'], winner: 'p3', forfeit: true });
    expect(s.flags.filter((f) => f.kind === 'forfeit').map((f) => f.match)).toEqual([
      'R1M1',
      'L1M1',
    ]);
  });

  it('keeps a result for a skipped second final as a fact and restores it when the first changes', () => {
    const results = [...toTheFinal, win('GF', 'p1'), win('GF2', 'p1')];
    const before = resolve(four, results, []);
    expect(byId(before, 'GF2')?.status).toBe('skipped');
    expect(before.flags).toContainEqual({ kind: 'staleResult', match: 'GF2' });
    const corrected = [...toTheFinal, win('GF', 'p2'), win('GF2', 'p1')];
    const after = resolve(four, corrected, []);
    expect(byId(after, 'GF2')).toMatchObject({ status: 'complete', winner: 'p1' });
    expect(after.champion).toBe('p1');
    const d = diff(before, after);
    expect(d.undone).toEqual(['GF']);
    expect(d.changes).toContainEqual({
      kind: 'status',
      match: 'GF2',
      before: 'skipped',
      after: 'complete',
    });
  });

  it('never marks a skipped match overdue', () => {
    const s = resolve(
      four,
      [...toTheFinal, win('GF', 'p1')],
      [{ kind: 'setDeadline', match: 'GF2', due: 1 }],
      99,
    );
    expect(byId(s, 'GF2')).toMatchObject({ due: 1, overdue: false });
  });
});
