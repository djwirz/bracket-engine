import { bracketOrder } from './seeding.ts';
import { prepare } from './setup.ts';
import type { Entry, MatchSpec, SingleEliminationConfig, SlotRef, Structure } from './types.ts';
import { isRecord } from './util.ts';

/**
 * Makes the structure of a single-elimination bracket. The caller supplies the entries in seed
 * order (index 0 is seed 1); the engine does no shuffling. Byes make no match: a seed with no
 * opponent in round one simply appears in a later round's slot.
 */
export function generateSingleElimination(
  config: SingleEliminationConfig,
  entries: readonly Entry[],
): Structure {
  const { ids, warnings, settings, lengthIn } = prepare(config, entries);
  const thirdPlace = isRecord(settings) && settings['thirdPlaceMatch'] === true;

  const n = ids.length;
  let size = 1;
  while (size < n) size *= 2;
  const rounds = n < 2 ? 0 : Math.log2(size);

  const matches: MatchSpec[] = [];
  if (n >= 2) {
    let level: (SlotRef | null)[] = bracketOrder(size).map((seed) =>
      seed <= n ? { kind: 'seed', seed } : null,
    );
    for (let round = 1; round <= rounds; round++) {
      const next: (SlotRef | null)[] = [];
      for (let i = 0; i < level.length; i += 2) {
        const a = level[i] ?? null;
        const b = level[i + 1] ?? null;
        if (a && b) {
          const id = `R${String(round)}M${String(i / 2 + 1)}`;
          matches.push({ id, stage: 'main', round, slots: [a, b], raceTo: lengthIn(round) });
          next.push({ kind: 'winnerOf', match: id });
        } else {
          next.push(a ?? b);
        }
      }
      level = next;
    }

    const semis = matches.filter((m) => m.round === rounds - 1);
    const final = matches.find((m) => m.round === rounds);
    if (thirdPlace && n >= 4 && semis.length === 2 && final) {
      const [s1, s2] = semis;
      if (s1 && s2) {
        matches.push({
          id: 'TP',
          stage: 'third',
          round: rounds,
          slots: [
            { kind: 'loserOf', match: s1.id },
            { kind: 'loserOf', match: s2.id },
          ],
          raceTo: final.raceTo,
        });
      }
    }
  }

  return { v: 1, format: 'single-elimination', entries: ids, rounds, matches, warnings };
}
