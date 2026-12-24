# WP-029e · Back and forward over the turns

|                 |                                                                                               |
| --------------- | --------------------------------------------------------------------------------------------- |
| **Lead**        | lead-engine                                                                                   |
| **State**       | built, to test                                                                                |
| **Base commit** | 246cc2d                                                                                       |
| **Branch**      | `wp/029e-undo-redo`, in the working copy `.local/wt/027`                                      |
| **Depends on**  | WP-029 (merged). Replaces WP-029b and 029c; WP-029d was never merged. The buttons are WP-036o |

## Goal

A plain undo and redo over the turns of the round in progress, in place of the rewind.

## The owner's words

"Essa feature tá ficando complexa demais. faz só um controle pra retroceder e refazer turnos, sem bloquear coisas. Se o mestre permitir que o jogador faça scumming, não tem pq bloquear. O limite é a rodada atual." Then, for the player: "dá um "cancelar turno" e "refazer turno" pro jogador." And "Resume last turn" may go. (2026-12-23, Q70)

## Read first

rules-spec §8, Q22, Q55, Q70 · architecture §3, §6 · `src/net/README.md`, "Back and forward"

## Scope

**In:** back and forward for the GM; cancelling and redoing for the player whose unit it is; the getters and methods for the tracker; the rewind, its record and its question taken out; "Resume last turn" taken out of the engine.

**Out:** the buttons and texts in the tracker (lead-interface, WP-036o), earlier rounds, undoing a single card (WP-040).

## Acceptance

- [x] Back turn by turn to the start of the round, forward turn by turn to where it was: all as it was then, cards included
- [x] Changes by hand go and come with their turn
- [x] Something new drops what is ahead; a new round and the end of the fight drop both
- [x] No refusal but "there is no turn"
- [x] The player cancels and redoes their own turn only, checked on the GM's client
- [x] The same dice after cancelling (Q55), new ones after the GM went back
- [x] A fight stored in the old shape loads and has nothing to go back to
- [x] Clearly less code
- [ ] Seen in a running Foundry

## Plan

1. States instead of differences: `turn-states.mjs` in `src/rules` (packing) and `src/net` (reading and restoring).
2. `goBack`, `goForward` and `cancelTurn` as one step to another state; the getters on the Combat document.
3. Take out `turn-undo`, `turn-record`, `going-back`, the resuming of an ended turn, `started`.
4. Tests replaced, random rounds, Foundry's own classes in Node, sizes, documents.

Done by the lead alone: the parts hang together too closely to hand out.

## Decisions and context

- **One mechanism.** Cancelling is a step back that keeps the dice. The state for the way forward is taken when a step leaves it, so nothing more is written while playing.
- **States, stored as what differs from the one before.** Whole states of 20 units would be about 34 kB for each turn. The first of a round is that large, each later one 3 to 8 kB.
- **`started` is gone from the turn order.** It told whether a turn had begun before it was cancelled. Now the start is undone with the turn.

## Result

**State: built and tested without Foundry.** Nothing of it has been seen in a running Foundry.

### What was built

- `combat.system.states`, `cards` and `dice` in place of `timeline` and `rolls`. A state is taken with each turn, in the write of that step.
- Queries `goBack` (GM), `goForward` (GM, or the owner of the unit whose turn comes again), `cancelTurn` (owner of the acting unit, or GM). Each is one write; a click on an older state is refused.
- On the Combat document `canGoBack`, `canGoForward`, `canRedo`, `goBack()`, `goForward()`. They change with an update of the Combat document. Only `canRedo` on a player's page also depends on who owns the unit of the next turn and whether it is there.
- Gone: `rewindBlocker`, `rewindTo`, the query `rewindTurn`, the question, the texts `Turn.Rewind.*` and `Turn.noTurnToCancel`, `cancelTurn` in `rules/turn-order.mjs`.

**Left for the merge:** `src/rules/turn-order.mjs` ends with a stub `cancelTurn`, because `src/apps/combat-tracker.mjs` still imports the name. It can be deleted as soon as WP-036o is in.

### Lines of code

|  | Before | After |
| --- | --- | --- |
| Undoing alone: `turn-log`, `turn-undo`, `turn-record`, `going-back`, `known-dice` before; `turn-log`, both `turn-states`, `known-dice` now | 809 | 401 |
| All files it touches, with `fight`, `boosts`, `waiting-cards`, `turn-order`, `combat`, `combat-models` | 2300 | 1836 |
| Its tests | 2249 | 1021 |

Of what is left, about 120 lines and their tests are for the same dice after cancelling (Q55): `known-dice.mjs`, and a few lines in `turn-log.mjs` and `turn-states.mjs`.

### Plain behaviour, where a rule was left out

- Cancelling now undoes everything since the turn was taken, like back: changes by hand, a card of an earlier turn that was accepted meanwhile, and the start of the turn, which comes again with the same dice.
- Units outside the fight are not looked at. A card that hit one leaves its wound there.
- In another running fight that shares a unit, turn order, uses and actions stay. A boost that was armed in both goes in both.
- Hiding, taking out, adding and changing sides are not undone.
- A card of an earlier round, accepted by a unit that is in no fight any more, does not end the way forward.
- A turn that was in progress during the update cannot be cancelled, only ended.

### How it was verified

- `npm run check`, its six parts at once: all pass but ten of 4123 tests, nine in `tests/apps/combat-tracker.test.mjs` and one in `tests/apps/tracker-parts.test.mjs`. They are about the button of WP-036l and call `rewindBlocker`, `rewindTo` and the texts `Turn.Rewind.*`, which are gone; WP-036o replaces them.
- 100 random rounds in the suite with cards, rerolls, hand changes, cancelled turns: back gives what was, forward gives what is, at every turn.
- 16 small changes to the new code, one at a time, with a control before and after that passes: each is caught.
- On the client classes of 14.371 joined to its real server database classes, in Node: a round of five turns with waiting cards, a goal, a boost, conditions and cards that fire, twice all the way back and forward. Each state and card as it was, and the server stores what the page shows after every step. The same with 20 units and 20 turns. A step takes 50 to 70 ms there. A fight with the fields of WP-029b loads, has nothing to go back to, and has it again after the next turn.

| Production build, bytes | Before       | Now    | Limit  |
| ----------------------- | ------------ | ------ | ------ |
|                         | Every client | 58,500 | 56,717 | 60,000 |
| `gm.mjs`                | 24,100       | 24,131 | 25,000 |
| What looks after fights | 25,300       | 20,976 | none   |
| Cards that wait         | 13,000       | 13,018 | none   |        |

A round in progress, 20 units with two conditions each, 20 turns with a strike that gives one more: 127 kB of states and 10 kB of dice stored, gone with the round. Received of the fight by each client: 34 kB with the first turn of a round, 3 to 8 kB with each later one, up to 2.4 kB with a card, 10 to 22 kB with a step.

### After the gate

Four defects, each reproduced, fixed and covered by a test that fails without the fix:

1. **A card of an earlier turn or round could not be rolled again or accepted** when that rolled dice: they were written under a wrong key, and the request failed. It had nothing to do with going back. The imitated server of the tests had let an unknown field pass; now it leaves such fields out, as Foundry does, and an older test fell at once.
2. **Cards of an earlier turn stayed "committed"** after going back past them, when a later turn had been gone back over and taken again. A new state now also looks at all that the states it replaces knew.
3. **Who joined during the round lost all their conditions** when the GM went back past that. The earlier state does not know them, so they are left alone now.
4. **A token that was linked after its turn blocked the way back** when its actor had the same condition. The copy it stood for is gone then, and passed over.

The random rounds now begin with cards that wait from the round before, go back in the middle and play on another way, and let a unit with conditions join. They count an error as one, where before only the state was compared. With the faults put back, 21, 10 and 16 of 100 fail for the first three; the fourth has a test of its own. 1500 other rounds passed as well. All four cases also ran on Foundry's own classes in Node, and the server stored what the page showed.

5. **A linked and an unlinked token of one actor in the same fight** (found by the re-check). The copy inherits the conditions of the actor. When one was taken from both in one write, or given back to both, the second failed, and the step was half written. It was older than this package and not only here: a card that ends a condition for both, a condition whose time ends for both with the round, and the end of the fight failed as well. `applyChanges` now writes what is of a copy first, which cures all of them. The imitated server lets copies inherit and refuses a second time as the real one does; without the fix two tests and 15 of 100 random rounds fail. 1000 other rounds passed. Seen on Foundry's own classes in Node: each of these cases failed before and works now.

   What is left of it: a condition that came back on a copy by going back or forward is the copy's own from then on. If a GM later deletes that of the actor by hand, the copy keeps it.

### Not verified

- Anything in a running Foundry: N41 to N46 of the smoke checklist. The buttons are not on this branch.

### For the next packages

- **WP-040** (undo one card) cannot build on a record of what each card did any more. It would have to keep that itself.
