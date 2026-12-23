# WP-029 · A cancelled turn is undone

|                 |                                                  |
| --------------- | ------------------------------------------------ |
| **Lead**        | lead-engine                                      |
| **State**       | in progress                                      |
| **Base commit** | the first commit of the branch                   |
| **Branch**      | `wp/029-undo-turn`, in a working copy of its own |
| **Depends on**  | WP-016, 019, 022 (built), 027 (at work)          |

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

- [ ] `npm run check` passes in your copy
- [ ] For every kind of card, scripted or not, and for random turns of several cards: the state after cancelling equals the one before, except what others changed meanwhile
- [ ] Cancel and repeat: the same faces, for each kind of roll, with more and with fewer dice, other targets, another style, after a reload, by another GM
- [ ] A reaction of somebody else in the turn, a target gone, a unit knocked out by the turn, a goal completed, a fight in two scenes
- [ ] The dice to come reach no player: neither page nor what the server sends to their client. If that cannot be done in v14, say so before building
- [ ] The limits of architecture §6
- [ ] Steps for Foundry with the expected result

## Decisions and context

- Readings of the orchestrator, for the owner to correct: a reaction that somebody else used in the cancelled turn is taken back too; the conditions at the start of the turn (doomed, burning and so on) are not, since they happen once per round (Q22); skill checks and the luck roll are no cards and stay.
- You work in a copy of the project of your own (`.local/wt/029`): the whole `npm run check` and builds there, never `npm run link`. Do not commit; the orchestrator commits and merges.
- Foundry and the browser are shared, one team at a time: write the steps into the Result.

## Result

_To be filled in by the lead._
