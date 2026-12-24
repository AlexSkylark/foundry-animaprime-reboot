# WP-013 · Query layer

|                 |                                                                          |
| --------------- | ------------------------------------------------------------------------ |
| **Lead**        | lead-engine (workers: foundry-engineer, qa-tester for the Foundry check) |
| **State**       | done                                                                     |
| **Base commit** | the commit "WP-001: System boots clean…"                                 |
| **Branch**      | shared working tree on `main`; the orchestrator commits                  |
| **Depends on**  | WP-001 (done)                                                            |

## Goal

One small, safe channel through which a player's client asks the GM's client to do something. Actions (WP-014) and turn control (WP-016) are built on it, so its guarantees must be right and written down.

## Read first

- `docs/adr/0004-*.md` and `docs/adr/0008-gm-rolls-and-owns-the-record.md`; `docs/architecture.md` §1, §2.
- `docs/foundry-migration.md` §3.1: handler signature, errors and timeouts as observed in 14.371.
- `.claude/agent-memory/lead-quality/driving-foundry-v14.md` before driving Foundry.

## Scope

**In** — this package owns `src/net/`, `tests/net/`, the registration call in `src/animaprime.mjs`, its own keys in `lang/*.json`, this file.

- Registration of named queries under the `animaprime-reboot.` prefix.
- `askGM(name, data)`: same path for GM and player; a clear, localized error when no GM is connected, when the query is refused, and when it times out.
- A serial queue: handlers never interleave, and one that throws does not block the next.
- Sender checks: helpers that say whether the asking user may act for a document. They use the `user` Foundry gives the handler, never an id from the data.
- Repeats: a request id chosen by the caller, so the same request arriving twice is applied once.
- A batched update helper: one update per document.

**Out** — the actions, turn control and chat messages themselves.

## Acceptance

- [x] `npm run check` passes.
- [x] Unit tests for the queue, the validation helpers, the repeat guard and the batching, without mocking Foundry's API (architecture §8): keep that logic in functions that take plain values.
- [x] Observed in Foundry 14.371 with a GM and a player connected: a trivial query round-trips; a refusal and a handler error reach the player as a readable message; two simultaneous requests run one after the other; a repeated request id applies once.
- [x] Observed with no GM connected: a clear message, and nothing changes.
- [x] Clean console on both clients. No use of `game.socket`.
- [x] The probe query used for the checks is not in the committed code.

## Decisions and context

- Foundry 14.371 is at `http://localhost:30000`, at `/setup`, with the system linked. Use the world `animaprime-reboot-test` (users Gamemaster and Test Player, no passwords); the player goes through `http://127.0.0.1:30000`.
- The owner's machine: do not stop, restart or reconfigure Foundry, install modules, download anything, or open any other world. Return Foundry to `/setup` at the end.
- This is the only package allowed to run `npm run build`, `npm run dev` or `npm run check` for now; one build at a time.
- WP-012 (`src/data`, `packs-src`, `tests/data`), WP-021 (`src/rules/strike.mjs` and its test) and WP-011's gate run in this same tree. Do not edit their files. No commits, branch switches, stashes or resets. A failure in their unfinished files is theirs: mention it and go on.

---

## Plan

Done by the lead: the whole is about 250 lines and its parts depend on each other, so a brief would cost more than the work.

Reading the installed 14.371 (client source and server relay) first showed four things the design has to handle:

- The server sends a query to **every window** the asked user has open, and the first answer wins. A GM with Foundry open twice would apply everything twice. So one window per GM is chosen (`window.mjs`).
- Without a `timeout`, a GM who leaves mid-query leaves the asker waiting for ever. So `askGM` always sets one.
- `foundry.documents.modifyBatch` writes several operations in one request, but it does not reject when the server refuses, and it skips an invalid update while writing the rest. So `applyChanges` validates first and checks the answer.
- Any user can query any other. So a client that is not the active GM's refuses.

Tasks: 1. `logic.mjs` with tests (queue, repeat guard, batching, request id). 2. `queries.mjs`, `window.mjs`, `documents.mjs`, registration, strings, README. 3. Probe build in `dist/` only, checks in Foundry, clean rebuild, `npm run check`.

## Result

**Changed:** new `src/net/{logic,queries,window,documents}.mjs`, `tests/net/logic.test.mjs`; `src/net/README.md` holds the API, the guarantees and what a handler must do; `src/animaprime.mjs` registers (no queries yet) and starts answering in `ready`; `ANIMAPRIME.Query.*` (6 strings) in both languages.

**Verified** (each line names the command run or the observation made):

- `npm run check`: passes with Foundry at `/setup`; 332 tests, 24 of them in `tests/net`. With WP-012's unfinished files in the tree.
- Foundry 14.371, 2026-12-22, by the lead. The checks used a probe entry kept outside the repository and bundled into `dist/` only; `dist/` was rebuilt afterwards and holds no probe.
  - Round trip: player to GM, and GM to self. The handler saw "Test Player" although the data claimed another user.
  - A refusal, and a handler that throws, reach the player as our text; the thrown detail stayed in the GM's console.
  - Two simultaneous requests (600 ms and 100 ms) logged start A, end A, start B, end B.
  - One id sent twice at once and once more later: three equal answers, the actor changed by 1. An id repeated after a timeout got the running handler's answer; it ran once.
  - No GM: "No Gamemaster is connected, so nothing was done.", also shown as a notification; no value changed.
  - GM leaves mid-request: the player gets `noAnswer` at the timeout. Player's connection cut: `noAnswer` one second after it.
  - Two windows of the same GM: only the newer ran the handler, value changed once. Newer one closed: the next request got `noAnswer` and changed nothing, the older window took over, the request after that worked.
  - Forged input: a player's claim to be the GM's window, a missing envelope, and nine bad uuids (malformed, compendium, wrong type…) were all refused.
  - `mayActFor` as player: own character's item yes; an adversity's token and combatant, and a combat, no.
  - `applyChanges`: two actors, two unlinked tokens of one actor and two combatants, seen on the player's client. With one invalid update, nothing was written. With a message whose `_id` already exists, the server refused all of it.
  - Console, clean build, GM and player: no warning or error. During the probes the GM's showed only the two errors provoked on purpose.
- `grep game.socket src`: nothing.

**Not verified:**

- The `notPermitted` text (needs a change to the world's permissions), and the Portuguese texts on screen.
- Two different GM users at once, and an Assistant as the active GM.
- A second player: one user's ids not clashing with another's is by construction only.
- `window.mjs` has no unit test: it is all Foundry API.

**Docs updated** (proposed text for files outside the scope):

`docs/foundry-migration.md` §3.1, add (✔ obs unless marked):

- The query goes to every window the asked user has open; each runs the handler and the first answer wins. `src/net/window.mjs` picks one.
- Always pass `timeout`. Without one, an asked user who disconnects leaves the asker waiting for ever (read in the server code).
- If the asker's own connection drops, neither answer nor timeout arrives; `askGM` keeps its own deadline.
- Queries that arrive while a client loads are held and delivered just before `ready` (read in the client source).
- `foundry.documents.modifyBatch` writes several operations in one request, and the server checks all before writing any. It does not reject when the server refuses (it returns fewer results), and it skips an invalid update but writes the rest (read).
- `create` with `keepId: true` fails if the `_id` exists.

`docs/architecture.md` §8: add a row "Unit | `src/net/logic.mjs` | Vitest".

### Second round, after the gate (2026-12-22)

**Changed:** `src/net/*`, `tests/net/logic.test.mjs` (34 tests), `ANIMAPRIME.Query.Moved` added and `Query.Failed` reworded in both languages.

| Finding | State | How |
| --- | --- | --- |
| G1 | fixed | Creations are built, and updates cleaned, before sending; the count is taken first; anything short of it throws. A field that does not exist throws too. Docstring corrected |
| G2 | fixed | 5 s deadline on the write; the asker gets `noAnswer`; the GM's window reloads itself (see below) |
| G3 | fixed | Rights are checked when a request starts and again when it writes. Before each request the windows settle through the server who runs it, so two that both think they are primary end up with one. What remains is in the README |
| G4 | fixed | Memory per user; running requests are never dropped |
| G8, G9, G10, G11 | fixed | G11: a window whose claim was lost claims again at the next request, which itself gets `noAnswer` |
| G5, G6, G7 | documented in the README | G6: holding the request would apply it after the asker had given up |

Two decisions to confirm:

- **The GM's window reloads itself after a write that was not confirmed.** The first version only told the GM and went on. In Foundry the window still had the old value and the next request overwrote the write (14 became 5). Foundry does the same reload after a drop of 5 s or more.
- **One extra round trip from the GM's client to the server per request** (all of it about 2 ms here, more on a remote host). It replaces noticing a reconnect, which Foundry offers only through `game.socket`, barred by the acceptance list.

**Verified in Foundry 14.371** with a probe in `dist/` only, one GM (one or two windows) and one player:

- G1: unknown message type, bad `whisper`, unknown field: nothing written, throws. Hook vetoing the message, then one vetoing the actor: throws, the other part is written. Same value again, alone and beside a real change: succeeds. Unlinked token plus an effect on it, and a deletion: succeed.
- G2: connection cut 30 ms after a write was sent, its answer dropped, back after 2 s. Both askers got `noAnswer`; the write (+10) stayed; the one queued behind (+100) did not run; the GM's window reloaded; the next request (+1) gave the right total.
- G3, second window opened during a 14 s handler: a request through the new window applied; the old handler and the one queued behind it were refused, nothing overwritten. Primary window cut for 3.9 s while the other took over: both thought they were primary; the next request applied once with one message, then only one was primary. Five more at once: right total, five messages.
- G4: the GM's user sent 510 requests; the player's repeat of an applied id still did not run again.
- G11: the claim swallowed by a stub on the GM's client: one `noAnswer`, then answers.
- Clean build, fresh load: no warning or error in the console of the GM or the player.

**Unit tests:** repeat memory, deadline, first claim, and the five gaps of G10.

**Checks:** `npm run check` passes with Foundry at `/setup`, other packages' work in the tree. No `game.socket` in `src`; no probe in `dist/`.

**Not verified:** the G3 fix with two different GM users (same check, but only windows of one user were run); the refusal text `Moved` in Portuguese on screen; a remote host.

**Addition to the proposed text** for `docs/foundry-migration.md` §3.1: after a connection drop under 5 s Foundry does not reload, and what the client missed never arrives (✔ obs).

### Third round, together with WP-026 (2026-12-22)

H1 to H3 all came from drops too short for Foundry to notice. WP-026 ends that state: from the moment of a drop a page neither asks nor answers until it has reloaded. What existed only to live with it is gone: the round trip per request, the windows' memory of turns, the ping, and the reload after a write. The second round's description of those, and its two decisions to confirm, no longer apply.

| Finding | State | How |
| --- | --- | --- |
| H1 | fixed | `Moved` comes only from the window that holds the request. A window that is not primary, or that had a drop, stays silent: the asker gets `noAnswer` |
| H2 | fixed by construction | The page that missed the other GM leaving has reloaded before it answers again. Two GM users were not run |
| H3 | fixed | The probe has a local deadline and `probing` is always cleared; a claim that is lost with the connection is made again by the reload |
| H4 | fixed | Docstring and README: the same id helps only if the handler also recognises it from stored state; look for the message first |
| H5 | fixed | Notification after the reload, banner before it |
| H6 | fixed | `ForcedDeletion` named in the docstring of `applyChanges` |

Two changes in behaviour: `askGM` fails at once with the new code `noConnection` when its own page is offline or out of date, and the deadline of a write is 30 s instead of 5 s. The queue must wait for a slow server, because the next handler would otherwise read old values; a real drop no longer needs this deadline.

What was observed is in WP-026's Result.

## Gate

**Verdict: fail** (lead-quality, 2026-12-22, working tree on `339a863`). No way was found for a player to do something they may not, or to act as someone else. But G1 to G4 break guarantees that the README or `applyChanges` states and that WP-014 and WP-016 will build on. The fixes are small and the design stands.

**Checks run**

| Check | Result |
| --- | --- |
| `npm run check`, before Foundry was opened | exit 0; 375 tests in 10 files, 24 of them in `tests/net`; layer boundaries ok |
| `npm run check`, at the end | stops at i18n: 3 unknown keys, all in WP-018's unfinished `src/scripting`. Lint and tests pass |
| `grep game.socket src`; imports of `src/net` | no use of `game.socket`; `net` imports only `config` and itself |
| 28 mutations of `logic.mjs` in a scratch copy | 23 caught, 5 survive (G10) |
| Foundry 14.371, probe handlers in `dist/` only, up to 5 clients: two GMs, an Assistant, two players, a second GM window | below |
| Clean `npm run build` at the end; search of `dist/` for the probe | built; no probe left |

**Attacks from a player's console, run in Foundry**

| Attempt | Outcome |
| --- | --- |
| Act on an actor owned by nobody, or by another player | refused, unchanged |
| Name the GM as `user` in the envelope | the handler still saw the player |
| Claim to be the GM's window, as a player and as another GM | rejected; the window stayed primary |
| Null, text, missing, short, array and `__proto__` ids; user, compendium and object uuids | all refused |
| Send straight through the socket without `QUERY_USER` | rejected by the server |
| Ask a GM or Assistant who is not the active one | refused, unchanged |
| Reuse another player's request id | own refusal; neither read nor used up the other's |
| Make the GM's client forget another player's request | **succeeds: G4** |
| Block the queue | **succeeds: G5** |

Read only, not run: answering in the GM's place. The server passes a query, and accepts its answer, only on the recipient's sockets.

**Guarantees seen to hold**

- 10 simultaneous sends of one id applied once. 20 overlapping requests ran without overlap in one window.
- Two GMs online: only the active one ran the handler, and one message was created. An Assistant alone as active GM: actor and message written.
- Primary window closed while it is not needed: the other one takes over.
- `notPermitted`, `noGM`, `noAnswer`, `failed` and both refusal texts: correct in Portuguese. All but `noGM` were also seen as notifications.

**Must change**

- **G1 · `documents.mjs:46-49`: `applyChanges` succeeds although part was not written.** `modifyBatch` empties the caller's own operations in place, and `sent` is counted afterwards, so what the client dropped is never noticed. Seen in Foundry:
  - valid update plus a message of an unknown type, or with a bad `whisper`: update written, **no message**, call resolves;
  - the same with a `preCreateChatMessage` hook returning false, which any module can do;
  - `preUpdateActor` returning false: message written, **update missing**, call resolves.

  Under ADR-0008 the message is the record, so an effect without its record, or the reverse, must not pass as success. Expected: the docstring's "an invalid part means nothing is written". Validate creations before sending, and count what was asked for before the call. A hook's veto is only known during the call: there it must at least throw.

- **G2 · `logic.mjs:13`, `documents.mjs:46`: a short connection drop during a write stops the queue for good.** The server's answer is lost, the handler never settles, and every later request waits behind it. Reproduced: the GM's socket closed just after a write was sent and reopened 2 s later. The write was applied, the GM showed as online and primary, and all later requests ended in `noAnswer` until the GM reloaded; nothing told the GM. Expected: a deadline on the write, after which the queue goes on and the asker gets "unknown".
- **G3 · `queries.mjs:98-109`, `window.mjs`: "in one window, one at a time" fails when the answering client changes.** Rights are checked when a request arrives, not when its turn comes. Three cases seen:
  - _The GM opens a second window while the first is working:_ the new one answers at once, beside the old one. Threat went 9 → 19, then the old handler wrote 10. A request id already applied ran again.
  - _A GM who takes precedence joins:_ the same, 59 overwritten by 50.
  - _The primary window drops for 3.9 s while the other takes over:_ **both stay primary, until one is reloaded.** One request created two messages. This is wider than the known gap in the Result: no new window has to open.

  The probe handler for the first two took 18 to 19 s, so real handlers leave a far smaller opening; queued ones widen it. Expected: check again just before each task starts, and claim or verify again on reconnect. What stays possible belongs in the README, which now mentions only the lost memory.

- **G4 · `queries.mjs:14`: one player can erase another's repeat memory.** The 500 entries are shared by all users and refused requests count. QA Player 2 sent 501 requests for a missing actor in 234 ms; Test Player's repeat of an applied id then ran again (2 → 3; without the flood it stayed at 2). Entries still running can be dropped too (read). Expected: a memory per user.

`_id: requestId` on the message, which the README recommends, stops the _double run_ in G3 and G4 (seen: the server refused the whole second batch). It does not stop the overwritten value in G3.

**Follow-ups**

- **G5 · No limit per user (low).** About 10 ms per written request: 400 took 3.9 s, so some 1,000 delay everyone past the timeout. With 15 one-second requests queued, another player got `noAnswer` and the change was applied seconds later. Needs a hostile player.
- **G6 · Requests are lost while a GM loads.** A GM counts as active before their client can answer. A request sent as the second GM took over got `noAnswer` after 10 s, though the first GM was still there. Better: hold it until the window's claim is back.
- **G7 · `documents.mjs:46`: after a refused batch, the GM may see a message nobody else has.** Seen: 6 messages in the GM's window, 5 for the player and in the GM's other window. `updateActor` hooks also ran for a change that was not saved. Embedded effects were not affected. The README should not present the server's refusal as free of side effects.
- **G8 · README texts.** (a) "Reuse the id to ask again" makes a refusal stick after the user changes their choice: a new id after any answer, the same one only after `noAnswer`. (b) The example `system.threat` (`logic.mjs:45`) is not a field; such an update writes nothing and resolves (seen with that path). (c) A player owns the messages they create, so `requireOwner` proves nothing about a ChatMessage; WP-014 must also check that a GM wrote it (read).
- **G9 · `queries.mjs:78-82`: an unregistered query name becomes "may still have gone through"** (read). It was never sent.
- **G10 · Tests that would miss a defect:** updates of different types in one operation, `system.threat` against `system.threatDice` as a false clash, `1` against `"1"`, an underscore in an id, a document without `parent`.
- **G11 · `window.mjs:29-32`: a lost claim leaves that GM silent until reload** (shown with a stubbed relay, not in Foundry).

**Not verified**

- The two-window and two-GM cases with real, short handlers: none exist yet.
- A primary window frozen for more than 2 s, a very large payload, and any module's hooks.
- The player's console on the clean build. The GM's had no warning or error.

**State left behind:** Foundry at `/setup`. In `animaprime-reboot-test` the throwaway users, actor, effects and messages are deleted and the `QUERY_USER` permission is back to its original value.

### Second gate (2026-12-22, after the second round; working tree on `4a3a11e`)

**Verdict: fail, narrowly.** G1 to G4 no longer reproduce, and `applyChanges` raised no false alarm. But the new `Moved` answer can say "nothing was done, try again" about a request that is applied (H1). The README tells callers to try again with a **new** id after `refused`, so the retry is applied as well. H1 and H2 have the same cause and probably one fix; H3 is a few lines.

**Checks run**

| Check | Result |
| --- | --- |
| `npm run check` | exit 0; 909 tests in 15 files; layer boundaries and i18n ok |
| 37 mutations of `logic.mjs` in scratch copies, after a passing unchanged run | 36 caught. Survivor: a repeat memory that never forgets _failed_ tasks; `run` never rejects, so it has no effect today |
| Foundry 14.371, probe in `dist/` only: two GM users, two windows of one, two players | below |
| Clean bundle, fresh load, GM and player | no warning or error in either console |
| Clean `npm run build` at the end | built; no probe in `dist/` |

**First-gate findings, reproduced again in Foundry**

| Finding | Now |
| --- | --- |
| G1 | Unknown message type, bad `whisper`, invalid value, unknown field: throws, nothing written. A hook's veto of the message or of the actor: throws, the other part is written, as documented |
| G2 | Connection cut during a write: `noAnswer`, one reload, then the GM answers again |
| G3, second window during a 12 s handler | the old handler is refused |
| G3, **a second GM user joins** during a 16 s handler | the running and the queued request are refused; the new GM's +10 stays (21 → 31). Not run by the lead before |
| G3, primary window drops for 3.9 s | settles to one window at the next request, but see H1 |
| G4 | 501 requests from QA Player 2; Test Player's repeat did not run again |

**Must change**

- **H1 · `queries.mjs:128`: a request is refused as "nothing was done" and applied.** A window that is not answering replies `Moved` without knowing whether another window holds the same request. The first answer wins, so the asker believes it.
  1. Two GM windows, the newer one is primary. Its connection drops for 3.9 s, one request makes the other take over, it returns: both are primary.
  2. The player sends five requests at once, +1 each.
  3. Answers: one result and **four `refused`**. The value rose by **5**, all applied by the other window.

  The losing window gives up the first request correctly, learns that it is no longer primary, and refuses the other four at once. The lead's "five more at once" was run after the windows had settled. Expected: `Moved` only from a window that holds the turn for that request; without it, silence. The asker then gets `noAnswer`, which is true.

- **H2 · `queries.mjs:110`: the same with a window that missed another GM leaving, and it lasts.** Foundry does not refresh who is online after a short drop, so that window goes on believing the other GM is active.
  - With a second, healthy window: 3 of 3 requests `refused`, all 3 applied. Unlike H1 it does not settle by itself.
  - As the only window: every request is refused, though this GM is the only one online, until they reload. The text blames a takeover.

  The README's note on unnoticed short drops mentions old values, not this. Needs a drop under 5 s while another GM leaves.

- **H3 · `window.mjs:67-77`: a drop during the takeover silences the GM until a reload.** `probing` is cleared only when the probe or the claim settles, and neither does if the connection drops after it was sent. Reproduced: primary window closed; a request makes the other one probe; its connection drops 0.3 s later and returns after 2.5 s. All 5 requests ended in `noAnswer`, with the GM online, connected and not answering. This is G11 by another road. Expected: a local deadline on both, and `probing` cleared in any case.

**Follow-ups**

- **H4 · "Send the same id again: it is then not applied twice" (`queries.mjs:74`, README table) is untrue in the main case.** The reload after an unconfirmed write wipes the memory. Seen: `noAnswer`, reload, same id again: applied twice (83 → 84). With `_id: requestId` on the message nothing was doubled, but the asker got `failed`, "may be missing or incomplete", for a complete write. Correct both texts, and let WP-014 look for the message first and return its result.
- **H5 · The GM is not told why the page reloads (read).** Only the console says it. An open editor loses its unsaved text, as with Foundry's own reload. A notification before it would do.
- **H6 · `applyChanges` refuses the old `"-=key": null` syntax** as an unknown field and writes nothing. That is right for v14; name `ForcedDeletion` in the docstring.

**The questions put to this gate**

- _Reload loop:_ no path found. A reload follows only a request, a fresh window's claim never causes one, and each case reloaded exactly once. A server that always takes more than 5 s would cause one reload per request (read).
- _Reload without cause:_ none after freezes of 3 and 6 s during a write (one run each). 60 actors plus 60 effects took 266 ms of the 5 s.
- _Unhandled rejection, or stale for good:_ none recorded in any run. If the ping is lost the window stays stale, but the next request sends it again (read).
- _A player causing a reload, or using claim, turn or ping:_ all four forged messages rejected; 6,000 requests at once (6 s) caused no reload.
- _Two windows, nobody runs it although one is healthy:_ not seen with both alive. H1 is the opposite: told no, but done.
- _False alarms in `applyChanges`:_ none in 34 legitimate writes: nested and whole-object values, two changes to one document, one of them the same as stored, clamped and text numbers, flags, `ForcedDeletion` and `ForcedReplacement`, HTML that is stripped, embedded items and effects, unlinked token actors, token moves, combats and combatants, messages with rolls, deletions, a change plus deletion of one effect, an empty call. An item already deleted throws before anything is written.
- _`Moved` in Portuguese:_ seen as a notification after a real takeover; correct.

**Not verified:** a remote or slow server; real handlers; real modules; losing the ping itself.

**State left behind:** Foundry at `/setup`, throwaway data deleted, clean `dist/`. T character's health, threat and action dice were reset to the defaults of a new character.

### Third gate (2026-12-22, after the third round; working tree on `efeee76`)

**Verdict: pass.** H1, H2 and H3 no longer reproduce, H4 to H6 are done. What remains concerns recovering the page and is in WP-026's Gate (K1 to K7).

**How it was judged.** A player sent a constant stream of requests, about 9 a second, while the GMs dropped, left and joined. Each request adds 1 to a value and writes a message with its id, in one `applyChanges`. Afterwards every answer was compared with what was stored.

| Case (Foundry 14.371, two GM users unless noted) | Sent | Confirmed | Stored | Without service |
| --- | --- | --- | --- | --- |
| **H2:** the waiting GM drops for 2.5 s, the active one leaves meanwhile | 177 | 111 | 111 | 5.6 s |
| The only GM drops for 2.5 s, one of higher precedence joins meanwhile | 174 | 153 | 153 | 1.8 s |
| The active GM drops for 2.5 s, the other takes over and hands back | 174 | 158 | 158 | 1.5 s |
| The active GM's connection dies in silence, the other is online | 228 | 96 | 96 | 22 s |
| The active GM drops for 2.5 s, the other leaves meanwhile | 144 | 69 | 69 | 6.4 s |
| **H1:** two windows of one GM, the primary drops for 3.9 s | 192 | 167 | 167 | 2.3 s |
| **H3:** primary window closed, the other drops for 2.5 s while it takes over | 192 | 126 | 126 | 5.6 s |

In all 1,281 requests: none stored twice, none refused yet stored, none confirmed but missing, and none stored without a confirmation. The value rose by exactly the number stored each time, so nothing was overwritten. The rest got `noAnswer` or `noGM`, two got `refused`.

**`applyChanges`:** 20 legitimate writes accepted: actor, items, effects, two unlinked token actors, tokens, combat, combatants and messages; creations, updates and deletions; flags, `ForcedDeletion`, `ForcedReplacement`, HTML to clean, an unchanged value beside a new one, an empty call. No false alarm. An item already deleted and two clashing changes to one document throw, as documented.

**Correction to the second gate:** its mutation count was off by one. It was 35 of 36 caught, not 36 of 37.

**Not verified:** real handlers, real modules, a remote server.

## Acceptance by the orchestrator

2026-12-22: accepted. Code read; the third gate passed: 1,281 requests under drops and changes of GM, none applied twice, refused yet applied, or confirmed but missing. What is left about the connection itself is in WP-026.
