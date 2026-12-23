# src/net

The one channel through which a client asks the GM's client to act (ADR-0004, ADR-0008), and the only place that writes on behalf of another user. May import from `rules`, `config`, `data`, `scripting`, `documents`; never from `apps`.

| File | What |
| --- | --- |
| `queries.mjs` | `registerQueries`, `startAnswering`, `askGM`, `QueryRefusal`, `QueryError` |
| `documents.mjs` | For handlers: `findDocument`, `mayActFor`, `requireOwner`, `applyChanges` |
| `on-demand.mjs` | Handlers that are registered in `init` and loaded when first used |
| `use-action.mjs` | The query `useAction`: fetch, ask the logic, write once. Passes `rerollCard`, `commitCard` and a card that was opened on. GM's client only |
| `waiting-cards.mjs`, `waiting-logic.mjs` | A card that waits: rolled with its choice, rolled again, committed, or ended by a GM when its unit or its item is gone; and the logic of it. Loaded by `use-action.mjs` with the first of them. GM's client only |
| `aftermath.mjs`, `fired-cards.mjs` | The cards that fire because of a card or a step of the fight, worked out before anything is written so that all of it is one write. Loaded while somebody in a fight has such a card. `fired-cards.mjs` knows no Foundry. GM's client only |
| `durations.mjs` | Counts down conditions that a card gave for a time, as a turn or round ends. GM's client only |
| `action-logic.mjs` | What an action costs and does, from plain numbers and faces. No Foundry; the place for every such decision. GM's client only |
| `scripted-action.mjs` | What a card's script does in an action, with the interpreter: requirements, before, after, and a card that is opened before its roll. Loaded by `use-action.mjs` when it is needed. No Foundry; dice through a function it is given |
| `boosts.mjs` | Armed boosts: what one adds to an action, and what is written when it is armed, used, lost or given back. Loaded with `scripted-action.mjs` and with `fight.mjs`. GM's client only |
| `checks.mjs`, `check-logic.mjs` | The queries `checkSkill` and `rollLuck`, and their logic. GM's client only |
| `ledger.mjs` | The numbers and conditions of everybody in an action while it is worked out. No Foundry |
| `action-checks.mjs` | What speaks against an action before anything is chosen; asked on both clients. No Foundry |
| `fight.mjs` | The queries `startFight`, `takeTurn`, `endTurn`, `cancelTurn`, `rewindTurn`, `nextRound`, `endFight`, `settleFight`: one step of the turn order each, with all that follows from it. And `retractBoost`, which moves nothing. GM's client only |
| `turn-log.mjs` | That a card was used, for its use limit and as the action of the turn. What happened in the round, written down with each card and each step of the fight, and the dice that come again once it is undone. Loaded by `use-action.mjs` with the first card, and with `waiting-cards.mjs` and `fight.mjs`. GM's client only |
| `turn-undo.mjs` | What is written when a turn is cancelled or the GM goes back to one. Loaded with `fight.mjs`. GM's client only |
| `turn-gate.mjs` | Whether a unit may use a card now: in a fight, standing, by turn, use limit, action of the turn and armed boost; asked on both clients |
| `turn-watch.mjs` | Asks for `settleFight` after a change that touches the turn order: a unit that joins, is hidden, deleted, on another side. GM's client only |
| `beings.mjs`, `pools.mjs` | Units and cards as plain values; where each number is stored |
| `ask-back.mjs` | The answer to a request when a script asks its user. Loaded with scripts |
| `given-turns.mjs` | Turns that cards give and take, in the turn order of the fights. Loaded with scripts and with fights |
| `writes.mjs` | What was worked out as updates, effects given and taken, and defeat marks. GM's client only |
| `sides.mjs` | The query `changeSide` |
| `basic-actions.mjs` | The queries `settleActor` (basic cards for a new actor, the mark for a copy of the basic maneuver) and `restoreBasics`. GM's client only |
| `actor-names.mjs` | The query `renameTokens`: tokens, combatants and prototype follow the name of their actor. GM's client only |
| `number-notice.mjs` | Tells every GM on the screen when a player changes a number of a unit. A second copy of the watch adds no second notice |
| `chat-time.mjs` | Dates the cards of one write, so that they stand in the chat in their order. `applyChanges` calls it; nobody else sets a `timestamp`. GM's client only |
| `gm-only.mjs` | Ask before going by a value that only a GM may write, a script for instance, for a player may have written it on an unlinked token: `requireTrustedCards`, `requireTrusted`, `isTrusted`. They tell the GM. GM's client only. What counts is worked out in `src/documents/trust.mjs`, the same on every page: `inDoubt`, and `trustedValue` where nothing may be held up |
| `gm-only-watch.mjs` | Puts on record what a GM writes on an unlinked token, and shows the GM what is in doubt. GM's client only |
| `actor-watch.mjs` | Asks for `settleActor` and `renameTokens` after a change, and at the start. It notes the names of all actors, which a second copy of it does as well |
| `token-deltas.mjs` | Gives an empty delta to an unlinked token without one, or Foundry's server loses the first change of its actor. GM's client only |
| `window.mjs` | Picks one window when a GM has Foundry open more than once |
| `connection.mjs` | Notices a lost connection, gets it back, reloads the page. The only file that may use `game.socket` (a test guards it) |
| `logic.mjs` | Queue, repeat guard, deadline, heartbeat, grouping of updates: no Foundry, unit-tested |

## Asking

```js
const id = foundry.utils.randomID();
const result = await askGM(
  "useAction",
  { unit: token.uuid, item: item.uuid, targets: [{ unit, strikeDice: 1 }] },
  { id },
);
```

`askGM` rejects with a `QueryError` whose `message` is localized. Show it; nothing else will. Its `code` is:

| Code | Was anything applied? | To try again |
| --- | --- | --- |
| `noConnection` (this page is offline, or out of date and about to reload), `noGM`, `notPermitted`, `refused` | No | New id |
| `noAnswer` (10 s timeout, GM left, connection lost, write not confirmed) | Unknown: it may be, or may still be about to be | **Same id**, see below |
| `failed` (the handler threw, or a module vetoed part of the write) | Whatever had already been written | New id, after a look at the result |

The same id lets the GM's client recognise a repeat, but that alone does not prevent a double: its memory of ids is gone after a reload, which is what often follows a `noAnswer`. The handler must recognise it from stored state too (see "Answering").

An id stands for one request with one set of choices. Every repeat gets the first answer, so a request the user has changed after a refusal needs a new id, or it is refused again.

## Answering

`registerQueries({ useAction: async (data, { user, requestId }) => … })`, in `init` on every client. What the channel guarantees:

- Handlers run only on the active GM's client, in one window, one at a time. One that throws does not stop the next. "What can still go wrong" lists the exceptions.
- `user` is the asker, vouched for by the server.
- The same request id from the same user for the same query runs once. The last 500 per user are remembered, in memory: reloading the GM's client forgets them, as does a change of active GM or window.

Handlers that no player's client needs go into `src/gm.mjs`, a file of its own in the build. `src/animaprime.mjs` registers them in `init` by name through `onDemand`, and a GM's client starts loading the file in `ready`. When it does not come within 5 s, or at all, the request is refused (`ANIMAPRIME.Query.NotLoaded`: nothing was done), and the next one loads it anew, under another address, since some browsers remember a failure. So nothing in `src/gm.mjs` or what only it imports may hold state: there may be two copies. It has two more files beside it, `src/gm-fights.mjs` and `src/gm-actors.mjs`, loaded with it in the same way.

What a handler must do:

- Treat `data` as hostile: any type, any value. Take documents from `findDocument` and check them with `requireOwner`.
- Not use `requireOwner` to vouch for a chat message: players own the messages they create, content included. Check that a GM wrote it (`message.author.isGM`), and check ownership of the acting unit.
- Refuse with `throw new QueryRefusal(key, values)` before writing anything.
- Recognise from stored state that it already ran (a message `committed`, a turn already taken), because the memory above can be lost. When it creates a message, give it `_id: requestId` with `keepId: true` in the same `applyChanges` call. Then look for that message first, and return its result if it is there. Without that look the server still refuses the whole second write, but the asker gets `failed` for something that was done.
- Read, decide and write without waiting in between, and write everything with one `applyChanges` call. Only that call has a deadline and checks that this client still answers. Two different values for the same field throw: add them up first.
- Never wait for a person or an animation, and never call `askGM`: the queue would stop for everyone.

## A card with a script

`useAction` takes three forms. Their answers are the same, `{ message, state, notices }`.

| Data | What it does |
| --- | --- |
| `{ unit, item, targets, style, mode }`, each target with its dice | Uses the card. Refused with `Refusal.CardChanged` if its script does something before the roll |
| `{ open: true, unit, item, targets, mode }` | Checks the card and the requirements of its script. If the script does something before the roll, that is done and paid, and `message` is a card in the state `choosing`. If not, nothing is written and `message` is null: go on with the first form |
| `{ message, style, targets }` | Rolls a card in the state `choosing`. The targets are in the order of `system.aimed`, those that are gone included |

`game["animaprime-reboot"].useItem` does the first two steps by itself; `finishCard(message, { choices })` goes on with a card that waits, as the button on it does. Both are in `src/apps/playing.mjs`, loaded when somebody plays.

### When a script asks for a choice

A script may ask the user of the card to pick from a list or to name an amount (`choose`, `chooseNumber`). The GM's client never waits for a person: it answers with the question and forgets it. So the same request is sent again with the answers so far, until none is asked. This holds for all three forms and for `commitCard`.

On our pages `requestWithChoices` of `src/apps/asking.mjs` does this, and `goOnWith` the commit at once. Whoever writes another page:

```js
/** `choose(ask)` shows the question and answers with a number, a list of places in `ask.options`, or null to stop. */
async function requestWithChoices(name, data, choose) {
  const answers = [];
  for (;;) {
    const answer = await request(name, { ...data, answers }); // a new id each time
    if (!answer?.ask) return answer;
    const chosen = await choose(answer.ask);
    if (chosen === null) return null;
    answers.splice(answer.ask.index, Infinity, { id: answer.ask.id, chosen });
  }
}
```

- While there is an `ask`, nothing was written, paid or told. Closing the dialog costs nothing.
- `ask.id` goes back with the answer, untouched. It is another one when the question is: another card, script, user, unit or target, options or bounds. So an answer never counts for something else that has come into its place while the dialog was open; it is asked again, with `isWrong`.
- `ask`: `name` of the card or boost that asks, `text` of the GM (may be empty), `about` the unit it asks about (null for none, "" for one that is hidden from who asked; a GM and its owners get the name), `kind`, `least`, `most`. With `kind: "options"` pick `least` to `most` of `options`, each once. With `kind: "number"` a whole number. `isWrong`: the last answer was none that the card offers, or the numbers have changed since.
- A card whose script may ask after the roll waits in the state `pending` even when its unit has no reroll left, because the dice that fell must be kept. Send `commitCard` with `answers: []` at once then, so that nobody has to press a button; if the outcome leaves nothing to ask, it is done.
- No question comes after dice of a script that fell in the same step: they would fall anew with the answer, and whoever sends an answer that fits only good dice could go on until they are good. So an armed boost that rolls dice cannot be used with a card that would ask after them (`Refusal.ChoiceAfterDice`). That is refused before anything is rolled or paid. Dice of the step before are on the card and stay.
- Of a card in the state `choosing` nothing is asked when a GM ends it (`commitCard` once its unit or its item is gone). A `pending` one whose item is gone is committed without its script, so without a question.
- Without `answers`, or from a page that does not know them, a card that asks is refused (`Refusal.NeedsChoice`).

## Turns, times and cards that fire

- `system.turn` of a combat is written by `fight.mjs`, and by `turnsAfter` of `given-turns.mjs` for turns that a card gave or took. Nothing else may write it. One write holds one record: a step that moves the fight merges what its cards gave (`move`).
- A card with `system.fires` is refused when somebody uses it (`Turn.FiresAlone`): do not offer it for use. Its card in the chat has `system.fired`, the trigger. It comes in the same write as what set it off, after it.
- How long a condition lasts, for display: `lastingOf` of `rules/durations.mjs`, with the applied effects as `{ statuses, lasts: flags["animaprime-reboot"]?.lasts }`.
- Whether a unit can still go, how many turns it has left and whether it loses the next one follows from the whole record. Ask `takeTurnBlocker`; `acted.includes(id)` is wrong for who has several turns.

## An armed boost

A card of the type `boost` is used like any other, and its answer has the state `pending`: it is armed. `armedBoostOf(unit)` of `turn-gate.mjs` finds it, on every client; `armedBoostFor(unit, item)` says whether this card would use it up, which a reaction it is not for does not. It is armed for the turn in progress at most: whatever ends the turn gives it back. While it is there, ask for the next card with `open: true`, or be refused with `Refusal.CardChanged` when the boost does something before the roll. Nothing in a request names the boost: the GM's client looks.

`retractBoost` takes `{ boost }`, the id of the armed boost, which is that of its message. The owner of the unit or a GM may ask at any time; a repeat does nothing. `game["animaprime-reboot"].retractBoost(actor, { token })` finds the id itself.

## Moving a fight

A request names the fight and the `step` it was asked at (`combat.system.step`, the id of the request that moved it last). So a repeat is recognised after a reload too, and a click on an older state is refused (`ANIMAPRIME.Turn.MovedOn`) instead of ending the turn of somebody else. `takeTurn` names a combatant only: a unit that may not go is refused anyway. The interface asks through the methods of the Combat document (`startCombat`, `nextTurn`, `previousTurn` to cancel, `rewindTo`, `nextRound`, `endCombat`) and never writes `round`, `turn` or `system`.

A new query for the GM's client goes into `gmQueries()` of `src/gm.mjs`, and its name into the list in `src/animaprime.mjs`; a test compares the two.

## What is undone

`cancelTurn` during a turn undoes its cards, `rewindTurn` all that happened since a turn began (rules-spec §8). Whoever writes for a card must let `followCard(…)` see it: take the dice from its `dice(purpose)`, not from `rollDice`, and add what its `log(changes, others)` answers to the write. `post` in `use-action.mjs` and `update` in `waiting-cards.mjs` do both. What is written past them stays when the turn is undone. Of the fight itself only `uses`, `actions` and `boosts` are looked at, and of the turn order `extra`, `lost`, `more` and `started`: the rest of it goes back by its own rules, so a card that changes more of it needs a line there. `takeBack` and `takeBackTo` do not write the turn order of the fight but answer it, for the queries go on from it.

A step that moves the turn within a round must be on record too: `writes.record(…)` in `fight.mjs`, or `followStart` for a start, whose dice come again. `turnsTaken` in `rules/turn-record.mjs` replays these marks; where it does not arrive at the turn order there is, it knows no turn and going back is refused.

An effect may have ended and come back with its old id before a turn is undone. It is then updated, not deleted and created: the server refuses both in one batch. `asItWas` in `turn-undo.mjs` tells what somebody changed in it by hand meanwhile: a value that the undone steps never gave it stays. When another fight of the unit has on record that an effect ended whose card is now undone, `forgetLosses` takes that out there.

**For the button "back to this turn"**, on the GM's page:

- `fight.rewindBlocker(place)` answers `null` when the turn can be chosen, else the key of a text that says why not. `place` is the index in `fight.system.turn.acted`. It only reads what is stored, takes well below a millisecond for all places of a long round, and answers with a reason for a fight without a record.
- `fight.rewindTo(place)` asks the GM first, with the number of turns that are undone and the names of their units, and sends the request.
- The query itself is `rewindTurn` with `{ combat, step, place }`. A click on an older state is refused like that of any other step, so the index means the same turn on both pages.

## Restoring the basic actions

For a button on a sheet. Ask `restoreBasics` with `{ actor: actor.uuid }`: nothing is written, and the answer is `{ replaced: [{ id, name }], added: [{ name }] }`. Show both lists: every card marked as basic goes, one that somebody changed too. Then ask again, without the `id` option or with a new one, adding `replace` with the ids of `replaced`. If the basic cards are no longer those, it is refused (`ANIMAPRIME.Basics.Changed`) and nothing is done. A GM may, and an owner while `system.enableEdit` is on. Goals have no basic actions.

## Lost connections

What a client misses during a drop, however short, is never sent again. So every client, GM or player:

- watches for signs of life and asks the server for one every 10 s. Anything received counts, and so does an upload that is still going out. After two periods without any, the connection is dead: it is closed and opened anew after 20 to 30 s, where Foundry alone waits up to ten minutes. The same limit holds for a new connection that opens but never gets as far as the login;
- keeps trying to reconnect, at most 10 s apart, instead of leaving for an error page after 10 attempts;
- stops asking and answering from the moment of the drop (`isUpToDate()` is false), and reloads once the server answers again;
- waits while no world is running, and returns to the game by itself once it is. The server assigns the login only as a connection is made, and only in a running world, so the page connects anew before it believes that the login ended. If it did, or another world is running, the reload leads to the login page;
- asks Foundry's `api/status` just before it reloads, because a reload without a world or a reachable server ends on an error page that only F5 leaves.

A banner says what is happening, in detached windows too, and a notification after the reload says why. The page does not reload by itself while there is unsaved text on it, or after three reloads within five minutes: the banner then has a button. Until it is pressed, or the text is saved, the page takes no part. After the login ended the text can only be copied, and the banner says so.

If Foundry's connection is not built as expected, all this switches off with a warning in the console, and Foundry's own behaviour stays. Then a drop under 5 s goes unnoticed again, and this channel is weaker: a page may act on old values, a request may be refused as "nothing was done" although another window of the GM applied it, and a GM may answer nobody until F5.

## What can still go wrong

- **Two handlers can overlap when the answering client changes** (a GM of higher precedence joins, or the GM opens a second window). Requests still queued are then refused, and a running handler is refused when it writes. What remains is a write already on its way: the new client may read the state from before it, and overwrite it.
- **A write whose confirmation is lost may have landed.** The asker gets `noAnswer`, the GM's page reloads, and requests queued behind it get `noAnswer` and were not run. Without a drop, the queue waits up to 30 s for the server.
- **A GM's page that waits for its button answers nobody.** Unsaved text on it after a drop turns every request into `noAnswer` until the GM saves or reloads. Another GM, or another window of the same GM, does take over if there is one, but another GM only once Foundry no longer counts the first as active.
- **Silence takes 20 to 30 s to notice.** Until then the page may show old values, and a request ends in `noAnswer`.
- **A very large answer over a slow line** gives no sign of life until all of it has arrived. If that takes more than 20 to 30 s, the connection is closed and the page reloads.
- **The end of an upload over a line slower than about 25 kB/s** gives no sign of life either: the browser has handed everything on, but the system is still sending. The connection may be closed there.
- **A world that closes while a page is connected** takes the page along at once: Foundry sends everyone to the start page, unsaved text or not.
- **A drop before `init`**, while Foundry fetches the world, happens before any system can watch. The page stays black and needs F5.
- **A vetoed part.** If a module's hook stops one document of an `applyChanges` call, the rest is written. The call throws.
- **A refused write leaves traces on the GM's client.** The server writes nothing, but until a reload the GM's window may show a message nobody else has, and `update…` hooks may have run there for a change that was not saved.
- **Requests sent while the GM's client loads get `noAnswer`.** Foundry shows a GM as connected before their client can answer, and picks them over a GM who already could. Holding such requests would apply them after the asker had given up.
- **The first request after the primary window was closed gets `noAnswer`.** It reveals that the window is gone; another takes over.
- **There is no limit per user.** A player who floods the queue delays everyone; about 1,000 written requests pass the timeout. Accepted: it takes a hostile player, and changes nothing they may not change.
