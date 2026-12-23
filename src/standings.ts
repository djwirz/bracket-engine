import { qualifiersOf } from './groups.ts';
import { roundRobinRows } from './table.ts';
import { tallyMatches, type Tally } from './tally.ts';
import type { EntryId, MatchState, StandingRow, State, Structure } from './types.ts';

/**
 * The table for a bracket: matches won and lost, games, and each entrant's place once it is
 * decided. Places can be shared (two semifinal losers are both 3rd unless a third-place match
 * is played). A forfeit counts as a match win and is left out of the games.
 *
 * In a round robin a place is the current rank (wins, then head-to-head, then game difference),
 * so it is provisional until every match is complete.
 *
 * In groups into a bracket, qualifiers take the bracket's places and everyone out in the groups
 * shares the place just below them, once the groups are done.
 *
 * In double elimination a player is out on a losers-bracket loss (or on losing the deciding grand
 * final); a place is set once every losers-bracket match up to that round is done.
 */
export function standings(structure: Structure, state: State): StandingRow[] {
  const tallies = tallyMatches(structure.entries, state.matches);
  if (structure.format === 'single-elimination') {
    for (const m of state.matches) {
      const loser = m.status === 'complete' && m.stage === 'main' ? m.loser : null;
      const t = loser === null ? undefined : tallies.get(loser);
      if (t) t.out = Math.min(t.out ?? m.round, m.round);
    }
  }

  if (structure.format === 'round-robin') return roundRobinRows(tallies, state.matches);
  if (structure.format === 'double-elimination') return doubleEliminationRows(tallies, state);
  if (structure.format === 'groups-to-bracket') return groupsRows(structure, state, tallies);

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

function doubleEliminationRows(tallies: ReadonlyMap<EntryId, Tally>, state: State): StandingRow[] {
  const losers = state.matches.filter((m) => m.stage === 'losers');
  const grandKey = Math.max(0, ...losers.map((m) => m.round)) + 1;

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

/**
 * Groups into a bracket: qualifiers take the bracket's places; everyone out in the groups shares
 * the place just below the qualifiers, once the groups are done. Records cover all matches.
 */
function groupsRows(
  structure: Structure,
  state: State,
  tallies: ReadonlyMap<EntryId, Tally>,
): StandingRow[] {
  const bracketMatches = state.matches.filter((m) => m.stage !== 'group');
  const bracketState: State = { ...state, matches: bracketMatches };
  const inner = { ...structure, format: structure.bracket ?? 'single-elimination' } as const;
  const bracketPlace = new Map(standings(inner, bracketState).map((r) => [r.entrant, r.place]));
  const seated = seatedIn(bracketState);
  const groupsDone = state.matches.filter((m) => m.stage === 'group').every(done);
  const qualified = groupsDone
    ? qualifiersOf(structure, state.matches).filter((id) => id !== null)
    : [];

  const rows = [...tallies].map(([entrant, t], index) => {
    let place: number | null = null;
    if (seated.has(entrant)) place = bracketPlace.get(entrant) ?? null;
    else if (groupsDone) place = 1 + qualified.length;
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

function done(m: MatchState): boolean {
  return m.status === 'complete' || m.status === 'skipped';
}
