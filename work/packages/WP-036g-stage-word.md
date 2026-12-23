# WP-036g · The word of the stage stays, and what happens is not cut

|                 |                                           |
| --------------- | ----------------------------------------- |
| **Lead**        | lead-interface                            |
| **State**       | built, checked without Foundry            |
| **Base commit** | 1dc571f                                   |
| **Branch**      | `wp/036g-stage-word`, in `.local/wt/036b` |
| **Depends on**  | WP-036f                                   |

## Goal

Five findings of the fourth round in Foundry, all in the combat tracker at 300 px.

## Result

| Finding | What it does now |
| --- | --- |
| 1. GM: beside "Assumir", and under the pointer, a longer stage word disappeared whole | The word is always there and whole. The buttons of a row stand at the end of the first line, no longer in the second. For the GM the button _Take_ is a square with the sign "play", its words in tooltip and spoken name: numbers, "Totalmente aberto" and "Assumir" need 281 px of 248. Players keep "Assumir". Rows stay 43 px high |
| 2. The line on top cut "está agindo" | Only the name in it is cut; its tooltip has it whole |
| 3. The name of the acting row was cut early | "agindo" is only spoken there, as ground and line on top tell it, and the buttons wait for pointer or focus as in every row: 182 px for the name instead of 143. A name that is cut shows its tooltip for the keyboard too |
| 4. The stage word was the weakest text | A stroke of 2% of its size. The font file has its italic in one weight, so `font-weight` would do nothing but have the browser fake it, by an amount we cannot choose |
| 5. The icons of conditions were small and dim | 16 px instead of 14, at 90% instead of 75% |

All of it but the sign on the button and the place of the buttons is independent of variant A or B.

## Sizes

| `npm run build:prod`        | Before | After  | Limit  |
| --------------------------- | ------ | ------ | ------ |
| Windows of a player, code   | 83,803 | 84,124 | 85,000 |
| Windows of a player, styles | 31,867 | 31,868 | 32,000 |

What everyone loads and the back office are unchanged.

## Checked

- `npm run check` and `npm run build:prod`. 11 tests of the two tracker files fail on the old source, those for findings 1 and 2 among them.
- Pictures and measures from a headless browser with Foundry's own styles at 300 px, both languages, GM and player, at rest and with the buttons: all six stages beside the button, with scale, turns, conditions and numbers of two digits. No word of a stage is cut or covered.

## Known

- With the buttons in the first line up to 4 px of their 24 px of height lie under the band above the first row of a side, and as many under _Take_, which wins there.
- At 10 or more wounds of 10 or more, beside _Take_ and at the worst stage, wounds and threat touch, as before.

## Not checked

Nothing of this was run in Foundry: C15, C17 and C29 to C31 of the smoke checklist. Above all pointer, finger and keyboard, which the pictures only imitate.
