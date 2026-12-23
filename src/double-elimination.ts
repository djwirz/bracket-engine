import { prepare } from './setup.ts';
import type { DoubleEliminationConfig, Entry, MatchId, SlotRef, Structure } from './types.ts';
import { isRecord } from './util.ts';
import { buildWinners } from './winners.ts';

type Ref = SlotRef | null;

/**
 * Makes the structure of a double-elimination bracket: the winners bracket (as single
 * elimination), a losers bracket that catches each winners-bracket loser, and a grand final
 * (with a second one if the losers-bracket champion wins the first, unless switched off).
 * Losers-bracket byes work like winners-bracket byes: a player with no opponent passes through.
 * `Structure.rounds` is the number of winners-bracket rounds.
 */
export function generateDoubleElimination(
  config: DoubleEliminationConfig,
  entries: readonly Entry[],
): Structure {
  const { ids, warnings, settings, lengthIn, lengthFor, optionalLength } = prepare(config, entries);
  const reset = !(isRecord(settings) && settings['grandFinalReset'] === false);
  const n = ids.length;
  const winners = buildWinners(n, lengthIn);
  const matches = [...winners.matches];
  const { rounds } = winners;

  if (n >= 2) {
    const loserOf = (id: MatchId | null): Ref =>
      id === null ? null : { kind: 'loserOf', match: id };
    let lbRound = 0;
    /** One losers-bracket round: each pair plays, or the lone player passes through. */
    const play = (pairs: readonly (readonly [Ref, Ref])[]): Ref[] => {
      lbRound += 1;
      const round = lbRound;
      return pairs.map(([a, b], i) => {
        if (a && b) {
          const id = `L${String(round)}M${String(i + 1)}`;
          matches.push({
            id,
            stage: 'losers',
            round,
            slots: [a, b],
            raceTo: lengthFor('raceToByLosersRound', round),
          });
          return { kind: 'winnerOf', match: id };
        }
        return a ?? b;
      });
    };
    const adjacent = (refs: readonly Ref[]): [Ref, Ref][] =>
      Array.from({ length: Math.ceil(refs.length / 2) }, (_, i) => [
        refs[2 * i] ?? null,
        refs[2 * i + 1] ?? null,
      ]);

    const finalId = winners.positions[rounds - 1]?.[0] ?? null;
    let lbChampion: Ref;
    if (rounds === 1) {
      lbChampion = loserOf(finalId);
    } else {
      let survivors = play(adjacent((winners.positions[0] ?? []).map(loserOf)));
      for (let round = 2; round <= rounds; round++) {
        // Drop-ins arrive in reverse order so players are not paired with the side they came from.
        const drops = (winners.positions[round - 1] ?? []).map(loserOf).reverse();
        survivors = play(survivors.map((s, i): [Ref, Ref] => [s, drops[i] ?? null]));
        if (round < rounds) survivors = play(adjacent(survivors));
      }
      lbChampion = survivors[0] ?? null;
    }

    if (finalId !== null && lbChampion !== null) {
      const raceTo = optionalLength('raceToGrandFinal') ?? lengthIn(rounds);
      matches.push({
        id: 'GF',
        stage: 'grand',
        round: 1,
        slots: [{ kind: 'winnerOf', match: finalId }, lbChampion],
        raceTo,
      });
      if (reset) {
        matches.push({
          id: 'GF2',
          stage: 'grand',
          round: 2,
          slots: [
            { kind: 'winnerOf', match: 'GF' },
            { kind: 'loserOf', match: 'GF' },
          ],
          raceTo,
          playedIf: { match: 'GF', winnerInSlot: 1 },
        });
      }
    }
  }

  return { v: 1, format: 'double-elimination', entries: ids, rounds, matches, warnings };
}
