import { describe, expect, it } from 'vitest';
import { diff } from './diff.ts';
import { resolve } from './resolve.ts';
import { generate } from './single-elimination.ts';

const structure = generate(
  { format: 'single-elimination', raceTo: 3 },
  ['a', 'b', 'c', 'd'].map((id) => ({ id })),
);

describe('diff', () => {
  it('is empty for the same state', () => {
    const s = resolve(structure, [], []);
    expect(diff(s, s)).toEqual({ changes: [], undone: [] });
  });

  it('lists what a new result changes, and undoes nothing', () => {
    const d = diff(
      resolve(structure, [], []),
      resolve(structure, [{ match: 'R1M1', winner: 'a' }], []),
    );
    expect(d.undone).toEqual([]);
    expect(d.changes).toEqual([
      { kind: 'status', match: 'R1M1', before: 'ready', after: 'complete' },
      { kind: 'winner', match: 'R1M1', before: null, after: 'a' },
      { kind: 'slot', match: 'R2M1', slot: 0, before: null, after: 'a' },
    ]);
  });
});
