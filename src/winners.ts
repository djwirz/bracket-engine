import { bracketOrder } from './seeding.ts';
import type { MatchId, MatchSpec, SlotRef } from './types.ts';

export interface WinnersBracket {
  readonly rounds: number;
  readonly matches: MatchSpec[];
  /** For each round, the match at each bracket position, or null where a bye means no match. */
  readonly positions: (MatchId | null)[][];
}

/**
 * The single-elimination bracket for `n` entrants in seed order. Byes make no match: a seed
 * with no opponent in round one simply appears in a later round's slot.
 */
export function buildWinners(n: number, lengthIn: (round: number) => number): WinnersBracket {
  let size = 1;
  while (size < n) size *= 2;
  const rounds = n < 2 ? 0 : Math.log2(size);
  const matches: MatchSpec[] = [];
  const positions: (MatchId | null)[][] = [];
  if (n < 2) return { rounds, matches, positions };

  let level: (SlotRef | null)[] = bracketOrder(size).map((seed) =>
    seed <= n ? { kind: 'seed', seed } : null,
  );
  for (let round = 1; round <= rounds; round++) {
    const next: (SlotRef | null)[] = [];
    const here: (MatchId | null)[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const a = level[i] ?? null;
      const b = level[i + 1] ?? null;
      if (a && b) {
        const id = `R${String(round)}M${String(i / 2 + 1)}`;
        matches.push({ id, stage: 'main', round, slots: [a, b], raceTo: lengthIn(round) });
        next.push({ kind: 'winnerOf', match: id });
        here.push(id);
      } else {
        next.push(a ?? b);
        here.push(null);
      }
    }
    positions.push(here);
    level = next;
  }
  return { rounds, matches, positions };
}
