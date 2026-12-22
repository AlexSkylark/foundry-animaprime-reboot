# WP-014 · Action pipeline: roll, reroll, commit

|  |  |
| --- | --- |
| **Lead** | lead-engine |
| **State** | committed (`cf96d13`), gate passed; its follow-ups F1 to F4 and F6, the luck roll and the owner's answers built; run in Foundry (K1 to K14). Its findings D1 to D3 fixed, K15 to K17 pass. **Accepted 2026-12-22** |
| **Base commit** | `5d552d1` |
| **Branch** | shared working tree on `main`; the orchestrator commits |
| **Depends on** | WP-010, 013, 023, 024 (done); WP-015, 025 (code in, Foundry part open) · **Blocks** WP-016 (partly), 019, 022, 032, 037, 039, 040 |

## Goal

A unit uses a card and the result lands on the sheets. One path for skill checks and all seven action types, for the GM and for players: the player's client sends choices, the GM's client checks, rolls, pays, posts the card and applies it. It is the first time that the rules, the query channel and the chat cards work together, and nearly everything left in the engine and the interface waits for it.

## Read first

- `docs/rules-spec.md` §1 to §7 and §9, above all "Order of an action" in §4; Q3, Q9, Q28, Q29, Q37, Q38, Q40
- `docs/architecture.md` §2 and §6 · ADR-0007, ADR-0008 · `src/net/README.md`
- What other packages left for this one: WP-010 "For WP-014"; WP-015 "For other packages"; WP-023 "Order for WP-014"; WP-024 second half, "Open" items 13 to 20; WP-025 "What later packages call"
- Legacy: `reference/legacy-v11/` rolls and dialogs as cited in those files and in `docs/legacy-analysis.md` D1 to D6, D18

## Scope

**In**

1. Queries on the GM's client: use an action, make a skill check, reroll, commit. Entry point in `src/net` (for example `use-action.mjs`).
2. Checks before anything is spent: a GM's or owner's request; the item belongs to the unit; charge; dice within budget; targets (none, too many, wrong kind, over `MOST_TARGETS`); completed goals; styles.
3. The field that marks _the_ basic maneuver, set on one card in each basic pack, and the rule on styles in `src/rules/maneuver.mjs` (ROADMAP, WP-014).
4. Payment at the roll, the card as `pending` or `committed`, reroll, commit, wounds and all they take.
5. An injected `chooseOptions(context)`, with a minimal DialogV2 until WP-037. It shows no player an enemy's defense or the total needed.
6. A way to start an action before there are sheets: a function on the system's API, enough for the console and for WP-032, 036 and 039 to call. Reroll and commit buttons on a pending card, plain, for whoever may press them.

**Out:** running scripts (WP-022), arming boosts and what they add (WP-019), the turn (WP-016), looks (WP-037, 038), 3D dice (WP-044), GM tools to undo or cancel (WP-040).

**Files:** `src/net` (new files, `queries.mjs`, `documents.mjs`), `src/documents`, `src/rules`, `src/data`, `src/apps`, `templates/`, `src/animaprime.mjs`, `packs-src`, their tests, own keys in `lang/`. **Not** `src/net/connection.mjs`, `logic.mjs`, `README.md`, `tests/net/logic.test.mjs` nor `ANIMAPRIME.Connection.*` while WP-026 is open; hand in text for the README instead.

## Acceptance

- [x] `npm run check` passes
- [x] For fixed faces, each action type and the skill check gives exactly the outcome of the rules, and what is written matches rules-spec §4 step by step (tests on plain data, with the cases of WP-023)
- [x] A repeated request, reroll or commit changes nothing the second time, also after the GM's memory of ids is lost (test, and observed)
- [x] At most one write for each affected document and one message, in one `applyChanges` call (test, and observed)
- [x] Refusals spend nothing and say why, in both languages
- [x] Observed in Foundry as GM and as player: each action type; a strike at several targets; reroll and commit; a wound that takes all momentum; a player cannot commit or reroll for a unit that is not theirs, nor through a message of their own

## Decisions and context

By the orchestrator, 2026-12-22:

- **One request while there are no scripts.** With no `before`, paying the charge together with the roll gives the same result as rules-spec §4, so nothing is written until the player has chosen, and closing the dialog costs nothing. Describe, without building it, how WP-022 adds a first request for cards that have a `before`, and shape the code so that it fits.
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
| --- | --- | --- |
| `src/rules/` | Who may choose a style, who may reroll, what a maneuver gives, what conditions change in a defense, where wounds stop | no |
| `src/net/action-checks.mjs` | What speaks against an action before anything is chosen; asked on both clients | no |
| `src/net/action-logic.mjs` | The decision: beings, card, choices and faces go in; card record, changes for each being and notices come out. Use, reroll and commit | no |
| `src/net/beings.mjs` | A unit as plain numbers, and changes back into updates and deleted effects | yes |
| `src/net/use-action.mjs` | The four handlers: fetch, call the logic, write once | yes |
| `src/documents/units.mjs` | The unit an action names, which may act without a token | yes |
| `src/apps/play.mjs`, `action-options.mjs`, `templates/dialogs/` | The player's end: check, ask for the choices, send, show the answer; the buttons of a pending card | yes; what the dialog holds is pure |

**Queries.** Each answers `{ message, state, notices }`: the uuid of the card, its state, and what the player should be told.

| Query | Takes | A repeat is known by |
| --- | --- | --- |
| `useAction` | `{ unit, item, targets: [{ unit, …choices }], style }` | the message, whose id is that of the request |
| `checkSkill` | `{ unit, item or null, difficulty, help }` | the same |
| `rerollCard` | `{ message, rerolls }`: which roll the player saw | the card has more rerolls by now: it is answered as it is |
| `commitCard` | `{ message, rerolls }` | the card is committed. A roll the player has not seen is refused |

**Running pools.** Owner and targets are held by the id of their being, so a strike at itself works on one set of numbers. What comes out is one update for each being, with the fields that changed and nothing else.

**How `before` fits in later (WP-022).** `prepareAction` takes the beings as they are and does not care who changed them. A card with a `before` gets a request ahead of this one: it checks the same gates (`checkAction`), pays the charge, runs the script, and leaves a card in a state of its own, which holds what the script gave to the roll and lists the charge as paid. `useAction` then names that card instead of making one, and `prepareAction` is told not to take the charge again. Cancelling the dialog leaves that card, so the script is not run anew. Scripts `after` go where the outcomes are applied (`applyOutcome`).

## Result

### What there is

- **`useItem(item, options)` and `checkSkill(actor, options)`** on `game["animaprime-reboot"]`, for the console, macros and the later interface. Options: `token` (which token acts), `targets` (instead of those the user marked) and `choices` (instead of asking). They answer with `{ message, state, notices }`, or null when nothing came of it; the user has read why.
- **All seven action types and the skill check**, reroll and commit, with everything a wound takes. A plain dialog, and buttons on a card that waits.
- **The mark `basicManeuver`** on both basic maneuvers of the packs. Styles are refused for every other maneuver and for everyone but characters.
- The decision is `action-logic.mjs`: plain numbers in, card and changes out. The handlers in `use-action.mjs` fetch, ask it and write once.

### Decisions on the way

- **The acting unit** is named by its token, or by its actor when it acts without one. Of a linked actor the token in a fight is taken, else any. The world actor of unlinked copies cannot act: its numbers are not theirs. A character always can, so that a skill check works before there is any scene. A player with a character whose tokens are unlinked must therefore act from the token's own sheet.
- **Pools are read as they are stored,** without active effects, because they are written back: an effect that adds a strike die would otherwise be written into the pool each time. Defense, power scale and maximum wounds count with effects.
- **Hidden targets** do not exist for a player: the refusal is the same as for a token that is not there.
- **Reroll and commit name the roll they mean** by `rerolls`. Two clicks, or the owner and the GM at once, spend one reroll; nobody commits a roll they have not seen.
- **A reroll is refused** when a target is gone or its goal was completed meanwhile, because there is nothing left to roll against. It spends nothing, and the commit still works for the rest.
- **The last reroll commits at once,** as a roll without rerolls does.
- **Conditions given by an item** end with the item, not with a wound or a roll: the effect is part of the card. An effect that also holds something else, such as _dead_, loses only the condition.
- **Limits against nonsense**, no rule: 99 bonus dice and 99 extra successes chosen, 200 letters of damage type.

### Size

Production build, 2026-12-22, luck roll and all follow-ups included: every client loads 53,983 bytes (`animaprime.mjs` and the chunk it shares with `gm.mjs`; limit 60 kB), the GM's client 11,707 bytes more (`gm.mjs`; limit 25 kB), the CSS has 6,043 bytes. `npm run build:prod` prints these numbers.

### Verified

- `npm run lint`, `format:check`, `check:boundaries`, `check:i18n`: clean. `npx vitest run`: 36 files, 1875 tests pass, the unfinished work of others included. After the follow-ups `npm run check` as a whole passes: 38 files, 1944 tests.
- WP-023's cases on plain data: wounded by its own action, wounded while pending, two pending rolls in both orders, a strike at itself with and without a hit, two tokens of one being, wounds without limit, a goal completed meanwhile.
- The whole channel with imitated documents: one write for each request, repeats under the same id also after the modules were loaded anew, refusals without a write, forged messages.
- **With the installed client classes of 14.371 in Node**, an imitation server in place of the real one: actors, unlinked copies, effects, items, messages and `modifyBatch` are Foundry's. Every action type, a strike at two copies, reroll, commit, refusals, a strike at itself. The numbers in K1 and K4 below come from there. This is not Foundry: no server, no permissions of the server, one page, no canvas.
- Real dice: the installed `Die#randomFace()` gives whole faces from 1 to 6.
- The dialog's template with the installed Handlebars: names and damage types are escaped.
- 80 mutations in a scratch copy whose unchanged control passes. 11 went unnoticed at first (9, then 2 of those again after the first repair); tests were added or code simplified, and none is missed now.

### Not verified

- Anything in Foundry: the dialog on screen, the buttons, targets on the canvas, two clients, reloads (K1 to K14 below).
- `gmOnlyFields` was read in the server's code, not run: on creation by a player the mark is dropped, on an update by a player the whole update is refused.
- Many targets with full pools: up to 100 times 200 dice are possible, which makes a message of about 60 kB. Nothing in play comes near.

### For other packages

- **WP-016:** pass `mayActNow(unit, item)` to `actionQueries({ … })`; it answers null or `{ key, data }`. Use limits belong in the same place. The defeat mark, and whether a fallen unit may act or be aimed at, are not checked yet. Reuse `writesFor` for changes to beings.
- **WP-019:** `armedBoost(unit)` answers `{ item, name }` or null, and lands on the card. Cancel and refund read `charge` and the dice of the pool.
- **WP-016, 019, 022:** name a being in a message or notice through `named` and draw it with `nameOnCard`, or a hidden unit is given away; queries only the GM needs go into `src/gm.mjs`.
- **WP-022:** the Plan says where `before` and `after` go. A card's own bonus dice, factor for the ability dice, ignored resistance and extra wounds are already inputs of the rules; `readChoice` and `recordStrike` are where they enter.
- **WP-032:** the luck button calls `rollLuck(actor, { token })` of the API.
- **WP-032, 036, 039:** call `useItem(item, { token })` with the token of the sheet or HUD. Nothing else is needed.
- **WP-035:** show the mark `basicManeuver` to the reader and never offer it for editing.
- **WP-037:** replace `chooseOptions(options)`; what it gets and gives is in `action-options.mjs`. It gets no defense or difficulty. To show the total needed where that is allowed, add it to `optionsOf` behind `hasSecretDefense`.
- **WP-038, 044:** buttons are `[data-card-action]`. A card has no `rolls`, so nothing animates dice yet.
- **WP-017, 053:** copies of the basic maneuver that actors already have lack the mark, and so does one a player drags from the compendium themselves. Let the GM's client set it, or have actors receive their basic cards from there.

### For the owner (all three answered on 2026-12-22, see "After the gate")

1. **Damage type and extra successes** can be changed by the player in the dialog for each target, as in the old system. The card shows the extra successes, but not that the damage type was changed. Should it?
2. **Supportive on oneself:** the rules only ask for a character, ally or vehicle as the target, so a character can support itself and get +1 strike die, the same as _aggressive_. Allowed until you say otherwise.
3. **A hidden unit that acts** posts its card with its name for everybody, unless the GM has set the chat to private. Is that right, or should it be private by itself?

### After the gate

- **F2 · Split.** `src/gm.mjs` holds the action queries. They are registered in `init` as before (`src/net/on-demand.mjs`); the GM's client loads the file in `ready`, or with the first request. No file within 5 s, or an error: refused with _NotLoaded_, nothing done, and the next request loads again under another address. Run in headless Chrome with the production build and a stand-in for Foundry: loaded once; after a failed load, and after one that never answered, the request ended in the refusal, and a later one worked without a reload.
- **F1 · Targets.** In the legacy system a player's targets were the tokens they had marked on the scene in view, of any kind and side. So for a player: not hidden, all on one scene, and the scene is active, or they have LIMITED permission for it, or they view it and one of their tokens (OBSERVER) is on it. The last is for scenes a GM or a teleporter has pulled them to. `viewedScene` alone would not do: the player's own client reports it. Everything else is refused as _NotFound_. _Limits:_ walls, light, fog and levels are not checked, because only the player's client knows them. A player who, from the console, opens a scene the GM is preparing, where their token already stands, can aim there. A player pulled to a scene where nobody of theirs stands cannot, until the GM gives permission or activates it.
- **F3 · Visibility.** The request carries `mode`, the asker's `core.messageMode`, and the GM's client fills in who sees the card. Legacy rolls went through `Roll#toMessage`, which follows that setting (known from v11, not run). Legacy powers, boosts, reactions and extras did not; here they follow it too, since a private card with a public power would tell what was to be hidden. In character counts as public, as for Foundry's rolls; a mode of a module as private to the GMs and the asker. _Two differences from a roll of one's own:_ the GM whose client writes the card sees it even with "self", and a player sees nothing of a blind card instead of "???", so a notice tells them. **A blind roll that waits** is decided by the GM alone: the player is refused, as nobody decides about a roll they are not shown. The same holds for a co-owner the card was not shown to.
- **F4 · Deleted tokens.** A card also stores the world actor of a linked unit (`actor`, beside `unit`, missing for copies and in older cards). When the token is gone the actor stands in, for the one who acts and for targets. A copy is gone with its token, as before.
- **F6 · Tests** for a reroll or commit that names a roll not made yet, and for cards of a type that never waits.
- _Checked:_ 43 mutations of the new code with a passing control, 8 unnoticed at first, tests added, none now. The gate's harness (client classes of 14.371 in Node) with the new cases: targets, visibility and deleted tokens as in K6, K8 and K9; each request asked twice writes once.

**New from the owner, 2026-12-22**

- **Luck roll** (rules-spec §2): query `rollLuck` `{ unit, mode }`, on the API `rollLuck(actor, { token })` beside `checkSkill`; card type `luck` with `face` and `outcome`. One message, nothing else; goals are refused. For the button of WP-032.
- **Damage type:** the card shows it at the target where the player changed it. Only a real difference counts, not capitals or spaces around it.
- **Supportive on oneself** is refused with a text, any token of the same linked unit included.
- **Hidden units:** a unit whose token is hidden has no name in the message, speaker and notices included; the GM and owners of the unit read it, others "Unknown". So for adversities, allies, vehicles and goals; characters keep their name, because the players know them. It stays "Unknown" for players once the unit is revealed. When an unlinked token is deleted, the GM reads "Unknown" too. _Still readable from the console:_ the token's id in the message, which leads to its name in the player's own copy of the world. The name, picture and text of the card it used are on the card for all to read, as before.
- _Checked:_ 26 mutations of this code with a passing control, 1 unnoticed at first, a test added; the harness above with the cases of K11 to K14.

### Steps for Foundry (K1 to K14)

A world with this system, a GM and one player in two browser profiles, and a second player for K5 if possible. `documentTypes` changed, so restart the world after `npm run build`. Paste the script on every page, again after each reload. In `nums()` a being is: strike, charge, focus, threat, edge, guard, wounds, rerolls, conditions; the goal: progress, completed.

1. As GM: `await wp014.setup(game.users.getName("<player>").id)`. Expect `H1: 6 9 2 0 2 0 0 0 supported`, `A1` and `A2`: `2 0 - 1 0 1 0 0 shielded`, `G1: 1 false`, `C1` as A1. All dice now show 5, and the scene _WP014_ is active.
2. **K1:** as the player `await wp014.types()`. Expect, row by row, and in the log one card for each `createChatMessage`:

   | Row | State | Changed | Seen |
   | --- | --- | --- | --- |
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

3. **K2:** `wp014.face()` as GM for real dice. As the player mark A1 and A2 on the canvas, then `await wp014.api.useItem(wp014.item("slash"))`. Two groups of fields; nowhere "4", "5" or "6" as a defense. Choose something for each, _Use_: the card has the dice chosen, the targets are released. Again, with G1 marked and _aim_, with nothing marked and _power_, with _trait_. Open one and close it: `nums()` as before, no card.
4. **K3:** `useItem(wp014.item("move"))` shows styles; with A1 marked, _methodical_ and _supportive_ cannot be chosen. `useItem(wp014.item("dance"))` shows none. Drag _Basic Maneuver_ from the compendium onto the hero, once as GM and once as the player, and note `system.basicManeuver` of each copy.
5. **K4:** as GM `wp014.face(1); await wp014.prepare()`: H1 `… 3 1 0 0 2`, that is 3 threat, 1 edge die, 2 rerolls. As the player `r = await wp014.strike()`: pending, H1 lost 3 strike dice, 1 charge and the edge die, A2 its guard die. Both pages show two buttons on the card, a second player none. As GM `wp014.face(5)`; the player presses _Roll again_: 1 reroll left, one actor and one message written. Then on the player's page, `message = r.answer.message`:
   - `await wp014.step("again", () => wp014.ask("rerollCard", { message, rerolls: 0 }))`: pending, nothing changed;
   - `… "commitCard", { message, rerolls: 0 }`: `ANIMAPRIME.Refusal.RolledAgain`;
   - _Accept_: A2 `0 0 - 0 0 0 1 0`, its counter 0, no condition; one actor, one effect deleted, one message. The buttons are gone on both pages;
   - `… "commitCard", { message, rerolls: 1 }`: committed, nothing changed. Reload the GM's page and repeat: the same.
   - Repeat a use after a reload: `id = foundry.utils.randomID(); data = { unit: wp014.token("H1").uuid, item: wp014.item("extra").uuid }`, `await wp014.ask("useAction", data, id)`, reload the GM, ask again: the same card, charge paid once.
   - As GM let A1 strike the hero: `await wp014.step("claw", () => wp014.api.useItem(wp014.token("A1").actor.items.get(wp014.id("claw")), { token: wp014.token("A1"), targets: [wp014.token("H1")], choices: { targets: [{}] } }))`: H1 `0 … 0 0 0 1 …`: strike dice and threat 0, one wound.
6. **K5:** as the player, `ask("useAction", { unit: <A1>, item: <its claw>, targets: [] })`: `ANIMAPRIME.Query.NotOwner`. As the second player, `rerollCard` and `commitCard` for a card that waits: the same. As the player, copy such a card as one's own: `own = await ChatMessage.implementation.create({ ...(await fromUuid(message)).toObject(), _id: undefined, author: game.user.id })`, then `commitCard` with `own.uuid`: `ANIMAPRIME.Query.NotFound`. `nums()` never changes.
7. **K6:** as GM reopen the goal (`wp014.token("G1").actor.update({ "system.completed": false })`), `prepare()`. The player uses _move_ as _methodical_ at G1; the GM sets `completed: true`; _Accept_: a notice, and G1 does not change, the hero gets the dice. Then a strike at A2 that waits; the GM deletes token A2: _Roll again_ is refused with a text, _Accept_ tells that A2 is gone. Last, as GM `prepare()`, the player uses _dance_, and the GM deletes H1, then H2 too: after a reload the player still has both buttons, _Accept_ answers without a notice, and the hero has more strike dice (the actor's own; `nums()` shows them).
8. **K8:** fresh `cleanup()` and `setup()`; everybody views _WP014_. As the player, with `aim = () => wp014.step("cellar", () => wp014.api.useItem(wp014.item("slash"), { token: wp014.token("H1"), targets: [wp014.token("C1")], choices: { targets: [{}] } }))`:
   - `aim()`: refused with a text, nothing changed, nothing seen;
   - `await game.scenes.get(wp014.id("cellar")).view()`, then `aim()`: refused. Go back to _WP014_;
   - the GM runs `await wp014.enter()`: the hero also stands in the cellar. `aim()`: refused. View the cellar, `aim()`: committed, H1 one charge less, C1 changed;
   - back on _WP014_, the GM runs `await game.scenes.get(wp014.id("cellar")).update({ "ownership.default": 1 })`: `aim()` is committed. With `targets: [C1, A1]`: refused. As GM the same with both: committed.
9. **K9:** as the player `await wp014.modes()`, then as every user `wp014.shown()`, the last cards, oldest first: _public_ and _ic_ are shown to all; _gm_ to the GM and this player; _blind_ to the GM only, and the player got a notice; _self_ to this player and the GM. As GM the same: _gm_, _blind_ and _self_ are shown to no player. Then GM `prepare()`, the player sets the chat to blind and runs `r = await wp014.strike()`: pending, no card in the player's log, two buttons for the GM. `ask("commitCard", { message: r.answer.message, rerolls: 0 })` as the player: `ANIMAPRIME.Query.NotFound`. The GM presses both. Again with the chat private to the GM: the player has the buttons, the second player sees nothing before or after.
10. **K10:** on each page `performance.getEntriesByType("resource").filter(({ name }) => name.includes("/gm.mjs")).length`: 1 for the GM, 0 for players. Rename `dist/gm.mjs`, reload the GM's page, use _extra_ as the player: refused, "could not load a part of the system", charge as before. Name it back and use it again without a reload: committed.
11. **K11:** the GM sets `wp014.face(3)`. As the player `luck = () => wp014.step("luck", () => wp014.api.rollLuck(game.actors.get(wp014.id("hero")), { token: wp014.token("H1") }))`, with rerolls left (`prepare()`): _Negative_, seen only 1 `createChatMessage`, nothing changed, no buttons. `wp014.face(4)`: _Positive_. The same as GM, and in a fight on somebody else's turn. As the player `await wp014.ask("rollLuck", { unit: wp014.token("A1").uuid })`: `ANIMAPRIME.Query.NotOwner`.
12. **K12:** `cleanup()` and `setup()`. As the player `await wp014.step("ice", () => wp014.api.useItem(wp014.item("slash"), { token: wp014.token("H1"), targets: [wp014.token("A1"), wp014.token("A2")], choices: { targets: [{ damage: "Ice" }, {}] } }))`: the card says "Damage type chosen: Ice" at A1 and nothing at A2, and A1's resistance to fire took no die. Again in the dialog, with the field emptied for one target: "none" there.
13. **K13:** as the player, for H1 and then H2 as `target`: `await wp014.step("self", () => wp014.api.useItem(wp014.item("move"), { token: wp014.token("H1"), targets: [target], choices: { style: "supportive" } }))`: refused with a text, nothing changed, nothing seen. The GM makes A1 friendly (`wp014.token("A1").update({ disposition: 1 })`); at A1: committed, A1 one strike die more. Set it back to -1.
14. **K14:** the GM runs `await wp014.token("A1").update({ name: "Zorvath", hidden: true })`, then lets it strike as in the last point of step 5. The player reads "Unknown" ("Desconhecido") in the card's header, the GM "Zorvath". As GM the hero strikes A1 (`slash`): the player reads "Unknown" as the target. On both pages `game.messages.contents.slice(-2).some((m) => JSON.stringify(m).includes("Zorvath"))` is `false`. Reveal A1: the player still reads "Unknown" on both cards.
15. As GM `await wp014.cleanup()`.

```js
globalThis.wp014 = {
  api: game["animaprime-reboot"],
  id: (name) => `wp014${name}`.padEnd(16, "0"),
  /** What `setup` creates; ids are fixed, so every page finds them. */
  data(player) {
    const { id } = this,
      img = "icons/svg/sword.svg";
    const item = (name, type, system) => ({ _id: id(name), name: `WP014 ${name}`, type, img, system });
    const token = (name, actor, actorLink, disposition, x) => ({
      _id: id(name),
      name,
      actorId: id(actor),
      actorLink,
      disposition,
      x: 100 * x,
      y: 100,
      texture: { src: img },
    });
    const gain = { r1: 0, r2: 0, r3: 1, r4: 1, r5: 1, r6: 2 };
    return {
      actors: [
        {
          _id: id("hero"),
          name: "WP014 hero",
          type: "character",
          ownership: { default: 0, [player]: 3 },
          prototypeToken: { actorLink: true, disposition: 1 },
          system: {
            strikeDice: 6,
            chargeDice: 9,
            actionDice: 2,
            threatDice: 0,
            edgeDice: 2,
            defense: 4,
            health: { value: 0, max: 3 },
          },
          effects: [{ _id: id("sup"), name: "Supported", img, statuses: ["supported"] }],
          items: [
            item("slash", "strike", { roll: "2d+1", sdl: 3, targets: 2, damage: "fire", cost: 1 }),
            item("move", "maneuver", { roll: "3d", gain, basicManeuver: true }),
            item("dance", "maneuver", { roll: "3d", gain }),
            item("aim", "achievement", { roll: "2d", sdl: 4 }),
            item("trait", "skill", { rating: 3 }),
            ...["power", "boost", "reaction", "extra"].map((type) => item(type, type, { cost: 1 })),
          ],
        },
        {
          _id: id("gob"),
          name: "WP014 goblin",
          type: "adversity",
          prototypeToken: { actorLink: false, disposition: -1 },
          system: {
            defense: 4,
            strikeDice: 2,
            threatDice: 1,
            guardDice: 1,
            counter: { value: 3 },
            health: { value: 0, max: 3 },
          },
          effects: [{ _id: id("shi"), name: "Shielded", img, statuses: ["shielded"] }],
          items: [item("fire", "resistance", { rating: 1 }), item("claw", "strike", { roll: "3d", targets: 1 })].map(
            (one) => ({ ...one, name: one.name.replace("WP014 fire", "Fire") }),
          ),
        },
        {
          _id: id("gate"),
          name: "WP014 gate",
          type: "goal",
          prototypeToken: { actorLink: true, disposition: 1 },
          system: { difficulty: 8, progressDice: 1 },
        },
      ],
      scene: {
        _id: id("scene"),
        name: "WP014",
        active: true,
        tokens: [
          token("H1", "hero", true, 1, 1),
          token("H2", "hero", true, 1, 2),
          token("A1", "gob", false, -1, 3),
          token("A2", "gob", false, -1, 4),
          token("G1", "gate", true, 1, 5),
        ],
      },
      cellar: { _id: id("cellar"), name: "WP014 cellar", tokens: [token("C1", "gob", false, -1, 3)] },
    };
  },
  /** GM. */
  async setup(player) {
    const { actors, scene, cellar } = this.data(player);
    await Actor.implementation.createDocuments(actors, { keepId: true });
    await Scene.implementation.createDocuments([scene, cellar], { keepId: true, keepEmbeddedIds: true });
    this.face(5);
    return this.nums();
  },
  /** GM: every die shows this from now on. `face()` gives chance back. */
  face(value) {
    this.chance ??= CONFIG.Dice.randomUniform;
    CONFIG.Dice.randomUniform = value ? () => 1 - (value - 0.5) / 6 : this.chance;
  },
  token(name) {
    return ["scene", "cellar"].map((scene) => game.scenes.get(this.id(scene)).tokens.get(this.id(name))).find(Boolean);
  },
  item(name) {
    return game.actors.get(this.id("hero")).items.get(this.id(name));
  },
  /** Strike, charge, focus, threat, edge, guard, wounds, rerolls, conditions; of the goal progress and whether it is completed. */
  nums() {
    return Object.fromEntries(
      ["H1", "A1", "A2", "G1", "C1"].map((name) => {
        const actor = name === "H1" ? game.actors.get(this.id("hero")) : this.token(name)?.actor;
        if (!actor) return [name, "gone"];
        const { type, system: s, statuses } = actor;
        if (type === "goal") return [name, `${s.progressDice} ${s.completed}`];
        return [
          name,
          [
            s.strikeDice,
            s.chargeDice,
            s.actionDice ?? "-",
            s.threatDice,
            s.edgeDice,
            s.guardDice,
            s.health.value,
            s.reroll,
            ...statuses,
          ].join(" "),
        ];
      }),
    );
  },
  /** One row for each step: what was answered, and the numbers that changed. Counts what this page sees being written. */
  async step(name, run) {
    const before = this.nums(),
      seen = {},
      hooks = [];
    for (const hook of [
      "updateActor",
      "updateChatMessage",
      "createChatMessage",
      "deleteActiveEffect",
      "updateActiveEffect",
    ]) {
      hooks.push([
        hook,
        Hooks.on(hook, () => {
          seen[hook] = (seen[hook] ?? 0) + 1;
        }),
      ]);
    }
    const answer = await run();
    for (const [hook, number] of hooks) Hooks.off(hook, number);
    const changed = Object.entries(this.nums())
      .filter(([key, value]) => value !== before[key])
      .map(([key, value]) => `${key}: ${value}`);
    const row = {
      name,
      state: answer?.state ?? "refused",
      changed,
      seen: Object.entries(seen)
        .map((one) => one.join(" "))
        .sort(),
    };
    console.log(JSON.stringify(row));
    return Object.assign(row, { answer });
  },
  /** Player or GM, with every die at 5. */
  async types() {
    const { api } = this,
      [H1, A1, A2, G1] = ["H1", "A1", "A2", "G1"].map((name) => this.token(name));
    const use = (name, targets = [], choices = {}) =>
      this.step(name, () => api.useItem(this.item(name), { token: H1, targets, choices }));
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
    const { value, refused, failed } = await game.users.activeGM.query(
      `animaprime-reboot.${query}`,
      { id, data },
      { timeout: 10000 },
    );
    return value ?? { state: refused?.key ?? (failed ? "failed" : "nothing") };
  },
  /** GM: gives the hero rerolls and makes the second goblin easy to wound. */
  async prepare() {
    await this.token("H1").actor.update({
      "system.reroll": 2,
      "system.strikeDice": 6,
      "system.threatDice": 3,
      "system.edgeDice": 1,
    });
    await this.token("A2").actor.update({ "system.guardDice": 1 });
    return this.nums();
  },
  /** The strike of K4, at A2. */
  strike(options) {
    const { api } = this;
    return this.step("strike", () =>
      api.useItem(this.item("slash"), {
        token: this.token("H1"),
        targets: [this.token("A2")],
        choices: { targets: [{ strikeDice: 3 }] },
        ...options,
      }),
    );
  },
  /** GM: a token of the hero in the cellar. */
  enter() {
    const token = { ...this.data().scene.tokens[0], _id: this.id("H3"), name: "H3" };
    return game.scenes.get(this.id("cellar")).createEmbeddedDocuments("Token", [token], { keepId: true });
  },
  /** One free skill check for each visibility of the chat; then the one chosen before. */
  async modes() {
    const before = game.settings.get("core", "messageMode");
    for (const mode of ["public", "ic", "gm", "blind", "self"]) {
      await game.settings.set("core", "messageMode", mode);
      await this.api.useItem(this.item("trait"), { token: this.token("H1"), choices: { difficulty: 3, help: false } });
    }
    await game.settings.set("core", "messageMode", before);
  },
  /** Which of the last five cards this user is shown, and to whom they are addressed. */
  shown() {
    return game.messages.contents.slice(-5).map((m) => ({
      shown: m.isContentVisible,
      blind: m.blind,
      to: m.whisper.map((id) => game.users.get(id).name).join(),
    }));
  },
  /** GM. */
  async cleanup() {
    this.face();
    await ChatMessage.implementation.deleteDocuments(
      game.messages.filter(({ system }) => String(system?.unit).includes("wp014")).map(({ id }) => id),
    );
    for (const scene of ["scene", "cellar"]) await game.scenes.get(this.id(scene))?.delete();
    await Actor.implementation.deleteDocuments(["hero", "gob", "gate"].map(this.id));
  },
};
```

## Gate

**Verdict: pass with follow-ups, for the code without Foundry** (lead-quality, 2026-12-22, uncommitted files on `19d3518`). **Nothing has to be fixed before the commit.** Before the package is accepted: F1, the entry's size (F2), and K1 to K6 in Foundry, which stay open.

**Checks run**

| Check | Result |
| --- | --- |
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
  - _Reproduce:_ a scene with ownership _none_, not active, with an unhidden enemy on it. As the player `useAction` with that token's uuid as target (run); `useItem(item, { targets: [token] })` from the console leads there too (read).
  - _Happens:_ the strike lands (observed: 1 wound, momentum and conditions gone), and the card tells everybody the name of a foe the GM has only prepared.
  - _Should:_ the same refusal as for a hidden token. Suggestion: for players, the scene is active, is the one they are viewing (`user.viewedScene`), or they have permission for it.
  - _Weight:_ it takes a player who uses the console, and the GM sees the card. But ADR-0008 promises to protect targets and other units. **Fix before acceptance.**
- **F2 · 19 bytes are left in the entry.** Even the fix of F1 breaks the budget. The split the lead proposes (the GM's part loaded on demand) has to come first, and K1 to K6 are best run after it, because it changes how the handlers are loaded.
- **F3 · The chat's visibility setting is ignored. For the owner.** The legacy strike, achievement, maneuver and skill rolls went through `Roll#toMessage`, which follows the mode chosen in the chat bar (known from v11, not run). Here every card is public: a GM who has chosen "private" and plays a hidden enemy shows card and name to everybody (observed for the hidden unit: no `whisper`; `post` never reads the mode). It belongs with the lead's question 3. A whisper only hides the card on the page (WP-015).
- **F4 · A maneuver's gain is lost without a word when its token is deleted while it waits.** Reproduce: a linked character with tokens H1 and H2, _move_ from H1 with a reroll left, delete H1. The player is refused as not the owner; the GM's commit answers without a notice, and the 5 strike dice rolled reach nobody, though the character and H2 are there. Refusing the player is as K6 describes. But all tokens of a linked actor are one being, so its actor could stand in, for owner and targets alike. At least the GM should be told, as for a target that is gone.
- **F5 · Progress of a hostile goal in plain numbers. For the owner.** When a hostile unit advances a hostile goal, everybody sees its progress dice one by one (observed: three), while §8 allows players only a percentage; both together give the difficulty. The owner's exception names the strike card only. The legacy card showed them too.
- **F6 · Two small gaps in the tests.** No test notices when `rerollCard` answers a request for a roll that does not exist yet (`rerolls` too high) as if it were known, nor when `ROLL_CARDS` is not checked in `findCard`. The second will matter with WP-022, when other cards wait.

**Looked at and accepted**

- A module that vetoes the new message leaves the dice paid and the wound dealt without a card, and the player reads that it failed (observed). That is the limit the README names.
- A roll such as `3d+99999999` or one of 400 digits on a player's own card ends as "failed" instead of a refusal with a reason. Nothing is written.
- Up to 99 bonus dice and extra successes may be chosen, as in the legacy dialog, which had no limit; they show on the card.
- _Roll again_ can stay on a second waiting card after the last reroll is gone, until the card is drawn anew; pressing it is refused with the reason.
- Differences from the legacy where the spec is silent, besides F3: exactly one target for a style that needs one (the legacy took several and used the first).

**Not verified**

- Anything in Foundry: K1 to K6. The dialog, the buttons, marked targets, two clients, the server's permissions, a real reload, real loss of an answer. Node with an imitated server settles none of these.
- `gmOnlyFields` (K3), a Foundry console free of deprecation warnings, 3D dice (K7).
- The acceptance rows that say "and observed" stay open.

### Foundry part (K1 to K14)

**Verdict: pass with follow-ups** (lead-quality, 2026-12-22, Foundry 14.371, world `animaprime-reboot-test`). K1 to K6 and K8 to K14 pass; K7 waits for WP-044. D1 should be fixed before people play with it; it need not hold the package.

**What ran on what.** GM, player and a second player (created for this, removed) in three browser origins. K1 to K14 on a development build of `2368b18`. While they ran, `db6e61d` was committed, which changes the condition K8 tests, so K8 was repeated on a development build of `db6e61d`. The production build was made after that commit too: K1 as the player, K10, sizes. `npm run check` passes on both commits (1944 and 1945 tests).

| Step | Observed |
| --- | --- |
| K1 | Every row of the table, as player, as GM, and as player in the production build: same numbers, one update for each being, one message, refusals without a write |
| K2 | By mouse and keyboard, as player: two targets marked with T, _slash_; _aim_; _power_; _trait_ with a difficulty and help. As GM: _slash_. Dice and costs as chosen, targets released. Closed with X and Escape: nothing spent, targets kept. More dice than allowed: refused with a text. No defense, difficulty or total needed |
| K3 | Styles only with the marked card; _methodical_ and _supportive_ disabled at A1. A copy dropped by the GM keeps the mark, one dropped by the player loses it, and the player's own update of it is refused by the server |
| K4 | Two buttons for player and GM, none for the second player. _Roll again_ and _Accept_ pressed by mouse, by the player as double clicks: one reroll, one commit, one update and one message each. The last reroll, pressed by the GM, commits. Repeats answer without a write, before and after the GM's reload; so does a repeated _extra_. The wound takes strike dice, threat, counter and condition of A2, and strike dice, threat and condition of the hero |
| K5 | `NotOwner` for a foreign unit (act, reroll, commit), `NotFound` for a copy under the player's own name, drawn as "not shown". Nothing written |
| K6 | The three notices as described. After the deletion of both tokens and a reload the player still had both buttons, and the hero got the dice |
| K8 | Refused, refused, refused, committed while viewed, refused again after leaving, committed with permission; both scenes at once refused for the player and committed for the GM. On `db6e61d` the same, and a token without an actor in the cellar gives the player nothing, though Foundry calls them its owner |
| K9 | As player and as GM as described. The blind strike was rerolled and committed by the GM and stayed blind; the private one by the player, and the second player saw it neither before nor after |
| K10 | Development and production build: loaded once by the GM, never by the players. Without the file: refused after about 10 ms, charge as before; back in place it works without a reload, as `gm.mjs?attempt=2` |
| K11 | 3 "Negative", 4 "Positive", as player and as GM, with rerolls left and in a fight on A1's turn; one message, no buttons; `NotOwner` for A1; a goal is refused |
| K12 | "Damage type chosen: Ice" at A1 only; with the field emptied in the dialog "none" at A2 only, whose resistance then took no die |
| K13 | Refused for both tokens; at the friendly A1 committed, one strike die more |
| K14 | "Unknown" ("Desconhecido") as header and target for the player, "Zorvath" for the GM; the name is in neither message, on either page; the same after the reveal and a reload |

**Besides the steps:** an answer that gets lost: the question "Ask again?" comes after the time limit, _Yes_ gives the same card and the charge is paid once. A target deleted while the dialog is open, and no GM connected: refused with a text, nothing written. Dialog, cards and refusals read in Portuguese. The three fonts are served from `dist` (200, `font/woff2`) and load with their `@font-face` rules; nothing on the page used them before they were asked for.

**Sizes, production build of `db6e61d`:** 53,983 bytes for every client (limit 60 kB), `gm.mjs` 11,753 (25 kB), CSS 6,043 (40 kB). One strike at five targets: 2,022 characters for the whole message, so the 2 kB of architecture §6 are just used up.

**Findings**

- **D1 · The dialog does not scroll, so with two or more targets part of it cannot be reached by mouse.** _Reproduce:_ a browser page 934 px high, mark two targets, use _slash_. _Happens:_ the dialog opens scrolled to _Use_; the cost, the dice to share, the name and the strike dice of the first target are above the edge, and the wheel does nothing. With five targets three of them are out of sight (2,205 px of content, 818 visible). Only Tab or Shift+Tab brings them back. If the page gets lower while the dialog is open, _Use_ itself is cut off. _Should:_ scroll, with the button in sight, and open at the top. _Seen:_ `.window-content` has `overflow-y: hidden`, and the focus goes to the button. Owner: lead-interface or whoever takes `options-dialog.mjs`; not to wait for WP-037.
- **D2 · A committed card claims what was not applied.** _Reproduce:_ K6. The card goes on saying "G1: +1 progress" or "A2 gains 3 threat", though the goal was completed or the token deleted meanwhile and nothing was written. Only the one who pressed _Accept_ is told, in a notice that fades. _Should:_ the card says so too. Low; WP-038.
- **D3 · Too many dice close the dialog.** After the refusal all choices have to be made again. Low; WP-037.
- **D4 · A waiting card slips out of sight.** With the sidebar collapsed the pop-up with its buttons fades after a few seconds; then the player must know to open the chat. Low; WP-037 or 038.
- _Small:_ a maneuver with a target shows an empty box with the target's name; "Costs 1 charge dice".

**Console.** No deprecation warning and no error of ours, apart from the expected one in K10. Foundry's `createScrollingText` throws `Cannot read properties of null (reading 'off')` when a scene is deleted while a condition's text still floats; no line of ours is in the trace. Two others (`reading 'position'`, `setting 'hidden'`) came up during the first set-ups, before traces were kept, and not again: their origin is **not verified**.

**For the next run of the steps:** turn _Token Vision_ off on the scene _WP014_, or the player's canvas is dark and nothing can be marked. The wound in K4 needs the threat A2 has after K1; after a fresh `setup()` give it 4 threat, else it gains threat instead.

**Not verified**

- K7. A real drag with the mouse in K3: the simulated one did not start, so the drop went through Foundry's own handlers with the entry's drag data.
- That each action is one request to the server: seen here was one update for each being and one message; the single `applyChanges` call is from the gate above.
- Chrome only; Firefox, which remembers a failed import by its address, was not tried. No second GM. K2 to K6, K8, K9 and K11 to K14 in the production build.

### After the Foundry part (D1 to D3)

- **D1:** only the fields of the dialog scroll (`styles/action-dialog.css`); the button stands below them. While it is open it follows the height of the page, because Foundry places a window only when it is drawn or moved.
- **D3:** the dialog asks `checkChoices` (`src/net/action-checks.mjs`, the same code as the GM's client) before it closes, and otherwise stays open with the reason above the button. `DialogV2.input` always answers and closes, so the dialog is made with `closeOnSubmit: false` and a `submit` of its own. A dialog of WP-037 gets the check as the second argument of `chooseOptions`. The GM's client checks again, against the numbers of that moment; such a refusal still comes after the dialog has closed.
- **D2:** a commit marks who took nothing, as `skipped: "gone"` or `"completed"` at the target, or on the card for the owner of a maneuver. The card then says that in place of the result; the dice stay. Nothing is written in the ordinary case. For WP-040: a refund must look at `skipped`.
- _Checked:_ `npm run check` (1960 tests); 26 mutations with a passing control, 1 unnoticed at first, test added; the new field with Foundry's own `common`. The dialog with Foundry's real `DialogV2` and stylesheet in headless Chrome, the rest of Foundry imitated: 1 to 40 targets on pages 400 to 1400 px high, wheel, a page made lower, refusal, correction, Enter, Escape. Not run in Foundry itself.
- _Size:_ 56,035 bytes for every client (limit 60 kB), `gm.mjs` 11,222.

**Steps (K15 to K17).** Set-up as for K1, _Token Vision_ off on the scene. Reload both pages first; `documentTypes` did not change.

16. **K15:** as the player mark A1 and A2, `await wp014.api.useItem(wp014.item("slash"))` on a page 934 px high: the cost is on top, the wheel reaches the last field, _Use_ is always in sight. Make the page about 500 px high while it is open: _Use_ is still there. For five targets the GM copies A2 three times on the scene and sets `system.targets` of _slash_ to 5.
17. **K16:** in that dialog 3 strike dice at the first and 3 at the last target, another damage type, a weakness ticked; _Use_: it stays open, "More dice than allowed" above the button, everything as it was; `nums()` as before. Correct it, _Use_: the card as chosen. Once more, and Escape after the refusal: closed, nothing spent.
18. **K17:** step 7 (K6) again. The cards now say, on both pages and after a reload, "G1 was completed in the meantime: nothing was applied." and "A2 is no longer there: nothing was applied."; the hero's own gain stays on the first. Then `prepare()`, the player uses _dance_, the GM deletes H1, H2 and the hero's actor and presses _Accept_: "The unit that rolled is no longer there: it gained nothing." An ordinary strike at five targets is as long as before (`JSON.stringify(message.toObject()).length`, 2,022).

#### Outcome of K15 to K17

**All three pass; nothing of WP-014 is open but K7, which waits for WP-044. The package can be closed.** (lead-quality, 2026-12-22, Foundry 14.371, world `animaprime-reboot-test`, development build of a clean copy of `7389f89`, English, _Token Vision_ off and both pages reloaded first.)

| Step | Observed |
| --- | --- |
| K15 | With 1, 2 and 5 targets on a page 934 px high: opens at the top with the cost in sight, only the fields scroll, the last field can be reached, _Use_ is in sight and can be pressed. The same when opened on a page 502 px high, and when the page is lowered from 934 to 502 while the dialog is open. With the real mouse on a page 990 px high: five targets marked with Shift+T, the wheel reaches the last field |
| K16 | 3 strike dice at the first and 3 at the last of five targets, "Ice", weakness ticked, _Use_: stays open, "More dice than allowed: at most 3 strike and 2 focus dice, all targets together." above the button, every choice and target kept, `nums()` as before, no card. Corrected: committed, the card has Ice and the weakness at the first target only and three more dice at the last; one charge and three strike dice paid. Again with Enter, then Escape: closed, nothing spent, targets kept |
| K17 | "G1 was completed in the meantime: nothing was applied." with "Strike dice: +4", which the hero got; "A2 is no longer there: nothing was applied." after _Roll again_ was refused; "The unit that rolled is no longer there: it gained nothing." The same on both pages after a reload. An ordinary strike at five targets: 1,946 characters, without `skipped` |

- _How:_ the browser tool could not resize its window, so the two heights of K15 are from a pop-up window of the player, read by script: there the scrolling was set by script and _Use_ found under the point, not clicked.
- No error and no deprecation warning in the console. The test data is removed, the scene _QA_ active again.
- _Not verified:_ these steps in Portuguese and in the production build; Firefox.

## Acceptance by the orchestrator

Accepted 2026-12-22. Left for others: K7 (macros) with WP-044.
