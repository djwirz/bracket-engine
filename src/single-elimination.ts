import { prepare } from './setup.ts';
import type { Entry, SingleEliminationConfig, Structure } from './types.ts';
import { isRecord } from './util.ts';
import { buildWinners } from './winners.ts';

/**
 * Makes the structure of a single-elimination bracket. The caller supplies the entries in seed
 * order (index 0 is seed 1); the engine does no shuffling. Byes make no match.
 */
export function generateSingleElimination(
  config: SingleEliminationConfig,
  entries: readonly Entry[],
): Structure {
  const { ids, warnings, settings, lengthIn } = prepare(config, entries);
  const thirdPlace = isRecord(settings) && settings['thirdPlaceMatch'] === true;
  const n = ids.length;
  const { rounds, matches } = buildWinners(n, lengthIn);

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

  return { v: 1, format: 'single-elimination', entries: ids, rounds, matches, warnings };
}
