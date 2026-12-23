# WP-037 and WP-038 · Roll dialogs and chat cards

|                 |                                                          |
| --------------- | -------------------------------------------------------- |
| **Lead**        | lead-interface                                           |
| **State**       | built, not seen in Foundry                               |
| **Base commit** | the first commit of the branch                           |
| **Branch**      | `wp/037-dialogs-chat`, in a working copy of its own      |
| **Depends on**  | WP-014, 015, 022, 031 (built) · **Blocks** 041, 043, 044 |

## Goal

Using a card looks like the proofs from the first click to the result in chat.

## Read first

- `work/ROADMAP.md` WP-037, 038 · `docs/visual-identity.md`: "Dialog", dice, G2, G7, G8, G9, G24, G28, G38 · rules-spec §4 (what a player may know), Q46 · ADR-0008, 0009 · architecture §3, §6 · Results of WP-014 (D3, D4 and the notes for 037, 038), 015, 022, 031 · `src/apps/{playing,options-dialog,opened-card,action-options,chat-cards,chat-card-context}.mjs`
- The mockups Golpe, Proeza, Manobra, Traco, GolpeRecusado, Excluir and Chat in `.local/maquetes/project/` of the main folder (read only, `e:\Projetos\animaprime-reboot`). The owner had no objections. Their character art is not for the repository.

## Scope

**In:**

- WP-037 first: one dialog for all targets of a strike or achievement, with the shared strike and focus dice; the style of the basic maneuver; traits and skills; a refused choice stays in the dialog with its reason; the confirmation before deleting.
- The total needed is shown only where the reader may know it. For a player against a hostile unit or goal, neither it nor a defense or difficulty is in the page or in what the dialog is given.
- WP-038: every kind of card in the look of the proofs: kinds of dice, lost dice, result in words, one section for each target, from the fourth on closed until clicked; conditions as chips; notes and dice of scripts.
- The buttons of a card for whoever may press them, with the state of a card that waits for its choice (`choosing`) in words.
- D4: a card that waits for its player must not slip out of sight when the sidebar is collapsed.
- A card that was opened makes the dice sound when it is rolled.

**Out:** what is computed or checked (`src/net`, `src/rules`), 3D dice (WP-044), the GM's tools (WP-040), boosts (WP-019 adds a plain button to retract one; leave a place for it).

**Files:** the six files above, their templates and styles, own tests and own keys in `lang/`. Shared components only when they lack something, with the gallery updated.

## Acceptance

- [x] `npm run check` passes in your copy
- [x] A test as a player for each dialog and card: no enemy defense, difficulty, total needed, power scale or number of wounds in the context or the page, tooltips and spoken names included
- [ ] _(one to five targets tested; nothing of the layout seen)_ One, three and five targets; long Portuguese names; the narrow sidebar, the popped-out chat, a small screen (the dialog scrolls and its button stays reachable)
- [ ] _(tested without a browser only)_ The whole way by keyboard; results not told by colour alone
- [ ] _(broken records tested; no real old message drawn)_ Old messages still draw; a message with something missing draws what it has
- [ ] _(to be seen, P17)_ A change of one message draws that message
- [x] The limits of architecture §6; next to nothing more in what every client loads
- [ ] _(steps written; no screenshots yet)_ Steps for Foundry with the expected result; then screenshots in Portuguese in `.local/wp-037/`

## Decisions and context

- Gold is the step forward, one in each window; teal is the rest.
- You work in a copy of the project of your own (`.local/wt/037`, branch `wp/037-dialogs-chat`): run the whole `npm run check` and builds there, never `npm run link`. Do not commit; the orchestrator commits and merges.
- Foundry and the browser are shared, one team at a time. Build and test without them, write the steps for Foundry into the Result, and say when you are ready to look.
- A rule that is not settled: build the plainest way, pin it with a test, and list it in the Result with a recommendation. Only the owner decides rules.

## Plan

1. **What the dialog is given** (`action-options.mjs`): dice, picture, what the reader may know of each target; `hasSecretDefense` decides before anything is copied. Outcome: a player's options hold no number of a hostile being.
2. **Dialog** (`question.mjs` the window, `options-dialog.mjs` the choices, `options-view.mjs` its content as plain values, `templates/dialogs/`, `styles/windows/options-dialog.css`). Outcome: only the body scrolls, refusal between body and buttons, whole way by keyboard.
3. **Playing** (`play.mjs`, `opened-card.mjs`): the choice is checked against the pools as they are when it is sent; a maneuver without styles rolls at once.
4. **Deleting** (`confirm-delete.mjs`, one line in `unit-sheet.mjs`).
5. **Chat cards** (`chat-card-context.mjs`, `chat-cards.mjs`, `templates/components/chat-frame.hbs`): moved out of the entry, loaded with the first card. Each kind, several targets, scripts, waiting, cancelled, old messages.
6. **D4 and the dice sound**: hooks of the chat, in `src/apps`.
7. Gallery, tests as a player, texts in both languages, sizes, steps for Foundry.

## Result

**Built.** One window for every question (`question.mjs`): the dialog before an action (`options-dialog.mjs`, its content as plain values in `options-view.mjs`) and the question before deleting (`confirm-delete.mjs`). Chat cards for all seven types (`chat-card-context.mjs`, `chat-card.mjs`), drawn by a file on demand; the entry keeps two hooks (`chat-cards.mjs`). A refused choice stays in the dialog. Pools and turn are read again when the choice is sent.

**Verified** in this copy, 2026-12-22: `npm run check`; the templates drawn once with Foundry's own Handlebars as a player in Portuguese (strike at 5 hostile targets, hostile goal, maneuver, trait; cards of a strike at 5 targets, cancelled, condition): no secret number, no raw key, tags balanced. Sizes, production build: everyone 48,466 bytes of code and 38,550 of styles; windows of a player 75,980 of code (limit 77,000, raised for this) and 30,306 of styles (limit 32,000).

**Not verified.** Nothing was seen in Foundry or a browser: no layout, focus, scrolling, popped-out window, sound or D4.

**Reviewed** by `code-reviewer` on 2026-12-22, no blocker. Fixed, with tests except for the first focus: a dialog that was cancelled still took Enter while it closed; the dialog of an opened card showed the picture of a target its card keeps unknown; a marked target that is hidden since was refused only after the dialog; the rerolls on a second waiting card went stale; the first focus could be on a button that is off; a test that could not fail. Not proven, to be watched: cards are drawn one after another, so when `chat-card.mjs` times out (10 s) each card tries again and the log waits; and a GM owns every unit, so beside a closed sidebar every waiting card stays on the GM's screen (P15).

**Choices of our own**

- Look: the lines "As built" in visual-identity (Dialog, chat cards), and the red button for deleting.
- A maneuver without styles rolls without a dialog; powers, boosts, reactions and extras are still confirmed.
- A target whose numbers the reader may not know shows words only; one the players do not see has no picture either. An enemies' goal shows a player no progress.
- Names in Cormorant as in the proofs document (the mockup has Inter). Blue sixes in trait checks only (G3; the mockup of the strike shows them).
- A strike card tells everyone how many successes power scale added or took (G38), as before; who compares them with the dice can work the scale out. The dialog and the tooltips never name it.
- The dice sound of a card that was opened comes with its roll. Rerolls stay silent, as before.
- Restoring the basic actions and "nobody answered" remain dialogs of Foundry.

**Follow-ups after the merge with WP-027** (2026-12-22): the dialog of an opened card lists the dice its script and an armed boost gave, by target where they differ, and every maneuver those of its conditions and edge; a test compares the sum with the pool that is rolled. A card that fires by itself says on the chat card what set it off, and is shown as not usable on sheet and hotbar, outside a fight too.

**With step 3 of WP-027** (2026-12-22): cards that ask. `asking.mjs` repeats a request with the answers (all forms of `useAction`, and `commitCard`), `choice-dialog.mjs` asks. A roll that waits only for what its script asks is accepted at once; not when its user is not shown it (blind), which leaves it to the GM. Sheet, row, shortcuts and the buttons of a card all go through it. The chat log follows a card that grows in it, for whoever was at the bottom. The dialog lists extra successes of scripts and boosts too.

**Reviewed again** by `code-reviewer` (2026-12-22, the changes since 9d64044): no blocker; nothing was paid or applied twice. Fixed on the page: a choice that lost against another window says so; closing the dialog after a roll says that the card waits; the answer has the state the card really has; a number is not chosen in advance; successes that change nothing are not promised; an Enter held down answers nothing. **Open, for the engine:** an answer is known by the path of its block only, so when something changes while a dialog is open (a target falls, a boost is taken back, a script is edited) it can be taken for that to another question, and a script that asked and then failed leaves its answers to the next one.

**Known limits.** D4 rests on `_lifeSpan`, a private field of Foundry: should it change, cards fade as before. It does not bring back a card after a reload. The dialog of an opened card lists dice and extra successes, not wounds or ignored resistance its script has given. A refusal that comes twice in a row is not spoken twice.

**With WP-019** (merged 2026-12-22): an armed boost says so on its card, with a teal button that takes it back; only the card's owner has it, or the GM when the unit is gone. It does not stay in sight beside a closed sidebar, as it needs no answer.

**For later.** WP-040: more buttons on a card go through `cardActions` and `QUERIES`. WP-041, 043: `question.mjs` is the window for any question with one answer. WP-044: `updateChatMessage` in `chat-cards.mjs` is where an opened card gets its dice.

**Steps for Foundry:** smoke checklist, section P.
