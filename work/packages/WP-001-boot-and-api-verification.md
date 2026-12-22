# WP-001 · Boot and API verification in Foundry v14

| | |
|---|---|
| **Lead** | lead-quality (workers: qa-tester; foundry-engineer for fixes) |
| **State** | blocked: O1 — a Foundry v14 to test in |
| **Base commit** | _fill when opened: the initial commit_ |
| **Branch** | `wp/001-boot-check` |
| **Depends on** | — |

> Written ahead of time by the founding session as a worked example of a brief. Orchestrator: fill the environment
> details under "Decisions and context" from the owner's answer to O1, set the base commit, then dispatch.

## Goal

Make the foundation real. Everything in this repository was written from documentation and release notes and has
**never been executed inside Foundry**. After this package the skeleton loads in Foundry 14.371 with a clean console,
and every open question in `docs/foundry-migration.md` §6 has an observed answer written down. Every later package
relies on those answers, so this one closes gate G1 together with WP-002.

## Read first

- `CLAUDE.md` — commands and non-negotiables.
- `docs/foundry-migration.md` — all of it; §6 is the list you are settling.
- `docs/architecture.md` §1 (layers), §4 (data), §7 (testing).
- `src/animaprime.mjs`, `src/config/status-effects.mjs`, `src/data/*.mjs`, `src/apps/placeholder-sheet.mjs`, `system.json`.
- `work/smoke-checklist.md` section A.

## Scope

**In**

1. `npm run build`, `npm run link`, launch Foundry, create a world on *Anima Prime: REBOOT*.
2. Run checks V1–V11 and V13 of foundry-migration.md §6. For each: what was done, what was observed (console output
   verbatim where relevant), the conclusion. V12 only if a legacy world copy (O2) is available; otherwise leave it open.
3. Smoke checklist section A.
4. Fixes to the skeleton needed to reach a clean console — `src/animaprime.mjs`, `src/config/`, `src/data/`,
   `src/apps/placeholder-sheet.mjs`, `templates/placeholder/`, `system.json`, `tools/`.
5. Update foundry-migration.md: flip the confidence mark of every claim you observed (say "observed in 14.371"),
   correct every claim that turned out wrong, fill §6 with an "Observed" column.

**Out**

- New features. No real sheets, no combat logic, no queries beyond the minimal probes needed for V4/V5.
- Probes are throwaway: run them from the browser console or a scratch macro; do not commit them to `src/`.
  If a probe is worth keeping, describe it in the Result instead.

## Acceptance

- [ ] `npm run check` passes.
- [ ] Loading a world shows **no errors and no deprecation warnings** from `systems/animaprime` in the console (V1) — console text pasted in the Result.
- [ ] One actor of each of the 5 types and one item of each of the 9 types can be created and opened; `actor.system` / `item.system` defaults match the models (dump pasted or summarised per type).
- [ ] All 13 compendium entries open and can be dragged onto an actor (V11).
- [ ] All 14 conditions appear on the Token HUD with localized names in English and Portuguese and their icons; toggling sets `actor.statuses` (V2).
- [ ] V3–V10 and V13 each have an observed answer in foundry-migration.md §6, or a stated reason why it could not be observed.
- [ ] A short list for the orchestrator: every finding that contradicts `docs/architecture.md` or an ADR, with the affected work packages.

## Decisions and context

- **Environment (from O1):** _Foundry install path · user-data path · URL · how to log in as GM and as a player · world to use._
- The machine is Windows. `npm run link` creates a junction and needs `foundry.config.json` (copy the example) or `FOUNDRY_DATA_PATH`.
- The legacy system's compendia were last saved by core 13.346, so the owner has run it on v13; a v14 install may be new to them.
- Foundry locks LevelDB packs while a world is open: `npm run build` skips pack compilation with a warning in that case. Close the world (or use `--no-packs`) when rebuilding.
- `qa-tester` drives Foundry through the browser tools. If no browser automation is available in the session, the fallback is a written step list the owner runs, with console output pasted back — slower; say so rather than guessing results.
- Known suspects, from the research: the shape of `CONFIG.statusEffects` in v14 (V2); whether `trackableAttributes` needs entries for every actor type; `documentTypes` entries needing `htmlFields`; sheet registration ids/labels.

---

## Plan

## Result

**Changed:**

**Verified:**

**Not verified:**

**Docs updated:**

## Gate

**Verdict:**

## Acceptance by the orchestrator
