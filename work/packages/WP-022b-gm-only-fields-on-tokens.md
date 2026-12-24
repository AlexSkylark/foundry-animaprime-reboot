# WP-022b · GM-only fields on unlinked tokens

|                 |                                                                                        |
| --------------- | -------------------------------------------------------------------------------------- |
| **Lead**        | lead-engine                                                                            |
| **State**       | built, gate                                                                            |
| **Base commit** | `3d61b02`                                                                              |
| **Branch**      | `wp/022b-delta-fields`, in a working copy of its own                                   |
| **Depends on**  | WP-022, 017, 035 (`costing`, `category`); found by the quality lead on the real server |

## Goal

The GM's client never runs a script, nor goes by another GM-only value, that a player wrote.

## The defect

Seen on the 14.371 server: the owner of an **unlinked** token writes, from the console, `tokenDoc.actor.update({items: [{_id, system: {script, raisesFallen: true}}]})`. The server applies `gmOnlyFields` by the type of the item. For an item that the token does not hold itself yet it takes the type from the request, which leaves it out, and so checks nothing. Then the GM's client ran the script. `ActorDelta.system` is not checked at all (`enableEdit`, `category`).

## Scope

**In:**

- A check on the GM's client, where it uses a card or such a value, not only a watch: a watch leaves a gap while no GM is there.
- What a GM changed on one token stays valid, and is never changed by the system.
- In doubt the card is refused, nothing is paid, and the GM is told in plain words what to do.
- All GM-only fields of `system.json`, those to come included.
- `docs/foundry-migration.md` and ADR-0005, which say that the server enforces this.

**Out:** `powerScale`, which is no GM-only field on any actor. What the sheets show.

**Files:** new files in `src/net` and their tests; a line or two each in `use-action.mjs`, `waiting-cards.mjs`, `aftermath.mjs`, `basic-actions.mjs` (WP-022 and WP-029 change some of them), `gm-actors.mjs`, both language files, the documents above.

## Acceptance

- [x] `npm run check` passes in this copy
- [x] Each way in has a test that fails without the check: the update through the actor, through the token, of each field, of the actor itself; a card used, armed, waiting, firing; the basic actions
- [x] What a GM edits on one token works at once, for linked actors nothing changes
- [x] A value cannot be made good by a later harmless edit of a GM, by copying the token or the card, or by a record that a player wrote
- [x] The attack is repeated with Foundry's own server classes in Node
- [x] The limits of architecture §6
- [x] A step for Foundry with the expected result

## Plan

1. **What counts as good.** A GM-only value on an unlinked token is good when the card of the same id on the world actor has the same (the server guards that one), or when a GM's page has put it on record. Without a card there, it is compared with the empty value. Anything else is in doubt. `_stats.lastModifiedBy` cannot decide: it names whoever wrote the card last, so any later edit by a GM would cover the forgery.
2. **The record** is a flag of the scene, by token, card and field, with the value itself. Players cannot write scenes unless a GM makes them owners of one; then its records do not count.
3. **`src/net/gm-only.mjs`** (in `gm.mjs`): the check, and the refusal. One line each in the handlers that read a card.
4. **`src/net/gm-only-watch.mjs`** (in `gm-actors.mjs`): puts on record what this GM changes, keeps older copies good when the GM changes the world actor's card, refuses to copy a card in doubt, and shows the GM the choice: take the actor's values, or trust these.
5. Server classes in Node, client classes in Node, unit tests, mutations with a control.
6. Documents, the smoke step, sizes.

## Result

**Built.** `src/net/gm-only.mjs` (the check, in `gm.mjs`) and `src/net/gm-only-watch.mjs` (record and question, in `gm-actors.mjs`). Hooks into the shared files: one line and an import each in `use-action.mjs`, `waiting-cards.mjs`, `aftermath.mjs`; two lines in `basic-actions.mjs`; one in `actor-watch.mjs`. `scripted-action.mjs` is untouched. Fields come from `system.json`, so a new one is guarded by being listed there; a test asks for its name in both languages.

**What happens.** A GM-only value on an unlinked token is good if it is as on the world actor's card, or on record. Otherwise the card is refused, to a GM too, with nothing written; a card that fires is passed over; the basic actions are refused to an owner whose unlocked sheet is in doubt. The GM who would have run it gets a question: which token and card, what differs, who saved it last; "As on the actor", "It is right, keep it", "Later". Nothing changes before that.

**The record** is `scene.flags["animaprime-reboot"].approved[token][card or "actor"][field]`, the value as JSON. A GM's page writes it along with that GM's own change. A later harmless edit by a GM does not cover a forgery; changing one part of a forged script does not either. When a GM changes or anybody deletes the world actor's card, older copies that were in order are put on record. A token pasted by a GM takes its approvals along. A GM's page refuses to copy a card in doubt to another actor.

**What the server does**, run with its own classes of 14.371 on a new database (Node):

| Request of a player on their unlinked token | Result |
| --- | --- |
| Item directly, or through the actor once the token holds it | refused |
| `items: [{ _id, type, system: { script } }]`, card not held yet | accepted, value dropped |
| the same without `type`, or with another type | **stored**, also through `token.update({ delta })` |
| `system.enableEdit`, `system.category` of the token's actor | **stored** |
| a new token with such a delta (needs the right to create tokens) | **stored** |
| flags of the scene | refused; stored if a GM made them owner of the scene, then records do not count |
| `_stats.lastModifiedBy` | set by the server; a rename by a GM afterwards names the GM |

World actors and their items held against 16 variants (operators, dotted paths, wrong types, replaced lists). One thing is open to an owner there: replacing `system` as a whole, or deleting the card, removes a script. That runs nothing.

**Verified.** Unit tests: 28 for the check, played through the real queries with fake documents, 20 for the record and the question, one for the basic actions. 41 mutations with a control, all caught. 33 checks on Foundry's own client classes in Node with an imitated server: hooks, copies, pasting, the answers. Not verified: anything in a running Foundry, above all how the question looks and that its link opens the card.

**Sizes** (production build): `gm.mjs` 23.7 kB of 25 (22.5 before), `gm-actors.mjs` 11.5 (7.5), `waiting-cards.mjs` 4.8, scripting 28.2 and the entry 50.5 unchanged.

**Known limits**

- Sheets show what is stored: a player who forges `enableEdit` sees an unlocked sheet, and so does the GM. The server lets owners write their numbers anyway.
- `powerScale` is no GM-only field, on world actors either.
- A module or macro of a GM that changes cards through the token (`actor.update({ items })`) leaves no record: the GM is asked at the next use. So is one for a card changed on a token before this version.
- The record is readable to every player, as the card is.
- Between a GM's change and its record lie some milliseconds, in which the card is refused.
- Pasting a token whose original was forged, and never approved, asks again for the copy.

**For the interface:** the question uses Foundry's DialogV2 and the texts `ANIMAPRIME.GMOnly`; it could move to our own `Question` window. A mark on the sheet of a card in doubt would help (`inDoubt`).

**For whoever adds a use of a script or another GM-only value on the GM's client** (WP-029, WP-022): ask `requireTrustedCards(unit, item, boost)` before anything is written, or `isTrusted(item)` where nobody asked.

### The attack, for the browser console

As the player, with an unlinked token of theirs in a fight and its turn. `card` is the name of a card on it that the token does not hold itself yet: one never changed there.

```js
globalThis.wp022b = {
  async attack(token = canvas.tokens.controlled[0].document, card = "Slash") {
    const { actor } = token;
    const item = actor.items.getName(card);
    const gain = {
      type: "changePool",
      who: "self",
      change: "add",
      amount: { type: "number", number: 9 },
      pool: "guard",
    };
    const script = { version: 1, requirements: [], before: [], after: [gain] };
    await actor.update({ items: [{ _id: item.id, system: { script, raisesFallen: true } }] });
    await actor.update({ "system.enableEdit": true });
    const now = token.actor.items.get(item.id).system;
    return {
      stored: now.script.after.length,
      raisesFallen: now.raisesFallen,
      enableEdit: token.actor.system.enableEdit,
    };
  },
};
await wp022b.attack();
```

It answers `{ stored: 1, raisesFallen: true, enableEdit: true }`, since the server still takes it. Then steps N15 to N18 of the smoke checklist. For a card that fires, add `fires: "wounded"` to a power and strike the token. Through the token: `token.update({ delta: { items: [{ _id, system: { script } }] } })`.
