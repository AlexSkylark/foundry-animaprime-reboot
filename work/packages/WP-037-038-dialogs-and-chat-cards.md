# WP-037 and WP-038 · Roll dialogs and chat cards

|                 |                                                          |
| --------------- | -------------------------------------------------------- |
| **Lead**        | lead-interface                                           |
| **State**       | in progress                                              |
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

- [ ] `npm run check` passes in your copy
- [ ] A test as a player for each dialog and card: no enemy defense, difficulty, total needed, power scale or number of wounds in the context or the page, tooltips and spoken names included
- [ ] One, three and five targets; long Portuguese names; the narrow sidebar, the popped-out chat, a small screen (the dialog scrolls and its button stays reachable)
- [ ] The whole way by keyboard; results not told by colour alone
- [ ] Old messages still draw; a message with something missing draws what it has
- [ ] A change of one message draws that message
- [ ] The limits of architecture §6; next to nothing more in what every client loads
- [ ] Steps for Foundry with the expected result; then screenshots in Portuguese in `.local/wp-037/`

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

_To be filled in by the lead._
