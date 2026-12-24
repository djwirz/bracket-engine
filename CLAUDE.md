# bracket-engine: instructions for Claude

A game-agnostic tournament formats engine, published (later) as `@djwirzz/bracket-engine`. Pure TypeScript, no dependencies. Dan (they/them) builds it in the open as part of a portfolio, for async friend-group tournaments played on the rack-clock. Read `README.md` and `docs/adr/0002-package-shape-and-derived-state.md` first.

## Status
Single elimination (ADR 0004), round robin (ADR 0005; `src/round-robin.ts`, `src/rank.ts`) double elimination (ADR 0006; `src/winners.ts`, `src/double-elimination.ts`) and round robin groups into a bracket (ADR 0007; `src/groups.ts`) are built; `generate.ts` dispatches on the config's format, and `resolve.ts`, `standings.ts`, `diff.ts` serve both. Rules are in `docs/spec.md`. Formats come one per PR, in this order: single elimination (done), round robin (done), double elimination (done), round robin groups into a bracket (done), second chance. Swiss and ladder much later. No handicaps, chips or Calcutta. Latest on npm is `0.1.1`; `0.1.0` was published by hand, `0.1.1` from CI with provenance, and later releases come from CI (`docs/release.md`).

**Checks:** `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm build`.

## Four repositories, one-way dependencies
`rack-clock` depends only on `pool-match`. `rack-tournaments` depends on this package today and is planned to depend on `pool-match` (not yet). The two packages depend on nothing. Read the siblings freely under `~/projects`; write only inside this repo.

## How we work
- Pull requests only; never push to `main`. Merged PRs are the record.
- Spec first, then one thin slice per PR. Start each slice in plan mode.
- Every decision that would be expensive to reverse gets an ADR in `docs/adr/` (format: ADR 0001), `accepted` in the PR that adds it. Supersede, never rewrite.
- `docs/spec.md` records each rule as Dan answered it, and which are only defaults to confirm. Update it in the same PR as any rule change.
- **Rules questions are Dan's to answer:** tiebreak orders, bye handling and placement, seeding details, third-place matches, grand-final reset, forfeits and withdrawals. Never settle one by analogy to another app or site; ask, and record the answer in the format's ADR or spec.
- Every PR has a "How AI was used" section: what Claude did and anything it got wrong that Dan caught.
- Commits end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`; PR bodies end with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- After opening a PR, bind it with the ccd_pr `bind_pr` tool.

## Architecture rules
- **Results are facts; the bracket is derived.** Store only config, entries, results and director overrides. Never store or mutate derived state.
- `generate(config, entries)` gives a structure; `resolve(structure, results, overrides, now)` gives state; `standings` and `diff(before, after)` are pure too.
- **Pure:** no DOM, no `Date`, no `Math.random`, no dependencies. Seeds, ids and the time come in as arguments. Lint enforces this in `src/`; the tsconfig leaves out DOM and Node types.
- **Total:** never throw on surprising input; every edit is accepted. Problems are flags on the state. The structure is always completable.
- **Game-agnostic:** no pool words. A rack is a "game"; a match is two entrants, a length (race to N, per round) and a status.
- Stored shapes carry a version (`v`). Changing one bumps it and needs a note.
- Property tests (fast-check) hold the invariants: any sequence of results and overrides yields a consistent structure; `resolve` is deterministic; no match has the same entrant twice; the structure is always completable. A new format adds its properties with it.
- Change a rule by adding a failing test first.

## Constraints
- Synthetic data only; no real names, phone numbers or personal data in code, tests or docs.
- Free tiers only; nothing here should cost money.
- Secrets never in the repo, logs or PR text. Releases use npm trusted publishing (OIDC); there is no token.
- Numbers in docs: honest estimates in words, never false precision.
