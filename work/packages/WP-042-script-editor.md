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

## Second step, 2026-12-22

`main` was merged into the branch, with WP-022 and the card windows of WP-035. Asked for by the orchestrator:

1. The editor goes into the tab "Automação" of a card's window, with one Save for all. A conflict stores nothing of the script, is told beside it, and leaves the rest usable. Who may only read keeps tabs, search and handles.
2. The window of its own goes away. An open script survives a drawing of the window and a change of tab.
3. The walk of _Power Strike_ becomes a test, without a new dependency.
4. Find out why a change in 65 blocks is slow, and mend what is ours.
5. `visual-identity.md` G32, a section in the smoke checklist, sizes in `architecture.md` §6.

## Third step, 2026-12-22

`main` at `8503d97` was merged in, with cards that fire by themselves and conditions that end by themselves (WP-027). Asked for: the field `fires` in this tab, the new values and durations with their sentences, the shipped cards as examples.

## Fourth step, 2026-12-22

On `main` at `f11c215` with step 3 of WP-027, where a card can ask for a choice when it is used. Asked for: the blocks `choose` and `chooseNumber` and the value `chosen` in the editor, in plain words, with the marks for a choice that comes after dice and for cards that fire; and three defects seen in Foundry: ticks that look ticked when they are not, buttons on two lines in the window of a trait, the broken tick on the goal's sheet. Setting the category of an adversity waits for WP-035b.

## Result

Built and checked without a browser: **ready to look**. Nothing here has been seen on a screen yet. The boxes left open above need Foundry.

### What there is

- **`ScriptEditor`** (`src/apps/script-editor.mjs`), a part that stands in any element. Left: blocks by purpose with a search, and examples. Middle: the script, each block a sentence with its controls in it. Right: what it does in words, and what the chosen thing is for. Below: undo, redo, problems.
- **In the card's window** (`src/apps/item-sheet.mjs`): loaded when a GM first opens the tab, which also makes the window 1120 × 800 where the page has room. The editor stands in the layout beside the part `script`, so no drawing of the window touches it. "Salvar carta" stores fields and script in one update, and closes.
- **Changed elsewhere meanwhile:** taken over with a message when nothing was changed here. Otherwise the GM is asked above the script and told at the foot; Save then stores the other fields only and stays open at the question. Whichever is chosen can be undone.
- **Who may only read** (a locked compendium) can use tabs, search, examples, handles and the list of keys. Blocks can be copied from there into another card.
- **What sets a card off** (`fires`): a list above the editor, for powers, reactions and extras. It is a field like all others, with the same Save and the same word about somebody else's change. The editor follows it at once: "causador" and "Ferimentos recém-sofridos" are offered only where the event has them, "alvo" not at the start of a turn or the end of a round. What does not fit any more stays, marked with the reason.
- **Durations** needed no code: "+ Termina sozinha depois de" stands in the block that gives a condition.
- **Choices.** "Escolher de uma lista" reads as its question, then "Opção 1:" with a field for the name and the blocks it runs, and "+ Outra opção". The place of the next block is told with the name of the option: "Escolher de uma lista › Fúria". "Número que o usuário escolheu" stands among the amounts, not in the requirements. A choice after dice is marked at itself with the reason, "Ir ao próximo problema" goes there, and moving it up mends it. On a card that fires neither block is offered; one that is there already is marked.
- **Examples:** 19 patterns, two of them with a choice (one of two effects; focus for strike dice), and every shipped card that has a script, read from the compendia. Only those that can run on the card are shown.
- **No line for new blocks.** A block, value or test added to the registry needs only texts (the options of a choice were the one exception, as their branches have no test): its label and summary, and one sentence under `ANIMAPRIME.ScriptEditor.About` in both languages. A test fails when that is missing.
- `ScriptWindow`, `openScriptEditor`, `storeScript`, their templates and texts are gone. What went with them: a Save that leaves the window open. Save of a card always closes.

### Speed

One change of a number with 65 blocks in the script, in jsdom, until the page stands still:

|                                                        | Before       | Now                                        |
| ------------------------------------------------------ | ------------ | ------------------------------------------ |
| Blocks in one list                                     | 482 ms       | 84 ms                                      |
| Blocks inside a loop                                   | 308 ms       | 68 ms                                      |
| Within the card's window, waiting for a frame included | not measured | 57 to 182 ms, by how busy the computer was |
| Adding a block at the end                              | 340 ms       | 355 ms                                     |

The reason: every change made the page for the whole script anew, about 130 kB with 65 lists of choices, to change one number. Making the description of the script takes 5 ms and checking it 0.1 ms, so those were not it. Now only the blocks that say something else are drawn (`changedBlocks`). 600 random steps over the saved scripts gave the same page as a new drawing each time.

Adding, moving and removing still draw the whole list, because every handle says "bloco 3 de 65" and each block carries its place. Most of that time is jsdom's own; whether it can be felt in a browser is to be measured (Q11). If it can, leaving out "de 65" is the way.

### Power Strike from nothing

In Portuguese, on a boost, in the tab "Automação". The words in quotes are on the screen.

1. Under "Antes da rolagem", press "+ Adicionar bloco". At the left: "O próximo bloco vai para: Antes da rolagem".
2. Choose "Para cada alvo". Now: "O próximo bloco vai para: Para cada alvo".
3. Choose "Alterar esta rolagem". The block reads "adicionar dados de bônus: 1"; type 2 over the 1.
4. At the right: "Antes da rolagem: para cada alvo, adicionar dados de bônus: 2."
5. "Salvar carta".

The script is the shipped one, with the default `what: "dice"` written out. The test in `tests/apps/script-view.test.mjs` goes this way by the labels on the screen. It has no page, so it does not press anything: clicks were run in jsdom only.

### Checked, and how

| What | How |
| --- | --- |
| `npm run check` | Passes |
| Whole registry, saved scripts, limits, undo, what is drawn again, no other file of `src` names the modules of the editor | Unit tests |
| One Save, conflict before and during Save, refused, problem, Cancel, locked, not loaded, opened again, player | Unit tests of the card's window with a stand-in for the editor that uses its real draft |
| The tests themselves | Faults put in on purpose: 20 in the first step, 19 in the second, 9 in the third, 8 in the fourth. Those that slipped through got tests, and all are caught now |
| Drawing, keyboard, focus, search, dragging, cutting and pasting, problems, examples, read only | jsdom with the real templates and Foundry's Handlebars, in Portuguese |
| The tab: loading, changing tabs, drawing again, focus, conflict, Save, Enter, closing, locked, player, what sets the card off | jsdom with **Foundry's own window classes** of 14.371, the real templates and the shipped cards; its server, menus, file picker and drags are stand-ins |

The jsdom runs are not in the repository, as jsdom is no dependency of the project.

### Sizes

|                    | Now                                | Limit         |
| ------------------ | ---------------------------------- | ------------- |
| Own code, minified | 23.4 kB                            | 25 kB         |
| Own styles         | 5.6 kB                             | 6 kB          |
| Entry              | 49.7 kB, the same with and without | nothing added |
| Back office        | 52.7 kB code, 13.7 kB styles       | 60 kB, 15 kB  |

### Not verified

- Anything in a browser: the look, whether long Portuguese texts fit at 860 and 1120 px, contrast, real dragging and scrolling, popped out, a screen reader, speed.
- Storing on a real server, and what the card then does.
- A card that fires, in a real fight. A card that asks, in use: the question to the player is made in WP-037.
- The three mended defects of style: read from the rules of Foundry 14.371, not looked at.

### Steps for Foundry

Section Q of `work/smoke-checklist.md`, Q1 to Q18; screenshots in Portuguese go to `.local/wp-042/`.

### For the owner: our readings

- Light, flat paper as in the mockup, not the navy of G32.
- Fields stand only in the block. At the right, instead of the same fields a second time, stands what the block is for.
- Opening the tab makes the window larger. It stays so until it is closed or changed by hand.
- A new block goes behind the chosen one, or into the one just added. At the start it goes to "Depois da rolagem".
- A card with a problem in its script may be saved, with a warning that it cannot be used until then.
- An example is added behind what the card already does and replaces nothing.
- What sets the card off stands in the tab "Automação", not with the fields of the card, as the blocks depend on it.
- The names and texts of the 19 patterns are ours.
- A choice after dice may be put there and is then marked, as with every other problem that can be put right. It is not refused at once.
- An option without a name is allowed, as the rules of the script allow it. In words it reads "[]".

### Follow-ups for others

- `src/scripting`: a problem for an option without a name would let the editor mark it. Until then the question to the player needs a name of its own for it, such as "Opção 2".
- WP-027 (turn order) and any later block: the `About` sentence in both languages.
- WP-053: the tab says that an old script is stored; it could offer to convert it there.

## Two doubts of the gate, 2026-12-22

Both were real and are mended. Shown first in jsdom or by a test that failed; not tried in Foundry.

1. **What was typed could go into another block.** A browser tells of a typed text only when the field is left. When another GM stored the same script before that, the drawing gave the field to whatever block had its place now, and a 7 meant for one block went into the new one. If the values differed, the half-typed text was lost instead. Now the editor takes in what is being typed before it looks at the other script, so it is a change like any other and the GM is asked. Who has the cursor in a field without having typed is moved to "+ Adicionar bloco" of the list, unless the block is still the same: otherwise the next number would go into a stranger.
2. **"A alteração foi recusada" could be said although all was stored**, when more was typed while the server was at work. Now it is said only when something that was sent is still to be stored just as it was sent. What was typed meanwhile keeps the window open, and the foot says "Ainda não foi salvo."

To try with two GMs: type a number and do not leave the field; the other one puts a block of the same kind before it and saves. The question must come, with the number still in its block.
