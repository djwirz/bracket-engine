import { generateDoubleElimination } from './double-elimination.ts';
import { roundRobinSchedule } from './round-robin.ts';
import { prepare } from './setup.ts';
import { generateSingleElimination } from './single-elimination.ts';
import { tallyMatches } from './tally.ts';
import { roundRobinRows } from './table.ts';
import type {
  DoubleEliminationConfig,
  Entry,
  EntryId,
  GroupsConfig,
  MatchSpec,
  MatchState,
  SingleEliminationConfig,
  Structure,
  Warning,
} from './types.ts';
import { isRecord } from './util.ts';

/** The bracket settings that pass straight through to the bracket's own generator. */
const BRACKET_KEYS = [
  'raceTo',
  'raceToByRound',
  'raceToByLosersRound',
  'raceToGrandFinal',
  'thirdPlaceMatch',
  'grandFinalReset',
] as const;

/**
 * Makes the structure of round-robin groups feeding a bracket. Entrants are dealt into the groups
 * snake-wise over the order given (1..G, then G..1, and so on), each group plays a round robin,
 * and the best `advance` of each go into a single or double elimination bracket. Bracket seats
 * are `qualifier` references: the rank-th qualifier, place first and then record. They fill only
 * once every group match is done. `Structure.rounds` is the bracket's.
 */
export function generateGroupsToBracket(
  config: GroupsConfig,
  entries: readonly Entry[],
): Structure {
  const { ids, warnings, settings, wholeNumber, defaultLength, optionalLength } = prepare(
    config,
    entries,
  );
  const n = ids.length;
  const groupCount = Math.max(1, Math.min(wholeNumber('groups'), n));
  const advance = wholeNumber('advance');
  const doubleBracket = isRecord(settings) && settings['bracket'] === 'double-elimination';
  const groupLength = optionalLength('raceToGroup') ?? defaultLength;

  // Deal the entrants snake-wise, keeping their seed numbers (position in the order, from 1).
  const seatsOf: number[][] = Array.from({ length: groupCount }, () => []);
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / groupCount);
    const col = i % groupCount;
    seatsOf[row % 2 === 0 ? col : groupCount - 1 - col]?.push(i + 1);
  }

  const matches: MatchSpec[] = [];
  seatsOf.forEach((seats, g) => {
    roundRobinSchedule(seats.length).forEach((pairs, r) => {
      pairs.forEach(([a, b], i) => {
        matches.push({
          id: `G${String(g + 1)}R${String(r + 1)}M${String(i + 1)}`,
          stage: 'group',
          group: g,
          round: r + 1,
          slots: [
            { kind: 'seed', seed: seats[a - 1] ?? 0 },
            { kind: 'seed', seed: seats[b - 1] ?? 0 },
          ],
          raceTo: groupLength,
        });
      });
    });
  });

  // The bracket is built over placeholder seats; each becomes "the rank-th qualifier".
  const qualifiers = seatsOf.reduce((total, seats) => total + Math.min(advance, seats.length), 0);
  const inner: Record<string, unknown> = {
    format: doubleBracket ? 'double-elimination' : 'single-elimination',
  };
  for (const key of BRACKET_KEYS) {
    const value = isRecord(settings) ? settings[key] : undefined;
    if (value !== undefined) inner[key] = value;
  }
  const seats = Array.from({ length: qualifiers }, (_, i) => ({ id: `q${String(i + 1)}` }));
  const bracket = doubleBracket
    ? generateDoubleElimination(inner as unknown as DoubleEliminationConfig, seats)
    : generateSingleElimination(inner as unknown as SingleEliminationConfig, seats);
  for (const spec of bracket.matches) {
    matches.push({
      ...spec,
      slots: [qualifierRef(spec.slots[0]), qualifierRef(spec.slots[1])],
    });
  }

  const merged: Warning[] = [];
  const seen = new Set<string>();
  for (const w of [...warnings, ...bracket.warnings]) {
    const key = JSON.stringify(w);
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(w);
    }
  }

  return {
    v: 1,
    format: 'groups-to-bracket',
    entries: ids,
    rounds: bracket.rounds,
    matches,
    warnings: merged,
    groups: seatsOf.map((s) => s.map((seed) => ids[seed - 1] ?? '')),
    advance,
    bracket: doubleBracket ? 'double-elimination' : 'single-elimination',
  };
}

function qualifierRef(ref: MatchSpec['slots'][number]): MatchSpec['slots'][number] {
  return ref.kind === 'seed' ? { kind: 'qualifier', rank: ref.seed } : ref;
}

const done = (m: MatchState): boolean => m.status === 'complete' || m.status === 'skipped';

/**
 * Who goes into the bracket, in seed order: place first, then wins, then game difference, then
 * group order. Empty until every group match is done. A qualifying place that is shared (a tie
 * the table cannot break) or missing leaves that seat `null` for the director to fill.
 */
export function qualifiersOf(
  structure: Structure,
  matches: readonly MatchState[],
): (EntryId | null)[] {
  const groupOf = new Map(
    structure.matches.flatMap((m) => (m.stage === 'group' ? [[m.id, m.group ?? 0] as const] : [])),
  );
  const played = matches.filter((m) => groupOf.has(m.id));
  if (!played.every(done)) return [];

  const advance = structure.advance ?? 1;
  const seats: {
    group: number;
    place: number;
    entrant: EntryId | null;
    wins: number;
    diff: number;
  }[] = [];
  (structure.groups ?? []).forEach((members, group) => {
    const own = played.filter((m) => groupOf.get(m.id) === group);
    const rows = roundRobinRows(tallyMatches(members, own), own);
    for (let place = 1; place <= Math.min(advance, members.length); place++) {
      const level = rows.filter((r) => r.place === place);
      const row = level.length === 1 ? level[0] : undefined;
      seats.push({
        group,
        place,
        entrant: row?.entrant ?? null,
        wins: row?.wins ?? -1,
        diff: row?.gameDifference ?? -Infinity,
      });
    }
  });
  seats.sort(
    (a, b) => a.place - b.place || b.wins - a.wins || b.diff - a.diff || a.group - b.group,
  );
  return seats.map((s) => s.entrant);
}
