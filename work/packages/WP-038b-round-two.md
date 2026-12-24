# WP-038b · Dialogs and chat cards after the second round in Foundry

|                 |                                          |
| --------------- | ---------------------------------------- |
| **Lead**        | lead-interface                           |
| **State**       | built, checked without Foundry           |
| **Base commit** | 61d4d7f                                  |
| **Branch**      | `wp/038b-round-two`, in `.local/wt/038b` |
| **Depends on**  | WP-038, WP-027, WP-022                   |

## Goal

Six small findings of the run of section P: two dialogs where one is enough, options that do not look like any, a stale card after a deletion, "not loaded" on a busy page, an arrow and a head out of place, waiting cards that fade.

## Result

1. **One dialog.** `asksAtOnce` (`src/apps/first-question.mjs`) looks at the first block of the script. The confirmation is left out for a power, extra or reaction when that block is a question with something to choose, no boost is armed and the price is the one on the card. It knows plain numbers, the smaller or larger of two, and the user's own strike, threat and focus dice; with anything else the confirmation stays. A test compares it with the interpreter over 129 questions.
2. **Options** have the diamond of our other ticks, hollow and then filled, the same for one or several. The focus was on the first option already. The styles of a maneuver are left as in the mockup: one of them is always chosen.
3. **After a deletion** (item, actor, token, scene) the cards that wait and are drawn on this page are compared with the buttons they had, and drawn again only when those differ. Nothing is searched while nothing waits. The rerolls on a button go the same way now, no longer through all messages.
4. **`loadWaiting`** remembers its module, as its neighbours do.
5. **The arrow** stands beside the words, half way up. **The head:** in a drawn page Foundry cuts a card that is higher than the page beside a closed sidebar, without a scroll bar; the popped-out window of one message scrolled the head away. In both, head and buttons now stay and the middle scrolls.
6. **Fading:** Foundry fades the whole strip beside a closed sidebar. While a card in it waits for this user the strip does not fade, but everything else in it does, by the same amount and at the same pace. Styles only.

**Verified** on 2026-12-23: tests for 1 to 4 that fail without the change; 5 and 6 and the options before and after, in a headless Chrome with Foundry's stylesheet on a page that imitates its markup.

**Not verified:** nothing was seen in Foundry. That deleting reaches a card (3), the pace of the fading and the pointer (6), and that the "chat popup" of the finding is one of the two places of 5, are for P28 to P34.

**Sizes**, production build: everyone 56,084 B of code and 39,415 of styles (unchanged); windows of a player 82,742 of code (was 81,751, limit 85,000) and 31,808 of styles (was 30,609, limit 32,000: 192 B left); `gm.mjs` 23,968 (was 23,929, limit 25,000).
