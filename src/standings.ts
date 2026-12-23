import { rankGroups } from './rank.ts';
import type { EntryId, MatchState, StandingRow, State, Structure } from './types.ts';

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
 *
 * In a round robin a place is the current rank (wins, then head-to-head, then game difference),
 * so it is provisional until every match is complete.
 *
 * In double elimination a player is out on a losers-bracket loss (or on losing the deciding grand
 * final); a place is set once every losers-bracket match up to that round is done.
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
      if (structure.format === 'single-elimination' && m.stage === 'main')
        l.out = Math.min(l.out ?? m.round, m.round);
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

  if (structure.format === 'round-robin') return roundRobinRows(tallies, state);
  if (structure.format === 'double-elimination') return doubleEliminationRows(tallies, state);

  // Whoever wins the whole thing is not out, even if the director seated them twice.
  const champion = state.champion === null ? undefined : tallies.get(state.champion);
  if (champion) champion.out = null;
  const total = seatedIn(state).size;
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

function roundRobinRows(tallies: ReadonlyMap<EntryId, Tally>, state: State): StandingRow[] {
  const entrants = [...tallies.keys()];
  const wins = new Map(entrants.map((id) => [id, tallies.get(id)?.wins ?? 0]));
  const gameDifference = new Map(
    entrants.map((id) => {
      const t = tallies.get(id);
      return [id, (t?.gamesWon ?? 0) - (t?.gamesLost ?? 0)];
    }),
  );
  const decided = state.matches.flatMap((m) =>
    m.status === 'complete' && m.winner !== null ? [{ winner: m.winner, loser: m.loser }] : [],
  );

  const rows: StandingRow[] = [];
  let ahead = 0;
  for (const group of rankGroups(entrants, wins, gameDifference, decided)) {
    for (const entrant of group) {
      const t = tallies.get(entrant);
      rows.push({
        entrant,
        place: ahead + 1,
        wins: t?.wins ?? 0,
        losses: t?.losses ?? 0,
        gamesWon: t?.gamesWon ?? 0,
        gamesLost: t?.gamesLost ?? 0,
        gameDifference: gameDifference.get(entrant) ?? 0,
      });
    }
    ahead += group.length;
  }
  return rows;
}

function doubleEliminationRows(tallies: ReadonlyMap<EntryId, Tally>, state: State): StandingRow[] {
  const losers = state.matches.filter((m) => m.stage === 'losers');
  const grandKey = Math.max(0, ...losers.map((m) => m.round)) + 1;
  const done = (m: MatchState): boolean => m.status === 'complete' || m.status === 'skipped';

  // Out on a losers-bracket loss, or on losing the match that decides the grand final.
  const out = new Map<EntryId, number>();
  for (const m of losers)
    if (m.status === 'complete' && m.loser !== null) out.set(m.loser, m.round);
  const second = state.matches.find((m) => m.id === 'GF2');
  const decider =
    second && second.status !== 'skipped' ? second : state.matches.find((m) => m.id === 'GF');
  if (decider?.status === 'complete' && decider.loser !== null) out.set(decider.loser, grandKey);

  if (state.champion !== null) out.delete(state.champion);
  const total = seatedIn(state).size;
  const placeOf = (key: number): number | null => {
    const pending = state.matches.some(
      (m) => !done(m) && (key >= grandKey || (m.stage === 'losers' && m.round <= key)),
    );
    if (pending) return null;
    let gone = 0;
    for (const k of out.values()) if (k <= key) gone += 1;
    return 1 + total - gone;
  };

  const rows = [...tallies].map(([entrant, t], index) => {
    const key = out.get(entrant);
    let place = key === undefined ? null : placeOf(key);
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

/** Entrants who actually hold a seat in some match. One replaced by the director is not counted. */
function seatedIn(state: State): Set<EntryId> {
  const seated = new Set<EntryId>();
  for (const m of state.matches) for (const id of m.slots) if (id !== null) seated.add(id);
  return seated;
}
