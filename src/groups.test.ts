import { describe, expect, it } from 'vitest';
import { generate } from './generate.ts';
import { resolve } from './resolve.ts';
import { standings } from './standings.ts';
import type { Override, Result, Structure } from './types.ts';

const people = (n: number): { id: string }[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${String(i + 1)}` }));
const groupsOf = (n: number, groups: number, advance = 2): Structure =>
  generate({ format: 'groups-to-bracket', groups, advance, raceTo: 5 }, people(n));

/** The result for the match between two entrants. */
function beat(s: Structure, winner: string, loser: string, score?: [number, number]): Result {
  const seat = (id: string): number => s.entries.indexOf(id) + 1;
  const match = s.matches.find((m) => {
    const seeds = m.slots.map((r) => (r.kind === 'seed' ? r.seed : 0));
    return m.stage === 'group' && seeds.includes(seat(winner)) && seeds.includes(seat(loser));
  });
  if (!match) throw new Error('no such match');
  return score
    ? { match: match.id, winner, score: { winner: score[0], loser: score[1] } }
    : { match: match.id, winner };
}

describe('generate (groups into a bracket)', () => {
  it('deals entrants snake-wise over the order given', () => {
    expect(groupsOf(8, 2).groups).toEqual([
      ['p1', 'p4', 'p5', 'p8'],
      ['p2', 'p3', 'p6', 'p7'],
    ]);
    expect(groupsOf(9, 3).groups).toEqual([
      ['p1', 'p6', 'p7'],
      ['p2', 'p5', 'p8'],
      ['p3', 'p4', 'p9'],
    ]);
    expect(groupsOf(10, 3).groups?.map((g) => g.length)).toEqual([3, 3, 4]);
  });

  it('plays every pair in a group once, then a bracket of the qualifiers', () => {
    const s = groupsOf(8, 2);
    const by = (stage: string): number => s.matches.filter((m) => m.stage === stage).length;
    expect([by('group'), by('main')]).toEqual([12, 3]);
    expect(s.matches[0]).toMatchObject({ id: 'G1R1M1', stage: 'group', group: 0 });
    const first = s.matches.find((m) => m.id === 'R1M1');
    expect(first?.slots).toEqual([
      { kind: 'qualifier', rank: 1 },
      { kind: 'qualifier', rank: 4 },
    ]);
    expect(s.bracket).toBe('single-elimination');
    expect(s.advance).toBe(2);
  });

  it('can feed a double-elimination bracket, passing its settings through', () => {
    const s = generate(
      {
        format: 'groups-to-bracket',
        groups: 2,
        advance: 2,
        raceTo: 5,
        raceToGroup: 3,
        bracket: 'double-elimination',
        grandFinalReset: false,
      },
      people(8),
    );
    expect(s.matches.some((m) => m.id === 'GF')).toBe(true);
    expect(s.matches.some((m) => m.id === 'GF2')).toBe(false);
    expect(s.matches.find((m) => m.stage === 'group')?.raceTo).toBe(3);
    expect(s.matches.find((m) => m.id === 'GF')?.raceTo).toBe(5);
  });

  it('warns about bad settings and carries on', () => {
    const s = generate(
      { format: 'groups-to-bracket', groups: 0, advance: 1.5, raceTo: 5 },
      people(4),
    );
    expect(s.warnings).toEqual([
      { kind: 'badSetting', key: 'groups' },
      { kind: 'badSetting', key: 'advance' },
    ]);
    expect(s.groups).toHaveLength(1);
    expect(
      generate({ format: 'groups-to-bracket', groups: 9, advance: 1, raceTo: 5 }, people(3)).groups,
    ).toHaveLength(3);
  });
});

describe('resolve and standings (groups into a bracket)', () => {
  const eight = groupsOf(8, 2);
  // Group A: p1 beats everyone 5-0 (+15). Group B: p2 beats everyone 5-4 (+3).
  // Runners-up: p4 (2 wins, +5) and p3 (2 wins, +1).
  const groupResults: Result[] = [
    beat(eight, 'p1', 'p4', [5, 0]),
    beat(eight, 'p1', 'p5', [5, 0]),
    beat(eight, 'p1', 'p8', [5, 0]),
    beat(eight, 'p4', 'p5', [5, 0]),
    beat(eight, 'p4', 'p8', [5, 0]),
    beat(eight, 'p5', 'p8', [5, 0]),
    beat(eight, 'p2', 'p3', [5, 4]),
    beat(eight, 'p2', 'p6', [5, 4]),
    beat(eight, 'p2', 'p7', [5, 4]),
    beat(eight, 'p3', 'p6', [5, 4]),
    beat(eight, 'p3', 'p7', [5, 4]),
    beat(eight, 'p6', 'p7', [5, 4]),
  ];
  const slotsOf = (s: ReturnType<typeof resolve>, id: string) =>
    s.matches.find((m) => m.id === id)?.slots;

  it('keeps the bracket empty until the last group match is done', () => {
    const almost = resolve(eight, groupResults.slice(0, -1), []);
    expect(slotsOf(almost, 'R1M1')).toEqual([null, null]);
    expect(almost.champion).toBeNull();
    const all = resolve(eight, groupResults, []);
    expect(slotsOf(all, 'R1M1')).toEqual(['p1', 'p3']);
    expect(slotsOf(all, 'R1M2')).toEqual(['p2', 'p4']);
  });

  it('seeds by place first, then wins, then game difference', () => {
    // The winners p1 (+15) and p2 (+3) are seeds 1 and 2; the runners-up p4 (+5), p3 (+1) are 3 and 4.
    const s = resolve(eight, groupResults, []);
    expect(slotsOf(s, 'R1M1')).toEqual(['p1', 'p3']);
  });

  it('puts a group winner above a runner-up with a better record', () => {
    // Seven entrants: group A is p1, p4, p5 and group B is p2, p3, p6, p7. The winner of A has
    // two wins (+2), the runner-up of B has two wins (+9): place still comes first.
    const seven = groupsOf(7, 2);
    const results = [
      beat(seven, 'p1', 'p4', [5, 4]),
      beat(seven, 'p1', 'p5', [5, 4]),
      beat(seven, 'p4', 'p5', [5, 4]),
      beat(seven, 'p2', 'p3', [5, 4]),
      beat(seven, 'p2', 'p6', [5, 4]),
      beat(seven, 'p2', 'p7', [5, 4]),
      beat(seven, 'p3', 'p6', [5, 0]),
      beat(seven, 'p3', 'p7', [5, 0]),
      beat(seven, 'p6', 'p7', [5, 4]),
    ];
    const s = resolve(seven, results, []);
    expect(s.matches.find((m) => m.id === 'R1M1')?.slots).toEqual(['p2', 'p4']);
    expect(s.matches.find((m) => m.id === 'R1M2')?.slots).toEqual(['p1', 'p3']);
  });

  it('plays the bracket to a champion and places everyone', () => {
    const s = resolve(
      eight,
      [
        ...groupResults,
        { match: 'R1M1', winner: 'p1' },
        { match: 'R1M2', winner: 'p2' },
        { match: 'R2M1', winner: 'p1' },
      ],
      [],
    );
    expect(s.champion).toBe('p1');
    const place = Object.fromEntries(standings(eight, s).map((r) => [r.entrant, r.place]));
    expect(place).toEqual({
      p1: 1,
      p2: 2,
      p3: 3,
      p4: 3,
      p5: 5,
      p6: 5,
      p7: 5,
      p8: 5,
    });
  });

  it('has no places before the groups are done', () => {
    const s = resolve(eight, groupResults.slice(0, 5), []);
    expect(standings(eight, s).every((r) => r.place === null || r.place >= 1)).toBe(true);
    expect(standings(eight, s).filter((r) => r.place !== null && r.place > 1)).toHaveLength(0);
  });

  it('forfeits a withdrawn qualifier in the bracket', () => {
    const s = resolve(eight, groupResults, [{ kind: 'withdraw', entrant: 'p3' }]);
    expect(s.matches.find((m) => m.id === 'R1M1')).toMatchObject({ winner: 'p1', forfeit: true });
  });

  it('runs into a double-elimination bracket through to a champion', () => {
    const s = generate(
      {
        format: 'groups-to-bracket',
        groups: 2,
        advance: 2,
        raceTo: 5,
        bracket: 'double-elimination',
      },
      people(8),
    );
    const groupWins = s.matches
      .filter((m) => m.stage === 'group')
      .map((m): Result => ({
        match: m.id,
        winner: s.entries[(m.slots[0].kind === 'seed' ? m.slots[0].seed : 1) - 1] ?? '',
      }));
    let results = groupWins;
    for (let i = 0; i < 40; i++) {
      const open = resolve(s, results, []).matches.find(
        (m) => m.status === 'ready' && m.slots[0] !== null,
      );
      if (!open) break;
      results = [...results, { match: open.id, winner: open.slots[0] ?? '' }];
    }
    const done = resolve(s, results, []);
    expect(done.champion).not.toBeNull();
    expect(done.matches.find((m) => m.id === 'GF2')?.status).toBe('skipped');
  });

  it('leaves a seat for the director when a tie at the cutoff cannot be broken', () => {
    const three = generate(
      { format: 'groups-to-bracket', groups: 1, advance: 2, raceTo: 5 },
      people(3),
    );
    const cycle = [
      beat(three, 'p1', 'p2', [5, 3]),
      beat(three, 'p2', 'p3', [5, 3]),
      beat(three, 'p3', 'p1', [5, 3]),
    ];
    const stuck = resolve(three, cycle, []);
    expect(stuck.matches.find((m) => m.id === 'R1M1')).toMatchObject({
      slots: [null, null],
      status: 'waiting',
    });
    const fixes: Override[] = [
      { kind: 'setSlot', match: 'R1M1', slot: 0, entrant: 'p1' },
      { kind: 'setSlot', match: 'R1M1', slot: 1, entrant: 'p2' },
    ];
    const fixed = resolve(three, [...cycle, { match: 'R1M1', winner: 'p2' }], fixes);
    expect(fixed.champion).toBe('p2');
  });

  it('crowns the group winner when only one qualifies', () => {
    const three = generate(
      { format: 'groups-to-bracket', groups: 1, advance: 1, raceTo: 5 },
      people(3),
    );
    expect(three.matches.filter((m) => m.stage !== 'group')).toEqual([]);
    const results = [beat(three, 'p2', 'p1'), beat(three, 'p2', 'p3'), beat(three, 'p1', 'p3')];
    expect(resolve(three, results.slice(0, 2), []).champion).toBeNull();
    expect(resolve(three, results, []).champion).toBe('p2');
  });

  it('sends a whole group on when it is smaller than advance', () => {
    const s = groupsOf(3, 2, 3);
    expect(s.groups).toEqual([['p1'], ['p2', 'p3']]);
    const ranks = s.matches.flatMap((m) =>
      m.slots.flatMap((r) => (r.kind === 'qualifier' ? [r.rank] : [])),
    );
    expect(new Set(ranks)).toEqual(new Set([1, 2, 3]));
  });
});
