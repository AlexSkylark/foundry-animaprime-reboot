# WP-027 · Cards that fire by themselves, last, ask, or change turns

|                 |                                                 |
| --------------- | ----------------------------------------------- |
| **Lead**        | lead-engine                                     |
| **State**       | in progress                                     |
| **Base commit** | the first commit of the branch                  |
| **Branch**      | `wp/027-triggers`, in a working copy of its own |
| **Depends on**  | WP-016, 022, 024 (built); merged after WP-019   |

## Goal

The GM can build, with the visual blocks, the cards the effect catalogue marks as _engine_.

## Read first

- `docs/card-effects.md` §3.1 items 5, 11, 12, 13 and every effect they unlock; §3.2 to 3.4; the owner's answers at its end · `docs/gm-guide-abilities.md` · rules-spec §6 to §8 and Q24, Q35, Q47 to Q51 · ADR-0004, 0005, 0008 · architecture §2, §6 · `src/scripting/README.md` · Results of WP-018, 022, 024 · `docs/recommended-cost.md` on triggers, durations and several turns, and WP-028 "For the next packages" · how burning and doomed work today

## Scope

**In:**

- **Triggers** on a card: start of the owner's turn, end of the round, the owner struck, wounded or defeated, an ally wounded or defeated. The card fires after the event, once for it. A chain of cards that set each other off must end, and the GM is told when it was cut.
- **Durations** on conditions: until the end of the round, the end of the bearer's next turn, or for N turns. No duration means what it means today.
- **A choice when the card is used:** one of several branches, an amount, or some of a list. The user of the card chooses. It is part of what the GM's client checks, not something the player's client decides.
- **Turn order:** act again, lose a turn, turns per round.
- The blocks for all that in the registry, with their readers for the recommended cost (a test fails without them), and their texts in both languages. `turns` is passed to the cost.

**Out:** interrupting another player's roll, creating tokens, zones on the map; the editor's looks (WP-042 draws whatever the registry describes: tell what it needs); arming boosts (WP-019, at work now in `use-action.mjs` and `fight.mjs`: keep your changes there small and in functions of your own).

**Files:** `src/scripting`, `src/rules` (turn order, conditions), `src/net`, `src/data`, own tests and keys. **`gm.mjs` has 143 bytes left**: new code is loaded on demand.

## Plan

One step after the other, each complete with tests: triggers, durations, choice, turn order. Report after each, so it can be reviewed.

0. **Room in `gm.mjs`.** Skill check and luck roll go to `src/net/checks.mjs`, a file of its own beside it.
1. **Triggers.** A field `fires` on powers, reactions and extras (GM only) names the event. What a card or a step of the fight did is worked out as before; then, still before anything is written, `src/net/aftermath.mjs` finds out what happened, runs the cards that fire on the numbers as they are now, and adds their changes and chat cards to the same write. So event and answer are written together or not at all, and a repeat finds both. The rules (who fires, when a chain is cut) are pure: `src/rules/triggers.mjs`, `src/net/fired-cards.mjs`. New for scripts: "who set it off" and the wounds of the event.
2. **Durations.** The block that gives a condition says how long; the count is kept with the effect, like the strength, and counted down in the write of the step that ends a turn or round. Not by Foundry's own durations, which follow numbers that players can write.
3. **Choice.** The interpreter stops at a choice as it does for dice and says what may be chosen. The GM's client asks for it in its answer, writes nothing, and checks what comes back against the script as it is then.
4. **Turn order.** `TurnState` learns that a unit may have several turns in a round, that turns are given for this round, and that lost ones are held until they are used up. Turns per round are a number on the unit.

Each step also gets its readers for the recommended cost and its texts.

## Acceptance

- [ ] `npm run check` passes in your copy
- [ ] The effects unlocked by items 5, 11, 12 and 13 written as scripts in tests, with their results
- [ ] Two cards that trigger each other end; a trigger whose unit is gone, knocked out or in no fight does nothing
- [ ] A duration survives a reload and a change of GM, and ends exactly once, also when a turn is cancelled or its unit removed
- [ ] A choice the card does not offer is refused by the GM's client
- [ ] A lost or extra turn leaves the turn order able to go on, also when everybody loses a turn
- [ ] Scripts and data stored before this package go on working unchanged
- [ ] The limits of architecture §6
- [ ] Steps for Foundry with the expected result

## Decisions and context

- The owner wants nothing withheld for reasons of balance; the guide explains the dangers. Update the guide's sentences that say something is not built yet.
- You work in a copy of the project of your own (`.local/wt/027`, branch `wp/027-triggers`): run the whole `npm run check` and builds there, never `npm run link`. Do not commit; the orchestrator commits and merges.
- Foundry and the browser are shared, one team at a time. Build and test without them, write the steps for Foundry into the Result, and say when you are ready to look.
- A rule that is not settled: build the plainest way, pin it with a test, and list it in the Result with a recommendation. Only the owner decides rules.

## Result

_Steps 1, 2 and 4 to be filled in by their lead._

**Step 3, joined with the rest (2026-12-22).** Where choices meet "nothing is refused after a die" (rules-spec §4):

- No question comes after dice of a script that fall in the same step. They would fall anew with the answer, and an answer that only fits good dice could be sent until they are good. One script is checked by validation; a boost and its action by `checkRequirements` in `scripted-action.mjs`, before anything is rolled or paid (`Refusal.ChoiceAfterDice`). **For the owner:** an armed boost that rolls dice of its own is therefore refused with a card that asks at that same step; the boost stays armed. The other way, letting the card ask first, would turn round the order of §4, where the boost comes first. Recommended: leave it.
- A missing or wrong choice never counts as a script that stopped: the card waits, also when dice have fallen.
- A block left out for lack of a target asks nothing, and a number that could not be asked for is unknown, not the one chosen before it.
- The answers a script used before it failed are its own; the next script no longer takes them for wrong ones.
- A GM ends a card that was opened without any question; a rolled card whose item is gone is committed without its script.
- Known gap: when a GM edits the script while its card waits for the commit, so that dice now come before a question, that commit asks after them. When a target is gone between a question and its answer, inside "for each target", the answers move up by one place, for an answer names the block and not the target.
- An option needs a name (`noName`). On a card that fires a choice has a reason of its own (`nobodyChooses`).

Tests: `tests/net/choices.test.mjs`, `tests/scripting/choices.test.mjs`. Nothing of this has been seen in Foundry.
