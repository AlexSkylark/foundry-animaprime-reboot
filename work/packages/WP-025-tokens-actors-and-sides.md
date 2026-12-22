# WP-025 · Tokens, actors and sides

|                 |                                                         |
| --------------- | ------------------------------------------------------- |
| **Lead**        | lead-engine                                             |
| **State**       | done                                                    |
| **Base commit** | `4e4c189`                                               |
| **Branch**      | shared working tree on `main`; the orchestrator commits |
| **Depends on**  | WP-012 (done) · **Blocks** WP-014, 016, 017             |

## Goal

The owner's most recurrent trouble with the old system (2026-12-22): bugs from the difference between token and actor, between actors that are unique and shared by all their tokens (player characters) and actors with independent copies (adversities), and goals that did not behave according to the side they belong to. Decide each of these once, in one tested place, before the pipeline and the combat are written on top.

## What went wrong in the legacy (read by the orchestrator, not run)

Paths under `reference/legacy-v11/src/`.

| # | Defect | Where |
| --- | --- | --- |
| T1 | "Is it my turn?" compares `actor.id`. Every unlinked copy has the id of its base actor, so any copy may act in the turn of another | `AnimaPrimeItem.js:77`, `dice-rolls/dice-rolls.js:172-176` |
| T2 | The acting token is guessed as `getActiveTokens()[0]`: the wrong one, or none, when the actor has several tokens or is on another scene | `AnimaPrimeItem.js:84`, `dice-rolls/maneuver-roll.js:129`, `:166` |
| T3 | Tokens are looked up in the scene the GM is _viewing_, or the _active_ one, not the scene of the fight | `AnimaPrime.js:238`, `:286`, `:350`; `AnimaPrimeCombat.js:39`, `:188`; `AnimaPrimeScriptEngine.js:20`, `:120` |
| T4 | The boost restriction compares an actor id or a token id with an id of the other kind, so it may never match for an unlinked unit | `AnimaPrimeItem.js:96`, `AnimaPrime.js:404` |
| T5 | Two tokens of one shared actor count as two units: two turns, two hits by one strike | `AnimaPrime.js:282-300` |
| T6 | Results overwrite the whole `system` with values read earlier | `AnimaPrime.js:299`, `:317`; `AnimaPrimeScriptEngine.js:47`, `:51` |
| T7 | Renaming one actor renames tokens on every client, by splitting names; an unlinked copy shares the id that is searched for | `AnimaPrime.js:141-166` |
| G1 | The side of a linked vehicle is changed on the prototype only, so the token already on the map keeps the old side | `sheets/AnimaPrimeVehicleSheet.js:25` |
| G2 | The side of a goal is changed on `this.token`, which does not exist when the sheet is opened from the sidebar: error, nothing changes | `sheets/AnimaPrimeGoalSheet.js:28`, `:56` |
| G3 | Methodical maneuvers read the owner's side from the prototype for linked actors, achievements from the token: they can disagree | `AnimaPrimeActor.js:25`, `AnimaPrime.js:303`, `:356` |
| G4 | Sides are compared as raw dispositions, so with a neutral or secret token _everyone_ hampers the goal | `dice-rolls/attack-roll.js:250`, `AnimaPrime.js:314` |
| G5 | A looming goal counts down once per token, on the active scene, so a goal with two tokens loses two rounds; a token without actor stops the loop | `AnimaPrimeCombat.js:39-52` |
| G6 | Goals in the tracker are recognised by "GOAL" in the name | `Handlebars.js:73` |

**Already copied into the new code:** `AnimaPrimeActor#disposition` repeats G3, and `isHampering` repeats G4.

## Rules of this package

**Identity**

- _Which being_ is `actor.uuid`: the world actor when linked, the token's own actor when not. Never compare `actor.id`.
- _Which place_ is the token's uuid. An action names the acting token and each target token by uuid, from the click to the commit.
- Never `getActiveTokens()`, `scenes.viewed`, `scenes.active`, or a name to find a unit. The scene of a fight is that of its combatants.
- Several tokens of one linked actor are one being: one turn per round, one target of an action, one countdown. Unlinked copies are all distinct.
- A change goes to the being, field by field, from values read when it is written.

**Side** is `friendly` or `hostile`, worked out in one pure function:

- character: friendly, always.
- ally: by its token too, hostile only when that is hostile. Adversity: friendly only when its token is friendly (Q34, decided during the package).
- vehicle, goal: by the disposition of **the token in play**; friendly only when it is friendly, otherwise hostile. Without a token, the prototype's.
- Changing the side of a linked actor changes the prototype and all its tokens; of an unlinked one, only that token.

**Goals**

|               | friendly unit | hostile unit |
| ------------- | ------------- | ------------ |
| friendly goal | advances      | hampers      |
| hostile goal  | hampers       | advances     |

Methodical maneuvers and achievements use this same table. Players see a hostile goal as a percentage only, in every place.

## Scope

**In:** `src/rules/sides.mjs` (new), `isHampering` in `src/rules/strike.mjs`, `src/rules/index.mjs`, `src/documents/` (identity and side of a unit; the change of side; remove the misleading getter), their tests, a test matrix for Foundry in `work/smoke-checklist.md`, this file.

**Out:** the pipeline, combat, lifecycle and sheets. This package gives them the functions; their roadmap entries require their use.

## Acceptance

- [x] Every row of T1–T5 and G1–G5 has a test of the new behaviour, or a line in the smoke matrix naming the package that must run it.
- [x] Side and hampering: all actor types × all four dispositions × both owners' sides.
- [ ] Observed in Foundry: a linked actor with two tokens, three unlinked copies of one adversity, an unlinked copy on a scene nobody is viewing; a linked and an unlinked goal and vehicle changing sides from the sidebar and from the token.
- [x] A lint rule or test forbids the patterns above in `src`.

---

## Plan

Done by the lead alone: few lines, all delicate.

1. `src/rules/sides.mjs`: side of a type and disposition, its inverse, role, secrecy of the defense, hampering. Target validation takes roles.
2. `src/documents/units.mjs`: token, uuid or combatant to a unit; distinct units; goals of a fight; side on a sheet; change of side. Remove `AnimaPrimeActor#disposition`.
3. Lint rules against the legacy patterns, with a test. Tests per defect. Section I of the smoke checklist.
4. Foundry observation (I1 to I3), when Foundry is free.

## Result

**State:** code, tests and matrix done, the gate's F1 to F3 and F5 to F7 fixed. **Nothing was observed in Foundry**; what is said about 14.371 was read in its installed source. The query that writes a change of side is in `src/net/sides.mjs` (below).

### Changed after the gate

- **`sideChanges`**, called `changeSide` until then, no longer writes (F1). It returns `{ document, update }` pairs, at once and not as a promise, for `applyChanges`; called alone it does nothing. It refuses an actor of a compendium (F2).
- **`unitOfToken`, `findUnit`, `unitOfCombatant`** are null as soon as the base actor is deleted (F3).
- **`turnUnits(combat)`** is new (F6): one turn-order unit per being, without goals; hidden only when all its combatants are, defeated when any is.
- **Lint** (F5) now also refuses: writes of a disposition through `update`, `updateDocuments`, `updateEmbeddedDocuments` or an `{ update }` pair; `game.combats.active` and `.viewed`, `game.combat`, `ui.combat.viewed`; `canvas.tokens`, `game.canvas.scene`; `owner.id`, `baseActor.id`; the old `getCombatantBy…`; destructured `actorId`, `tokenId`, and `viewed` and the like taken from `game` or `canvas`. It no longer complains about `_id: actor.id` or `changed.disposition`. Gaps left on purpose, to spare false alarms: `token.id`, ids and sides behind another variable name, a disposition written in creation data or `updateSource`. `units.mjs` is exempt only from the identity rules, not from the whole list.

### The query `changeSide`

`src/net/sides.mjs`, registered in `src/animaprime.mjs`. `await askGM("changeSide", { actor: actor.uuid, side })` returns `{ side }`. In this order it

1. refuses anyone who is not a GM; owning the actor is not enough (`ANIMAPRIME.Query.SideNotGM`);
2. finds the actor, linked or a copy's own; refuses what is missing, malformed or in a compendium, and a copy whose base actor was deleted (`NotFound`);
3. refuses what is not a side, and a hostile character (`ANIMAPRIME.Query.WrongSide`);
4. writes `sideChanges` with `applyChanges`, nothing awaited in between, and fails unless all of it was written. A module's veto may leave part of it written: the sheet then shows that the tokens disagree, and asking again settles it;
5. answers with `sideOnSheet`, read after the write. **The asker compares it with what was asked**: when it differs, or is null, an active effect holds a token (F4), so say that and do not show success.

A repeat writes the same side again, so it needs no stored mark. A repeat sent after the GM's client reloaded could undo a change made in between; accepted, it takes two GMs. WP-016 decides how `settle` follows; it must also follow effects.

### What there is

| Function | Answer |
| --- | --- |
| `sideOf(type, disposition)` · `dispositionOf(side)` | The side and its inverse. The only place with the rule of each type |
| `roleOf(type, side)` | The type a being counts as where sides matter: friendly adversity → ally, hostile ally → adversity |
| `hasSecretDefense(side)` | Whether players may not know its defense, exact health and exact threat: while hostile, whatever its type or owner |
| `isHampering(unitSide, goalSide)` | The goals table. Throws when given dispositions |
| `validateStrikeTargets(units, max)` · `validateAchievementTargets(units, max)` | Now take units (anything with a `role`). A bare type or actor is refused |
| `unitOfToken(token)` · `findUnit(tokenUuid)` · `unitOfCombatant(combatant)` | A unit `{ id, actor, token, side, role }`, or null |
| `distinctUnits(units)` | Each being once |
| `turnUnits(combat)` | The units for `turn-order.mjs`: one per being, without goals |
| `goalsInFight(combat)` | Each goal on the scenes of the combatants, once |
| `sideOnSheet(actor)` | Side for a sheet; null when linked tokens disagree |
| `sideChanges(actor, side)` | What to write, for `applyChanges`: a copy's token, or prototype and all linked tokens. Writes nothing. Refuses a hostile character and a compendium actor |

The first four rows are in `src/rules`, the rest in `src/documents/units.mjs`, except the two validators (`src/rules/targets.mjs`).

### What later packages call

- **WP-014:** the request carries token uuids; `findUnit` each on the GM client. For the acting token of a click in a sheet or HUD: a copy has `actor.token`; a linked actor has none, so take the unit in `distinctUnits([...combat.combatants].map(unitOfCombatant))` whose `id` is `actor.uuid`. Targets go through `distinctUnits`, then a validator; styles through `STYLE_TARGETS[style].includes(unit.role)` with exactly one distinct target. Achievements and methodical: `isHampering(owner.side, goal.side)`. Cards: `hasSecretDefense`. Script unit ids are `unit.id`. Write to `unit.actor`, single fields. Focus and rerolls go by `actor.type`, never by role.
- **WP-016:** `turnUnits(combat)` for `turn-order.mjs`; a hostile ally does not wait there. `unitOfCombatant` leads from a combatant to its unit, by the same `id`; null means it is not in the fight. Count looming goals from `goalsInFight`. `settle` after a side changes, on one client only and for the token's own combat. End of combat: clean up per being, not per combatant.
- **WP-017:** `dispositionOf` for prototypes of new actors (a new vehicle had no value in the legacy, so it was hostile). Core's token configuration can move one token of a linked actor alone; complete it with the query above.
- **WP-019:** a boost belongs to `unit.id`.
- **WP-033, 034:** `sideOnSheet` to show (null: tokens disagree, keep the numbers secret; `hasSecretDefense(null)` throws), the query above to change. **WP-036, 039:** `token.name`, not `actor.name`, or copies look the same; `side`; `hasSecretDefense`.

### Corrections to this brief

- T7: `preUpdateActor` runs only on the client that renames, not on every client. The damage is the rest: a token whose name lacks the actor's gets "undefined" in it, and renaming a copy reaches all copies.
- T4 is exact for unlinked units (never matches); for linked ones it matches.
- G1 also reaches the display: the vehicle sheet's select reads a token that a linked actor lacks, so it always shows "Friendly".
- Maneuver styles: the lists in `STYLE_TARGETS` make sense. Only characters choose a style (`maneuver-roll.js:30-41`, everyone else is "regular"), and characters are always friendly, so there is no hostile user of cunning or supportive.

### Further defects found in the legacy (read, not run)

| # | Defect | Where | For |
| --- | --- | --- | --- |
| F1 | A reroll restores whole snapshots of owner and targets, undoing whatever happened in between | `attack-roll.js:9-18`, `maneuver-roll.js:6-17` | WP-014 |
| F2 | In scripts, `self` has no token id, so checking or adding a condition on it finds nothing; two tokens of one actor overwrite each other's name and id | `AnimaPrimeScriptEngine.js:6`, `:55-60`, `:108-128` | WP-022 |
| F3 | A boost serves the next strike of anyone, and any other unit's action, reactions included, clears it | `attack-roll.js:89`, `AnimaPrime.js:408-415` | WP-019 |
| F4 | A goal in the combat counts as a hostile unit that has not acted, so the hostile side can wait for it for ever | `AnimaPrimeCombatant.js:24-32`, `AnimaPrimeCombatTracker.js:297-303` | WP-016 |
| F5 | The tracker drops any unit with "goal" in its name, and breaks on a goal without it | `Handlebars.js:73-77`, `AnimaPrimeCombatTracker.js:51` | WP-036 |
| F6 | Tracker and cards show the actor's name, so numbered copies look the same | `AnimaPrimeCombatTracker.js:53` | WP-036, 038 |
| F7 | A changed disposition is handled by every client, on the combat being viewed, matching a bare token id | `AnimaPrime.js:98-106` | WP-016 |
| F8 | The action HUD finds its unit in the active scene | `AnimaPrimeActionHUD.js:55`, `AnimaPrimeCombat.js:188` | WP-039 |
| F9 | The end of combat deletes the same effects once per token of a being and fails the second time | `AnimaPrimeCombat.js:59-72` | WP-016 |
| F10 | Players see the exact numbers of a hostile goal opened from the sidebar | `actor-goal-sheet.hbs:16` | WP-034 |

### Traps in Foundry 14.371 (read in its source)

- `combatant.actor` falls back to the world actor when the token is gone. For a copy that is the actor of _all_ copies. `unitOfCombatant` answers null instead.
- `actor.token` is null for every linked actor, however its sheet was opened.
- `getCombatantsByActor` matches all copies; `getCombatantsByToken` a bare token id, which a duplicated scene repeats. Core makes one combatant per token, also of one linked actor.
- A copy inherits every field it did not change, and effects, from its base actor. That is Foundry's design; it bites when a GM edits the sidebar actor in a fight (I21).
- Switching a token between linked and unlinked in play makes it another being.

### Others' files, read as asked

`src/net/documents.mjs` and `src/scripting/README.md` do not contradict the rules: updates are grouped by document uuid, and the README asks for an id shared by tokens of one actor, which is `unit.id`. One remark: permission for a combatant whose token is gone is judged on the base actor. Harmless if WP-016 treats a null unit as out of the fight.

### Verified

- `npx eslint .` exit 0; `check:boundaries` ok; Prettier clean on the package's `.mjs` files; `npx vitest run` before the gate: 1023 tests in 20 files pass, others' uncommitted work included.
- After the gate's fixes, `tests/rules` and `tests/documents` pass (314 tests). The full run also has failures, all in `tests/scripting`, where WP-024 is being written.
- 22 mutations of the three modules before the gate, 16 of `units.mjs` after it. All caught in the end but one, harmless: `findUnit` without its check for a string, since the lookup's own error is caught.
- With the gate's method (installed 14.371 client classes in Node, imitation server) and the real `applyChanges`, its check of the answering window stubbed: a linked vehicle on two scenes and a copy move in one request; a vetoed scene, a vetoed prototype, a full veto and a refusing server all throw; a compendium twin is refused and the world actor stays; a copy is no unit once its base actor is deleted, though Foundry still gives it an actor; joined combatants as decided.
- The lint rules refuse the legacy patterns and accept the safe forms in their test; the rest of `src`, others' work included, is clean.

- The query: 26 tests in `tests/net/sides.test.mjs`, through the real `askGM`, queue, window claim and `applyChanges`; only Foundry's documents and server are replaced. Its 10 mutations are all caught. Also through the installed 14.371 client classes in Node with an imitation server: each kind of linked actor, a copy, a vetoed token, a refusing server, an owning player, a compendium uuid, a deleted base actor and a character all answer as above.

### Not verified

- Everything in Foundry: I1 to I3 of the smoke checklist, above all what the real server does with one request for the prototype and tokens of several scenes, and the lookups on a scene nobody views. The steps are below.
- `npm run check` and the build, as instructed.

### Limits and questions

- When two tokens of one linked actor disagree, a fight goes by the one that comes first in the list, until the query settles it.
- Answered by the owner, 2026-12-22: secrecy goes by side alone. An adversity that turns friendly shows its defense, exact health and exact threat; a hostile ally's are secret with no exception for an owning player, since only the GM controls allies.
- **Old worlds (WP-053):** adversities whose tokens happen to be friendly, and allies whose tokens happen to be hostile, now change sides. Linked actors whose prototype and tokens disagree (G1) will show up.

### Proposed text

- rules-spec §5: "A unit advances the goals of its own side and hampers those of the other. Sides, not raw dispositions, are compared: a neutral or secret goal is hostile. `isHampering`." In §3, methodical: "+ if the goal is on the owner's side, − otherwise".
- rules-spec §3 and §4, targets: "types are roles (Q34): a friendly adversity is an ally, a hostile ally an adversity. Several tokens of one linked actor are one target."
- foundry-migration: the traps listed above.
- `lang`: nothing now. WP-034 and 033 need "Friendly", "Hostile" and "Its tokens are on different sides".

### Steps for I1 to I3 in Foundry

The script was tried in Node on the installed client classes, except `setup`, `compendium` and `cleanup`, which create and delete documents. World with no other GM connected.

1. `npm run build`, then `npx esbuild src/documents/units.mjs --bundle --format=esm --outfile=dist/wp025-probe.mjs`. Only I1 and I2 need the probe.
2. Log in as GM, open the console, paste the script, then `wp025.modules = await import("/systems/animaprime-reboot/wp025-probe.mjs"); await wp025.setup()`.
3. **I1:** `wp025.units()` with "WP025 other" in view. Expect `wrong: []` and the beings `H1=H2, A1, A2, A3, B1, V1=V2, VU, G1=G2, GU, F1, A4`. Before step 5: it expects the sides of the setup.
4. **I2:** `await game.scenes.getName("WP025 third").activate()`, then `wp025.units()` again. Expect the same, with "WP025 third" viewed and active. Reload, paste and import again, repeat: the same.
5. **I3:** `await wp025.sides()`. Expect
   | Step               | Answer               | Writes | Changed                               |
   | ------------------ | -------------------- | ------ | ------------------------------------- |
   | linked vehicle     | friendly             | 1      | van, V1, V2 = 1                       |
   | linked goal        | friendly             | 1      | ritual, G1, G2 = 1                    |
   | linked ally        | hostile              | 1      | friend, F1 = -1                       |
   | linked adversity   | friendly             | 1      | boss, B1 = 1                          |
   | copy A1            | friendly             | 1      | A1 = 1                                |
   | copy VU            | friendly             | 1      | VU = 1                                |
   | base of the copies | friendly             | 1      | goblin = 1, no token                  |
   | character          | refused, `WrongSide` | 0      | nothing                               |
   | V1 vetoed          | failed               | 1      | van, V2 = -1; an error in the console |
   | again, no veto     | hostile              | 1      | V1 = -1                               |
6. `await wp025.compendium()`: `sameId: true`, refused with `NotFound`, 0 writes, nothing changed.
7. Player: as GM `await wp025.actor("van").update({ "ownership.default": 3 })`. In a second browser log in as a player, paste the script and run `await wp025.ask(wp025.actor("van"), "friendly")`: refused with `SideNotGM`, nothing changed.
8. On both clients `JSON.stringify(wp025.state())`, then reload both and repeat: all four equal, which also shows that the server stored what the GM's client shows.
9. `await wp025.cleanup()`, delete `dist/wp025-probe.mjs`, `npm run build`.

```js
globalThis.wp025 = {
  async setup() {
    const actor = (name, type, actorLink, disposition) => ({
      name: `WP025 ${name}`,
      type,
      prototypeToken: { actorLink, disposition },
    });
    const sources = [
      actor("hero", "character", true, 1),
      actor("goblin", "adversity", false, -1),
      actor("boss", "adversity", true, -1),
      actor("van", "vehicle", true, -1),
      actor("ritual", "goal", true, -1),
      actor("friend", "ally", true, 1),
    ];
    await Actor.implementation.createDocuments(sources);
    const [fight, other, third] = await Scene.implementation.createDocuments(
      ["fight", "other", "third"].map((n) => ({ name: `WP025 ${n}` })),
    );
    const token = (name, of, actorLink, disposition, i) => ({
      name: `WP025 ${name}`,
      actorId: this.actor(of).id,
      actorLink,
      disposition,
      x: 100 * (i + 1),
      y: 100,
    });
    await fight.createEmbeddedDocuments(
      "Token",
      [
        ["H1", "hero", true, 1],
        ["H2", "hero", true, 1],
        ["A1", "goblin", false, -1],
        ["A2", "goblin", false, -1],
        ["A3", "goblin", false, -1],
        ["B1", "boss", true, -1],
        ["V1", "van", true, -1],
        ["VU", "van", false, -1],
        ["G1", "ritual", true, -1],
        ["G2", "ritual", true, -1],
        ["GU", "ritual", false, -1],
        ["F1", "friend", true, 1],
      ].map((t, i) => token(...t, i)),
    );
    await other.createEmbeddedDocuments(
      "Token",
      [
        ["A4", "goblin", false, -1],
        ["V2", "van", true, -1],
      ].map((t, i) => token(...t, i)),
    );
    await other.activate();
    return third.id;
  },
  named: (collection, name) => collection.find((d) => d.name === `WP025 ${name}`),
  actor(name) {
    return this.named(game.actors, name);
  },
  scenes() {
    return ["fight", "other"].map((name) => this.named(game.scenes, name));
  },
  token(name) {
    return this.scenes()
      .map((scene) => this.named(scene.tokens, name))
      .find(Boolean);
  },
  /** I1 and I2: what is wrong, and which scene was viewed. */
  units() {
    const own = {
      hero: "character",
      goblin: "adversity",
      boss: "adversity",
      van: "vehicle",
      ritual: "goal",
      friend: "ally",
    };
    const wrong = [],
      ids = {};
    for (const scene of this.scenes())
      for (const token of scene.tokens) {
        const unit = this.modules.findUnit(token.uuid),
          base = token.baseActor;
        const id = token.actorLink ? base.uuid : `${token.uuid}.Actor.${base.id}`;
        const type = own[base.name.slice(6)],
          side = type === "character" || type === "ally" ? "friendly" : "hostile";
        if (unit?.id !== id || unit.token !== token || unit.side !== side || unit.role !== type)
          wrong.push([token.name, unit?.id, unit?.side, unit?.role]);
        (ids[unit?.id] ??= []).push(token.name.slice(6));
      }
    return {
      viewed: canvas.scene?.name,
      active: game.scenes.active?.name,
      wrong,
      beings: Object.values(ids).map((names) => names.join("=")),
    };
  },
  state() {
    const protos = ["hero", "goblin", "boss", "van", "ritual", "friend"].map((n) => [
      n,
      this.actor(n).prototypeToken.disposition,
    ]);
    const tokens = this.scenes().flatMap((scene) =>
      [...scene.tokens].map((t) => [t.name.slice(6), t._source.disposition]),
    );
    return Object.fromEntries([...protos, ...tokens]);
  },
  /** One change of side: the raw answer, how many writes this page sent, and every disposition that changed. */
  async ask(actor, side) {
    const before = this.state(),
      { emit } = game.socket;
    let writes = 0;
    game.socket.emit = function (event, ...rest) {
      if (event.startsWith("modifyDocument")) writes += 1;
      return emit.call(this, event, ...rest);
    };
    const data = { actor: actor.uuid ?? actor, side };
    const answer = await game.users.activeGM
      .query("animaprime-reboot.changeSide", { id: foundry.utils.randomID(), data }, { timeout: 10000 })
      .catch((error) => String(error))
      .finally(() => {
        game.socket.emit = emit;
      });
    const changed = Object.entries(this.state())
      .filter(([name, value]) => value !== before[name])
      .map(([name, value]) => `${name}=${value}`);
    return `${JSON.stringify(answer)} writes ${writes} changed ${changed.join(" ") || "nothing"}`;
  },
  async sides() {
    const out = {},
      own = (name) => this.token(name).actor;
    out["linked vehicle"] = await this.ask(this.actor("van"), "friendly");
    out["linked goal"] = await this.ask(this.actor("ritual"), "friendly");
    out["linked ally"] = await this.ask(this.actor("friend"), "hostile");
    out["linked adversity"] = await this.ask(this.actor("boss"), "friendly");
    out["copy A1"] = await this.ask(own("A1"), "friendly");
    out["copy VU, already friendly at base"] = await this.ask(own("VU"), "friendly");
    out["base of the copies"] = await this.ask(this.actor("goblin"), "friendly");
    out["character"] = await this.ask(this.actor("hero"), "hostile");
    const hook = Hooks.on("preUpdateToken", (token) => token.name !== "WP025 V1");
    out["V1 vetoed"] = await this.ask(this.actor("van"), "hostile").finally(() => Hooks.off("preUpdateToken", hook));
    out["again, no veto"] = await this.ask(this.actor("van"), "hostile");
    return out;
  },
  async compendium() {
    const pack = await foundry.documents.collections.CompendiumCollection.createCompendium({
      label: "WP025",
      type: "Actor",
    });
    const twin = await pack.importDocument(this.actor("van"), { keepId: true });
    const answer = await this.ask(twin, "friendly");
    await pack.deleteCompendium();
    return { sameId: twin.id === this.actor("van").id, answer };
  },
  async cleanup() {
    for (const [cls, collection] of [
      [Scene, game.scenes],
      [Actor, game.actors],
    ])
      await cls.implementation.deleteDocuments(collection.filter((d) => d.name.startsWith("WP025 ")).map((d) => d.id));
  },
};
```

## Gate

**Verdict on the code (2026-12-22, working tree on `a8e288b`): pass with follow-ups.** The rules, identities and guards hold. `changeSide` does not: it reports success when nothing, or half, was written (F1), and can write to the wrong actor (F2). Nothing calls it yet; fix F1 to F3 before anything does. The Foundry part (I1 to I3) is not done. `hasSecretDefense` was judged by the owner's new rule: secret while hostile, visible while friendly.

### Checks run

| Check | Result |
| --- | --- |
| Lint, boundaries, Prettier on the package's files; `npm run test` | Clean; 1023 tests in 20 files pass, others' uncommitted work included |
| 5 types × 4 dispositions: side and role | As the owner decided |
| `units.mjs` on the **installed 14.371 client classes**, loaded in Node (real documents and `modifyBatch`; canvas and UI stubbed, server imitated) | Linked, unlinked, repeated token ids, missing token, missing actor: right. 32 hostile inputs to `findUnit`: always null |
| `changeSide` on the same classes, two scenes, none viewed | Operations accepted as written; prototype and linked tokens move, copies stay; a copy moves alone |
| Turn order with units built as "What later packages call" says, any side change at any moment, one round, with and without `settle` | 55 608 states: no lock, no second turn, the right unit waits, Q20, Q24 and Q26 hold |
| Lint guard on the legacy lines listed above, and on 41 lines of my own | F5 |
| 38 mutations of `sides`, `targets`, `units` | 33 caught, 2 survivors harmless, 3 in F7 |

### Findings

**F1 · `changeSide` resolves although the change was refused or only half made.** Medium.

| Case | What happened | `changeSide` |
| --- | --- | --- |
| A `preUpdateToken` hook vetoes the tokens of one scene | Prototype hostile → friendly, those tokens stay hostile | resolves |
| A hook vetoes everything | Nothing changes | resolves |
| The server refuses (a player who does not own the actor) | Nothing changes; Foundry shows its own notification | resolves |

Cause: `modifyBatch` drops vetoed parts silently, and the server answers a refused batch with one error per operation, which the client shows and skips (`client-backend.mjs`, `#handleModifyDocumentBatch`; `server-backend.mjs`). The documentation of `modifyBatch` says otherwise and is wrong. There is also no deadline. Expected: it throws, as `applyChanges` does. A way out: `units.mjs` returns the list of `{ document, update }`, and a handler in `src/net` passes it to `applyChanges`. A player who _owns_ the actor is not refused: Foundry lets owners change dispositions, with or without this function.

**F2 · On an actor inside a compendium, `changeSide` changes the world actor with the same id.** Medium. The operation carries no `pack`. Adventures and "keep document IDs" create such twins. Reproduced: world and compendium vehicle with one id, `changeSide(compendiumActor, "friendly")` → the world one turns friendly, the compendium one stays, no error. Without a twin it throws "does not exist". Expected: refuse, or write to the pack.

**F3 · A copy whose base actor was deleted remains a unit until the page is reloaded.** Medium-low. Foundry keeps the copy's actor in memory. Reproduced: read the unit of A1, delete the adversity in the sidebar → `unitOfToken` and `unitOfCombatant` still return it; after a reload both return null. So clients disagree about who is in the fight, and what is written to it changes nothing on the client. The comment of `unitOfToken` promises null, and `goalsInFight` does skip it. Expected: null when `token.baseActor` is.

**F4 · In v14 an active effect can change a side.** For WP-016. An effect on `token.disposition` alters `token.disposition` without an update of the token. The unit does change side (a charm card could use this), but no `updateToken` hook runs when it starts or expires, so `settle` must also follow effect changes; and `changeSide` against such an effect resolves and does nothing.

**F5 · The lint guard misses writes of a disposition and fights found by what is viewed.** Low. It catches most of the listed legacy lines. These pass:

- `token.update({ disposition })` and `actor.update({ "prototypeToken.disposition": … })`: the very lines of G1 and G2 (`AnimaPrimeVehicleSheet.js:25`, `AnimaPrimeGoalSheet.js:56`);
- `game.combats.active`, `game.combats.viewed`, `game.combat`, `ui.combat.viewed`: T3 and F7 in another shape, and WP-016 and 036 will be tempted;
- `canvas.tokens.get`, `.placeables`, `.controlled`; `game.canvas.scene`; the deprecated `getCombatantByToken` and `getCombatantByActor`;
- `owner.id`, `baseActor.id`, `token.id`; and `({ actorId })`, `({ viewed }) = game.scenes`, although destructured dispositions are caught.

Worth adding: the first three groups. It also refuses legitimate lines: `actor.id` as `_id` of an update or in a DOM id, `game.actors.get` of a world actor, `canvas.scene` in a HUD, `changed.disposition` in the hook WP-016 needs. A commented exception is acceptable. `units.mjs` is exempt from the whole rule, so also from the bans on `new Function` and timers.

**F6 · The recipe for WP-016 does not say how to join two combatants of one being.** Low. `hidden` and `defeated` live on the combatant, which `distinctUnits` drops. Taking the first: H1 hidden, H2 visible → the character cannot act and the hostile side opens the round. A being is hidden only when all its combatants are; `defeated` needs the same decision. The roadmap's "match by token" for WP-016 should become "by `unit.id`", which also cures the second turn of a combatant deleted and added again.

**F7 · Test gaps.** `findUnit` without its check for "Token" passes the tests, though a combatant's or item's uuid also leads to something with an `.actor`; `concreteOnly`; the `await` in `changeSide`.

### Smoke matrix

Every legacy defect of the table has a row that would show it. Missing or too narrow:

- I3: also with a hook that vetoes one token, as a player, and from a compendium sheet (F1, F2).
- New, WP-016: end a fight in which one being has two combatants; effects are cleaned once, without an error (legacy F9).
- New, WP-016: delete the adversity in the sidebar while A1 is in the fight, with a second client that reloads (F3).
- New, WP-022: a script that adds and checks a condition on `self`, and on two tokens of one actor (legacy F2).
- I9: also with one of the character's two combatants hidden (F6).
- I13: "mid-round" should name before, during and after the unit's own turn, with two GMs connected (legacy F7), and by an effect that expires (F4).

### Not verified

- Anything in a running Foundry or against its real server: I1 to I3, hooks on several clients, sheets, permissions.
- What the server does with a write to a copy whose base actor is gone (F3).
- Read only: owners may update tokens and prototypes; Foundry's world setting for prototype token overrides replaces the disposition of prototypes when a world loads, so a tokenless linked actor would fall back to it.

### Foundry part (2026-12-22, Foundry 14.371)

**I1, I2 and I3: pass.** Same build as WP-026's third gate: HEAD (`2e8ea10`) plus the fix of WP-026. A GM and a player in Chrome, no modules.

- **I1, I2:** `wrong: []` and the expected beings `H1=H2, A1, A2, A3, B1, V1=V2, VU, G1=G2, GU, F1, A4`, with a scene of the fight in view, with "WP025 third" viewed and active, and again after a reload.
- **I3:** all ten rows as expected, answer, one write each and changes. The veto: failed, van and V2 changed, V1 not, "Only 2 of 3 documents were written" in the console. Compendium twin with the same id: `NotFound`, 0 writes, world actor untouched. An owning player: `SideNotGM`, 0 writes, nothing changed.
- `state()` was the same on both pages, before and after both reloaded. So one request for the prototype and the tokens of two scenes is stored completely.

**The setup script has a fault of its own.** It takes the created scenes in the order it asked for them, but **Foundry 14.371 returns documents created together in any order**: in 7 to 9 of 12 runs with 3 scenes, 6 actors, 6 tokens or 6 items it differed. In the first run A4 and V2 landed on "WP025 third", the scene that was to be viewed. I ran a copy that finds the scenes by name. Cause: the server creates the ids in parallel and lists each document as its id is ready (read). Nothing in `src` at HEAD creates several documents at once. WP-014, 016 and 017 must not count on the order; it belongs into `docs/foundry-migration.md`.

**Not verified:** a second GM, and what happens in a fight (I4 and later).

## Acceptance by the orchestrator

2026-12-22, code only. Code gate passed with follow-ups; F1 to F3 and F5 to F7 fixed by the lead, reviewed by the orchestrator, not gated again. The function `changeSide` was then renamed `sideChanges`, since it writes nothing; above, the old name means it. The query keeps the name `changeSide`. Open: the query in `src/net`, and rows I1 to I3 in Foundry. Nothing here has run in Foundry.

2026-12-22: accepted, and observed in Foundry 14.371 with a GM and a player. Closed.
