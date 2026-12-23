import { describe, expect, it } from 'vitest';
import { resolve } from './resolve.ts';
import { generate } from './single-elimination.ts';
import { standings } from './standings.ts';
import { diff } from './diff.ts';
import type { Config, Result } from './types.ts';

const config: Config = { format: 'single-elimination', raceTo: 5, thirdPlaceMatch: true };
const people = (n: number): { id: string }[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${String(i + 1)}` }));
const four = generate(config, people(4));
const byId = (s: ReturnType<typeof resolve>, id: string) => s.matches.find((m) => m.id === id);

describe('resolve', () => {
  it('seats the seeds and waits on the rest', () => {
    const s = resolve(four, [], []);
    expect(byId(s, 'R1M1')).toMatchObject({ slots: ['p1', 'p4'], status: 'ready' });
    expect(byId(s, 'R2M1')).toMatchObject({ slots: [null, null], status: 'waiting' });
    expect(s.champion).toBeNull();
  });

  it('advances winners and sends losers to the third-place match', () => {
    const results: Result[] = [
      { match: 'R1M1', winner: 'p1', score: { winner: 5, loser: 2 } },
      { match: 'R1M2', winner: 'p3', score: { winner: 5, loser: 4 } },
    ];
    const s = resolve(four, results, []);
    expect(byId(s, 'R2M1')?.slots).toEqual(['p1', 'p3']);
    expect(byId(s, 'TP')?.slots).toEqual(['p4', 'p2']);
    const done = resolve(
      four,
      [
        ...results,
        { match: 'R2M1', winner: 'p3', score: { winner: 5, loser: 0 } },
        { match: 'TP', winner: 'p2' },
      ],
      [],
    );
    expect(done.champion).toBe('p3');
    expect(standings(four, done).map((r) => [r.entrant, r.place])).toEqual([
      ['p3', 1],
      ['p1', 2],
      ['p2', 3],
      ['p4', 4],
    ]);
  });

  it('shares third place without a third-place match', () => {
    const plain = generate({ ...config, thirdPlaceMatch: false }, people(4));
    const s = resolve(
      plain,
      [
        { match: 'R1M1', winner: 'p1' },
        { match: 'R1M2', winner: 'p2' },
        { match: 'R2M1', winner: 'p1' },
      ],
      [],
    );
    expect(standings(plain, s).map((r) => r.place)).toEqual([1, 2, 3, 3]);
  });

  it('records a withdrawal as a flagged win by forfeit, left out of the games', () => {
    const s = resolve(
      four,
      [{ match: 'R1M1', winner: 'p1', score: { winner: 5, loser: 0 }, forfeit: true }],
      [{ kind: 'withdraw', entrant: 'p3' }],
    );
    expect(byId(s, 'R1M2')).toMatchObject({ winner: 'p2', forfeit: true });
    expect(s.flags).toContainEqual({ kind: 'forfeit', match: 'R1M2' });
    const rows = standings(four, s);
    expect(rows.find((r) => r.entrant === 'p1')).toMatchObject({ wins: 1, gamesWon: 0 });
  });

  it('leaves a match with both players withdrawn for the director', () => {
    const s = resolve(
      four,
      [],
      [
        { kind: 'withdraw', entrant: 'p1' },
        { kind: 'withdraw', entrant: 'p4' },
      ],
    );
    expect(byId(s, 'R1M1')?.status).toBe('ready');
  });

  it('ignores a result whose winner is not in the match, and flags it', () => {
    const s = resolve(four, [{ match: 'R1M1', winner: 'p3' }], []);
    expect(byId(s, 'R1M1')?.status).toBe('ready');
    expect(s.flags).toEqual([{ kind: 'staleResult', match: 'R1M1' }]);
  });

  it('takes the last result for a match', () => {
    const s = resolve(
      four,
      [
        { match: 'R1M1', winner: 'p1' },
        { match: 'R1M1', winner: 'p4' },
      ],
      [],
    );
    expect(byId(s, 'R1M1')?.winner).toBe('p4');
  });

  it('lets the director replace a player, and leaves a later stale result flagged', () => {
    const results: Result[] = [
      { match: 'R1M1', winner: 'p1' },
      { match: 'R1M2', winner: 'p2' },
      { match: 'R2M1', winner: 'p1' },
    ];
    const before = resolve(four, results, []);
    const after = resolve(four, results, [
      { kind: 'setSlot', match: 'R1M1', slot: 0, entrant: 'x' },
    ]);
    expect(byId(after, 'R1M1')?.slots).toEqual(['x', 'p4']);
    expect(byId(after, 'R1M1')?.status).toBe('ready');
    expect(after.flags).toContainEqual({ kind: 'staleResult', match: 'R1M1' });
    expect(after.flags).toContainEqual({ kind: 'staleResult', match: 'R2M1' });
    const d = diff(before, after);
    expect(d.undone).toEqual(['R1M1', 'R2M1']);
    expect(d.changes).toContainEqual({ kind: 'champion', before: 'p1', after: null });
  });

  it('never puts one player in both slots', () => {
    const s = resolve(four, [], [{ kind: 'setSlot', match: 'R1M1', slot: 1, entrant: 'p1' }]);
    expect(byId(s, 'R1M1')?.slots).toEqual(['p1', null]);
    expect(s.flags).toEqual([{ kind: 'duplicateEntrant', match: 'R1M1' }]);
  });

  it('applies length and deadline overrides, and marks overdue only when now is given', () => {
    const o = [
      { kind: 'setLength', match: 'R1M1', raceTo: 9 },
      { kind: 'setDeadline', match: 'R1M1', due: 100 },
    ] as const;
    expect(byId(resolve(four, [], o), 'R1M1')).toMatchObject({
      raceTo: 9,
      due: 100,
      overdue: false,
    });
    expect(byId(resolve(four, [], o, 100), 'R1M1')?.overdue).toBe(false);
    expect(byId(resolve(four, [], o, 101), 'R1M1')?.overdue).toBe(true);
    const done = resolve(four, [{ match: 'R1M1', winner: 'p1' }], o, 101);
    expect(byId(done, 'R1M1')?.overdue).toBe(false);
  });

  it('flags unknown matches once and ignores garbage', () => {
    const junk = [null, 7, { match: 'nope', winner: 'p1' }, { match: 'nope', winner: 'p2' }, {}];
    const s = resolve(four, junk as unknown as Result[], [
      { kind: 'setLength', match: 'zzz', raceTo: 3 },
    ]);
    expect(s.flags).toEqual([
      { kind: 'unknownMatch', match: 'zzz' },
      { kind: 'unknownMatch', match: 'nope' },
    ]);
  });

  it('crowns the lone entrant of a one-person field', () => {
    expect(resolve(generate(config, people(1)), [], []).champion).toBe('p1');
  });

  it('carries on through a walkover', () => {
    const s = resolve(
      four,
      [{ match: 'R1M1', winner: 'p1' }],
      [{ kind: 'setSlot', match: 'R1M1', slot: 1, entrant: 'p1' }],
    );
    expect(byId(s, 'R1M1')).toMatchObject({ status: 'complete', winner: 'p1', loser: null });
  });
});
