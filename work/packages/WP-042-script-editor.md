# WP-042 · Visual script editor

|                 |                                                                            |
| --------------- | -------------------------------------------------------------------------- |
| **Lead**        | lead-interface                                                             |
| **State**       | built, not seen in Foundry                                                 |
| **Base commit** | the first commit of the branch                                             |
| **Branch**      | `wp/042-script-editor`, in a working copy of its own                       |
| **Depends on**  | WP-018, 024, 031 (done), WP-022 (being finished) · **Blocks** 043 (partly) |

## Goal

The GM puts a card's automation together from blocks, with the mouse or the keyboard, reads in plain words what it will do, and never writes code.

## Read first

- `work/ROADMAP.md` WP-042 · ADR-0005, ADR-0009 · `src/scripting/README.md` (all of it: registry, `when` and `clause`, `summarize`, what a script means) · `docs/visual-identity.md` G31, G32 · `docs/gm-guide-abilities.pt-BR.md` and `docs/card-effects.md` for what GMs want to build
- Mockup `Automacao` in `.local/maquetes/project/` of the main folder, and `.local/maquetes/office.mjs`

## Scope

**In:**

- An editor for one script with its three slots: list of blocks, the script, and the summary in words. Blocks are added, moved, copied, removed, nested and undone by mouse and by keyboard. Fields come from the registry alone, so that a block added there needs no line here.
- Errors of `validateScript` at the block that has them, in words. A script with errors can be kept while working, but the GM sees clearly that it will not run.
- Everything a reader needs to choose: blocks grouped by what they are for, a search, and for each a sentence on what it does. Offered only where they fit (`isOffered`).
- Ready-made examples to start from: the scripts of the shipped cards and the common patterns of the guide.
- A part that opens for a script and gives back a changed one, so that it stands in the card's window (WP-035, being built) or in one of its own. Until both are merged, open it on its own and store through one small function.

**Out:** new blocks (WP-024, 027), running scripts (WP-022), the card's window and its cost (WP-035).

**Files:** new files in `src/apps`, `templates/scripts`, `styles/windows`, own tests and own keys in `lang/`, one line in `tools/build.mjs`. Not `src/scripting`: if something is missing there, say it in the Result.

## Acceptance

- [x] `npm run check` passes in your copy
- [x] Every block, value and test of the registry can be placed, filled in and read back unchanged, and every script of `tests/scripting/saved-v1.json` opens and closes without a change
- [x] _Power Strike_ can be built from nothing by following only what is on the screen; write the walk down
- [ ] A player finds no way to open it, and it loads nothing on a player's page
- [ ] A change made elsewhere to the same card is not overwritten without a word
- [ ] Keyboard alone, spoken names, long Portuguese texts, a script at the limits of `LIMITS`
- [x] Budgets: at most 25 kB of code and 6 kB of styles besides `src/scripting`; nothing in the entry
- [ ] Steps for Foundry with the expected result; then screenshots in Portuguese in `.local/wp-042/`

## Decisions and context

- The owner asked for simple language, GM only and visual programming, and wants nothing blocked for balance.
- You work in a copy of the project of your own (`.local/wt/042`): run `npm run check` and builds there. The orchestrator commits and merges.
- WP-022 is finishing how scripts are stored on a card (`system.script`, all three slots always written) in the main folder, uncommitted: read it there, do not edit it.
- Foundry and the browser are shared, and the owner uses the test world too. Build and test without them, and say when you are ready to look.

## Plan

Built by the lead alone: the parts lean on one another too much to be divided. In this order:

1. **`src/apps/script-tree.mjs`, pure.** Reads and changes a script by the paths `validateScript` uses: add, move, copy, remove, change a value for another one and keep what both have. Says why a block may not stand somewhere. Everything it knows about blocks comes from the registry.
2. **`src/apps/script-draft.mjs`, pure.** The script being worked on, undo and redo, and what happens when the stored one changes meanwhile: taken over when nothing was changed here, otherwise the GM chooses, and even then can undo.
3. **`src/apps/script-view.mjs`, pure.** What the templates draw. A block is its own sentence: the `summary` text of the registry with a control at each `{place}`. So a new block needs no line here, and the wording is the same as in the summary. A problem stands at the block and marks its control.
4. **`src/apps/script-editor.mjs`.** `ScriptEditor`, the part: is given a script, tells of each change, stands in any element. It takes over new drawings into the elements that are there (`morph.mjs`), so that focus, caret and scroll position stay. `ScriptWindow`, a window of its own around it for the GM, and `openScriptEditor(item)`, both until WP-035 takes the part in.
5. **`src/apps/script-examples.mjs`.** Patterns of the guide, written as blocks. The shipped cards are read from the compendia, so they are always what the cards really do.
6. **Templates, styles, texts** in both languages: a sentence for every block, value and test.
7. **Checks.** Every entry of the registry placed, filled in and read back; all saved scripts drawn and unchanged; the walk of _Power Strike_ as a test; limits; mutations against a passing control. The part is also run once with a DOM in Node (jsdom, in the scratchpad, no dependency of the project).

The mockup shows the fields of the chosen block a second time at the right. Here they are only in the block; at the right stands what the chosen part does, and the buttons to move, copy and delete it.

## Result

Built and checked without Foundry: **ready to look**. Nothing here has been seen on a screen yet. The boxes left open above need Foundry.

### What there is

- **`ScriptEditor`** (`src/apps/script-part.mjs`), the part. Left: blocks by purpose with a search, and examples. Middle: the script, each block a sentence with its controls in it. Right: what it does in words, and what the chosen thing is for. Below: undo, redo, problems.
- **`ScriptWindow`** and `openScriptEditor(item)` (`src/apps/script-editor.mjs`), a window of its own until the tab of the card's window has the part. `storeScript(item, script)` is the one place that writes.
- **Examples**: 15 patterns of the guide, and every shipped card that has a script, read from the compendia.
- **No line for new blocks.** A block, value or test added to the registry needs only texts: its label and summary, and one sentence under `ANIMAPRIME.ScriptEditor.About` in both languages. A test fails when that is missing.
- Nothing was missing in `src/scripting`. No file outside the list was changed.

### Power Strike from nothing

Done in Node with a DOM, on a boost, in Portuguese. The words in quotes are on the screen.

1. Under "Antes da rolagem", press "+ Adicionar bloco". At the left: "O próximo bloco vai para: Antes da rolagem".
2. Choose "Para cada alvo". Now: "O próximo bloco vai para: Para cada alvo".
3. Choose "Alterar esta rolagem". The block reads "adicionar dados de bônus: 1"; type 2 over the 1.
4. At the right: "Antes da rolagem: para cada alvo, adicionar dados de bônus: 2."
5. "Salvar automação".

The script is the shipped one, with the default `what: "dice"` written out.

### Checked, and how

| What | How |
| --- | --- |
| `npm run check` in this copy | Passes: 756 keys × 2 languages, 2322 tests |
| Together with `main` at `5bc9ba5` (has WP-022, 033 to 036) | Trial in a throwaway folder: only the `office` line of `tools/build.mjs` collides; with that line merged by hand the whole check passes, 2829 tests |
| Whole registry, saved scripts, limits, undo, changes made elsewhere, no other file of `src` mentions the editor | Unit tests; 20 mutations, the last run caught all of them. The first run missed 4, for which tests were added |
| Drawing, keyboard, focus, search, dragging, cutting and pasting, problems, conflict, examples, read only | Run in Node (jsdom) with the real templates and Foundry's Handlebars, in Portuguese. In English only this: the saved scripts are drawn without a fault and stay unchanged |
| Window: save, ask before closing, take over, not overwrite, nothing for a player | Run in Node with stand-ins for Foundry's classes, so this says nothing about Foundry's own behaviour |

These runs are not in the repository; the walk of _Power Strike_ is among them and not, as planned, a test.

### Sizes

|                                       | Now                                 | Limit         |
| ------------------------------------- | ----------------------------------- | ------------- |
| Own code, minified                    | 24,998 B                            | 25,000 B      |
| Own styles                            | 5,885 B                             | 6,000 B       |
| Entry, in the trial with `main`       | 53,377 B, the same with and without | nothing added |
| Back office, in the trial with `main` | 51,975 B code, 13,713 B styles      | 60 kB, 15 kB  |

There is no room left in the code. `ScriptWindow` is 2.4 kB of it and can go once the tab has the part.

### Not verified

- Anything in Foundry or a browser: the look, whether long Portuguese texts fit, contrast, real dragging and scrolling, a popped-out window, a screen reader.
- Storing in the real `system.script`: this branch began before WP-022.
- Shipped cards as examples: the compendia of this copy hold no scripts.
- Speed: 65 blocks needed about 0.2 to 0.5 s for a change in jsdom, which is slow. To be measured in the browser.

### Before looking

Merge `main` into the branch, keeping in `tools/build.mjs`: `office: { code: ["gallery", "item-sheet", "card-cost", "script-editor"], styles: ["gallery", "office", "script-editor"] }`. Then, as nothing opens the window yet, in the GM's console:

```js
const base = "/systems/animaprime-reboot/windows/script-editor";
document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href: `${base}.css` }));
(await import(`${base}.mjs`)).openScriptEditor(game.items.getName("NAME OF THE CARD"));
```

### Steps for Foundry

GM and player in two browsers, Portuguese, console open: no error at any step.

| # | Step | Expected |
| --- | --- | --- |
| 1 | GM opens a boost without a script | Window "Automação: …", three columns; "Esta carta não faz nada sozinha." |
| 2 | Build _Power Strike_ as above, save, reload, open | Said to be saved; the same script |
| 3 | Play that card | Two bonus dice for each target |
| 4 | Repeat step 2 with the keyboard only | Focus always visible and never lost; Tab leaves the window's parts in order |
| 5 | Drag a block from the left, another by its handle, into a loop and out; with Ctrl | A line shows the place; Ctrl copies |
| 6 | Put a block where it does not fit | It is refused in words, or goes to the part where it fits |
| 7 | Clear a required text, "Ir ao próximo problema", save | Marked at the control; saved with a warning; the card refuses to be played |
| 8 | Change the script of the same card elsewhere, first without, then with changes of one's own | Taken over with a message; then the question which one, and undo works |
| 9 | Close with changes | Asks |
| 10 | Tab "Exemplos" | Patterns and shipped cards, told in words; adding puts it behind what is there |
| 11 | Card in a locked compendium | Readable, nothing to change |
| 12 | Window narrow, popped out, both themes, a script of 60 blocks or more | Nothing cut off; typing does not lag |
| 13 | Player runs the snippet on a card of their own | Nothing opens. Without the snippet, no `script-editor` file is loaded |

### Into the tab of the card's window (WP-035)

- `const { ScriptEditor } = await openWindow("script-editor")`, for a GM only and never by a static import. Create it with `script`, `actionType`, `canEdit`, `onChange`.
- `mount(host)` in `_onRender`, again after each drawing; keep it out of `_describeParts`, as WP-035 says. `onChange` does `draft.type("system.script", editor.script)`.
- Both sides remember unsaved changes. The editor should decide about the script: call `send()` when saving, `receive(stored)` after each update, and do not save while `hasConflict`.
- The window disables every control of its form for who may only read, the handles of the blocks too. The script stays readable, but reading what a block is for then needs them enabled again, as WP-035 does for its tabs.

### For the owner: our readings

- Light, flat paper as in the mockup, not the navy of G32.
- Fields stand only in the block. At the right, instead of the same fields a second time, stands what the block is for.
- A new block goes behind the chosen one, or into the one just added. At the start it goes to "Depois da rolagem".
- A card with a problem in its script may be saved, with a warning that it cannot be used until then.
- Nothing is stored before "Salvar automação".
- An example is added behind what the card already does and replaces nothing.
- The names and texts of the 15 patterns are ours.

### Follow-ups for others

- `docs/architecture.md` §6 (sizes), `docs/visual-identity.md` G32 and `work/smoke-checklist.md` do not know of this yet.
- WP-027 and any later block: the `About` sentence in both languages.
