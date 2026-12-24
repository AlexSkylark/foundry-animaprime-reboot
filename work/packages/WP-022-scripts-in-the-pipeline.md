# WP-022 · Scripts in the action pipeline

|                 |                                                                   |
| --------------- | ----------------------------------------------------------------- |
| **Lead**        | lead-engine                                                       |
| **State**       | built; not yet reviewed, nothing of it seen in Foundry            |
| **Base commit** | `3848dcb`                                                         |
| **Branch**      | shared working tree on `main`; the orchestrator commits           |
| **Depends on**  | WP-014, 016, 018, 024 · **Blocks** WP-019 (partly), 027, 035, 042 |

## Goal

What a card says in its script happens when it is used: once, on the GM's client, and told in the chat.

## Read first

- `work/ROADMAP.md`, WP-022 · ADR-0005, ADR-0008 · rules-spec §4 ("Order of an action"), §7, §8, Q31, Q37 to Q39, Q47 to Q50 · architecture §3 and §6 · `src/scripting/README.md`, "Using it" · `src/net/README.md` · `docs/card-effects.md` §3.3
- "WP-022" in the results of WP-014 (its Plan says where `before` and `after` go), WP-016, 018, 023, 024 and 025

## Scope

**In:**

- The script field with its three slots on every type of action, always written whole, and in `gmOnlyFields`. A script that is not valid does not run, and the GM is told; the card's costs are then not taken.
- `requirements` before the dialog and again on the GM's client, `before` and `after` in the order of rules-spec §4. A card with a `before` pays and runs it in a request of its own, then waits for the player's choice. That state survives a reload, and closing the dialog or losing the connection never costs a player anything silently.
- Reroll and commit with scripts: the same faces give the same result, a repeat changes nothing, and `after` runs once.
- Dice of scripts (`needsRoll`) rolled on the GM's client and kept with the action.
- Conditions given and taken, for `self`, for two tokens of one actor, for unlinked tokens; durations in rounds, or by a count of our own (WP-016 D5).
- Healing and bringing back the knocked out: `raised` written in the same request as the wounds.
- Notes and what was `skipped`: names and numbers of hidden or hostile units never reach a player. A total limit on the notes in one message.
- `src/scripting` as a file of its own, loaded on demand by the GM's client only.
- The shipped cards: Focus Mind, Tactical Assist and Power Strike, as in the legacy system; Attack Support as WP-024 describes; Ramming with **1** threat on its user (Q39).

**Out:** arming boosts and what they add (WP-019; leave the place for it, with the sums of Q31), triggers, choices and changed turns (WP-027), the editor (WP-042), converting old worlds (WP-053), looks of notes (WP-038).

**Files:** `src/scripting`, `src/net`, `src/data`, `src/documents`, `src/rules`, `src/gm.mjs`, `packs-src/`, the `Item` part of `system.json`, own tests and own keys in `lang/`. In `src/apps` only `play.mjs`, `options-dialog.mjs`, `chat-cards.mjs` and `chat-card-context.mjs`, and only for what the new state needs. **Not** the other files of `src/apps`, `styles/`, `templates/sheets`, `tools/build.mjs`, `src/animaprime.mjs` or the `Actor` part of `system.json`: WP-032 is working there. If you need a line in one of them, say so in the Result.

## Acceptance

- [x] The parts of `npm run check` pass on the package's files; mutations of the new code against a passing control
- [x] The shipped cards behave as in the legacy system, each deviation listed with its reason
- [x] Every block of the registry is run through the pipeline once in a test, not only in the interpreter
- [x] Repeats, two windows of a GM, a lost connection and a reload between `before` and the choice: nothing twice, nothing lost
- [x] Nothing a player's client receives tells a hidden unit's name, a defense or a resistance
- [x] Steps for Foundry with script and expected output, among them: a player cannot write a script by update, creation, duplication or import, not even on an own card
- [x] Sizes: `gm.mjs` ≤ 25 kB (22.5 now), scripting ≤ 30 kB, every client ≤ 60 kB (58.8 now)

## Decisions and context

- Nothing is blocked for balance. Only the GM writes scripts. Texts of cards are not translated.
- A rule the documents leave open is not yours to decide: build the plainest reading, pin it with a test, list it for the owner.
- If `gm.mjs` gets too full, the actor queries and their watch (about 4 kB, WP-017) may move to a file of their own; nobody waits for them.
- The quality lead is reviewing `a26741d` in the same folders. Its findings on WP-016 and WP-017 may reach you through the orchestrator while you work.
- Foundry, the browser and `dist/` belong to WP-032 now. Write the steps for Foundry into the Result.
- The scratchpad is shared: use a subfolder of your own and delete only what is yours.

## Plan

Everything goes through the query `useAction`, so the list in `src/animaprime.mjs` stays as it is. I build it myself, in this order:

1. **Data.** `script` on every action type, a `SchemaField` of `version` and three lists of `AnyField`, so a damaged block arrives at `validateScript` instead of being repaired by Foundry. `gmOnlyFields` in the `Item` part of `system.json`: `script` and the three old text fields. The old texts stay stored for WP-053 and do nothing. Cards in the chat get the state `choosing`, and `aimed`, `given`, `notes`, `scriptDice`, `scripted`.
2. **Logic, without Foundry.** `src/net/ledger.mjs` (the running numbers, moved out of `action-logic.mjs`, now with conditions given and units brought back, and a unit as the interpreter wants it) and `src/net/action-scripts.mjs` (runs one slot for a list of parts, rolls its dice with a function it is given, adds up what the parts give: the place for the boost of WP-019). `action-logic.mjs` calls them.
3. **Order.** With a script, the client first asks `useAction` with `open: true`: gate, costs and `requirements` are checked, and without a `before` nothing is written. With one, the charge is paid, `before` runs, and a card in the state `choosing` is written with it, in one go. The dialog follows, then `useAction` with `message` and the choices rolls. A repeat finds the card in another state and gets it as it is. After a reload or a closed dialog the card in the chat has a button that opens the dialog again.
4. **What fails.** An invalid script, or a `requirements` or `before` that says no: the whole request is refused and nothing is written. An `after` that fails: without a roll the request is refused; after a roll the roll stands, the `after` is left out, and the GM and the asker are told.
5. **Writing.** `writesFor` also creates effects for given conditions and takes the defeat mark away, in the same `applyChanges`.
6. **Files on demand.** `src/scripting/interpret.mjs` through `import()` from the GM's file only. The actor queries leave `gm.mjs` for `src/gm-actors.mjs`, without a change in their own files.
7. **Shipped cards**, texts in both languages, chat card and `play.mjs`.
8. **Checks.** Tests of the logic for every block of the registry, of the channel for repeats and secrets, mutations with a control, the probe for Foundry run on the installed client classes in Node.

Not decided here, listed in the Result: a turn that ended between `before` and the choice, who counts as being in the fight, scripts lost when a player copies a card.

## Result

Built as planned, with two differences: the script logic is in `src/net/scripted-action.mjs`, and more files are loaded on demand than planned, because the entry ended over its limit. **Nothing here has been seen in a running Foundry.** The ticks above mean tests, and the steps at the end mean that they are written, not that they were done. One thing of the scope is not built: durations of conditions (see WP-027 below).

### What exists

- **Data.** `script` on all seven action types, whole and as it was written; it and the three legacy texts are in `gmOnlyFields`. The legacy texts do nothing. Cards in the chat have the state `choosing` and keep notes, dice of scripts, and whether something is left to do after the roll.
- **Order** as in rules-spec §4. A card that does something before its roll is opened with a request of its own: checked, paid, `before` run, its use counted, card written, all in one go. It waits in the chat with a button until its player has chosen. A card without a `before` goes as ever: a closed dialog costs nothing.
- **Failure.** A broken script, or a `requirements` or `before` that says no: nothing is written. Its player learns that there is a mistake; block and reason go to the GM alone. After a roll the roll stands and only the `after` is left out; both are told.
- **Writing.** Conditions given and taken, strengths, wounds, raised units with the defeat marks of actor and combatant: in the write of the card.
- **Files on demand.** For the GM: `scripted-action.mjs` with the interpreter, when the first card with a script is used; `gm-fights.mjs` and `gm-actors.mjs`. For everybody who plays: `windows/playing.mjs`, all that comes before and with the dialog.
- **Shipped cards.** The five have scripts.

### Checked

| What | Result |
| --- | --- |
| `lint`, `format:check`, `check:boundaries`, `check:i18n`, `test`, in the shared tree with the work of WP-016 and WP-017 in it | pass; 2486 tests |
| 68 mutations of the new code, control passing before and after | 67 caught, 8 of them only after I added tests. The last one changes nothing: a later line refuses the same case |
| Every block, value and test of the registry in an action, with a test that none is missing | pass |
| Through the whole channel, with Foundry imitated: repeats under the same and a new id, after a reload of the GM's page, two requests at once, blind cards, a script file that does not load, two tokens of one actor, unlinked copies | nothing twice, nothing lost |
| The script below on the installed 14.371 client classes in Node, with an imitated server, as GM | the output below |
| Production build in a copy of the sources; `dist/` was not touched | sizes below |

`npm run check` as a whole was not run, since it writes `dist/`.

| File                                       | Bytes         | Limit    |
| ------------------------------------------ | ------------- | -------- |
| Every client                               | 53,142        | 60,000   |
| `gm.mjs`                                   | 24,857        | 25,000   |
| `scripted-action.mjs` with the interpreter | 24,373        | 30,000   |
| `gm-fights.mjs` · `gm-actors.mjs`          | 8,353 · 5,558 | none set |
| Windows of a player                        | 35,506        | 60,000   |

`npm run build:prod` prints all of them now. **`gm.mjs` is full**: 143 bytes are left.

### Not verified

- Anything in Foundry: the look of the card, the button, the dialog after a reload, loading in a browser.
- That the server refuses a player's script. Read in its code: an update is refused, on creation the value is dropped, inside an actor or token too. `wp022.rights()` asks every way.
- Several clients at once, and a connection that really drops.

### Against the legacy system

- Focus Mind and Tactical Assist do the same. Power Strike says the same, but a boost is not armed before WP-019, so for now it is paid and gives nothing. Legacy lost the action's own bonus dice under a boost; the sums add up (Q31).
- Attack Support and Ramming had only text. Attack Support gives 1 edge die to one friendly unit; Ramming gives its user 1 threat, whether it hits or not (Q39).
- Requirements are checked by the GM's client, before the dialog and with the roll. All scripts run on that client; legacy ran only what comes after the roll there, and the rest on the player's.
- A mistake in a script stops the card before anything is paid.

### For the owner

Built in the plainest way and pinned with tests:

1. **The turn may end while a card waits for its choice.** Its player may still roll: it is paid. Its use limit counts from the opening.
2. **All targets gone before the choice:** the card is cancelled and the charge is not given back.
3. **"Everyone in the fight" includes hidden units.** Their numbers change; no card or player is told, only the GM where something did not fit.
4. **A script may still change a goal that this action completed**, after the roll.
5. **A maneuver with a script** cannot be aimed at a completed goal or somebody knocked out, though without a script it would ignore them.
6. **A player who duplicates or imports a card gets it without its script,** and nothing says so on the card. `restoreBasics` helps with the basic ones. Should the GM or the player be told?

### For the next packages

- **WP-019:** put the armed boost first in `parts` in `scriptsOf` of `use-action.mjs`, with `boosted`. The sums, the order and `disarmed` in the ledger are ready; nobody writes `disarmed` yet. A boost with a `before` makes the boosted card one that must be opened, so `useItem` has to ask with `open` for it too. There is no room in `gm.mjs`: put it in `scripted-action.mjs` or a file of its own.
- **WP-027:** no block has a duration. A condition given by a card lasts until a wound, the end of the fight or a GM ends it. Durations in rounds or by a count of our own are therefore **not built**, though the brief names them.
- **WP-037, 038:** the card shows notes and dice of scripts as one more roll section of `card.hbs`; the template is unchanged. Rolling a card that was opened makes no sound.
- **WP-042:** a number taken from a defense shows as so many dice on the card. The editor should warn of that.
- **WP-053:** actors in existing worlds keep basic cards without scripts until they are converted or restored.
- A card that waits for its choice while its item is deleted stays as it is; only deleting the message ends it.
- If `scripted-action.mjs` fails to load, Firefox may remember that until the page is reloaded. The other files use a new address for the next try.

### After the gate

Built with the engine's half of WP-035, not seen in Foundry.

- **No refusal after a die.** What can be known before is refused before, as it was. Once a script has started, a part that needs a target and finds none does nothing; the card goes on, is paid, and carries the note "Part of this needed a target …". The same leak had a second way: a script that ran into a limit after a die of its own. Now its card goes on without what the script would have done, shows its dice, and the GM reads why. A limit reached without a die still refuses. The same holds for a card that fires by itself (WP-027). With an armed boost (WP-019) the need for a target is known before the action is rolled, so it is refused there, whether the boost needs it before the roll or after.
- **A card that waits for its choice and has lost its unit or its item** has a button "End without rolling", for a GM only (`commitCard`). `restoreBasics` refuses while a basic action of that actor waits.
- **A defense in the message data.** `given` (while a card waits) and `extraWounds` (while it may be rolled again) can hold a number a script read from the defense of a target, and every client receives every message. Foundry has no place in a world that only GMs receive: whispers, actors, settings and flags reach all clients. Keeping it from players would take encryption with a key that only GMs hold, or keeping it in the memory of one GM's page, where a reload loses it and the card with it. Neither was done. `extraWounds` now leaves the message with the last roll, like `defenseChange`; what a hit did stays, as it always has. No page of ours shows either.

### Outside my list

`src/animaprime.mjs` and `tools/build.mjs` (allowed later) · new `src/apps/playing.mjs`, `opened-card.mjs`, `request.mjs`; one import in `src/apps/unit-sheet.mjs` and in `chat-cards.mjs`, since `request` moved out of `play.mjs` · `src/net/fight.mjs` of WP-016: two import lines, `writesFor` is in `writes.mjs` now · docs: rules-spec, architecture, card-effects, foundry-migration, ADR-0005, the READMEs of `src/net` and `src/scripting`, smoke checklist (section N).

### Steps for Foundry

N1 run on 2026-12-24 in Foundry 14.371: passed. The script is older than two rules: make the enemies `npc`, and empty `system.actions` of the fight before each step, for a unit has one action in a turn. The card for everybody then leaves the hidden unit out (Q56), Power Strike waits as an armed boost, and the last step is refused while it is armed.

1. Paste the script into the console of every page: a GM, a second page of the same GM, the player. Fixed ids, so each page finds what the first one makes. No scene or fight of the world is changed, but the scene "WP022" becomes the active one.
2. **N1.** GM: `await wp022.setup(game.users.getName("<player>").id)`, `wp022.face(3)`, `console.log(await wp022.run())`, `console.log(await wp022.raise())`. Expect the output below. Conditions may stand in another order. Then compare `wp022.all()` on every page.
3. **N2 to N5, N7.** GM: `await wp022.end()`, `setup` again, `face(3)`. Player: use the cards from the sheet of "WP022 hero", with A1 and A2 marked. After each step `wp022.all()` on all pages and `wp022.last().state`. The charge falls by 1 when "before" is used and not again.
4. **N6.** Player: `console.log(await wp022.rights())`. Expect 0 blocks and 0 letters in every line, or "refused" with 0 blocks. Any line with 1 block is a hole. The four lines "erase …" try to take the GM's script off a card: expect the same number of blocks before and after, and a refusal. Reload the player's page and compare again, since a page can show what the server refused. Do this step last: a hole leaves cards without a script. The server looks only at the fields an update names (`dist/database/sanitization.mjs`), so by its code the last one, made by hand, may well erase the script. A player can delete a card of theirs in any case, and cannot put a script on one.
5. **N8, N9** as in the checklist.
6. GM: `await wp022.end()`. On no page an error of ours, except the one for the file taken away in N8.

The columns are strike, charge, focus, threat, edge, guard, wounds, then conditions with their strength.

```text
setup: H1
H1 6 9 0 1 1 1 0 burning | M1 0 9 2 0 1 1 0 | A1 0 9 - 0 1 1 0 | A2 0 9 - 0 1 1 0 | X1 0 9 - 0 1 1 0
before, opened: choosing, cards +1
  H1 6 8 0 1 1 2 0 burning | M1 0 9 2 0 1 1 0 | A1 0 9 - 0 1 1 0 | A2 0 9 - 0 1 1 0 | X1 0 9 - 0 1 1 0
chosen: pending, cards +0
  H1 5 8 0 1 0 2 0 burning | M1 0 9 2 0 1 1 0 | A1 0 9 - 0 1 0 0 | A2 0 9 - 0 1 0 0 | X1 0 9 - 0 1 1 0
chosen again: pending, cards +0
  H1 5 8 0 1 0 2 0 burning | M1 0 9 2 0 1 1 0 | A1 0 9 - 0 1 0 0 | A2 0 9 - 0 1 0 0 | X1 0 9 - 0 1 1 0
rolled again: pending, cards +0
  H1 5 8 0 1 0 2 0 burning | M1 0 9 2 0 1 1 0 | A1 0 9 - 0 1 0 0 | A2 0 9 - 0 1 0 0 | X1 0 9 - 0 1 1 0
committed: committed, cards +0
  H1 5 8 0 1 5 2 0 burning | M1 0 9 2 0 1 1 0 | A1 0 9 - 3 1 0 0 | A2 0 9 - 2 1 0 0 | X1 0 9 - 0 1 1 0
committed again: committed, cards +0
  H1 5 8 0 1 5 2 0 burning | M1 0 9 2 0 1 1 0 | A1 0 9 - 3 1 0 0 | A2 0 9 - 2 1 0 0 | X1 0 9 - 0 1 1 0
after: pending, cards +1
  H1 4 7 0 1 0 2 0 burning | M1 0 9 2 0 1 1 0 | A1 0 9 - 3 1 0 0 | A2 0 9 - 2 1 0 0 | X1 0 9 - 0 1 1 0
its commit: committed, cards +0
  H1 4 7 0 1 0 2 0 burning | M1 0 9 2 0 1 1 0 | A1 0 9 - 0 0 0 1 hexed3 | A2 0 9 - 2 1 0 0 | X1 0 9 - 0 1 1 0
need, two targets: nothing, cards +0
  H1 4 7 0 1 0 2 0 burning | M1 0 9 2 0 1 1 0 | A1 0 9 - 0 0 0 1 hexed3 | A2 0 9 - 2 1 0 0 | X1 0 9 - 0 1 1 0
  Needs one target!
need, one: committed, cards +1
  H1 4 6 0 1 0 2 0 burning | M1 0 9 2 0 1 1 0 | A1 0 9 - 0 0 0 1 hexed3 | A2 0 9 - 2 1 0 0 | X1 0 9 - 0 1 1 0
broken: nothing, cards +0
  H1 4 6 0 1 0 2 0 burning | M1 0 9 2 0 1 1 0 | A1 0 9 - 0 0 0 1 hexed3 | A2 0 9 - 2 1 0 0 | X1 0 9 - 0 1 1 0
  The script of WP022 broken was not run: This version of the system does not have this block. (At: after › 0)
  The script of WP022 broken has a mistake in it, so nothing was done and nothing was spent. The Gamemaster was told.
all: committed, cards +1
  H1 4 5 0 1 0 3 0 burning | M1 0 9 2 0 1 2 0 | A1 0 9 - 0 0 1 1 hexed3 | A2 0 9 - 2 1 1 0 | X1 0 9 - 0 1 2 0
  the hidden name on the card: false
cond: committed, cards +1
  H1 4 4 0 1 0 3 0 shielded | M1 0 9 2 0 1 2 0 | A1 0 9 - 0 0 1 1 hexed3 | A2 0 9 - 2 1 1 0 | X1 0 9 - 0 1 2 0
Focus Mind: committed, cards +1
  H1 4 4 2 1 0 3 0 shielded | M1 0 9 2 0 1 2 0 | A1 0 9 - 0 0 1 1 hexed3 | A2 0 9 - 2 1 1 0 | X1 0 9 - 0 1 2 0
Tactical Assist on M1: committed, cards +1
  H1 4 4 1 1 0 3 0 shielded | M1 0 9 2 0 1 2 0 supported | A1 0 9 - 0 0 1 1 hexed3 | A2 0 9 - 2 1 1 0 | X1 0 9 - 0 1 2 0
its commit: nothing, cards +0
  H1 4 4 1 1 0 3 0 shielded | M1 0 9 2 0 1 2 0 supported | A1 0 9 - 0 0 1 1 hexed3 | A2 0 9 - 2 1 1 0 | X1 0 9 - 0 1 2 0
Power Strike: committed, cards +1
  H1 4 2 1 1 0 3 0 shielded | M1 0 9 2 0 1 2 0 supported | A1 0 9 - 0 0 1 1 hexed3 | A2 0 9 - 2 1 1 0 | X1 0 9 - 0 1 2 0
its commit: nothing, cards +0
  H1 4 2 1 1 0 3 0 shielded | M1 0 9 2 0 1 2 0 supported | A1 0 9 - 0 0 1 1 hexed3 | A2 0 9 - 2 1 1 0 | X1 0 9 - 0 1 2 0
raise: committed, cards +1
  H1 4 1 1 1 0 3 0 shielded | M1 0 9 2 0 1 2 1 supported | A1 0 9 - 0 0 1 1 hexed3 | A2 0 9 - 2 1 1 0 | X1 0 9 - 0 1 2 0
  M1 is marked: false
```

```js
globalThis.wp022 = {
  id: (name) => `wp022${name}`.padEnd(16, "0"),
  names: ["H1", "M1", "A1", "A2", "X1"],
  /** GM. `owner` is the id of the player who owns the hero. Ids are fixed, so every page finds what is made here. */
  async setup(owner) {
    const { id } = this;
    const img = "icons/svg/sword.svg";
    const n = (number) => ({ type: "number", number });
    const pool = (who, change, amount, name) => ({ type: "changePool", who, change, amount, pool: name });
    const condition = (who, change, name, strength) => {
      const block = { type: "changeCondition", who, change, condition: name };
      return strength ? { ...block, strength: n(strength) } : block;
    };
    const each = (...blocks) => ({ type: "forEachTarget", blocks });
    const note = (text) => ({ type: "note", text });
    const one = { type: "compare", left: { type: "targetCount" }, operator: "equal", right: n(1) };
    const card = (name, type, slots, more = {}) => ({
      ...{ _id: id(name), name: `WP022 ${name}`, type, img },
      system: { cost: 1, script: { version: 1, requirements: [], before: [], after: [], ...slots }, ...more },
    });
    const strike = { roll: "2d", sdl: 3, targets: 2, damage: "physical" };
    const items = [
      card(
        "before",
        "strike",
        {
          before: [
            { type: "addDice", what: "dice", amount: n(2) },
            pool("self", "add", n(1), "guard"),
            { type: "rollDice", dice: n(1), sides: n(8) },
            note("Ready {now} <b>bold</b>"),
          ],
          after: [pool("self", "add", { type: "roll", result: "successes" }, "edge")],
        },
        strike,
      ),
      card("after", "strike", { after: [each(condition("target", "add", "hexed", 3), note("Cursed"))] }, strike),
      card("need", "power", { requirements: [{ type: "require", test: one, message: "Needs one target!" }] }),
      card("broken", "power", { after: [{ type: "explode" }] }),
      card("all", "power", {
        after: [{ type: "forEachUnit", group: "everyone", blocks: [pool("unit", "add", n(1), "guard")] }],
      }),
      card("cond", "power", { after: [condition("self", "add", "shielded"), condition("self", "remove", "burning")] }),
      card("raise", "power", { after: [each(pool("target", "remove", n(2), "wounds"))] }, { raisesFallen: true }),
      card("plain", "strike", {}, strike),
    ];
    for (const pack of ["basic-actions", "basic-vehicle-actions"])
      for (const shipped of await game.packs.get(`animaprime-reboot.${pack}`).getDocuments()) {
        const { _id, ...data } = shipped.toObject();
        if (Object.values(data.system.script ?? {}).some(({ length }) => length)) items.push(data);
      }
    const system = {
      ...{ defense: 9, strikeDice: 5, chargeDice: 9, threatDice: 1, edgeDice: 1, guardDice: 1 },
      ...{ health: { value: 0, max: 3 }, counter: { value: 2, name: "Rage" } },
    };
    const actor = (name, type, more, actorLink, disposition) => ({
      ...{ _id: id(name), name: `WP022 ${name}`, type, img, system },
      ...{ prototypeToken: { actorLink, disposition }, ...more },
    });
    const burning = { _id: id("burn"), name: "WP022 burn", img, statuses: ["burning"] };
    const ownership = { default: 0, [owner]: 3 };
    const hero = { ...system, actionDice: 0, actionDiceMax: 2, reroll: 2 };
    await Actor.implementation.createDocuments(
      [
        actor("hero", "character", { ownership, system: hero, items, effects: [burning] }, true, 1),
        actor("mate", "character", { ownership }, true, 1),
        actor("gob", "adversity", {}, false, -1),
        actor("Secret", "adversity", {}, true, -1),
      ],
      { keepId: true },
    );
    const token = (name, of, x, actorLink, disposition, hidden = false) => ({
      ...{ _id: id(name), name, actorId: id(of), actorLink, disposition, hidden, x: 100 * x, y: 100 },
      texture: { src: img },
    });
    const tokens = [
      token("H1", "hero", 1, true, 1),
      token("M1", "mate", 2, true, 1),
      token("A1", "gob", 3, false, -1),
      token("A2", "gob", 4, false, -1),
      { ...token("X1", "Secret", 5, true, -1, true), name: "Secret" },
    ];
    await Scene.implementation.createDocuments([{ _id: id("scene"), name: "WP022", active: true, tokens }], {
      ...{ keepId: true, keepEmbeddedIds: true },
    });
    await Combat.implementation.create({ _id: id("combat"), active: true }, { keepId: true });
    const combatants = this.names.map((name) => {
      const { parent, actorId } = this.token(name);
      return { _id: id(name), tokenId: id(name), sceneId: parent.id, actorId, hidden: name === "X1" };
    });
    await this.fight.createEmbeddedDocuments("Combatant", combatants, { keepId: true });
    await this.fight.startCombat();
    // A fight begins without strike dice and with full focus.
    await this.token("H1").actor.update({ "system.strikeDice": 6, "system.actionDice": 0 });
    return this.turn();
  },
  /** The hero's turn, by its player or a GM. */
  async turn() {
    await Combat.implementation.ask("takeTurn", { combatant: this.fight.combatants.get(this.id("H1")).uuid });
    return this.fight.actingUnit?.token.name;
  },
  get fight() {
    return game.combats.get(this.id("combat"));
  },
  token(name) {
    return game.scenes.get(this.id("scene")).tokens.get(this.id(name));
  },
  /** By the end of its name, "before" or "Focus Mind". */
  item(name) {
    return this.token("H1").actor.items.find((item) => item.name.endsWith(name));
  },
  /** On the GM's page: every d6 shows this, a d8 accordingly; without a number, chance again. */
  face(value) {
    this.chance ??= CONFIG.Dice.randomUniform;
    CONFIG.Dice.randomUniform = value ? () => 1 - (value - 0.5) / 6 : this.chance;
  },
  /** Strike, charge, focus, threat, edge, guard, wounds; then conditions with their strength. */
  nums(name) {
    const { system: s, appliedEffects } = this.token(name).actor;
    const strengths = appliedEffects.flatMap(({ statuses, flags }) =>
      [...statuses].map((id) => id + (flags["animaprime-reboot"]?.strength ?? "")),
    );
    const { strikeDice, chargeDice, actionDice = "-", threatDice, edgeDice, guardDice, health } = s;
    return [strikeDice, chargeDice, actionDice, threatDice, edgeDice, guardDice, health.value, ...strengths].join(" ");
  },
  all() {
    return this.names.map((name) => `${name} ${this.nums(name)}`).join(" | ");
  },
  /** The last card, as everybody's page holds it. */
  last() {
    const message = game.messages.contents.findLast(({ type }) => type !== "base");
    return message && { message, ...message.system.toObject() };
  },
  /** What a step said on this page, and what is there after it. */
  async step(name, run) {
    const said = [];
    const { warn, info } = ui.notifications;
    for (const [kind, tell] of Object.entries({ warn, info }))
      ui.notifications[kind] = function (text, ...rest) {
        said.push(text);
        return tell.call(this, text, ...rest);
      };
    const before = game.messages.size;
    let answer;
    try {
      answer = await run();
      await new Promise((resolve) => setTimeout(resolve, 300));
    } catch (error) {
      said.push(`ERROR ${error.message}`);
    } finally {
      Object.assign(ui.notifications, { warn, info });
    }
    const cards = game.messages.size - before;
    return [`${name}: ${answer?.state ?? "nothing"}, cards +${cards}`, this.all(), ...said].join("\n  ");
  },
  /** With `choices` without a dialog. */
  use(name, targets = [], choices = { targets: targets.map(() => ({ strikeDice: 1 })) }) {
    const tokens = targets.map((target) => this.token(target));
    return game["animaprime-reboot"].useItem(this.item(name), { token: this.token("H1"), targets: tokens, choices });
  },
  ask(name, data) {
    return Combat.implementation.ask(name, data);
  },
  /** The table of the package, from a fresh setup. GM: `wp022.face(3)` first. */
  async run() {
    const { api, rows } = { api: game["animaprime-reboot"], rows: [] };
    const step = async (...args) => rows.push(await this.step(...args));
    const card = () => ({ message: this.last().message.uuid, rerolls: this.last().rerolls });
    const open = async (name, targets) => {
      const of = targets.map((target) => ({ unit: this.token(target).uuid }));
      return this.ask("useAction", {
        open: true,
        unit: this.token("H1").uuid,
        item: this.item(name).uuid,
        targets: of,
      });
    };
    rows.push(this.all());
    await step("before, opened", () => open("before", ["A1", "A2"]));
    await step("chosen", () => api.finishCard(this.last().message, { choices: { targets: [{ strikeDice: 1 }, {}] } }));
    await step("chosen again", () => this.ask("useAction", { message: card().message, targets: [{}, {}] }));
    await step("rolled again", () => this.ask("rerollCard", card()));
    await step("committed", () => this.ask("commitCard", card()));
    await step("committed again", () => this.ask("commitCard", card()));
    await step("after", () => this.use("after", ["A1"]));
    await step("its commit", () => this.ask("commitCard", card()));
    await step("need, two targets", () => this.use("need", ["A1", "A2"]));
    await step("need, one", () => this.use("need", ["A1"]));
    await step("broken", () => this.use("broken"));
    await step("all", () => this.use("all"));
    const { message, ...told } = this.last();
    rows.push(`  the hidden name on the card: ${JSON.stringify({ ...message.toObject(), told }).includes("Secret")}`);
    await step("cond", () => this.use("cond"));
    await step("Focus Mind", () => this.use("Focus Mind"));
    await step("Tactical Assist on M1", () => this.use("Tactical Assist", ["M1"], { style: "regular" }));
    await step("its commit", () => this.last().state === "pending" && this.ask("commitCard", card()));
    await step("Power Strike", () => this.use("Power Strike", ["A2"]));
    await step("its commit", () => this.last().state === "pending" && this.ask("commitCard", card()));
    return rows.join("\n");
  },
  /** GM: M1 is knocked out by the GM's mark and by its wounds; then the hero uses "raise" on it. */
  async raise() {
    await this.token("M1").actor.update({ "system.health.value": 3 });
    const mate = this.fight.combatants.get(this.id("M1"));
    await mate.update({ defeated: true });
    await this.token("M1").actor.toggleStatusEffect(CONFIG.specialStatusEffects.DEFEATED, {
      active: true,
      overlay: true,
    });
    const row = await this.step("raise", () => this.use("raise", ["M1"]));
    return `${row}\n  M1 is marked: ${mate.defeated}`;
  },
  /** Player: every way to get a script of one's own. Expected behind each: 0 blocks, or a refusal. */
  async rights() {
    const { actor } = this.token("H1");
    const script = { version: 1, requirements: [], before: [], after: [{ type: "note", text: "Mine" }] };
    const blocks = (item) => (item ? `${item.name}: ${item._source.system.script.after.length} blocks` : "no item");
    const make = (name) => ({ name: `WP022 ${name}`, type: "power", system: { script } });
    const mine = async (name) => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      return blocks(actor.items.find((item) => item.name === `WP022 ${name}`));
    };
    const plain = this.item("plain");
    const copied = this.item("after");
    const ways = {
      update: async () => (await plain.update({ "system.script.after": script.after }), mine("plain")),
      "update of the actor": async () => {
        await actor.update({ items: [{ _id: plain.id, system: { script } }] });
        return mine("plain");
      },
      "import into a card": async () => (await plain.importFromJSON(JSON.stringify(make("plain"))), mine("plain")),
      creation: async () => (await actor.createEmbeddedDocuments("Item", [make("created")]), mine("created")),
      duplicate: async () => (await copied.clone({ name: "WP022 copy" }, { save: true }), mine("copy")),
      "creation with the actor": async () => {
        await actor.update({ items: [{ _id: foundry.utils.randomID(), ...make("nested") }] });
        return mine("nested");
      },
      "a mark of the legacy fields": async () => {
        await plain.update({ "system.scriptAfterResolve": "x" });
        return `${plain._source.system.scriptAfterResolve.length} letters`;
      },
    };
    const rows = [];
    for (const [name, run] of Object.entries(ways)) {
      let result;
      try {
        result = await run();
      } catch (error) {
        result = `refused, ${error.message.split("\n")[0]}; ${await mine("plain")}`;
      }
      rows.push(`${name}: ${result}`);
    }
    // The other way round: the GM's script on a card of theirs. Expected: as many blocks after as before.
    const { ForcedDeletion, ForcedReplacement } = foundry.data.operators;
    const bare = (item) => {
      const { script: _gone, ...system } = item.toObject().system;
      return system;
    };
    const erasing = {
      "erase by replacing system": ["cond", (item) => item.update({ system: ForcedReplacement.create(bare(item)) })],
      "erase without recursion": ["raise", (item) => item.update({ system: bare(item) }, { recursive: false })],
      "erase by deletion": ["all", (item) => item.update({ "system.script": new ForcedDeletion() })],
      // As a page would that leaves Foundry's own classes out: the server alone decides.
      "erase by a request made by hand": [
        "after",
        (item) =>
          foundry.helpers.SocketInterface.dispatch("modifyDocument", {
            ...{ type: "Item", action: "update" },
            operation: {
              parentUuid: actor.uuid,
              updates: [{ _id: item.id, system: ForcedReplacement.create(bare(item)) }],
            },
          }),
      ],
    };
    for (const [name, [card, run]] of Object.entries(erasing)) {
      const item = this.item(card);
      const before = blocks(item);
      const refused = await run(item).then(
        () => "",
        (error) => `refused, ${error.message.split("\n")[0]}; `,
      );
      await new Promise((resolve) => setTimeout(resolve, 500));
      rows.push(`${name}: ${refused}${before}, then ${blocks(this.item(card))}`);
    }
    return rows.join("\n");
  },
  /** GM */
  async end() {
    this.face();
    await this.fight?.delete();
    await game.scenes.get(this.id("scene"))?.delete();
    for (const name of ["hero", "mate", "gob", "Secret"]) await game.actors.get(this.id(name))?.delete();
    const cards = game.messages.filter(({ system }) => system.unit?.includes?.("wp022")).map(({ id }) => id);
    await ChatMessage.implementation.deleteDocuments(cards);
  },
};
```
