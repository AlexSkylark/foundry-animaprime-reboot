# WP-036i · No text on top while a side chooses

|                 |                                                 |
| --------------- | ----------------------------------------------- |
| **Lead**        | lead-interface                                  |
| **State**       | built, checked without Foundry                  |
| **Base commit** | d28c90e                                         |
| **Branch**      | `wp/036i-no-choosing-line`, in `.local/wt/036b` |
| **Depends on**  | WP-036h                                         |

## Goal

The owner, after WP-036h (2026-12-23): the line "Principal escolhe quem age" goes as well, as the band says it.

## Result

| What | How |
| --- | --- |
| While a side chooses | No text on top. The GM has the strip with "Retomar último turno" when there is a turn to resume; else, and for players, there is no strip |
| Spoken | Whose choice it is, once for each change, from the unseen text that says who acts. So the strings stay, in both languages |
| Secret | An unseen unit acts, may act, or nobody can: a player reads and hears the same, also in the change from and to a choice. A test compares what is drawn, read and spoken |
| Keyboard | The strip that had the focus after the end of a turn may be gone now: the band of the side that chooses gets it. A click on strip or band takes none |
| Gone | The sign on the strip |

## Sizes

| `npm run build:prod`        | WP-036h | WP-036i | Limit  |
| --------------------------- | ------- | ------- | ------ |
| Windows of a player, code   | 84,917  | 84,930  | 85,000 |
| Windows of a player, styles | 31,970  | 31,980  | 32,000 |

## Checked

- `npm run check` and `npm run build:prod`.
- On Foundry's own `CombatTracker` in a headless browser, with made-up documents: strip, spoken text and place of the list for GM and player through choice, turn, choice, turn of an enemy and the end of a round; the focus after each; a click on the band.

## Not checked

Nothing of this was run in Foundry: C25, C36, C41 and C42 of the smoke checklist. No screen reader was used.
