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

Then, of the pictures (2026-12-23): almost there; the cells need a light tint in the colour of their side, blue for players, green for allies, red for adversaries, and a stronger tone when it is the current turn.

Of the tint (2026-12-23): the blue more subtle and darker, the lit one a little brighter.

After that (2026-12-23): take away the strip "x is acting", and give the sections (main and allies, adversaries) a maximum height, so that they do not crush the goals below.

## Result

| What | How |
| --- | --- |
| The mix | Names in the display type of A; the word of the stage in the plain type of B, without its box and without the italic, the underline and the stroke of A; numbers strong, all else 12 px and grey, the signs fainter. "Tracker row" in `docs/visual-identity.md` |
| Line | 1 px between two units, nowhere beside a band or the heading "Aliados" |
| Tint | Green and red: 40% of a new colour of the side over base. Blue: a colour of its own, darker and weaker; by side and kind, so that a hostile ally is red. Goals have none |
| Current turn | The full colour of the side, and the golden line at the left 4 px instead of 2: in brightness alone the tones are close, as text needs both dark |
| Blue of the current turn | As bright as text allows: 2.5% lighter under the pointer instead of 3.5, and its signs a little less faint |
| Under the pointer | Brighter and greyer, not stronger in colour |
| "Aliados" | A slim green band in the colours of the achievement cards; with allies alone their band is green too, which was blue |
| Space | 53 px a row instead of 43. Name to numbers 24 px instead of 20, numbers to the next name 29 instead of 22 |
| Units in a sidebar of 900 px, both bands in sight | GM 13 instead of 16, while somebody acts; a player 14 instead of 17 |
| A cut name had no tooltip for the pointer | The button has it, not the text in it: Foundry's `button > *` lets the pointer through |
| 0.4 px between "10/12" and the threat | 4 px, with a scroll bar 3 |
| "age de novo" cut to "age …" | Where scale and turns both stand in the first line, "age de novo" and "já agiu" are in their tooltip. "já agiu" also gives way to a second word, such as "oculto no mapa" |
| The strip on top | Without "… está agindo"; only the buttons of the turn, and nothing at all for who has none. The text is still spoken, once for each turn |
| Heights | Goals as high as they need, up to 30%; the two sides share the rest, and one may use what the other leaves. "Tracker lists" in `docs/visual-identity.md` |
| Scrolling | Each side by itself, its band stays. The row that acts is brought into sight when its turn begins and when the tab opens, never else. The lists are in a part that is not drawn again, so they stay where they are scrolled |
| In sight, 8 and 10 units, 3 goals, GM, while a unit acts | 900 px: 5 and 6 whole units; 500 px: 2 and 2. All goals and the foot each time |
| Height at which the row buttons answer | All 24 px, where it was 17 to 21 |

## Contrast

| Ground                             | Stages 0 to 5                             | Numbers | Grey text | Signs | Line |
| ---------------------------------- | ----------------------------------------- | ------- | --------- | ----- | ---- |
| Goal #172F40                       | 8.28 / 9.90 / 11.13 / 8.40 / 6.36 / 5.50  | 12.28   | 8.75      | 5.10  | 2.08 |
| Goal, hover #243B4A                | 7.00 / 8.38 / 9.42 / 7.11 / 5.38 / 4.66   | 10.39   | 7.40      | 4.50  | 1.76 |
| Main, rest #0F2138                 | 9.70 / 11.60 / 13.04 / 9.84 / 7.45 / 6.45 | 14.38   | 10.25     | 5.70  | 2.44 |
| Main, hover #1D2D42                | 8.29 / 9.93 / 11.15 / 8.42 / 6.37 / 5.51  | 12.30   | 8.76      | 5.11  | 2.09 |
| Main, acting #053279               | 7.22 / 8.64 / 9.71 / 7.33 / 5.55 / 4.80   | 10.71   | 7.63      | 5.43  | 1.82 |
| Main, acting, hover #0B377C        | 6.80 / 8.14 / 9.15 / 6.91 / 5.23 / 4.52   | 10.09   | 7.19      | 5.17  | 1.71 |
| Allies, rest #0A2B29               | 8.99 / 10.76 / 12.09 / 9.13 / 6.91 / 5.98 | 13.34   | 9.50      | 5.40  | 2.26 |
| Allies, hover #183734              | 7.65 / 9.16 / 10.29 / 7.77 / 5.88 / 5.09  | 11.36   | 8.09      | 4.81  | 1.92 |
| Allies, acting #00381E             | 7.92 / 9.48 / 10.66 / 8.05 / 6.09 / 5.27  | 11.75   | 8.37      | 4.88  | 1.99 |
| Allies, acting, hover #093E25      | 7.23 / 8.65 / 9.72 / 7.34 / 5.55 / 4.81   | 10.72   | 7.64      | 4.56  | 1.82 |
| Adversaries, rest #2E1D29          | 9.47 / 11.33 / 12.73 / 9.62 / 7.27 / 6.30 | 14.05   | 10.01     | 5.62  | 2.38 |
| Adversaries, hover #3A2A34         | 8.05 / 9.64 / 10.83 / 8.18 / 6.18 / 5.35  | 11.94   | 8.51      | 5.00  | 2.02 |
| Adversaries, acting #5C141D        | 7.98 / 9.55 / 10.73 / 8.11 / 6.13 / 5.31  | 11.84   | 8.43      | 4.78  | 2.01 |
| Adversaries, acting, hover #611C24 | 7.38 / 8.83 / 9.92 / 7.49 / 5.67 / 4.90   | 10.94   | 7.80      | 4.54  | 1.85 |

Signs are 70% of the grey, in the main row that acts 80%; the line is no text. `tests/apps/level-colours.test.mjs` computes them from the tokens.

## Sizes

| `npm run build:prod`        | Main before (with WP-038c) | Mix    | Tint   | Lists  | Limit  |
| --------------------------- | -------------------------- | ------ | ------ | ------ | ------ |
| Windows of a player, code   | 84,377                     | 84,504 | 84,579 | 84,917 | 85,000 |
| Windows of a player, styles | 31,840                     | 31,758 | 31,995 | 31,970 | 32,000 |
| Everyone, styles            | 39,275                     | 39,275 | 39,389 | 39,389 | 40,000 |

## Checked

- `npm run check` and `npm run build:prod`.
- In a headless browser with Foundry's own styles, at 300 px, both languages, GM and player, with and without a scroll bar: no word of a stage cut or covered.
- With a real pointer and the Tab key in that browser, on Foundry's own `TooltipManager` and our listeners: each cut name shows its tooltip, no other does; rows do not move under the pointer. The same script finds the three findings in the old source.
- The lists: our tracker on Foundry's real `CombatTracker` and its styles in a headless browser, with made-up documents and no server. Fights of 4 and 7, 8 and 10, 1 and 10 units, one side, none; 0, 2, 3 and 12 goals; 900 and 500 px; popped out. The lists stay where they are scrolled through changed wounds, conditions and the end of a turn; the row that acts comes into sight once; Tab forward and back, no focus behind a band or an edge.

## Not checked

Nothing of this was run in Foundry: C29 to C41 of the smoke checklist. No screen reader was used, and no browser but Edge.
