# WP-036e · Room in the windows of a player

|                 |                                     |
| --------------- | ----------------------------------- |
| **Lead**        | lead-interface                      |
| **State**       | built, checked without Foundry      |
| **Base commit** | 9a3cd04                             |
| **Branch**      | `wp/036e-room`, in `.local/wt/036b` |
| **Depends on**  | WP-036d, WP-027b                    |

## Goal

The code of the windows a player can open was at 85,683 B, over its limit of 85,000. Get it to 82,000 or less without a change to anything a user sees, hears or may not know, and without moving bytes into the entry.

## Result: 81,751 B

Measured with esbuild's metafile. Before, the code was in 25 files, each with 250 to 1,160 B of imports and exports besides its code. Now it is in 20.

| What was chosen | Expected | Gave |
| --- | --- | --- |
| 1. The sheets of the four kinds of unit in one file, `unit-sheets.mjs`. They were 97 % the same code in five files | −3,000 B | with 2: −3,095 B |
| 2. The two small windows (goal, reduced window) in one file, `small-sheets.mjs`, with what both share in `small-sheet.mjs` | −750 B | see 1 and 3 |
| 3. What a unit is drawn from, written once for its sheet and its reduced window (`unitView`), and one way from a view to the parts (`_describe`) | −250 B | with 4 and the shared part of 2: −658 B |
| 4. The word function `say` and the list of words `listed` once, in `components.mjs`, instead of in nine and four places | −350 B | see 3 |
| 5. A skill check no longer works out what only actions show, and the buttons of a question have a file of their own | to be seen | −179 B |

Side effects, both wanted: whoever deletes a card no longer loads the dialog of an action (about 4.4 kB less), and the second kind of sheet somebody opens costs no request. The first opening of the reduced window or of a goal now loads both, up to 2 kB more than one alone.

The source files of the sheets stay as they were. `openWindow` has a third argument, the class to be opened, so that a file with several fetches the templates of that one only.

**Not chosen:** the GM's code in the windows of players (choosing conditions, hiding and marking in the tracker, the menus) is a few lines in many places. A file of its own would cost more in imports and exports than it takes away.

## Sizes

| `npm run build:prod`        | Before | After  | Limit  |
| --------------------------- | ------ | ------ | ------ |
| Windows of a player, code   | 85,683 | 81,751 | 85,000 |
| Windows of a player, styles | 30,609 | 30,609 | 32,000 |
| What everyone loads, code   | 56,007 | 56,022 | 60,000 |
| The back office, code       | 55,081 | 55,055 | 60,000 |

All others are the same to the byte.

## Checked

- `npm run check` and `npm run build:prod`.
- **The same output:** templates, styles and texts are untouched. What the changed windows draw was rendered with Foundry's own Handlebars before and after, and is the same to the byte in 1,726 cases: every kind of actor for the GM and for players with each level of rights, on both sides, linked, unlinked, without and with contradicting tokens, empty and full, with the padlock closed and open, and while edited; the dialogs of strike, achievement, maneuver, other cards and skill checks; deletion; the lists of targets in the chat. In English and Portuguese.
- The built files were loaded in Node: each class is there under its name and fetches its own templates.

## Not checked

Nothing of this was run in Foundry. To look at there, because the files that are loaded have other names now: the first opening of each kind of sheet, of a goal and of the reduced window; the change between sheet and reduced window when a unit changes sides; deleting a card from a sheet; playing a card that opens the dialog.
