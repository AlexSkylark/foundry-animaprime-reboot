# WP-036o · Back and forward by a turn, and calmer headings

|                 |                                                    |
| --------------- | -------------------------------------------------- |
| **Lead**        | lead-interface                                     |
| **State**       | built, checked without Foundry                     |
| **Base commit** | 21a4275                                            |
| **Branch**      | `wp/036o-undo-buttons`, in `.local/wt/036b`        |
| **Depends on**  | WP-036n; WP-029e for the engine behind the buttons |

## Goal

The owner, 2026-12-23: the way back to a turn became too complex; "just a control to go back and redo turns, without blocking things", for the player too. Then, on the groups of the sidebar: further apart, "Aliados" as a lower heading, and all headings in the visual theme of the goals, in the colour of the group.

## Result

| Wish | Now |
| --- | --- |
| Back and forward | Two arrows at the right end of the heading "Turnos", for the GM: "Retroceder um turno", "Refazer um turno". No question, no reason, no notification; pale and disabled when there is nothing in that direction. The clocks in the rows are gone with all that belonged to them |
| For the player | "Cancelar turno" while a unit of theirs acts, as before; afterwards "Refazer turno" in its place, for as long as it can be done |
| "Retomar último turno" | Gone, for the GM too |
| Headings | Like that of the goals: sign, capitals, line, diamond; grey, blue, green, red, golden, on the ground of the rows. 27 px instead of 24 |
| "Aliados" | A lower heading: line, word, line; no sign, no diamond, no gap above it |
| Groups apart | 18 px of dark ground everywhere, no golden line. It was 8 and 10 |
| Who chooses | No golden frame: the heading lights up with the ground of the old band, and says "escolhendo quem age" |

**Whole units in a sidebar 900 px high**, with two goals: the usual fight of nine units is seen whole, as before. Of a crowd of 20, seven of whom have acted, 9, as before. At 500 px each list shows one whole unit, and three goals are whole.

## What it needs of the engine

`canGoBack`, `canGoForward`, `canRedo` (true or false) and `goBack()`, `goForward()` of the fight. The names are settled with WP-029e; built here against a stand-in. Not used any more: `canResume`, `cancelTurn` of `src/rules/turn-order.mjs`, `rewindBlocker`, `rewindTo` and the texts `ANIMAPRIME.Turn.Rewind.*`; they are the engine's to delete.

## Decisions

- **The strip on top keeps its height for the GM when it has no button,** as an empty gap in the colour of those between the groups. Without "Retomar último turno" it would come and go, and the arrows with it: a second quick click could meet "Cancelar turno". Measured in every state of a round, the arrows stand still. Only when the queue gets a scroll bar do they move, 10 px to the left; they stand 10 px apart, so none comes to lie where the other was.
- **"Ninguém mais pode agir nesta rodada" is only spoken now.** Above the golden button "Próxima rodada" it made the strip higher, and moved the arrows.
- **"Principal" and "Aliados" light up each for itself,** by the units below them that may act. By the rules allies may act only when no character can, so today it is one or the other.
- **A lit heading has the words in the place of its line,** so it is as high as the others and nothing moves; the longest one fits beside a scroll bar.
- **In a window less than 760 px high the gap shrinks,** to 5 px at 500, or the lists would lose their one whole unit.
- **The keyboard focus** stays on the arrow that was pressed and goes to the other one when it has become disabled.

## Sizes

| `npm run build:prod`        | WP-036n | WP-036o | Limit  | Left  |
| --------------------------- | ------- | ------- | ------ | ----- |
| Windows of a player, code   | 86,604  | 86,540  | 87,000 | 460   |
| Windows of a player, styles | 32,291  | 32,692  | 33,000 | 308   |
| Entry, code                 | 58,534  | 58,534  | 60,000 | 1,466 |
| Entry, styles               | 39,789  | 39,789  | 40,000 | 211   |

## Checked

- `npm run check` in its six parts and `npm run build:prod`.
- **On the real `CombatTracker` of Foundry in headless Edge,** with a stand-in for fight and server: going back to the start of the round and forward again with the keyboard; the place of the arrows in every state at 560 and 900 px; no arrows, no empty heading and no empty strip for a player.
- **The lines of the rows** at 300 px with a scroll bar, in both languages, 48,720 lower and 9,600 first lines each: nothing cut, covered or too wide. Only two words told together end in an ellipsis, less often than before, as the clock is gone.
- **Contrast,** computed in `tests/apps/level-colours.test.mjs`: names of the headings 8.67:1 or more when quiet, 5.29:1 or more when lit.
- **By eye,** at 1x and 2x: GM and player, the main side, the allies alone and the adversaries choosing, start of the round, 500 px high, both colour schemes of Foundry, English, the frame of the focus on heading, arrow and button.

## Not checked

Nothing of this was run in Foundry, nor against the engine of WP-029e: C51, C52 and C55 to C60. Not tried: popped out, another browser than Edge, a touch screen, an interface scale other than 100%, a screen reader. A player who clicks "Cancelar turno" twice quickly may meet "Refazer turno" with the second click; the turn is then as it was before.
