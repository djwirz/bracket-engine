# Decisions

Why bracket-engine works the way it does, and what is still waiting on the organiser, Dan. Every decision that would be expensive to reverse has an ADR (architecture decision record) in [docs/adr](adr). A decision is never rewritten; a new one supersedes it. The rule-by-rule answers are in [spec.md](spec.md).

## The decisions

| ADR | In one line |
|---|---|
| [0001](adr/0001-record-architecture-decisions.md) | Decisions are written down, one short file each. |
| [0002](adr/0002-package-shape-and-derived-state.md) | Results are facts; the bracket is worked out from them every time. Pure functions, no dependencies, no clock, no randomness, never throws, so a director can fix anything. |
| [0003](adr/0003-releases-with-changesets-and-npm-trusted-publishing.md) | Releases go out from CI with a changeset and npm trusted publishing: no token is stored anywhere. |
| [0004](adr/0004-single-elimination.md) | Single elimination: byes, seeding layout, forfeits, places. |
| [0005](adr/0005-round-robin.md) | Round robin: the schedule and how ties are broken (wins, head-to-head, game difference). |
| [0006](adr/0006-double-elimination.md) | Double elimination: one pairing rule for both brackets, a second grand final that is skipped when not needed. |
| [0007](adr/0007-groups-into-a-bracket.md) | Groups into a bracket: snake-dealt groups, qualifiers seeded place first, then record. |

Not built, on purpose: handicaps, chips, Calcutta. Second chance is next but waits for its rules to be answered. Swiss and ladder come much later.

## Answered by Dan

Forfeit means the other player wins. Entries are in the order given and are random unless earned. A third-place match and a grand-final reset are settings. Players still tied get a tiebreak match; anything else is the director's call. Game difference counts all of a player's matches. Groups are dealt snake-wise, and the bracket is seeded place first, then record.

## Waiting for Dan

These are defaults the engine uses until they are answered. Each is a yes or no: "yes" keeps it as it is, and "no" is a change to the rule with its own test. When answered, the line in [spec.md](spec.md) changes from "default, to confirm" to the answer.

**Any format**
1. A forfeit is left out of game difference, and the director can edit the score. Keep?

**Single elimination**

2. Byes go to the first entrants in the order given (seed 1 first), and seed *s* meets seed *P*+1−*s* in round one. Keep?
3. Without a third-place match, the semifinal losers share third place, and round-one losers of a bigger bracket share the places below. Keep?

**Round robin**

4. Every pair plays once (no double round robin); with an odd field one player rests each round. Keep?
5. After game difference, head-to-head is not tried again; anything still level shares a place (1, 2, 2, 4). Keep?
6. Places are provisional until every match is done, and there is a champion only when first place is not shared. Keep?

**Double elimination**

7. A player with no opponent in a losers-bracket round moves on, like a bye. Keep?
8. Winners-bracket losers drop in reversed, so players are not paired again with the side they came from. Keep?
9. The grand-final reset (a second grand final if the losers-bracket champion wins the first) is on by default. It is not about resetting data: with it off, the first grand final decides. Keep it on?
10. A player is out on a losers-bracket loss; places are shared within a round (for eight: 1, 2, 3, 4, 5 and 5, 7 and 7). Keep?

**Groups into a bracket**

11. A tie across groups after place, wins and game difference falls to group order. Keep?
12. Players from the same group are not kept apart in round one (the director can move anyone). Keep?
13. The bracket fills only when every group match is done. Keep?
14. With one qualifier and nothing to play, that qualifier is the champion. Keep?
15. Everyone out in the groups shares the place just below the qualifiers. Keep?

## How to answer

Tell whoever is working on the package ("keep 1, 2, 3; change 9 to off by default") and the answers are recorded in [spec.md](spec.md) in the same pull request that changes any behaviour, with a failing test first.
