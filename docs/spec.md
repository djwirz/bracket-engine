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

## Later formats (noted, not built)
| Rule | Answer | Status |
|---|---|---|
| Round-robin tiebreaks | Wins, then head-to-head (repeated for three-way ties), then game difference. | Dan |
| Still tied after that | The players play a tiebreak match, which the engine can generate. Anything else is the TD's call. | Dan, 2026-12-23 |
| Grand-final reset (double elimination) | If the losers-bracket champion beats the winners-bracket champion in the final, both have one loss, so a second final is played. A setting, **on by default**. | **default, to confirm**: Dan has not yet been asked in these words |

Text-message notifications are a later stage, outside this package.
