# WP-036l · The GM's button "back to this turn"

|                 |                                                      |
| --------------- | ---------------------------------------------------- |
| **Lead**        | lead-interface                                       |
| **State**       | built, checked without Foundry                       |
| **Base commit** | 1c0e15a                                              |
| **Branch**      | `wp/036l-back-button`, in `.local/wt/036b`           |
| **Depends on**  | WP-036k (the queue as it looks), WP-029b (the query) |

## Goal

The owner (2026-12-23, translated): the queue of turns "is even necessary in case the GM needs to rewind the fight for any of N reasons", and "yes, undo everything, only in the current round, and it can go on". WP-029b built the way back; this is the button for it, for the GM only, on every place of the queue.

## Result

| What | How |
| --- | --- |
| Button | Last in the first line of every row of the queue, slim rows too: a clock with an arrow, 24 px. Always there, at 70% until pointed at or focused, gold under the pointer |
| Turn in progress | Has it too, as "Start this turn over" / "Recomeçar este turno" |
| No way back | Paler, `aria-disabled`; the reason stands in the tooltip and the spoken name, and a click says it in a notification |
| Players | Nothing: `queueOf` adds it for a GM only, and the fight is not even asked for the reasons |

## Decisions

- **Why the turn in progress has one.** `fight.rewindBlocker` allows it, and it is not what _Cancel turn_ does: that takes the unit out of the queue and lets its side choose again, this one undoes what the unit did and leaves it acting. Other words, so that the two are not taken for the same.
- **The place cannot go stale.** The button holds the index in `system.turn.acted`, not its position on the screen. At the click the window compares the unit of the row with the one that has the place now, and says that the fight has moved on if it is another. After that the fight asks for the blocker again and notes the `step` before its question, and the GM's client refuses an older step (WP-029b).
- **`aria-disabled`, not `disabled`:** a disabled button gets neither the focus nor the pointer, so its reason could not be read.
- **The keyboard** has its focus again after the question, as Foundry's dialog drops it. That is in `#ask`, so it also holds for the question before the fight ends.
- **Always seen** instead of only under the pointer like the other buttons of a row, because of touch.
- The least width of a name went from 4.5 to 3.2 em. It counts only where the line is full, for instance while the GM points at a row with three conditions; without it the button stood up to 15 px outside.

## Sizes

| `npm run build:prod`        | WP-036k | WP-036l | Limit  |
| --------------------------- | ------- | ------- | ------ |
| Windows of a player, code   | 86,239  | 86,884  | 87,000 |
| Windows of a player, styles | 32,698  | 32,904  | 33,000 |
| Entry, styles               | 39,855  | 39,855  | 40,000 |

There are 116 and 96 bytes left in the windows of a player.

## Checked

- `npm run check` and `npm run build:prod`.
- On Foundry's own `CombatTracker` in a headless browser, with made-up documents, in both languages, at 300 px: normal, under the pointer, by keyboard, without a way back; the focus after the question was closed, answered, and answered late; the page of a player has no button and none of its words.
- 9,600 first lines of the queue for each language, built by the real functions and template beside a scroll bar, at rest and while used: nothing covered, outside or cut but names, and the words for two states told together or beside signs, which end in an ellipsis as before. The 48,720 second lines of WP-036k again: unchanged. `tests/apps/tracker-line.test.mjs` adds up the first line too.
- `tests/apps/tracker-parts.test.mjs` and `combat-tracker.test.mjs`: a place for each turn, the reason, a place that is another's by now, nothing for a player.

## Not checked

Nothing of this was run in Foundry: C55 to C60 and N42 of the smoke checklist. In the harness the click ended at the fight; the question and the query are those of WP-029b. The tooltip in the pictures is a copy of Foundry's. No touch screen, no tracker popped out, no other browser than Edge, no screen reader.
