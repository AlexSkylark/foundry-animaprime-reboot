# WP-035 · Sheets of cards, traits and resistances

|                 |                                                    |
| --------------- | -------------------------------------------------- |
| **Lead**        | lead-interface                                     |
| **State**       | built, ready to be looked at in Foundry            |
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

- [x] `npm run check` passes in your copy
- [x] Every field of every item model can be edited, or the Result says why not; a wrong roll or number is told beside the field and not stored
- [x] A player's page holds nothing of the cost calculation, its corrections or the GM's marks, in the page or the context
- [x] E1 is settled, with tests for both ways in
- [x] What is typed is not lost when somebody else changes the item meanwhile
- [x] Keyboard, long Portuguese words, spoken names for the dice of the table
- [x] Budgets: the back office at most 25 kB of code and 7 kB of styles for this package, without the calculation; next to nothing in the entry
- [ ] Steps for Foundry with the expected result (below); then screenshots in Portuguese in `.local/wp-035/`

## Decisions and context

- Names and texts of cards are not translated, and nothing is blocked for balance. Only the GM edits, unless a sheet is released to its player.
- Script fields arrive in the models with WP-022.
- You work in a copy of the project of your own (`.local/wt/035`, branch `wp/035-item-sheets`): run the whole `npm run check` and builds there. The orchestrator commits and merges.
- Foundry and the browser are shared, and the owner uses the test world too. Build and test without them, write the steps for Foundry into the Result, and say when you are ready to look.
- Until WP-022 is merged, `src/apps/play.mjs`, the options dialog, the chat cards, `src/net`, `src/data`, `src/scripting` and `src/gm.mjs` are changing: do not edit them. What you need there goes into the Result.
- New windows are files of their own (ADR-0009). Measures, colours and proposals follow `docs/visual-identity.md`; the mockups in `.local/maquetes/project/` of the main folder (read only, `e:\Projetos\animaprime-reboot`) show them, and the owner had no objections. Their character art is not for the repository.

## Plan

Built by lead-interface in one hand; the parts share one state, so there is little to split.

1. **What is typed** (`src/apps/item-draft.mjs`, no Foundry). As in the mockups, a window has _Save_ and _Cancel_: nothing is stored while one types. The draft remembers for each field what was typed and what was stored then. Only fields that differ are stored, so a change somebody else makes to another field stays, and one to the same field is told beside it. A wrong roll or number is told and not stored.
2. **Which fields** (`src/apps/item-fields.mjs`, no Foundry). One table of rows for all types; a row shows what the model has. A test compares it with `src/data/item-models.mjs`, so a new field cannot be forgotten.
3. **The windows** (`src/apps/item-sheet.mjs`, `templates/items/`): `CardSheet` for the seven types of card, `TraitSheet` for traits and resistances. The page is redrawn part by part; the fields are never redrawn while one types.
4. **The recommended cost** (`src/apps/card-cost.mjs`, a file of its own with the calculation, loaded only for a GM): the box beside the card, the tab with lines, corrections, ticks and additions.
5. **E1**: `isEditable` of both windows asks the padlock of the actor, and the window is drawn again when the padlock changes. Read-only means no fields at all; storing is refused as well.
6. **Styles of the back office** (`styles/windows/office.css`), one file for this window and the script editor.
7. Registration, build and its sums; `placeholder-sheet.mjs` without items; words in both languages; tests; steps for Foundry.

Outcomes to check: every line of the acceptance, by a test where a page is not needed.

## Result

Built and tested without Foundry. **Nothing has been seen in Foundry or a browser yet**: looks, the keyboard, popped-out windows and other people's changes are only reasoned and tested in parts.

| What | Where |
| --- | --- |
| The windows `CardSheet` (860 × 720) and `TraitSheet` (360 wide) | `src/apps/item-sheet.mjs`, `templates/items/` |
| Which fields there are, for every type at once | `src/apps/item-fields.mjs` |
| What is typed and not stored | `src/apps/item-draft.mjs` |
| The recommended cost with corrections, ticks and additions | `src/apps/card-cost.mjs`, a file only a GM's client loads |
| Styles of the back office | `styles/windows/office.css`: `.office…` for every such window, `.item-…` for this one |

| Check | Result |
| --- | --- |
| `npm run check` in this copy | passes, 2343 tests, 87 of them new |
| The same tests on a trial merge with `main` (1083ef4, with WP-022) | pass, 2574 tests; boundaries, words and production build too |
| Every template, every type, as player and GM, to change and to read, with Foundry's Handlebars | valid; texts escaped, ids unique, every `aria-describedby` finds its text; a player's page holds none of the GM's words |

| Production build, bytes | This copy | Merged with `main` | Limit |
| --- | --- | --- | --- |
| Entry | 60,219 (+688) | 53,751 (+609) | 60,000 |
| Back office code, with the gallery's 8,592 | 25,939 | 26,289 | this package 25,000; it takes about 17,300 |
| Back office styles, with the gallery's 851 | 7,828 | 7,828 | this package 7,000; it takes 6,977 |
| `src/scripting/cost` | 25,331 | 25,294 | 30,000 |

Alone, this branch is 219 bytes above the limit of the entry. Merged it is far below, as WP-022 took more out than this puts in. `office.css` has 23 bytes left of this package's share: WP-042 should bring its own rules in a file of its own or count them as its own.

**Every field can be changed**, except these: `basicManeuver` is shown to the GM and never offered (scope); `script` is WP-042; the three old script fields are WP-053, and the tab only says when there is something in them; `costing` has its tab, but is not stored yet (below). A test compares the list with the models, so a new field fails it until it is placed.

**E1 is settled.** `isEditable` of both windows asks the padlock. Offered: closed, there are no fields and no Save. Accepted: saving, sorting (Foundry stores the new place through an open window), icon, faces and cost all ask again. A macro of the hotbar opens the same window. Items in the sidebar, in packs and on goals go by Foundry. As with the sheet, an owner's console can still write what Foundry lets an owner write.

**Limits**

- A popped-out window that is closed by the browser loses what was typed: there is nowhere left to ask.
- Two fields changed by two people both stay. The same field: it is told beside it, with a button to take the other one; saving keeps yours.

### What is needed from lead-engine

1. **`costing` in the seven models of cards.** Until then the tab says that ticks, corrections and additions last until the window closes. As soon as the field is there it is stored and the notice goes, with no change here. All with empty defaults:

   ```js
   costing: SchemaField({
     added: [{ effect, amount, who, as, everyTarget, often, note }],
     corrected: [{ line, amount, as, often }],
     ticked: [id],
     moment: "often" | "sometimes" | "rarely", // initial "often"
     targets: Number | null,
   });
   ```

   Also `costing` in `gmOnlyFields` of the seven types in `system.json`. The page does not show it to players, but like every field of an item it reaches the browser of who may see the item: hidden, not secret.

2. **`system.category` of an adversity** (`common`, `subBoss`, `boss`, `majorBoss`). Without it no discount is taken off; the window already asks for it.

Both are there now: see "The engine's half" at the end.

### How WP-042 puts its editor in

- The tab is the part `script`: `templates/items/script.hbs`, its content from `_describeParts().script`, only there for a GM. Load the editor as `card-cost` is loaded, with `openWindow("script-editor", "office")`, or with a styles file of its own.
- Give it the script, the type of the card, whether it may be changed, and one function to call with the new script. That one does `this.#draft.type("system.script", script)` and `this.#drawSoon()`. Preview, cost, Save, the question before closing and the notice about somebody else's change then work by themselves.
- A part is drawn again whenever its content changes. An editor that keeps its own page must therefore stay out of `_describeParts` and be put into the part in `_onRender`.
- To use again: `.office__row`, `__field`, `__box`, `__label`, `__panel`, `__tick`, `__link`, `__mark`, `__problem`, `__hint`, `__title`, and `.ap-button--plain`.

### For the merge

`tools/build.mjs`, function `measure`: both sides add lines above the `return`; keep both. In the trial everything else merged by itself.

### Readings, for the owner to correct

- Nothing is stored until Save. Save stores and closes; Enter in a field of one line saves too. Closing with something unsaved asks.
- Who may not change a card sees it as on the sheet, with what the card itself does not say. Opening needs "observer".
- `key` of a power is called "Palavra-chave" and explained as a note; nobody found out what it was for.
- 99 targets means all, as before. The field says so.
- "Usar custo" stands in the tab for the cost, not at the foot. It only fills in the field.
- The window of a trait also has the picture.
- Old scripts are only announced, not shown.
- A guess is marked by a line at its side and the words "Palpite: só se sabe em jogo", and counted beside the cost.

### Steps for Foundry

A GM and a player in two browsers, Portuguese, a character of the player with a strike, a maneuver, a boost and a trait. Console open: no error at any step.

| # | Step | Expected |
| --- | --- | --- |
| 1 | GM opens a strike of the sidebar | 860 × 720, thin red band, tabs Carta, Automação, Custo; the card beside the fields |
| 2 | Type name, dice, limit, range, damage | The card beside follows; the cursor does not jump; "Ainda não foi salvo." at the foot |
| 3 | Dice "2x", leave the field; then Save | Told below the field, spoken; the window stays open and the field gets the focus; nothing stored |
| 4 | Correct it, press Enter | Stored, window closed; open again: all there |
| 5 | Type something, click an empty spot, press Esc | Question, and no main menu of Foundry; "Continuar editando" keeps window and text, "Descartar" closes. With the cursor in a field Esc does nothing: that is Foundry's |
| 6 | Maneuver: click faces, then Tab and Space | Nada, Golpe, Carga in turn; focus stays on the face; its name is spoken with the result |
| 7 | Boost: tick two types; power, reaction, achievement, extra: look | Every field of the type, none of another |
| 8 | Tab Custo of a card with a card script | Lines with points, sum, guesses marked; same number as in the box beside the card |
| 9 | Correct a line, tick, add by hand, one amount "x" | Sum follows; "x" is told; notice that it is not kept yet |
| 10 | "Usar custo" | Cost field and card show it, not stored before Save |
| 11 | Player, padlock closed, macro of an own card from the hotbar, or `foundry.applications.ui.Hotbar.toggleDocumentSheet(uuid)` | The card to read: no field, no Save, no tab |
| 12 | GM opens the padlock while that window is open | Fields appear |
| 13 | Player types; GM closes the padlock, opens it again | Notice at the foot; then the text is back in its field |
| 14 | Player types a cost; GM changes the damage type, then the cost | Damage follows and the cost stays; then the notice with the GM's number and "Usar o da outra pessoa" |
| 15 | Player's page: search the window for "custo recomendado", "costing", "nocaute" | Nothing; `card-cost.mjs` not in the network list |
| 16 | With text typed, sort the item on the sheet | New place stored, text still typed, window open |
| 17 | GM deletes the item with text typed | Window closes without a question |
| 18 | Trait and resistance | 360 wide, as high as needed; name, value, Save |
| 19 | Window 480 wide; long words; popped out | One column, nothing cut, no sideways scroll; styles there, everything works |
| 20 | Whole window by keyboard | Every control reached and seen; focus not lost after a change |

Then screenshots of 1, 3, 6, 8, 9, 11, 14, 18 and 19 into `.local/wp-035/`.

### The engine's half

Not seen in Foundry.

- **`system.costing`** is on the seven models of cards, in the shape asked for, and GM only as `script` is. Anything stored there that makes no sense falls back to empty when it is loaded, so it cannot break a card; a card without the field gets the empty one. What the window writes comes back unchanged. Both were tried with Foundry's own cleaning in Node. The window needed no change: ticks and corrections are stored from now on, so the notice in step 9 above is not expected any more.
- **`system.category`** of an adversity: `common` (at first), `subBoss`, `boss`, `majorBoss`. In `gmOnlyFields`, which is enough to keep a player from changing it. It does not keep it from being read in the console: like every field of an actor it reaches the browser of whoever may see the actor. No page of ours shows it to a player. On its sheet the GM reads it beside the name (G25) and chooses it, beside the side, while the sheet is edited; a player's sheet never has it.
- **`gm.mjs`** was at 25,114 bytes. WP-027 solved the same with `waiting-cards.mjs` and `checks.mjs`, and that is what stayed after the merge.
- **`goalTokensInFight(combat)`** in `units.mjs` gives all tokens of each goal in a fight, and the tracker uses it. One difference: a goal hidden on one scene of a fight and visible on another is now shown to players.
