import type { EntryId } from './types.ts';

export interface Decided {
  readonly winner: EntryId;
  readonly loser: EntryId | null;
}

/**
 * Orders entrants into groups, best first; an entrant's place is 1 plus the number of entrants
 * in earlier groups, so level entrants share it (1, 2, 2, 4). The chain, per Dan: match wins;
 * then head-to-head among the entrants still level (repeated on each smaller group it
 * separates, so a three-way tie is re-ranked as its own mini-table); then game difference over
 * all of an entrant's matches. Whatever is still level stays level.
 */
export function rankGroups(
  entrants: readonly EntryId[],
  wins: ReadonlyMap<EntryId, number>,
  gameDifference: ReadonlyMap<EntryId, number>,
  decided: readonly Decided[],
): EntryId[][] {
  const groupsBy = (group: readonly EntryId[], key: (id: EntryId) => number): EntryId[][] => {
    const keys = [...new Set(group.map(key))].sort((a, b) => b - a);
    return keys.map((k) => group.filter((id) => key(id) === k));
  };

  const breakTie = (group: readonly EntryId[]): EntryId[][] => {
    if (group.length < 2) return [[...group]];
    const inGroup = new Set(group);
    const headToHead = (id: EntryId): number =>
      decided.filter((m) => m.winner === id && m.loser !== null && inGroup.has(m.loser)).length;
    const parts = groupsBy(group, headToHead);
    if (parts.length > 1) return parts.flatMap(breakTie);
    return groupsBy(group, (id) => gameDifference.get(id) ?? 0);
  };

  return groupsBy(entrants, (id) => wins.get(id) ?? 0).flatMap(breakTie);
}
