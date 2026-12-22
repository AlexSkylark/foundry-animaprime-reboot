# WP-016 · Combat and Combatant documents

|                 |                                                         |
| --------------- | ------------------------------------------------------- |
| **Lead**        | lead-engine                                             |
| **State**       | in progress                                             |
| **Base commit** | `dd01aaf`                                               |
| **Branch**      | shared working tree on `main`; the orchestrator commits |
| **Depends on**  | WP-011, 013, 014, 025 · **Blocks** WP-019, 027, 036     |

## Goal

A fight runs: two sides take turns, start-of-turn and end-of-round effects happen once, and cards can only be used when the turn allows it.

## Read first

- `work/ROADMAP.md`, WP-016 · rules-spec §6, §7, §8 · ADR-0008 · `src/net/README.md` · architecture §3 and §6
- "For WP-016" in the results of WP-011, 020, 023, 025 and 014; "Open" item 22 of WP-024

## Scope

**In:** the roadmap entry, plus: `mayActNow` passed to the action queries (turn gate) and use limits; plain controls to start a fight, take and end a turn (the real tracker is WP-036). **Out:** boosts (WP-019), scripts (WP-022), the tracker's look (WP-036). **Files:** `src/documents`, `src/data` (combat), `src/net`, `src/rules`, their tests, own keys in `lang/`, `system.json`. Not `styles/`, `templates/` of components, nor new component files in `src/apps` (WP-031), nor `src/net/action-checks.mjs`, the options dialog and card context while WP-014's D1 to D3 are being fixed.

## Acceptance

- [ ] `npm run check` passes; the entry stays within budget (the GM part loads on demand)
- [ ] A scripted two-sided round in Foundry with correct state on every client; no initiative-range encoding
- [ ] Lifecycle work happens once with two GMs connected
- [ ] Refusals out of turn spend nothing and say why, in both languages

## Decisions and context

Allies act only after the human players (owner). A hidden unit is never named to players (Q44). Players see no enemy numbers (visual-identity G38).

---

## Plan

One hand (the lead), in this order. Everything a fight does is one query and one write on the GM's client; nothing hangs on Foundry's own turn callbacks, because `round` and `turn` that set them off can be written by any player (ADR-0008).

1. **Rules, test-first:** `conditions.mjs` (start of a turn), `fight.mjs` (pools at start and end), `use-limits.mjs`; the three missing tests of `turn-order.mjs` (F4 of the WP-020 gate).
2. **Data:** `src/data/combat-models.mjs`, for `base`: `round`, `turn` (the `TurnState`, by `unit.id`), `uses` (one entry for each use of a limited card), `step` (the request that last moved the round: recognises repeats, and refuses who acts on an older view).
3. **Documents:** `combat.mjs` (order, mirror into Foundry's `round` and `turn`, Foundry's own buttons lead to our queries), `combatant.mjs` (visible, defeated).
4. **GM's queries:** `src/net/fight.mjs`, in `gm.mjs`: `startFight`, `takeTurn`, `endTurn`, `cancelTurn`, `nextRound`, `endFight`, `settleFight`.
5. **Every client:** `src/net/turn-gate.mjs` (may this unit use this card now; asked before the dialog and again by the GM), `src/net/turn-watch.mjs` (asks for `settleFight`), `src/apps/turn-controls.mjs` (a "Take turn" button in Foundry's tracker, until WP-036).
6. A scripted round on the installed client classes in Node, then the steps for Foundry.

---

## Result

### What there is

- **A fight** is `Combat` with `system` = `{ round, turn, uses, step }`. For the interface: `actingUnit`, `choosingSide`, `unitsToGo` (ids), `findUnit(id)`; it moves through Foundry's own methods, `startCombat`, `nextTurn` (end), `previousTurn` (cancel), `nextRound`, `endCombat`, and the query `takeTurn` `{ combatant }`. Seven queries in `src/net/fight.mjs`, each with one write.
- **Plain controls:** Foundry's tracker with its own buttons, and "Take turn" where the initiative would stand.
- **The turn gate:** `mayActNow` before the dialog and again on the GM's client; `recordUse` writes a use together with the card, in the same request.
- How it works: architecture §3, `src/net/README.md` "Moving a fight", rules-spec §6 to §8.

### Decisions on the way

- **Units by `unit.id`,** not by combatant as ADR-0008 words it, so that a being with two combatants has one turn. The ADR needs that word changed (orchestrator).
- **Nothing on Foundry's lifecycle callbacks:** a player can set them off by writing `round`.
- **A hidden unit's start-of-turn card** goes to the GMs only, for nobody asked for it and it would tell that somebody unseen acts. Refusals never name the acting unit. Countdown notices go to the GM alone.
- **`game["animaprime-reboot"].rules`** exists on a GM's page only, once `gm.mjs` is loaded. In the entry the whole of it cost 4 kB and broke the budget; nothing in the code used it.
- **No expiry on the conditions** themselves: outside a fight Foundry would end them when world time moves. `endFight` removes them.

### Size

Production bundle in memory, not in `dist/`, with WP-031's work of that moment in the tree: every client 59,745 bytes (limit 60 kB), `gm.mjs` 19,271 (limit 25 kB). **255 bytes are left for every later package that adds to the entry.**

### Verified

- Unit tests, `check:boundaries`: pass. The other checks: see the report; what fails there is in files of WP-031 or `.local/`.
- 39 mutations of the new code against a passing control in a scratch copy: 9 went unnoticed at first. Tests were added, one line was superfluous and is gone, and none is missed now.
- **With the installed client classes of 14.371 in Node**, an imitation server in place of the real one: the script below, whose rows are the table, and cases beyond it: a change of side by an effect that starts and expires, a combatant removed and put back, a unit that joins, the sidebar actor deleted during a turn, a request on an older state.

### Not verified

- Anything in Foundry: the tracker and its buttons, a second page, a second GM, permissions of the server, Portuguese on screen (C1 to C9).
- Foundry's hooks `combatStart`, `combatTurn` and `combatRound` are not called, and world time does not move with the rounds, since our queries replace the methods that do it. `combatTurnChange` still is. A module that listens to the first three hears nothing.

### For other packages

- **WP-019:** cancelling a turn (`cancelTurn` in `src/net/fight.mjs`) must disarm a boost and refund it. The gate is `gmQueries()` in `src/gm.mjs`: pass `armedBoost` there.
- **WP-022, 027:** `fight.system.round` and `turnUnits(fight)`; never `fight.round`.
- **WP-036:** replace `src/apps/turn-controls.mjs`. A row is one unit, not one combatant. `AnimaPrimeCombatant#visible` hides units whose token is hidden from players.
- **WP-040:** a refunded action should also remove its entry in `uses`.
- **Not checked by anybody yet:** whether a fallen unit may react or be aimed at.

### For the owner

1. **Reactions between turns.** While a side is choosing who goes, nobody can use anything, not even a reaction. So it was in the old system. Keep it?
2. **Cards outside a fight** can be used freely, limits not counted. The old system refused every action without a fight. Is free right?
3. **A unit with all its wounds counts as fallen by itself,** and can act again once healed. In the old system only the GM's mark counted. Right?
4. **Use limits:** "per turn" means the turn in progress, whoever has it (for reactions), and cancelling a turn gives the uses back, though what the cards did stays. Right?

### Steps for Foundry (C1 to C9)

A world with this system, a GM, one player, and if possible a second GM and a second player, in separate browser profiles. `npm run build`, restart the world, paste the script on every page, again after each reload. English first.

1. GM: `await wp016.setup(game.users.getName("<player>").id)`, with a second player's id as second argument if there is one. Expect the first row of the table. Open the combat tracker on every page.
2. **C1:** on every page `wp016.watch()`; GM: `rows = await wp016.rounds()`. Expect the table: name of the step, state, what the page saw written, what it said. Then compare `JSON.stringify(wp016.watched)` of all pages: a page may see a state in between that another skips, but the last ten must agree. Then GM: `await wp016.end()`: the last lines. No console error or deprecation warning from the system.
3. **C2:** with a second GM connected, `cleanup()`, `setup()` and C1 again. `game.messages` has two cards of type `condition`, one for each goblin, and `G1` goes 2, 1, 0. Then the active GM logs out in the middle of a turn; the other ends it and takes the next.
4. **C3:** `cleanup()`, `setup()`; the GM starts the fight with the tracker's button. Player: "Take turn" stands at H1 and H2 (and M1 if owned), nowhere else. Take it, end it with Foundry's button, and see the GM's page agree. During the GM's turn for A1 the player's buttons are gone or refused with a text. Cancel one's own turn. With a second player: `wp016.take("M1")` as the first is refused ("You may not act for this document").
5. **C4:** during A1's turn, player: `wp016.use("H1", "power")` is refused, `wp016.use("H1", "react")` works once and is refused the second time. The same with the client in Portuguese.
6. **C5:** GM: `wp016.token("A2").update({ name: "Zorvath", hidden: true })`, then `wp016.take("A2")` when the hostile side goes. Player: no "Zorvath" in tracker, chat or `document.body.innerHTML`; no card. GM: the card with the name. Player: `wp016.use("H1", "power")` says that it is another unit's turn, without a name.
7. **C6:** in a running turn reload each page and compare `wp016.state()`. On the GM's page: `const q = "animaprime-reboot.endTurn", id = foundry.utils.randomID(), data = { combat: wp016.fight.uuid, step: wp016.fight.system.step }; await game.user.query(q, { id, data })`; note `id` and `data`, reload, ask the same again: an answer with `value`, state as before.
8. **C7:** player: `wp016.fight.update({ round: 9, turn: 3 })`: `wp016.state()` on every page is as before within a moment. `wp016.fight.update({ "system.round": 9 })`: an error of missing permission.
9. **C8:** two GMs with the tracker open press _End turn_ as close together as they can, several times: never two turns ended by one pair; the later one reads "The fight has moved on in the meantime".
10. **C9:** end the fight with Foundry's button: it asks. `wp016.nums("A1")` is all 0, its effect "WP016 rest" is still there, the conditions are not.
11. Deleted token (I19): GM deletes the token of A2 during its turn. The turn ends, on every page; note whether Foundry removes the combatant by itself.
12. GM: `await wp016.cleanup()`.

The state reads: round, who acts or which side chooses; who may go; order; Foundry's round, turn and combatant.

```
0 nobody chooses; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 0 null -
H1 power | 0 nobody chooses; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 0 null - | createChatMessage 1
startCombat | 1 friendly chooses; free H1,H2,M1; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 null - | updateActor 5 | updateCombat 1
H1: 0 4 2 0 1 1 0 | A1: 0 4 - 0 1 1 0 burning doomed | G1: 2
H1 power | 1 friendly chooses; free H1,H2,M1; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 null - | Nobody has taken the turn yet. A unit has to take it first.
take A1 | 1 friendly chooses; free H1,H2,M1; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 null - | The other side goes now.
take AL | 1 friendly chooses; free H1,H2,M1; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 null - | Allies go after the players' characters.
take H2 | 1 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 0 H1 | updateCombat 1
H1 power | 1 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 0 H1 | createChatMessage 1
H1 turn | 1 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 0 H1 | createChatMessage 1 | updateCombat 1
H1 turn | 1 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 0 H1 | WP016 turn was already used in this turn as often as it may be: 1.
H1 fight | 1 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 0 H1 | createChatMessage 1 | updateCombat 1
M1 power | 1 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 0 H1 | It is another unit's turn. Only reactions can be used now.
previousTurn | 1 friendly chooses; free H1,H2,M1; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 null - | updateCombat 1
take H1 | 1 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 0 H1 | updateCombat 1
H1 turn | 1 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 0 H1 | createChatMessage 1 | updateCombat 1
nextTurn | 1 hostile chooses; free A1,A2; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 null - | updateCombat 1
take A1 | 1 A1 acts; free ; order H1,H2,A1,M1,AL,A2,G1,G2; core 1 2 A1 | createChatMessage 1 | deleteActiveEffect 1 | updateActor 1 | updateCombat 1
A1: 0 4 - 2 1 1 0 doomed | A2: 0 4 - 0 1 1 0 burning doomed
H1 react | 1 A1 acts; free ; order H1,H2,A1,M1,AL,A2,G1,G2; core 1 2 A1 | createChatMessage 1 | updateCombat 1
H1 react | 1 A1 acts; free ; order H1,H2,A1,M1,AL,A2,G1,G2; core 1 2 A1 | WP016 react was already used in this round as often as it may be: 1.
previousTurn | 1 hostile chooses; free A1,A2; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 null - | updateCombat 1
take A1 | 1 A1 acts; free ; order H1,H2,A1,M1,AL,A2,G1,G2; core 1 2 A1 | updateCombat 1
A1: 0 4 - 2 1 1 0 doomed
hide A1 | 1 friendly chooses; free M1; order H1,H2,A1,M1,AL,A2,G1,G2; core 1 null - | updateCombat 1
reveal A1 | 1 friendly chooses; free M1; order H1,H2,A1,M1,AL,A2,G1,G2; core 1 null -
take M1 | 1 M1 acts; free ; order H1,H2,A1,M1,AL,A2,G1,G2; core 1 3 M1 | updateCombat 1
nextTurn | 1 hostile chooses; free A2; order H1,H2,A1,M1,AL,A2,G1,G2; core 1 null - | updateCombat 1
take A2 | 1 A2 acts; free ; order H1,H2,A1,M1,A2,AL,G1,G2; core 1 4 A2 | createChatMessage 1 | updateActor 1 | updateCombat 1
A2: 0 4 - 3 1 1 0 burning doomed
A2 friendly | 1 A2 acts; free ; order H1,H2,A1,M1,A2,AL,G1,G2; core 1 4 A2 | updateCombat 1
nextTurn | 1 friendly chooses; free AL; order H1,H2,A1,M1,A2,AL,G1,G2; core 1 null - | updateCombat 1
take AL | 1 AL acts; free ; order H1,H2,A1,M1,A2,AL,G1,G2; core 1 5 AL | updateCombat 1
nextTurn | 2 friendly chooses; free H1,H2,M1; order H1,H2,M1,A2,AL,A1,G1,G2; core 2 null - | updateActor 1 | updateCombat 1 | The goal G1 is looming. Rounds left: 1.
G1: 1
A2 hostile | 2 friendly chooses; free H1,H2,M1; order H1,H2,M1,A2,AL,A1,G1,G2; core 2 null -
M1 falls | 2 friendly chooses; free H1,H2; order H1,H2,M1,A2,AL,A1,G1,G2; core 2 null - | updateActor 1
nextRound | 3 friendly chooses; free H1,H2; order H1,H2,M1,AL,A1,A2,G1,G2; core 3 null - | updateActor 1 | updateCombat 1 | The looming goal G1 has expired.
G1: 0
previousRound | 3 friendly chooses; free H1,H2; order H1,H2,M1,AL,A1,A2,G1,G2; core 3 null - | A round cannot be taken back.
take H1 | 3 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 3 0 H1 | updateCombat 1
wrong round and turn | 3 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 3 0 H1 | updateCombat 2
[
  'H1: 0 0 0 0 0 0 0; effects 0',
  'M1: 0 0 0 0 0 0 3; effects 0',
  'A1: 0 0 - 0 0 0 0; effects 1',
  'A2: 0 0 - 0 0 0 0; effects 1'
]
```

```js
globalThis.wp016 = {
  id: (name) => `wp016${name}`.padEnd(16, "0"),
  names: ["H1", "H2", "M1", "AL", "A1", "A2", "G1", "G2"],
  /** GM. The ids of the players that own the hero and the mate. Ids are fixed, so every page finds what is made here. */
  async setup(first, second = first) {
    const { id } = this,
      img = "icons/svg/sword.svg";
    const card = (name, type, times = null, per = "turn") => ({
      _id: id(name),
      name: `WP016 ${name}`,
      type,
      img,
      system: { cost: 0, useLimit: { times, per } },
    });
    const system = {
      defense: 3,
      strikeDice: 5,
      chargeDice: 4,
      threatDice: 1,
      edgeDice: 1,
      guardDice: 1,
      health: { value: 0, max: 3 },
      counter: { value: 2, name: "Rage" },
    };
    const effect = (name, statuses = []) => ({ _id: id(name), name: `WP016 ${name}`, img, statuses });
    const actor = (name, type, more, actorLink = true, disposition = 1) => ({
      _id: id(name),
      name: `WP016 ${name}`,
      type,
      img,
      system,
      prototypeToken: { actorLink, disposition },
      ...more,
    });
    const token = (name, of, x, actorLink = true, disposition = 1) => ({
      _id: id(name),
      name,
      actorId: id(of),
      actorLink,
      disposition,
      x: 100 * x,
      y: 100,
      texture: { src: img },
    });
    await Actor.implementation.createDocuments(
      [
        actor("hero", "character", {
          ownership: { default: 0, [first]: 3 },
          system: { ...system, actionDice: 0, actionDiceMax: 2 },
          items: [
            card("power", "power"),
            card("turn", "power", 1),
            card("fight", "power", 1, "fight"),
            card("react", "reaction", 1, "round"),
          ],
        }),
        actor("mate", "character", { ownership: { default: 0, [second]: 3 }, items: [card("power", "power")] }),
        actor("pal", "ally"),
        actor(
          "gob",
          "adversity",
          {
            items: [card("power", "power")],
            effects: [effect("burn", ["burning"]), effect("doom", ["doomed"]), effect("rest")],
          },
          false,
          -1,
        ),
        actor("gate", "goal", { system: { difficulty: 4, progressDice: 1, looming: true, loomingTurns: 2 } }),
      ],
      { keepId: true },
    );
    const tokens = [
      token("H1", "hero", 1),
      token("H2", "hero", 2),
      token("M1", "mate", 3),
      token("AL", "pal", 4),
      token("A1", "gob", 5, false, -1),
      token("A2", "gob", 6, false, -1),
      token("G1", "gate", 7),
      token("G2", "gate", 8),
    ];
    await Scene.implementation.createDocuments([{ _id: id("scene"), name: "WP016", active: true, tokens }], {
      keepId: true,
      keepEmbeddedIds: true,
    });
    return this.gather();
  },
  /** GM: a new fight with everybody in it, not begun. */
  async gather() {
    await Combat.implementation.create({ _id: this.id("combat"), active: true }, { keepId: true });
    const combatants = this.names.map((name) => ({
      _id: this.id(name),
      tokenId: this.id(name),
      sceneId: this.id("scene"),
      actorId: this.token(name).actorId,
    }));
    await this.fight.createEmbeddedDocuments("Combatant", combatants, { keepId: true });
    return this.state();
  },
  get fight() {
    return game.combats.get(this.id("combat"));
  },
  token(name) {
    return game.scenes.get(this.id("scene")).tokens.get(this.id(name));
  },
  combatant(name) {
    return this.fight.combatants.get(this.id(name));
  },
  /** GM: every die shows this; without a number, chance again. */
  face(value) {
    this.chance ??= CONFIG.Dice.randomUniform;
    CONFIG.Dice.randomUniform = value ? () => 1 - (value - 0.5) / 6 : this.chance;
  },
  /** Round, who acts or which side chooses, who may go, the order, and Foundry's own round, turn and combatant. */
  state() {
    const { fight } = this;
    if (!fight) return "no fight";
    const { actingUnit, choosingSide, round, turn, turns, combatant } = fight;
    const free = this.names.filter((name) =>
      fight.unitsToGo.includes(fight.combatants.get(this.id(name)) && this.unitId(name)),
    );
    const now = actingUnit ? `${actingUnit.token.name} acts` : `${choosingSide ?? "nobody"} chooses`;
    return `${fight.system.round} ${now}; free ${free.join()}; order ${turns.map(({ token }) => token.name).join()}; core ${round} ${turn} ${combatant?.token.name ?? "-"}`;
  },
  unitId(name) {
    const { actor, actorLink } = this.token(name);
    return actorLink ? game.actors.get(actor.id).uuid : actor.uuid;
  },
  /** Strike, charge, focus, threat, edge, guard, wounds, conditions; of the goal the rounds left. */
  nums(name) {
    const { type, system: s, statuses } = this.token(name).actor;
    if (type === "goal") return `${s.loomingTurns}`;
    return [
      s.strikeDice,
      s.chargeDice,
      s.actionDice ?? "-",
      s.threatDice,
      s.edgeDice,
      s.guardDice,
      s.health.value,
      ...statuses,
    ].join(" ");
  },
  /** One step: what it said, what this page saw being written, and the state after it. */
  async step(name, run) {
    const seen = {},
      said = [],
      hooks = [],
      { warn } = ui.notifications;
    for (const hook of ["updateCombat", "updateActor", "createChatMessage", "deleteActiveEffect"])
      hooks.push([
        hook,
        Hooks.on(hook, () => {
          seen[hook] = (seen[hook] ?? 0) + 1;
        }),
      ]);
    ui.notifications.warn = function (text, ...rest) {
      said.push(text);
      return warn.call(this, text, ...rest);
    };
    try {
      await run();
      await new Promise((resolve) => setTimeout(resolve, 300));
    } finally {
      ui.notifications.warn = warn;
      for (const [hook, number] of hooks) Hooks.off(hook, number);
    }
    const row = [
      name,
      this.state(),
      ...Object.entries(seen)
        .map((one) => one.join(" "))
        .sort(),
      ...said,
    ].join(" | ");
    console.log(row);
    return row;
  },
  take(name) {
    return this.step(`take ${name}`, () =>
      this.fight.constructor.ask("takeTurn", { combatant: this.combatant(name).uuid }),
    );
  },
  /** startCombat, nextTurn (ends the turn), previousTurn (cancels it) or nextRound, as Foundry's own buttons do. */
  press(button) {
    return this.step(button, () => this.fight[button]());
  },
  use(name, card) {
    const token = this.token(name);
    return this.step(`${name} ${card}`, () =>
      game["animaprime-reboot"].useItem(token.actor.items.get(this.id(card)), { token, targets: [], choices: {} }),
    );
  },
  /** GM: two rounds. Compare the rows with the table. */
  async rounds() {
    const rows = [],
      add = async (row) => rows.push(await row),
      note = (...names) => rows.push(names.map((name) => `${name}: ${this.nums(name)}`).join(" | "));
    await add(this.use("H1", "power"));
    await add(this.press("startCombat"));
    note("H1", "A1", "G1");
    await add(this.use("H1", "power"));
    for (const name of ["A1", "AL", "H2"]) await add(this.take(name));
    for (const card of ["power", "turn", "turn", "fight"]) await add(this.use("H1", card));
    await add(this.use("M1", "power"));
    await add(this.press("previousTurn"));
    await add(this.take("H1"));
    await add(this.use("H1", "turn"));
    await add(this.press("nextTurn"));
    this.face(6);
    await add(this.take("A1"));
    note("A1", "A2");
    await add(this.use("H1", "react"));
    await add(this.use("H1", "react"));
    await add(this.press("previousTurn"));
    await add(this.take("A1"));
    note("A1");
    await add(this.step("hide A1", () => this.combatant("A1").update({ hidden: true })));
    await add(this.step("reveal A1", () => this.combatant("A1").update({ hidden: false })));
    await add(this.take("M1"));
    await add(this.press("nextTurn"));
    this.face(3);
    await add(this.take("A2"));
    note("A2");
    await add(this.step("A2 friendly", () => this.token("A2").update({ disposition: 1 })));
    await add(this.press("nextTurn"));
    await add(this.take("AL"));
    await add(this.press("nextTurn"));
    note("G1");
    await add(this.step("A2 hostile", () => this.token("A2").update({ disposition: -1 })));
    await add(this.step("M1 falls", () => this.token("M1").actor.update({ "system.health.value": 3 })));
    await add(this.press("nextRound"));
    note("G1");
    await add(this.press("previousRound"));
    await add(this.take("H1"));
    await add(this.step("wrong round and turn", () => this.fight.update({ round: 9, turn: 5 })));
    this.face();
    return rows;
  },
  /** GM: ends the fight without Foundry's question. */
  async end() {
    await this.step("end", () =>
      this.fight.constructor.ask("endFight", { combat: this.fight.uuid, step: this.fight.system.step }),
    );
    return ["H1", "M1", "A1", "A2"].map(
      (name) => `${name}: ${this.nums(name)}; effects ${this.token(name).actor.effects.size}`,
    );
  },
  /** Every page: writes down each state of the fight that it sees. `watched` has to be the same on all pages. */
  watch() {
    this.watched = [];
    for (const [hook, number] of this.hooks ?? []) Hooks.off(hook, number);
    this.hooks = ["updateCombat", "updateCombatant", "deleteCombatant"].map((hook) => [
      hook,
      Hooks.on(hook, () => {
        this.watched.push(this.state());
      }),
    ]);
  },
  /** GM. */
  async cleanup() {
    this.face();
    await this.fight?.delete();
    await ChatMessage.implementation.deleteDocuments(
      game.messages.filter(({ system }) => String(system?.unit).includes("wp016")).map(({ id }) => id),
    );
    await game.scenes.get(this.id("scene"))?.delete();
    await Actor.implementation.deleteDocuments(["hero", "mate", "pal", "gob", "gate"].map(this.id));
  },
};
```
