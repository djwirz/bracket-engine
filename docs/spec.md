# Spec: the rules as decided

The engine is rules-as-data: each option is a **setting chosen when a tournament type is picked**, and the director (TD) can alter anything afterwards. The engine never blocks and never guesses. Rules are Dan's to answer; this table records each answer and its status. Where Dan has not answered, a default is used and marked **default, to confirm**.

## General
| Rule | Answer | Status |
|---|---|---|
| Who orders the field | The caller supplies the entries in seed order (first = seed 1). The engine does no randomness. Order is random unless the mode means someone earned it (groups seeding a bracket, a loser-bracket bye). | Dan, 2026-12-23 |
| Edge cases | Not built as machinery. The TD alters any score, slot or winner; the engine accepts it and recomputes. | Dan, 2026-12-23 |
| Options | Each is a setting on the tournament type. | Dan, 2026-12-23 |
| Withdrawal or forfeit | The other player wins. Recorded as a win by forfeit, flagged, left out of game difference; the TD can edit the score. | Dan answered "the other player wins"; the score treatment is a suggestion, **default, to confirm** |
| Match length | Race to N, set per round. | Dan |

## Single elimination (ADR 0004)
| Rule | Answer | Status |
|---|---|---|
| Third-place match | A setting, off by default. Needs four or more entrants. Played by the semifinal losers, at the final's length. | Dan: yes as a setting |
| Byes | A field that is not a power of two gets byes. They go to the first entrants in the supplied order (seed 1 first), and seed s meets seed P+1-s in round one, P being the next power of two. | **default, to confirm** |
| Shared places | Without a third-place match, the semifinal losers share third place; round-one losers of a bigger bracket share the places below. | **default, to confirm** |

## Round robin (ADR 0005)
| Rule | Answer | Status |
|---|---|---|
| Schedule | Every pair plays once. Rounds follow the circle method over the seed order; with an odd field one player rests each round. No double round robin yet. | **default, to confirm** (Dan has not asked for legs) |
| Ranking | Match wins; then head-to-head among the players still level, repeated on each smaller group it separates (a three-way tie is re-ranked as its own mini-table); then game difference. | Dan |
| Game difference counts | All of a player's matches, not only those against the tied players. Forfeits are left out. | Dan, 2026-12-23 (forfeit exclusion: default, to confirm) |
| After game difference | Head-to-head is not tried again; anything still level shares a place (1, 2, 2, 4). | **default, to confirm** |
| Still level | Play a tiebreak match: a play-off is `generate` with a round robin over the tied entrants, run as its own tournament. Folding its result back into the table is the TD's call. | Dan (tiebreak match; anything else is the TD's call) |
| Places before the end | A place is the current rank, provisional until every match is complete. There is a champion only when everything is complete and first place is not shared. | **default, to confirm** |
| Withdrawal | The withdrawn player forfeits every unplayed match; opponents get flagged wins. | Dan (the other player wins) |

## Double elimination (ADR 0006)
| Rule | Answer | Status |
|---|---|---|
| Shape | A winners bracket exactly like single elimination, a losers bracket, and a grand final. Nobody is out until their second loss. | standard |
| Losers-bracket byes | A player with no opponent in a losers-bracket round moves on, the same pass-through as a winners-bracket bye. | Dan: bye "earned" by position; layout is **default, to confirm** |
| Where drop-ins go | Winners-bracket losers drop in in reverse order, so players are not paired again with the side they came from. A layout choice, not a scoring rule. | **default, to confirm** |
| Grand-final reset | If the losers-bracket champion beats the undefeated winners-bracket champion in the grand final, both have one loss, so a second grand final is played. A setting (`grandFinalReset`), **on by default**. With it off, the first grand final decides. | **default, to confirm**: Dan has not yet answered; it is not about resetting data |
| Two entrants | The winners final, then a grand final between the same two (the loser has one loss), then the reset if on. | follows from the above |
| Lengths | Per winners round (`raceToByRound`), per losers round (`raceToByLosersRound`), and the grand final (`raceToGrandFinal`, default the winners final's). | Dan: length per round |
| Places | A player is out on a losers-bracket loss (a winners-bracket loss does not eliminate); the loser of the deciding grand final is out last. Places are shared within a round (for eight: 1, 2, 3, 4, 5 and 5, 7 and 7). | **default, to confirm** |
| Withdrawal | The other player wins, in either bracket. | Dan |

## Round robin groups into a bracket (ADR 0007)
| Rule | Answer | Status |
|---|---|---|
| Shape | The field is dealt into round-robin groups; the best `advance` of each go into a single or double elimination bracket (a setting, single by default). | Dan |
| Dealing into groups | Snake over the supplied order (1 to G, then G back to 1, and so on). A random order gives random groups; the caller decides. | Dan, 2026-12-23 |
| Seeding the bracket | Place first, then record: all group winners above all runners-up, and within a place by wins, then game difference, across groups. | Dan, 2026-12-23 |
| Tie across groups | Still level after that: group order. | **default, to confirm** |
| Same-group rematches in round one | Not avoided; the standard layout applies, and the TD can move anyone. | **default, to confirm** |
| When the bracket fills | Only when every group match is done, because a seed depends on every group. | **default, to confirm** |
| A tie the table cannot break at the cutoff | That seat stays empty for the TD (set a slot, or play a tiebreak match). | Dan (anything else is the TD's call) |
| One qualifier | With nothing to play, the lone qualifier is the champion. | **default, to confirm** |
| Places | Qualifiers take the bracket's places; everyone out in the groups shares the place just below them, set once the groups are done. | **default, to confirm** |
| Lengths | Group matches use `raceToGroup` (default `raceTo`); the bracket uses its own settings. | Dan: length per round |

## Later formats
Second chance is not specified yet. Swiss and ladder come much later.

Text-message notifications are a later stage, outside this package.
