import type { MatchSpec, MatchState, Override, Result, SlotRef, Stage } from 'bracket-engine';

/** Made-up players, so nothing here is anyone real. */
export const NAMES = [
  'Heron',
  'Otter',
  'Falcon',
  'Badger',
  'Lynx',
  'Marten',
  'Osprey',
  'Stoat',
  'Plover',
  'Vole',
  'Wren',
  'Newt',
  'Ibis',
  'Hare',
  'Finch',
  'Gecko',
] as const;

/** The demo names entrants `p1`, `p2`, ... so seed order is easy to follow. */
export const entryId = (index: number): string => `p${String(index + 1)}`;
export const nameOf = (id: string | null): string => {
  if (id === null) return '';
  const index = Number(id.slice(1)) - 1;
  return NAMES[index] ?? id;
};

/** Where an empty seat comes from, in words. */
export function refLabel(ref: SlotRef): string {
  switch (ref.kind) {
    case 'seed':
      return `Seed ${String(ref.seed)}`;
    case 'winnerOf':
      return `Winner of ${ref.match}`;
    case 'loserOf':
      return `Loser of ${ref.match}`;
    case 'qualifier':
      return `Qualifier ${String(ref.rank)} (from the groups)`;
  }
}

export interface Column<T> {
  readonly round: number;
  readonly matches: readonly T[];
}

/** One column per round for the matches of one stage, in round order. */
export function columns<T extends { stage: Stage; round: number }>(
  matches: readonly T[],
  stage: Stage,
): Column<T>[] {
  const byRound = new Map<number, T[]>();
  for (const m of matches) {
    if (m.stage !== stage) continue;
    byRound.set(m.round, [...(byRound.get(m.round) ?? []), m]);
  }
  return [...byRound].sort(([a], [b]) => a - b).map(([round, list]) => ({ round, matches: list }));
}

/** "Final", "Semifinal", "Quarterfinal" counting back from the last round, else "Round n". */
export function roundTitle(round: number, lastRound: number, prefix = ''): string {
  const fromEnd = lastRound - round;
  const name =
    fromEnd === 0
      ? 'Final'
      : fromEnd === 1
        ? 'Semifinals'
        : fromEnd === 2
          ? 'Quarterfinals'
          : `Round ${String(round)}`;
  return prefix + name;
}

/** Click a winner to record it; click the same winner again to take it back. */
export function toggleResult(
  results: readonly Result[],
  match: MatchSpec['id'],
  winner: string,
): Result[] {
  const others = results.filter((r) => r.match !== match);
  const had = results.some((r) => r.match === match && r.winner === winner);
  return had ? others : [...others, { match, winner }];
}

export function toggleWithdraw(overrides: readonly Override[], entrant: string): Override[] {
  const has = overrides.some((o) => o.kind === 'withdraw' && o.entrant === entrant);
  return has
    ? overrides.filter((o) => !(o.kind === 'withdraw' && o.entrant === entrant))
    : [...overrides, { kind: 'withdraw', entrant }];
}

/** A plain-words line about how far along the event is. */
export function caption(matches: readonly MatchState[], champion: string | null): string {
  const needed = matches.filter((m) => m.status !== 'skipped');
  const played = needed.filter((m) => m.status === 'complete').length;
  if (needed.length === 0) return 'Add at least two players to have matches.';
  if (champion !== null) return `${nameOf(champion)} wins. ${String(played)} matches played.`;
  return `${String(played)} of ${String(needed.length)} matches played. Click a player to record a win; click again to take it back.`;
}
