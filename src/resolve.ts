import type {
  EntryId,
  Flag,
  MatchId,
  MatchState,
  Override,
  Result,
  Score,
  SlotRef,
  State,
  Structure,
} from './types.ts';
import { qualifiersOf } from './groups.ts';
import { standings } from './standings.ts';
import { asList, finiteNumber, isRecord, positiveInt } from './util.ts';

/**
 * Derives who is in every slot, each match's status and what is overdue, from the facts: results
 * and director overrides. Total: input that makes no sense is ignored or flagged, never thrown.
 * `now` is passed in (the engine has no clock); without it nothing is overdue.
 */
export function resolve(
  structure: Structure,
  results: readonly Result[],
  overrides: readonly Override[],
  now?: number,
): State {
  const known = new Set(structure.matches.map((m) => m.id));
  const flags: Flag[] = [];
  const unknown = new Set<MatchId>();
  const noteUnknown = (match: string): void => {
    if (!unknown.has(match)) {
      unknown.add(match);
      flags.push({ kind: 'unknownMatch', match });
    }
  };

  const slotOverride = new Map<string, EntryId>();
  const lengthOverride = new Map<MatchId, number>();
  const dueOverride = new Map<MatchId, number>();
  const withdrawn = new Set<EntryId>();
  for (const raw of asList(overrides)) {
    if (!isRecord(raw)) continue;
    const match = raw['match'];
    if (raw['kind'] === 'withdraw') {
      if (typeof raw['entrant'] === 'string') withdrawn.add(raw['entrant']);
      continue;
    }
    if (typeof match !== 'string') continue;
    if (raw['kind'] !== 'setSlot' && raw['kind'] !== 'setLength' && raw['kind'] !== 'setDeadline')
      continue;
    if (!known.has(match)) {
      noteUnknown(match);
      continue;
    }
    if (raw['kind'] === 'setSlot') {
      const slot = raw['slot'];
      if ((slot === 0 || slot === 1) && typeof raw['entrant'] === 'string')
        slotOverride.set(`${match}:${String(slot)}`, raw['entrant']);
    } else if (raw['kind'] === 'setLength') {
      const length = positiveInt(raw['raceTo']);
      if (length !== null) lengthOverride.set(match, length);
    } else {
      const due = finiteNumber(raw['due']);
      if (due !== null) dueOverride.set(match, due);
    }
  }

  const resultFor = new Map<MatchId, { winner: EntryId; score: Score | null; forfeit: boolean }>();
  for (const raw of asList(results)) {
    if (!isRecord(raw)) continue;
    const match = raw['match'];
    const winner = raw['winner'];
    if (typeof match !== 'string' || typeof winner !== 'string') continue;
    if (!known.has(match)) {
      noteUnknown(match);
      continue;
    }
    resultFor.set(match, {
      winner,
      score: scoreOf(raw['score']),
      forfeit: raw['forfeit'] === true,
    });
  }

  const states = new Map<MatchId, MatchState>();
  let qualifiers: (EntryId | null)[] | undefined;
  const entrantFor = (ref: SlotRef): EntryId | null => {
    if (ref.kind === 'seed') return structure.entries[ref.seed - 1] ?? null;
    if (ref.kind === 'qualifier') {
      qualifiers ??= qualifiersOf(structure, matches);
      return qualifiers[ref.rank - 1] ?? null;
    }
    const source = states.get(ref.match);
    return (ref.kind === 'winnerOf' ? source?.winner : source?.loser) ?? null;
  };

  const matches: MatchState[] = [];
  for (const spec of structure.matches) {
    const gate = spec.playedIf ? states.get(spec.playedIf.match) : undefined;
    if (
      spec.playedIf &&
      gate?.status === 'complete' &&
      gate.winner !== gate.slots[spec.playedIf.winnerInSlot]
    ) {
      // Not needed (the grand-final reset when the undefeated player won). A result recorded
      // for it is kept as a fact but does not apply, so correcting the gate restores it.
      if (resultFor.has(spec.id)) flags.push({ kind: 'staleResult', match: spec.id });
      const skipped: MatchState = {
        id: spec.id,
        stage: spec.stage,
        round: spec.round,
        slots: [null, null],
        raceTo: lengthOverride.get(spec.id) ?? spec.raceTo,
        status: 'skipped',
        winner: null,
        loser: null,
        forfeit: false,
        score: null,
        due: dueOverride.get(spec.id) ?? null,
        overdue: false,
      };
      states.set(spec.id, skipped);
      matches.push(skipped);
      continue;
    }
    const first = slotOverride.get(`${spec.id}:0`) ?? entrantFor(spec.slots[0]);
    let second = slotOverride.get(`${spec.id}:1`) ?? entrantFor(spec.slots[1]);
    if (first !== null && first === second) {
      // One player never fills both slots; the second is left empty for the director to fix.
      second = null;
      flags.push({ kind: 'duplicateEntrant', match: spec.id });
    }

    let winner: EntryId | null = null;
    let forfeit = false;
    let score: Score | null = null;
    const result = resultFor.get(spec.id);
    if (result) {
      if (result.winner === first || result.winner === second) {
        winner = result.winner;
        forfeit = result.forfeit;
        score = result.score;
      } else {
        flags.push({ kind: 'staleResult', match: spec.id });
      }
    }
    if (winner === null && first !== null && second !== null) {
      const firstOut = withdrawn.has(first);
      if (firstOut !== withdrawn.has(second)) {
        winner = firstOut ? second : first;
        forfeit = true;
      }
    }
    if (forfeit) flags.push({ kind: 'forfeit', match: spec.id });

    const loser = winner === null ? null : winner === first ? second : first;
    const status =
      winner !== null ? 'complete' : first !== null && second !== null ? 'ready' : 'waiting';
    const due = dueOverride.get(spec.id) ?? null;
    const state: MatchState = {
      id: spec.id,
      stage: spec.stage,
      round: spec.round,
      slots: [first, second],
      raceTo: lengthOverride.get(spec.id) ?? spec.raceTo,
      status,
      winner,
      loser,
      forfeit,
      score,
      due,
      overdue:
        (status === 'waiting' || status === 'ready') &&
        due !== null &&
        now !== undefined &&
        now > due,
    };
    states.set(spec.id, state);
    matches.push(state);
  }

  const champion = championOf(structure, matches, flags);
  return { v: 1, matches, champion, flags };
}

function scoreOf(raw: unknown): Score | null {
  if (!isRecord(raw)) return null;
  const winner = finiteNumber(raw['winner']);
  const loser = finiteNumber(raw['loser']);
  return winner !== null && loser !== null && winner >= 0 && loser >= 0 ? { winner, loser } : null;
}

function championOf(
  structure: Structure,
  matches: readonly MatchState[],
  flags: readonly Flag[],
): EntryId | null {
  if (structure.entries.length === 1) return structure.entries[0] ?? null;
  if (structure.format === 'groups-to-bracket') {
    const bracket = matches.filter((m) => m.stage !== 'group');
    if (bracket.length > 0) {
      const inner = { ...structure, format: structure.bracket ?? 'single-elimination' } as const;
      return championOf(inner, bracket, flags);
    }
    // No bracket to play (one qualifier): the lone qualifier, once the groups are done.
    const only = qualifiersOf(structure, matches).filter((id) => id !== null);
    return only.length === 1 ? (only[0] ?? null) : null;
  }
  if (structure.format === 'single-elimination') {
    return matches.find((m) => m.stage === 'main' && m.round === structure.rounds)?.winner ?? null;
  }
  if (structure.format === 'double-elimination') {
    // The second grand final decides if it is needed; otherwise the first does.
    const second = matches.find((m) => m.id === 'GF2');
    if (second && second.status !== 'skipped') return second.winner;
    return matches.find((m) => m.id === 'GF')?.winner ?? null;
  }
  // Round robin: the sole leader once every match is done. A shared first place is the
  // director's call (or a play-off), so there is no champion yet.
  if (matches.length === 0 || matches.some((m) => m.status !== 'complete')) return null;
  const [first, second] = standings(structure, { v: 1, matches, champion: null, flags });
  return first && second?.place !== 1 ? first.entrant : null;
}
