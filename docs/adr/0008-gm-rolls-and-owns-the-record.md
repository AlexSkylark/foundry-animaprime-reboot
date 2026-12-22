# 0008 — The GM client rolls the dice and owns the record

Status: accepted (2026-12-22). Amends 0004 and 0007. Not yet built: WP-013 and WP-014 prove it in Foundry.

## Context

ADR-0004 let the player's client roll, post the message and ask the GM to recompute from the recorded faces. WP-001 observed in 14.371 that this protects nothing: the author of a message can edit it after posting, faces and state included. Players can also write `system` of their own combatant, and `round` and `turn` of any combat. They cannot write `combat.system`, other users' messages, or documents they do not own.

## Decision

- The player's client gathers **choices** and sends them in the query. The GM client validates them, evaluates the roll, resolves it with `src/rules`, and creates the chat message itself. The GM is therefore the message's author, and the player cannot alter it. The acting user's id is stored in `message.system`; the speaker is the acting unit.
- Reroll and commit are queries on that message. Its `state` is trustworthy because only a GM can write it: a second commit finds `committed` and does nothing.
- Turn state lives in `combat.system`, keyed by the unit's id (`src/documents/units.mjs`; amended 2026-12-22 by WP-016, first worded as the combatant's), so that a being with two combatants has one turn, with the round number the rules use. `Combatant.system` and core `round` and `turn` are at most a mirror for display, never an input.
- Handlers tolerate repeats: a query that times out for the player may still have been applied.

## Limits accepted

- Players own their characters, so they can still edit their own pools, as on a paper sheet. This design protects dice, targets, other units and turn order, not a player's own sheet.
- A player's client holds the full data of every actor, hidden numbers included. Keeping them out of the page hides them from view, not from the browser console.

## Consequences

- One round-trip before the dice appear, instead of after.
- Without a GM connected nothing can be rolled for an action; it fails with a clear message.
- Dice So Nice shows the GM as the roller unless told otherwise; WP-014 checks this.
