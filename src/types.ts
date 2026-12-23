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

export interface RoundRobinConfig {
  readonly format: 'round-robin';
  /** Match length: first to this many games wins. A positive whole number. */
  readonly raceTo: number;
  /** Per-round lengths, keyed by round number (1 is the first round). Falls back to `raceTo`. */
  readonly raceToByRound?: Readonly<Record<number, number>>;
}

/** One member per format; later formats widen this union. */
export type Config = SingleEliminationConfig | DoubleEliminationConfig | RoundRobinConfig;

export type Format = Config['format'];

/** Where a slot's entrant comes from. */
export type SlotRef =
  | { readonly kind: 'seed'; readonly seed: number }
  | { readonly kind: 'winnerOf'; readonly match: MatchId }
  | { readonly kind: 'loserOf'; readonly match: MatchId };

/** `main` is the only bracket in single elimination and the winners bracket in double. */
export type Stage = 'main' | 'third' | 'losers' | 'grand';

export interface MatchSpec {
  readonly id: MatchId;
  readonly stage: Stage;
  readonly round: number;
  readonly slots: readonly [SlotRef, SlotRef];
  readonly raceTo: number;
  /** Played only if the winner of `match` came from this slot (the grand-final reset). */
  readonly playedIf?: { readonly match: MatchId; readonly winnerInSlot: 0 | 1 };
}

export type Warning =
  | { readonly kind: 'duplicateEntry'; readonly entrant: EntryId }
  | { readonly kind: 'badLength'; readonly round: number | null };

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
