# WP-017 · Actor and token lifecycle

|                 |                                                              |
| --------------- | ------------------------------------------------------------ |
| **Lead**        | lead-engine                                                  |
| **State**       | in progress                                                  |
| **Base commit** | `15411ea`                                                    |
| **Branch**      | shared working tree on `main`; the orchestrator commits      |
| **Depends on**  | WP-012, 014, 025 · **Blocks** WP-032 (partly), 033, 034, 053 |

## Goal

A new actor is ready to play: it has its basic actions and its token settings from the start, once each, whoever creates it.

## Read first

- `work/ROADMAP.md`, WP-017 · `docs/legacy-analysis.md` F13, F14 and §9 · rules-spec §3 (basic maneuver) and §4 (sides) · ADR-0004, ADR-0008 · architecture §3 and §6 · `src/net/README.md`
- "WP-017" in the results of WP-014 and WP-025 · `docs/visual-identity.md` G19 (_Refresh Basic Actions_ becomes a button)

## Scope

**In:** the roadmap entry, plus:

- Basic actions come from the basic pack of the actor's type, with `basicManeuver` kept, which a player's client cannot write: actors get them from the GM's client, or in another way that survives a player creating the actor. Actors that have an unmarked copy of the basic maneuver get the mark.
- "Restore basic actions" as an operation the sheets (WP-032, 033) can call; it says what it would replace and never touches a card that is not basic. No button here.
- Token defaults for each actor type, with `dispositionOf`; a new vehicle is friendly by default (WP-025: in the legacy it had no value and so was hostile).
- Renaming: check first what v14 does by itself; I18.
- Documents created together come back in arbitrary order: use `sort`.

**Out:** sheets and buttons (WP-032 to 034), migration of old worlds (WP-053).

**Files:** `src/documents/actor.mjs`, new files in `src/documents` and `src/net`, `packs-src/` (only `sort`), own tests, own keys in `lang/`, and its lines in `src/animaprime.mjs` and `src/gm.mjs`. Not `src/apps/components.mjs`, `src/apps/gallery.mjs`, `styles/`, `templates/` (WP-031), nor the files of WP-016 beyond a line in `gm.mjs`: that package is at the gate.

## Acceptance

- [ ] `npm run check` passes on the package's files; mutations of the new code against a passing control
- [ ] Creating each actor type gives the legacy defaults, with the deviations above listed
- [ ] No duplicate grants with two GMs connected, on import, on duplication, or from a compendium
- [ ] Nothing is granted to an actor that is created with cards already in it, nor inside a compendium
- [ ] What every client loads grows by next to nothing: about 400 bytes are left of 60 kB, so the work belongs in `gm.mjs` (19.2 of 25 kB)

## Decisions and context

- Only the GM edits sheets unless they allow a player to (owner). Card names and texts are not translated.
- The owner's world is not to be used; the test world is `animaprime-reboot-test`.
- Foundry, the browser and `dist/` belong to WP-031 now, then to the gate of WP-016. Write the steps for Foundry into the Result.

---

## Plan

## Result

## Gate

## Acceptance by the orchestrator
