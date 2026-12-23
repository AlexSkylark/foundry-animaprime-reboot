# WP-036h · The tracker row the owner chose: a mix of A and B, with a line and more space

|                 |                                                                                 |
| --------------- | ------------------------------------------------------------------------------- |
| **Lead**        | lead-interface                                                                  |
| **State**       | built, checked without Foundry; the owner sees the pictures before it is merged |
| **Base commit** | f792746                                                                         |
| **Branch**      | `wp/036h-mixed-row`, in `.local/wt/036b`                                        |
| **Depends on**  | WP-036g                                                                         |

## Goal

The owner's words (2026-12-23): a mix of the two variants, playing with size and opacity of the letters for a harmonious cell, a dividing line between the cells, and more spacing. With it three findings of the fourth round in Foundry.

## Result

| What | How |
| --- | --- |
| The mix | Names in the display type of A; the word of the stage in the plain type of B, without its box and without the italic, the underline and the stroke of A; numbers strong, all else 12 px and grey, the signs fainter. "Tracker row" in `docs/visual-identity.md` |
| Line | 1 px between two units and above "Aliados", nowhere beside a band |
| Space | 53 px a row instead of 43. Name to numbers 24 px instead of 20, numbers to the next name 29 instead of 22 |
| Units in a sidebar of 900 px, both bands in sight | GM 13 instead of 16, while somebody acts; a player 14 instead of 17 |
| A cut name had no tooltip for the pointer | The button has it, not the text in it: Foundry's `button > *` lets the pointer through |
| 0.4 px between "10/12" and the threat | 4 px, with a scroll bar 3 |
| "age de novo" cut to "age …" | Where scale and turns both stand in the first line, "age de novo" and "já agiu" are in their tooltip. "já agiu" also gives way to a second word, such as "oculto no mapa" |
| Height at which the row buttons answer | All 24 px, where it was 17 to 21 |

## Contrast

|  | Panel | Under the pointer | Acting |
| --- | --- | --- | --- |
| Name and word, stages 0 to 5 | 8.28 / 9.90 / 11.13 / 8.40 / 6.36 / 5.50 | 7.00 / 8.38 / 9.41 / 7.11 / 5.38 / 4.65 | 7.19 / 8.61 / 9.67 / 7.30 / 5.52 / 4.78 |
| Numbers | 12.28 | 10.38 | 10.67 |
| Grey text | 8.75 | 7.39 | 7.60 |
| Signs, 70% of the grey | 5.10 | 4.50 | 4.57 |
| Line (not text) | 2.08 | 1.76 | 1.81 |

`tests/apps/level-colours.test.mjs` computes them from the tokens.

## Sizes

| `npm run build:prod`        | Before | After  | Limit  |
| --------------------------- | ------ | ------ | ------ |
| Windows of a player, code   | 84,124 | 84,251 | 85,000 |
| Windows of a player, styles | 31,868 | 31,786 | 32,000 |

Without WP-038c, which was merged into main meanwhile. What everyone loads and the back office are unchanged.

## Checked

- `npm run check` and `npm run build:prod`.
- In a headless browser with Foundry's own styles, at 300 px, both languages, GM and player, with and without a scroll bar: no word of a stage cut or covered.
- With a real pointer and the Tab key in that browser, on Foundry's own `TooltipManager` and our listeners: each cut name shows its tooltip, no other does; rows do not move under the pointer. The same script finds the three findings in the old source.

## Not checked

Nothing of this was run in Foundry: C29 to C33 of the smoke checklist.
