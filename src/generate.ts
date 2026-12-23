import { generateDoubleElimination } from './double-elimination.ts';
import { generateGroupsToBracket } from './groups.ts';
import { generateRoundRobin } from './round-robin.ts';
import { generateSingleElimination } from './single-elimination.ts';
import type { Config, Entry, Structure } from './types.ts';
import { isRecord } from './util.ts';

/**
 * Makes the structure for a tournament type: matches whose slots refer to a seed or to the
 * winner or loser of another match. The caller supplies the entries in seed order (index 0 is
 * seed 1); the engine does no shuffling. Never throws.
 */
export function generate(config: Config, entries: readonly Entry[]): Structure {
  const settings: unknown = config;
  if (isRecord(settings) && settings['format'] === 'groups-to-bracket') {
    return generateGroupsToBracket(
      config as Extract<Config, { format: 'groups-to-bracket' }>,
      entries,
    );
  }
  if (isRecord(settings) && settings['format'] === 'double-elimination') {
    return generateDoubleElimination(
      config as Extract<Config, { format: 'double-elimination' }>,
      entries,
    );
  }
  if (isRecord(settings) && settings['format'] === 'round-robin') {
    return generateRoundRobin(config as Extract<Config, { format: 'round-robin' }>, entries);
  }
  return generateSingleElimination(
    config as Extract<Config, { format: 'single-elimination' }>,
    entries,
  );
}
