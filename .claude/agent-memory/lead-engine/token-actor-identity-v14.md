---
name: token-actor-identity-v14
description: How Foundry 14.371 relates tokens, synthetic actors and combatants (read in source 2026-12-22, not run); traps when identifying a being
metadata:
  type: reference
---

Read in the installed 14.371 source for WP-025, not observed running. `src/documents/units.mjs` wraps all of it: use that, not these facts directly.

- A synthetic actor has the base actor's `id` and its own `uuid` (`Scene.X.Token.Y.Actor.Z`). `actor.token` is null for any linked actor, even with its sheet opened from a token.
- `combatant.actor` falls back to the world actor when the token is gone: writing there reaches every unlinked copy.
- `getCombatantsByActor` matches all copies; `getCombatantsByToken` compares a bare token id, and scene duplication keeps embedded ids.
- `actor.getDependentTokens({linked: true, concreteOnly: true})` covers all scenes; on a synthetic actor it returns only its own token.
- **Copies inherit effects.** Deleting or creating the same effect on the world actor and then on an unlinked copy in one batch writes the first and fails at the second. Copy first works; `applyChanges` orders it so (seen on the real classes in Node, 2026-12-23). Test every write that touches several units with a linked and an unlinked token of one actor, the linked one first in the fight.
- `foundry.documents.modifyBatch` takes `{action, documentName, parent, updates}` operations, and _resolves_ although hooks vetoed parts or the server refused all: write only through `applyChanges`. An actor of a compendium can share its id with a world one, and an operation without `pack` hits the latter.
- Reading `token.actor` of an unlinked token builds its actor; `token.baseActor` does not.
- A copy keeps its actor in memory after its base actor is deleted, until reload; `token.baseActor` is null at once. An active effect can change `token.disposition` with no token update.

- A core owner may change dispositions directly; our `changeSide` query is stricter (GM only). `tests/net/sides.test.mjs` shows how to test a query through the real channel with fake documents.

**How to apply:** when a package handles tokens, check that these hold in a running Foundry (smoke checklist, section I) and correct this note. The gate ran the installed client classes in Node (lead-quality memory `foundry-client-in-node`); it found what plain stubs could not. Do that before handing over document code. Related: [[probing-src-in-foundry]]
