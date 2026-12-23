import type { EntryId, StandingRow, State, Structure } from './types.ts';

interface Tally {
  wins: number;
  losses: number;
  gamesWon: number;
  gamesLost: number;
  out: number | null;
}

/**
 * The table for a bracket: matches won and lost, games, and each entrant's place once it is
 * decided. Places can be shared (two semifinal losers are both 3rd unless a third-place match
 * is played). A forfeit counts as a match win and is left out of the games.
 */
export function standings(structure: Structure, state: State): StandingRow[] {
  const tallies = new Map<EntryId, Tally>();
  const tally = (id: EntryId): Tally => {
    let t = tallies.get(id);
    if (!t) {
      t = { wins: 0, losses: 0, gamesWon: 0, gamesLost: 0, out: null };
      tallies.set(id, t);
    }
    return t;
  };
  for (const id of structure.entries) tally(id);
  for (const m of state.matches) {
    for (const id of m.slots) if (id !== null) tally(id);
  }

  for (const m of state.matches) {
    if (m.status !== 'complete' || m.winner === null) continue;
    const w = tally(m.winner);
    w.wins += 1;
    const l = m.loser === null ? null : tally(m.loser);
    if (l) {
      l.losses += 1;
      if (m.stage === 'main') l.out = Math.min(l.out ?? m.round, m.round);
    }
    if (!m.forfeit && m.score) {
      w.gamesWon += m.score.winner;
      w.gamesLost += m.score.loser;
      if (l) {
        l.gamesWon += m.score.loser;
        l.gamesLost += m.score.winner;
      }
    }
  }

  const total = tallies.size;
  const main = state.matches.filter((m) => m.stage === 'main');
  const placeOf = (round: number): number | null => {
    if (main.some((m) => m.round <= round && m.status !== 'complete')) return null;
    let eliminated = 0;
    for (const t of tallies.values()) if (t.out !== null && t.out <= round) eliminated += 1;
    return 1 + total - eliminated;
  };

  const third = state.matches.find((m) => m.stage === 'third' && m.status === 'complete');
  const rows = [...tallies].map(([entrant, t], index) => {
    let place: number | null = t.out === null ? null : placeOf(t.out);
    if (third && place !== null) {
      if (entrant === third.winner) place = 3;
      else if (entrant === third.loser) place = 4;
    }
    if (entrant === state.champion) place = 1;
    const row: StandingRow = {
      entrant,
      place,
      wins: t.wins,
      losses: t.losses,
      gamesWon: t.gamesWon,
      gamesLost: t.gamesLost,
      gameDifference: t.gamesWon - t.gamesLost,
    };
    return { row, index };
  });

  return rows
    .sort(
      (a, b) =>
        (a.row.place ?? Infinity) - (b.row.place ?? Infinity) ||
        b.row.wins - a.row.wins ||
        b.row.gameDifference - a.row.gameDifference ||
        a.index - b.index,
    )
    .map((r) => r.row);
}
