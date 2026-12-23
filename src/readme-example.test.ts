import { describe, expect, it } from 'vitest';
import { diff, generate, resolve, standings } from './index.ts';

// The worked example in the README. If this changes, change the README to match.
describe('the README example', () => {
  it('plays a four-player single elimination, then a player withdraws', () => {
    const entries = [{ id: 'heron' }, { id: 'otter' }, { id: 'falcon' }, { id: 'badger' }];
    const structure = generate({ format: 'single-elimination', raceTo: 5 }, entries);
    expect(structure.matches.map((m) => m.id)).toEqual(['R1M1', 'R1M2', 'R2M1']);

    const results = [
      { match: 'R1M1', winner: 'heron', score: { winner: 5, loser: 2 } },
      { match: 'R1M2', winner: 'falcon', score: { winner: 5, loser: 4 } },
    ];
    const before = resolve(structure, results, []);
    const final = before.matches.find((m) => m.id === 'R2M1');
    expect(final?.status).toBe('ready');
    expect(final?.slots).toEqual(['heron', 'falcon']);

    const overrides = [{ kind: 'withdraw', entrant: 'falcon' }] as const;
    const after = resolve(structure, results, overrides);
    expect(after.champion).toBe('heron');
    expect(after.matches.find((m) => m.id === 'R2M1')).toMatchObject({
      winner: 'heron',
      forfeit: true,
    });
    expect(after.flags).toEqual([{ kind: 'forfeit', match: 'R2M1' }]);

    expect(
      standings(structure, after).map((r) =>
        [r.place, r.entrant, r.wins, r.losses, r.gameDifference].join(' '),
      ),
    ).toEqual(['1 heron 2 0 3', '2 falcon 1 1 1', '3 otter 0 1 -1', '3 badger 0 1 -3']);

    expect(diff(before, after).changes.map((c) => c.kind)).toEqual([
      'status',
      'winner',
      'champion',
    ]);
  });
});
