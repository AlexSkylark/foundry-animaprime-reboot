# Board

Single source of truth for status. Updated by the orchestrator at the end of every session and whenever a package
changes state. Details of each package: [ROADMAP.md](ROADMAP.md); briefs and results: [packages/](packages/).

States: `ready` (can start now) · `blocked` (says on what) · `in progress` · `in gate` · `done`

_Last updated: 2026-12-22 — hand-over from the founding session. Nothing has been run inside Foundry yet._

## Waiting on the owner

| # | Need | Asked | Answer |
|---|---|---|---|
| O1 | A Foundry v14 to test in | no | |
| O2 | Copy of a legacy world | no | |
| O3 | Visual proofs | no | |
| O4 | Keep id `animaprime`? (ADR-0002) | no | |
| O5 | Script language (ADR-0005) | no | |
| O6 | Rule questions Q1–Q13 | no | |
| O7 | Icon source / licence | no | |
| O8 | Hosting for releases | no | |
| O9 | Standing permission to commit | no | |

## Phase 1 — Ground truth

| WP | Title | Lead | State | Notes |
|---|---|---|---|---|
| 001 | Boot and API verification in v14 | quality | blocked: O1 | Brief already written: [WP-001](packages/WP-001-boot-and-api-verification.md) |
| 002 | Owner decisions, round 1 | orchestrator | ready | |
| 003 | Legacy world survey | engine | blocked: O2 | |

## Phase 2 — Engine

| WP | Title | Lead | State | Notes |
|---|---|---|---|---|
| 010 | Strike and achievement rules | engine | ready | No dependencies — start first |
| 011 | Turn-order state machine | engine | ready | No dependencies — start first |
| 012 | Data hardening, compendium normalisation | engine | blocked: 001, 003 | |
| 013 | Query layer | engine | blocked: 001 | |
| 014 | Action pipeline, reroll, commit | engine | blocked: 010, 011, 013, 015 | |
| 015 | Chat message sub-types | engine | blocked: 001 | |
| 016 | Combat and Combatant documents | engine | blocked: 011, 013 | |
| 017 | Actor and token lifecycle | engine | blocked: 012 | |
| 018 | Action scripts v2 | engine | blocked: O5, 003, 014 | |
| 019 | Boosts and condition effects | engine | blocked: 014, 016 | |

## Phase 3 — Interface

| WP | Title | Lead | State | Notes |
|---|---|---|---|---|
| 030 | Design system from proofs | interface | blocked: O3 | |
| 031 | Shared components | interface | blocked: 001 | Structure with provisional tokens |
| 032 | Character sheet | interface | blocked: 031, 014 | |
| 033 | Adversity, ally, vehicle sheets | interface | blocked: 031 | |
| 034 | Goal sheet | interface | blocked: 031 | |
| 035 | Item sheets | interface | blocked: 031 | Script editor after 018 |
| 036 | Combat tracker | interface | blocked: 016 | |
| 037 | Roll dialogs | interface | blocked: 014 | |
| 038 | Chat cards | interface | blocked: 015, 031 | |
| 039 | Action HUD | interface | blocked: 014, 031 | |
| 040 | GM tools | interface | blocked: 014 | |
| 041 | Settings and localization completion | interface | blocked: Phase 3 | |

## Phase 4 — Release

| WP | Title | Lead | State | Notes |
|---|---|---|---|---|
| 050 | Smoke suite and playtest script | quality | blocked: G2 | |
| 051 | Budget and API-hygiene audit | quality | blocked: G3 | |
| 052 | CI and release pipeline | quality | blocked: O8 | Draft workflows exist, never run |
| 053 | Legacy world migration rehearsal | quality | blocked: O2, G2 | |
| 054 | User documentation | interface | blocked: G3 | |

## Gates

| Gate | Condition (orchestration.md §6) | State |
|---|---|---|
| G1 | Loads clean in 14.371; open API questions settled; ADR-0002 decided | open |
| G2 | Every action type and a full round playable; rules fully tested | open |
| G3 | Every surface replaced and approved; both languages; budgets | open |
| G4 | Installable release; legacy world upgrades; owner played a session | open |

## Follow-ups and findings

_Add here anything a gate or a lead reports that is not yet a package._

- `npm install` prints a warning that install scripts of `esbuild` and `classic-level` were not run (npm 11 default).
  Both work from prebuilt binaries; no action taken.
- Markdown, JSON and Handlebars files are not covered by Prettier (`format` only targets `.mjs` and `.css`).
- `.github/workflows/*.yml` are drafts that have never run (no remote exists yet) — WP-052.
