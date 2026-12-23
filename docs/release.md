# Releasing @djwirzz/bracket-engine

Decisions: [ADR 0003](adr/0003-releases-with-changesets-and-npm-trusted-publishing.md), copied from parts-bin ADR 0008. No npm token is stored anywhere. **0.1.0 is on npm** (published by hand once) and the trusted publisher is registered for `djwirz/bracket-engine`, workflow `release.yml`. The registration expires unless a CI publish succeeds within two days of saving it, so the first CI release is the proof; after that, everything comes from CI.

## Every release (after the first)
1. A PR that changes the package adds a note: `pnpm changeset`, pick patch, minor or major (before 1.0, breaking changes are minor), and write one line.
2. Merging it to `main` opens or updates a "Version packages" PR.
3. Merging that publishes to npm from CI, with provenance.
4. Consumers pin exact versions before 1.0; Dependabot opens the update PR there.
5. Check the Release run and `npm view @djwirzz/bracket-engine version`. A failed run blocks nothing and is easy to miss.

## The first publish, once (by hand, Dan's; done for 0.1.0)
The package must exist on npm before a trusted publisher can be set, so its first version goes up from a laptop. The npm account's second factor is Dan's to enter.

1. The release-prep PR (changeset, contract tests, install notes) is merged first. When Dan says go, a one-line PR removes `"private": true` (the changeset is already there) and is merged. The Release workflow opens a "Version packages" PR. Do not merge it yet.
2. From that PR's branch: `gh pr checkout <number> && pnpm install --frozen-lockfile && pnpm build && npm publish --access public`.
3. On npmjs.com, package settings, Trusted publishing, GitHub Actions: user `djwirz`, repository `bracket-engine`, workflow file `release.yml`. The configuration expires after two days without a successful CI publish, so do step 4 soon.
4. Merge the "Version packages" PR, then a small real change with a patch changeset, then merge the next "Version packages" PR. That publishes from CI and proves the registration.
5. Optional: set publishing access to "Require two-factor authentication and disallow tokens".

Before step 2, check `npm pack --dry-run`: `dist`, `LICENSE`, `README.md`, `package.json`, nothing else. CI checks this on every PR. A published version is permanent.

## Repository settings (Dan's)
- Settings, Actions: allow GitHub Actions to create pull requests.
- Settings, Rules: import `.github/rulesets/protect-main.json` (required checks "Lint, format, types, tests, build" and "Secret scan").
- Settings: automatically delete head branches.
