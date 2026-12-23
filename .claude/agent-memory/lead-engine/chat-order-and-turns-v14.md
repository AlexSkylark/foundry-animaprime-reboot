---
name: chat-order-and-turns-v14
description: Several chat messages in one batch share a server timestamp unless they bring their own; hasPlayerOwner is on every client document; read in 14.371 source, run only in Node
metadata:
  type: reference
---

From WP-027 (2026-12-22), read in the installed 14.371 and run on its client classes in Node, not seen in a running Foundry:

- The server gives a chat message its `timestamp` only if it has none, and the log is sorted by it. Messages created in one batch then all have the same one. Where the order matters, set `game.time.serverTime + i`.
- With `keepId` the server validates a given `_id`: 16 letters or digits, no spaces. A probe that builds ids from names has to strip the rest.
- `actor.hasPlayerOwner` is a getter of every client document.

Details of the API are in `docs/foundry-migration.md` §3.8. Related: [[combat-in-v14]], [[imitated-server-for-writes]]
