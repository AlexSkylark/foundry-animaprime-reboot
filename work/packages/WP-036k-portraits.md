# WP-036k · Larger portraits, a grey queue, an edge for the sidebar

|                 |                                          |
| --------------- | ---------------------------------------- |
| **Lead**        | lead-interface                           |
| **State**       | built, checked without Foundry           |
| **Base commit** | 2aac243                                  |
| **Branch**      | `wp/036k-portraits`, in `.local/wt/036b` |
| **Depends on**  | WP-036j                                  |

## Goal

The owner (2026-12-23, translated): "You can make the images in the cell bigger, and apply a bar at the left. There is no division between the sidebar and the rest of the window." Then: "I need a clearer division between the turn list and the team sections in the bar." Then: "One thing that helped in the old system is that the dividers of the cells were in the colour of the team, and in the turn list everybody was dark grey." And: "A small border at the left margin of the cell, in the cell's original colour, can be a good indicator."

After the pictures, the same day: "The pictures can stay between the two sizes, and the border of the image be in the colour of the team and thicker, but only very little. Then the border at the left is no longer needed, the image's border already does it. The current turn doesn't need painting either, the border alone does the job."

From round 6 in Foundry (WP-036j): one circle beside a number reads as one wound; the words of the stages began at another place in nearly every row; a full line covered the "1" of "10/12" and cut "Esc. +1".

## Result

| What | How |
| --- | --- |
| Portrait | 40 instead of 32 px; its line 2 px in the colour of the side everywhere, no longer red at the worst stage; the knocked out keep it. Names begin at 48 instead of 46 px |
| Wounds | Beyond what fits as circles only the drop and the number. GM up to 6 circles, up to 4 beside the button and the longest word; never closer than 7.5 px |
| Numbers | Never shrink, are covered or cut. Scale and turns move to the first line beside more than three wounds |
| Columns | Threat and word start at the same place in every row, but for the fullest ones and for a player with 7 to 9 circles. For a player nothing of it depends on the maximum |
| Lists of the sides | The line below a row is in the colour of its side |
| Queue | Rows on one dark grey with grey lines, a grey band; below it a gold line in a break of 8 px. Who acts has the same grey and only the lit border, without the glow |
| Sidebar | A gold line at the left edge, in all tabs of the open sidebar but the chat, in the free 12 px beside them |

Tried and left: portraits of 48 px; a bar of 4 px at the edge of the rows in the queue; a tinted ground or a glow for who acts; the grey without a break; a break of 14 px; a gold frame around the queue.

## Sizes

| `npm run build:prod`        | WP-036j | WP-036k | Limit  |
| --------------------------- | ------- | ------- | ------ |
| Windows of a player, code   | 86,052  | 86,239  | 87,000 |
| Windows of a player, styles | 32,637  | 32,698  | 33,000 |
| Entry, styles               | 39,574  | 39,855  | 40,000 |

## Checked

- `npm run check` and `npm run build:prod`.
- On Foundry's own `CombatTracker` in a headless browser, with made-up documents, in both languages, at 300 px: GM and player, 0 to 24 wounds with the longest words, the button and a scroll bar; the queue with one unit, with short rows, scrolling, without teams, and no queue; 900, 700 and 500 px high. The sidebar as Foundry builds it over a dark, a light and a green picture, with the fight, chat and actors, and closed.
- Every lower line that can occur (48,720 for each language, built by the real row function and template, beside a scroll bar): nothing covered, outside or cut but the last of several notes, which end in an ellipsis. `tests/apps/tracker-line.test.mjs` adds up the same with the widths of the letters.
- Contrast on the grey and of the lines: `tests/apps/level-colours.test.mjs`.

## Not checked

Nothing of this was run in Foundry: C48 and C50 to C54 of the smoke checklist. Chat and actors in the pictures are copies of their markup with Foundry's styles. No other tabs, no other browser than Edge, no screen reader.
