# WP-027 · Cards that fire by themselves, last, ask, or change turns

|                 |                                                 |
| --------------- | ----------------------------------------------- |
| **Lead**        | lead-engine                                     |
| **State**       | built, not yet seen in Foundry                  |
| **Base commit** | the first commit of the branch                  |
| **Branch**      | `wp/027-triggers`, in a working copy of its own |
| **Depends on**  | WP-016, 022, 024 (built); merged after WP-019   |

## Goal

The GM can build, with the visual blocks, the cards the effect catalogue marks as _engine_.

## Read first

- `docs/card-effects.md` §3.1 items 5, 11, 12, 13 and every effect they unlock; §3.2 to 3.4; the owner's answers at its end · `docs/gm-guide-abilities.md` · rules-spec §6 to §8 and Q24, Q35, Q47 to Q51 · ADR-0004, 0005, 0008 · architecture §2, §6 · `src/scripting/README.md` · Results of WP-018, 022, 024 · `docs/recommended-cost.md` on triggers, durations and several turns, and WP-028 "For the next packages" · how burning and doomed work today

## Scope

**In:**

- **Triggers** on a card: start of the owner's turn, end of the round, the owner struck, wounded or defeated, an ally wounded or defeated. The card fires after the event, once for it. A chain of cards that set each other off must end, and the GM is told when it was cut.
- **Durations** on conditions: until the end of the round, the end of the bearer's next turn, or for N turns. No duration means what it means today.
- **A choice when the card is used:** one of several branches, an amount, or some of a list. The user of the card chooses. It is part of what the GM's client checks, not something the player's client decides.
- **Turn order:** act again, lose a turn, turns per round.
- The blocks for all that in the registry, with their readers for the recommended cost (a test fails without them), and their texts in both languages. `turns` is passed to the cost.

**Out:** interrupting another player's roll, creating tokens, zones on the map; the editor's looks (WP-042 draws whatever the registry describes: tell what it needs); arming boosts (WP-019, at work now in `use-action.mjs` and `fight.mjs`: keep your changes there small and in functions of your own).

**Files:** `src/scripting`, `src/rules` (turn order, conditions), `src/net`, `src/data`, own tests and keys. **`gm.mjs` has 143 bytes left**: new code is loaded on demand.

## Plan

One step after the other, each complete with tests: triggers, durations, choice, turn order. Report after each, so it can be reviewed.

0. **Room in `gm.mjs`.** Skill check and luck roll go to `src/net/checks.mjs`, a file of its own beside it.
1. **Triggers.** A field `fires` on powers, reactions and extras (GM only) names the event. What a card or a step of the fight did is worked out as before; then, still before anything is written, `src/net/aftermath.mjs` finds out what happened, runs the cards that fire on the numbers as they are now, and adds their changes and chat cards to the same write. So event and answer are written together or not at all, and a repeat finds both. The rules (who fires, when a chain is cut) are pure: `src/rules/triggers.mjs`, `src/net/fired-cards.mjs`. New for scripts: "who set it off" and the wounds of the event.
2. **Durations.** The block that gives a condition says how long; the count is kept with the effect, like the strength, and counted down in the write of the step that ends a turn or round. Not by Foundry's own durations, which follow numbers that players can write.
3. **Choice.** The interpreter stops at a choice as it does for dice and says what may be chosen. The GM's client asks for it in its answer, writes nothing, and checks what comes back against the script as it is then.
4. **Turn order.** `TurnState` learns that a unit may have several turns in a round, that turns are given for this round, and that lost ones are held until they are used up. Turns per round are a number on the unit.

Each step also gets its readers for the recommended cost and its texts.

## Acceptance

- [x] `npm run check` passes in your copy
- [x] The effects unlocked by items 5, 11, 12 and 13 written as scripts in tests, with their results
- [x] Two cards that trigger each other end; a trigger whose unit is gone, knocked out or in no fight does nothing
- [x] A duration survives a reload and a change of GM, and ends exactly once, also when a turn is cancelled or its unit removed
- [x] A choice the card does not offer is refused by the GM's client
- [x] A lost or extra turn leaves the turn order able to go on, also when everybody loses a turn
- [x] Scripts and data stored before this package go on working unchanged
- [x] The limits of architecture §6
- [x] Steps for Foundry with the expected result (written, and run in Node only; nothing was seen in Foundry)

## Decisions and context

- The owner wants nothing withheld for reasons of balance; the guide explains the dangers. Update the guide's sentences that say something is not built yet.
- You work in a copy of the project of your own (`.local/wt/027`, branch `wp/027-triggers`): run the whole `npm run check` and builds there, never `npm run link`. Do not commit; the orchestrator commits and merges.
- Foundry and the browser are shared, one team at a time. Build and test without them, write the steps for Foundry into the Result, and say when you are ready to look.
- A rule that is not settled: build the plainest way, pin it with a test, and list it in the Result with a recommendation. Only the owner decides rules.

## Result

Built in four steps, with tests. **Nothing of it has run in Foundry.** The steps below ran in Node on the real client classes of 14.371 against an imitated server.

### What was built

| Step | For the GM | Where |
| --- | --- | --- |
| Triggers | "What sets this card off" (`fires`) on powers, reactions and extras: seven moments; "who set it off" and the wounds of the event for scripts | `src/rules/triggers.mjs`, `chain.mjs`; `src/net/aftermath.mjs`, `fired-cards.mjs` |
| Durations | A time on the block that gives a condition: rounds, or turns of the bearer | `src/rules/durations.mjs`, `src/net/durations.mjs` |
| Choice | The blocks "Choose from a list" and "Choose a number", the value "the number chosen" | `src/scripting/questions.mjs`, `interpret.mjs`; `src/net/waiting-cards.mjs`, `waiting-logic.mjs` |
| Turn order | A block for extra turns, lost turns and one more action; `turns` on every fighting unit; all of it undone when the turn is cancelled | `src/rules/turn-order.mjs`, `src/net/fight.mjs`, `given-turns.mjs`, `turn-log.mjs` |

All of it has readers for the recommended cost and texts in both languages. `turns` is in the context of `recommendCost`; whoever calls it passes the unit's.

### Checked

- `npm run check` after joining with main at 786ffe7 (with WP-022c, 029 and 042): 94 files, 3,858 tests, 1,191 keys in both languages.
- 26 mutations of the turn order and what writes it, with a green control: 4 survived at first, tests were added, all are caught. After the gate 18 more, of its findings and of what the merge touched: 2 survived, because `toMatchObject` takes `{}` for any object and because a test did not go where it should; both are caught now. Where this package meets WP-029 and 022, 23 more: 2 survived (the side after a cancelled turn, `watchDeltas` first), tests were added, all are caught.
- The effects of items 5, 11, 12 and 13 are scripts in `tests/net/fired-cards.test.mjs`, `choices.test.mjs`, `turns.test.mjs` and `tests/scripting/effects.test.mjs`, with their results. Their recommended costs are in `tests/scripting/cost/cards.mjs`.
- Records stored before were cleaned by the real 14.371 data models in Node: the missing lists become empty, a missing or damaged `turns` becomes 1. This was before `more` was added, which is a list like the others.
- Production build, in bytes: everyone 52,580 and css 38,562; `gm.mjs` 24,672 of 25,000; fights 21,419; cards that wait 12,957; actors 12,173; scripting 31,707 of 35,000; cards that fire 5,740; windows 82,449 of 85,000; back office 53,322; cost 26,964. The measure for scripting changed, see architecture §6.

### Not checked

- Foundry itself: steps N26 to N33 of the smoke checklist. Above all what several pages show, a change of GM, and the order of the cards in the chat.
- What is missing in the interface, see below. The dialog for a choice has been tested against the real handlers of the GM's client, not in a browser.

### What the interface must do

Built meanwhile (WP-037, 042): the dialog for a choice, the field for `fires`, and what a fired card says in the chat. In `src/apps/asking.mjs` one line was changed here, with its test: the answer goes back with the `id` of the question. Still missing:

- **Durations:** show the time left (`lastingOf`).
- **What is odd in a script** though it may be used: `findWarnings(script, card)` of `src/scripting/warnings.mjs`, beside the problems.
- **Turns:** a field for `system.turns`, for the GM only. The tracker decides by `turn.acted.includes(id)` (`combat-tracker.mjs`), which is wrong for who has turns left; it should show turns left, given and lost.

### For the script editor (WP-042)

- Blocks, values and choices with `events` are offered only for some triggers: pass `fires` to `isOffered` and `validateScript`. Changing the trigger can make a script wrong (`wrongTrigger`).
- `lasts` is an optional choice whose `initial` is null: "no time" is the absence of the field. `length` has a `when` and shows only with it.
- `choose` has `branches` with a `name`, a text, where `if` has a `test`; `least` and `most`.
- `chooseNumber`, and the value `chosen`.
- The problem `choiceAfterDice`: a choice after dice that the script rolled in the same slot.
- A warning, which refuses nothing: a question that gives away a number of an enemy (`findWarnings`).
- `changeTurns`: who, one of three changes, an amount. The GM's own additions to the cost have `extraAction` beside `extraTurn` and `lostTurn`.

### Rules that were not settled

Each is built the plainest way and pinned by a test. **Recommendation for all: keep as built.** The full wording is in rules-spec §6 to §8.

1. A card that fires pays its charge and stays still when it cannot; nobody uses it by hand.
2. Who is knocked out fires only "is knocked out"; who has just joined fires nothing. What a GM changes by hand sets off nothing.
3. As a turn starts, conditions come before cards.
4. A healing card set off by the last wound does not undo what the fall has set off.
5. A chain ends after 20 cards. The cards of hidden units are told to the GM alone.
6. A lost turn counts for durations. Given again, the longer time counts, whichever strength it came with; between turns and rounds, the new one.
7. A condition that ended with a turn stays gone when the turn is cancelled.
8. A unit whose combatant the GM removes is no longer counted down. In two fights, the rounds of both count.
9. An extra turn is taken when the side goes next, not at once, and is gone at the end of the round.
10. A lost turn is the next the unit would have, however late; an extra turn makes up for it.
11. Every turn has its own start: burning and the like come again in a second one.
12. Turns given or lost count in every running fight of the unit. 20 at most.
13. A round in which nobody can act is ended by hand.
14. One more action is for the unit whose turn it is, and priced like an extra turn: 6, on a power 3.
15. An armed boost that rolls dice of its own is refused with a card that asks at that same step; the boost stays armed. Why: see below.
16. A cancelled turn takes back the turns its cards gave and took, reactions and fired cards in it included, but not what the start of the turn set off (Q22). What other turns gave stays.
17. A given turn that has begun or is over when its giver cancels: possible only in another fight that the units share. There it goes on or counts as taken, and none is left after it. Once that fight is in another round, nothing given or taken there changes.

Accepted by the orchestrator already: the dearest way counts for the cost of a choice.

**Where choices meet "nothing is refused after a die"** (rules-spec §4):

- No question comes after dice of a script that fall in the same step. They would fall anew with the answer, and an answer that only fits good dice could be sent until they are good. One script is checked by validation; a boost and its action by `checkRequirements` in `scripted-action.mjs`, before anything is rolled or paid (`Refusal.ChoiceAfterDice`). **For the owner:** an armed boost that rolls dice of its own is therefore refused with a card that asks at that same step; the boost stays armed. The other way, letting the card ask first, would turn round the order of §4, where the boost comes first. Recommended: leave it.
- A missing or wrong choice never counts as a script that stopped: the card waits, also when dice have fallen.
- A block left out for lack of a target asks nothing, and a number that could not be asked for is unknown, not the one chosen before it.
- The answers a script used before it stopped are its own; the next script does not take them for its own. An answer names its question by an `id`: another card, script, user, target or bound is another question, so an answer never counts for something that has come into its place.
- A GM ends a card that was opened without any question; a rolled card whose item is gone is committed without its script.
- Known gap: when a GM edits the script while its card waits for the commit, so that dice now come before a question, that commit asks after them.
- An option needs a name (`noName`). On a card that fires a choice has a reason of its own (`nobodyChooses`).

### For the packages that follow

- **Joined with WP-029:** `turn-log.mjs` notes what a card changes in `extra`, `lost` and `more`, as differences and with the round, and `takeBack` answers the turn order without them, which `cancelTurn` goes on from. Uses and actions go by `turnKey`, and `actionsAllowed(turn)` is the limit for Q65.
- While they were joined a fault showed: when a card had knocked out the acting unit and the turn was cancelled, the other side was to choose, though the unit stood again. `cancelTurn` in `src/rules/turn-order.mjs` keeps the side now.
- What only cards with a script need stays out of `gm.mjs`: `ask-back.mjs` and `given-turns.mjs` come with `scripted-action.mjs`.

### Steps for Foundry

N26 run on 2026-12-24 in Foundry 14.371: passed. The script and its table are older than the rule of one turn in a round (WP-027d): make the goblin an `npc`, read `turnOf().unit`, and allow for no `extra` list. Then Baton is refused as a mistake, step 10 is refused, and the second turn of M1 falls into round 2.

Test world, GM and one player who is connected. The script makes its own scene, units and fight, and activates that scene. Paste it into the GM's console, then:

```js
await wp027.setup(game.users.find((user) => !user.isGM && user.active).id);
console.log(await wp027.run());
await wp027.end();
```

Expected is the table below, line by line, and no error in any console; on the player's page the same dice, conditions and side to go. After `end` nothing of WP027 is left. Then N27 to N33 of `work/smoke-checklist.md`.

<details>
<summary>The script</summary>

```js
globalThis.wp027 = {
  id: (name) => `wp027${name}`.padEnd(16, "0"),
  /** GM. `owner` is the id of the player who owns the hero. Ids are fixed, so every page finds what is made here. */
  async setup(owner) {
    const { id } = this;
    const img = "icons/svg/sword.svg";
    const script = (after, more) => ({ version: 1, requirements: [], before: [], after, ...more });
    const card = (name, type, after, more = {}) => ({
      ...{ _id: id(name), name: `WP027 ${name}`, type, img, system: { cost: 0, script: script(after), ...more } },
    });
    const n = (number) => ({ type: "number", number });
    const pool = (who, change, amount, name) => ({ type: "changePool", who, change, amount, pool: name });
    const turns = (who, change) => ({ type: "changeTurns", who, change, amount: n(1) });
    const everyone = (...blocks) => ({ type: "forEachUnit", group: "everyone", blocks });
    const lasting = (condition, lasts, length) => ({
      ...{ type: "changeCondition", who: "target", change: "add", condition, lasts, length: n(length) },
    });
    const ways = [
      { name: "Rage", blocks: [pool("self", "add", n(2), "strike")] },
      { name: "Calm", blocks: [pool("self", "add", n(2), "guard")] },
    ];
    const hero = [
      card("Cut", "extra", [{ ...pool("target", "add", n(1), "wounds"), keep: "everything" }]),
      card("Flash", "extra", [lasting("dazed", "turns", 1), lasting("hexed", "rounds", 2)]),
      card("Mood", "extra", [
        { type: "choose", text: "Which?", least: 1, most: 1, branches: ways },
        { type: "chooseNumber", text: "How many?", least: n(0), most: n(3) },
        pool("self", "add", { type: "chosen" }, "edge"),
      ]),
      card("Senseless", "extra", [turns("target", "lost")]),
      card("Baton", "extra", [turns("target", "extra")]),
      card("Surge", "extra", [turns("self", "more")]),
      card("Doom", "extra", [everyone(turns("unit", "lost"))]),
      card("Rally", "extra", [pool("self", "add", n(1), "guard")], { fires: "turnStart" }),
    ];
    const gob = [
      card("Hide", "extra", [pool("cause", "add", n(1), "threat")], { fires: "wounded" }),
      card("Dread", "extra", [pool("self", "add", n(1), "strike")], { fires: "roundEnd" }),
    ];
    const system = { defense: 9, health: { value: 0, max: 4 } };
    const actor = (name, type, more, disposition) => ({
      ...{ _id: id(name), name: `WP027 ${name}`, type, img, system },
      ...{ prototypeToken: { actorLink: type === "character", disposition }, ...more },
    });
    await Actor.implementation.createDocuments(
      [
        actor("hero", "character", { ownership: { default: 0, [owner]: 3 }, items: hero }, 1),
        actor("mate", "character", {}, 1),
        actor("gob", "adversity", { items: gob, system: { ...system, turns: 2 } }, -1),
      ],
      { keepId: true },
    );
    const token = (name, of, x, disposition) => ({
      ...{ _id: id(name), name, actorId: id(of), actorLink: disposition > 0, disposition, x: 100 * x, y: 100 },
      texture: { src: img },
    });
    const tokens = [token("H1", "hero", 1, 1), token("M1", "mate", 2, 1), token("A1", "gob", 3, -1)];
    await Scene.implementation.createDocuments([{ _id: id("scene"), name: "WP027", active: true, tokens }], {
      ...{ keepId: true, keepEmbeddedIds: true },
    });
    await Combat.implementation.create({ _id: id("combat"), active: true }, { keepId: true });
    const combatants = tokens.map(({ _id: tokenId, actorId }) => ({
      ...{ _id: tokenId, tokenId, sceneId: id("scene"), actorId },
    }));
    await this.fight.createEmbeddedDocuments("Combatant", combatants, { keepId: true });
    await this.fight.startCombat();
    return this.all();
  },
  get fight() {
    return game.combats.get(this.id("combat"));
  },
  token(name) {
    return game.scenes.get(this.id("scene")).tokens.get(this.id(name));
  },
  take(name) {
    return Combat.implementation.ask("takeTurn", { combatant: this.fight.combatants.get(this.id(name)).uuid });
  },
  endTurn() {
    return this.fight.nextTurn();
  },
  /** Uses a card of the hero, choosing `chosen` where it asks. */
  async use(name, target, chosen = []) {
    const data = { unit: this.token("H1").uuid, item: this.token("H1").actor.items.get(this.id(name)).uuid };
    const answers = [];
    for (;;) {
      const targets = target ? [{ unit: this.token(target).uuid }] : [];
      const answer = await Combat.implementation.ask("useAction", { ...data, targets, answers });
      if (!answer?.ask) return answer;
      const { index, id, text, kind, least, most, options } = answer.ask;
      this.said.push(`asks ${text} ${kind === "number" ? `${least} to ${most}` : options.join(" or ")}`);
      answers.splice(index, Infinity, { id, chosen: chosen[index] });
    }
  },
  /** Dice, wounds and conditions of the hero and the goblin; the record of the fight, with units by their token. */
  all() {
    const name = (id) => id.replace(/^(.*?)(#\d+)?$/, (_all, unit, nth = "") => this.nameOf(unit) + nth);
    const unit = (token) => {
      const { system, effects } = this.token(token).actor;
      const held = effects.map(({ statuses, flags }) => {
        const { turns, rounds } = flags["animaprime-reboot"]?.lasts ?? {};
        return `${[...statuses]}${turns ? ` ${turns}t` : rounds ? ` ${rounds}r` : ""}`;
      });
      held.sort();
      const { strikeDice, threatDice, guardDice, edgeDice, health } = system;
      const dice = `strike ${strikeDice}, threat ${threatDice}, guard ${guardDice}, edge ${edgeDice}`;
      return `${token} ${dice}, wounds ${health.value}${held.length ? `, ${held.join(", ")}` : ""}`;
    };
    const { round, turn } = this.fight.system;
    const { acting, extra, lost, more } = turn;
    const lists = Object.entries({ extra, lost, more }).filter(([, ids]) => ids.length);
    const given = lists.map(([list, ids]) => `, ${list} ${ids.map(name).sort().join(" ")}`).join("");
    const go = acting ? `turn of ${name(this.fight.turnOf().key)}` : `${this.fight.choosingSide ?? "nobody"} to choose`;
    return [`round ${round}, ${go}${given}`, unit("H1"), unit("A1")].join("\n  ");
  },
  nameOf(id) {
    return ["H1", "M1", "A1"].find((name) => this.token(name).actor.uuid === id) ?? id;
  },
  said: [],
  /** What a step said on this page, the cards that fired in it, and what is there after it. */
  async step(name, run) {
    const said = (this.said = []);
    const known = new Set(game.messages.map(({ id }) => id));
    const { warn, info } = ui.notifications;
    for (const [kind, tell] of Object.entries({ warn, info }))
      ui.notifications[kind] = function (text, ...rest) {
        said.push(text);
        return tell.call(this, text, ...rest);
      };
    try {
      await run();
      await new Promise((resolve) => setTimeout(resolve, 300));
    } catch (error) {
      said.push(`ERROR ${error.message}`);
    } finally {
      Object.assign(ui.notifications, { warn, info });
    }
    const fired = game.messages.filter(({ id, system }) => !known.has(id) && system.fired);
    said.push(...fired.map(({ system }) => `fired: ${system.name}`));
    return [name, this.all(), ...said].join("\n  ");
  },
  /** GM, from a fresh setup. The table of the package. */
  async run() {
    const rows = [`at first\n  ${this.all()}`];
    const step = async (...args) => rows.push(await this.step(...args));
    await step("1 H1 takes its turn", () => this.take("H1"));
    await step("2 it cuts A1", () => this.use("Cut", "A1"));
    await step("3 Flash on A1", () => this.use("Flash", "A1"));
    await step("4 Mood: Calm, then 3", () => this.use("Mood", null, [[1], 3]));
    await step("5 Mood with a choice it does not offer, then Rage and 0", async () => {
      const ask = Combat.implementation.ask;
      const item = this.token("H1").actor.items.get(this.id("Mood")).uuid;
      const data = { unit: this.token("H1").uuid, item, targets: [] };
      const { id } = (await ask("useAction", { ...data, answers: [] })).ask;
      const answer = await ask("useAction", { ...data, answers: [{ id, chosen: [7] }] });
      this.said.push(`wrong: ${answer.ask.isWrong}`);
      return this.use("Mood", null, [[0], 0]);
    });
    await step("6 Surge", () => this.use("Surge"));
    await step("7 Senseless on A1", () => this.use("Senseless", "A1"));
    await step("8 Baton for M1", () => this.use("Baton", "M1"));
    await step("9 the turn ends", () => this.endTurn());
    await step("10 A1 takes one of its two turns", () => this.take("A1"));
    await step("11 and ends it", () => this.endTurn());
    await step("12 A1 wants the one it has lost", () => this.take("A1"));
    await step("13 M1 has its two turns, and the round ends", async () => {
      for (const _turn of [1, 2]) {
        await this.take("M1");
        await this.endTurn();
      }
    });
    await step("14 H1 takes its turn, cancels and takes it again", async () => {
      await this.take("H1");
      await this.fight.previousTurn();
      return this.take("H1");
    });
    await step("15 Doom, and the turn ends", async () => {
      await this.use("Doom");
      return this.endTurn();
    });
    await step("16 A1 has the turn it has left, and the round ends", async () => {
      await this.take("A1");
      return this.endTurn();
    });
    await step("17 M1 and A1 play the round out", async () => {
      for (const name of ["M1", "A1", "A1"]) {
        await this.take(name);
        await this.endTurn();
      }
    });
    return rows.join("\n");
  },
  /** GM */
  async end() {
    await this.fight?.delete();
    await game.scenes.get(this.id("scene"))?.delete();
    for (const name of ["hero", "mate", "gob"]) await game.actors.get(this.id(name))?.delete();
    const cards = game.messages.filter(({ system }) => system.unit?.includes?.("wp027")).map(({ id }) => id);
    await ChatMessage.implementation.deleteDocuments(cards);
  },
};
```

</details>

<details>
<summary>What it says (from Node)</summary>

```
at first
  round 1, friendly to choose
  H1 strike 0, threat 0, guard 0, edge 0, wounds 0
  A1 strike 0, threat 0, guard 0, edge 0, wounds 0
1 H1 takes its turn
  round 1, turn of H1
  H1 strike 0, threat 0, guard 1, edge 0, wounds 0
  A1 strike 0, threat 0, guard 0, edge 0, wounds 0
  fired: WP027 Rally
2 it cuts A1
  round 1, turn of H1
  H1 strike 0, threat 1, guard 1, edge 0, wounds 0
  A1 strike 0, threat 0, guard 0, edge 0, wounds 1
  fired: WP027 Hide
3 Flash on A1
  round 1, turn of H1
  H1 strike 0, threat 1, guard 1, edge 0, wounds 0
  A1 strike 0, threat 0, guard 0, edge 0, wounds 1, dazed 1t, hexed 2r
4 Mood: Calm, then 3
  round 1, turn of H1
  H1 strike 0, threat 1, guard 3, edge 3, wounds 0
  A1 strike 0, threat 0, guard 0, edge 0, wounds 1, dazed 1t, hexed 2r
  asks Which? Rage or Calm
  asks How many? 0 to 3
5 Mood with a choice it does not offer, then Rage and 0
  round 1, turn of H1
  H1 strike 2, threat 1, guard 3, edge 3, wounds 0
  A1 strike 0, threat 0, guard 0, edge 0, wounds 1, dazed 1t, hexed 2r
  wrong: true
  asks Which? Rage or Calm
  asks How many? 0 to 3
6 Surge
  round 1, turn of H1, more H1
  H1 strike 2, threat 1, guard 3, edge 3, wounds 0
  A1 strike 0, threat 0, guard 0, edge 0, wounds 1, dazed 1t, hexed 2r
7 Senseless on A1
  round 1, turn of H1, lost A1, more H1
  H1 strike 2, threat 1, guard 3, edge 3, wounds 0
  A1 strike 0, threat 0, guard 0, edge 0, wounds 1, dazed 1t, hexed 2r
8 Baton for M1
  round 1, turn of H1, extra M1, lost A1, more H1
  H1 strike 2, threat 1, guard 3, edge 3, wounds 0
  A1 strike 0, threat 0, guard 0, edge 0, wounds 1, dazed 1t, hexed 2r
9 the turn ends
  round 1, hostile to choose, extra M1, lost A1, more H1
  H1 strike 2, threat 1, guard 3, edge 3, wounds 0
  A1 strike 0, threat 0, guard 0, edge 0, wounds 1, dazed 1t, hexed 2r
10 A1 takes one of its two turns
  round 1, turn of A1, extra M1, lost A1, more H1
  H1 strike 2, threat 1, guard 3, edge 3, wounds 0
  A1 strike 0, threat 0, guard 0, edge 0, wounds 1, dazed 1t, hexed 2r
11 and ends it
  round 1, friendly to choose, extra M1, lost A1, more H1
  H1 strike 2, threat 1, guard 3, edge 3, wounds 0
  A1 strike 0, threat 0, guard 0, edge 0, wounds 1, hexed 2r
12 A1 wants the one it has lost
  round 1, friendly to choose, extra M1, lost A1, more H1
  H1 strike 2, threat 1, guard 3, edge 3, wounds 0
  A1 strike 0, threat 0, guard 0, edge 0, wounds 1, hexed 2r
  This unit has lost its next turn.
13 M1 has its two turns, and the round ends
  round 2, friendly to choose
  H1 strike 2, threat 1, guard 3, edge 3, wounds 0
  A1 strike 1, threat 0, guard 0, edge 0, wounds 1, hexed 1r
  fired: WP027 Dread
14 H1 takes its turn, cancels and takes it again
  round 2, turn of H1
  H1 strike 2, threat 1, guard 4, edge 3, wounds 0
  A1 strike 1, threat 0, guard 0, edge 0, wounds 1, hexed 1r
  fired: WP027 Rally
15 Doom, and the turn ends
  round 2, hostile to choose, lost A1 H1 M1
  H1 strike 2, threat 1, guard 4, edge 3, wounds 0
  A1 strike 1, threat 0, guard 0, edge 0, wounds 1, hexed 1r
16 A1 has the turn it has left, and the round ends
  round 3, friendly to choose, lost H1
  H1 strike 2, threat 1, guard 4, edge 3, wounds 0
  A1 strike 2, threat 0, guard 0, edge 0, wounds 1
  fired: WP027 Dread
17 M1 and A1 play the round out
  round 4, friendly to choose
  H1 strike 2, threat 1, guard 4, edge 3, wounds 0
  A1 strike 3, threat 0, guard 0, edge 0, wounds 1
  fired: WP027 Dread
```

</details>
