# WP-039 · Cards on Foundry's hotbar, and a row of basic actions

|                 |                                                         |
| --------------- | ------------------------------------------------------- |
| **Lead**        | lead-interface                                          |
| **State**       | ready, opens when WP-032 is committed                   |
| **Base commit** | the one of WP-032                                       |
| **Branch**      | shared working tree on `main`; the orchestrator commits |
| **Depends on**  | WP-014, 016, 017, 031, 032                              |

## Goal

The owner, 2026-12-22 (translated): in the old system, buttons at the lower left of the screen were shortcuts for the cards. "Now I want to use Foundry's hotbar: make the cards draggable into the slots of the bar, becoming shortcuts to use the cards. And put the basic actions in buttons with the same layout, as a second row above the hotbar, which must blend in seamlessly with it, but only appears when the player is actively in their turn."

This replaces the column of buttons on the map (roadmap WP-039 as it was, visual-identity G29).

## Read first

- `docs/visual-identity.md` G22, G29, G35 · `docs/foundry-migration.md` · ADR-0009 · architecture §6 · `src/apps/play.mjs` (`useItem`), `src/apps/card-check.mjs`, `src/apps/windows.mjs` · legacy: `AnimaPrimeActionHUD.js`, defect D10 (`hotbarDrop` was never finished)
- Foundry's own `client/applications/ui/hotbar.mjs`, `templates/ui/hotbar.hbs` and the `#hotbar` rules of `foundry2.css`, in the installed 14.371

## Scope

**In: shortcuts**

- A card dragged from a sheet, open or locked, onto a slot becomes a shortcut there, with the card's picture and name. A click, or the number key, uses the card exactly like a click on the sheet: same checks, dialog and refusals. It also works for traits (a skill roll). Resistances are nothing to use: say so, make nothing.
- Dropping the same card twice does not make two macros. A locked bar stays locked.
- Foundry offers its own macro for any document (open its sheet): ours takes the place of it for our items on an actor. An item of a compendium or the sidebar belongs to nobody, so it keeps Foundry's.
- A card that is deleted, or that the user may no longer use: the click says so in words. A renamed card or a new picture: decide what the shortcut does, plainly, and write it down.
- Find out whether a player may create and run such a macro with Foundry's default permissions, and what a table without the permission for scripts sees. The shortcut must not need more trust than using the card does.

**In: the row of basic actions**

- A second row directly above the hotbar: same slots, size, spacing, frame, hover and fading, and the same place when the bar moves or changes size with the window, the sidebar or the interface scale. It reads as one bar of two rows. No number keys on it.
- Shown only while a unit of this user has the turn: to the owner of the acting unit; to a GM for a unit that no connected player owns. Gone the moment the turn ends, is cancelled or passes on, also after a reload or a lost connection.
- It holds the basic cards of the acting unit in the order of `sort` (a vehicle's for a vehicle), used with that unit's token. A card that cannot be used now looks so and says why, by `cardCheck`.
- Reachable and usable by keyboard, with spoken names. The card's text on hover.

**Out:** own cards as buttons of ours (they go on the hotbar), restyling Foundry's bar, the tracker (WP-036).

**Files:** new files in `src/apps`, `styles/windows/` and `templates/`, one line in `WINDOWS` of `tools/build.mjs`, the registration in `src/animaprime.mjs`, own keys in `lang/`, own tests; dragging in `src/apps/unit-sheet.mjs` if WP-032 left something open. Not `src/net`, `src/data`, `src/documents` (WP-022).

## Acceptance

- [ ] `npm run check` passes
- [ ] In Foundry, as GM and as a player, in both languages: drag, click, number key, second page of the bar, locked bar, deleted card, reload
- [ ] The row appears and goes with the turn on every page, for a character, an adversity and a vehicle; never for a player whose unit is not acting
- [ ] The two rows line up to the pixel in every width class of Foundry's bar (`sm`, `md`, `lg`, `min`, `offset`) and with another interface scale; screenshots in `.local/wp-039/`
- [ ] A change to another actor, or to a card that is not shown, draws nothing
- [ ] Budgets: about 1 kB is left of what every client loads, so all but the registration is loaded on demand; the row counts as a window of a player

## Decisions and context

- The row belongs to Foundry's bar in looks, so it follows **Foundry's** colours and sizes there, by reading its variables rather than copying values. The colour of the card's type may appear only if it does not break that unity.
- Do not replace the Hotbar class if a hook is enough: other modules use it too.
- Foundry, the browser and `dist/` have one user at a time. Ask the orchestrator first.
