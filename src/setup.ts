import type { Config, Entry, EntryId, Warning } from './types.ts';
import { asList, isRecord, positiveInt } from './util.ts';

export interface Setup {
  readonly ids: EntryId[];
  readonly warnings: Warning[];
  readonly settings: unknown;
  /** The match length for a round: its own, else the default. Bad lengths warn and fall back. */
  readonly lengthIn: (round: number) => number;
}

/** What every format needs before it lays anything out. Never throws on odd input. */
export function prepare(config: Config, entries: readonly Entry[]): Setup {
  const warnings: Warning[] = [];
  const ids = cleanEntries(entries, warnings);
  const settings: unknown = config;
  const raceTo = lengthOf(isRecord(settings) ? settings['raceTo'] : undefined, null, warnings) ?? 1;
  const byRound = isRecord(settings) ? settings['raceToByRound'] : undefined;
  const lengthIn = (round: number): number => {
    const own = isRecord(byRound) ? byRound[String(round)] : undefined;
    return own === undefined ? raceTo : (lengthOf(own, round, warnings) ?? raceTo);
  };
  return { ids, warnings, settings, lengthIn };
}

function cleanEntries(entries: unknown, warnings: Warning[]): EntryId[] {
  const seen = new Set<EntryId>();
  const ids: EntryId[] = [];
  for (const entry of asList(entries)) {
    const id = isRecord(entry) ? entry['id'] : undefined;
    if (typeof id !== 'string') continue;
    if (seen.has(id)) {
      warnings.push({ kind: 'duplicateEntry', entrant: id });
      continue;
    }
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

function lengthOf(value: unknown, round: number | null, warnings: Warning[]): number | null {
  const ok = positiveInt(value);
  if (ok === null) warnings.push({ kind: 'badLength', round });
  return ok;
}
