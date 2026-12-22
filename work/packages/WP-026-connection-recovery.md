# WP-026 · Recovering from a lost connection

| | |
|---|---|
| **Lead** | lead-engine |
| **State** | waiting for the WP-013 gate |
| **Depends on** | WP-013 |

## Goal

The owner, 2026-12-22: players often lost the connection "for no reason" and had to press F5. The system cannot keep a network alive, but it can notice
quickly, say so, recover alone, and never leave a player looking at an old state.

## What Foundry 14.371 does (read in the installed source, not measured)

- `dist/server/express.mjs`: `pingInterval` 20 s, `pingTimeout` **600 s**. When a connection dies silently (router, proxy, sleep, change of Wi-Fi) the
  browser waits for both before it notices: up to about 10 minutes of a page that looks alive and does nothing. This fits the owner's description.
- `client/game.mjs:470-538`: after a noticed drop it tries 10 times, about 0.5 s apart, then leaves for an error page, and only F5 helps.
- A drop under 5 s reconnects **without** reloading, and what was missed in between never arrives (observed in WP-013).

The owner, 2026-12-22: the game runs on **The Forge**, and the page "just stopped responding", with no red message. So core never saw a
disconnect, which fits the silent death above.

Not known: what cut the owner's connections, whether v11 had the same values, and which values The Forge uses.

## Approach to verify first

A small watchdog on every client, in `src/net/connection.mjs`:

1. **Notice:** a light question to the server every 10 s or so, and at once when the tab is shown again or the browser comes back online. No answer
   in about 8 s, twice: close the dead transport, so that Foundry's own reconnection starts now and not in 10 minutes.
2. **Keep trying:** raise the number of attempts on the socket manager, so an outage of a minute or two does not end on the error page.
3. **Catch up:** after any drop, however short, the page may be out of date and reloads itself. If the person is typing or has an unsaved form open,
   show a banner with a button and wait.
4. **Say so:** a visible, localized banner while there is no connection, and no action can be started meanwhile.

`game.socket` is needed here and nowhere else: an exception to WP-013's rule for this file only (orchestrator, 2026-12-22). Replace the
`stale` handling of `window.mjs` by this one if that makes both simpler.

## Acceptance

- [ ] Observed in Foundry, as GM and as player: silent death (traffic blocked without closing), a drop of 2 s, of 8 s and of 60 s, a tab in the
      background for several minutes. Each recovers without F5 and shows the current state.
- [ ] A slow server, a busy page or a throttled background tab causes no false alarm and no reload loop.
- [ ] Unsaved text is not lost without a warning.
- [ ] Idle cost measured: messages per minute and time per check.
- [ ] Core's behaviour is unchanged if the internals this relies on are missing: the watchdog switches itself off and says so in the console.

---

## Plan

## Result

## Gate

## Acceptance by the orchestrator
