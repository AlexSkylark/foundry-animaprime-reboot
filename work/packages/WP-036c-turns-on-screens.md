# WP-036c · Turns and times on the screens

|                 |                                            |
| --------------- | ------------------------------------------ |
| **Lead**        | lead-interface                             |
| **State**       | built, not yet seen in Foundry             |
| **Base commit** | d55db73                                    |
| **Branch**      | `wp/036c-turns-shown`, in `.local/wt/036b` |
| **Depends on**  | WP-027, WP-036 (built)                     |

## Goal

The screens show what WP-027 has built: several turns in a round, turns and actions given and lost, and how long a condition still lasts.

## Result

**Nothing of it has been seen in Foundry or a browser.** The steps are C15 to C20, E12 to E14 and F1 of the smoke checklist.

### What was built

| Where | What |
| --- | --- |
| Tracker | "Has acted" only for who has no turn left. New words, only when they apply: "acts again this round", turns left (more than one), turns after this one, extra turns, extra actions this turn, turns it will lose. A unit with its one turn reads exactly as before |
| Sheets | "Turns each round" in the strip of chips, with − and + for the GM while the sheet is edited; otherwise only when it is not 1. A player has no buttons for it on an open sheet either |
| Conditions | An hourglass and a number on the chip, in words in its tooltip and for a screen reader: on the sheets, in the reduced window and in the GM's list of all conditions. In the tracker it stands in the tooltip and the spoken name of the icon |
| Recommended cost | `turns` of an adversity goes to `recommendCost` with its category |
| Rules | `turnsOf(turn, unit)` in `src/rules/turn-order.mjs`: turns taken, left, given and yet to lose. The interface counts nothing itself |

`lastingConditionsOf` stands beside `conditionsOf` in `src/data/actor-models.mjs`.

**Other places that ask whether a unit has acted:** only the tracker did. The row above the hotbar, the sheets and their buttons ask `mayActNow` and the unit whose turn it is, which know several turns since WP-027. The "Take turn" button and the band of the team go by `unitsToGo`, and were right.

### Defects of the Foundry round

1. **The tab that is already open:** after a failure, a click on the combat tab tries again, whether another tab was open or not. While it loads, further requests wait for the same attempt, so one failure gives one message.
2. **"Takes no part" for a moment:** for 3 seconds after a unit is added to a running fight, the tracker says nothing instead of "takes no part", or what is true as soon as the GM's client has let it in. Also right for a unit that only a GM's doing lets in. If the GM's client needs longer than that, the words appear and go away again.
3. Step 8 of WP-036 is corrected.

### Secrets

What a player's page has of an enemy:

| What | Shown |
| --- | --- |
| Turns given and lost, extra actions | yes, they are played openly |
| Its turns in a round, and the count of those left | no. After its first turn it reads "has acted", like any other enemy, until its side chooses and it may go again. Not even the name of the chip is on the reduced window: that alone would tell that it is not one |
| How long a condition still lasts | no, the safer choice; see question 1 |

Hidden units are in none of it, as before.

### Checked

- `npm run check`: passes, 3,879 tests in 94 files, 1,201 keys in both languages.
- `turnsOf` agrees with `takeTurnBlocker` in all 54 combinations of 1 or 2 own turns and 0 to 2 taken, given and lost.
- As a player: the tracker's content for an enemy with three turns is the same as for one with a single turn, over three moments of a round; no number of the reduced window, in both languages.
- With fakes of Foundry's classes only.

### Sizes

Production build, in bytes:

|                          | Before | After  | Limit  |
| ------------------------ | ------ | ------ | ------ |
| Everyone, code           | 52,580 | 53,738 | 60,000 |
| `animaprime.css`         | 38,562 | 38,682 | 40,000 |
| `gm.mjs`                 | 24,672 | 24,672 | 25,000 |
| A player's windows, code | 82,449 | 84,041 | 85,000 |
| A player's windows, css  | 30,565 | 30,565 | 32,000 |

About 1 kB was moved from the windows to the entry on purpose: the sheets and the tracker both read the rules of durations, and there was more room there.

### Outside the interface

`src/rules/turn-order.mjs` (`turnsOf`, as ordered) and `src/data/actor-models.mjs` (`lastingConditionsOf`, for the budget): for the engine lead to read. The sizes in `docs/architecture.md` §6 are not updated.

### Not checked

- Foundry: look, keyboard, screen reader, narrow sidebar with several of the new words on one row.
- An item window that is open while the turns of its adversity change shows the new cost at its next drawing, as with the category.

### Questions for the owner

1. **Should players see how long a condition of an enemy still lasts?** Now they do not. Recommendation: **yes**. The text of the card that gave it is open at the table, and it helps to choose a target. The chat card itself does not state the time. It is one condition in `conditionChip` and one in the tracker.
2. **May players see that an enemy has more turns each round before it takes the second?** Now they do not. Recommendation: **keep**, the GM decides when to reveal it.

## Gate

## Acceptance by the orchestrator
