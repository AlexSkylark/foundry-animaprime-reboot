---
name: foundry-client-in-node
description: How to run Foundry's own v14 client document classes and database backend in Node to gate code without opening Foundry; which claims it can and cannot settle
metadata:
  type: reference
---

Used for WP-025 (2026-12-22) while Foundry was busy. The installed `resources/app/client/documents` load in Node 24 in under a second, and exposed three defects that hand-written stubs (the package's own tests) could not.

- `module.registerHooks`: map `@common/` and `@client/` to the installed folders; replace `client/canvas`, `applications`, `appv1`, `av`, `audio`, `packages`, `game.mjs`, `ui.mjs`, most of `helpers`, `common/prosemirror`, bare npm imports, `setup/` and `.pegjs` with generated stubs that export the same names. Keep `hooks`, `active-effect-registry`, `socket-interface`.
- Then build `game` by hand (`model`, `system.documentTypes`, `system.grid`, `compendiumArt.applyArt` returning the source, `documentIndex`, a few settings) and construct the collections in the order of `Game#initializeDocuments`, with `TokenDocument._preventActorDeltaAccess` true until the end.
- Replace `SocketInterface.dispatch` with an imitation server. Copy its real answers: a refused _batch_ returns `results` with an `error` each, no top-level error, so `modifyBatch` resolves.
- Settles: identity, side effects of updates, vetoes, what is sent. Does not settle: the server, permissions, several clients, UI. Say "installed client classes in Node", never "in Foundry".
- Better than an imitation (2026-12-23): the real server database classes run in a worker (`common/server.mjs`, `dist/database/database.mjs`, its `socketListeners`) on a folder of their own in the scratchpad. They settle permissions, validation and what is stored. An effect that is deleted and made again with the same id in one batch is refused, and the whole batch with it; imitations let that pass, and random tests on them found nothing.

It also refuted a theory of mine: I had read that copies have no actor during world load, but combatants build it first. Run it before writing the finding.

v14 facts seen this way: a copy's actor outlives the deletion of its base actor until reload; an effect on `token.disposition` changes the prepared value with no token update. Related: [[driving-foundry-v14]], [[gating-networked-code]]
