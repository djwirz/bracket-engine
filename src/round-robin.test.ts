import { describe, expect, it } from 'vitest';
import { generate } from './generate.ts';
import { resolve } from './resolve.ts';
import { standings } from './standings.ts';
import type { Config, Result, State, Structure } from './types.ts';

const config: Config = { format: 'round-robin', raceTo: 5 };
const people = (n: number): { id: string }[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${String(i + 1)}` }));

/** The result for the match between two entrants (found through the structure). */
function beat(
  structure: Structure,
  winner: string,
  loser: string,
  score?: [number, number],
): Result {
  const seed = (id: string): number => structure.entries.indexOf(id) + 1;
  const match = structure.matches.find((m) => {
    const seeds = m.slots.map((r) => (r.kind === 'seed' ? r.seed : 0));
    return seeds.includes(seed(winner)) && seeds.includes(seed(loser));
  });
  if (!match) throw new Error('no such match');
  return score
    ? { match: match.id, winner, score: { winner: score[0], loser: score[1] } }
    : { match: match.id, winner };
}

const table = (structure: Structure, state: State): [string, number | null][] =>
  standings(structure, state).map((r) => [r.entrant, r.place]);

describe('generate (round robin)', () => {
  it('plays every pair once, nobody twice in a round, for every size', () => {
    for (let n = 0; n <= 12; n++) {
      const s = generate(config, people(n));
      expect(s.format).toBe('round-robin');
      expect(s.matches).toHaveLength((n * (n - 1)) / 2);
      expect(s.rounds).toBe(n < 2 ? 0 : n % 2 === 0 ? n - 1 : n);
      const pairs = new Set<string>();
      for (let round = 1; round <= s.rounds; round++) {
        const seen = new Set<number>();
        for (const m of s.matches.filter((x) => x.round === round)) {
          const [a, b] = m.slots.map((r) => (r.kind === 'seed' ? r.seed : 0));
          expect(seen.has(a ?? 0) || seen.has(b ?? 0)).toBe(false);
          seen.add(a ?? 0).add(b ?? 0);
          pairs.add(`${String(a)}-${String(b)}`);
        }
      }
      expect(pairs.size).toBe(s.matches.length);
    }
  });

  it('numbers matches by round, rests nobody with an even field, and uses per-round lengths', () => {
    const s = generate({ ...config, raceToByRound: { 2: 7 } }, people(4));
    expect(s.matches.map((m) => m.id)).toEqual(['R1M1', 'R1M2', 'R2M1', 'R2M2', 'R3M1', 'R3M2']);
    expect(s.matches.map((m) => m.raceTo)).toEqual([5, 5, 7, 7, 5, 5]);
    expect(generate(config, people(5)).matches.filter((m) => m.round === 1)).toHaveLength(2);
  });
});

describe('round-robin standings', () => {
  const four = generate(config, people(4));

  it('ranks by wins, with a provisional table before anything is played', () => {
    expect(table(four, resolve(four, [], []))).toEqual([
      ['p1', 1],
      ['p2', 1],
      ['p3', 1],
      ['p4', 1],
    ]);
    const s = resolve(four, [beat(four, 'p3', 'p1'), beat(four, 'p3', 'p2')], []);
    expect(table(four, s)[0]).toEqual(['p3', 1]);
    expect(s.champion).toBeNull();
  });

  it('ranks a clean order, and crowns the leader once everything is played', () => {
    const results = [
      beat(four, 'p1', 'p2'),
      beat(four, 'p1', 'p3'),
      beat(four, 'p1', 'p4'),
      beat(four, 'p4', 'p2'),
      beat(four, 'p3', 'p2'),
      beat(four, 'p4', 'p3'),
    ];
    const s = resolve(four, results, []);
    expect(table(four, s)).toEqual([
      ['p1', 1],
      ['p4', 2],
      ['p3', 3],
      ['p2', 4],
    ]);
    expect(s.champion).toBe('p1');
  });

  it('splits two-way ties by head-to-head', () => {
    // Wins: p1 2 (p2, p3), p2 2 (p3, p4), p3 1 (p4), p4 1 (p1).
    const s = resolve(
      four,
      [
        beat(four, 'p1', 'p2'),
        beat(four, 'p1', 'p3'),
        beat(four, 'p4', 'p1'),
        beat(four, 'p2', 'p3'),
        beat(four, 'p2', 'p4'),
        beat(four, 'p3', 'p4'),
      ],
      [],
    );
    expect(table(four, s)).toEqual([
      ['p1', 1],
      ['p2', 2],
      ['p3', 3],
      ['p4', 4],
    ]);
  });

  it('falls to overall game difference when head-to-head cannot split a three-way cycle', () => {
    const three = generate(config, people(3));
    const s = resolve(
      three,
      [
        beat(three, 'p1', 'p2', [5, 0]),
        beat(three, 'p2', 'p3', [5, 4]),
        beat(three, 'p3', 'p1', [5, 4]),
      ],
      [],
    );
    // p1: +5 -1 = +4; p2: -5 +1 = -4; wait: p1 games 5+4 vs 0+5 => +4; p2 0+5 vs 5+4 => -4; p3 4+5 vs 5+4 => 0
    expect(table(three, s)).toEqual([
      ['p1', 1],
      ['p3', 2],
      ['p2', 3],
    ]);
    expect(s.champion).toBe('p1');
  });

  it('shares a place when still level, and then has no champion', () => {
    const three = generate(config, people(3));
    const s = resolve(
      three,
      [
        beat(three, 'p1', 'p2', [5, 3]),
        beat(three, 'p2', 'p3', [5, 3]),
        beat(three, 'p3', 'p1', [5, 3]),
      ],
      [],
    );
    expect(table(three, s)).toEqual([
      ['p1', 1],
      ['p2', 1],
      ['p3', 1],
    ]);
    expect(s.champion).toBeNull();
    const four4 = resolve(four, [], []);
    expect(standings(four, four4).every((r) => r.place === 1)).toBe(true);
  });

  it('counts a withdrawal as forfeit wins for every opponent, left out of the games', () => {
    const s = resolve(four, [], [{ kind: 'withdraw', entrant: 'p4' }]);
    expect(s.flags.filter((f) => f.kind === 'forfeit')).toHaveLength(3);
    const rows = standings(four, s);
    expect(rows.find((r) => r.entrant === 'p4')).toMatchObject({ wins: 0, losses: 3, place: 4 });
    expect(rows.find((r) => r.entrant === 'p1')).toMatchObject({ wins: 1, gamesWon: 0 });
  });

  it('crowns the sole leader only when everything is complete', () => {
    const two = generate(config, people(2));
    expect(resolve(two, [], []).champion).toBeNull();
    expect(resolve(two, [beat(two, 'p2', 'p1')], []).champion).toBe('p2');
  });
});
