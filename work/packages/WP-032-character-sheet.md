# WP-032 · Character sheet

|                 |                                                            |
| --------------- | ---------------------------------------------------------- |
| **Lead**        | lead-interface                                             |
| **State**       | in progress                                                |
| **Base commit** | `7389f89`                                                  |
| **Branch**      | shared working tree on `main`; the orchestrator commits    |
| **Depends on**  | WP-014, 031 · **Blocks** WP-033 (it reuses the parts), 041 |

## Goal

A player opens their character and plays from it: the sheet of the proofs, with everything the legacy sheet had.

## Read first

- `work/ROADMAP.md`, WP-032 · `docs/legacy-analysis.md` §8 · the proofs in `.local/provas/pages/` (look only; nothing from them goes into the repository) · `docs/visual-identity.md`, above all §3 and G11 to G22, G38
- ADR-0009 (a window is a file of its own) · architecture §5 and §6 · the head of `src/apps/components.mjs` · Results of WP-031 and WP-014

## Scope

**In:** the roadmap entry; the loading of windows on demand after ADR-0009, as a helper every later window uses, with its build entry and printed sums; the gallery's styles out of `animaprime.css`; opening a card's sheet; dropping, sorting, adding and deleting items; the rolls and cards through `createPlay`; traits and resistances; the padlock (G11, G19); "Restore basic actions" through the operation of WP-017 (query `restoreBasics`, being built: read its package file; if it is not ready, leave the call in one place).

**Out:** the sheets of adversity, ally, vehicle and goal (WP-033, 034), but build the parts so that they can use them; item sheets (WP-035); the dialogs' look (WP-037).

**Files:** `src/apps/` (new files, and the gallery's loading), `templates/sheets/`, `styles/`, `tools/build.mjs`, own keys in `lang/`, own tests, its lines in `src/animaprime.mjs`. Not `src/net`, `src/documents`, `src/rules`, `src/data`, `src/scripting`, `packs-src`: two engine packages (016, 017) are at work there. What you need from them goes into the Result or to the orchestrator.

## Acceptance

- [ ] The sheet matches the proofs at their size, and works narrower and wider, in both languages, popped out, by keyboard
- [ ] A change of one pool draws only its counter again; an unrelated actor update draws nothing
- [ ] Locked: only the GM uses − and + and edits (G11). Open: the owner edits. What a user may not do is neither offered nor accepted
- [ ] A card that cannot be used now says why (turn, use limit, cost, knocked out), from the same checks as the dialog
- [ ] ADR-0009: nothing of the sheet is loaded before it is opened or fetched quietly; no unstyled flash; a failed load says so and can be tried again; the entry stays below 60,000 bytes (255 are left, and WP-016 and 017 are taking some: the registration must be tiny, and moving code out of the entry is welcome)
- [ ] `npm run check` passes; seen in Foundry; screenshots under `.local/wp-032/`

## Decisions and context

- Owner: only the GM edits a character sheet unless the GM releases it to the player; card names and texts are not translated; card icons 44 px; cards are used in a fight only (rules-spec Q48), a knocked-out unit uses none (Q49). Skill checks, generic roll and luck roll always work.
- A window with these components has `tag: "form"` (Foundry takes Tab and Space otherwise).
- Foundry, the browser and `dist/` belong to quality first (gate of WP-031). The orchestrator says when they are free.

---

## Plan

## Result

## Gate

## Acceptance by the orchestrator
