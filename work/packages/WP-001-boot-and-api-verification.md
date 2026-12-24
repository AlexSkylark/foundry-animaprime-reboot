# WP-001 · Boot and API verification in Foundry v14

|                 |                                                               |
| --------------- | ------------------------------------------------------------- |
| **Lead**        | lead-quality (workers: qa-tester; foundry-engineer for fixes) |
| **State**       | done                                                          |
| **Base commit** | `bf59eba`                                                     |
| **Branch**      | shared working tree on `main`; the orchestrator commits       |
| **Depends on**  | —                                                             |

> Written ahead of time by the founding session as a worked example of a brief. Orchestrator: fill the environment details under "Decisions and context" from the owner's answer to O1, set the base commit, then dispatch.

## Goal

Make the foundation real. Everything in this repository was written from documentation and release notes and has **never been executed inside Foundry**. After this package the skeleton loads in Foundry 14.371 with a clean console, and every open question in `docs/foundry-migration.md` §6 has an observed answer written down. Every later package relies on those answers, so this one closes gate G1 together with WP-002.

## Read first

- `CLAUDE.md` — commands and non-negotiables.
- `docs/foundry-migration.md` — all of it; §6 is the list you are settling.
- `docs/architecture.md` §1 (layers), §4 (data), §7 (testing).
- `src/animaprime.mjs`, `src/config/status-effects.mjs`, `src/data/*.mjs`, `src/apps/placeholder-sheet.mjs`, `system.json`.
- `work/smoke-checklist.md` section A.

## Scope

**In**

1. `npm run build`, `npm run link`, launch Foundry, create a world on _Anima Prime: REBOOT_.
2. Run checks V1–V11 and V13 of foundry-migration.md §6. For each: what was done, what was observed (console output verbatim where relevant), the conclusion. V12 only if a legacy world copy (O2) is available; otherwise leave it open.
3. Smoke checklist section A.
4. Fixes to the skeleton needed to reach a clean console — `src/animaprime.mjs`, `src/config/`, `src/data/`, `src/apps/placeholder-sheet.mjs`, `templates/placeholder/`, `system.json`, `tools/`.
5. Update foundry-migration.md: flip the confidence mark of every claim you observed (say "observed in 14.371"), correct every claim that turned out wrong, fill §6 with an "Observed" column.

**Out**

- New features. No real sheets, no combat logic, no queries beyond the minimal probes needed for V4/V5.
- Probes are throwaway: run them from the browser console or a scratch macro; do not commit them to `src/`. If a probe is worth keeping, describe it in the Result instead.

## Acceptance

- [x] `npm run check` passes.
- [x] Loading a world shows **no errors and no deprecation warnings** from `systems/animaprime` in the console (V1) — console text pasted in the Result.
- [x] One actor of each of the 5 types and one item of each of the 9 types can be created and opened; `actor.system` / `item.system` defaults match the models (dump pasted or summarised per type).
- [x] All 13 compendium entries open and can be dragged onto an actor (V11).
- [x] All 14 conditions appear on the Token HUD with localized names in English and Portuguese and their icons; toggling sets `actor.statuses` (V2).
- [x] V3–V10 and V13 each have an observed answer in foundry-migration.md §6, or a stated reason why it could not be observed.
- [x] A short list for the orchestrator: every finding that contradicts `docs/architecture.md` or an ADR, with the affected work packages.

## Decisions and context

- **Environment (O1, answered 2026-12-22):** Foundry 14.371 desktop build, already running, started by the owner.
  - URL `http://localhost:30000`; it answered at `/setup`, with no world active and no administrator password asked.
  - Install: `%LOCALAPPDATA%\Programs\Foundry Virtual Tabletop\`.
  - User data: `%LOCALAPPDATA%\FoundryVTT`. `foundry.config.json` exists and `npm run link` was run.
  - The installation is new: no worlds, systems or modules. Create the throwaway world `animaprime-test` (title "Anima Prime TEST"). Log in as its default Gamemaster; create a user "Test Player" for A14. No passwords on either.
  - One Chrome browser is connected. GM and player at once may need separate sessions (`localhost` and `127.0.0.1` have separate cookies).
- **Limits on the owner's machine.** Do not stop or restart Foundry: the owner started it. If only a restart would help (for example the system is not listed in setup), stop and ask through the orchestrator. Do not install modules or download anything: V13 is answered from public documentation only and marked as not observed. Do not accept a licence or terms, and decline optional data sharing. Do not change Foundry's application configuration. Touch nothing in the user-data folder except through the test world.
- **Id change (orchestrator, during the package):** the package id became `animaprime-reboot` (ADR-0002). A second throwaway world, `animaprime-reboot-test` (title "Anima Prime REBOOT TEST"), replaces `animaprime-test`, which stays untouched.
- V12 stays open: no legacy world copy yet (O2).
- WP-010 and WP-011 run at the same time in the same working tree and own `src/rules/strike.mjs`, `targets.mjs`, `turn-order.mjs` and their tests. Do not edit those, `src/rules/index.mjs` or `docs/rules-spec.md`. No commits, branch switches, stashes or resets. If `npm run check` fails only in their unfinished files, say so and go on. Only this package may run `npm run build` for now.
- The machine is Windows. `npm run link` creates a junction and needs `foundry.config.json` (copy the example) or `FOUNDRY_DATA_PATH`.
- The legacy system's compendia were last saved by core 13.346, so the owner has run it on v13; a v14 install may be new to them.
- Foundry locks LevelDB packs while a world is open: `npm run build` skips pack compilation with a warning in that case. Close the world (or use `--no-packs`) when rebuilding.
- `qa-tester` drives Foundry through the browser tools. If no browser automation is available in the session, the fallback is a written step list the owner runs, with console output pasted back — slower; say so rather than guessing results.
- Known suspects, from the research: the shape of `CONFIG.statusEffects` in v14 (V2); whether `trackableAttributes` needs entries for every actor type; `documentTypes` entries needing `htmlFields`; sheet registration ids/labels.

---

## Plan

lead-quality drove Foundry through Chrome directly instead of through `qa-tester`: one browser, one world, and each answer shaped the next probe. Order: boot, id change, section A, API probes, tooling fix (`foundry-engineer`), clean rebuild, final boot. The installed client source was read to aim the probes; an answer counts as observed only if it ran.

## Result

**Environment:** Foundry 14.371, Chrome, no modules, system version 0.3.0. World `animaprime-reboot-test`, users Gamemaster and Test Player (through `127.0.0.1`). The first boot, A1 and A2 were also seen under the old id in `animaprime-test`. Everything below was observed under `animaprime-reboot`.

**Changed:**

- `system.json` (`id`, `system` of both packs), `src/config/constants.mjs` (`SYSTEM_ID`), `tools/link.mjs` (comment): new id. `npm run link` created `Data\systems\animaprime-reboot`; the old junction was checked and removed, link only.
- `tools/packs.mjs`, `tools/build.mjs`: with a world open, `npm run build` crashed (`EBUSY`, exit 1) after deleting files from the live compendium (`CURRENT` was gone). Packs are now compiled in `dist/.packs-build` and swapped in by rename; a locked pack is left untouched, with a warning and exit 0.
- No other skeleton change was needed: the first boot had a clean console.

**Verified:**

| Step | Result |
| --- | --- |
| A1 | Pass. No warning or error, id `animaprime-reboot`, version 0.3.0. |
| A2 | Pass. 5 actor types, 9 item types. |
| A3 | Pass. Both creation dialogs list all types localized, without `base`. One character made by hand; the other types were created and opened by script. |
| A4 | Pass. Units: defense 5, health 0 of 2, pools 0. Character adds focus 0 of 2; vehicle `chargeDiceMax` 10; goal all 0 / false. |
| A5 | Pass. Defaults match the models. _Resistance_ has no icon of its own and shows Foundry's bag. |
| A6 | Pass. 7 + 6 entries open; icons load; gain tables are numbers. |
| A7 | Pass. All 13 entries dragged with the mouse. Several automated drags were released before the drop and were repeated; every drop that arrived created the item. |
| A8 | Pass. 14 conditions plus _Dead_ and _Unconscious_. |
| A9 | Pass with the mouse for _Poisoned_; the other 13 toggled by script. |
| A10 | Pass. `health` offered as a bar and preselected. |
| A11 | Pass. No raw keys. _Dead_ / _Unconscious_ stay English (core strings). |
| A12 | Pass. Readable in both themes. |
| A13 | **Blocked.** The rebuild reached `dist/`; Foundry sent nothing because its server option `hotReload` is off. |
| A14 | Pass. Clean load, owned sheet opens, unowned adversity refused with a message and not updatable. |

Console of the last boot, everything matching warning, error, deprecation or our language file:

```
Foundry VTT | Loaded localization file lang/en.json
Foundry VTT | Loaded localization file systems/animaprime-reboot/lang/en.json
Foundry VTT | Prepared World Documents in 19ms
Foundry VTT | Viewing Scene QA
```

96 resources loaded, all from the local server, none failed. V1–V13: `docs/foundry-migration.md` §6. `npm run check` after the last change: lint, format, boundaries, i18n (30 keys × 2) ok, 188 tests passed, both packs compiled, exit 0.

**Findings for the orchestrator** (against the architecture and ADRs; none fixed here)

1. **ADR-0004, architecture §2–§3 · WP-013, 014, 016.** A player can write, without any query: `system` of their own combatant, `round` and `turn` of any combat, and the faces and state of their own messages after posting. Seen: a `committed` message set back to `pending` with faces changed from 1,1,1 to 6,6,6. So "recompute from the recorded faces" does not protect the dice, and a message's state cannot stop a second commit. The GM side needs its own record of what was applied; turn state is only safe in `combat.system`.
2. **ADR-0004 · WP-013.** A timed-out query does not cancel the GM's handler: handlers must tolerate a repeat.
3. **ADR-0006 · WP-016, 019.** Expiry events work. `CONFIG.ActiveEffect.expiryAction` must be `"delete"`, or a condition that expired once cannot be applied again.
4. **Architecture §4, ADR-0007 · WP-015, 016.** Core UI creates untyped (`base`) combats and combatants. Register the models for `base`, or set the type on creation.
5. **Checklist F · WP-033, 034, 036.** The player's client holds the full `system` of actors it cannot open. Hiding numbers from the DOM hides them from view, not from the browser console. The owner should know this limit.
6. **Minor.** With no manifest URL in local builds the Foundry server logs `Failed to parse URL from undefined` when a GM joins. Release builds set the URL; check it in WP-052.

**Not verified:**

- A13 / V8 hot reload: needs the owner to turn on Foundry's `hotReload` option.
- V12 legacy world: other packages. V13 Dice So Nice: read in public sources, not run.
- The `base` model for `Combat` (only `Combatant` was tried); two GMs at once; a pack rebuild while two builds run together.

Probe documents were deleted from the test world. It keeps the `T …` actors and items, _UI made_ and the scene _QA_.

**Docs updated:** `docs/foundry-migration.md` (marks, §2, §3, §5, §6), `work/smoke-checklist.md` (A8, A13).

## Gate

**Verdict:** pass with follow-ups. Done by the orchestrator, because `lead-quality` carried out the package itself.

**Checks run:** read the diff of `tools/`, `system.json` and `src/config/`; `npm run check` with the world closed: 195 tests, both packs compiled, exit 0. The junction in Foundry's `Data/systems` points to `dist`. The observations made in Foundry were not repeated.

**Follow-ups:** findings 1–5 led to ADR-0008 and to edits of ADR-0004, 0006, 0007, architecture §2–4 and the roadmap. Finding 6 is on the board.

## Acceptance by the orchestrator

2026-12-22. G1 closed. Owner told what loads, that posted rolls were editable by players, and how the design changes.
