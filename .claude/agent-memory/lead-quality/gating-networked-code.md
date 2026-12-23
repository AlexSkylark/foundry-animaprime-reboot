---
name: gating-networked-code
description: How to break code that runs across Foundry clients (queries, batches, windows, GM hand-over), with the setups that found real defects in WP-013
metadata:
  type: reference
---

Learned in WP-013 (2026-12-22), Foundry 14.371.

- **More than two users at once:** Chrome resolves any `<name>.localhost:30000` to this machine with its own cookies. Create throwaway users as GM, delete them at the end.
- **Setups that found defects:** a slow probe handler (read, wait, write) while a second GM window opens or another GM joins; `game.socket.disconnect()` then `.connect()` after 2 to 4 s (over 5 s Foundry reloads), once idle and once in the middle of a write; a flood from one player, then a repeat by another.
- **`modifyBatch`:** test every part being dropped by itself (invalid creation, `pre*` hook returning false), then compare the collections on _all_ clients. The GM's own window can show documents that were never saved.
- **Going to `/join` logs the user out**; going back to `/game` afterwards does not. Use the form again.
- **Mutation runs:** always include the unchanged file as the first case. In a dirty scratch folder it failed already, so every mutant looked "caught".
- **Token index:** `canvas.tokens.placeables` changes order; find tokens by name.

- **Regating a fix:** test the new messages for truth, not only the old bug. A "nothing was done" reply was a lie in WP-013 when two windows both heard the request; send several requests at once _before_ the clients have settled. Also try a client that missed a _user_ leaving: Foundry does not refresh who is online after a drop under 5 s.
- **Any promise awaited across a drop** may never settle: look for flags cleared only after it.
- Closing the first tab of the browser group mid-batch loses the group; close it in a call of its own.

- **Best judge of hand-overs:** a constant stream of requests, each leaving its id in a stored message, then compare every answer with the store (twice, refused yet stored, confirmed yet missing, lost updates). One run settles all of it.
- **Fault injection in the page:** wrap `game.socket.io.open` to block reconnecting and call `engine.close()`; for silence, swallow `transport.write` and `ws.onmessage`. Also try both at `init` and right after the new transport opens: Foundry's own listeners throw before the interface exists, which skips every later listener and the reconnection.
- **Better than faults in the page:** a small TCP proxy in Node (own port per user, a control port with CORS) that cuts, silences, slows or strips the cookie of the WebSocket. It is real for Chrome, also at `init` and for `bufferedAmount`. Cookies ignore the port; use different host names per user.
- **Always try "the world is closed and launched again during the drop"**, and run the committed version through the same steps: that is how a regression in WP-026 showed. Three drops in five minutes reach the reload limit: clear the counter between runs.
- `TokenDocument#x` can lag behind a move: restore positions from a value noted before the test.
- Never put `python` in a Bash call here: the Windows stub hangs until the timeout.

See also [[driving-foundry-v14]], [[gating-state-machines]].

`modifyDocumentBatch` of 14.371 tests each part alone first (dry run), then writes one by one: parts that only clash with each other pass the test and leave a partial write, and the server then fails before it tells the other pages. Try a linked and an unlinked token of the same actor in one fight: the copy inherits effects, so deleting or creating the same effect on both clashes (WP-029e, 2026-12-23).
