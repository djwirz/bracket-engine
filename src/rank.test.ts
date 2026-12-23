import { describe, expect, it } from 'vitest';
import { rankGroups } from './rank.ts';

const zero = new Map<string, number>();

describe('rankGroups', () => {
  it('repeats head-to-head on each smaller group a tie splits into', () => {
    // Four level on wins. Head-to-head among all four gives A 2, C 2, B 1, D 1: two pairs.
    // Each pair is then ranked again on its own match only: A beat C, and B beat D.
    const decided = [
      { winner: 'A', loser: 'B' },
      { winner: 'A', loser: 'C' },
      { winner: 'C', loser: 'B' },
      { winner: 'B', loser: 'D' },
      { winner: 'C', loser: 'D' },
      { winner: 'D', loser: 'A' },
    ];
    const wins = new Map([
      ['A', 1],
      ['B', 1],
      ['C', 1],
      ['D', 1],
    ]);
    expect(rankGroups(['A', 'B', 'C', 'D'], wins, zero, decided)).toEqual([
      ['A'],
      ['C'],
      ['B'],
      ['D'],
    ]);
  });

  it('falls to game difference for a three-way cycle, and leaves what is still level level', () => {
    const cycle = [
      { winner: 'a', loser: 'b' },
      { winner: 'b', loser: 'c' },
      { winner: 'c', loser: 'a' },
    ];
    const wins = new Map([
      ['a', 1],
      ['b', 1],
      ['c', 1],
    ]);
    const diff = new Map([
      ['a', 2],
      ['b', 2],
      ['c', -4],
    ]);
    expect(rankGroups(['a', 'b', 'c'], wins, diff, cycle)).toEqual([['a', 'b'], ['c']]);
  });

  it('puts an unplayed head-to-head through to game difference', () => {
    const wins = new Map([
      ['a', 1],
      ['b', 1],
    ]);
    const diff = new Map([['b', 3]]);
    expect(rankGroups(['a', 'b'], wins, diff, [])).toEqual([['b'], ['a']]);
  });
});
