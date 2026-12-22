---
name: driving-foundry-v14
description: How to run checks in the owner's Foundry 14.371 through Chrome without restarting it, and the traps that gave false results in WP-001
metadata:
  type: reference
---

Learned in WP-001 (2026-12-22). API facts themselves are in `docs/foundry-migration.md` §6, not here.

- **System not listed, or `system.json` changed:** no restart needed. From the `/setup` page, POST `{"action":"resetPackages"}`
  to `/setup`, then reload. It only clears the package cache. The world must be closed (`game.shutDown()` as GM).
- **Second user:** `http://127.0.0.1:30000` has its own cookies, so GM (`localhost`) and player can be on at once.
- **Mouse drags** from the browser tool are often released before the drop. Put the windows side by side, and log
  `drop` / `dragend` before calling a missed drag a defect.
- **Script output** is cut at 1,000 characters per string and blocked if it looks like cookies or query strings: return
  short JSON and no URLs.
- **Permission probes** need a value different from the stored one. An update with no difference never reaches the server and
  looks like success. Confirm on the other client.
- **Probing sub-types** needs a manifest entry: patch `dist/` only, never `src/`, then rebuild.
- `hotReload` is off in the owner's application configuration; only the owner may change it.

See also [[gating-pure-rules]].
