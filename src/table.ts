import { rankGroups } from './rank.ts';
import type { Tally } from './tally.ts';
import type { EntryId, MatchState, StandingRow } from './types.ts';

/**
 * Rows for a round robin (or one group of one): ranked by wins, then head-to-head, then game
 * difference, with level entrants sharing a place (1, 2, 2, 4). The place is the current rank.
 */
export function roundRobinRows(
  tallies: ReadonlyMap<EntryId, Tally>,
  matches: readonly MatchState[],
): StandingRow[] {
  const entrants = [...tallies.keys()];
  const wins = new Map(entrants.map((id) => [id, tallies.get(id)?.wins ?? 0]));
  const gameDifference = new Map(
    entrants.map((id) => {
      const t = tallies.get(id);
      return [id, (t?.gamesWon ?? 0) - (t?.gamesLost ?? 0)];
    }),
  );
  const decided = matches.flatMap((m) =>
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
