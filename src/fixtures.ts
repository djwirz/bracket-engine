import type { Config, Entry, Override, Result } from './types.ts';

/** One worked example for consumers to run in their own CI: inputs, and what they must give. */
export interface ContractFixture {
  readonly name: string;
  readonly config: Config;
  readonly entries: readonly Entry[];
  readonly results: readonly Result[];
  readonly overrides: readonly Override[];
  readonly expected: {
    readonly matchIds: readonly string[];
    readonly champion: string | null;
    /** `entrant:place` in table order. */
    readonly places: readonly string[];
  };
}

const people = (n: number): Entry[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${String(i + 1)}` }));
/** `match:winner` pairs, each a 5-2 win. */
const wins = (pairs: string): Result[] =>
  pairs.split(' ').map((pair) => {
    const [match = '', winner = ''] = pair.split(':');
    return { match, winner, score: { winner: 5, loser: 2 } };
  });

/**
 * Worked examples, one per format, with synthetic entrants (the lower-numbered player wins every
 * match). They pin the shapes and the rules; a change that alters them is a change to the contract.
 */
export const contractFixtures: readonly ContractFixture[] = [
  {
    name: 'single elimination with a third-place match',
    config: { format: 'single-elimination', raceTo: 5, thirdPlaceMatch: true },
    entries: people(4),
    results: wins('R1M1:p1 R1M2:p2 R2M1:p1 TP:p3'),
    overrides: [],
    expected: {
      matchIds: ['R1M1', 'R1M2', 'R2M1', 'TP'],
      champion: 'p1',
      places: ['p1:1', 'p2:2', 'p3:3', 'p4:4'],
    },
  },
  {
    name: 'round robin',
    config: { format: 'round-robin', raceTo: 5 },
    entries: people(4),
    results: wins('R1M1:p1 R1M2:p2 R2M1:p1 R2M2:p2 R3M1:p1 R3M2:p3'),
    overrides: [],
    expected: {
      matchIds: ['R1M1', 'R1M2', 'R2M1', 'R2M2', 'R3M1', 'R3M2'],
      champion: 'p1',
      places: ['p1:1', 'p2:2', 'p3:3', 'p4:4'],
    },
  },
  {
    name: 'double elimination, the grand-final reset skipped',
    config: { format: 'double-elimination', raceTo: 5 },
    entries: people(4),
    results: wins('R1M1:p1 R1M2:p2 R2M1:p1 L1M1:p3 L2M1:p2 GF:p1'),
    overrides: [],
    expected: {
      matchIds: ['R1M1', 'R1M2', 'R2M1', 'L1M1', 'L2M1', 'GF', 'GF2'],
      champion: 'p1',
      places: ['p1:1', 'p2:2', 'p3:3', 'p4:4'],
    },
  },
  {
    name: 'round robin groups into a single elimination bracket',
    config: { format: 'groups-to-bracket', groups: 2, advance: 2, raceTo: 5 },
    entries: people(8),
    results: wins(
      'G1R1M1:p1 G1R1M2:p4 G1R2M1:p1 G1R2M2:p4 G1R3M1:p1 G1R3M2:p5 G2R1M1:p2 G2R1M2:p3 G2R2M1:p2 G2R2M2:p3 G2R3M1:p2 G2R3M2:p6 R1M1:p1 R1M2:p2 R2M1:p1',
    ),
    overrides: [],
    expected: {
      matchIds: [
        'G1R1M1',
        'G1R1M2',
        'G1R2M1',
        'G1R2M2',
        'G1R3M1',
        'G1R3M2',
        'G2R1M1',
        'G2R1M2',
        'G2R2M1',
        'G2R2M2',
        'G2R3M1',
        'G2R3M2',
        'R1M1',
        'R1M2',
        'R2M1',
      ],
      champion: 'p1',
      places: ['p1:1', 'p2:2', 'p3:3', 'p4:3', 'p5:5', 'p6:5', 'p7:5', 'p8:5'],
    },
  },
];
