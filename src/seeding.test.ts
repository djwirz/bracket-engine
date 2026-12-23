import { describe, expect, it } from 'vitest';
import { bracketOrder } from './seeding.ts';

describe('bracketOrder', () => {
  it('matches the standard layout', () => {
    expect(bracketOrder(1)).toEqual([1]);
    expect(bracketOrder(2)).toEqual([1, 2]);
    expect(bracketOrder(4)).toEqual([1, 4, 2, 3]);
    expect(bracketOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
  });

  it('pairs seed s with size + 1 - s in round one, for every size', () => {
    for (const size of [2, 4, 8, 16]) {
      const order = bracketOrder(size);
      expect([...order].sort((a, b) => a - b)).toEqual(
        Array.from({ length: size }, (_, i) => i + 1),
      );
      for (let i = 0; i < size; i += 2)
        expect((order[i] ?? 0) + (order[i + 1] ?? 0)).toBe(size + 1);
    }
  });
});
