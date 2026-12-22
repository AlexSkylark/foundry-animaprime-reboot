---
name: combat-in-v14
description: Surprises of Foundry 14.371 around Combat, effects with a duration and hook timing; found in source and in Node, not yet in a running Foundry
metadata:
  type: reference
---

- Players can write `round` and `turn` of any combat, and that alone sets off `_onStartTurn` and the expiry of effects. Never hang a game result on them. A false number also makes the active GM's page walk through every turn in between and delete effects; WP-016 holds `_manageTurnEvents` back while the numbers differ from the record.
- With `turn: null` between turns, Foundry reports no turn end and no start for the first turn of a round. Refresh `ActiveEffect.registry` yourself.
- `create/update/deleteActiveEffect` hooks run before the token has its new side. Look one microtask later.
- An effect with a status but no duration is no longer `isTemporary` (it was in v11).
- Players may delete and create combatants of units they own, clear `defeated`, and write `actorLink` and `actorId` of their own tokens, which makes the token another being with fresh pools. So who takes part is a record (`src/rules/roster.mjs`): anybody may join, but a token becomes another being only by a GM's doing; hooks tell who did it by `userId`. When a token's being is swapped, take the former one out of the record, or its player can switch between two members.
- `setupTurns` sorts unbound, and only when `combatants` changed.

**Why:** each of these passed unit tests with plain fakes; the hook timing showed only with the real client classes, see [[imitated-server-for-writes]]. **How to apply:** for WP-019, 022, 027 and 036, and before trusting a fake of Combat. Details in `docs/foundry-migration.md` §3.2; check there whether WP-016's Foundry run confirmed or corrected them.
