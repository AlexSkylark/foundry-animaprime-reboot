# WP-032 · Character sheet

|                 |                                                            |
| --------------- | ---------------------------------------------------------- |
| **Lead**        | lead-interface                                             |
| **State**       | in progress                                                |
| **Base commit** | `749b32c`                                                  |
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

Written before building, 2026-12-22. Done by the lead: the pieces share one design, and a brief would be as long as the code. `lead-quality` or a `code-reviewer` should look afterwards.

| # | Piece | Files | Outcome that can be checked |
| --- | --- | --- | --- |
| 1 | Windows on demand | `src/apps/windows.mjs`, `tools/build.mjs`, `styles/windows/` | `dist/windows/<name>.mjs` and `.css`; the build prints the sums of ADR-0009; a failed load says so, and the next click tries again |
| 2 | Out of the entry: gallery, the dialog before an action, the placeholder sheets | the same, `src/animaprime.mjs` | the entry is smaller than before |
| 3 | Draw only what changed | `src/apps/draw-changes.mjs` | a part is drawn again only when what its template gets has changed |
| 4 | Why a card cannot be used now | `src/apps/card-check.mjs` | the same functions as before the dialog, without what is about targets |
| 5 | Contents of the sheet as plain data | `src/apps/unit-parts.mjs` | tests in Node, both languages |
| 6 | The sheet | `src/apps/unit-sheet.mjs` (all units that fight), `src/apps/character-sheet.mjs`, `templates/sheets/` | every row of the acceptance |
| 7 | Looks | `styles/windows/unit-sheet.css`; shared by every window: `styles/components/window.css`, `field.css` | the measures of visual-identity §3 |
| 8 | See it in Foundry when it is free | — | screenshots in `.local/wp-032/` |

**Decisions of the lead**

- **What is registered** is a small class that is never drawn. Its `render` loads the file, puts the real sheet in its place on the document and opens that. So nothing in Foundry has to know that the sheet came late.
- **Which part to draw** is not a list of paths that has to be kept up to date: what each part's template gets is compared with what it got last time. The sheet may then listen to the whole fight, where the reasons on the cards come from, and still draws nothing while they stay the same.
- **Locked and open.** `isEditable` is the GM, or the owner while the padlock is open. Fields, pencils and bins are drawn while the padlock is open; with it closed the GM gets them with a pencil beside the padlock, so that the sheet looks as in the proof in play and need not be released to be edited.
- Pools are shown as they are stored, as the rules spend them; the defense with its conditions.

## Result

2026-12-22, by lead-interface. Built and **seen in Foundry 14.371** (Chrome, a GM and a player on two pages). Pictures for the owner, in Portuguese: `.local/wp-032/`.

**What exists**

- **Windows on demand** (`src/apps/windows.mjs`). `openWindow` loads code and styles once, within 10 s, and says so when it fails; the next click tries another address. `sheetOnDemand` is what gets registered as the sheet of a document. To add a window: its two files, a line in `WINDOWS` of `tools/build.mjs`, and its rules in `@layer system.animaprime.apps` (tested). The gallery, the dialog before an action and the placeholder sheets are loaded this way too.
- **Drawing only what changed** (`src/apps/draw-changes.mjs`), which also gives the keyboard focus back to buttons without a name.
- **The character sheet**: `unit-sheet.mjs` (all units that fight), `character-sheet.mjs` (which parts), `unit-parts.mjs` (their contents, without Foundry), `card-check.mjs` (why a card cannot be used, from `mayActNow` and `checkAction`), `templates/sheets/`, `styles/windows/unit-sheet.css`; for every window `styles/components/window.css` and `field.css`.
- **D1 to D6 of the gate of WP-031**: a button at its limit has `aria-disabled` and keeps the focus, and handlers ask `isOff`; rings of circles and chips inside; "0 / 12" starts with an empty circle; long words break; the info band gives the rerolls 188 px; tests for exactly 10 wounds.
- **`enableEdit` belongs to the GM**: `gmOnlyFields` in `system.json` for the four unit types, with a test.
- **For WP-039**: whoever owns the unit drags its cards and traits, also from a locked sheet, with Foundry's data of the item. Dropped back on a locked sheet nothing changes, and a click still uses the card.

**Seen in Foundry**

| What | Observed |
| --- | --- |
| GM and player at once | A number changed on one page appears on the other, both ways. The padlock opened by the GM turns the player's sheet into fields while it is open, and back |
| Locked sheet of a player | No −, + or fields. The server refuses `enableEdit` from a player; other fields go through on an open sheet |
| Redrawing | One pool draws only its counter; experience, the prototype token and a forced drawing draw nothing |
| Cards | Outside a fight a click says why not. In a fight every card shows its reason and its tooltip, a cost that is too high is marked, a card was used from the sheet and landed in chat. Knocked out: portrait, ribbon, cards |
| Rolls | Trait, generic and luck; the row stays marked while the dialog is open, and the focus comes back |
| Keyboard | −, + and wounds by Enter and Space keep the focus at the limit; the map and the pause stay untouched; the ring is whole on cards, traits and wounds |
| Dragging | Sorting by the handle and by the card; an item from the sidebar goes to its list and into view |
| Basic actions | Restored by the GM and by a player on an open sheet, without and with old ones to replace |
| First opening | File missing: quiet at the start, a message at the click, and the next click loads it. File 4 s late: two clicks, one window, styles in place when it appears |
| Sizes | 720 × 560, 1024 × 736, 1560 × 920, long names everywhere: nothing runs over. Minimized and back |
| Languages | Portuguese and English, both modes |
| Popped out | Styles, fonts, −/+, tabs, fields and the window of an item work, driven by script |
| Others | Somebody who may observe reads and changes tabs only; "limited" is refused by Foundry. Token without a linked actor, gallery and placeholder sheets open |

**Found while looking, and fixed**

- The line under the pointer made a card list scroll sideways, and its edge cut off the ring of the focus.
- Buttons stayed off for somebody who was given the unit while its sheet was open (tested now).
- An empty name lost the keyboard focus; so did the dialogs for restoring and deleting when they closed.
- The list of all conditions made the whole sheet scroll at its usual size.

**Checks**

| Check | Result |
| --- | --- |
| `npm run check` on a copy with the committed state and only this package's files | pass, 2214 tests |
| `npm run check` in the shared tree | **stops at i18n**, at a key of WP-022, which was being written at the time |
| Production build of that copy | 58,810 bytes for everyone, 22,510 for the GM's queries, player's windows 21,242 and 10,440, back office 8,592 and 851, `animaprime.css` 37,985 |

**Not seen:** a picture of the popped-out window (the browser tool cannot take one), Firefox and Safari, a screen reader, a phone.

**Design proposals:** G39 to G44 in `docs/visual-identity.md`.

**Readings and questions**

- The legacy system told the chat for 5 seconds when a player changed a number on a released sheet. Not built: a question for the owner.
- `exp`, `expFragment` and `concept` stay stored and not shown (accepted).
- The sheet needs the right to observe. With only "limited" Foundry refuses it, as such a player would read every number. A sheet that is already open stays, with old numbers, when that right is taken away: Foundry does so with every sheet.
- Dialogs open in the main window also when the sheet is popped out.

**Not finished here:** the rating of a trait is changed in its own window, which is a placeholder without that field until WP-035. Sorting works by dragging only, not by keyboard.

**Outside the file list, asked for by the orchestrator or needed:** `docs/architecture.md` §6 (sizes), ADR-0009 (state), `docs/visual-identity.md` (G39 to G44), `system.json` (`enableEdit`). `src/apps/play.mjs` (an answer may come without notices, as that of `restoreBasics`) went in with 43a5e86.

**For the next packages**

- WP-033/034: extend `UnitSheet`, write a layout template and pick from `parts`. `chipsPart`, `headerPart` and the pools do without what a unit lacks. The sheet for others (G26) needs a context of its own: `UnitSheet` sends every number.
- WP-035: `editItem` opens `item.sheet`; nothing to change here.
- WP-036: `cardCheck` works for the HUD as well.
- WP-037: the dialog's files are `options-dialog`; `.ap-window` and `.ap-field` are ready.

## Gate

**Verdict: pass with follow-ups** (lead-quality, 2026-12-22, commit `e424a95`, Foundry 14.371, world `animaprime-reboot-test`, Chromium). Nothing blocks WP-033 or WP-041. E1 has to be settled with WP-035, before items get real windows, and before WP-039 is accepted.

**Checks run**, on a clean copy of the commit, development build in Foundry:

| Check | Result |
| --- | --- |
| `npm run check` | passes: 51 files, 2214 tests, both packs |
| Production build | everyone 58,810 bytes (60,000) · GM's queries 22,510 (25,000) · `animaprime.css` 37,985 (40,000) · player's windows 21,242 and 10,440 (60,000 and 25,000) · back office 8,592 and 851. As the lead reports |
| Who opens it | owner and observer; "limited" and none are refused by Foundry with a text |
| What is offered | locked, owner: cards, rolls, tabs. Open: also −/+, fields, pencils, bins, restore. Observer: only tabs are on, no field |
| What is accepted, as the player, on a locked sheet, an observed one and a locked unlinked token | a dropped item, sorting, a form with a field smuggled in: nothing changes. On the open sheet they work |
| `enableEdit` from the player's console | refused for an actor, alone, with other fields, and as a whole `system`. **Accepted for an unlinked token (E2)** |
| Quick clicks as the player, 600 ms late | 5 × + on strike: 6 to 11. 4 × + on focus stop at the maximum of 4, 3 × − on threat at 0 |
| The GM closes the padlock while 8 clicks wait, 700 ms late | the rest of the clicks is dropped, the fields go. See E6 |
| Three quick clicks on "Roll Luck" | one roll |
| First opening, code missing | quiet at the start; two sheets opened: a message each. File back: the next click opens them, one window for each actor |
| First opening, styles 13 s late | both sheets give up after 10 s with the message; the next click works. The late link stays beside the new one, without effect |
| Popped out by its menu, with a change on its way; docked again, with a change on its way | every number right in both places, −/+, fields and tabs work, fonts and styles there, one window, same tab |
| What is drawn again | strike, charge or focus: its counter. Wound, knock-out: the portrait. Condition: the chips. Rating: the traits. Experience, prototype token, flag, forced drawing, same name: nothing |
| Keyboard, real keys | − at its limit keeps the focus and Tab goes on to +; 70 × Tab go through the sheet in the order it is read, no token selected, no pause. Enter on a trait opens the dialog, Escape closes it and the focus is back on the trait |
| In a fight | every card has its reason in its name; a click says it |
| Overflow by script, 720 × 560, 1024 × 736, 1560 × 880, both languages, locked and editing | ordinary content: none. Long words: E3 |
| Tags, quotes, `{{name}}` in name, race, background, traits, counter, card names and texts | shown letter by letter, nothing ran |
| Against page 1 of the proofs and the owner's changes, by eye | as drawn: column, portrait, wounds, band, pools, tabs, cards, padlock. Extras grey, type colours and icons as asked |
| Mutations of mine | 27, ten unnoticed (E5) |

**The findings of the WP-031 gate:** D1 fixed (real keys), D2 fixed (rings inside, on wounds and chips), D3 fixed ("0 / 12" has two empty circles), D5 fixed (188 px), D6 fixed (the mutation is caught). D4 is fixed in the components, but the sheet's own texts have it again: E3.

**Findings**

- **E1 · An owner can edit the items of a locked sheet through the item's own window. Medium.** `src/apps/placeholder-sheet.mjs` (`PlaceholderItemSheet` asks only for ownership); the way there is `_canDragStart` in `unit-sheet.mjs`, which rightly lets an owner drag cards from a locked sheet. _Reproduce:_ as the player, padlock closed, run what Foundry's macro of a card dropped on the hotbar runs: `foundry.applications.ui.Hotbar.toggleDocumentSheet(item.uuid)`. Change the name. _Happens:_ the window is editable, the trait is renamed. _Should:_ be read-only while the padlock is closed ("neither offered nor accepted"). Today only the name can be changed there; with WP-035 it would be ratings, costs and dice. _Suggestion:_ the item's window asks the padlock of its actor in `isEditable`. The macro was called by script, not dropped by mouse.
- **E2 · The server does not guard `enableEdit` on an unlinked token. Low.** `gmOnlyFields` in `system.json` works for `Actor`, not for what a token stores of its own (`ActorDelta`). _Reproduce:_ an unlinked token owned by a player; from their console `token.actor.update({ "system.enableEdit": true })` or `token.update({ "delta.system.enableEdit": true })`. _Happens:_ stored, seen on the GM's page. _Should:_ be refused as for the actor. It needs the console, and such an owner can write every other number that way too, so it opens the sheet and "Restore basic actions" but gives little more. The Result and the test should not claim more than it holds; a player's character has a linked token.
- **E3 · Long words without a space leave the column and the header. Low.** `styles/windows/unit-sheet.css`: `.unit-sheet__origin-text`, `.unit-sheet__words` and `.unit-sheet__origin` do not break inside a word, all three being the user's texts. _Reproduce:_ a word of 48 letters as background, personality and race. _Happens:_ the paper column scrolls sideways by 178 px at every width, the right part by 40 px at 720. _Should:_ break, as the name and the passion do.
- **E4 · A template that cannot be loaded says nothing. Low.** `sheetOnDemand` in `src/apps/windows.mjs` reports only code and styles. _Reproduce:_ take `templates/sheets/cards.hbs` away, open the sheet for the first time. _Happens:_ `render` rejects, no notice, no window. The next click after it is back works. _Should:_ show the same message as for a missing file.
- **E5 · Guards without a test. Low.** Unnoticed when removed: `viewPermission` (it keeps the numbers from somebody with "limited"), the checks in `#deleteItem`, `#editPortrait` and `#restoreBasics`, `_canDragStart`, `canOpen` of the cards, the guard of `sheetOnDemand` against replacing a sheet twice, and all of `card-check.mjs`: whether it asks `mayActNow`, and both exceptions left for the click. All of them work today.
- **E6 · Two people who change the same number at once: the later one wins. Low, a note.** Each click writes the full number. With the player's connection 700 ms slow, a GM's −5 between their clicks was lost (10, eight times +, −5, padlock closed: 14 stored). At ordinary speed it takes clicks within the same fraction of a second. The same can happen with dice an action has just spent.

**Seen on the way**

- Text typed but not yet stored is lost when somebody else changes another field of the same part (typing the profession while the GM changes the race). Changes of numbers do not touch it. Foundry's own sheets do the same.
- At 20:04:45 the GM's page logged once "Combat id … does not exist in the CombatEncounters collection" when a fight made in another Gamemaster window was deleted. Not looked into; to be looked at with C1 to C13.
- Not of this package: two tests of `tests/scripting/cost/recommend.test.mjs` ("whatever it is given") run into the limit of 5 s when the machine is busy. With unchanged code 2 of 3 runs of all tests failed so, late in the gate; the full check at its start passed. `npm run check` can fail by chance until they get a longer limit or fewer cases.
- During the session somebody else was in the same world as Gamemaster, in Foundry's own window (traits, passion, shortcuts and a fight on the unlinked "T character" of scene QA). Nothing of that was touched. With two windows of one GM open, my numbers above still came out right.

**Not verified**

- The production build inside Foundry: only its sizes, and that the class names Foundry stores survive in it. `dist/` was not changed again because of the other session.
- A drop on the hotbar by mouse, and dragging by mouse at all: the handlers were called with the data of a real drag.
- "Restore basic actions", the portrait picker and deleting by the bin: not repeated, the lead's observation stands. A file 4 s late: not repeated.
- A picture of the popped-out window, and real keys in it. Firefox, Safari, a screen reader, a phone. The light scheme. Contrast was not measured again for the sheet's own texts; they use the colours measured with WP-031.
- What a sheet does when its owner loses the right to observe while it is open: known from the Result, not repeated.

## Acceptance by the orchestrator

Accepted 2026-12-22. E1 is settled by WP-035, before cards get a real window; E2 is accepted as a limit of Foundry, to be said where the documents claim more; E3 to E5 go to WP-033; E6 is accepted.
