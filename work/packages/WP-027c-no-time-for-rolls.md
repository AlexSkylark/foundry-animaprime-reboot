# WP-027c · Burning, bleeding and poisoned have no time

|                 |                                      |
| --------------- | ------------------------------------ |
| **Lead**        | lead-interface, engine part included |
| **State**       | built, not seen in Foundry           |
| **Base commit** | `79228e5`                            |
| **Branch**      | `wp/027c-no-time-for-rolls`          |
| **Depends on**  | WP-027, WP-042 (built)               |

## Goal

Burning, bleeding and poisoned end by the roll at the start of the turn, never by a time (Q68, rules-spec §6). No card can give them for a time, and one that is stored is ignored.

## Result

- **Which ones**: `endsByRoll` in `src/rules/conditions.mjs`, from `DOT_CLEANSE_FACE`. Nothing else names them.
- **Script editor**: `lasts` and `length` of `changeCondition` matter only for the other conditions. In their place the block says "(sem prazo: termina na rolagem do começo do turno)"; the explanation of the block says it too. New in the registry: `instead`, what the editor says in place of a field that does not matter.
- **Stored scripts**: the interpreter, the recommended cost and the words of the card read completed blocks, so they no longer see the time. The time stays in the script and is there again when the condition is changed back.
- **Validation** finds no problem in a field that does not matter. This holds for every field with `when`, not only these: before, a mistake in a hidden field kept the card from being used.
- **Effects on units**: `readLasts` takes the statuses too, and all go through it: the countdown, the screens, a condition given again.
- **An effect with several statuses**, one of the three among them, has no time at all: it holds one time for all of them, and its end would take the burn away. Cards make one effect for each condition, so this is only for effects made by hand.

## Verified

`npm run check` (3905 tests) and `build:prod`. Nine mutations of the changed lines, each caught by a test. The editor in jsdom: 12 stored scripts open and close unchanged, 720 random steps draw the same as a fresh editor.

Sizes, minified: the editor's own code 24,706 of 25,000 B; `gm.mjs` 24,672 of 25,000 B, unchanged; the recommended cost 26,964 of 30,000 B; the windows of a player 84,041 of 85,000 B, and 84,897 together with WP-036d, which is in `main` since.

Not seen in Foundry: Q25 and Q26 of the smoke checklist.
