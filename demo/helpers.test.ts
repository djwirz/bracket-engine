import { describe, expect, it } from 'vitest';
import { generate, resolve } from '../src/index.ts';
import {
  caption,
  columns,
  entryId,
  nameOf,
  refLabel,
  roundTitle,
  toggleResult,
  toggleWithdraw,
} from './helpers.ts';

describe('demo helpers', () => {
  it('names entrants and says where empty seats come from', () => {
    expect(nameOf(entryId(0))).toBe('Heron');
    expect(nameOf(null)).toBe('');
    expect(refLabel({ kind: 'winnerOf', match: 'R1M2' })).toBe('Winner of R1M2');
    expect(refLabel({ kind: 'qualifier', rank: 2 })).toBe('Qualifier 2 (from the groups)');
  });

  it('titles rounds back from the final', () => {
    expect([1, 2, 3, 4].map((r) => roundTitle(r, 4))).toEqual([
      'Round 1',
      'Quarterfinals',
      'Semifinals',
      'Final',
    ]);
  });

  it('makes one column per round of a stage', () => {
    const s = generate({ format: 'double-elimination', raceTo: 3 }, [
      { id: 'p1' },
      { id: 'p2' },
      { id: 'p3' },
      { id: 'p4' },
    ]);
    expect(columns(s.matches, 'main').map((c) => c.round)).toEqual([1, 2]);
    expect(columns(s.matches, 'losers').map((c) => c.matches.length)).toEqual([1, 1]);
  });

  it('toggles a result on, over, and off', () => {
    const on = toggleResult([], 'R1M1', 'p1');
    expect(on).toEqual([{ match: 'R1M1', winner: 'p1' }]);
    expect(toggleResult(on, 'R1M1', 'p2')).toEqual([{ match: 'R1M1', winner: 'p2' }]);
    expect(toggleResult(on, 'R1M1', 'p1')).toEqual([]);
  });

  it('toggles a withdrawal', () => {
    const on = toggleWithdraw([], 'p3');
    expect(on).toEqual([{ kind: 'withdraw', entrant: 'p3' }]);
    expect(toggleWithdraw(on, 'p3')).toEqual([]);
  });

  it('describes progress in words', () => {
    const s = generate({ format: 'single-elimination', raceTo: 3 }, [{ id: 'p1' }, { id: 'p2' }]);
    const start = resolve(s, [], []);
    expect(caption(start.matches, null)).toContain('0 of 1 matches played');
    const done = resolve(s, [{ match: 'R1M1', winner: 'p2' }], []);
    expect(caption(done.matches, done.champion)).toBe('Otter wins. 1 matches played.');
    expect(caption([], null)).toContain('at least two');
  });
});
