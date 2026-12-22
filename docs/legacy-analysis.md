# Legacy system analysis

What the Foundry v11 system (`foundryvtt-animaprime`, version 0.2.0.40, commit `f90b2f1`) does and how. A read-only
snapshot of its sources is in [`reference/legacy-v11/`](../reference/legacy-v11/); paths below are relative to it.

This document describes **behaviour and structure**. The game rules extracted from it are specified normatively in
[rules-spec.md](rules-spec.md). Read this to understand what must exist in the reboot; read the spec to implement it.

Size: 27 JS files (~3,500 lines), 30 Handlebars templates, 32 SCSS partials compiled to an 88 kB stylesheet, 2 compendia
(13 items). No tests, no localization (`lang/en.json` is `{}`), all UI strings hard-coded in English.

---

## 1. What the system is

A Foundry implementation of *Anima Prime: REBOOT*, the author's VTT-oriented hack of *Anima Prime: Resurgence*. It is a
conflict-centric game: units build **strike** and **charge** dice with maneuvers, spend them on strikes and powers, and
pile **threat** dice onto enemies until a strike beats their defense and wounds them. Goals are a parallel track:
achievements pile **progress** dice onto a goal until its difficulty is met.

The system automates almost all of that: turn order, dice pools, roll resolution, applying results to targets, conditions,
rerolls, and a small scripting facility so individual action cards can modify the rules.

## 2. Feature inventory

| # | Feature | Where (legacy) |
|---|---|---|
| F1 | Five actor types with dedicated sheets | `src/sheets/*`, `templates/sheets/actor/*` |
| F2 | Nine item types: 2 traits + 7 action kinds, shown as cards | `src/sheets/AnimaPrimeActionSheet.js`, `templates/cards/item-card` |
| F3 | Faction-based turn order with a custom combat tracker | `src/AnimaPrimeCombat.js`, `src/sidebars/AnimaPrimeCombatTracker.js` |
| F4 | Action use pipeline: validate → options dialog → roll → chat card → apply | `src/AnimaPrimeItem.js`, `src/dice-rolls/*`, hooks in `src/AnimaPrime.js` |
| F5 | Rerolls with explicit commit | `src/dice-rolls/dice-rerolls.js`, `dice-rolls.js#renderRoll` |
| F6 | 14 conditions with mechanical effects | `src/AnimaPrime.js#configureStatusEffects` + scattered checks |
| F7 | Boosts that modify the next action | `flags.actionBoost` on the Combat; `AnimaPrime.js` |
| F8 | Per-action scripts (validation / before / after resolve) with a code editor | `src/AnimaPrimeScriptEngine.js`, `src/sheets/AnimaPrimeScriptEditor.js` |
| F9 | Action HUD: on-canvas buttons for the acting unit's actions | `src/AnimaPrimeActionHUD.js` |
| F10 | GM HUD: one-off "custom ability roll" for an NPC | `src/AnimaPrimeGamemasterHUD.js` |
| F11 | Goals as actors/tokens, friendly or hostile, optionally looming | `src/sheets/AnimaPrimeGoalSheet.js`, `AnimaPrimeCombat.js#nextRound` |
| F12 | Power scale between units of different magnitude | `attack-roll.js`, `dice-rolls.js` |
| F13 | Basic actions granted automatically from compendia | `createActor` hook, `_onReformBasicActions` |
| F14 | Token/actor housekeeping (dispositions, names, links) | hooks in `src/AnimaPrime.js` |
| F15 | Per-client accent colour | `ColorPicker.register` in `init` |
| F16 | Information asymmetry: players see coarse readouts for hostile units | `AnimaPrimeCombatant.js`, tracker template, goal sheet |

## 3. Data model

Defined in `template.json` (non-strict: sheets also write fields that are not declared).

### 3.1 Actors

| Type | Role | Stored data |
|---|---|---|
| `character` | Player character | unit fields + `actionDice`/`actionDiceMax` (called **Focus** in the UI) + `race`, `concept`, `passion`, `profession`, `background`, `exp`, `expFragment`, `traits.trait1..3.name` |
| `adversity` | Enemy | unit fields |
| `ally` | GM-run friendly unit | unit fields |
| `vehicle` | Vehicle; friendly or hostile by token disposition | unit fields + `chargeDiceMax` (10) |
| `goal` | Conflict goal | `difficulty`, `progressDice`, `looming`, `loomingTurns` |

Unit fields: `health {value, max}` where **`value` counts wounds taken** (defeated at `value >= max`), `defense` (5),
`powerScale` (0), `strikeDice`, `chargeDice`, `threatDice`, `reroll`, `enableEdit` (GM toggle letting the owner edit).

Declared but unused, dropped in the reboot: `skills[]`, `resistances[]` (both are items), `vehicle.type`.

### 3.2 Items

| Type | Purpose | Fields beyond the common ones |
|---|---|---|
| `skill` | Trait/ability; rolled as a skill check | `rating` (3) |
| `resistance` | Removes dice from strikes of a matching damage type | `rating` (1); matched by **item name** |
| `maneuver` | Builds strike/charge dice | `roll` ("6d"), `gain.r1..r6` ∈ fail/strike/charge |
| `strike` | Attacks units | `roll` ("2d+1"), `sdl`, `targets` (99 = all), `range`, `damage` |
| `achievement` | Advances or hampers goals | `roll`, `sdl`, `effect` |
| `power` | Free-form effect, usually scripted | `effect`, `key` |
| `boost` | Modifies the next action of listed types | `effect`, `actionTypes` (CSV string) |
| `reaction` | Used out of turn on a trigger | `effect`, `trigger` |
| `extra` | Minor action | `effect` |

Common action fields: `description`, `additionalEffect`, `cost` (charge dice), `basic`, `scriptValidations`,
`scriptBeforeResolve`, `scriptAfterResolve`, `originalValues` (see D9).

Data-quality problems the reboot's models normalise on load (`src/data/item-models.mjs`):
numbers stored as strings (`"sdl": "3"`), `targets: "All"` for unlimited (found in a real world, not handled yet: WP-012), `cost: null`, the misspelt `aditionalEffect` coexisting with
`additionalEffect`, gain values stored as `"fail"`, `"-"` used as an empty placeholder, a stray `system.img`.

### 3.3 Compendia

`basic-actions` (granted to characters, adversities, allies): Basic Maneuver, Basic Attack, Confront Challenge,
Focus Mind, Movement, Power Strike, Tactical Assist. `basic-vehicle-actions`: Offensive Maneuvers, Ramming, Perform
Task, Defensive Maneuvers, Supercharge Engine, Attack Support. Extracted verbatim to [`packs-src/`](../packs-src/).
Three of them carry scripts (Focus Mind, Tactical Assist, Power Strike) — the only real-world script samples we have.

### 3.4 Transient state

| State | Stored in | Meaning |
|---|---|---|
| Turn order | `Combatant.initiative` (see §4) | Queue position and whose faction may act |
| Active boost | `Combat.flags.actionBoost` | `{scriptBeforeResolve, scriptAfterResolve, validActions, identifierId}` |
| Committed rerolls | `Combat.flags.commitedRerolls` | CSV of the last 10 committed roll ids |
| Roll context | `ChatMessage.flags` | Full snapshots: `sourceItem` (item **and** owner actor **and** targets), `resultData`, `additionalData`, `dialogOptions`, `reroll`, `enableReroll`, `ownerTokenId` |

## 4. Turn order (F3)

There is no initiative roll. Sides alternate; within a side the players choose who acts. The whole state is encoded in
the numeric `initiative` of each combatant:

| `initiative` | State | Tracker section |
|---|---|---|
| `> 1000` | **On queue**: has taken a turn this round. The lowest value is the unit acting now. First taker gets 10000, each next one `previous − 10`. | Top list ("main queue") |
| `1 … 1000` | **Waiting**: its faction is up; shows a *Take Turn* button | Friendly / Hostile lists |
| `≤ 0` | **Not waiting**: other faction, or someone on its side already took the turn | Friendly / Hostile lists, no button |

Hidden combatants are ignored everywhere. Faction: characters and allies are friendly, adversities hostile, vehicles by
token disposition.

- **Start combat**: characters' focus refills, vehicles' charge refills, everyone's strike and threat reset to 0;
  friendlies become *waiting*, hostiles *not waiting*.
- **Take turn** (owner or GM clicks): the unit goes on queue; everybody else becomes *not waiting*. Start-of-turn
  conditions fire (doomed, poisoned, burning, bleeding). Allies may only take a turn once no non-ally friendly is waiting.
- The unit then uses actions. Only the acting unit may act, reactions excepted, and nobody may act while a side is
  still choosing who goes.
- **End turn**: if every non-defeated unit has acted → next round. Otherwise the *other* faction's remaining units
  become waiting; if it has none left, the same faction goes again.
- **Next round**: queue cleared, friendlies waiting again; looming goals count down and warn.
- **Cancel turn**: during a turn, undoes the *Take Turn*; while a side is choosing, resumes the turn that ended last.
  Clears any active boost.
- **End combat**: all dice pools zeroed, temporary effects deleted, flags cleared.
- Units joining mid-combat or changing disposition are slotted into the right list, except that a unit whose new side has
  finished loses its turn (rules-spec Q20).

Players cannot write combat documents, so their clicks are sent over the system socket
(`takeTurn`, `endTurn`, `cancelTurn`, `turnTakable`) and executed by the GM client, guarded by a `turnTakable` boolean
against two players clicking at once. The GM broadcasts `refreshSidebar` to raise an "Updating…" curtain on every client
while it issues its many sequential updates, lowered by a 500 ms timer.

## 5. Action pipeline (F4, F5, F7)

`AnimaPrimeItem#roll` is the single entry point (sheet card, action HUD, GM HUD):

1. **Gate**: combat active, no side still choosing, it is this unit's turn (reactions exempt). Skills skip all of this.
2. **Boost gate**: if a boost is active for this unit, the action's type must be in the boost's `actionTypes`.
3. **Script validations** (F8).
4. **Charge check**: `chargeDice >= cost (+1 if hexed and cost > 0)`.
5. Targets are captured from the user's targeted tokens, then dispatch by type:

| Type | Options dialog | Roll | Applied to the world |
|---|---|---|---|
| skill | difficulty 3–6 | rating d6 (+1 with Ctrl = help; 2 dice untrained) | nothing |
| maneuver | style (characters only) | see spec §3 | owner strike/charge; style side-effects; cost paid at roll time |
| strike / achievement | one dialog **per target**, sharing the owner's strike and focus budget | see spec §4–5 | target wounds/threat or goal progress; owner's dice and cost |
| power / boost / reaction / extra | confirm | none | cost; boost arms `flags.actionBoost` |

6. A chat card is posted with the dice grouped and coloured by kind.
7. **Application is done by the GM client**, in a `createChatMessage` hook that re-reads the snapshots in the message
   flags. Then `scriptAfterResolve` runs and any active boost is cleared.
8. For the acting player, a "Confirm End Turn" dialog opens after a resolving action.

**Rerolls.** If the owner is a character or vehicle with `reroll > 0`, the card is posted *unresolved* with **Reroll**
and **Commit** buttons. Reroll spends one, restores the owner and targets from the snapshot and rolls again with the
same options. Commit posts an "Action Committed!" message that carries the flags with `enableReroll: false`; that is
what triggers step 7. Committed ids are remembered so older cards of the same action refuse further clicks.

**Boosts.** Using a boost stores its scripts on the combat. The next strike/achievement prepends the boost's
`scriptBeforeResolve` to its own. Any resolved non-boost action clears it; so does deleting the boost's chat message.

## 6. Scripts (F8)

Three free-text fields per action, edited in a CodeMirror window (external `_CodeMirror` module):

- **Validations**: a comma-separated list of `{ "script": "<expression>", "message": "<error>" }` objects, wrapped in
  `[...]` and `JSON.parse`d; each expression is evaluated with `new Function("action","self","targets", …)`.
- **BeforeResolve**: statements run before the options dialog; may push per-target modifiers onto `dialogOptions`
  (e.g. `{ bonusDice: 2 }`), which are added to the player's choices.
- **AfterResolve**: statements run on the GM client after application.

Scripts see `action` (item system data), `self` (owner system data), `targets`/`target` (target system data + `name`,
`id`) and helpers `addCondition(entity, id)` / `checkCondition(entity, id)`. They mutate those objects in place and the
engine writes them back wholesale with `actor.update({ system })`.

## 7. Conditions (F6)

Fourteen custom statuses plus Foundry's dead/unconscious. Only *shielded* is a real Active Effect change (+2 defense);
the rest are `checkCondition(name)` look-ups scattered through the roll code. Effects are listed in
[rules-spec.md §6](rules-spec.md).

## 8. User interface

- **Character sheet** (940×790, fixed): name/race/profession header with a GM lock; portrait; wound track and defense
  with ± buttons; passion, background; traits & abilities list with a *Generic Roll*; personality traits; resistances;
  four dice pools (focus, strike, charge, threat) with ± buttons; rerolls; two tabs of action cards in two columns.
- **Adversity / ally / vehicle sheets**: compact read-only view for non-owners, full view for owners and the GM
  (the window is resized in a `renderActorSheet` hook).
- **Goal sheet**: type select (GM), difficulty, progress dice, looming turns; players see only a percentage for
  hostile goals.
- **Item sheets**: one generic action sheet showing whichever fields the type has; tiny skill/resistance sheets.
- **Action cards**: icon, name, description/effect/trigger lines, cells for ROLL, COST, SDL, TGTS, RNG, a gear badge
  when scripted. Click to use. GM Ctrl/Alt-click on a cell bumps the value for one use (D9).
- **Combat tracker**: queue on top; *Friendly Units* (allies last) and *Hostile Units* lists with *Take Turn*
  buttons; footer with cancel/end turn. Friendlies show exact wounds and threat; hostiles show two coloured dots.
- **Action HUD**: fixed on-canvas panel listing the acting unit's actions for its owner.
- **GM HUD**: toggled with Ctrl+Shift+F; name, ability, level → rolls a skill check for an ad-hoc NPC.
- **Chat cards**: per-type templates; dice colour-coded (ability, strike, focus, threat/progress, bonus, condition),
  voided dice crossed out, result line, reroll/commit buttons.
- **Hidden shortcuts**: holding Ctrl+Shift+Alt reveals *Refresh Basic Actions* on a sheet.
- **Look**: parchment-and-purple, Montserrat/Caveat from Google Fonts, per-client accent colour through HSL variables.
  This look is being **replaced**, not ported — see [visual-identity.md](visual-identity.md).

## 9. Housekeeping hooks (F13, F14)

- `createActor` (GM): grant basic actions from the matching compendium, Basic Maneuver first; set prototype token
  disposition (friendly for character/ally/goal, hostile for adversity), link actor data for everything but
  adversities, name display on hover.
- `createToken`: name display on hover.
- `preUpdateActor` on rename: rename every token of the actor in every scene (preserving prefix/suffix) and its combatants.
- `updateToken` on disposition change: re-slot the combatant.
- `updateItem`: re-render the action HUD.
- `createChatMessage`: wait for Dice So Nice; tag plain messages; auto-delete "added 1 strike die" notices after 5 s.

## 10. Defects and debt

Things the reboot must **not** carry over. Each is a requirement on the new design.

| # | Problem | Consequence |
|---|---|---|
| D1 | Results are applied in `createChatMessage` hooks on the GM client, from data in message flags | No GM online ⇒ nothing applies. Anyone who can create a message with crafted flags drives GM-side updates. Logic is split between roller and applier. |
| D2 | Message flags hold full item + actor + target snapshots | Every roll writes tens of kB to the world database and to every client. |
| D3 | Scripts are arbitrary JS from item data, executed on the GM client | Any player who can edit an item they own can run code with GM privileges. |
| D4 | Script results written back as whole `system` objects | Clobbers concurrent changes; no validation. |
| D5 | Multi-target dialogs awaited by polling every 200 ms; UI sequencing with `setTimeout` (500 ms curtain, 1 s temp-actor delete, 5 s message delete) | Latency, races, flicker. |
| D6 | Chains of single-field `update()` calls, one round-trip each | Slow turns; intermediate renders on every client. |
| D7 | Inline `<script>` blocks in templates with global `$(document)` handlers, re-registered on every render | Leaks listeners; breaks under AppV2 and CSP; logic in templates. |
| D8 | The GM HUD creates a real world actor, rolls, and deletes it a second later | Sidebar flicker, compendium/ownership side-effects, orphaned actors if the timer is lost. |
| D9 | GM one-use overrides stash the whole item in `system.originalValues` and restore it after the action | Lost on any interruption; recursive snapshots. |
| D10 | `createActionCardMacro` is called on `hotbarDrop` but never defined | Dropping anything on the hotbar throws. |
| D11 | Undeclared dependency on a `ColorPicker` global; declared dependency on `_CodeMirror` | `init` throws without the first; both are core features since v13. |
| D12 | Goals are recognised in the tracker by the token name containing "GOAL" | Misclassifies anything renamed. |
| D13 | `scenes.viewed` and `scenes.active` used interchangeably; owner resolved via first active token | Wrong token when the GM views another scene or an actor has several tokens. |
| D14 | Handlebars helper `itemOwnerHasCondition` checks the literal string `"condition"`; `debug` helper ships a `debugger` | Dead/incorrect code. |
| D15 | No localization, no tests, no lint | — |
| D16 | Fonts loaded from Google at runtime; a font path pointing at another system's folder | Offline/blocked ⇒ wrong fonts; 404s. |
| D17 | Release workflow commits a version bump on **every** push and overwrites one fixed release asset | No reproducible releases, noisy history. |
| D18 | Reroll restore does `actor.update(<entire snapshot>)` | Overwrites anything that changed since the roll, including items. |
| D19 | `token.actor.effects.clear()` on a hit only clears the local collection | Effects reappear; intent ("a wound clears conditions"?) unclear — see spec Q3. |

## 11. What it actually ran on

`system.json` declares v11, but the compendia were last written by core **13.346**: the system has been running on
Foundry v13 through deprecation shims. Version 14 removed the shims for everything deprecated since v12 (global
`mergeObject`/`duplicate`, among others the legacy code calls on load), so it is expected not to start there — this
was not tried. Either way nearly every API it touches is deprecated or redesigned
(see [foundry-migration.md](foundry-migration.md)); the reboot is a rewrite against v14, not an incremental port.
