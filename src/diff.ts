import type { Change, Diff, MatchId, MatchState, State } from './types.ts';

/**
 * What a correction would change: slots, statuses, winners and the champion, plus the matches
 * that were complete and would no longer stand as they were. Pass the state before and after.
 */
export function diff(before: State, after: State): Diff {
  const was = new Map<MatchId, MatchState>(before.matches.map((m) => [m.id, m]));
  const now = new Map<MatchId, MatchState>(after.matches.map((m) => [m.id, m]));
  const ids = [...was.keys(), ...[...now.keys()].filter((id) => !was.has(id))];

  const changes: Change[] = [];
  const undone: MatchId[] = [];
  for (const id of ids) {
    const b = was.get(id);
    const a = now.get(id);
    for (const slot of [0, 1] as const) {
      const from = b?.slots[slot] ?? null;
      const to = a?.slots[slot] ?? null;
      if (from !== to) changes.push({ kind: 'slot', match: id, slot, before: from, after: to });
    }
    if ((b?.status ?? null) !== (a?.status ?? null))
      changes.push({
        kind: 'status',
        match: id,
        before: b?.status ?? null,
        after: a?.status ?? null,
      });
    if ((b?.winner ?? null) !== (a?.winner ?? null))
      changes.push({
        kind: 'winner',
        match: id,
        before: b?.winner ?? null,
        after: a?.winner ?? null,
      });
    if (b?.status === 'complete' && (a?.status !== 'complete' || a.winner !== b.winner))
      undone.push(id);
  }
  if (before.champion !== after.champion)
    changes.push({ kind: 'champion', before: before.champion, after: after.champion });
  return { changes, undone };
}
