---
name: driving-foundry-v14
description: How to run checks in the owner's Foundry 14.371 through Chrome without restarting it, and the traps that gave false results in WP-001
metadata:
  type: reference
---

Learned in WP-001 (2026-12-22). API facts themselves are in `docs/foundry-migration.md` §6, not here.

- **System not listed, or `system.json` changed:** no restart needed. From the `/setup` page, POST `{"action":"resetPackages"}` to `/setup`, then reload. It only clears the package cache. The world must be closed (`game.shutDown()` as GM).
- **Second user:** `http://127.0.0.1:30000` has its own cookies, so GM (`localhost`) and player can be on at once.
- **Mouse drags** from the browser tool are often released before the drop. Put the windows side by side, and log `drop` / `dragend` before calling a missed drag a defect.
- **Script output** is cut at 1,000 characters per string and blocked if it looks like cookies or query strings: return short JSON and no URLs.
- **Permission probes** need a value different from the stored one. An update with no difference never reaches the server and looks like success. Confirm on the other client.
- **Probing sub-types** needs a manifest entry: patch `dist/` only, never `src/`, then rebuild.
- **Documents created in one request come back in any order** (7 to 9 of 12 runs). Find them by name; it broke a setup script silently.
- **Tampered client:** wrap `game.socket.emit` and change a JSON copy of the request. The server overwrites a message's author, but stores `system` data it cannot check, as it does not know our models.
- Serve long probe scripts from `dist/` and `import()` them instead of pasting. The reload limit of WP-026 (3 in 5 min) fakes a stuck page.
- `hotReload` is off in the owner's application configuration; only the owner may change it.
- **Others commit while a run is on.** Note HEAD before and after, and compare the byte counts the build prints; repeat the steps the new commit touches (WP-014, K8).
- **Clicks by coordinate:** the page height can change mid-run, and chat pop-ups fade in seconds. Read positions from the DOM right before, open the chat log, and check a dialog with several targets for content that cannot scroll.
- A player canvas is dark without vision: turn off token vision on test scenes before marking targets by hand.
- **Page height:** `resize_window` may do nothing here (WP-031). Foundry refuses to be framed; do not work around it. A pop-up from a real click (`window.open('/game','p','popup,…')`, then `resizeBy`) has a true size and can be scripted from its opener, but not photographed or wheeled. Opening `/join` logs that browser origin out.
- HTML files under `dist/` are served as text, scripts and JSON are not blocked on normal pages.
- Closing the world while the player's tab is open asks for a confirmation: close that tab first.
- `prepare()` of the WP-014 script stops at a deleted A2, after the hero has already been set.
- **Someone else may be in the world** as the same Gamemaster (WP-032: the owner, in Foundry's own window). Signs: windows you did not open, since `renderSheet` opens on every window of that user, and changes in Foundry's debug log. Look at the log and at who is connected before changing scenes, `dist/` or closing the world. Never create a scene as active: it pulls everybody. Use `view()`.
- **Two scenes stored as active** after creating one with `active: true`: clients show none active and `activate()` answers with an empty change. The server is right; reload and look.
- **Slow server:** wrap `game.socket.emit` with a `setTimeout`. **Slow styles:** delay `document.head.append`. **Missing file:** move it out of `dist/` and back.
- A chat message made for a player has the Gamemaster as author: find test messages by speaker and time.
- `gmOnlyFields` of the manifest holds for actors, not for `ActorDelta` (unlinked tokens).
- Clean up the world in a call of its own and read its answer before closing tabs; a refused batch followed by closed tabs left test data behind.

See also [[gating-pure-rules]].
