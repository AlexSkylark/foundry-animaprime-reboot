# WP-022d · A waiting card and a target hidden meanwhile

|                 |                                                           |
| --------------- | --------------------------------------------------------- |
| **Lead**        | lead-engine                                               |
| **State**       | built, gate                                               |
| **Base commit** | `5e9279a`                                                 |
| **Branch**      | `wp/022d-hidden-target`                                   |
| **Depends on**  | WP-022, WP-027, WP-036t; found in the tenth Foundry round |

## Goal

A card that is paid and waits for its choice does not roll against a target that was hidden from its player meanwhile.

## The defect

A player used a card with a script before the roll on an enemy; it waited in the chat. The GM hid the token and set its threat to 37 and its scale to +4. The gold button rolled the card, which said "Unknown", but also the 37 dice of threat, the scale and the result.

The owner's word (2026-12-23), asked whether the card should go on waiting or be cancelled with the charge back: "cancelada".

## Scope

**In:** the choice for a waiting card. A target hidden from the one who chooses counts as gone (Q58), a goal too.

**Out:** the moment of hiding; cards that are rolled already (see "Open"); the look of the dialog (WP-036t).

## Acceptance

- [x] With others left the hidden one is left out; with none left the card is cancelled, with charge and action of the turn back
- [x] A GM rolls as before, also for the card of a player
- [x] Notice and card say what they say of a target that is gone, word for word
- [x] Back, forward and a cancelled turn work over such a card
- [x] Tests that fail without the change; the six checks

## Decisions

- **Hidden is what it is for a card that is not paid:** the token is hidden and the user is no GM. So a player's own unit and a hidden character count too. Both places ask `isHiddenFrom` in `use-action.mjs`. Its other conditions, about the scene in view, are not asked again: they are about marking a target.
- **One place:** `findCard` in `waiting-cards.mjs` hands the logic `null` for such a target. All that follows is as for one that is gone.
- **A maneuver is not cancelled,** as under Q58: it needs no target and is rolled without one. A style that needs one is refused and the card waits on.
- **The interface is unchanged.** Nothing in it refuses a waiting card for a hidden target. The dialog goes on showing it by its last name (WP-036t), so a player can choose "Cunning" there again and is refused again; the other styles roll.

## Result

`isHiddenFrom` in `src/net/use-action.mjs`, `findCard` in `src/net/waiting-cards.mjs`, eight tests in `tests/net/waiting-cards.test.mjs` for the change, one that a rolled card is as before, one in `tests/apps/opened-card.test.mjs`. Five mutations are caught, each by at least one test.

| Bytes, release build                             | Before | Now       |
| ------------------------------------------------ | ------ | --------- |
| The GM's queries (`gm.mjs`)                      | 23,812 | 23,859    |
| Cards that wait                                  | 12,786 | 12,865    |
| Everyone, windows of a player, styles, scripting |        | unchanged |

## Decided by the owner afterwards

On 2026-12-23: a card that is **rolled** and waits for a reroll or its commit stays as it is (rules-spec Q71):

- A **reroll** by the player reads the defense or difficulty of now, so it tells whether the total is enough for a number changed while hidden. It is refused with "was knocked out" or "is completed" when that has happened. Threat and scale are not told: they are fixed at the first roll. Q58 does not fit, for the dice have fallen. Refusing the reroll, as for a target that is gone, would take the reroll from the player while the hit still counts.
- A **commit** applies the roll to the hidden unit, and says so when it was knocked out or completed meanwhile.

## Not verified

Not run in Foundry: smoke steps N48, P37 and P38.
