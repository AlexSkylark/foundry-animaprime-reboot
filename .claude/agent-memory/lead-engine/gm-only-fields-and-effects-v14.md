---
name: gm-only-fields-and-effects-v14
description: How the v14 server guards gmOnlyFields (update refused, creation drops, embedded items too), effects written by hand, and defeat marks; read in source, not yet observed
metadata:
  type: reference
---

Read for WP-022 (2026-12-22) in the installed 14.371 server and client source. The rights were not seen in a running Foundry when this was written: check the Result of WP-022 or smoke rows N6 before relying on them.

- `gmOnlyFields` on update by a non-GM: the server throws, "may only be modified by a GM or Assistant GM user", and nothing of the request is written. On creation the value is dropped without a word.
- Embedded items count too: in the creation or update of an actor, in `delta.items` of a token. An embedded item without a stored counterpart is a creation, so its script is dropped. ActorDelta uses the template fields of Actor.
- So a player's own copy or import of a card has no script. Only a GM can restore it (`restoreBasics` for the basic ones).
- `ActiveEffect.fromStatusEffect` is async. The same data by hand: localized `name`, `img`, `statuses: [id]`, `showIcon` ALWAYS. Creating it in the same `modifyBatch` as the actor's update works on the real client classes in Node.
- `game.i18n.localize(key, data)` writes "undefined" for each `{word}` missing in `data`: never pass text a GM wrote as the key together with data.

Related: [[actor-creation-and-names-v14]], [[imitated-server-for-writes]]
