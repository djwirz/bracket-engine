import type { Config, Entry, EntryId, Warning } from './types.ts';
import { asList, isRecord, positiveInt } from './util.ts';

export interface Setup {
  readonly ids: EntryId[];
  readonly warnings: Warning[];
  readonly settings: unknown;
  /** The match length for a round: its own, else the default. Bad lengths warn and fall back. */
  readonly lengthIn: (round: number) => number;
  /** Like `lengthIn`, reading another per-round map (such as the losers bracket's). */
  readonly lengthFor: (key: string, round: number) => number;
  /** The default match length (`raceTo`), already validated. */
  readonly defaultLength: number;
  /** A required whole-number setting; anything else warns and becomes 1. */
  readonly wholeNumber: (key: string) => number;
  /** A single optional length setting; null if not set or not valid (which warns). */
  readonly optionalLength: (key: string) => number | null;
}

/** What every format needs before it lays anything out. Never throws on odd input. */
export function prepare(config: Config, entries: readonly Entry[]): Setup {
  const warnings: Warning[] = [];
  const ids = cleanEntries(entries, warnings);
  const settings: unknown = config;
  const raceTo = lengthOf(isRecord(settings) ? settings['raceTo'] : undefined, null, warnings) ?? 1;
  const lengthFor = (key: string, round: number): number => {
    const map = isRecord(settings) ? settings[key] : undefined;
    const own = isRecord(map) ? map[String(round)] : undefined;
    return own === undefined ? raceTo : (lengthOf(own, round, warnings) ?? raceTo);
  };
  const optionalLength = (key: string): number | null => {
    const value = isRecord(settings) ? settings[key] : undefined;
    return value === undefined ? null : lengthOf(value, null, warnings);
  };
  const wholeNumber = (key: string): number => {
    const value = positiveInt(isRecord(settings) ? settings[key] : undefined);
    if (value === null) warnings.push({ kind: 'badSetting', key });
    return value ?? 1;
  };
  return {
    ids,
    defaultLength: raceTo,
    wholeNumber,
    warnings,
    settings,
    lengthIn: (round) => lengthFor('raceToByRound', round),
    lengthFor,
    optionalLength,
  };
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
