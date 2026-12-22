# WP-014 · Action pipeline: roll, reroll, commit

| | |
|---|---|
| **Lead** | lead-engine |
| **State** | built, checks pass; waiting for the gate and for Foundry (K1 to K6) |
| **Base commit** | `5d552d1` |
| **Branch** | shared working tree on `main`; the orchestrator commits |
| **Depends on** | WP-010, 013, 023, 024 (done); WP-015, 025 (code in, Foundry part open) · **Blocks** WP-016 (partly), 019, 022, 032, 037, 039, 040 |

## Goal

A unit uses a card and the result lands on the sheets. One path for skill checks and all seven action types, for the GM and for players: the player's
client sends choices, the GM's client checks, rolls, pays, posts the card and applies it. It is the first time that the rules, the query channel and the
chat cards work together, and nearly everything left in the engine and the interface waits for it.

## Read first

- `docs/rules-spec.md` §1 to §7 and §9, above all "Order of an action" in §4; Q3, Q9, Q28, Q29, Q37, Q38, Q40
- `docs/architecture.md` §2 and §6 · ADR-0007, ADR-0008 · `src/net/README.md`
- What other packages left for this one: WP-010 "For WP-014"; WP-015 "For other packages"; WP-023 "Order for WP-014"; WP-024 second half, "Open" items 13 to 20; WP-025 "What later packages call"
- Legacy: `reference/legacy-v11/` rolls and dialogs as cited in those files and in `docs/legacy-analysis.md` D1 to D6, D18

## Scope

**In**

1. Queries on the GM's client: use an action, make a skill check, reroll, commit. Entry point in `src/net` (for example `use-action.mjs`).
2. Checks before anything is spent: a GM's or owner's request; the item belongs to the unit; charge; dice within budget; targets (none, too many, wrong kind, over `MOST_TARGETS`); completed goals; styles.
3. The field that marks *the* basic maneuver, set on one card in each basic pack, and the rule on styles in `src/rules/maneuver.mjs` (ROADMAP, WP-014).
4. Payment at the roll, the card as `pending` or `committed`, reroll, commit, wounds and all they take.
5. An injected `chooseOptions(context)`, with a minimal DialogV2 until WP-037. It shows no player an enemy's defense or the total needed.
6. A way to start an action before there are sheets: a function on the system's API, enough for the console and for WP-032, 036 and 039 to call. Reroll and commit buttons on a pending card, plain, for whoever may press them.

**Out:** running scripts (WP-022), arming boosts and what they add (WP-019), the turn (WP-016), looks (WP-037, 038), 3D dice (WP-044), GM tools to undo or cancel (WP-040).

**Files:** `src/net` (new files, `queries.mjs`, `documents.mjs`), `src/documents`, `src/rules`, `src/data`, `src/apps`, `templates/`, `src/animaprime.mjs`, `packs-src`, their tests, own keys in `lang/`.
**Not** `src/net/connection.mjs`, `logic.mjs`, `README.md`, `tests/net/logic.test.mjs` nor `ANIMAPRIME.Connection.*` while WP-026 is open; hand in text for the README instead.

## Acceptance

- [ ] `npm run check` passes
- [x] For fixed faces, each action type and the skill check gives exactly the outcome of the rules, and what is written matches rules-spec §4 step by step (tests on plain data, with the cases of WP-023)
- [ ] A repeated request, reroll or commit changes nothing the second time, also after the GM's memory of ids is lost (test, and observed)
- [ ] At most one write for each affected document and one message, in one `applyChanges` call (test, and observed)
- [x] Refusals spend nothing and say why, in both languages
- [ ] Observed in Foundry as GM and as player: each action type; a strike at several targets; reroll and commit; a wound that takes all momentum; a player cannot commit or reroll for a unit that is not theirs, nor through a message of their own

## Decisions and context

By the orchestrator, 2026-12-22:

- **One request while there are no scripts.** With no `before`, paying the charge together with the roll gives the same result as rules-spec §4, so nothing is written until the player has chosen, and closing the dialog costs
  nothing. Describe, without building it, how WP-022 adds a first request for cards that have a `before`, and shape the code so that it fits.
- **The turn** is one injected check, "may this unit act now", that says yes until WP-016 fills it. The same for "which boost is armed" (none, until WP-019). No placeholder rules beyond that.
- **Use limits** are counted from WP-016 on, because they need the turn, the round and the fight. Leave the place for the check.
- **Boosts, reactions, extras and powers** pay and post their card here. The text on the card is their effect until WP-022.
- **A pending card** may be rerolled or committed by the owner of its unit and by the GM, so a player who leaves does not block it.
- A goal completed while a roll on it is pending takes nothing from it, without a refund (told to the owner).
- Edge dice are rolled against each target and paid once (Q40). The GM is told when dice are cut by the technical limit.
- Read the target's defense again at a reroll. Store `settleStrike` records as soon as no reroll can follow. A card counts only if `message.author.isGM`.
- The entry stays under 60 kB and does not import `src/scripting` (architecture §6).
- The owner has not yet answered whether threat dice may show on a strike card. Leave them as they are.

---

## Plan

Done by the lead, without workers: the parts hang on one another.

**Modules**

| File | What | Foundry? |
|---|---|---|
| `src/rules/` | Who may choose a style, who may reroll, what a maneuver gives, what conditions change in a defense, where wounds stop | no |
| `src/net/action-checks.mjs` | What speaks against an action before anything is chosen; asked on both clients | no |
| `src/net/action-logic.mjs` | The decision: beings, card, choices and faces go in; card record, changes for each being and notices come out. Use, reroll and commit | no |
| `src/net/beings.mjs` | A unit as plain numbers, and changes back into updates and deleted effects | yes |
| `src/net/use-action.mjs` | The four handlers: fetch, call the logic, write once | yes |
| `src/documents/units.mjs` | The unit an action names, which may act without a token | yes |
| `src/apps/play.mjs`, `action-options.mjs`, `templates/dialogs/` | The player's end: check, ask for the choices, send, show the answer; the buttons of a pending card | yes; what the dialog holds is pure |

**Queries.** Each answers `{ message, state, notices }`: the uuid of the card, its state, and what the player should be told.

| Query | Takes | A repeat is known by |
|---|---|---|
| `useAction` | `{ unit, item, targets: [{ unit, …choices }], style }` | the message, whose id is that of the request |
| `checkSkill` | `{ unit, item or null, difficulty, help }` | the same |
| `rerollCard` | `{ message, rerolls }`: which roll the player saw | the card has more rerolls by now: it is answered as it is |
| `commitCard` | `{ message, rerolls }` | the card is committed. A roll the player has not seen is refused |

**Running pools.** Owner and targets are held by the id of their being, so a strike at itself works on one set of numbers. What comes out is one update for each being, with the
fields that changed and nothing else.

**How `before` fits in later (WP-022).** `prepareAction` takes the beings as they are and does not care who changed them. A card with a `before` gets a request ahead of this one: it checks the same gates
(`checkAction`), pays the charge, runs the script, and leaves a card in a state of its own, which holds what the script gave to the roll and lists the charge as paid. `useAction` then names that card instead
of making one, and `prepareAction` is told not to take the charge again. Cancelling the dialog leaves that card, so the script is not run anew. Scripts `after` go where the outcomes are applied (`applyOutcome`).

## Result

### What there is

- **`useItem(item, options)` and `checkSkill(actor, options)`** on `game["animaprime-reboot"]`, for the console, macros and the later interface. Options: `token` (which token acts), `targets` (instead of those the user marked) and
  `choices` (instead of asking). They answer with `{ message, state, notices }`, or null when nothing came of it; the user has read why.
- **All seven action types and the skill check**, reroll and commit, with everything a wound takes. A plain dialog, and buttons on a card that waits.
- **The mark `basicManeuver`** on both basic maneuvers of the packs. Styles are refused for every other maneuver and for everyone but characters.
- The decision is `action-logic.mjs`: plain numbers in, card and changes out. The handlers in `use-action.mjs` fetch, ask it and write once.

### Decisions on the way

- **The acting unit** is named by its token, or by its actor when it acts without one. Of a linked actor the token in a fight is taken, else any. The world actor of unlinked copies cannot act: its numbers are not theirs. A character always can, so
  that a skill check works before there is any scene. A player with a character whose tokens are unlinked must therefore act from the token's own sheet.
- **Pools are read as they are stored,** without active effects, because they are written back: an effect that adds a strike die would otherwise be written into the pool each time. Defense, power scale and maximum wounds count with effects.
- **Hidden targets** do not exist for a player: the refusal is the same as for a token that is not there.
- **Reroll and commit name the roll they mean** by `rerolls`. Two clicks, or the owner and the GM at once, spend one reroll; nobody commits a roll they have not seen.
- **A reroll is refused** when a target is gone or its goal was completed meanwhile, because there is nothing left to roll against. It spends nothing, and the commit still works for the rest.
- **The last reroll commits at once,** as a roll without rerolls does.
- **Conditions given by an item** end with the item, not with a wound or a roll: the effect is part of the card. An effect that also holds something else, such as *dead*, loses only the condition.
- **Limits against nonsense**, no rule: 99 bonus dice and 99 extra successes chosen, 200 letters of damage type.

### Size: the entry is at its limit

Production build of the entry, measured in a scratch folder: **59,987 bytes** of 60,000 (59,981 at the last run; 38,003 at `5d552d1`), the unfinished WP-026 included. The next line of code breaks the budget, before there is a sheet, a tracker or a HUD.
**Recommended, before WP-016 or 031:** load what only the GM's client runs on demand, as architecture §6 already has it for the scripts. The code is cut for it: a player's page needs `action-checks.mjs` but not `use-action.mjs` or `action-logic.mjs`.
Tried in the scratch folder with esbuild's `splitting` and one dynamic `import()`: 51.8 kB for everyone and 10.5 kB for the GM. It changes `tools/build.mjs` and the budget table, so it is the orchestrator's to decide.

### Verified

- `npm run lint`, `format:check`, `check:boundaries`, `check:i18n`: clean. `npx vitest run`: 36 files, 1875 tests pass, the unfinished work of others included.
- WP-023's cases on plain data: wounded by its own action, wounded while pending, two pending rolls in both orders, a strike at itself with and without a hit, two tokens of one being, wounds without limit, a goal completed meanwhile.
- The whole channel with imitated documents: one write for each request, repeats under the same id also after the modules were loaded anew, refusals without a write, forged messages.
- **With the installed client classes of 14.371 in Node**, an imitation server in place of the real one: actors, unlinked copies, effects, items, messages and `modifyBatch` are Foundry's. Every action type, a strike at two copies, reroll, commit, refusals, a strike at itself. The numbers in K1 and K4
  below come from there. This is not Foundry: no server, no permissions of the server, one page, no canvas.
- Real dice: the installed `Die#randomFace()` gives whole faces from 1 to 6.
- The dialog's template with the installed Handlebars: names and damage types are escaped.
- 80 mutations in a scratch copy whose unchanged control passes. 11 went unnoticed at first (9, then 2 of those again after the first repair); tests were added or code simplified, and none is missed now.

### Not verified

- Anything in Foundry: the dialog on screen, the buttons, targets on the canvas, two clients, reloads (K1 to K6 below). `npm run check` as a whole, because the build was in use.
- `gmOnlyFields` was read in the server's code, not run: on creation by a player the mark is dropped, on an update by a player the whole update is refused.
- Many targets with full pools: up to 100 times 200 dice are possible, which makes a message of about 60 kB. Nothing in play comes near.

### For other packages

- **WP-016:** pass `mayActNow(unit, item)` to `actionQueries({ … })`; it answers null or `{ key, data }`. Use limits belong in the same place. The defeat mark, and whether a fallen unit may act or be aimed at, are not checked yet. Reuse
  `writesFor` for changes to beings.
- **WP-019:** `armedBoost(unit)` answers `{ item, name }` or null, and lands on the card. Cancel and refund read `charge` and the dice of the pool.
- **WP-022:** the Plan says where `before` and `after` go. A card's own bonus dice, factor for the ability dice, ignored resistance and extra wounds are already inputs of the rules; `readChoice` and `recordStrike` are where they enter.
- **WP-032, 036, 039:** call `useItem(item, { token })` with the token of the sheet or HUD. Nothing else is needed.
- **WP-035:** show the mark `basicManeuver` to the reader and never offer it for editing.
- **WP-037:** replace `chooseOptions(options)`; what it gets and gives is in `action-options.mjs`. It gets no defense or difficulty. To show the total needed where that is allowed, add it to `optionsOf` behind `hasSecretDefense`.
- **WP-038, 044:** buttons are `[data-card-action]`. A card has no `rolls`, so nothing animates dice yet.
- **WP-017, 053:** copies of the basic maneuver that actors already have lack the mark, and so does one a player drags from the compendium themselves. Let the GM's client set it, or have actors receive their basic cards from there.

### For the owner

1. **Damage type and extra successes** can be changed by the player in the dialog for each target, as in the old system. The card shows the extra successes, but not that the damage type was changed. Should it?
2. **Supportive on oneself:** the rules only ask for a character, ally or vehicle as the target, so a character can support itself and get +1 strike die, the same as *aggressive*. Allowed until you say otherwise.
3. **A hidden unit that acts** posts its card with its name for everybody. Is that right, or should the name stay hidden?

### Text for `src/net/README.md`

For the table of files, once WP-026 is closed:

```
| `use-action.mjs` | The queries `useAction`, `checkSkill`, `rerollCard`, `commitCard`: fetch, ask the logic, write once |
| `action-checks.mjs` | What speaks against an action before anything is chosen; asked on both clients. No Foundry |
| `action-logic.mjs` | What an action costs and does, from plain numbers and faces. No Foundry; the place for every such decision |
| `beings.mjs` | Units as plain numbers, and changes back into updates |
| `sides.mjs` | The query `changeSide` |
```

and in the example of "Asking": `await askGM("useAction", { unit: token.uuid, item: item.uuid, targets: [{ unit, strikeDice: 1 }] }, { id })`.

### Steps for Foundry (K1 to K6)

A world with this system, a GM and one player in two browser profiles, and a second player for K5 if possible. `documentTypes` changed, so restart the world after `npm run build`. Paste the script on every page, again after each reload.
In `nums()` a being is: strike, charge, focus, threat, edge, guard, wounds, rerolls, conditions; the goal: progress, completed.

1. As GM: `await wp014.setup(game.users.getName("<player>").id)`. Expect `H1: 6 9 2 0 2 0 0 0 supported`, `A1` and `A2`: `2 0 - 1 0 1 0 0 shielded`, `G1: 1 false`. All dice now show 5.
2. **K1:** as the player `await wp014.types()`. Expect, row by row, and in the log one card for each `createChatMessage`:

   | Row | State | Changed | Seen |
   |---|---|---|---|
   | trait | committed | nothing | 1 message |
   | move | committed | H1 `12 9 2 0 0 0 0 0`, G1 `2 false` | 1 message, 1 effect deleted, 2 actors |
   | dance, reckless | refused: only the basic maneuver has styles | nothing | nothing |
   | dance | committed | H1 `15 9 2 0 0 0 0 0` | 1 message, 1 actor |
   | slash | committed | H1 `12 8 1 0 0 0 0 0`, A1 and A2 `2 0 - 4 0 0 0 0 shielded` | 1 message, 3 actors |
   | aim | committed | H1 `8 8 1 0 0 0 0 0`, G1 `0 true` | 1 message, 2 actors |
   | aim | refused: the goal is completed | nothing | nothing |
   | slash | refused: needs a target | nothing | nothing |
   | power, boost, reaction, extra | committed | H1 charge 7, 6, 5, 4 | 1 message, 1 actor each |

   `cleanup()` and `setup()` as GM, then `types()` as GM: the same.
3. **K2:** `wp014.face()` as GM for real dice. As the player mark A1 and A2 on the canvas, then `await wp014.api.useItem(wp014.item("slash"))`. Two groups of fields; nowhere "4", "5" or "6" as a defense. Choose something for each, *Use*: the
   card has the dice chosen, the targets are released. Again, with G1 marked and *aim*, with nothing marked and *power*, with *trait*. Open one and close it: `nums()` as before, no card.
4. **K3:** `useItem(wp014.item("move"))` shows styles; with A1 marked, *methodical* and *supportive* cannot be chosen. `useItem(wp014.item("dance"))` shows none. Drag *Basic Maneuver* from the compendium onto the hero, once as GM and once as the player, and note
   `system.basicManeuver` of each copy.
5. **K4:** as GM `wp014.face(1); await wp014.prepare()`: H1 `… 3 1 0 0 2`, that is 3 threat, 1 edge die, 2 rerolls. As the player `r = await wp014.strike()`: pending, H1 lost 3 strike dice, 1 charge and the edge die, A2 its guard die. Both pages show two buttons on the card, a second player none.
   As GM `wp014.face(5)`; the player presses *Roll again*: 1 reroll left, one actor and one message written. Then on the player's page, `message = r.answer.message`:
   - `await wp014.step("again", () => wp014.ask("rerollCard", { message, rerolls: 0 }))`: pending, nothing changed;
   - `… "commitCard", { message, rerolls: 0 }`: `ANIMAPRIME.Refusal.RolledAgain`;
   - *Accept*: A2 `0 0 - 0 0 0 1 0`, its counter 0, no condition; one actor, one effect deleted, one message. The buttons are gone on both pages;
   - `… "commitCard", { message, rerolls: 1 }`: committed, nothing changed. Reload the GM's page and repeat: the same.
   - Repeat a use after a reload: `id = foundry.utils.randomID(); data = { unit: wp014.token("H1").uuid, item: wp014.item("extra").uuid }`, `await wp014.ask("useAction", data, id)`, reload the GM, ask again: the same card, charge paid once.
   - As GM let A1 strike the hero: `await wp014.step("claw", () => wp014.api.useItem(wp014.token("A1").actor.items.get(wp014.id("claw")), { token: wp014.token("A1"), targets: [wp014.token("H1")], choices: { targets: [{}] } }))`: H1 `0 … 0 0 0 1 …`: strike dice and threat 0, one wound.
6. **K5:** as the player, `ask("useAction", { unit: <A1>, item: <its claw>, targets: [] })`: `ANIMAPRIME.Query.NotOwner`. As the second player, `rerollCard` and `commitCard` for a card that waits: the same. As the player, copy such a card as one's own:
   `own = await ChatMessage.implementation.create({ ...(await fromUuid(message)).toObject(), _id: undefined, author: game.user.id })`, then `commitCard` with `own.uuid`: `ANIMAPRIME.Query.NotFound`. `nums()` never changes.
7. **K6:** as GM reopen the goal (`wp014.token("G1").actor.update({ "system.completed": false })`), `prepare()`. The player uses *move* as *methodical* at G1; the GM sets `completed: true`; *Accept*: a notice, and G1 does not change, the hero gets the dice. Then a strike at A2 that waits;
   the GM deletes token A2: *Roll again* is refused with a text, *Accept* tells that A2 is gone. Last a maneuver that waits while the GM deletes H1: the player has no buttons after a reload and is refused; the GM can accept.
8. As GM `await wp014.cleanup()`.

```js
globalThis.wp014 = {
  api: game["animaprime-reboot"],
  id: (name) => `wp014${name}`.padEnd(16, "0"),
  /** What `setup` creates; ids are fixed, so every page finds them. */
  data(player) {
    const { id } = this, img = "icons/svg/sword.svg";
    const item = (name, type, system) => ({ _id: id(name), name: `WP014 ${name}`, type, img, system });
    const token = (name, actor, actorLink, disposition, x) =>
      ({ _id: id(name), name, actorId: id(actor), actorLink, disposition, x: 100 * x, y: 100, texture: { src: img } });
    const gain = { r1: 0, r2: 0, r3: 1, r4: 1, r5: 1, r6: 2 };
    return {
      actors: [
        { _id: id("hero"), name: "WP014 hero", type: "character", ownership: { default: 0, [player]: 3 },
          prototypeToken: { actorLink: true, disposition: 1 },
          system: { strikeDice: 6, chargeDice: 9, actionDice: 2, threatDice: 0, edgeDice: 2, defense: 4, health: { value: 0, max: 3 } },
          effects: [{ _id: id("sup"), name: "Supported", img, statuses: ["supported"] }],
          items: [
            item("slash", "strike", { roll: "2d+1", sdl: 3, targets: 2, damage: "fire", cost: 1 }),
            item("move", "maneuver", { roll: "3d", gain, basicManeuver: true }), item("dance", "maneuver", { roll: "3d", gain }),
            item("aim", "achievement", { roll: "2d", sdl: 4 }), item("trait", "skill", { rating: 3 }),
            ...["power", "boost", "reaction", "extra"].map((type) => item(type, type, { cost: 1 })),
          ] },
        { _id: id("gob"), name: "WP014 goblin", type: "adversity", prototypeToken: { actorLink: false, disposition: -1 },
          system: { defense: 4, strikeDice: 2, threatDice: 1, guardDice: 1, counter: { value: 3 }, health: { value: 0, max: 3 } },
          effects: [{ _id: id("shi"), name: "Shielded", img, statuses: ["shielded"] }],
          items: [item("fire", "resistance", { rating: 1 }), item("claw", "strike", { roll: "3d", targets: 1 })].map((one) => ({ ...one, name: one.name.replace("WP014 fire", "Fire") })) },
        { _id: id("gate"), name: "WP014 gate", type: "goal", prototypeToken: { actorLink: true, disposition: 1 }, system: { difficulty: 8, progressDice: 1 } },
      ],
      scene: { _id: id("scene"), name: "WP014", tokens: [token("H1", "hero", true, 1, 1), token("H2", "hero", true, 1, 2),
        token("A1", "gob", false, -1, 3), token("A2", "gob", false, -1, 4), token("G1", "gate", true, 1, 5)] },
    };
  },
  /** GM. */
  async setup(player) {
    const { actors, scene } = this.data(player);
    await Actor.implementation.createDocuments(actors, { keepId: true });
    await Scene.implementation.create(scene, { keepId: true, keepEmbeddedIds: true });
    this.face(5);
    return this.nums();
  },
  /** GM: every die shows this from now on. `face()` gives chance back. */
  face(value) {
    this.chance ??= CONFIG.Dice.randomUniform;
    CONFIG.Dice.randomUniform = value ? () => 1 - (value - 0.5) / 6 : this.chance;
  },
  token(name) { return game.scenes.get(this.id("scene")).tokens.get(this.id(name)); },
  item(name) { return this.token("H1").actor.items.get(this.id(name)); },
  /** Strike, charge, focus, threat, edge, guard, wounds, rerolls, conditions; of the goal progress and whether it is completed. */
  nums() {
    return Object.fromEntries(["H1", "A1", "A2", "G1"].map((name) => {
      const { type, system: s, statuses } = this.token(name).actor;
      if (type === "goal") return [name, `${s.progressDice} ${s.completed}`];
      return [name, [s.strikeDice, s.chargeDice, s.actionDice ?? "-", s.threatDice, s.edgeDice, s.guardDice, s.health.value, s.reroll, ...statuses].join(" ")];
    }));
  },
  /** One row for each step: what was answered, and the numbers that changed. Counts what this page sees being written. */
  async step(name, run) {
    const before = this.nums(), seen = {}, hooks = [];
    for (const hook of ["updateActor", "updateChatMessage", "createChatMessage", "deleteActiveEffect", "updateActiveEffect"]) {
      hooks.push([hook, Hooks.on(hook, () => { seen[hook] = (seen[hook] ?? 0) + 1; })]);
    }
    const answer = await run();
    for (const [hook, number] of hooks) Hooks.off(hook, number);
    const changed = Object.entries(this.nums()).filter(([key, value]) => value !== before[key]).map(([key, value]) => `${key}: ${value}`);
    const row = { name, state: answer?.state ?? "refused", changed, seen: Object.entries(seen).map((one) => one.join(" ")).sort() };
    console.log(JSON.stringify(row));
    return Object.assign(row, { answer });
  },
  /** Player or GM, with every die at 5. */
  async types() {
    const { api } = this, [H1, A1, A2, G1] = ["H1", "A1", "A2", "G1"].map((name) => this.token(name));
    const use = (name, targets = [], choices = {}) => this.step(name, () => api.useItem(this.item(name), { token: H1, targets, choices }));
    await use("trait", [], { difficulty: 3, help: true });
    await use("move", [G1], { style: "methodical" });
    await use("dance", [], { style: "reckless" });
    await use("dance");
    await use("slash", [A1, A2], { targets: [{ strikeDice: 2 }, { strikeDice: 1, focusDice: 1, damage: "" }] });
    await use("aim", [G1], { targets: [{ strikeDice: 4 }] });
    await use("aim", [G1], { targets: [{}] });
    await use("slash", [], { targets: [] });
    for (const name of ["power", "boost", "reaction", "extra"]) await use(name);
  },
  /** Asks the GM's client directly, as a repeated or a dishonest request would. A row for `step` needs `state`. */
  async ask(query, data, id = foundry.utils.randomID()) {
    const { value, refused, failed } = await game.users.activeGM.query(`animaprime-reboot.${query}`, { id, data }, { timeout: 10000 });
    return value ?? { state: refused?.key ?? (failed ? "failed" : "nothing") };
  },
  /** GM: gives the hero rerolls and makes the second goblin easy to wound. */
  async prepare() {
    await this.token("H1").actor.update({ "system.reroll": 2, "system.strikeDice": 6, "system.threatDice": 3, "system.edgeDice": 1 });
    await this.token("A2").actor.update({ "system.guardDice": 1 });
    return this.nums();
  },
  /** The strike of K4, at A2. */
  strike(options) {
    const { api } = this;
    return this.step("strike", () => api.useItem(this.item("slash"), { token: this.token("H1"), targets: [this.token("A2")], choices: { targets: [{ strikeDice: 3 }] }, ...options }));
  },
  /** GM. */
  async cleanup() {
    this.face();
    await ChatMessage.implementation.deleteDocuments(game.messages.filter(({ system }) => String(system?.unit).includes("wp014")).map(({ id }) => id));
    await game.scenes.get(this.id("scene"))?.delete();
    await Actor.implementation.deleteDocuments(["hero", "gob", "gate"].map(this.id));
  },
};
```

## Gate

**Verdict: pass with follow-ups, for the code without Foundry** (lead-quality, 2026-12-22, uncommitted files on `19d3518`). **Nothing has to be fixed before the commit.** Before the package is accepted: F1, the entry's size (F2), and K1 to K6 in
Foundry, which stay open.

**Checks run**

| Check | Result |
|---|---|
| Shared tree: `lint` · `format:check` · `check:boundaries` · `check:i18n` · `test` | clean, 432 keys × 2, 36 files, 1879 passed. No build there, `dist/` was in use |
| `npm run check` whole, build and packs included, in a scratch copy of HEAD with only this package's files and keys | passes: 35 files, 1720 tests. So the package can be committed without WP-028 |
| Production build of the entry, in the scratch folder | **59,981 bytes of 60,000** |
| Second implementation of mine, from the text of rules-spec §1 to §7 and §9, against `action-logic.mjs` | 3 seeds, 60,000 random sequences, about 218,000 uses, 15,000 rerolls, 16,500 commits: costs, dice, refusals and every number equal. With pending rolls in any order, changes and deletions in between, goals completed meanwhile, units that aim at themselves. A fault put in on purpose is seen |
| Forged and random requests through the whole channel, on the installed 14.371 client classes in Node | 12,000 by two players and a GM: foreign units and items, wrong types, negative, broken and huge numbers, invented fields, others' request ids, foreign and own messages. No refusal or failure wrote or changed anything; nobody acted with, rerolled or committed for a unit not theirs; the hidden token was never hit; no pool below 0 |
| Every kind of card with 0, 1 and 2 rerolls, each request twice through the bare handlers, as after a reload of the GM | the second writes nothing and changes nothing. One request to the server each time, one update for each document |
| Races | two uses with charge for one: one is refused. Four rerolls at once: one spent. Two commits and a reroll at once: applied once. The same id three times at once: one card |
| Two pending rolls and one reroll | the last reroll ends its card; the other can only be committed |
| A player's page for defenses 0 to 12, hit at double scale | three different pages, one for each outcome; the defense is in neither the message nor the answer |
| Changing the author of one's own message to the GM | refused by the server for updates too (read in its code, not run; creation was observed in WP-015) |
| Mutations of mine | 34, of which 2 unnoticed, both harmless today: see F6 |

**Findings**

- **F1 · A player can aim at tokens on scenes they may not see.** `findTargets` in `src/net/use-action.mjs` refuses hidden tokens, but does not look at the scene.
  - *Reproduce:* a scene with ownership *none*, not active, with an unhidden enemy on it. As the player `useAction` with that token's uuid as target (run); `useItem(item, { targets: [token] })` from the console leads there too (read).
  - *Happens:* the strike lands (observed: 1 wound, momentum and conditions gone), and the card tells everybody the name of a foe the GM has only prepared.
  - *Should:* the same refusal as for a hidden token. Suggestion: for players, the scene is active, is the one they are viewing (`user.viewedScene`), or they have permission for it.
  - *Weight:* it takes a player who uses the console, and the GM sees the card. But ADR-0008 promises to protect targets and other units. **Fix before acceptance.**
- **F2 · 19 bytes are left in the entry.** Even the fix of F1 breaks the budget. The split the lead proposes (the GM's part loaded on demand) has to come first, and K1 to K6 are best run after it, because it changes how the handlers are loaded.
- **F3 · The chat's visibility setting is ignored. For the owner.** The legacy strike, achievement, maneuver and skill rolls went through `Roll#toMessage`, which follows the mode chosen in the chat bar (known from v11, not run). Here every card is public: a GM who
  has chosen "private" and plays a hidden enemy shows card and name to everybody (observed for the hidden unit: no `whisper`; `post` never reads the mode). It belongs with the lead's question 3. A whisper only hides the card on the page (WP-015).
- **F4 · A maneuver's gain is lost without a word when its token is deleted while it waits.** Reproduce: a linked character with tokens H1 and H2, *move* from H1 with a reroll left, delete H1. The player is refused as not the owner; the GM's commit
  answers without a notice, and the 5 strike dice rolled reach nobody, though the character and H2 are there. Refusing the player is as K6 describes. But all tokens of a linked actor are one being, so its actor could stand in, for owner and targets alike. At least
  the GM should be told, as for a target that is gone.
- **F5 · Progress of a hostile goal in plain numbers. For the owner.** When a hostile unit advances a hostile goal, everybody sees its progress dice one by one (observed: three), while §8 allows players only a percentage; both together give the
  difficulty. The owner's exception names the strike card only. The legacy card showed them too.
- **F6 · Two small gaps in the tests.** No test notices when `rerollCard` answers a request for a roll that does not exist yet (`rerolls` too high) as if it were known, nor when `ROLL_CARDS` is not checked in `findCard`. The second will matter with WP-022, when other cards wait.

**Looked at and accepted**

- A module that vetoes the new message leaves the dice paid and the wound dealt without a card, and the player reads that it failed (observed). That is the limit the README names.
- A roll such as `3d+99999999` or one of 400 digits on a player's own card ends as "failed" instead of a refusal with a reason. Nothing is written.
- Up to 99 bonus dice and extra successes may be chosen, as in the legacy dialog, which had no limit; they show on the card.
- *Roll again* can stay on a second waiting card after the last reroll is gone, until the card is drawn anew; pressing it is refused with the reason.
- Differences from the legacy where the spec is silent, besides F3: exactly one target for a style that needs one (the legacy took several and used the first).

**Not verified**

- Anything in Foundry: K1 to K6. The dialog, the buttons, marked targets, two clients, the server's permissions, a real reload, real loss of an answer. Node with an imitated server settles none of these.
- `gmOnlyFields` (K3), a Foundry console free of deprecation warnings, 3D dice (K7).
- The acceptance rows that say "and observed" stay open.

## Acceptance by the orchestrator
