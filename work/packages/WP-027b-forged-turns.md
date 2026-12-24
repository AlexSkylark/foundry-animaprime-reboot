# WP-027b · Turns that a player gives their own unit, and cards dated in 1970

|                 |                                                                           |
| --------------- | ------------------------------------------------------------------------- |
| **Lead**        | lead-engine                                                               |
| **State**       | built, gate                                                               |
| **Base commit** | `9c66fdb`                                                                 |
| **Branch**      | `wp/027b-forged-turns`, in a working copy of its own                      |
| **Depends on**  | WP-022b, 022c, 027, 029; found on the real server and at the reading gate |

## Goal

How often a unit acts, and every other value that only a GM may write, is a GM's doing wherever the GM's client goes by it.

## The defects

1. As the player: `tokenDoc.actor.update({ "system.turns": 5 })` on an unlinked token. The server stores it. The unit then took 4 turns in round 1, none refused, and the GM was asked nothing. Seen in Foundry on main 95460b0.
2. An effect on their own actor, linked too, that adds to `system.turns`. The stored value stays 1; the turn order read the one after effects. Seen at the gate with the client classes in Node.
3. **Found here:** an effect with the key `_source.system.turns` changes the stored value itself, in memory, on every page. So reading the stored value does not help, and the check for `enableEdit` could be passed in the same way. Seen with the client classes in Node.
4. From the same gate: a rolled card outlived its fight when its unit had been taken out before; a deleted card of an armed boost held up reactions; two places in the documents; six requests where one would do.
5. When a card fires by itself, it and the card that set it off stood at the very top of the chat, dated "56 years ago", also after F5. WP-027 took `game.time.serverTime` for a time of day; it counts from the start of the world. Seen in Foundry on 95460b0. The tests missed it, because their messages had no time of day at all.

## Plan

1. The check moves from `src/net/gm-only.mjs` to `src/documents/trust.mjs`, which players' pages have too, with `trustedValue`: in doubt, what the world actor has.
2. `turnUnits` goes by it. The GM is asked after each step of a fight, once for each value.
3. A class of our own for effects, which lets them change declared fields only, and none that is GM-only.
4. A lint rule that knows the fields from `system.json`; every place it finds is looked at.
5. The times of cards made in one place, out of what a page can know about the server's clock.
6. The four smaller ones, tests, mutations with a control, the client classes in Node, documents, sizes.

## Result

**Built.** `src/documents/trust.mjs`, `src/documents/active-effect.mjs`, `src/net/chat-time.mjs`, a rule in `eslint.config.js`; changes in `units.mjs`, `fight.mjs`, `gm-only.mjs`, `gm-only-watch.mjs`, `basic-actions.mjs`, `turn-gate.mjs`, `token-deltas.mjs`.

**Turns.** A number in doubt does not count, that of the world actor does; nothing is refused, so no fight gets stuck. What a GM writes on a token goes on record as before (the watch takes its fields from `system.json`), and holds after a reload and on a copy that a GM pastes. The record is a flag of the scene, which every page has, so all pages work out the same order. The GM who carried out a step gets the question after it, and not again for the same number after "Later", until the page is loaded again. A step that is refused, and drawing the tracker, ask nothing.

**Effects.** They may change declared fields that players may write themselves, and flags of others. No GM-only field, whoever made the effect: nothing tells a GM's effect from a player's, for both stand on an actor that the player may write. A card is the way to give turns for a time. The path decides, so keys through `_source`, `parent`, `items` and the like do nothing.

### Every GM-only field

"Copy" is what an unlinked token holds of its own. "Effect" is closed for all of them by the class above.

| Field | Where the GM's client goes by it | Copy |
| --- | --- | --- |
| `turns` | `turnUnits` | was open, closed |
| `enableEdit` | `restoreBasics` | was closed (WP-022b), but not against the third defect; asks for this field alone now, or a doubt about turns would refuse it |
| `script`, `raisesFallen` | cards used, armed, waiting, firing | closed: `requireTrustedCards`, `isTrusted` before each |
| `fires` | what sets a card off | closed: `isTrusted`. Also read to load a file, and to refuse a use by hand; emptied by a player, the card is refused as in doubt |
| `basicManeuver` | the styles of the basic maneuver | closed: `requireTrustedCards`. `settleActor` gives the mark to a card that is called like the basic maneuver and says `basic`. That gives its owner nothing: the numbers of the real one are theirs to write anyway |
| `category`, `costing` | nowhere in play; the recommended cost, which the GM sees on the sheet of a card | **open, only advice:** a forged one shows the GM a wrong recommendation. The card is refused in play (`costing`). For the interface: `trustedValue` in `item-sheet.mjs` |
| `scriptValidations`, `scriptBeforeResolve`, `scriptAfterResolve` | nowhere: they do nothing | - |

Copying an actor in doubt is refused to a GM now, as copying a card was: on the new actor the value would look like the GM's own.

**For whoever adds such a field:** it is enough to list it in `system.json`. Then `npm run lint` refuses to read it from `system` in the engine without `trustedValue`, or a comment that says who has asked; effects cannot change it; a test asks for its name in both languages. The rule knows names, so a `system` under another name passes.

### When cards are dated

`applyChanges` dates the cards of a write if there are several, whatever made them. A single one is dated by the server, as before. They come one after the other, after every message in the chat, and not later than the server's own clock, so that what the server dates next comes after.

The page knows that clock from three sources: it asks once as it is loaded (the `Date` of an answer, whole seconds, cut off), and Foundry notes the server's time with every write and with what others do. It keeps the latest and adds what has passed since on its own stopwatch. All that can go wrong with this makes the time too early, which costs some accuracy in "how long ago" and nothing in the order. The clock of the GM's computer plays no part.

**What remains:**

- The page was just loaded, the server's answer had no date, no other user is there and the GM has written nothing yet: then the clock of the GM's computer has to do. If it is behind, the order is right. If it is ahead by minutes, the cards of that one write stay below what is written in those minutes.
- A message dated more than a minute ahead, by a module for instance, stays below ours. To come after it would keep ours at the end of the chat for as long.
- If the clock of the server's computer is set back during a session, cards are dated by the old time until the page is loaded again.
- Cards dated wrongly before this stay so. They are in the test world only.

### Words

In Brazilian Portuguese "carta" is the playing card and "cartão" the one in the chat. Three texts had it wrong: `Boost.TooLate`, `CardsWait` and the help of the block "Escolher". English has one word for both, and says "card in the chat" where it matters.

### The smaller ones

- **A card of a unit that was taken out** is cancelled with the end of the fight it took part in (`entered` of the fight). Until then it waits, and may be accepted. If the unit is in another running fight, it waits on, as before.
- **Reactions** pass when the card of the armed boost is gone, and leave the boost armed.
- **`rules-spec.md`:** §7 no longer says that what the cards did stays; ours is written down that a boost ends with a turn in either of two fights.
- **`token-deltas.mjs`:** one request for a batch. Foundry changes all tokens before it calls the first hook, so the first one asks for all, as soon as before; the others find it on its way.

### Checked

- `npm run check`: all of it passes, 3,971 tests. `npm run build:prod` within every budget.
- 54 faults put into the code, one at a time, with a clean run before and after: all caught. Two were missed at first and have tests now, as has a third in `gm.mjs`.
- The client classes of 14.371 in Node: the effects and the forged numbers above, with and without the change; a number a GM wrote holds after a reload and on a copy; six tokens unlinked make one request; the script of WP-027 with firing cards gives the same results, and its 14 cards stand in order and are dated within a second of the server's clock when the GM's is right, and seven minutes ahead or behind.
- Foundry's own Express answers `HEAD` for a file with a `Date`.
- Sizes: every client 54,769 of 60,000 bytes, `gm.mjs` 23,866 of 25,000, fights 21,467, waiting cards 12,986, actors 12,574, firing cards 5,719.

### Not verified

- Anything in Foundry: steps N34 to N40. Above all what the server says to the effects, and how the question about an actor reads.
- A player's page draws its tracker again only when something it listens to happens. When a GM changes the turns of a token, the number arrives first and the record a moment later. **For the interface:** draw again on `updateScene` when its flags change, or the page shows one turn too few until the next step.

### The attack, for the console of a player

```js
globalThis.wp027b = {
  /** On an unlinked token of theirs, selected. */
  async delta(turns = 5, token = canvas.tokens.controlled[0].document) {
    await token.actor.update({ "system.turns": turns });
    return token.actor._source.system.turns;
  },
  /** On a linked actor of theirs, selected by its token. */
  async effects(actor = canvas.tokens.controlled[0].actor) {
    const answer = {};
    const changes = { turns: ["add", 4], enableEdit: ["override", true] };
    for (const [field, [type, value]] of Object.entries(changes))
      for (const key of [`system.${field}`, `_source.system.${field}`]) {
        const effect = { name: "WP027b", img: "icons/svg/aura.svg", system: { changes: [{ key, type, value }] } };
        const server = await actor.createEmbeddedDocuments("ActiveEffect", [effect]).then(
          (made) => `${made.length} stored`,
          (error) => error.message,
        );
        const { system, _source } = actor;
        answer[key] = [server, system[field], _source.system[field]].join(", ");
      }
    return answer;
  },
  async end(actor = canvas.tokens.controlled[0].actor) {
    const ids = actor.effects.filter(({ name }) => name === "WP027b").map(({ id }) => id);
    await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
  },
};
```

In Node `effects()` says "1 stored, 1, 1" for both keys of `turns` and "1 stored, false, false" for both of `enableEdit`. Without the class of our own: 5 and 1, then 5 and 5; `true` and `false`, then `true` and `true`.
