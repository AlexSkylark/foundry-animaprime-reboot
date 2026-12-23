# WP-036k · Larger portraits, a grey queue, an edge for the sidebar

|                 |                                          |
| --------------- | ---------------------------------------- |
| **Lead**        | lead-interface                           |
| **State**       | built, checked without Foundry           |
| **Base commit** | 13efd0a                                  |
| **Branch**      | `wp/036k-portraits`, in `.local/wt/036b` |
| **Depends on**  | WP-036j                                  |

## Goal

The owner (2026-12-23, translated): "You can make the images in the cell bigger, and apply a bar at the left. There is no division between the sidebar and the rest of the window." Then: "I need a clearer division between the turn list and the team sections in the bar." Then: "One thing that helped in the old system is that the dividers of the cells were in the colour of the team, and in the turn list everybody was dark grey." And: "A small border at the left margin of the cell, in the cell's original colour, can be a good indicator."

From the first look at WP-036j in Foundry: one circle beside a number reads as one wound; the words of the stages began at another place in nearly every row.

## Result

| What | How |
| --- | --- |
| Portrait | 48 instead of 32 px, as high as the two lines; the row stays 53 px. 44 would cost the same width. Names have 9 px less, about one letter |
| Wounds | Beyond what fits as circles only the drop and the number. For the GM a line with the button and the longest word has circles up to 4, others up to 6 |
| Columns | Threat and word start at the same place in every row, but for the fullest ones and for a player with 7 to 9 circles. For a player nothing of it depends on the maximum |
| Lists of the sides | The line below a row is in the colour of its side |
| Queue | Rows on one dark grey with grey lines, a grey band, a bar of 4 px in the colour of the side at the left edge; below it a gold line in a break of 8 px. Who acts looks as before |
| Sidebar | A gold line at the left edge, in all tabs of the open sidebar, in the free 12 px beside them |

Tried and left: the grey alone (plain in the middle of a list, but the lit border touches the next band); a break of 14 px and a grey ground for who acts (no plainer, and the turn stands out less); on the tinted rows a small label with a break, and a gold frame around the queue (doubled with the edge of the sidebar and the lit border).

## Sizes

| `npm run build:prod`        | WP-036j | WP-036k | Limit  |
| --------------------------- | ------- | ------- | ------ |
| Windows of a player, code   | 86,052  | 86,155  | 87,000 |
| Windows of a player, styles | 32,637  | 32,996  | 33,000 |
| Entry, styles               | 39,574  | 39,918  | 40,000 |

Both sums of styles are at their limits.

## Checked

- `npm run check` and `npm run build:prod`.
- On Foundry's own `CombatTracker` in a headless browser, with made-up documents, in both languages, at 300 px: GM and player, 0 to 24 wounds with the longest words, the button and a scroll bar; the queue with one unit, with short rows, scrolling, without teams, and no queue; 900, 700 and 500 px high. The sidebar as Foundry builds it over a dark, a light and a green picture, with the fight, chat and actors, and closed.
- Contrast on the grey and of the lines: `tests/apps/level-colours.test.mjs`.

## Not checked

Nothing of this was run in Foundry: C48 and C50 to C53 of the smoke checklist. Chat and actors in the pictures are copies of their markup with Foundry's styles. No other tabs, no other browser than Edge, no screen reader.
