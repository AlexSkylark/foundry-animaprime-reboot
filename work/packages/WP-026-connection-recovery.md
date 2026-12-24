# WP-026 · Recovering from a lost connection

|                |             |
| -------------- | ----------- |
| **Lead**       | lead-engine |
| **State**      | done        |
| **Depends on** | WP-013      |

## Goal

The owner, 2026-12-22: players often lost the connection "for no reason" and had to press F5. The system cannot keep a network alive, but it can notice quickly, say so, recover alone, and never leave a player looking at an old state.

## What Foundry 14.371 does (read in the installed source, not measured)

- `dist/server/express.mjs`: `pingInterval` 20 s, `pingTimeout` **600 s**. When a connection dies silently (router, proxy, sleep, change of Wi-Fi) the browser waits for both before it notices: up to about 10 minutes of a page that looks alive and does nothing. This fits the owner's description.
- `client/game.mjs:470-538`: after a noticed drop it tries 10 times, about 0.5 s apart, then leaves for an error page, and only F5 helps.
- A drop under 5 s reconnects **without** reloading, and what was missed in between never arrives (observed in WP-013).

The owner, 2026-12-22: the game runs on **The Forge**, and the page "just stopped responding", with no red message. So core never saw a disconnect, which fits the silent death above.

Not known: what cut the owner's connections, whether v11 had the same values, and which values The Forge uses.

## Approach to verify first

A small watchdog on every client, in `src/net/connection.mjs`:

1. **Notice:** a light question to the server every 10 s or so, and at once when the tab is shown again or the browser comes back online. No answer in about 8 s, twice: close the dead transport, so that Foundry's own reconnection starts now and not in 10 minutes.
2. **Keep trying:** raise the number of attempts on the socket manager, so an outage of a minute or two does not end on the error page.
3. **Catch up:** after any drop, however short, the page may be out of date and reloads itself. If the person is typing or has an unsaved form open, show a banner with a button and wait.
4. **Say so:** a visible, localized banner while there is no connection, and no action can be started meanwhile.

`game.socket` is needed here and nowhere else: an exception to WP-013's rule for this file only (orchestrator, 2026-12-22). Replace the `stale` handling of `window.mjs` by this one if that makes both simpler.

## Acceptance

- [x] Observed in Foundry, as GM and as player: silent death (traffic blocked without closing), a drop of 2 s, of 8 s and of 60 s, a tab in the background for several minutes. Each recovers without F5 and shows the current state.
- [x] A slow server, a busy page or a throttled background tab causes no false alarm and no reload loop.
- [x] Unsaved text is not lost without a warning.
- [x] Idle cost measured: messages per minute and time per check.
- [x] Core's behaviour is unchanged if the internals this relies on are missing: the watchdog switches itself off and says so in the console.

---

## Plan

Done by the lead: one file, tied to the query layer.

1. Verify the approach in the installed source, then in Foundry: live setters, closing the transport, throttled timers, a harmless question.
2. `src/net/connection.mjs`, with its two decisions (`createHeartbeat`, `mayReload`) as plain functions in `logic.mjs` with tests; the banner; a test that nothing else uses the socket.
3. Take out of `window.mjs` and `queries.mjs` what only existed for unnoticed drops.
4. Observe every case as GM and as player with a probe in `dist/` only.

## Result

**Changed:** new `src/net/connection.mjs`, `styles/connection.css` (provisional), `tests/net/socket-use.test.mjs`; `src/net/{window,queries,documents,logic}.mjs` and `README.md`; `tests/net/logic.test.mjs`; `src/animaprime.mjs`; `ANIMAPRIME.Connection.*` and `Query.NoConnection` in both languages.

**The approach, verified in 14.371**

- Attempts and longest pause can be changed on the live socket (observed). Closing the transport starts core's own reconnection at once (observed).
- The question is Foundry's own `"time"`. Core asks it every 30 s; the server answers it without rights or side effects, and only to a logged-in user of a running world (read). So a proxy that accepts data for a sleeping host does not count as alive.
- Core's own `reconnect` listener is removed on purpose: it reloads after 5 s or more, whatever the user is writing. Ours covers every drop.
- Nothing depends on the server's address, its ping settings or a fast answer.

**Drops, observed** (seconds; simulated in the page: traffic swallowed both ways while the socket stays open, or closed with reconnecting blocked)

| Case | Player | GM |
| --- | --- | --- |
| Silent death | banner at 12, closed at 22, connected at 22.4, page ready at 23.9 | banner at 12.3, closed at 22.3, connected at 23.0, ready at 24.7 |
| 2 s | connected at 3.0, ready at 4.2 | connected at 2.5, ready at 3.9 |
| 8 s | connected at 10.7, ready at 12.0 | connected at 9.8, ready at 11.4 |
| 60 s | 9 attempts, connected at 67.1, ready at 68.5 | 9 attempts, connected at 67.4, ready at 69.0 |
| Tab hidden for 8 min or more, timers slowed to one a minute | no false alarm; then silent death: recovered after 200 s, still hidden | no false alarm; then a 2 s drop: ready 6.4 s later, still hidden |

In the four cases with the player's tab in view, the value the GM changed meanwhile was there after the reload, without F5. Not compared for the hidden tab.

**No false alarm, observed:** page frozen for 30 s; every answer 8 s late: nothing shown. Every answer 15 s late: the "not answering" banner comes and goes, the connection is kept, no reload.

**Unsaved text, observed:** text in a form field or in the chat input holds the reload back and shows the banner with the button. Closing the form or sending the message lets the page reload within 10 s. The button works. This found a defect, now fixed: after one sent message the chat editor counts as changed for ever, and the page would never have reloaded by itself again.

**Also observed:** the fourth reload within 5 minutes is left to the button. With the internals made unrecognisable: one warning in the console, and core reconnected and reloaded by itself. World closed by the GM: the player's page went to `/setup`, no banner, no loop. Clean build, fresh load: no warning or error in either console.

**H1, H3 and the write of G2, observed:** see the third round in WP-013.

- Two GM windows, primary dropped 3.9 s: one `noAnswer` (not applied), then 5 of 5 and 5 of 5 applied and confirmed, right total.
- Drop during the takeover: one `noAnswer`, then 5 of 5.
- Cut during a write: two `noAnswer`; the write (+10) stayed, the one behind (+100) did not run, the next went on from the right value.

**Thresholds and why**

| Value | Reason |
| --- | --- |
| 10 s between questions | Half of the server's own ping, cheap, and frequent enough that it may also keep an idle connection open through a proxy. That last part is a hope, not a verified effect |
| 2 unanswered in a row | A death is noticed in 20 to 30 s. Counted in questions, not seconds, so a slowed or frozen tab cannot raise a false alarm |
| Pause between attempts up to 10 s, without end | Quick after a short drop, gentle on a host that has to wake up. Core gives up after about 5 s |
| 3 reloads in 5 min | Stops a loop on a connection that keeps failing |
| 30 s for a write | Only for a server that is slow but connected; a drop is noticed before |

**Idle cost:** 6 small questions and answers per minute and client; median 0.5 ms, worst 3 ms of 30, on this machine.

**Only read, not observed:** typing in a detached window and in a code editor; the browser's "online" event; a computer waking from sleep; two different GM users (H2); the Portuguese texts on screen.

**Checks:** `npm run check`: exit 0, 1,326 tests in 21 files, with other packages' work in the tree. No probe in `dist/`.

**To check on The Forge** (nothing there was contacted; that its trouble is silent death remains an inference)

1. In the console after loading: no "not built as expected" warning. `game.socket.io.engine.transport.name` (websocket or polling), and `game.socket.io.engine.pingInterval` and `pingTimeout`.
2. `game.socket.io.engine.close()` in a player's console: banner, reload, current state.
3. Wi-Fi off for a minute: recovers without F5.
4. A page left idle for 30 to 60 minutes, visible and in the background: does the connection hold? The warning "The server has not answered" in the console tells that a silent death happened and was cured.
5. With the world put to sleep by the host while a page is open: does the page wait and recover, or does the host send it to its own page?
6. Whether the constant questions keep the host from putting an idle world to sleep, and whether that matters for the plan.

**For later packages**

- Interface: a sheet with an always open `<prose-mirror>` (not `toggled`) stays "changed" after it was saved, and would hold the reload back.
- WP-014 and WP-016: handle the code `noConnection`; look for the stored result of a request id before acting.

**Docs updated** (proposed text for files outside the scope)

`docs/foundry-migration.md`, new §3.1.1 "Lost connections":

- The server pings every 20 s and allows 600 s for the answer, so a connection that dies in silence goes unnoticed for up to about ten minutes (read).
- After a noticed drop core tries 10 times, about 0.5 s apart, then leaves for an error page (read). It reloads after a drop of 5 s or more; after a shorter one the page goes on without what it missed (✔ obs).
- `src/net/connection.mjs` replaces both. `game.socket.io.reconnectionAttempts()` and `reconnectionDelayMax()` can be set on the live socket, and `engine.close()` starts the reconnection (✔ obs).
- `<prose-mirror>.isDirty()` stays true after its value was reset, as in the chat input (✔ obs).

`docs/architecture.md`: in the table of layers, "`net/` … and the watchdog of the connection, the only user of `game.socket`".

## Gate

**Verdict: pass with follow-ups** (lead-quality, 2026-12-22, working tree on `efeee76`, gated together with WP-013's third round). The watchdog does what the acceptance list asks, and nothing found makes a page worse off than with Foundry alone. But two states remain in which a page never recovers without F5 (K1, K2). They are rare, share one cause and probably one small fix. Fix both before the system is played on The Forge: they are the owner's complaint in another form.

**Checks run**

| Check | Result |
| --- | --- |
| `npm run check` | exit 0; 1,327 tests in 21 files, WP-024's work included |
| Production build against architecture §6 | `animaprime.mjs` 23.5 kB of 60; `animaprime.css` 1.5 kB of 40 |
| 39 mutations of `logic.mjs` in scratch copies | 38 caught. Survivor: the repeat memory that never forgets _failed_ tasks; `run` never rejects, so no effect today |
| Foundry 14.371, probe with fault injection in `dist/` only | below, and in WP-013's Gate |
| Clean bundle, fresh load | no error in the player's console. Of the GM's 15 filtered lines I read 8, all plain log lines |

**Observed to work**

- Silent death of the active GM's page: banner at 11 s, connection closed at 21 s, reloaded and answering after 24 s.
- Drops of 1.2 to 3.9 s: one reload each, then normal service.
- **Unsaved text in a code editor** (macro sheet, typed through the browser tool): the reload was held, the banner showed. A second drop meanwhile changed the banner and back. After saving, the page reloaded by itself with the text stored.
- **Unsaved text in a detached window** (typed with the browser's insert command, as the popup is out of the tools' reach): held. Closing the window let the page reload within 16 s.
- Reload limit reached: banner with the button; the button works. A write that is never confirmed: `noAnswer` at 10 s, reload at 31 s.
- Portuguese, on screen: _Lost_, _Outdated_ with its button, _Reloaded_ and _NoConnection_ seen; _Silent_ read from the banner. All correct.
- No unhandled rejection in any run.

**Foundry's `reconnect` listener.** It does two things: the notice "Server connection re-established" and the reload after 5 s. Only the notice is lost, and ours replaces it. Nothing else in the client listens to that event (read, whole client source). The fallback returns before it changes anything (read; the lead observed it).

**Follow-ups, most important first**

- **K1 · A drop while the world loads leaves a black page for good.** Until the interface exists, Foundry's own `disconnect` listener throws (`ui.notifications` is undefined). It runs before ours and inside socket.io's closing routine, so our listener is skipped **and socket.io never starts to reconnect**. `beat()` then returns at every call, as it takes "not connected" for "reconnecting".
  - Connection closed at `init`: black page, no banner, `isUpToDate()` still true; still so after 40 s.
  - Connection silent from `init`: "not answering" banner; at the third question the watchdog itself closes the transport, and the page stays black. Still so after 51 s.
  - Same exception in the console, `foundry.mjs:208967`. From `init` to the interface took 189 ms on this machine; on a remote host it includes several downloads and a question to the server.

  Foundry alone would fail in the same way, but the comment "a drop while the world loads counts too" does not hold. F5 cures it.

- **K2 · A connection that dies while reconnecting is not noticed.** `beat()` also returns while the new transport is open and the login is not yet answered, and socket.io has no deadline for that. Reproduced by dropping everything that arrives after the new transport opened: "Reconnecting…" for 267 s, when I stopped it. By the source it lasts until the server's ping limit, about ten minutes. A flapping line is just where this happens.

  For K1 and K2: let `beat()` count periods without a connection as well, and after a few close whatever is open and connect again, or reload.

- **K3 · A page whose login ended during the drop says "Reconnecting…" for ever.** The server answers `time` only to a logged-in user. I opened `/join` in another tab during a 7 s drop: after 76 s the page was connected, `session.userId` null, and still "Reconnecting…". It recovered once I logged in again in that tab. Foundry alone would have reloaded to the login page. `game.socket.session.userId` tells the case.
- **K4 · Work that keeps the server or the line busy for more than 20 to 30 s is cut off (read).** The question waits behind a large upload, such as a big import on a slow line, and the watchdog closes a connection that was alive. Foundry alone would finish. Worth a test before release.
- **K5 · After a server restart the page reloads at once, unsaved text or not (read).** The old session is gone and Foundry's `session` listener reloads. The README promises otherwise.
- **K6 · With the fallback active, WP-013's H1 to H3 are back (read),** because a short drop is no longer noticed. The README should say so, not only that Foundry's behaviour stays.
- **K7 · Small things.** The banner is not shown in a detached window, where the user may be typing. "Save what you are writing" also appears when only the reload limit holds the page back.

**Not verified:** a real network failure (all were simulated in the page), The Forge, sleep and wake, the browser's `online` event, a module that stops the reload with its own "leave page?" question, a hidden tab (the lead ran it).

### Second round, after the gate (2026-12-22)

Every finding was reproduced on the committed code first (K6 is a text only), then observed with the change in Foundry 14.371.

|  | Before | Now |
| --- | --- | --- |
| K1, dropped at `init` | black page, still so after 29 s | connected at 10 s, ready at 12 (player) and 11 (GM) |
| K1, silent from `init` | not run again; the gate saw 51 s | banner at 20 s, ready at 42 (player) |
| K2 | "Reconnecting…", still so after 37 s | closed after 25 s, ready at 27 (player) and 28 (GM) |
| K3 | "Reconnecting…", still so after 40 s | login page within seconds of the connection; with unsaved text, a banner says that nothing can be saved any more (player and GM) |
| K4 | a 60 s upload was cut at 35 s and lost (with the sign described below hidden from the watchdog) | the same upload was confirmed after 60 s; no banner |
| K5 | page reloaded, typed text lost | banner, text kept for 26 s until the button was pressed; reloaded |
| K6 | - | README says what returns when the fallback is active |
| K7 | one text for all | three texts: unsaved, out of date, no longer logged in. The banner shows in detached windows, and its button works there |

**Design.** One rule instead of three special cases:

- `beat()` counts every period without a sign of life, connected or not. When the limit is reached it closes whatever is open; when everything is closed it starts a new connection, which does nothing while socket.io is trying by itself.
- Signs of life: a transport that opened, the server's ping, any packet, and a shrinking `bufferedAmount` of the WebSocket. Chrome lowers that value step by step while a message goes out (21 steps for 30 MB here). The server's pings alone are not enough: it sends the next one only after our reply, which waits behind the upload.
- Only an answer to `time`, or the server's word that the login is over, makes the page reload. (The second part was wrong while no world runs: L1, third round.)
- Foundry's `session` listener is replaced, as its `reconnect` listener was. It kept the session and reloaded at once when there was none.

**Run again after the change** (seconds)

| Case | Player | GM |
| --- | --- | --- |
| Silent death | banner at 15, closed at 25, ready at 27 | banner at 15, closed at 25, ready at 27 |
| 2 s | ready at 3.7 | ready at 3.5 |
| 60 s | connected at 62, ready at 63 | not run again |
| Unsaved text | form field, and a form in a detached window: held | chat input: held |
| No false alarm | every answer 15 s late: banner comes and goes, no reload | frozen for 30 s: nothing |
| Hidden tab | no false alarm for 7 min; then silent death: ready after 192, still hidden | no false alarm for 7 min; then a 2 s drop: ready after 5, still hidden |

Fallback (internals made unrecognisable): warning in the console, Foundry's listeners and its 10 attempts in place.

**Simulated:** the slow line (a queue in front of the socket's `send`, reporting what is left as a browser does), the ended session of K5 (the server's two packets, fed to the client), and all drops. K3 was real: `/join` opened in another tab of the same browser during the drop.

**Only read:** a real server restart; the drop before `init`, which nothing of ours can see; a very large answer over a slow line, which would still be cut.

A server that computes for long looks silent. Creating a journal entry of 30 MB kept it silent for 0.9 s here.

**Checks:** `npm run check`: exit 0, 1,428 tests in 25 files, with other packages' work in the tree. Five mutations of the new rule in `createHeartbeat`: all caught. Clean build, fresh load: no warning or error in either console. No probe in `dist/`.

**Addition to the proposed text** for `docs/foundry-migration.md`:

- Until the interface exists, core's `disconnect` listener throws, and socket.io then never reconnects (✔ obs). `game.socket.connect()` starts it again.
- After each connection the server sends `session`: `null` when the session is gone, followed by a disconnect; `userId: null` when the user is not logged in to the world, or **while no world is ready** (✔ obs). See the third round.
- `foundry.applications.detached.querySelectorAll()` searches the main and all detached windows (✔ obs).

### Second gate (2026-12-22, after the second round)

**Verdict: fail, narrowly.** K1 to K7 are fixed. One new case (L1) leaves a page that does not recover without F5, which this package was told to remove, and the committed version `cba6ca9` does recover there. Everything else is better than what is committed.

**Build:** a scratch copy of `cba6ca9` with only this package's changes (`connection.mjs`, `logic.mjs`, its test, README, `lang/`), so nothing of WP-015 or WP-024 is in it. Checks there: lint, format, boundaries and i18n pass, 1,428 tests in 25 files. Nine mutations of `createHeartbeat`, all caught. Minified: 27.4 kB of 60, CSS 1.4 kB of 40.

**How faults were made.** Not in the page this time: the browser reached Foundry through a small TCP proxy on this machine, which really cut, silenced or slowed the connection.

**Finding**

- **L1 · A page that reconnects while the world is not running reloads into Foundry's error page and stays there (observed).** While no world is ready, the server accepts the connection and sends a `session` _with_ an id but `userId: null`. The new listener takes that for an ended login and reloads at once. `/game` then shows "Critical Failure! There is currently no active game session … refresh this page", which never refreshes itself.
  - Reproduce: cut a player's connection for 4 s, close the world meanwhile, launch it again 15 s later. **New:** the error page, still there 40 s after the launch. **Committed version, same steps:** waits, reconnects, reloads, and the player is back in the game about 20 s after the drop.
  - When: the GM restarts the world while a player's connection is down, for example on a sleeping laptop.
  - Unsaved text would get the banner "your login has ended", which is not true there, and its button leads to the error page (read).
  - It contradicts "no reload into a host that is still waking up" above, the comment on `connect` in `connection.mjs`, and the README's "leads to the login page".
  - Foundry alone would reload into the same page after a drop of 5 s or more (read).
  - Suggestion: before believing "no user", ask `getWorldStatus`. The server answers it on every connection, logged in or not, and it is true only when the world is ready. If it is false, keep waiting and connect anew later: the login is only assigned when connecting.

**Findings of the first gate, reproduced again (seconds after the fault)**

|  | GM | Player |
| --- | --- | --- |
| K1, connection cut at `init` | connected at 10, ready at 12 | connected at 10, ready at 12; with the host away for 15: ready at 19 |
| K1, silent from `init` | banner at 20, ready at 41 | not run |
| K2, silent before / after the transport's handshake | before: ready at 23 | after: closed at 26, ready at 28 |
| K3, login ended by `/join` in another tab | text typed: held, _LoggedOut_ banner, button leads to the login | login page, 0.5 after the connection |
| K4, slowed line | 42 s upload (400 kB/s) saved, no banner | 80 s (50 kB/s) saved, no banner; 63 s (25 kB/s) saved, _Silent_ banner for the last 9 |
| K4, line dies during an upload | closed 25 after, ready at 27 | not run |
| K5, session gone (the server's own answer to a connection without its cookie) | text held; reloaded by itself once the text was deleted | reloaded at once |
| K7 | _Outdated_ text at the reload limit | banner and its button in a detached window |

**Foundry's `session` listener, compared with the source.** It does four things: keep the session (kept), reload when there is none (kept, now after the text is safe), log one line (lost, harmless), and finish the first connection (over before `init`, still done by Foundry's own). So the condition is met, except for L1.

- First login: normal in every load.
- Second user on the same machine: someone else logged in from another tab, then a 1 s drop: the page reloaded as the new user. Foundry alone would go on as the old one after such a short drop (read).
- Login ended while connected: nothing happens until the next drop, as with Foundry alone; then the login page.

**Regression**

- Silent death: banner at 15, closed at 25, ready at 26. In a hidden tab: closed after 24, ready after 27, still hidden.
- `distrustPage`: one reload. World closed by the GM: the player follows to the start page, no banner.
- No reload loop. At the limit the page waited with its banner and reloaded by itself once five minutes had passed since the first reload.
- Fallback: warning, Foundry's listeners and 10 attempts in place; drops of 2 s and 4.9 s did not reload; `distrustPage` did.
- Two GM users, 1,155 requests: 486 confirmed, 486 stored; none twice, none refused yet stored, none confirmed but missing. Without service: 1.4 s when the active GM dropped for 2.5 s, 28.5 s when it died in silence, 2.8 s when both dropped. In one more run the active GM had reached the reload limit, and nobody answered for the remaining 12 s although the other GM was back: the known limit in the README.
- Portuguese: _Unsaved_, _Outdated_, _LoggedOut_ and the button seen on screen, all correct.
- Clean build, fresh load: no warning or error in either console.

**Minor, no action needed now**

- **L2 · The end of an upload is invisible.** `bufferedAmount` reaches 0 while the system still holds data: the last 18 to 22 s gave no sign of life at 50 and 25 kB/s. A still slower line could be cut there. A line in the README would do.
- After a lost session the banner says "you are connected again" although the server has closed the connection. The advice is right.

**Not verified:** The Forge or any remote host, a real network failure outside this machine, sleep and wake, the `online` event, a real restart of the server, real modules.

### Third round, after the second gate (2026-12-22)

**L1**, reproduced first on the gated version: the player stayed on "Critical Failure!". The same dead end had two more ways in, both closed as well:

- _The session is gone and no world is running_, as after a restart of the server. Read in `views/game.mjs`; the wait and the return were observed.
- _The page request itself fails._ After a silent death the browser may reuse a dead HTTP connection for the reload. Observed by accident: the WebSocket was back, the reload hung, and a second cut turned it into the browser's own error page.

**How**

- `whatToDoWithoutLogin` in `logic.mjs` decides, from the session, `getWorldStatus` and the answer before: no world → wait; world running, but the login was looked up before that was known → connect anew; otherwise the login has ended.
- `reloadIfPossible` in `connection.mjs` asks `api/status` before every reload, the button's included. No world or no answer: a banner, and the next answer tries again. An answer that is not Foundry's: reload, as Foundry would.
- New text `Connection.NoWorld`. The comment on `connect` is gone with its listener: the page asks when `session` arrives.
- No answer: asked again every 10 s, and a line without signs of life is closed as before. A late answer cannot arrive: socket.io forgets its questions when the connection ends (read). A drop while waiting starts over.

**The world changes in between**

| Case | What happens |
| --- | --- |
| World closes between the status answer and the reload | `api/status` is asked last, so only its answer and the page request (about 0.3 s and one round trip) remain. Then still the error page (read) |
| World closes while the page is connected | Foundry's `shutdown` sends the page to the start page after 1 s, unsaved text or not, as it does to everyone (observed) |
| Another world is running when the page returns | Login page of that world, or its game if this browser is logged in there (read) |
| World still launching | Counts as not running, so the page waits. A reload at that moment would have ended the login (read in `views/join.mjs`) |

**Observed in Foundry 14.371** with real cuts by a small TCP proxy. Build: `cba6ca9` plus only this package's files. Seconds after the cut. (1) = seen only on this round's first build, before the check in front of the reload was added; the decision is the same in both.

| Case | Player | GM |
| --- | --- | --- |
| L1, no text | world launched after 17: in the game at 22 | (1) with a second cut while waiting; launched after 25: in the game at 38 |
| L1, unsaved text | (1) second cut while waiting: text kept, banner with button | text kept, banner with button; (1) sent after the return: saved, then the page reloaded by itself |
| Line goes silent while waiting | - | (1) back in the game after the launch |
| K3, `/join` in another tab | login page | text held, _LoggedOut_, button leads to the login |
| Session gone, no world | (1) waits; login page after the launch | - |
| Session gone, text held, button pressed without a world | _NoWorld_ banner, text kept; after the launch _LoggedOut_ again | - |
| 2 s drop | not run | back at 5 |
| Silent death, page just loaded | the check hung on a dead HTTP connection for 10, then a second cut: back at 47, no error page | (1) back at 31 |

Clean build, fresh load: no warning or error in either console.

**Not verified:** another world, the world closing in the last 0.3 s, a real restart of the server, `api/status` on The Forge.

**Checks** in the scratch copy: lint, format, boundaries and i18n pass; 1,434 tests in 25 files. Six mutations of `whatToDoWithoutLogin`, all caught.

**To check on The Forge, in addition:** `/api/status` in the browser answers Foundry's JSON with `"active": true` while the game runs.

**Addition to the proposed text** for `docs/foundry-migration.md`: `GET /game` without a world shows an error page that never refreshes itself; `GET /api/status` tells `active` without a login (✔ obs); `getWorldStatus` tells the same over the socket (✔ obs).

### Third gate (2026-12-22, after the third round)

**Verdict: pass.** L1 no longer reproduces, with or without unsaved text, and nothing fixed before came back.

**Build:** a scratch copy of HEAD (`17b005a`) plus only this package's files; from `lang/` only `Connection`. Lint, format, boundaries and i18n pass, 1,561 tests in 30 files. Eight mutations of `whatToDoWithoutLogin`, all caught. Minified: 39.2 kB of 60, CSS 1.5 kB of 40. Faults again by a TCP proxy, which also logged every page and `api/status` request.

| Case (seconds after the cut) | Page | Observed |
| --- | --- | --- |
| **L1** as in the second gate, no text | Player | _NoWorld_ banner; world launched at 18, `api/status` and one reload at 25, back in the game. No error page |
| **L1**, text typed in the chat, a second cut while waiting | GM | _NoWorld_, text kept; launched at 17, login back at 24, banner _Unsaved_, text still there. Text deleted: reloaded by itself |
| **L1**, line silent while waiting | Player | back in the game at 52. The tab was in the background, where the browser slows the timers |
| Session gone, no world, text typed | Player | _LoggedOut_; the button without a world: _NoWorld_, text kept; after the launch _LoggedOut_ again; text deleted: reloaded |
| K1, cut / silent from the moment the texts load | Player / GM | reloaded at 12 / at 41 |
| K3, login ended by `/join` | Player | one more connection, then the login page at 5 |
| Silent death | GM | reconnected at 31, reloaded |
| 4 s drop, both at once | both | reloaded at 6 and 9 |

At the reload limit the page waited with the _Outdated_ banner, as designed. All banners were read in Portuguese, _NoWorld_ and _LoggedOut_ also seen on screen. A fresh load of the clean build gave no warning or error in either console.

**Not run again:** requests in flight with two GM users, large uploads, the fallback, a full hidden-tab run. The code for uploads and for the queue is unchanged since the second gate, the fallback's condition too.

**Not verified:** as in the package: another world, a world closing in the last 0.3 s, a real restart of the server, `api/status` on The Forge.

## Acceptance by the orchestrator

2026-12-22: committed with WP-013, not closed. Removing Foundry's own `reconnect` listener is approved, because it reloads over unsaved text. K1 to K3 (a page that never recovers without F5) must be fixed before this package is done.

2026-12-22: accepted, and observed in Foundry 14.371 with a GM and a player. Closed.
