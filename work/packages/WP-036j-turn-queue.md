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
| Green and red | New tones for turn and rest, tokens of their own for the rest. Blue unchanged |

**Place for "back to this turn"**: the first of `controls` in `src/apps/tracker-parts.mjs`, at the right end of the first line, seen when the row is pointed at or has the focus. The template draws them for the short rows too. It needs the index in `turn.acted`, which is in `UnitEntry.places` and may only reach the page of a GM.

## Contrast

Names of the stages 0 to 5 / numbers / grey text / signs / line between rows (not text). Blue is unchanged.

| Row                                | Stages                                     | Numbers | Grey  | Signs | Line |
| ---------------------------------- | ------------------------------------------ | ------- | ----- | ----- | ---- |
| Allies, rest #0B231D               | 9.87 / 11.81 / 13.27 / 10.02 / 7.58 / 6.56 | 14.64   | 10.43 | 5.78  | 2.48 |
| Allies, pointer #192F29            | 8.45 / 10.11 / 11.36 / 8.58 / 6.49 / 5.62  | 12.53   | 8.93  | 5.18  | 2.12 |
| Allies, turn #043F08               | 7.30 / 8.74 / 9.82 / 7.41 / 5.61 / 4.85    | 10.83   | 7.71  | 5.50  | 1.84 |
| Allies, turn, pointer #0A430D      | 6.85 / 8.20 / 9.21 / 6.96 / 5.26 / 4.55    | 10.16   | 7.24  | 5.21  | 1.72 |
| Adversaries, rest #2A1921          | 9.97 / 11.93 / 13.40 / 10.12 / 7.66 / 6.63 | 14.79   | 10.53 | 5.82  | 2.51 |
| Adversaries, pointer #36262D       | 8.53 / 10.21 / 11.47 / 8.66 / 6.55 / 5.67  | 12.65   | 9.01  | 5.22  | 2.14 |
| Adversaries, turn #640714          | 7.93 / 9.50 / 10.67 / 8.06 / 6.10 / 5.28   | 11.77   | 8.38  | 5.70  | 2.00 |
| Adversaries, turn, pointer #680D19 | 7.58 / 9.08 / 10.20 / 7.70 / 5.83 / 5.04   | 11.25   | 8.01  | 5.52  | 1.91 |

From rest to turn (difference of CIE 1976): blue 33, green 19 → 33, red 29 → 38.

## Sizes

| `npm run build:prod`        | WP-036i | WP-036j | Limit               |
| --------------------------- | ------- | ------- | ------------------- |
| Windows of a player, code   | 84,930  | 85,863  | 87,000 (was 85,000) |
| Windows of a player, styles | 31,980  | 32,083  | 33,000 (was 32,000) |

## Checked

- `npm run check` and `npm run build:prod`.
- On Foundry's own `CombatTracker` in a headless browser, with made-up documents, in both languages, at 300 px: the usual fight as GM and player with each side acting; 18 units and 3 or 12 goals at 500 and 900 px; several turns; a hidden unit; cancel, resume, new round; focus, Tab, scrolling, pointer, popped out; the longest row with scroll bars.

## Not checked

Nothing of this was run in Foundry: C15, C17, C21, C25, C26, C29, C33, C35, C37 to C39 and C43 to C47 of the smoke checklist. No screen reader was used, and no browser but Edge.
