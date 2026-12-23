# WP-029 · A cancelled turn is undone

|  |  |
| --- | --- |
| **Lead** | lead-engine |
| **State** | merged; how a turn is undone was replaced by [WP-029e](WP-029e-undo-redo.md) on 2026-12-23. The dice that come again (Q55) and one action in each turn (Q65) stay |
| **Base commit** | the first commit of the branch |
| **Branch** | `wp/029-undo-turn`, in a working copy of its own |
| **Depends on** | WP-016, 019, 022 (built), 027 (at work) |

## Goal

Cancelling a turn leaves no trace of the cards used in it, and nobody gets better dice by it.

## The owner's words

"Precisa reverter os efeitos de qualquer carta usada quando cancela o turno. E se ele usar a mesma ação de novo, não repetir as rolagens, só aplicar o mesmo efeito novamente (pra evitar scumming)." (2026-12-22, Q55)

## Read first

- rules-spec §4, §6 to §9, Q6, Q9, Q22, Q50, Q55 to Q58 · ADR-0004, 0008 · architecture §2, §6 · Results of WP-016, 019, 022, and what WP-027 has built (`.local/wt/027`, read only) · the gate of WP-022, doubt 1: strike dice 6, 9, 12, 15, 18 by cancelling and repeating

## Scope

**In:**

- A record of what was done in the turn in progress, for as long as the turn can be cancelled, kept where a reload or another GM finds it, and small. It ends with the turn.
- Cancelling takes back what the cards of that turn changed, on everybody: pools, wounds, conditions given and taken with their strength and what is left of their time, a unit brought back, goals, a boost armed or spent, uses, rerolls, cards that fired because of them.
- It takes back **changes, not states**: what somebody did meanwhile by hand, or outside the turn's cards, stays. Say what happens where both touched the same thing.
- The cards in the chat stay and say that they are cancelled. Waiting ones wait no more.
- The dice: for that unit and card, until a turn of the unit has ended properly or the round is over, the same faces come again, whatever is chosen or aimed at. A larger pool gets the same faces first and then new ones, which are remembered too; a smaller one the first of them. Rerolls and the dice of scripts and of cards that fire are remembered in the same way.
- All of it in one write with the cancelling, safe to repeat.

**Out:** the GM's undo of a single card (WP-040; say what of this could serve it). Taking up again a turn that has ended ("resume") takes nothing back.

**Files:** `src/net` (`fight.mjs`, a file of its own on demand), `src/data/combat-models.mjs`, `src/rules` for what is pure, own tests and keys. WP-027 is changing `use-action.mjs`, `fight.mjs`, `scripted-action.mjs`: small changes there, in functions of your own. `gm.mjs` has about 700 bytes left.

## Acceptance

- [x] `npm run check` passes in your copy
- [x] For every kind of card, scripted or not, and for random turns of several cards: the state after cancelling equals the one before, except what others changed meanwhile
- [x] Cancel and repeat: the same faces, for each kind of roll, with more and with fewer dice, other targets, another style, after a reload, by another GM
- [x] A reaction of somebody else in the turn, a target gone, a unit knocked out by the turn, a goal completed, a fight in two scenes
- [x] (another way, see the Result) The dice to come reach no player: neither page nor what the server sends to their client. If that cannot be done in v14, say so before building
- [x] The limits of architecture §6
- [x] Steps for Foundry with the expected result

## Plan

1. Where the dice wait: no place in v14 is hidden from a player, so no die is rolled ahead. Only what was already on a card is remembered. Agreed with the orchestrator before building.
2. `src/rules/known-dice.mjs`, pure: which dice come again.
3. `src/net/turn-log.mjs`: read every write of a card just before it goes out, note the difference, take it back. So no kind of card needs code of its own.
4. Two fields in `src/data/combat-models.mjs`; small calls in `use-action.mjs`, `waiting-cards.mjs`, `aftermath.mjs` and `fight.mjs`.
5. After the merge of WP-027, steps 1 and 2: cards that fire, conditions for a time, choices that a knock-out ended. And Q62, Q63, Q65.
6. Tests by kind of card, random turns, mutations, Foundry's client classes in Node; texts and documents.

## Decisions and context

- Readings of the orchestrator, for the owner to correct: a reaction that somebody else used in the cancelled turn is taken back too; the conditions at the start of the turn (doomed, burning and so on) are not, since they happen once per round (Q22); skill checks and the luck roll are no cards and stay.
- You work in a copy of the project of your own (`.local/wt/029`): the whole `npm run check` and builds there, never `npm run link`. Do not commit; the orchestrator commits and merges.
- Foundry and the browser are shared, one team at a time: write the steps into the Result.

## Result

**State: built and tested without Foundry.** Nothing of it has been seen in a running Foundry.

### What was built

- **The log.** `combat.system.log` holds what each card of the turn in progress changed: one entry for its use, one for each reroll and commit, written in the very write of the card. An entry holds differences: "threat +2", "this effect given", "this one taken, whole". It is in every running fight in which the unit is and somebody has the turn, and ends with the turn.
- **Cancelling** goes through the log backwards and writes the result together with the turn order, in one write. The step of the fight changes with it, so a repeat does nothing. Cards in the chat, those that fired included, say "Cancelled".
- **The dice.** `combat.system.dice` holds the faces of each use by unit and card, apart for each target, each reroll, scripts, fired cards, and each kind of die. After cancelling they wait for the same card. The second use of a card in the turn gets the dice of the second use. They go when a turn of that unit ends properly, and with the round.
- **One action in each turn (Q65).** `src/rules/turn-actions.mjs`, asked by `mayActNow`. `combat.system.actions` names each card that took the action of a turn, from when it is paid or opened. A second maneuver, strike, achievement or power is refused, with a text that says what to do; so is a boost when nothing it is for can still be used. Extras, reactions and cards that fire do not count. The action is there again when the turn is cancelled, or when a card ends unrolled with its charge back (Q58). The sheets and the row of basic cards show it: they ask `mayActNow`, and draw anew when the fight changes.
- **Boosts and reactions (Q62, Q63).** An armed boost neither refuses a reaction it is not for nor is used up by it; one that is for reactions goes with it. Whatever ends the turn (its player, a GM, the next round, hiding or removing the unit, the end of the fight) gives back what is still armed, with charge and use, in the same write. A boost that is already on a card that waits is used, and stays with it.
- **A boost and a cancelled turn**: armed in the turn, it is gone and its charge back, whether it was used or not.

**No secret dice.** In v14 the server sends every document and every setting to every client, and only a GM's own browser is private, which a reload on another machine or another GM would not find. So nothing is rolled ahead: a player can find in the data only what a card already said. The dice of a blind card are there too, as they are in the message itself. A larger pool gets its further dice when they are rolled.

**Both touched the same thing:** of a number only the card's part goes, never below 0 or above all wounds. A condition that a card gave goes, also with another strength by now. One that a card ended comes back, unless the unit is under it again. Anything else goes back only if it still is as the card left it.

### How it was verified

- `npm run check` in the copy: passes. 3714 tests in 90 files. New: `tests/net/turn-log.test.mjs`, `tests/net/turn-actions.test.mjs`, `tests/rules/known-dice.test.mjs`, `tests/rules/turn-actions.test.mjs`.
- 60 random turns of up to six cards of all types, with random scripts, cards that fire, limits, conditions for a time and units that fall. After cancelling, all pools, conditions, boosts and uses are as before. The same cards again give the same dice and the same results.
- 91 small changes made to the new code one at a time, against an unchanged control that passes: 81 were caught at once. Six more are caught since by tests added for them; one line did nothing and is gone. The other three change nothing that can be seen: a second write of equal lists, a turn taken up again whose log is empty anyway, and a card that was refused before.
- `wp029.run()` and the rest of the script below ran on the client classes of the installed 14.371 in Node, with an imitated server. The output below is from that run. It does not settle the server, permissions, several clients or the screen.

Merged with main at bfa0957 (WP-022b, 027 step 3, 035b, 037, 038, 042):

| Production build, bytes | Main   | With this | Limit  |
| ----------------------- | ------ | --------- | ------ |
| Every client            | 50,856 | 51,088    | 60,000 |
| `gm.mjs`                | 24,012 | 24,730    | 25,000 |
| What looks after fights | 13,704 | 20,426    | none   |
| Cards that wait         | 6,023  | 12,043    | none   |
| Scripting               | 30,540 | 30,598    | 35,000 |
| The windows of a player | 81,663 | 82,206    | 85,000 |

`recordUse` and `freeAction` are in `turn-log.mjs` now, which only the GM's client loads, with the first card. `gm.mjs` has 270 bytes left.

`turn-log.mjs` is about 5 kB of these and counted under both "fights" and "cards that wait". Stored for a turn: a strike with a condition and a fired card 1.3 kB, five cards 2.6 kB, a card that ends one condition and gives another on 4 units 3.3 kB, so about 10 kB on 12.

### Not verified

- Anything in a running Foundry: that the server refuses a player's writes to `log`, `dice` and `actions`, that an effect comes back with its id, that every page draws the cards and the tracker anew.
- The fight is now written with every card, so the tracker and the row of basic cards look at each of them. What that costs on the screen was not measured.
- Two GMs or a lost connection at the moment of cancelling: the same channel as every step, nothing was tried for this alone.

### For the owner to decide

Built the plainest way.

1. **How long do the dice of somebody else's reaction wait?** Built: until a turn of that unit has ended or the round is over, like all others. Recommended: keep.
2. **A copy of a card is another card**, with dice of its own. A player who may add cards to their sheet could duplicate one after a bad roll. Q61 allows another card anyway. Recommended: keep.
3. **A boost whose card was deleted while armed** still refuses everything, reactions too, for nobody knows any more what it was for. Taking it back in the chat helps. Recommended: keep.
4. **A card from an earlier turn, rolled again or committed in the cancelled one, stays.** Its turn has ended. Recommended: keep.
5. **A turn that has ended and is taken up again has had its action**, also when it is then cancelled: what its card did was not taken back, so another action would be one too many. Recommended: keep. A GM who wants to give one more must do so at the table.
6. **A unit in two fights at once** loses an armed boost, with the charge back, as soon as a turn ends in either. Recommended: keep; it is rare.

### For the next packages

- **WP-027, at the merge** (agreed with its lead).
  - Dice come from `followed.dice(…)` and writes go through `post` or `update`; then whatever a card does is taken back. Joined with step 3: `scriptsOf(item, unit, boost, answers, followed)`. A card used again asks again, for the answers are not remembered, only the dice; a question writes and notes nothing.
  - `turn` in `actions` must be the same key as in `uses`: `turnKey(…)` instead of `acting.id`, in `useIn` of `turn-gate.mjs`, and in `usesWithout` of `boosts.mjs`.
  - `actionsAllowed(turn)` replaces `ACTIONS_ALLOWED` in `turn-gate.mjs`: the place for "one more action in this turn".
  - `system.turn` is not seen by the log, for the turn order goes back by its own rules. What a card adds to its `extra`, `lost` and `more` must be taken back too, and merged into the turn that `cancelTurn` writes.
  - `freeAction(card)` stays with the ending that returns the charge (Q58), not with those of Q57.
  - Fakes of a fight in tests need `log`, `dice` and `actions`, each `[]`.
- **Q66** (the end of a fight cancels every card that waits, WP-027). Nothing here stands in the way. The end of a fight ends the cards of armed boosts itself; if both write "cancelled" on the same card, it is one write. The action of the turn is not freed by it, as with Q57.
- **WP-040** (undo one card). `takeBack` works on entries, and each names its card, so one card of the running turn is a small step from here. For older cards the entries are gone: they would have to be kept, on the card for example, at 0.3 to 3 kB each. Later cards may have built on what is taken back; the rules above for "both touched it" hold for that too.
- **WP-036, 039.** `updateCombat` now comes with every card, with `system.log` and `system.dice` in it. Who only wants turns can look for `system.step`.
- **WP-019.** An enemy's card that takes a boost away now finds one only when it is a reaction in the turn of the boost's owner.
- **Interface.** `play.mjs` asks once more than needed for a reaction the boost is not for (`armedBoostOf` where `armedBoostFor` would do). Harmless.
