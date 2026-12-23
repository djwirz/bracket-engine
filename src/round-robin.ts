import { prepare } from './setup.ts';
import type { Entry, MatchSpec, RoundRobinConfig, Structure } from './types.ts';

/**
 * The circle-method schedule for `n` players numbered 1..n: for each round, the pairs that play
 * (the lower number first). With an odd `n` one player rests each round.
 */
export function roundRobinSchedule(n: number): [number, number][][] {
  if (n < 2) return [];
  const ring: (number | null)[] = Array.from({ length: n }, (_, i) => i + 1);
  if (n % 2 === 1) ring.push(null);
  const size = ring.length;
  const rounds: [number, number][][] = [];
  for (let round = 1; round < size; round++) {
    const pairs: [number, number][] = [];
    for (let i = 0; i < size / 2; i++) {
      const a = ring[i] ?? null;
      const b = ring[size - 1 - i] ?? null;
      if (a !== null && b !== null) pairs.push([Math.min(a, b), Math.max(a, b)]);
    }
    rounds.push(pairs);
    // Keep the first place fixed and turn the rest one step.
    const last = ring.pop() ?? null;
    ring.splice(1, 0, last);
  }
  return rounds;
}

/**
 * Makes the structure of a round robin: every pair plays once. Rounds come from the circle
 * method over the seed order, so in each round nobody plays twice; with an odd field one player
 * rests each round (no match is made for the rest). Seeds have no meaning beyond the order.
 */
export function generateRoundRobin(config: RoundRobinConfig, entries: readonly Entry[]): Structure {
  const { ids, warnings, lengthIn } = prepare(config, entries);
  const schedule = roundRobinSchedule(ids.length);
  const matches: MatchSpec[] = schedule.flatMap((pairs, r) =>
    pairs.map(([a, b], i) => ({
      id: `R${String(r + 1)}M${String(i + 1)}`,
      stage: 'main' as const,
      round: r + 1,
      slots: [
        { kind: 'seed' as const, seed: a },
        { kind: 'seed' as const, seed: b },
      ] as const,
      raceTo: lengthIn(r + 1),
    })),
  );
  return {
    v: 1,
    format: 'round-robin',
    entries: ids,
    rounds: schedule.length,
    matches,
    warnings,
  };
}
