# WP-036n · The calmer cell

|                 |                                                      |
| --------------- | ---------------------------------------------------- |
| **Lead**        | lead-interface                                       |
| **State**       | built, checked without Foundry                       |
| **Base commit** | 4c80fff                                              |
| **Branch**      | `wp/036n-calmer-cell`, in `.local/wt/036b`           |
| **Depends on**  | WP-036k (portraits, grey queue), WP-036l (the clock) |

## Goal

The owner, 2026-12-23, for GM and player: the threat numbers and the word of the stage are one label; it stands further left, and many wounds may push it; the cell looks cluttered, so more space between the blocks of the sidebar, between the lines of a cell and around it, with smaller type if needed.

## Result

| Wish | Before | Now |
| --- | --- | --- |
| One label | Numbers and word in two columns, up to 26 px apart | "▼ 4/10 Exposto", 4 px apart. Player: "▼ 4" of a friend, "▼ Exposto" of an enemy |
| Further left | At 75 px from the start of the line, always | At 58 px for up to three circles; the fourth pushes it by 10 px, each further one by 12 |
| Blocks apart | Main side, allies, adversaries and goals touched; 8 px below the queue | 8 px of the dark ground between them, 10 below the queue. "Aliados" has a band as high as the others instead of a small strip |
| Air in the cell | 53 px high: 2 px above and below, none between the lines | 61 px: 5 above and below, 2 between the lines; 6 px at the sides instead of 4. No line below the last unit of a block |
| Type | Name 19, numbers 14, word 12 bold | Name 18, numbers 13, word 12 in weight 500: one bold thing in each line |

**Whole units in a sidebar 900 px high**, with two goals: the usual fight of nine units is seen whole, before and after. Of a crowd of 20, seven of whom have acted, 9 instead of 11.

## Decisions

- **Three circles, not four, have one place.** Units can take 2 wounds unless their sheet says more. Room for four would put the label 10 px further right for all.
- **The word is no longer bold.** Its colour and its place after the numbers are enough, and it was the loudest thing in the cell. Drawn both ways; the bold one is only the more cluttered one, so there is no second proposal.
- **For a player the circles drawn push the label,** thus the wounds suffered alone. The width takes their number, not the maximum; a test holds it.
- **What stays:** white names, the coloured lower line with a red drop, the circles, portraits of 40 px, tinted rows, the grey queue with a lit border, slim rows (31 instead of 29), the heights of the lists, the clock.

## Sizes

| `npm run build:prod`        | WP-036m | WP-036n | Limit  | Left  |
| --------------------------- | ------- | ------- | ------ | ----- |
| Windows of a player, code   | 86,604  | 86,604  | 87,000 | 396   |
| Windows of a player, styles | 32,266  | 32,291  | 33,000 | 709   |
| Entry, code                 | 58,534  | 58,534  | 60,000 | 1,466 |
| Entry, styles               | 39,789  | 39,789  | 40,000 | 211   |

## Checked

- `npm run check` in its six parts and `npm run build:prod`.
- **The lines, laid out in headless Edge** at 300 px with a scroll bar, in both languages: 48,720 lower lines each, with nothing cut, covered or too wide; the circles at least 7.5 px apart, the button at least 3 px from the word. 9,600 first lines each: names keep 57 px or more, only two words told together end in an ellipsis, as before.
- `tests/apps/tracker-line.test.mjs` adds up the same lines with the new sizes. The longest one, "Totalmente aberto" with 12/10, 20/24 and the button, fills its line to less than a pixel.
- **By eye**, at 1x and 2x: GM and player, choosing side with buttons, pointer on a row, 500 px high with scroll bars, both colour schemes of Foundry, English.

## Not checked

Nothing of this was run in Foundry: C65 to C68. Not tried: popped out, another browser than Edge, a touch screen, an interface scale other than 100%, a screen reader (its texts have not changed). In about 2% of the lines the label stands further left than its place, up to 34 px, as the line is full: most with two or more notes at the right.
