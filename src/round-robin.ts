import { prepare } from './setup.ts';
import type { Entry, MatchSpec, RoundRobinConfig, Structure } from './types.ts';

/**
 * Makes the structure of a round robin: every pair plays once. Rounds come from the circle
 * method over the seed order, so in each round nobody plays twice; with an odd field one player
 * rests each round (no match is made for the rest). Seeds have no meaning beyond the order.
 */
export function generateRoundRobin(config: RoundRobinConfig, entries: readonly Entry[]): Structure {
  const { ids, warnings, lengthIn } = prepare(config, entries);
  const n = ids.length;
  const matches: MatchSpec[] = [];

  let rounds = 0;
  if (n >= 2) {
    const ring: (number | null)[] = ids.map((_, i) => i + 1);
    if (n % 2 === 1) ring.push(null);
    const size = ring.length;
    rounds = size - 1;
    for (let round = 1; round <= rounds; round++) {
      let count = 0;
      for (let i = 0; i < size / 2; i++) {
        const a = ring[i] ?? null;
        const b = ring[size - 1 - i] ?? null;
        if (a === null || b === null) continue;
        count += 1;
        matches.push({
          id: `R${String(round)}M${String(count)}`,
          stage: 'main',
          round,
          slots: [
            { kind: 'seed', seed: Math.min(a, b) },
            { kind: 'seed', seed: Math.max(a, b) },
          ],
          raceTo: lengthIn(round),
        });
      }
      // Keep the first place fixed and turn the rest one step.
      const last = ring.pop() ?? null;
      ring.splice(1, 0, last);
    }
  }

  return { v: 1, format: 'round-robin', entries: ids, rounds, matches, warnings };
}
