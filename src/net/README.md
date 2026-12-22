# src/net

The one channel through which a client asks the GM's client to act (ADR-0004, ADR-0008), and the only place that writes
on behalf of another user. May import from `rules`, `config`, `data`, `scripting`, `documents`; never from `apps`.

| File | What |
|---|---|
| `queries.mjs` | `registerQueries`, `startAnswering`, `askGM`, `QueryRefusal`, `QueryError` |
| `documents.mjs` | For handlers: `findDocument`, `mayActFor`, `requireOwner`, `applyChanges` |
| `window.mjs` | Picks one window when a GM has Foundry open more than once |
| `connection.mjs` | Notices a lost connection, gets it back, reloads the page. The only file that may use `game.socket` (a test guards it) |
| `logic.mjs` | Queue, repeat guard, deadline, heartbeat, grouping of updates: no Foundry, unit-tested |

## Asking

```js
const id = foundry.utils.randomID();
const result = await askGM("useAction", { item: item.uuid, choices }, { id });
```

`askGM` rejects with a `QueryError` whose `message` is localized. Show it; nothing else will. Its `code` is:

| Code | Was anything applied? | To try again |
|---|---|---|
| `noConnection` (this page is offline, or out of date and about to reload), `noGM`, `notPermitted`, `refused` | No | New id |
| `noAnswer` (10 s timeout, GM left, connection lost, write not confirmed) | Unknown: it may be, or may still be about to be | **Same id**, see below |
| `failed` (the handler threw, or a module vetoed part of the write) | Whatever had already been written | New id, after a look at the result |

The same id lets the GM's client recognise a repeat, but that alone does not prevent a double: its memory of ids is gone after a reload, which
is what often follows a `noAnswer`. The handler must recognise it from stored state too (see "Answering").

An id stands for one request with one set of choices. Every repeat gets the first answer, so a request the user has changed after a
refusal needs a new id, or it is refused again.

## Answering

`registerQueries({ useAction: async (data, { user, requestId }) => … })`, in `init` on every client. What the channel guarantees:

- Handlers run only on the active GM's client, in one window, one at a time. One that throws does not stop the next. "What can still
  go wrong" lists the exceptions.
- `user` is the asker, vouched for by the server.
- The same request id from the same user for the same query runs once. The last 500 per user are remembered, in memory:
  reloading the GM's client forgets them, as does a change of active GM or window.

What a handler must do:

- Treat `data` as hostile: any type, any value. Take documents from `findDocument` and check them with `requireOwner`.
- Not use `requireOwner` to vouch for a chat message: players own the messages they create, content included. Check that a GM wrote it
  (`message.author.isGM`), and check ownership of the acting unit.
- Refuse with `throw new QueryRefusal(key, values)` before writing anything.
- Recognise from stored state that it already ran (a message `committed`, a turn already taken), because the memory above can be lost.
  When it creates a message, give it `_id: requestId` with `keepId: true` in the same `applyChanges` call. Then look for that message
  first, and return its result if it is there. Without that look the server still refuses the whole second write, but the asker gets
  `failed` for something that was done.
- Read, decide and write without waiting in between, and write everything with one `applyChanges` call. Only that call has a deadline and
  checks that this client still answers. Two different values for the same field throw: add them up first.
- Never wait for a person or an animation, and never call `askGM`: the queue would stop for everyone.

## Lost connections

What a client misses during a drop, however short, is never sent again. So every client, GM or player:

- asks the server for a sign of life every 10 s. Two questions without an answer mean the connection is dead: it is closed and opened anew
  after 20 to 30 s, where Foundry alone waits up to ten minutes;
- keeps trying to reconnect, at most 10 s apart, instead of leaving for an error page after 10 attempts;
- stops asking and answering from the moment of the drop (`isUpToDate()` is false), and reloads once the server answers again.

A banner says what is happening, and a notification after the reload says why. The page does not reload by itself while there is unsaved text on
it, or after three reloads within five minutes: the banner then has a button. Until it is pressed, or the text is saved, the page takes no part.

If Foundry's connection is not built as expected, all this switches off with a warning in the console and Foundry's own behaviour stays.

## What can still go wrong

- **Two handlers can overlap when the answering client changes** (a GM of higher precedence joins, or the GM opens a second window).
  Requests still queued are then refused, and a running handler is refused when it writes. What remains is a write already on its way:
  the new client may read the state from before it, and overwrite it.
- **A write whose confirmation is lost may have landed.** The asker gets `noAnswer`, the GM's page reloads, and requests queued behind it
  get `noAnswer` and were not run. Without a drop, the queue waits up to 30 s for the server.
- **A GM's page that waits for its button answers nobody.** Unsaved text on it after a drop turns every request into `noAnswer` until
  the GM saves or reloads. Another GM, or another window of the same GM, does take over if there is one, but another GM only
  once Foundry no longer counts the first as active.
- **Silence takes 20 to 30 s to notice.** Until then the page may show old values, and a request ends in `noAnswer`.
- **A vetoed part.** If a module's hook stops one document of an `applyChanges` call, the rest is written. The call throws.
- **A refused write leaves traces on the GM's client.** The server writes nothing, but until a reload the GM's window may show a message
  nobody else has, and `update…` hooks may have run there for a change that was not saved.
- **Requests sent while the GM's client loads get `noAnswer`.** Foundry shows a GM as connected before their client can
  answer, and picks them over a GM who already could. Holding such requests would apply them after the asker had given up.
- **The first request after the primary window was closed gets `noAnswer`.** It reveals that the window is gone; another takes over.
- **There is no limit per user.** A player who floods the queue delays everyone; about 1,000 written requests pass the timeout. Accepted: it
  takes a hostile player, and changes nothing they may not change.
