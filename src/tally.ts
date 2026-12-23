import type { EntryId, MatchState } from './types.ts';

export interface Tally {
  wins: number;
  losses: number;
  gamesWon: number;
  gamesLost: number;
  /** Single elimination: the round the entrant lost in. Set by the caller that needs it. */
  out: number | null;
}

/**
 * Wins, losses and games for each entrant over the matches given, in the order the entrants are
 * listed (then anyone else seated). A forfeit counts as a match win and is left out of the games.
 */
export function tallyMatches(
  entrants: readonly EntryId[],
  matches: readonly MatchState[],
): Map<EntryId, Tally> {
  const tallies = new Map<EntryId, Tally>();
  const tally = (id: EntryId): Tally => {
    let t = tallies.get(id);
    if (!t) {
      t = { wins: 0, losses: 0, gamesWon: 0, gamesLost: 0, out: null };
      tallies.set(id, t);
    }
    return t;
  };
  for (const id of entrants) tally(id);
  for (const m of matches) {
    for (const id of m.slots) if (id !== null) tally(id);
  }

  for (const m of matches) {
    if (m.status !== 'complete' || m.winner === null) continue;
    const w = tally(m.winner);
    w.wins += 1;
    const l = m.loser === null ? null : tally(m.loser);
    if (l) l.losses += 1;
    if (!m.forfeit && m.score) {
      w.gamesWon += m.score.winner;
      w.gamesLost += m.score.loser;
      if (l) {
        l.gamesWon += m.score.loser;
        l.gamesLost += m.score.winner;
      }
    }
  }
  return tallies;
}
