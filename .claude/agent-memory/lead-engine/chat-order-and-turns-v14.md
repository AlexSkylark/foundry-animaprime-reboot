---
name: chat-order-and-turns-v14
description: Messages of one batch share a server timestamp; game.time.serverTime is uptime, not a time of day (my mistake, seen in Foundry); where a page gets the server's clock
metadata:
  type: reference
---

From WP-027 (2026-12-22), read in the installed 14.371 and run on its client classes in Node, not seen in a running Foundry:

- The server gives a chat message its `timestamp` only if it has none, and the log is sorted by it. Messages created in one batch then all have the same one. `applyChanges` dates them (`src/net/chat-time.mjs`).
- **`game.time.serverTime` counts from the start of the world.** I took it for a time of day in WP-027, and cards stood at the top of the chat, "56 years ago". The tests and my Node harness hid it: their fakes said what I believed. **How to apply:** before a fake returns a value of Foundry, read where Foundry computes it.
- The server's time of day reaches a page only as `user.lastActivityTime` (own writes, activity of others, 0 until then), `_stats.modifiedTime`, and the `Date` header of a HEAD request.
- With `keepId` the server validates a given `_id`: 16 letters or digits, no spaces. A probe that builds ids from names has to strip the rest.
- `actor.hasPlayerOwner` is a getter of every client document.

Details of the API are in `docs/foundry-migration.md` §3.8. Related: [[combat-in-v14]], [[imitated-server-for-writes]]
