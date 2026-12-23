# WP-036j · The queue of the turns, and a stronger green and red

|                 |                                           |
| --------------- | ----------------------------------------- |
| **Lead**        | lead-interface                            |
| **State**       | built, checked without Foundry            |
| **Base commit** | baa622f                                   |
| **Branch**      | `wp/036j-turn-queue`, in `.local/wt/036b` |
| **Depends on**  | WP-036i                                   |

## Goal

The owner (2026-12-23, translated): "The green and the red need to stand out more. Another thing: the people who take their turn should leave the lists of their teams and go to a section at the top of the bar that shows the queue of turns as it came to be. This control is even necessary in case the GM needs to rewind the fight for any reason." The rewind itself is not part of this package.

After the first pictures, the same day: "I'm not sure I like the current-turn indicators being so bright. Maybe, instead of brightening the cell so much, a lit border with the colour less saturated would be better." Then: "Leave all the names white, but make the whole line below the colour of the threat stage." And: "The little drop is always red. The wounds I want as little balls similar to the filled ones on the character sheet that show it has taken a wound; that way it is the same visual element in both."

## Result

| What | How |
| --- | --- |
| "Turnos" / "Turns" | Above the two sides, the turns of the round in their order, who acts last and lit. It follows from `system.turn.acted`; nothing new is stored. Before the first turn it is not there |
| Rows | As in the lists of the sides, both lines. "já agiu" and the darker picture are gone, as the place says it; it is still spoken |
| Several turns | Each turn has a place. The row with the numbers is there once: at the turn in progress, else in the list of its side while turns are left, else at the last turn. The other places are one line |
| Player | An enemy with turns left looks like one without until it may act again. A hidden unit that acted leaves no gap; there are no numbers before the rows for that reason |
| Lists of the sides | Who has not acted. The band and the spoken choice name who is there: "Aliados" once the characters have acted. An empty list goes with its band |
| Room | Goals first, up to 30%; queue and sides share the rest, a third each, and what one leaves the others use |
| Focus, pointer | The focus goes with a name from list to queue and back. A token under the pointer lights all rows of its unit |
| Scale, turns and "acts again" in one row | The words are in the tooltip, as nothing but "age …" had room |
| Who acts | A lit border in a light, less saturated tone of its side, with a soft glow inside; the ground hardly brighter than at rest. No golden edge any more. Takes the place of the stronger green and red that were built first |
| Names | All white; knocked out grey and struck out, as before |
| Lower line | In the colour of the threat stage, the word bold, nothing faded; not the wounds, nor the button |
| Wounds | The circles of the sheet (`.ap-wound`, now with a stroke in proportion to the circle, on the sheet too) at 11 px, after a red drop. GM: up to 6 with the empty ones, else one circle and "5/7". Player: only the taken ones up to 9, else one and "10"; none is a small 0. What a player gets does not depend on the maximum |

**Place for "back to this turn"**: the first of `controls` in `src/apps/tracker-parts.mjs`, at the right end of the first line, seen when the row is pointed at or has the focus. The template draws them for the short rows too. It needs the index in `turn.acted`, which is in `UnitEntry.places` and may only reach the page of a GM.

## Contrast

Stages 0 to 5 / names / grey text / drop / line of a wound taken and not taken / line between rows (the last three are not text).

| Row | Stages | Names | Grey | Drop | Circles | Line |
| --- | --- | --- | --- | --- | --- | --- |
| Main, rest #0F2138 | 9.70 / 11.60 / 13.04 / 9.84 / 7.45 / 6.45 | 14.38 | 10.25 | 4.18 | 9.96 / 9.89 | 2.44 |
| Main, pointer #1D2D42 | 8.29 / 9.93 / 11.15 / 8.42 / 6.37 / 5.51 | 12.30 | 8.76 | 3.58 | 8.52 / 8.46 | 2.09 |
| Main, turn #152946 | 8.73 / 10.45 / 11.74 / 8.87 / 6.71 / 5.81 | 12.96 | 9.23 | 3.77 | 8.97 / 8.91 | 2.20 |
| Main, turn, pointer #23354F | 7.42 / 8.88 / 9.97 / 7.53 / 5.70 / 4.93 | 11.00 | 7.84 | 3.20 | 7.62 / 7.56 | 1.86 |
| Allies, rest #0B231D | 9.87 / 11.81 / 13.27 / 10.02 / 7.58 / 6.56 | 14.64 | 10.43 | 4.25 | 10.13 / 10.06 | 2.48 |
| Allies, pointer #192F29 | 8.45 / 10.11 / 11.36 / 8.58 / 6.49 / 5.62 | 12.53 | 8.93 | 3.64 | 8.68 / 8.62 | 2.12 |
| Allies, turn #113021 | 8.55 / 10.23 / 11.50 / 8.68 / 6.57 / 5.68 | 12.68 | 9.03 | 3.69 | 8.78 / 8.72 | 2.15 |
| Allies, turn, pointer #1F3C2D | 7.25 / 8.67 / 9.75 / 7.36 / 5.57 / 4.82 | 10.75 | 7.66 | 3.12 | 7.44 / 7.39 | 1.82 |
| Adversaries, rest #2A1921 | 9.97 / 11.93 / 13.40 / 10.12 / 7.66 / 6.63 | 14.79 | 10.53 | 4.30 | 10.24 / 10.17 | 2.51 |
| Adversaries, pointer #36262D | 8.53 / 10.21 / 11.47 / 8.66 / 6.55 / 5.67 | 12.65 | 9.01 | 3.68 | 8.76 / 8.70 | 2.14 |
| Adversaries, turn #411B23 | 8.93 / 10.69 / 12.01 / 9.07 / 6.86 / 5.94 | 13.25 | 9.44 | 3.85 | 9.17 / 9.11 | 2.25 |
| Adversaries, turn, pointer #4C282E | 7.62 / 9.12 / 10.24 / 7.74 / 5.85 / 5.06 | 11.30 | 8.05 | 3.28 | 7.82 / 7.77 | 1.92 |

The border: 7.8 on its own ground for each side (6.6 under the pointer), 8.4 or more on any row at rest, 3.1 or more beside any band. With the glow, measured under the letters in a picture: the last stage 4.66 or more, names 8.4 or more.

## Sizes

| `npm run build:prod`        | WP-036i | WP-036j | Limit               |
| --------------------------- | ------- | ------- | ------------------- |
| Windows of a player, code   | 84,930  | 86,052  | 87,000 (was 85,000) |
| Windows of a player, styles | 31,980  | 32,637  | 33,000 (was 32,000) |

## Checked

- `npm run check` and `npm run build:prod`.
- On Foundry's own `CombatTracker` in a headless browser, with made-up documents, in both languages, at 300 px: the usual fight as GM and player with each side acting; 18 units and 3 or 12 goals at 500 and 900 px; several turns; a hidden unit; cancel, resume, new round; focus, Tab, scrolling, pointer, popped out; the longest row with scroll bars; circles from 0 to 9 and numbers up to 24 as GM and player; that no pixel of a row moves when it begins to act; the contrast of text in the glow, from pictures.

## Not checked

Nothing of this was run in Foundry: C15, C17, C21, C22, C25 to C30, C33 to C35, C37 to C39 and C43 to C49 of the smoke checklist. No screen reader was used, and no browser but Edge.
