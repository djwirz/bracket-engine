/** Public data shapes. Everything here is plain JSON (ADR 0002); stored shapes carry `v`. */

export type EntryId = string;
export type MatchId = string;

/** Who is playing. The engine only needs an id; the caller keeps names and the rest. */
export interface Entry {
  readonly id: EntryId;
}

export interface SingleEliminationConfig {
  readonly format: 'single-elimination';
  /** Match length: first to this many games wins. A positive whole number. */
  readonly raceTo: number;
  /** Per-round lengths, keyed by round number (1 is the first round). Falls back to `raceTo`. */
  readonly raceToByRound?: Readonly<Record<number, number>>;
  /** Play a match between the semifinal losers. Off by default. */
  readonly thirdPlaceMatch?: boolean;
}

export interface DoubleEliminationConfig {
  readonly format: 'double-elimination';
  /** Match length: first to this many games wins. A positive whole number. */
  readonly raceTo: number;
  /** Winners-bracket lengths by round (1 is the first round). Falls back to `raceTo`. */
  readonly raceToByRound?: Readonly<Record<number, number>>;
  /** Losers-bracket lengths by losers-bracket round. Falls back to `raceTo`. */
  readonly raceToByLosersRound?: Readonly<Record<number, number>>;
  /** The grand final's length. Falls back to the winners final's. */
  readonly raceToGrandFinal?: number;
  /**
   * If the losers-bracket champion beats the undefeated winners-bracket champion in the grand
   * final, both have one loss, so a second grand final is played. On unless set to false.
   */
  readonly grandFinalReset?: boolean;
}

export interface GroupsConfig {
  readonly format: 'groups-to-bracket';
  /** How many round-robin groups. Entrants are dealt into them snake-wise, in the order given. */
  readonly groups: number;
  /** How many from each group go on to the bracket. */
  readonly advance: number;
  /** The bracket the qualifiers play: single elimination unless set. */
  readonly bracket?: 'single-elimination' | 'double-elimination';
  /** The bracket's match length, and the group matches' unless `raceToGroup` is set. */
  readonly raceTo: number;
  readonly raceToGroup?: number;
  /** The bracket's own settings, passed through to it. */
  readonly raceToByRound?: Readonly<Record<number, number>>;
  readonly raceToByLosersRound?: Readonly<Record<number, number>>;
  readonly raceToGrandFinal?: number;
  readonly thirdPlaceMatch?: boolean;
  readonly grandFinalReset?: boolean;
}

export interface RoundRobinConfig {
  readonly format: 'round-robin';
  /** Match length: first to this many games wins. A positive whole number. */
  readonly raceTo: number;
  /** Per-round lengths, keyed by round number (1 is the first round). Falls back to `raceTo`. */
  readonly raceToByRound?: Readonly<Record<number, number>>;
}

/** One member per format; later formats widen this union. */
export type Config =
  SingleEliminationConfig | DoubleEliminationConfig | RoundRobinConfig | GroupsConfig;

export type Format = Config['format'];

/** Where a slot's entrant comes from. */
export type SlotRef =
  | { readonly kind: 'seed'; readonly seed: number }
  | { readonly kind: 'winnerOf'; readonly match: MatchId }
  | { readonly kind: 'loserOf'; readonly match: MatchId }
  /** The rank-th qualifier from the groups: place first, then record. Empty until they are done. */
  | { readonly kind: 'qualifier'; readonly rank: number };

/** `main` is the only bracket in single elimination and the winners bracket in double. */
export type Stage = 'main' | 'third' | 'losers' | 'grand' | 'group';

export interface MatchSpec {
  readonly id: MatchId;
  readonly stage: Stage;
  readonly round: number;
  readonly slots: readonly [SlotRef, SlotRef];
  readonly raceTo: number;
  /** Group stage only: which group (0 is the first). */
  readonly group?: number;
  /** Played only if the winner of `match` came from this slot (the grand-final reset). */
  readonly playedIf?: { readonly match: MatchId; readonly winnerInSlot: 0 | 1 };
}

export type Warning =
  | { readonly kind: 'duplicateEntry'; readonly entrant: EntryId }
  | { readonly kind: 'badLength'; readonly round: number | null }
  | { readonly kind: 'badSetting'; readonly key: string };

/** What `generate` makes: matches whose slots refer to seeds or to other matches' outcomes. */
export interface Structure {
  readonly v: 1;
  readonly format: Format;
  /** Entry ids in seed order: index 0 is seed 1. */
  readonly entries: readonly EntryId[];
  readonly rounds: number;
  /** In dependency order: a match comes after every match it refers to. */
  readonly matches: readonly MatchSpec[];
  readonly warnings: readonly Warning[];
  /** Groups format only: the entrants of each group, how many advance, and into which bracket. */
  readonly groups?: readonly (readonly EntryId[])[];
  readonly advance?: number;
  readonly bracket?: 'single-elimination' | 'double-elimination';
}

/** A fact: who won a match, and optionally the games. Keyed by entrant, not by slot. */
export interface Result {
  readonly match: MatchId;
  readonly winner: EntryId;
  readonly score?: { readonly winner: number; readonly loser: number };
  readonly forfeit?: boolean;
}

/** A director's fact. Any of these is always accepted. */
export type Override =
  | {
      readonly kind: 'setSlot';
      readonly match: MatchId;
      readonly slot: 0 | 1;
      readonly entrant: EntryId;
    }
  | { readonly kind: 'withdraw'; readonly entrant: EntryId }
  | { readonly kind: 'setLength'; readonly match: MatchId; readonly raceTo: number }
  | { readonly kind: 'setDeadline'; readonly match: MatchId; readonly due: number };

export type Flag =
  | { readonly kind: 'unknownMatch'; readonly match: MatchId }
  | { readonly kind: 'staleResult'; readonly match: MatchId }
  | { readonly kind: 'duplicateEntrant'; readonly match: MatchId }
  | { readonly kind: 'forfeit'; readonly match: MatchId };

/** `skipped`: the match is not needed (its `playedIf` is false). It counts as done. */
export type MatchStatus = 'waiting' | 'ready' | 'complete' | 'skipped';

export interface Score {
  readonly winner: number;
  readonly loser: number;
}

export interface MatchState {
  readonly id: MatchId;
  readonly stage: Stage;
  readonly round: number;
  readonly slots: readonly [EntryId | null, EntryId | null];
  readonly raceTo: number;
  readonly status: MatchStatus;
  readonly winner: EntryId | null;
  readonly loser: EntryId | null;
  readonly forfeit: boolean;
  readonly score: Score | null;
  readonly due: number | null;
  readonly overdue: boolean;
}

/** What `resolve` makes: derived, never stored. */
export interface State {
  readonly v: 1;
  readonly matches: readonly MatchState[];
  readonly champion: EntryId | null;
  readonly flags: readonly Flag[];
}

export interface StandingRow {
  readonly entrant: EntryId;
  /** Null until it is decided. Places can be shared. */
  readonly place: number | null;
  readonly wins: number;
  readonly losses: number;
  readonly gamesWon: number;
  readonly gamesLost: number;
  readonly gameDifference: number;
}

export type Change =
  | {
      readonly kind: 'slot';
      readonly match: MatchId;
      readonly slot: 0 | 1;
      readonly before: EntryId | null;
      readonly after: EntryId | null;
    }
  | {
      readonly kind: 'status';
      readonly match: MatchId;
      readonly before: MatchStatus | null;
      readonly after: MatchStatus | null;
    }
  | {
      readonly kind: 'winner';
      readonly match: MatchId;
      readonly before: EntryId | null;
      readonly after: EntryId | null;
    }
  | { readonly kind: 'champion'; readonly before: EntryId | null; readonly after: EntryId | null };

export interface Diff {
  readonly changes: readonly Change[];
  /** Matches that were complete and are not, or now have a different winner. */
  readonly undone: readonly MatchId[];
}
