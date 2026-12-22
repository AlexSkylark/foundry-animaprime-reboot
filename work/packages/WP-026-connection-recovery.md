# WP-026 · Recovering from a lost connection

| | |
|---|---|
| **Lead** | lead-engine |
| **State** | committed; gate passed with follow-ups K1 to K7, being fixed |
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

- [x] Observed in Foundry, as GM and as player: silent death (traffic blocked without closing), a drop of 2 s, of 8 s and of 60 s, a tab in the
      background for several minutes. Each recovers without F5 and shows the current state.
- [x] A slow server, a busy page or a throttled background tab causes no false alarm and no reload loop.
- [x] Unsaved text is not lost without a warning.
- [x] Idle cost measured: messages per minute and time per check.
- [x] Core's behaviour is unchanged if the internals this relies on are missing: the watchdog switches itself off and says so in the console.

---

## Plan

Done by the lead: one file, tied to the query layer.

1. Verify the approach in the installed source, then in Foundry: live setters, closing the transport, throttled timers, a harmless question.
2. `src/net/connection.mjs`, with its two decisions (`createHeartbeat`, `mayReload`) as plain functions in `logic.mjs` with tests; the banner; a test
   that nothing else uses the socket.
3. Take out of `window.mjs` and `queries.mjs` what only existed for unnoticed drops.
4. Observe every case as GM and as player with a probe in `dist/` only.

## Result

**Changed:** new `src/net/connection.mjs`, `styles/connection.css` (provisional), `tests/net/socket-use.test.mjs`; `src/net/{window,queries,documents,logic}.mjs`
and `README.md`; `tests/net/logic.test.mjs`; `src/animaprime.mjs`; `ANIMAPRIME.Connection.*` and `Query.NoConnection` in both languages.

**The approach, verified in 14.371**

- Attempts and longest pause can be changed on the live socket (observed). Closing the transport starts core's own reconnection at once (observed).
- The question is Foundry's own `"time"`. Core asks it every 30 s; the server answers it without rights or side effects, and only to a logged-in user of a
  running world (read). So a proxy that accepts data for a sleeping host does not count as alive.
- Core's own `reconnect` listener is removed on purpose: it reloads after 5 s or more, whatever the user is writing. Ours covers every drop.
- Nothing depends on the server's address, its ping settings or a fast answer.

**Drops, observed** (seconds; simulated in the page: traffic swallowed both ways while the socket stays open, or closed with reconnecting blocked)

| Case | Player | GM |
|---|---|---|
| Silent death | banner at 12, closed at 22, connected at 22.4, page ready at 23.9 | banner at 12.3, closed at 22.3, connected at 23.0, ready at 24.7 |
| 2 s | connected at 3.0, ready at 4.2 | connected at 2.5, ready at 3.9 |
| 8 s | connected at 10.7, ready at 12.0 | connected at 9.8, ready at 11.4 |
| 60 s | 9 attempts, connected at 67.1, ready at 68.5 | 9 attempts, connected at 67.4, ready at 69.0 |
| Tab hidden for 8 min or more, timers slowed to one a minute | no false alarm; then silent death: recovered after 200 s, still hidden | no false alarm; then a 2 s drop: ready 6.4 s later, still hidden |

In the four cases with the player's tab in view, the value the GM changed meanwhile was there after the reload, without F5. Not compared for the hidden tab.

**No false alarm, observed:** page frozen for 30 s; every answer 8 s late: nothing shown. Every answer 15 s late: the "not answering" banner comes and
goes, the connection is kept, no reload.

**Unsaved text, observed:** text in a form field or in the chat input holds the reload back and shows the banner with the button. Closing the form or sending
the message lets the page reload within 10 s. The button works. This found a defect, now fixed: after one sent message the chat editor counts as
changed for ever, and the page would never have reloaded by itself again.

**Also observed:** the fourth reload within 5 minutes is left to the button. With the internals made unrecognisable: one warning in the console, and core
reconnected and reloaded by itself. World closed by the GM: the player's page went to `/setup`, no banner, no loop. Clean build, fresh load: no
warning or error in either console.

**H1, H3 and the write of G2, observed:** see the third round in WP-013.
- Two GM windows, primary dropped 3.9 s: one `noAnswer` (not applied), then 5 of 5 and 5 of 5 applied and confirmed, right total.
- Drop during the takeover: one `noAnswer`, then 5 of 5.
- Cut during a write: two `noAnswer`; the write (+10) stayed, the one behind (+100) did not run, the next went on from the right value.

**Thresholds and why**

| Value | Reason |
|---|---|
| 10 s between questions | Half of the server's own ping, cheap, and frequent enough that it may also keep an idle connection open through a proxy. That last part is a hope, not a verified effect |
| 2 unanswered in a row | A death is noticed in 20 to 30 s. Counted in questions, not seconds, so a slowed or frozen tab cannot raise a false alarm |
| Pause between attempts up to 10 s, without end | Quick after a short drop, gentle on a host that has to wake up. Core gives up after about 5 s |
| 3 reloads in 5 min | Stops a loop on a connection that keeps failing |
| 30 s for a write | Only for a server that is slow but connected; a drop is noticed before |

**Idle cost:** 6 small questions and answers per minute and client; median 0.5 ms, worst 3 ms of 30, on this machine.

**Only read, not observed:** typing in a detached window and in a code editor; the browser's "online" event; a computer waking from sleep; two different GM users (H2);
the Portuguese texts on screen.

**Checks:** `npm run check`: exit 0, 1,326 tests in 21 files, with other packages' work in the tree. No probe in `dist/`.

**To check on The Forge** (nothing there was contacted; that its trouble is silent death remains an inference)

1. In the console after loading: no "not built as expected" warning. `game.socket.io.engine.transport.name` (websocket or polling), and
   `game.socket.io.engine.pingInterval` and `pingTimeout`.
2. `game.socket.io.engine.close()` in a player's console: banner, reload, current state.
3. Wi-Fi off for a minute: recovers without F5.
4. A page left idle for 30 to 60 minutes, visible and in the background: does the connection hold? The warning "The server has not answered" in the
   console tells that a silent death happened and was cured.
5. With the world put to sleep by the host while a page is open: does the page wait and recover, or does the host send it to its own page?
6. Whether the constant questions keep the host from putting an idle world to sleep, and whether that matters for the plan.

**For later packages**

- Interface: a sheet with an always open `<prose-mirror>` (not `toggled`) stays "changed" after it was saved, and would hold the reload back.
- WP-014 and WP-016: handle the code `noConnection`; look for the stored result of a request id before acting.

**Docs updated** (proposed text for files outside the scope)

`docs/foundry-migration.md`, new §3.1.1 "Lost connections":

- The server pings every 20 s and allows 600 s for the answer, so a connection that dies in silence goes unnoticed for up to about ten minutes (read).
- After a noticed drop core tries 10 times, about 0.5 s apart, then leaves for an error page (read). It reloads after a drop of 5 s or more; after a shorter
  one the page goes on without what it missed (✔ obs).
- `src/net/connection.mjs` replaces both. `game.socket.io.reconnectionAttempts()` and `reconnectionDelayMax()` can be set on the live socket, and
  `engine.close()` starts the reconnection (✔ obs).
- `<prose-mirror>.isDirty()` stays true after its value was reset, as in the chat input (✔ obs).

`docs/architecture.md`: in the table of layers, "`net/` … and the watchdog of the connection, the only user of `game.socket`".

## Gate

**Verdict: pass with follow-ups** (lead-quality, 2026-12-22, working tree on `f0584dc`, gated together with WP-013's third round). The
watchdog does what the acceptance list asks, and nothing found makes a page worse off than with Foundry alone. But two states remain in which a
page never recovers without F5 (K1, K2). They are rare, share one cause and probably one small fix. Fix both before the system is
played on The Forge: they are the owner's complaint in another form.

**Checks run**

| Check | Result |
|---|---|
| `npm run check` | exit 0; 1,327 tests in 21 files, WP-024's work included |
| Production build against architecture §6 | `animaprime.mjs` 23.5 kB of 60; `animaprime.css` 1.5 kB of 40 |
| 39 mutations of `logic.mjs` in scratch copies | 38 caught. Survivor: the repeat memory that never forgets *failed* tasks; `run` never rejects, so no effect today |
| Foundry 14.371, probe with fault injection in `dist/` only | below, and in WP-013's Gate |
| Clean bundle, fresh load | no error in the player's console. Of the GM's 15 filtered lines I read 8, all plain log lines |

**Observed to work**

- Silent death of the active GM's page: banner at 11 s, connection closed at 21 s, reloaded and answering after 24 s.
- Drops of 1.2 to 3.9 s: one reload each, then normal service.
- **Unsaved text in a code editor** (macro sheet, typed through the browser tool): the reload was held, the banner showed. A second drop meanwhile changed the banner
  and back. After saving, the page reloaded by itself with the text stored.
- **Unsaved text in a detached window** (typed with the browser's insert command, as the popup is out of the tools' reach): held. Closing the window let
  the page reload within 16 s.
- Reload limit reached: banner with the button; the button works. A write that is never confirmed: `noAnswer` at 10 s, reload at 31 s.
- Portuguese, on screen: *Lost*, *Outdated* with its button, *Reloaded* and *NoConnection* seen; *Silent* read from the banner. All correct.
- No unhandled rejection in any run.

**Foundry's `reconnect` listener.** It does two things: the notice "Server connection re-established" and the reload after 5 s. Only the notice is lost,
and ours replaces it. Nothing else in the client listens to that event (read, whole client source). The fallback returns before it changes
anything (read; the lead observed it).

**Follow-ups, most important first**

- **K1 · A drop while the world loads leaves a black page for good.** Until the interface exists, Foundry's own `disconnect` listener throws
  (`ui.notifications` is undefined). It runs before ours and inside socket.io's closing routine, so our listener is skipped **and socket.io never
  starts to reconnect**. `beat()` then returns at every call, as it takes "not connected" for "reconnecting".
  - Connection closed at `init`: black page, no banner, `isUpToDate()` still true; still so after 40 s.
  - Connection silent from `init`: "not answering" banner; at the third question the watchdog itself closes the transport, and the page stays black. Still so
    after 51 s.
  - Same exception in the console, `foundry.mjs:208967`. From `init` to the interface took 189 ms on this machine; on a remote host it includes several
    downloads and a question to the server.

  Foundry alone would fail in the same way, but the comment "a drop while the world loads counts too" does not hold. F5 cures it.
- **K2 · A connection that dies while reconnecting is not noticed.** `beat()` also returns while the new transport is open and the login is not yet
  answered, and socket.io has no deadline for that. Reproduced by dropping everything that arrives after the new transport opened:
  "Reconnecting…" for 267 s, when I stopped it. By the source it lasts until the server's ping limit, about ten minutes. A flapping line is just where this
  happens.

  For K1 and K2: let `beat()` count periods without a connection as well, and after a few close whatever is open and connect again, or reload.
- **K3 · A page whose login ended during the drop says "Reconnecting…" for ever.** The server answers `time` only to a logged-in user. I opened `/join`
  in another tab during a 7 s drop: after 76 s the page was connected, `session.userId` null, and still "Reconnecting…". It recovered once I logged
  in again in that tab. Foundry alone would have reloaded to the login page. `game.socket.session.userId` tells the case.
- **K4 · Work that keeps the server or the line busy for more than 20 to 30 s is cut off (read).** The question waits behind a large upload, such as a big
  import on a slow line, and the watchdog closes a connection that was alive. Foundry alone would finish. Worth a test before release.
- **K5 · After a server restart the page reloads at once, unsaved text or not (read).** The old session is gone and Foundry's `session` listener reloads.
  The README promises otherwise.
- **K6 · With the fallback active, WP-013's H1 to H3 are back (read),** because a short drop is no longer noticed. The README should say so, not only that
  Foundry's behaviour stays.
- **K7 · Small things.** The banner is not shown in a detached window, where the user may be typing. "Save what you are writing" also appears when only the
  reload limit holds the page back.

**Not verified:** a real network failure (all were simulated in the page), The Forge, sleep and wake, the browser's `online` event, a module that stops the
reload with its own "leave page?" question, a hidden tab (the lead ran it).

## Acceptance by the orchestrator

2026-12-22: committed with WP-013, not closed. Removing Foundry's own `reconnect` listener is approved, because it reloads over unsaved text. K1 to K3 (a page that never
recovers without F5) must be fixed before this package is done.
