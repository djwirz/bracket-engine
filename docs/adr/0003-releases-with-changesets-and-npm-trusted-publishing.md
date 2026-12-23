# ADR-0003: Releases with Changesets and npm trusted publishing

- Status: accepted
- Date: 2026-12-23

## Context
This package is meant to be consumed by `rack-tournaments` as a public npm package. The same question was settled for `@djwirzz/tokens` in parts-bin (its ADR 0008, 2026-12-15); the decision is copied here rather than re-argued. npm trusted publishing is configured on a package's settings page, so the package has to exist first; it checks the repository and workflow file name; and an unused configuration expires after two days.

## Options considered
1. **Changesets with trusted publishing** (as parts-bin).
2. **A version tag pushed by hand.** Less machinery; no review step and no changelog.
3. **Staged publishing with a maintainer's approval.** Strongest; Changesets doesn't publish that way.

## Decision
Option 1: each PR that changes the package adds a changeset note; a bot opens a "Version packages" PR; merging it publishes from `.github/workflows/release.yml` through GitHub OIDC. No npm token is stored anywhere. The scope is public, `@djwirzz`. The first version is published by hand once (`docs/release.md`).

## Why
It is the machinery Dan already runs and understands, and it gives each release a visible step, a changelog and a provenance attestation.

## Consequences
- The workflow's file name (`release.yml`) is part of the npm registration. Renaming it breaks publishing until the registration is redone.
- `package.json` stays `"private": true` until the first-release PR removes it. That is what keeps "no release yet" true; the release workflow cannot publish a private package.
- The repository must allow Actions to create pull requests. `repository.url` must match the GitHub repository exactly.
- A failed Release run blocks nothing, so after each "Version packages" merge, check the run and `npm view @djwirzz/bracket-engine version`.
- Differences from parts-bin: one package, not a workspace.
