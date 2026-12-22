# WP-035 · Sheets of cards, traits and resistances

|                 |                                                    |
| --------------- | -------------------------------------------------- |
| **Lead**        | lead-interface                                     |
| **State**       | in progress                                        |
| **Base commit** | the first commit of the branch                     |
| **Branch**      | `wp/035-item-sheets`, in a working copy of its own |
| **Depends on**  | WP-028, 031, 032 (done) · **Blocks** 042           |

## Goal

Cards, traits and resistances are made and changed in a real window, and the GM sees beside a card's cost what it should cost.

## Read first

- `work/ROADMAP.md` WP-035 · `docs/visual-identity.md` G19, G31 (back office: cleaner, but of the same family) · `src/data/item-models.mjs` · `docs/recommended-cost.md` §1 and §2 · WP-028 (its notes for WP-035, F4) · `src/scripting/README.md`, "The recommended cost" · Gate of WP-032 (E1)
- Mockups `EdicaoGolpe`, `EdicaoManobra`, `EdicaoTraco`, `Custo`; `.local/maquetes/office.mjs`

## Scope

**In:**

- One window for the seven types of card, driven by the fields of the model, with the card as it will look beside it; the table of gains of a maneuver as six dice; use limits; range; damage type; "basic action".
- For the GM alone: `raisesFallen`, a card's mark as basic maneuver (shown, never offered for change), and the recommended cost with its lines, corrections and ticks, before and after the discount. Lines the system can only guess (`isTypical`) clearly say so. It is advice: nothing is blocked. The calculation is loaded on demand and only for a GM.
- Traits and resistances: name, rating and what else the model holds.
- **E1 of WP-032:** the window of an item on an actor is read-only for an owner while the actor's padlock is closed, offered and accepted, also through a macro or a drop. An item in the sidebar goes by Foundry's permissions.
- A place for the script (a tab for the GM) that says it follows with WP-042; no editor.

**Out:** the script editor (WP-042), converting old cards (WP-053), the sheets of actors (WP-033, 034).

**Files:** new item sheet files in `src/apps`, `templates/items`, `styles/windows`, own tests and own keys in `lang/`, the lines that register them in `src/animaprime.mjs` and `tools/build.mjs`; `placeholder-sheet.mjs` loses its item part. The styles of the back office are meant to be used again by WP-042.

## Acceptance

- [ ] `npm run check` passes in your copy
- [ ] Every field of every item model can be edited, or the Result says why not; a wrong roll or number is told beside the field and not stored
- [ ] A player's page holds nothing of the cost calculation, its corrections or the GM's marks, in the page or the context
- [ ] E1 is settled, with tests for both ways in
- [ ] What is typed is not lost when somebody else changes the item meanwhile
- [ ] Keyboard, long Portuguese words, spoken names for the dice of the table
- [ ] Budgets: the back office at most 25 kB of code and 7 kB of styles for this package, without the calculation; next to nothing in the entry
- [ ] Steps for Foundry with the expected result; then screenshots in Portuguese in `.local/wp-035/`

## Decisions and context

- Names and texts of cards are not translated, and nothing is blocked for balance. Only the GM edits, unless a sheet is released to its player.
- Script fields arrive in the models with WP-022.
- You work in a copy of the project of your own (`.local/wt/035`, branch `wp/035-item-sheets`): run the whole `npm run check` and builds there. The orchestrator commits and merges.
- Foundry and the browser are shared, and the owner uses the test world too. Build and test without them, write the steps for Foundry into the Result, and say when you are ready to look.
- Until WP-022 is merged, `src/apps/play.mjs`, the options dialog, the chat cards, `src/net`, `src/data`, `src/scripting` and `src/gm.mjs` are changing: do not edit them. What you need there goes into the Result.
- New windows are files of their own (ADR-0009). Measures, colours and proposals follow `docs/visual-identity.md`; the mockups in `.local/maquetes/project/` of the main folder (read only, `e:\Projetos\animaprime-reboot`) show them, and the owner had no objections. Their character art is not for the repository.
