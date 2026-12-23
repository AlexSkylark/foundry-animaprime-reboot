# WP-029 · A cancelled turn is undone

|                 |                                                  |
| --------------- | ------------------------------------------------ |
| **Lead**        | lead-engine                                      |
| **State**       | built, to test                                   |
| **Base commit** | the first commit of the branch                   |
| **Branch**      | `wp/029-undo-turn`, in a working copy of its own |
| **Depends on**  | WP-016, 019, 022 (built), 027 (at work)          |

## Goal

Cancelling a turn leaves no trace of the cards used in it, and nobody gets better dice by it.

## The owner's words

"Precisa reverter os efeitos de qualquer carta usada quando cancela o turno. E se ele usar a mesma ação de novo, não repetir as rolagens, só aplicar o mesmo efeito novamente (pra evitar scumming)." (2026-12-22, Q55)

## Read first

- rules-spec §4, §6 to §9, Q6, Q9, Q22, Q50, Q55 to Q58 · ADR-0004, 0008 · architecture §2, §6 · Results of WP-016, 019, 022, and what WP-027 has built (`.local/wt/027`, read only) · the gate of WP-022, doubt 1: strike dice 6, 9, 12, 15, 18 by cancelling and repeating

## Scope

**In:**

- A record of what was done in the turn in progress, for as long as the turn can be cancelled, kept where a reload or another GM finds it, and small. It ends with the turn.
- Cancelling takes back what the cards of that turn changed, on everybody: pools, wounds, conditions given and taken with their strength and what is left of their time, a unit brought back, goals, a boost armed or spent, uses, rerolls, cards that fired because of them.
- It takes back **changes, not states**: what somebody did meanwhile by hand, or outside the turn's cards, stays. Say what happens where both touched the same thing.
- The cards in the chat stay and say that they are cancelled. Waiting ones wait no more.
- The dice: for that unit and card, until a turn of the unit has ended properly or the round is over, the same faces come again, whatever is chosen or aimed at. A larger pool gets the same faces first and then new ones, which are remembered too; a smaller one the first of them. Rerolls and the dice of scripts and of cards that fire are remembered in the same way.
- All of it in one write with the cancelling, safe to repeat.

**Out:** the GM's undo of a single card (WP-040; say what of this could serve it). Taking up again a turn that has ended ("resume") takes nothing back.

**Files:** `src/net` (`fight.mjs`, a file of its own on demand), `src/data/combat-models.mjs`, `src/rules` for what is pure, own tests and keys. WP-027 is changing `use-action.mjs`, `fight.mjs`, `scripted-action.mjs`: small changes there, in functions of your own. `gm.mjs` has about 700 bytes left.

## Acceptance

- [x] `npm run check` passes in your copy
- [x] For every kind of card, scripted or not, and for random turns of several cards: the state after cancelling equals the one before, except what others changed meanwhile
- [x] Cancel and repeat: the same faces, for each kind of roll, with more and with fewer dice, other targets, another style, after a reload, by another GM
- [x] A reaction of somebody else in the turn, a target gone, a unit knocked out by the turn, a goal completed, a fight in two scenes
- [x] (another way, see the Result) The dice to come reach no player: neither page nor what the server sends to their client. If that cannot be done in v14, say so before building
- [x] The limits of architecture §6
- [x] Steps for Foundry with the expected result

## Plan

1. Where the dice wait: no place in v14 is hidden from a player, so no die is rolled ahead. Only what was already on a card is remembered. Agreed with the orchestrator before building.
2. `src/rules/known-dice.mjs`, pure: which dice come again.
3. `src/net/turn-log.mjs`: read every write of a card just before it goes out, note the difference, take it back. So no kind of card needs code of its own.
4. Two fields in `src/data/combat-models.mjs`; small calls in `use-action.mjs`, `waiting-cards.mjs`, `aftermath.mjs` and `fight.mjs`.
5. After the merge of WP-027, steps 1 and 2: cards that fire, conditions for a time, choices that a knock-out ended. And Q62, Q63, Q65.
6. Tests by kind of card, random turns, mutations, Foundry's client classes in Node; texts and documents.

## Decisions and context

- Readings of the orchestrator, for the owner to correct: a reaction that somebody else used in the cancelled turn is taken back too; the conditions at the start of the turn (doomed, burning and so on) are not, since they happen once per round (Q22); skill checks and the luck roll are no cards and stay.
- You work in a copy of the project of your own (`.local/wt/029`): the whole `npm run check` and builds there, never `npm run link`. Do not commit; the orchestrator commits and merges.
- Foundry and the browser are shared, one team at a time: write the steps into the Result.

## Result

**State: built and tested without Foundry.** Nothing of it has been seen in a running Foundry.

### What was built

- **The log.** `combat.system.log` holds what each card of the turn in progress changed: one entry for its use, one for each reroll and commit, written in the very write of the card. An entry holds differences: "threat +2", "this effect given", "this one taken, whole". It is in every running fight in which the unit is and somebody has the turn, and ends with the turn.
- **Cancelling** goes through the log backwards and writes the result together with the turn order, in one write. The step of the fight changes with it, so a repeat does nothing. Cards in the chat, those that fired included, say "Cancelled".
- **The dice.** `combat.system.dice` holds the faces of each use by unit and card, apart for each target, each reroll, scripts, fired cards, and each kind of die. After cancelling they wait for the same card. The second use of a card in the turn gets the dice of the second use. They go when a turn of that unit ends properly, and with the round.
- **One action in each turn (Q65).** `src/rules/turn-actions.mjs`, asked by `mayActNow`. `combat.system.actions` names each card that took the action of a turn, from when it is paid or opened. A second maneuver, strike, achievement or power is refused, with a text that says what to do; so is a boost when nothing it is for can still be used. Extras, reactions and cards that fire do not count. The action is there again when the turn is cancelled, or when a card ends unrolled with its charge back (Q58). The sheets and the row of basic cards show it: they ask `mayActNow`, and draw anew when the fight changes.
- **Boosts and reactions (Q62, Q63).** An armed boost neither refuses a reaction it is not for nor is used up by it; one that is for reactions goes with it. Whatever ends the turn (its player, a GM, the next round, hiding or removing the unit, the end of the fight) gives back what is still armed, with charge and use, in the same write. A boost that is already on a card that waits is used, and stays with it.
- **A boost and a cancelled turn**: armed in the turn, it is gone and its charge back, whether it was used or not.

**No secret dice.** In v14 the server sends every document and every setting to every client, and only a GM's own browser is private, which a reload on another machine or another GM would not find. So nothing is rolled ahead: a player can find in the data only what a card already said. The dice of a blind card are there too, as they are in the message itself. A larger pool gets its further dice when they are rolled.

**Both touched the same thing:** of a number only the card's part goes, never below 0 or above all wounds. A condition that a card gave goes, also with another strength by now. One that a card ended comes back, unless the unit is under it again. Anything else goes back only if it still is as the card left it.

### How it was verified

- `npm run check` in the copy: passes. 3714 tests in 90 files. New: `tests/net/turn-log.test.mjs`, `tests/net/turn-actions.test.mjs`, `tests/rules/known-dice.test.mjs`, `tests/rules/turn-actions.test.mjs`.
- 60 random turns of up to six cards of all types, with random scripts, cards that fire, limits, conditions for a time and units that fall. After cancelling, all pools, conditions, boosts and uses are as before. The same cards again give the same dice and the same results.
- 91 small changes made to the new code one at a time, against an unchanged control that passes: 81 were caught at once. Six more are caught since by tests added for them; one line did nothing and is gone. The other three change nothing that can be seen: a second write of equal lists, a turn taken up again whose log is empty anyway, and a card that was refused before.
- `wp029.run()` and the rest of the script below ran on the client classes of the installed 14.371 in Node, with an imitated server. The output below is from that run. It does not settle the server, permissions, several clients or the screen.

Merged with main at bfa0957 (WP-022b, 027 step 3, 035b, 037, 038, 042):

| Production build, bytes | Main   | With this | Limit  |
| ----------------------- | ------ | --------- | ------ |
| Every client            | 50,856 | 51,088    | 60,000 |
| `gm.mjs`                | 24,012 | 24,730    | 25,000 |
| What looks after fights | 13,704 | 20,426    | none   |
| Cards that wait         | 6,023  | 12,043    | none   |
| Scripting               | 30,540 | 30,598    | 35,000 |
| The windows of a player | 81,663 | 82,206    | 85,000 |

`recordUse` and `freeAction` are in `turn-log.mjs` now, which only the GM's client loads, with the first card. `gm.mjs` has 270 bytes left.

`turn-log.mjs` is about 5 kB of these and counted under both "fights" and "cards that wait". Stored for a turn: a strike with a condition and a fired card 1.3 kB, five cards 2.6 kB, a card that ends one condition and gives another on 4 units 3.3 kB, so about 10 kB on 12.

### Not verified

- Anything in a running Foundry: that the server refuses a player's writes to `log`, `dice` and `actions`, that an effect comes back with its id, that every page draws the cards and the tracker anew.
- The fight is now written with every card, so the tracker and the row of basic cards look at each of them. What that costs on the screen was not measured.
- Two GMs or a lost connection at the moment of cancelling: the same channel as every step, nothing was tried for this alone.

### For the owner to decide

Built the plainest way.

1. **How long do the dice of somebody else's reaction wait?** Built: until a turn of that unit has ended or the round is over, like all others. Recommended: keep.
2. **A copy of a card is another card**, with dice of its own. A player who may add cards to their sheet could duplicate one after a bad roll. Q61 allows another card anyway. Recommended: keep.
3. **A boost whose card was deleted while armed** still refuses everything, reactions too, for nobody knows any more what it was for. Taking it back in the chat helps. Recommended: keep.
4. **A card from an earlier turn, rolled again or committed in the cancelled one, stays.** Its turn has ended. Recommended: keep.
5. **A turn that has ended and is taken up again has had its action**, also when it is then cancelled: what its card did was not taken back, so another action would be one too many. Recommended: keep. A GM who wants to give one more must do so at the table.
6. **A unit in two fights at once** loses an armed boost, with the charge back, as soon as a turn ends in either. Recommended: keep; it is rare.

### For the next packages

- **WP-027, at the merge** (agreed with its lead).
  - Dice come from `followed.dice(…)` and writes go through `post` or `update`; then whatever a card does is taken back. Joined with step 3: `scriptsOf(item, unit, boost, answers, followed)`. A card used again asks again, for the answers are not remembered, only the dice; a question writes and notes nothing.
  - `turn` in `actions` must be the same key as in `uses`: `turnKey(…)` instead of `acting.id`, in `useIn` of `turn-gate.mjs`, and in `usesWithout` of `boosts.mjs`.
  - `actionsAllowed(turn)` replaces `ACTIONS_ALLOWED` in `turn-gate.mjs`: the place for "one more action in this turn".
  - `system.turn` is not seen by the log, for the turn order goes back by its own rules. What a card adds to its `extra`, `lost` and `more` must be taken back too, and merged into the turn that `cancelTurn` writes.
  - `freeAction(card)` stays with the ending that returns the charge (Q58), not with those of Q57.
  - Fakes of a fight in tests need `log`, `dice` and `actions`, each `[]`.
- **Q66** (the end of a fight cancels every card that waits, WP-027). Nothing here stands in the way. The end of a fight ends the cards of armed boosts itself; if both write "cancelled" on the same card, it is one write. The action of the turn is not freed by it, as with Q57.
- **WP-040** (undo one card). `takeBack` works on entries, and each names its card, so one card of the running turn is a small step from here. For older cards the entries are gone: they would have to be kept, on the card for example, at 0.3 to 3 kB each. Later cards may have built on what is taken back; the rules above for "both touched it" hold for that too.
- **WP-036, 039.** `updateCombat` now comes with every card, with `system.log` and `system.dice` in it. Who only wants turns can look for `system.step`.
- **WP-019.** An enemy's card that takes a boost away now finds one only when it is a reaction in the turn of the boost's owner.
- **Interface.** `play.mjs` asks once more than needed for a reaction the boost is not for (`armedBoostOf` where `armedBoostFor` would do). Harmless.

### Steps for Foundry

Smoke checklist N19 to N25, and N10 and N13, whose results have changed. Paste the script on each page, then as GM `await wp029.setup("<id of a player>")`.

| Step | Where | Expect |
| --- | --- | --- |
| `await wp029.run()` | GM | "yes" throughout, see below; the faces differ |
| `await wp029.more()` | GM | The second line begins with the faces of the first; threat 4 |
| `await wp029.limits()` | GM | As below, word for word: a second action is refused, the boost comes back with the end of the turn |
| `await wp029.begin()`, F5, script again, `await wp029.finish()` | GM; then the same with `finish` on another GM's page, with `sessionStorage.wp029` copied over | `as before true, same dice true` |
| `await wp029.secrets()` | GM and player | No roll on no card; on the player's page a refusal |
| `await wp029.end()` | GM | Everything of the script is gone |

```text
a strike, a condition, a card that fires: changed yes, as before yes, cards cancelled yes, same dice yes
  log 1376 bytes, dice ["WP029 Slash",[[1,2,1]],[[7]]] ["WP029 Thorns",[],[[2]]]
a maneuver: changed yes, as before yes, cards cancelled yes, same dice yes
  log 919 bytes, dice ["WP029 Bow",[2,5,3],[]]
a boost and its strike: changed yes, as before yes, cards cancelled yes, same dice yes
  log 2315 bytes, dice ["WP029 Focus",[],[]] ["WP029 Slash",[[1,2,1]],[[7]]] ["WP029 Thorns",[],[[2]]]
a boost, and a reaction it is not for: changed yes, as before yes, cards cancelled yes, same dice yes
  log 740 bytes, dice ["WP029 Duck",[],[]] ["WP029 Focus",[],[]]
a card with a choice, and somebody's reaction: changed yes, as before yes, cards cancelled yes, same dice yes
  log 1891 bytes, dice ["WP029 Feint",[[2,3,1,2]],[]] ["WP029 Parry",[],[[4,1]]] ["WP029 Thorns",[],[[3]]]
somebody knocked out, in another scene: changed yes, as before yes, cards cancelled yes, same dice yes
  log 435 bytes, dice ["WP029 Storm",[],[]]
a card that waits for its choice: changed yes, as before yes, cards cancelled yes, same dice yes
  log 387 bytes, dice ["WP029 Feint",[],[]]
one strike die: ["WP029 Slash",[[1,2,1]],[[7]]] ["WP029 Thorns",[],[[2]]]
three of them:  ["WP029 Slash",[[1,2,1,1,4]],[[7]]] ["WP029 Thorns",[],[[2]]]
threat after 4 by hand and cancelling: 4
at first: armed 0, charge 9
Focus goes, Bow refused, Duck goes; armed 1, charge 7
turn ended: armed 0, charge 9, uses 0
Slash goes, Storm refused, Bow refused, Focus refused, Duck goes
cancelled: Bow goes, Slash refused
as before true, same dice true
remembered rolls 4, on no card 0; by hand: GM
```

<details><summary>The script</summary>

```js
globalThis.wp029 = {
  id: (name) => `wp029${name}`.padEnd(16, "0"),
  /** GM. `owner` is the id of the player who owns the hero. Ids are fixed, so every page finds what is made here. */
  async setup(owner) {
    const { id } = this;
    const img = "icons/svg/sword.svg";
    const n = (number) => ({ type: "number", number });
    const condition = (who, change, name, more = {}) => ({
      ...{ type: "changeCondition", who, change, condition: name, ...more },
    });
    const pool = (who, change, name, amount) => ({ type: "changePool", who, change, pool: name, amount: n(amount) });
    const each = (...blocks) => ({ type: "forEachTarget", blocks });
    const dice = (count, sides) => ({ type: "rollDice", dice: n(count), sides: n(sides) });
    const card = (name, type, slots = {}, more = {}) => ({
      ...{ _id: id(name), name: `WP029 ${name}`, type, img },
      system: { cost: 0, script: { version: 1, requirements: [], before: [], after: [], ...slots }, ...more },
    });
    const strike = { roll: "2d", sdl: 3, targets: 2, damage: "physical" };
    const hexed = condition("target", "add", "hexed", { strength: n(5), lasts: "turns", length: n(2) });
    const items = [
      card("Slash", "strike", { after: [dice(1, 8), each(hexed), condition("self", "remove", "supported")] }, strike),
      card("Feint", "strike", { before: [pool("self", "add", "edge", 1)] }, { ...strike, cost: 1 }),
      card("Focus", "boost", {}, { cost: 2, actionTypes: ["strike"], useLimit: { times: 1, per: "round" } }),
      card("Storm", "power", { after: [each(pool("target", "add", "wounds", 3)), pool("self", "add", "guard", 2)] }),
      card("Bow", "maneuver", {}, { roll: "2d" }),
      card("Duck", "reaction", { after: [pool("self", "add", "guard", 1)] }),
    ];
    const parry = card("Parry", "reaction", { after: [dice(2, 6), pool("self", "add", "guard", 1)] }, { cost: 1 });
    const fires = { fires: "struck", useLimit: { times: 1, per: "turn" } };
    const thorns = card("Thorns", "reaction", { after: [dice(1, 6), each(pool("target", "add", "wounds", 1))] }, fires);
    const system = { defense: 3, strikeDice: 6, chargeDice: 9, guardDice: 0, health: { value: 0, max: 3 } };
    const actor = (name, type, more, disposition) => ({
      ...{ _id: id(name), name: `WP029 ${name}`, type, img, system },
      ...{ prototypeToken: { actorLink: type === "character", disposition }, ...more },
    });
    const ownership = { default: 0, [owner]: 3 };
    await Actor.implementation.createDocuments(
      [
        actor("hero", "character", { ownership, items }, 1),
        actor("mate", "character", { items: [parry] }, 1),
        actor("gob", "adversity", { items: [thorns] }, -1),
      ],
      { keepId: true },
    );
    const token = (name, of, x, disposition) => ({
      ...{ _id: id(name), name, actorId: id(of), actorLink: disposition > 0, disposition, x: 100 * x, y: 100 },
      texture: { src: img },
    });
    const here = [token("H1", "hero", 1, 1), token("M1", "mate", 2, 1), token("A1", "gob", 3, -1)];
    const there = [token("A2", "gob", 1, -1)];
    const scene = (name, tokens, active) => ({ _id: id(name), name: `WP029 ${name}`, active, tokens });
    await Scene.implementation.createDocuments([scene("here", here, true), scene("there", there, false)], {
      ...{ keepId: true, keepEmbeddedIds: true },
    });
    await Combat.implementation.create({ _id: id("combat"), active: false }, { keepId: true });
    const combatants = [...here, ...there].map(({ _id: tokenId, actorId }) => ({
      ...{ _id: tokenId, tokenId, actorId, sceneId: id(tokenId === id("A2") ? "there" : "here") },
    }));
    await this.fight.createEmbeddedDocuments("Combatant", combatants, { keepId: true });
    await this.fight.startCombat();
    const hero = this.token("H1").actor;
    await hero.update({ "system.strikeDice": 6 });
    await hero.toggleStatusEffect("supported", { active: true });
    return this.take();
  },
  get fight() {
    return game.combats.get(this.id("combat"));
  },
  token(name) {
    return game.scenes.get(this.id(name === "A2" ? "there" : "here")).tokens.get(this.id(name));
  },
  ask: (name, data) => Combat.implementation.ask(name, data),
  async take(name = "H1") {
    await this.ask("takeTurn", { combatant: this.fight.combatants.get(this.id(name)).uuid });
    return this.fight.actingUnit?.token.name;
  },
  /** `endTurn`, `cancelTurn` or `nextRound`. */
  move(name) {
    const { uuid: combat, system } = this.fight;
    return this.ask(name, { combat, step: system.step });
  },
  cancel() {
    return this.move("cancelTurn");
  },
  /** All a card may change, as text. */
  snap() {
    const units = ["H1", "M1", "A1", "A2"].map((name) => {
      const { system, effects } = this.token(name).actor;
      const { health, counter, strikeDice, chargeDice, threatDice, guardDice, edgeDice } = system.toObject();
      const held = effects.map(({ id, name: called, statuses, flags }) => [id, called, [...statuses], flags]);
      return [name, health.value, counter, strikeDice, chargeDice, threatDice, guardDice, edgeDice, held.sort()];
    });
    const { boosts, uses, actions } = this.fight.system.toObject();
    return JSON.stringify([units, boosts, uses, actions]);
  },
  /** What is on record since the last step of the fight. The script was fitted to WP-029b, which stores the whole round. */
  get log() {
    const entries = Object.values(this.fight.system.timeline);
    return entries.slice(entries.findLastIndex(({ mark }) => mark) + 1);
  },
  /** The dice on the cards of the turn in progress: name, own, of the script. */
  faces() {
    const steps = this.log.flatMap((entry) => JSON.parse(entry.steps));
    const cards = new Set(steps.flatMap((one) => one.cards ?? []));
    const rolls = game.messages.contents
      .filter(({ id }) => cards.has(id))
      .map(({ name, system }) => {
        const { faces, targets = [], scriptDice = [] } = system.toObject();
        const own = faces ?? targets.map((one) => one.faces).filter(Boolean);
        return JSON.stringify([system.name ?? name, own, scriptDice.map((one) => one.faces)]);
      });
    return rolls.sort().join(" ");
  },
  async use(name, targets = [], by = "H1", choice = { strikeDice: 1 }) {
    const token = this.token(by);
    const answer = await game["animaprime-reboot"].useItem(
      token.actor.items.find((item) => item.name.endsWith(name)),
      {
        ...{ token, targets: targets.map((target) => this.token(target)) },
        choices: { targets: targets.map(() => choice), ...(name === "Bow" && { style: "regular" }) },
      },
    );
    if (answer?.state === "pending" && name !== "Focus")
      await this.ask("commitCard", { message: answer.message, rerolls: 0 });
    return answer;
  },
  rows: {
    "a strike, a condition, a card that fires": (wp) => wp.use("Slash", ["A1"]),
    "a maneuver": (wp) => wp.use("Bow", ["H1"]),
    "a boost and its strike": async (wp) => (await wp.use("Focus"), wp.use("Slash", ["A1"])),
    "a boost, and a reaction it is not for": async (wp) => (await wp.use("Focus"), wp.use("Duck")),
    "a card with a choice, and somebody's reaction": async (wp) => {
      await wp.use("Feint", ["A1"]);
      await wp.use("Parry", [], "M1");
    },
    "somebody knocked out, in another scene": (wp) => wp.use("Storm", ["A2"]),
    "a card that waits for its choice": (wp) =>
      wp.ask("useAction", {
        ...{ open: true, unit: wp.token("H1").uuid, item: wp.token("H1").actor.items.get(wp.id("Feint")).uuid },
        targets: [{ unit: wp.token("A1").uuid }],
      }),
  },
  wait: () => new Promise((resolve) => setTimeout(resolve, 300)),
  /** GM, from a fresh setup. Each row: used, cancelled, used again, cancelled. */
  async run() {
    const told = [];
    const is = (yes) => (yes ? "yes" : "NO");
    for (const [name, play] of Object.entries(this.rows)) {
      const [before, rounds] = [this.snap(), []];
      for (let i = 0; i < 2; i += 1) {
        await play(this);
        await this.wait();
        const { log } = this;
        const round = { changed: this.snap() !== before, dice: this.faces(), size: JSON.stringify(log).length };
        await this.cancel();
        await this.wait();
        round.isBack = this.snap() === before;
        round.isTold = log.every(({ card }) => game.messages.get(card).system.state === "cancelled");
        rounds.push(round);
        await this.take();
      }
      const [one, two] = rounds;
      told.push(
        `${name}: changed ${is(one.changed)}, as before ${is(one.isBack && two.isBack)}, ` +
          `cards cancelled ${is(one.isTold && two.isTold)}, same dice ${is(one.dice === two.dice)}\n` +
          `  log ${one.size} bytes, dice ${one.dice}`,
      );
    }
    return told.join("\n");
  },
  /** GM: a larger pool, and what somebody changes by hand meanwhile. */
  async more() {
    await this.use("Slash", ["A1"]);
    const few = this.faces();
    const { actor } = this.token("A1");
    await actor.update({ "system.threatDice": actor.system.threatDice + 4 });
    await this.cancel();
    const byHand = actor.system.threatDice;
    await actor.update({ "system.threatDice": 0 });
    await this.take();
    await this.use("Slash", ["A1"], "H1", { strikeDice: 3 });
    const many = this.faces();
    await this.cancel();
    await this.take();
    return `one strike die: ${few}\nthree of them:  ${many}\nthreat after 4 by hand and cancelling: ${byHand}`;
  },
  /** GM: one action in a turn, and a boost that ends with it. */
  async limits() {
    const { system } = this.token("H1").actor;
    const state = () => `armed ${this.fight.system.boosts.length}, charge ${this.token("H1").actor.system.chargeDice}`;
    const goes = async (...names) => {
      const told = [];
      for (const name of names) told.push(`${name} ${(await this.use(name, ["A1"])) ? "goes" : "refused"}`);
      return told.join(", ");
    };
    const told = [`at first: armed 0, charge ${system.chargeDice}`];
    told.push(`${await goes("Focus", "Bow", "Duck")}; ${state()}`);
    await this.move("endTurn");
    await this.wait();
    told.push(`turn ended: ${state()}, uses ${this.fight.system.uses.length}`);
    await this.move("nextRound");
    await this.take();
    told.push(await goes("Slash", "Storm", "Bow", "Focus", "Duck"));
    await this.cancel();
    await this.take();
    told.push(`cancelled: ${await goes("Bow", "Slash")}`);
    await this.cancel();
    await this.take();
    return told.join("\n");
  },
  /** GM: `begin`, then F5, then `finish`. */
  async begin() {
    const before = this.snap();
    await this.use("Slash", ["A1"]);
    sessionStorage.setItem("wp029", JSON.stringify([before, this.faces()]));
  },
  async finish() {
    const [before, dice] = JSON.parse(sessionStorage.getItem("wp029"));
    await this.cancel();
    await this.wait();
    const isBack = this.snap() === before;
    await this.take();
    await this.use("Slash", ["A1"]);
    return `as before ${isBack}, same dice ${this.faces() === dice}`;
  },
  /** Any page: rolls the fight remembers that are on no card in the chat. On a player's page also: writing them by hand. */
  async secrets() {
    const shown = JSON.stringify(game.messages.contents.map((message) => message.toObject()));
    const known = Object.values(this.fight.system.rolls).flatMap(({ rolls }) => Object.values(JSON.parse(rolls)));
    const hidden = known.filter(({ faces }) => !shown.includes(JSON.stringify(faces).slice(1, -1)));
    let told = "was allowed";
    try {
      if (!game.user.isGM) await this.fight.update({ "system.timeline.1.steps": "[]" });
    } catch (error) {
      told = error.message.split("\n")[0];
    }
    return `remembered rolls ${known.length}, on no card ${hidden.length}; by hand: ${game.user.isGM ? "GM" : told}`;
  },
  /** GM */
  async end() {
    await this.fight?.delete();
    for (const name of ["here", "there"]) await game.scenes.get(this.id(name))?.delete();
    for (const name of ["hero", "mate", "gob"]) await game.actors.get(this.id(name))?.delete();
    const cards = game.messages.filter(({ system }) => system.unit?.includes?.("wp029")).map(({ id }) => id);
    await ChatMessage.implementation.deleteDocuments(cards);
  },
};
```

</details>
