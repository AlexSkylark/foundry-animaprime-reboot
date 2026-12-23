---
name: foundry-server-database-in-node
description: How to run Foundry 14's own server database classes in Node to see what it does to a world, and what the stand-ins must hold or it reports false failures
metadata:
  type: reference
---

The v14 server's database layer (`dist/database/database.mjs` in the installed app) can be imported in Node: `common/server.mjs` first, then stand-ins for the globals `release`, `logger`, `config`, `packages`, `game`, `db`. For each document class: `connect()`, `migrateDocuments()`, `dump()`; compendiums through `db.defineCompendium`. It shows what Foundry does to a world folder without starting Foundry. It **changes the folder**: give it a copy.

False failures come from the stand-ins, not from the data:

- `game.model` needs every document class with its `coreTypes`, or "base is not a valid type".
- `game.packs` must be a Map (in the real server it is `db.packs`), or each card with a `compendiumSource` warns "Cannot read properties of undefined (reading 'get')". The value is kept even so.
- Migrate Setting and User first, as the server does, or macros fail.

**False successes too:** the server keeps scenes in memory (`dist/components/document-cache.mjs`). With a stub for `game.documentCache` two writes to a token without a delta both survive; with the real class the first is lost, as on the real server. Use the real class for anything that writes twice, and empty it before reading the result.

Found with it (WP-053): the server updates v11 core shapes itself, by `_stats.coreVersion` of each document. Opening a LevelDB only to read rewrites its files; a copy without `LOCK` and `LOG` opens well; on Windows a held `LOCK` answers EBUSY.

**How to apply:** for anything about stored worlds, before asking for a run in Foundry. It is not proof that a world opens there. See [[foundry-common-runs-in-node]], [[imitated-server-for-writes]], [[mutation-runs-need-a-control]].

**Requests of a user** (WP-022b, 2026-12-22): `db.DatabaseBackend.modifyDocument({ type, action, operation }, user)` runs a create, update or delete with the server's permissions and sanitizing, `user` being `User.fromSource({ _id, name, role })`. Needs besides: `packages.Module.getPackages`, `game.release`, `game.system.grid` with `distance` and `units`, `globalThis.getDocumentClass`, `globalThis.fromUuid` from `dist/core/utils.mjs`, `game.documentCache` with `get, set, addAll, delete, deleteAll`; creations with `keepId` and `keepEmbeddedIds`; the parent as `parentUuid`. A stand-in for the document cache hides faults that come from the cached scene: use the real `dist/components/document-cache.mjs` when two writes follow each other.

**Client and server together** (WP-022c, 2026-12-22): the client classes in the main thread ([[imitated-server-for-writes]]), the server classes in a worker thread, because both want the same globals. `SocketInterface.dispatch` posts the request to the worker, which drives `backend.socketListeners(socket)` with a socket of `{ user, on, to }`; so batches, dry runs and permissions are the real ones. It showed what neither half does alone: `token.update({ delta: {} })` helps on the server, but the client never sends it without `diff: false`. "F5" is reading the world again and booting the client from it; "restart" is emptying the cache too. Watchers of an earlier boot in the same process stay registered: count requests in a process of their own.
