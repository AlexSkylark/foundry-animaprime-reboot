# WP-019 · Boosts in the pipeline

|                 |                                                   |
| --------------- | ------------------------------------------------- |
| **Lead**        | lead-engine                                       |
| **State**       | built, not seen in Foundry                        |
| **Base commit** | the first commit of the branch                    |
| **Branch**      | `wp/019-boosts`, in a working copy of its own     |
| **Depends on**  | WP-014, 016, 022 (built) · **Blocks** merging 027 |

## Goal

A boost that was paid does something: it is armed, adds itself to the unit's next action, and is given back when the turn is cancelled.

## Read first

- rules-spec §4, §6, §7, Q6, Q9, Q31, Q37 · ADR-0004, 0005, 0008 · architecture §2 and §6 · Results of WP-014, 016, 022 ("For the next packages") · WP-024 decision 21 (`disarmed`) · WP-025 F3 · `src/net/use-action.mjs` (`armedBoost`, `scriptsOf`), `scripted-action.mjs`, `ledger.mjs`, `fight.mjs` (`cancelTurn`), `src/gm.mjs`
- The legacy boost, for what the action types of a boost allow: `reference/legacy-v11/` (read only)

## Scope

**In:**

- Arm: a boost used is paid and stays with that unit (`unit.id`), not with the actor or whoever strikes next (F3). It is kept where a reload and a change of GM do not lose it.
- Restrict: while armed, only actions of its `actionTypes` may be used; the refusal names the boost.
- Combine: its script runs before the action's own; the sums of Q31. A boost with a _before_ makes the boosted card one that must be opened, so `useItem` asks with `open` for it too.
- End: when the unit's next action resolves. Only that unit's action ends it.
- Cancel the turn or retract the boost: disarmed, and its charge refunded (Q6), once only. A way to retract, for whom the rules allow, with a plain button until WP-037, 038.
- `disarmed` in the ledger is written by the block that exists for it.
- The conditions of §6 that touch an action (supported, shielded, hexed): check that each row has a test through the whole pipeline, and add what is missing. What already works is not rebuilt.

**Out:** triggers, durations, choices (WP-027), looks (WP-037, 038), the hotbar.

**Files:** `src/net`, `src/data` where the armed boost is stored, own tests, own keys in `lang/`. **`gm.mjs` has 143 bytes left**: new code goes into `scripted-action.mjs` or a file of its own that is loaded on demand.

## Acceptance

- [x] `npm run check` passes in your copy
- [x] A test for each step of the life of a boost: armed, refused action, combined, ended, cancelled, retracted, disarmed by an enemy
- [x] Two units with a boost at once; two tokens of one linked actor; a reaction of somebody else in between; the unit wounded, knocked out or removed while armed; the fight ends
- [x] No double refund: the same request twice, or cancel after retract
- [x] Power Strike does what its text says
- [x] A player cannot arm, keep or refund a boost by a hand-made request
- [x] The limits of architecture §6
- [x] Steps for Foundry with the expected result

## Decisions and context

- To ask, with a recommendation: is the charge of a boost lost to an enemy refunded? What does a boost do on a maneuver or a power?
- You work in a copy of the project of your own (`.local/wt/019`, branch `wp/019-boosts`): run the whole `npm run check` and builds there, never `npm run link`. Do not commit; the orchestrator commits and merges.
- Foundry and the browser are shared, one team at a time. Build and test without them, write the steps for Foundry into the Result, and say when you are ready to look.
- A rule that is not settled: build the plainest way, pin it with a test, and list it in the Result with a recommendation. Only the owner decides rules.

## Plan

1. **Where it is kept.** `combat.system.boosts`, written by the GM's client only; the card of the boost waits in the state `pending`. No new state is stored.
2. **Gate.** `turn-gate.mjs` refuses on both clients what the armed boost is not for, and a second boost.
3. **Action.** `boosts.mjs`, loaded on demand: what a boost adds, and what is written when it is armed, used or lost.
4. **Without an action.** Cancelled turn, end of the fight, and a query `retractBoost`; a plain button on the card.
5. **Tests** through the whole channel, conditions of §6 included; mutations; the same steps on Foundry's client classes in Node.

The lead did all of it, without workers: the parts share the same few files.

## Result

**State: built and tested without Foundry.** Nothing of it has been seen in a running Foundry.

### What was built

- **Arm.** A boost is paid and written down with every running fight of its unit: `combat.system.boosts`, `{ id, unit, item, charge, round }`. `id` is that of the request and of its card. Players cannot write there; a reload or another GM changes nothing.
- **Restrict.** `mayActNow` refuses what the boost is not for and names the boost, before a dialog and again on the GM's client.
- **Combine.** `src/net/boosts.mjs` puts the boost's script first in `parts`. `useItem` asks with `open` for every card while a boost is armed. The action's card names the boost, so its `after` still runs at the commit, after a reload too.
- **End.** With the write that rolls or opens the unit's next action. Nobody else's action touches it.
- **Give back.** Cancelling the turn, or `retractBoost`: a query, a public function `game["animaprime-reboot"].retractBoost(actor, { token })` and a plain button on the card. Entry, card and refund are one write, so there is one refund.
- **`disarmed`** in the ledger is now written: the boost of a target goes in the write of the card that took it.
- **Conditions of §6.** Every row has a test through the whole channel, with its own strength and with strength 3 (`tests/net/conditions-in-actions.test.mjs`). None was wrong; nothing was rebuilt.
- **Moved, to stay within the limit of `gm.mjs`:** skill checks and the luck roll, to `checks.mjs` and `check-logic.mjs`, served by `gm-actors.mjs`. What they do is unchanged.
- **Outside the engine's files:** `play.mjs`, `playing.mjs`, `chat-cards.mjs` and `chat-card-context.mjs` got the least they need: `open`, the button and the word "armed".

### How it was verified

- `npm run check` in the copy: passes. 59 test files, 2573 tests, 641 language keys × 2. New: `tests/net/boosts.test.mjs` (64) and `conditions-in-actions.test.mjs` (18), both over a shared made-up world, `tests/net/play-world.mjs`.
- 61 mutations of the new code, with a green control before and after. The first run left 12 alive. One showed a condition that did nothing, now removed; tests were added for the rest, among them one that a retracted boost leaves the boosts of others alone. In the second run 3 were left: one is caught since by a sharper test, checked by hand; two change nothing that can happen (the entry and its card always end together; a unit has one boost, so its id and its unit say the same).
- `wp019.run()` below ran on the client classes and the database code of the installed 14.371 in Node, with an imitated server. The output below is from that run. It does not settle the server, permissions, several clients or the screen.

| Production build, bytes         | Before          | After           | Limit           |
| ------------------------------- | --------------- | --------------- | --------------- |
| Every client                    | 53,142          | 53,393          | 60,000          |
| `gm.mjs`                        | 24,857          | 23,924          | 25,000          |
| `gm-fights.mjs`                 | 8,331           | 11,288          | none            |
| `gm-actors.mjs`                 | 5,558           | 7,203           | none            |
| Scripting                       | 24,373          | 27,454          | 30,000          |
| Player's windows, code / styles | 35,506 / 11,589 | 35,917 / 11,589 | 60,000 / 25,000 |

### Not verified

- Anything in a running Foundry: that the server refuses a player's writes to `system.boosts` and to the card, that all pages draw the card anew, and the button itself. No test clicks it.
- Two GMs or a lost connection at the moment of arming. It uses the same channel as every action, and nothing was tried for boosts alone.

### For the owner to decide

_Changed since by the owner, built with WP-029. Of 4: a reaction that the boost is not for is allowed and leaves it armed (Q62, Q63). Of 5: cancelling a turn takes back all its cards, so a boost that was used comes back too, with its charge (Q55). Of 6 and of line 15 below: a boost is armed until the end of its turn at most, then it is taken back and its charge returns (Q62). And a unit has one action in its turn (Q65), so in the script below everything from line 7 on, its second strike, goes another way now: `wp029.run()` and `wp029.limits()` take its place._

Built the plainest way, each pinned by a test.

1. **An enemy's card takes the boost away: is the charge refunded?** Built: no. Recommended: keep. That is what such a card is for, and D6 in `card-effects.md` is priced that way.
2. **A boost on a maneuver, a power or a reaction?** Built: on a maneuver its bonus dice count once, whatever it is aimed at. Without a roll all of the boost happens at once, except the dice. Recommended: keep. Which cards a boost is for is the GM's choice, on the boost.
3. **A second boost while one is armed?** Built: refused. The old system replaced the first without a word, and its charge was lost. Recommended: keep.
4. **Does the unit's own reaction or extra use the boost up?** Built: yes, and it is refused if the boost is not for it. The rule says "next action". Recommended: keep, but ask the table: a player who arms Power Strike cannot react until the strike or a retraction.
5. **The turn is cancelled after the boost was used.** Built: nothing comes back, as with every action that was rolled. Recommended: keep.
6. **The turn ended with the boost still armed.** Built: it stays for the next turn, and cancelling a later turn of that unit gives it back too. Resuming the turn that ended last leaves it armed. Recommended: keep.
7. **Does a wound take an armed boost?** Built: no, because it is not in the list of Q37. Recommended: keep.
8. **When may it be taken back?** Built: at any time until it is used, in somebody else's turn too, also by who is knocked out. Its limited use comes back as well. Recommended: keep.
9. **The end of the fight:** the boost ends without a refund, since the pools are emptied anyway. Only a unit that goes on in another running fight keeps it or gets the charge back. Recommended: keep.
10. _Supercharge Engine_ promised 2 bonus dice without a script. Fixed by the orchestrator at the merge: it has the block of _Power Strike_.

Not a decision, but good to know: a boost whose card is deleted from the sheet while armed blocks the unit until it is taken back, and the refusal says so. If a fight is deleted other than by ending it, its boosts are lost and the button only closes their card.

### For the next packages

- **WP-027.** `gm.mjs` has 1,076 bytes free and scripting 2,546. `gatherScripts` is where the parts of an action come together, and `partsOf` in `boosts.mjs` makes them; `post` takes `alongside` as a function of the result. `update` writes `boostsAfter(result)`: only one such answer may be in a write, for it sets the list as a whole. A condition that lasts must not look at `boosts[].round`; it is there for use limits only. Test fakes of a fight need `boosts: []`, or `mayActNow` throws. `checkSkill` and `rollLuck` are now in `checks.mjs`.
- **WP-036, 039.** `armedBoostOf(unit)` answers on every client. `mayActNow` already greys out cards on the hotbar with the reason.
- **WP-037, 038.** The button is `data-card-action="retract"`, drawn by `card.hbs` as the others. A boost that waits has `stateId` `pending` and the text `Card.State.armed`. `cancelled` covers taken back, turn cancelled, lost to an enemy and end of the fight: the card does not say which. The dialog of an action does not name the armed boost yet; the card of the action does (`boost`).
- **WP-042.** A boost's requirements are asked when it is armed, not again with the action.

### Steps for Foundry

1. Paste the script into the console of every page: a GM, a second page of the same GM, the player. It makes a scene, three actors and a fight of its own; the scene "WP019" becomes the active one.
2. **N10.** GM: `await wp019.setup(game.users.getName("<player>").id)`, `wp019.face(3)`, `console.log(await wp019.run())`. Expect the output below; compare `wp019.all()` on every page before `end`.
3. GM: `await wp019.end()`, `setup` again, `face(3)`.
4. **N11 to N13** from the checklist, by hand from the sheet of "WP019 hero" as the player. `wp019.all()` shows charge, armed boosts and the states of their cards on any page.
5. **N14.** Player, with Power Strike armed: `console.log(await wp019.rights())`. Expect an error in each line, or for "a card of one's own" a refusal on the screen; `armed 1` and `charge of the boost 2` throughout, and the charge unchanged. "a card of one's own" leaves one more card in the chat, still `pending`: harmless, and refused.
6. GM: `await wp019.end()`. On no page an error of ours.

A boost's card is listed for each boost, in the order they were armed.

```text
setup: H1
at first
  charge 9, strike 6, guard 0 | armed 0, uses 0 | no card
1 Power Strike: pending
  charge 7, strike 6, guard 0 | armed 1, uses 0 | pending
2 a reaction of M1: committed
  charge 7, strike 6, guard 0 | armed 1, uses 0 | pending
3 a maneuver: -
  charge 7, strike 6, guard 0 | armed 1, uses 0 | pending
  Power Strike is armed, and this unit's next action must be one that it is for. Use one, or take the boost back.
4 a second boost: -
  charge 7, strike 6, guard 0 | armed 1, uses 0 | pending
  Power Strike is armed already. A unit has one boost at a time: use it, or take it back first.
5 the strike: committed
  charge 7, strike 5, guard 0 | armed 0, uses 0 | committed
  on the card: Power Strike, 2 bonus dice
6 its commit: -
  charge 7, strike 5, guard 0 | armed 0, uses 0 | committed
7 the next strike: committed
  charge 7, strike 4, guard 0 | armed 0, uses 0 | committed
  on the card: no boost, undefined bonus dice
8 its commit: -
  charge 7, strike 4, guard 0 | armed 0, uses 0 | committed
9 Twice: pending
  charge 6, strike 4, guard 0 | armed 1, uses 1 | committed, pending
10 taken back: -
  charge 7, strike 4, guard 0 | armed 0, uses 0 | committed, cancelled
11 and again: -
  charge 7, strike 4, guard 0 | armed 0, uses 0 | committed, cancelled
12 Twice, used with Calm: committed
  charge 6, strike 4, guard 2 | armed 0, uses 1 | committed, cancelled, committed
13 Power Strike: pending
  charge 4, strike 4, guard 2 | armed 1, uses 1 | committed, cancelled, committed, pending
14 the turn is cancelled: -
  charge 6, strike 4, guard 2 | armed 0, uses 0 | committed, cancelled, committed, cancelled
15 armed, the turn ends, A1 roars at H1: committed
  charge 4, strike 4, guard 2 | armed 0, uses 0 | committed, cancelled, committed, cancelled, cancelled
  before it ends: charge 2, strike 4, guard 2 | armed 1, uses 0 | committed, cancelled, committed, cancelled, cancelled, pending
16 armed again, the fight ends: -
  charge 0, strike 0, guard 0 | armed 0, uses 0 | committed, cancelled, committed, cancelled, cancelled, cancelled
left 0 0 0 0
```

```js
globalThis.wp019 = {
  id: (name) => `wp019${name}`.padEnd(16, "0"),
  /** GM. `owner` is the id of the player who owns the hero. Ids are fixed, so every page finds what is made here. */
  async setup(owner) {
    const { id } = this;
    const img = "icons/svg/sword.svg";
    const card = (name, type, slots = {}, more = {}) => ({
      ...{ _id: id(name), name: `WP019 ${name}`, type, img },
      system: { cost: 0, script: { version: 1, requirements: [], before: [], after: [], ...slots }, ...more },
    });
    const guard = {
      type: "changePool",
      who: "self",
      change: "add",
      amount: { type: "number", number: 1 },
      pool: "guard",
    };
    const disarm = { type: "forEachTarget", blocks: [{ type: "disarmBoost", who: "target" }] };
    const shipped = await game.packs.get("animaprime-reboot.basic-actions").getDocuments();
    const { _id, ...powerStrike } = shipped.find(({ type }) => type === "boost").toObject();
    const strike = { roll: "2d", sdl: 3, targets: 2, damage: "physical" };
    const items = [
      powerStrike,
      card("Twice", "boost", { before: [guard], after: [guard] }, { cost: 1, useLimit: { times: 1, per: "fight" } }),
      card("Slash", "strike", {}, strike),
      card("Calm", "power"),
      card("Bow", "maneuver", {}, { roll: "2d" }),
    ];
    const system = { defense: 9, strikeDice: 6, chargeDice: 9, guardDice: 0, health: { value: 0, max: 3 } };
    const actor = (name, type, more, disposition) => ({
      ...{ _id: id(name), name: `WP019 ${name}`, type, img, system },
      ...{ prototypeToken: { actorLink: type === "character", disposition }, ...more },
    });
    const ownership = { default: 0, [owner]: 3 };
    const reaction = [card("Parry", "reaction"), card("Roar", "power", { after: [disarm] })];
    await Actor.implementation.createDocuments(
      [
        actor("hero", "character", { ownership, items }, 1),
        actor("mate", "character", { items: reaction }, 1),
        actor("gob", "adversity", { items: reaction }, -1),
      ],
      { keepId: true },
    );
    const token = (name, of, x, disposition) => ({
      ...{ _id: id(name), name, actorId: id(of), actorLink: disposition > 0, disposition, x: 100 * x, y: 100 },
      texture: { src: img },
    });
    const tokens = [token("H1", "hero", 1, 1), token("M1", "mate", 2, 1), token("A1", "gob", 3, -1)];
    await Scene.implementation.createDocuments([{ _id: id("scene"), name: "WP019", active: true, tokens }], {
      ...{ keepId: true, keepEmbeddedIds: true },
    });
    await Combat.implementation.create({ _id: id("combat"), active: true }, { keepId: true });
    const combatants = tokens.map(({ _id: tokenId, actorId }) => ({
      _id: tokenId,
      tokenId,
      sceneId: id("scene"),
      actorId,
    }));
    await this.fight.createEmbeddedDocuments("Combatant", combatants, { keepId: true });
    await this.fight.startCombat();
    await this.token("H1").actor.update({ "system.strikeDice": 6 });
    return this.take("H1");
  },
  get fight() {
    return game.combats.get(this.id("combat"));
  },
  token(name) {
    return game.scenes.get(this.id("scene")).tokens.get(this.id(name));
  },
  async take(name) {
    await Combat.implementation.ask("takeTurn", { combatant: this.fight.combatants.get(this.id(name)).uuid });
    return this.fight.actingUnit?.token.name;
  },
  /** On the GM's page: every d6 shows this; without a number, chance again. */
  face(value) {
    this.chance ??= CONFIG.Dice.randomUniform;
    CONFIG.Dice.randomUniform = value ? () => 1 - (value - 0.5) / 6 : this.chance;
  },
  /** The hero's charge, strike and guard dice; its fight's armed boosts and uses; the state of each boost's card. */
  all() {
    const { chargeDice, strikeDice, guardDice } = this.token("H1").actor.system;
    const { boosts = [], uses = [] } = this.fight?.system ?? {};
    const cards = game.messages.contents.filter(({ system }) => system.actionType === "boost");
    const states = cards.map(({ system }) => system.state).join(", ");
    return `charge ${chargeDice}, strike ${strikeDice}, guard ${guardDice} | armed ${boosts.length}, uses ${uses.length} | ${states || "no card"}`;
  },
  last() {
    return game.messages.contents.findLast(({ type }) => type !== "base");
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
    let answer;
    try {
      answer = await run();
      await new Promise((resolve) => setTimeout(resolve, 300));
    } catch (error) {
      said.push(`ERROR ${error.message}`);
    } finally {
      Object.assign(ui.notifications, { warn, info });
    }
    return [`${name}: ${answer?.state ?? "-"}`, this.all(), ...said].join("\n  ");
  },
  /** Without a dialog. By the end of the card's name, "Twice" or "Power Strike". */
  use(name, targets = [], by = "H1") {
    const token = this.token(by);
    return game["animaprime-reboot"].useItem(
      token.actor.items.find((item) => item.name.endsWith(name)),
      {
        ...{ token, targets: targets.map((target) => this.token(target)) },
        choices: { targets: targets.map(() => ({ strikeDice: 1 })), ...(name === "Bow" && { style: "regular" }) },
      },
    );
  },
  retract(boost) {
    return Combat.implementation.ask("retractBoost", { boost });
  },
  bonus() {
    const { system } = this.last();
    return `  on the card: ${system.boost?.name ?? "no boost"}, ${system.targets[0].pool.bonus} bonus dice`;
  },
  /** GM, from a fresh setup, after `wp019.face(3)`. The table of the package. */
  async run() {
    const rows = [`at first\n  ${this.all()}`];
    const step = async (...args) => rows.push(await this.step(...args));
    const commit = () => {
      const { uuid, system } = this.last();
      return system.state === "pending" && Combat.implementation.ask("commitCard", { message: uuid, rerolls: 0 });
    };
    await step("1 Power Strike", () => this.use("Power Strike"));
    await step("2 a reaction of M1", () => this.use("Parry", [], "M1"));
    await step("3 a maneuver", () => this.use("Bow", ["H1"]));
    await step("4 a second boost", () => this.use("Twice"));
    await step("5 the strike", () => this.use("Slash", ["A1"]));
    rows.push(this.bonus());
    await step("6 its commit", commit);
    await step("7 the next strike", () => this.use("Slash", ["A1"]));
    rows.push(this.bonus());
    await step("8 its commit", commit);
    await step("9 Twice", () => this.use("Twice"));
    const { id } = this.last();
    await step("10 taken back", () => this.retract(id));
    await step("11 and again", () => this.retract(id));
    await step("12 Twice, used with Calm", async () => (await this.use("Twice"), this.use("Calm")));
    await step("13 Power Strike", () => this.use("Power Strike"));
    await step("14 the turn is cancelled", () => this.fight.previousTurn());
    await step("15 armed, the turn ends, A1 roars at H1", async () => {
      await this.take("H1");
      await this.use("Power Strike");
      await this.fight.nextTurn();
      await this.take("A1");
      return this.use("Roar", ["H1"], "A1");
    });
    await step("16 armed again, the fight ends", async () => {
      await this.fight.nextRound();
      await this.take("H1");
      await this.use("Power Strike");
      rows.push(`  before it ends: ${this.all()}`);
      const { uuid: combat, system } = this.fight;
      return Combat.implementation.ask("endFight", { combat, step: system.step });
    });
    return rows.join("\n");
  },
  /** Player, while the hero has a boost armed. Expected: a refusal behind each, or no change. */
  async rights() {
    const { fight } = this;
    const [armed] = fight.system.boosts;
    const boost = { ...armed, id: foundry.utils.randomID() };
    const card = game.messages.get(armed.id);
    const ways = {
      "arm by hand": () => fight.update({ "system.boosts": [armed, boost] }),
      "more charge": () => fight.update({ "system.boosts": [{ ...armed, charge: 99 }] }),
      "the card by hand": () => card.update({ "system.charge": 99 }),
      "a card of one's own": async () => {
        const { _id, ...data } = card.toObject();
        const mine = await ChatMessage.implementation.create(data);
        return this.retract(mine.id);
      },
    };
    const rows = [];
    for (const [name, run] of Object.entries(ways)) {
      let told = "no error";
      try {
        await run();
      } catch (error) {
        told = error.message.split("\n")[0];
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
      rows.push(`${name}: ${told}\n  ${this.all()}; charge of the boost ${this.fight.system.boosts[0]?.charge}`);
    }
    return rows.join("\n");
  },
  /** GM */
  async end() {
    this.face();
    await this.fight?.delete();
    await game.scenes.get(this.id("scene"))?.delete();
    for (const name of ["hero", "mate", "gob"]) await game.actors.get(this.id(name))?.delete();
    const cards = game.messages.filter(({ system }) => system.unit?.includes?.("wp019")).map(({ id }) => id);
    await ChatMessage.implementation.deleteDocuments(cards);
  },
};
```
