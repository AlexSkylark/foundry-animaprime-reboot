# WP-029b · Back to any turn of the round

|  |  |
| --- | --- |
| **Lead** | lead-engine |
| **State** | replaced by [WP-029e](WP-029e-undo-redo.md) on 2026-12-23, with WP-029c: the owner found the rewind too complex. Kept for the history |
| **Base commit** | 83e7f5c |
| **Branch** | `wp/029b-rewind`, in the working copy `.local/wt/027` |
| **Depends on** | WP-029 (merged); the button in the tracker comes after |

## Goal

The GM goes back to any turn of the round in progress, and everything from that turn on is undone.

## The owner's words

"As pessoas que vão pegando o turno, elas deviam sair das listas dos seus times e ir pra uma seção na parte superior da barra que mostra a fila de turnos conforme ficou. Esse controle inclusive é necessário caso o mestre precise fazer "rewind" do combate por N motivos." And, asked how far: "Sim, desfaz tudo, só na rodada atual, e ela pode continuar." (2026-12-23, Q70)

## Read first

rules-spec §8, Q22, Q55, Q61, Q65, Q70 · ADR-0004 · architecture §3, §6 · the Result of WP-029 · `src/net/README.md`, "What is undone"

## Scope

**In:** a record of the whole round, small on the wire; a query for the GM that goes back to a turn, checked against the step of the fight; the same dice again; a function the tracker can ask for each place; fights that were running before the update.

**Out:** the button (lead-interface, after WP-036j), earlier rounds, undoing a single card (WP-040).

## Acceptance

- [x] Back to each turn of a played round: the state just after that turn had begun, cards included
- [x] The later cards say "Cancelled", the same cards again give the same dice and the same end
- [x] The GM can cancel the turn they went back to
- [x] An ordinary card does not send the record of the round
- [x] Fights without a record load, go on, and refuse with a clear text
- [x] Players can write none of it (server classes in Node)
- [x] `npm run check` passes
- [ ] Seen in a running Foundry

## Plan

1. `turn-record.mjs` (rules): number the entries, replay the marks into turns, say which can be chosen.
2. `timeline` and `rolls` in place of `log` and `dice`, keyed by number; cancelling on top of them.
3. Going back, `rewindTurn`, `rewindBlocker`, `rewindTo`, texts.
4. Random rounds, mutations, probe on Foundry's client and server classes, sizes.

Done by the lead alone: the parts hang together too closely to hand out.

## Decisions and context

- **Changes, not snapshots**, as in WP-029. A snapshot of each turn would undo what the GM changed by hand.
- **Fields keyed by number.** An array is sent whole with each change, a `TypedObjectField` only with the key that changed.
- **New names instead of a migration.** What the old arrays hold is of one turn and lacks the marks of the round, so nothing could be gone back to with it.
- **The index in `acted`, not a key.** The step of the fight goes with it, so it means the same turn on both sides.

## Result

**State: built and tested without Foundry.** Nothing of it has been seen in a running Foundry.

### What was built

- **The record.** `combat.system.timeline` holds each card, reroll and commit of the round as differences, and marks for the start, end, cancelling and taking up again of turns with what these did. `combat.system.rolls` holds the dice of each use. Both are emptied when the round ends.
- **Going back**, query `rewindTurn { combat, step, place }`, GM only. Everything after the start of the chosen turn is undone, latest first, in one write with the turn order. The start itself stays, so poison and the like do not strike twice. The step changes, so a repeat does nothing.
- **Cancelling** runs on the same record. What it does is as in WP-029.
- **Dice wait for the whole round now**, see the first reading below.
- **The question** for the GM names the units whose turns are undone and says that hand changes stay.

What happens in the corner cases:

| Case | What happens |
| --- | --- |
| Going back while somebody acts, or between turns | The same; the turn in progress is undone with the rest |
| The unit is hidden, taken out, or came back as a newcomer | Its turn cannot be chosen, with a text for each. Going back past it works, and its cards are undone as far as they still exist |
| The unit changed sides since | It can be chosen, and goes on with its new side |
| The unit is knocked out | By a later card: the card is undone, it stands. By hand: it can be chosen and stays knocked out, for the GM to correct |
| Somebody joined since | Stays, with its pools |
| A card gave or took turns | Undone |
| A strike of an earlier turn, committed or rolled again since | Waits again as it did, also when its unit was taken out of the fight or its token deleted |
| A condition a card ended in a turn that was cancelled since | It is there already and stays. What the undone turns did to it is taken back, what a GM changed in it since stays |
| Skill checks, the luck roll, hand changes | Stay |
| A unit in two fights | Its undone cards are undone in both. The turn order of the other fight stays |
| A turn taken up again after its end | Going back undoes it whole; cancelling only what came after |
| Two GMs at once | The second is told that the fight has moved on |

### How it was verified

- `npm run check` in the copy passes: 4206 tests in 102 files, main at 421deaa merged in.
- 1500 random rounds after the fixes of the gate, 80 in the suite: cards of all types, rerolls, commits in later turns, cancelled and resumed turns, units that fall, join, are hidden. Back to a random turn: state and cards as they were. The same cards again: same dice.
- 61 small changes to the new code, one at a time, with a control that passes: 55 were caught at once, four more by tests added since, one by the tests of the turn actions. One changes nothing that can be seen.
- `wp029.run()` and `wp029b.run()` below ran in Node on the client classes of 14.371 joined to its real server database classes. After every step the server had stored what the page showed. The output below is from that run. A player's writes to `timeline`, `rolls` and `turn` were refused by the server's permission check.
- A fight stored with the arrays of WP-029 loads, goes on, and refuses its old turns.

What a client receives of the **record** alone, for a strike with a condition and a fired card:

| Per card                                                     | Before      | With this |
| ------------------------------------------------------------ | ----------- | --------- |
| First card of a turn                                         | 1.5 kB      | 1.5 kB    |
| Fifth card of a turn                                         | 2.6 kB      | 1.5 kB    |
| Turn 24 of a round, had the old form been kept for the round | about 47 kB | 1.5 kB    |

That is not all a card sends. Of the **whole fight** it is 2.1 to 4.2 kB, as the gate measured and a second run here confirmed (2.1 at turn 1, 4.2 at turn 5, 2.4 at turn 10, 3.7 at turn 24), and with units and message 6.3 to 9.7 kB. An entry is longer when the card changes more, and the lists `uses` and `actions` go out whole, as they did before.

Stored: 9.5 kB for a round of 5 turns, 46 kB for one of 24. Asking for all 24 places takes 0.9 ms. Going back over all 24 turns took 142 to 194 ms and is one write of about 17 kB.

| Production build, bytes | Before | With this            | Limit  |
| ----------------------- | ------ | -------------------- | ------ |
| Every client            | 56,174 | 58,158               | 60,000 |
| `gm.mjs`                | 24,043 | 24,056               | 25,000 |
| What looks after fights | 20,842 | 24,766               | none   |
| Cards that wait         | 13,015 | 13,037               | none   |
| Scripting               | 32,084 | 32,113               | 35,000 |
| Cards that fire         | 5,748  | 5,775                | none   |
| The windows of a player | 84,930 | 86,052, from WP-036j | 87,000 |

### After the gate

Three defects found by the reviewer, each reproduced, fixed and covered by tests that fail without the fix:

1. **Going back past a cancelled turn could fail for good.** Around a card of an earlier turn accepted in it, a cancelled turn stays on record. A condition it had given back was then deleted and created with the same id in one batch, which the server refuses whole. Now it stays, and what the undone turns did to it is taken back. If a GM has ended it since, it stays away. The imitated server of the tests refuses such a batch now; no other test fell, but one of the 80 random rounds did.
2. **A card of an earlier round whose unit was taken out** was not on record. It is now, in the fights the unit was ever in (`entered`), also when its token was deleted. Only when no fight has the unit or the card any more: a card of a unit that is still in another fight counts there.
3. **A unit in two fights:** a condition no longer comes back without the card that gave it. Undoing the card in one fight also takes out of the other's record that the condition ended.

Left as it is: an effect with several conditions at once, which no card gives, only somebody by hand. If a card of both fights ends one of them, a turn of one fight ends the rest, and the card is undone in the other fight, the effect comes back without the first.

The reviewer's scenario on the server classes of 14.371: going back to turns 3, 2 and 1 works, the server has what the page shows. 1500 random rounds with the stricter server pass. In the reviewer's random rounds with two fights nothing differs until the other fight has been gone back in, and then only by the cards that this undid in both, as intended.

**WP-029c** (2026-12-23). At first a strength that a GM had given such a condition since was lost, against Q70. Now it stays, as does a time, also when a later card has ended the condition once more. Nothing more is recorded for it: while its steps are undone, all values they gave a field are collected, and a field that has another value now was changed by hand. A card never changes the strength of a condition that is there, it gives a new one, so for the strength this is exact. A time that a GM sets to just what a turn had made of it before is taken for that turn's.

40 more random rounds in the suite change strengths by hand; 3 of them fail without the fix. 1500 of these and 1500 of the others passed.

### Not verified

- Anything in a running Foundry: the question on the screen, the chat and the tracker following on several pages, a card that waits again and is then rolled, a second GM, a lost connection.

### For the owner to decide

Built the plainest way.

1. **Known dice wait until the round is over.** In WP-029 they went when a turn of the unit had ended properly. Now a card that was cancelled gives its old dice also in a later turn of the same round, for example for a unit with two turns. Otherwise going back and ending a turn would be a way to new dice. Recommended: keep.
2. **A strike of an earlier turn that was committed in an undone turn waits again**, and its player may still reroll it, with the same dice. Recommended: keep. It is what "undone from that turn on" says.
3. **Hiding, taking out and joining are not undone.** They are decisions of the GM and not of a turn. Recommended: keep.

### For the next packages

- **The button (lead-interface).** `src/net/README.md` has the short version.
  - Send the index in `system.turn.acted`; no key is needed. `fight.rewindTo(place)` takes the step itself, asks the GM and sends the request.
  - Offer it where `fight.rewindBlocker(place)` answers `null`. It is synchronous, reads only the stored fight, and also answers for fights without a record. Otherwise it gives the key of a text that says why not: `ANIMAPRIME.Turn.Rewind.unknown`, `.gone`, `.hidden`, `.joined`, or that the fight has not begun. For a hidden unit a disabled button with that text tells the GM what to do.
  - It does not ask whether the user is a GM; the query does.
  - The place of the unit that is acting answers `null` too: going back to it empties its turn and leaves it acting.
  - Undone is what began after the chosen turn, which can differ from what stands behind it: a turn that was taken up again moves to the end of the queue. The question names the right units.
  - A unit that was taken out loses its place on the screen, so nothing offers it, and `rewindBlocker` says "gone". The indexes of the others do not shift, for its id stays in `acted`. Never count the places on the screen.
- **WP-040** (undo one card): entries now live for the whole round, so a card of an earlier turn is within reach too.
- **Every client** has 1842 bytes left. The question of `rewindTo` is in `src/documents/going-back.mjs` now, loaded when it is asked. That saved 307 bytes, not the 900 estimated before.
