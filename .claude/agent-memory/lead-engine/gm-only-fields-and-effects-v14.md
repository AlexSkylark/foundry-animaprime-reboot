---
name: gm-only-fields-and-effects-v14
description: How the v14 server guards gmOnlyFields (update refused, creation drops, embedded items too, unlinked tokens not guarded), effects written by hand, and defeat marks; run with server classes in Node
metadata:
  type: reference
---

Read for WP-022 (2026-12-22) in the installed 14.371 server and client source. The rights were not seen in a running Foundry when this was written: check the Result of WP-022 or smoke rows N6 before relying on them.

- `gmOnlyFields` on update by a non-GM: the server throws, "may only be modified by a GM or Assistant GM user", and nothing of the request is written. On creation the value is dropped without a word.
- Embedded items of a **world actor** count too: creation drops the value, an update is refused. Run with the server's own classes against 16 variants (WP-022b).
- **An unlinked token is open.** `actor.update({ items: [{ _id, system: { script } }] })` on a copy is stored when the token does not hold that card yet and the request has no `type` (or another one); `delta.system.enableEdit` always; so is a new token with such a delta. Seen on the real server and run in Node. Use `src/net/gm-only.mjs` before going by such a value.
- **Effects reach GM-only fields on linked actors too**, and the key `_source.system.x` changes the stored value in memory, so reading `_source` proves nothing. Seen on the client classes in Node (WP-027b). `AnimaPrimeActiveEffect` closes it; `trustedValue` in `src/documents/trust.mjs` is what to read.
- `_stats.lastModifiedBy` is set by the server, but any later write replaces it, so it proves nothing about one field.
- Scene flags are writable by a player only when a GM made them owner of the scene: the nearest thing to a store that only GMs write.
- So a player's own copy or import of a card has no script. Only a GM can restore it (`restoreBasics` for the basic ones).
- `ActiveEffect.fromStatusEffect` is async. The same data by hand: localized `name`, `img`, `statuses: [id]`, `showIcon` ALWAYS. Creating it in the same `modifyBatch` as the actor's update works on the real client classes in Node.
- `game.i18n.localize(key, data)` writes "undefined" for each `{word}` missing in `data`: never pass text a GM wrote as the key together with data.

Related: [[actor-creation-and-names-v14]], [[imitated-server-for-writes]]
