---
name: probing-src-in-foundry
description: How to exercise src modules inside running Foundry with a probe that never enters src/, plus steps that cost time in WP-013
metadata:
  type: reference
---

Used in WP-013 (2026-12-22), Foundry 14.371.

- Write a probe entry in the scratchpad that imports `src/animaprime.mjs` and the modules under test by absolute path, exposes them on
  `globalThis.probe`, and bundle it with the repo's esbuild over `dist/animaprime.mjs`. One bundle shares module state, so it tests the
  real code. Afterwards run `npm run build` and grep `dist/` for "probe".
- `npm run build` skips the packs while a world runs (locked). Build again once Foundry is back at `/setup`.
- Join form: `select[name=userId]`, `button[name=join]`; it appears a few seconds after the page. A second tab on `localhost/game` is
  a second window of the same user.
- `game.shutDown()` asks for confirmation when a player is still connected; the call then waits for a click.
- The installed client source (`resources/app/client`) is readable and settles most API doubts; the server is minified but greppable.
- Bad connections can be staged from the console: wrap `game.socket.emit` once to drop an answer, `game.socket.disconnect()` and
  `.connect()` for a drop. A drop under 5 s leaves the client with stale documents: check values, not only answers.
- Visiting `/license` or `/join` ends that browser's session: open a second window straight at `/game`.
- Silent death: replace `send`, `onmessage` and `close` of `game.socket.io.engine.transport.ws` by no-ops. Longer drop: also set
  `game.socket.io.opts.path` to a wrong path and restore it later. Keep a log in `sessionStorage`: it survives the reloads.
- A Chrome tab counts as hidden about 20 s after the last browser tool call on it, and is then really throttled (one timer a minute). Any
  call on it makes it visible again, so schedule events inside the page and read the log afterwards.
- Slow upload: queue `ws.send` and define `bufferedAmount` on the socket object. Ended login: open `/join` in another tab during a drop.
  Lost session: feed `game.socket.onpacket({ type: 2, nsp: "/", data: ["session", null] })`, then type 1.
- Always run a control where the fault does harm (as with the drain hidden in WP-026), or a pass proves nothing.
- Real faults: a small TCP proxy on 127.0.0.1 (cut, silence, hide the cookie), steered with curl. Close and launch the test world from outside the
  browser too: POST `/join` as the GM, then POST `/setup` with `worldShutdown` or `launchWorld`, with a cookie jar and an `Origin` header.
- After silence, a reload may hang on a dead HTTP connection although the WebSocket is back.
- The first browser call after switching tabs is often refused with "repeat the identical call once": chain nothing that depends on it.
- Keep a `browser_batch` under a minute: one of about 100 s lost the extension's connection and all its output.

See also [[foundry-common-runs-in-node]].
