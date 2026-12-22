# Foundry API migration: v11 → v14

How every Foundry API the legacy system uses maps onto the current one, and which newer facilities replace hand-built
machinery. Researched on 2026-12-22 against the official release notes and the Version 14 API reference.

**Target: Foundry VTT 14.371** ("Version 14 Stable 13", 2026-11-26) — the newest release. Version 15 development had
not started. Server needs Node.js 24.22.3+ (LTS) or 26.13.1+.

## How to read the confidence marks

| Mark | Meaning |
|---|---|
| ✔ API | Read in the v14 API reference (`foundryvtt.com/api/`, footer "14.371 Stable") |
| ✔ R13.x / R14.x | Stated in that build's release notes (`foundryvtt.com/releases/<build>`) |
| ◐ | Known from earlier versions or secondary sources; **not** confirmed against v14 in this research |
| ✘ | Sources conflict or the detail could not be found — settle it in a running v14 before relying on it |

Nothing here was executed: Foundry was not available where this was written. **WP-001 exists to run the skeleton in
v14 and resolve every ◐ and ✘ in §6.** When you confirm or refute an item, edit this file.

Reference entry points: API <https://foundryvtt.com/api/> · release notes <https://foundryvtt.com/releases/> ·
v14 breaking-changes board <https://github.com/orgs/foundryvtt/projects/67/views/8>.

---

## 1. Timeline that matters

| Version | What happened | Mark |
|---|---|---|
| v12 | ApplicationV2 introduced. Many renames (`label`→`name`, `icon`→`img`, `user`→`author`, …) with shims. | ◐ |
| v13 (13.341, Apr 2025) | Core UI rebuilt on ApplicationV2, incl. CombatTracker, ChatLog, Sidebar, TokenHUD. CSS cascade layers. Light/dark themes. CodeMirror built in. `User#query`. CombatantGroup. Default Actor/Item sheet registrations removed. Compatibility for v11-era deprecations **removed**. | ✔ R13.332–13.341 |
| v14 (14.359, Apr 2026) | Scene Levels, Active Effects V2, pop-out windows, MeasuredTemplate → Scene Regions, TinyMCE removed, `template.json` deprecated, chat visibility modes, everything deprecated since v12 removed. | ✔ R14.349–14.359 |
| v15 (not started) | Global class aliases (`Actor`, `Canvas`, …) stop working. | ✔ R13.332 |
| v16 | ApplicationV1 framework (`Application`, `FormApplication`, `Dialog`, `ActorSheet`, …) removed; legacy roll modes and `ChatLog.MESSAGE_PATTERNS` removed. | ◐ (V1 apps: community wiki) · ✔ R14.355 (roll modes) |

Consequence: write against `foundry.*` namespaces and ApplicationV2 only. ESLint enforces it (`eslint.config.js`).

## 2. Replacement table

Legacy column cites where the usage lives under `reference/legacy-v11/src/`.

### 2.1 Bootstrap, config, manifest

| Legacy | v14 | Mark |
|---|---|---|
| `template.json` | `documentTypes` in `system.json` + `TypeDataModel` classes in `CONFIG.Actor.dataModels` / `CONFIG.Item.dataModels` | ✔ R14.352, ✔ API |
| `gridDistance`, `gridUnits` | `grid: { distance, units }` | ◐ |
| `compatibility.minimum: "0.10.0"` | `{ minimum: "14", verified: "14.371" }` | ✔ API |
| `relationships.requires: _CodeMirror` | none — `<code-mirror>` is core | ✔ R13.332, ✔ API |
| `ColorPicker.register(...)` (undeclared module) | `game.settings.register` with a `ColorField`; `<color-picker>` element | ◐ |
| `"socket": true` + `game.socket.emit("system.animaprime")` | `CONFIG.queries` + `User#query` (see §3.1) | ✔ R13.335, ✔ API |
| `Actors.registerSheet(...)`, `Items.unregisterSheet("core", ItemSheet)` | `foundry.documents.collections.Actors.registerSheet(scope, SheetClass, { types, makeDefault, label })`. Core no longer registers default sheets, so there is nothing to unregister. | ✔ API, ✔ R13.341 |
| `loadTemplates([...])`, `renderTemplate(path, data)` | `foundry.applications.handlebars.loadTemplates` / `renderTemplate`. Parts declared in `PARTS` are loaded automatically. | ✔ API |
| `mergeObject`, `duplicate` | `foundry.utils.mergeObject`, `foundry.utils.deepClone` | ◐ |
| `CONFIG.statusEffects = [{ id, label, icon, changes }]` | A **record** keyed by id: `{ [id]: { id, name, img } }`. Arrays still accepted. | ✔ R14.352 (shape) · ◐ (`name`/`img`) |
| Handlebars helpers `eq ne lt gt lte gte and or not` registered by the system | Core provides exactly these (`eq` is strict `===`), plus `ifThen`, `checked`, `selectOptions`, `formGroup`, `formInput`, `numberInput`, `concat`, `localize`. **Register none of them.** | ✔ API |
| `flags.hotReload` in the manifest | Still the mechanism for CSS/HBS/JSON hot reload | ◐ |

### 2.2 Applications

| Legacy | v14 | Mark |
|---|---|---|
| `class X extends ActorSheet` / `ItemSheet` | `HandlebarsApplicationMixin(foundry.applications.sheets.ActorSheetV2 \| ItemSheetV2)` | ✔ API |
| `static get defaultOptions()` | `static DEFAULT_OPTIONS = { classes, position, window: { title, icon, resizable, controls }, actions, form: { handler, submitOnChange, closeOnSubmit } }` (merged up the class chain) | ✔ API |
| `get template()` | `static PARTS = { name: { template, scrollable, classes } }`; re-render one with `render({ parts: ["name"] })` | ✔ API (PARTS) · ◐ (`parts` option) |
| `getData()` | `async _prepareContext(options)`; per part `_preparePartContext(partId, context, options)` | ✔ API |
| `activateListeners(html)` + jQuery | `actions: { name: handler }` + `data-action="name"` in the template; handler is `(event, target)` with `this` = the app. Non-click listeners in `_onRender(context, options)` on `this.element`. | ✔ API |
| `tabs: [{ navSelector, contentSelector, initial }]` | `static TABS`, `tabGroups`, `changeTab(tab, group)` | ✔ API (names) · ◐ (config shape) |
| `this.object`, `this.actor` | `this.document`, `this.actor`, `this.token`, `this.isEditable` | ✔ API |
| `_updateObject`, `data-dtype` | `form.handler`; types come from the data model, so `data-dtype` is meaningless | ✔ API |
| `data-edit="img"` | `data-action="editImage"` (built into DocumentSheetV2) | ✔ API |
| Manual `dragstart` wiring on cards | ActorSheetV2's drag-drop: `_onDragStart`, `_onDrop`, `_onDropItem`, `_onDropActiveEffect`, `_onDropActor`, `_onDropFolder`, `_onSortItem` | ✔ API |
| `Dialog.confirm`, `new Dialog({ buttons, default, close })` | `foundry.applications.api.DialogV2.confirm / prompt / wait / input`. Button callback is `(event, button, dialog)`; read fields from `button.form.elements`. String content is sanitised. Dismissal resolves `null` (`rejectClose` defaults to false). | ✔ API, ✔ R13.333 |
| — | `DialogV2.query(user, type, config)` shows a dialog on **another user's** client and returns their answer | ✔ R13.335, ✔ API |
| `class X extends Application` with `popOut: false` (HUDs) | `ApplicationV2` with `window: { frame: false, positioned: false }`, placed by CSS | ✔ API |
| `class X extends FormApplication` + CodeMirror module (script editor) | A `<code-mirror name="…" language="javascript">` element inside the item sheet's form. No separate window. A `JavaScriptField` renders one by default. | ✔ API |
| `CONFIG.ui.combat = class extends CombatTracker` with `defaultOptions.template` | Subclass `foundry.applications.sidebar.tabs.CombatTracker` (AppV2). `PARTS`: `header`, `tracker`, `footer`. Override `_prepareTrackerContext`, `_prepareTurnContext(combat, combatant, index)`, `_getEntryContextOptions`; add entries to `actions`. | ✔ API |
| `Hooks.on("renderActorSheet", (sheet, html) => sheet.setPosition(...))` | Set position in the class; render hooks are `render<ClassName>(app, element: HTMLElement, context, options)` | ✔ API |
| Inline `<script>` in templates | Not possible and not wanted; behaviour lives in the application class | — |
| jQuery (`html.find`, `$(...)`) | DOM API. jQuery is deprecated in core with no stated removal version. | ✔ R13.341 |
| Window chrome styled by overriding core selectors | System CSS is in its own cascade layer; core themes are `.theme-dark` / `.theme-light` on the app root; opt elements in with `.themed`. Style through custom properties. | ✔ R13.332–13.333 |
| — | Any ApplicationV2 can be popped out into its own browser window (`detachWindow`). Do not assume `document` is the app's document — use `this.element.ownerDocument`. | ✔ R14.349, ✔ API |

### 2.3 Documents and data

| Legacy | v14 | Mark |
|---|---|---|
| `this._source.img = x; await this.updateSource()` in `_preCreate` | `this.updateSource({ img })` | ◐ |
| `actor.update({ system: wholeObject })` | Update only changed paths: `actor.update({ "system.threatDice": n })`; batch across documents with `Actor.updateDocuments([...])` | ◐ |
| `actor.temporaryEffects.filter(e => e.name == x)` | `actor.statuses.has(id)` | ✔ API |
| `token.object.toggleEffect(cfg, false)`, `tokenDoc.toggleActiveEffect(cfg, { active })` | `actor.toggleStatusEffect(statusId, { active, overlay })` | ✔ API (new) · ◐ (old ones gone) |
| Active Effect `changes: [{ key, mode: 2, value }]` | Changes are `{ key, type, value, phase, priority }`; `mode` became a string `type`; `value` is JSON-parsed | ✔ R14.352, ✔ API |
| ″ location of `changes` | Release notes: moved to `effect.system.changes`. API type `ActiveEffectData` still lists a top-level `changes`. | ✘ |
| Deleting temporary effects by hand at combat end | Effects can carry a duration with an **expiry event** (start/end of combat, round or turn); `ActiveEffect.registry` expires them | ✔ R14.353 |
| `actor.getActiveTokens()[0]` to find "the" token | Carry the token's UUID through the workflow; resolve with `fromUuid` | — |
| `game.user.targets`, `game.user.updateTokenTargets([])` | `game.user.targets` is still a `Set<Token>`. Clearing: `token.setTarget(false, { releaseOthers })` per token | ✔ API · ✘ (bulk clear: `canvas.tokens.setTargets`?) |
| `Combatant` state smuggled through `initiative` | `Combatant` has `type` and `system`: give it a `TypeDataModel`. Owners may update `system` on their own combatants. | ✔ API, ✔ R13.334 |
| `combat.update({ "flags.actionBoost": … })` | `Combat` has `system` too: model it | ✔ API (field exists) |
| `Combat#startCombat/nextRound/endCombat` overrides | Same methods exist. Prefer the lifecycle callbacks, which run **once, on one designated GM client**: `_onStartTurn(combatant, context)`, `_onEndTurn`, `_onStartRound(context)`, `_onEndRound`, `_onEnter`, `_onExit` | ✔ API |
| `combat.setInitiative(id, value)`, custom sort | `setInitiative` exists; ordering via `_sortCombatants(a, b)` | ✔ API |
| — | Hooks `combatStart`, `combatTurn`, `combatRound` (initiating client, before the update); `combatTurnChange(combat, prior, current)` (all clients, after) | ✔ API |
| — | Combats are no longer tied to a scene by default | ✔ R13.334 |
| `-=key` deletion syntax | Deprecated for `DataFieldOperator` values | ✔ R14.349 |
| Assigning to documented-readonly members | Now throws | ✔ R14.355 |

### 2.4 Chat and dice

| Legacy | v14 | Mark |
|---|---|---|
| `ChatMessage.create({ user: game.user._id, … })` | `author` (defaults to the current user — omit it) | ✔ API (field) |
| `message.type == 5` | `message.isRoll`; presentation is `style` (`CONST.CHAT_MESSAGE_STYLES`); `type` is now the document **sub-type** | ✔ API (`isRoll`, `style`, `type`) · ◐ (constants) |
| Everything in `message.flags` | `ChatMessage` has `type` + `system`: register sub-types with data models in `CONFIG.ChatMessage.dataModels` and declare them under `documentTypes.ChatMessage` | ✔ API (fields) · ◐ (registration) |
| `Hooks.on("renderChatMessage", (msg, [html]) => …)` | `renderChatMessageHTML(message, html: HTMLElement, context)`; or override `ChatMessage#renderHTML()` in the document class | ✔ API |
| `roll.evaluate({ async: true })` | `await roll.evaluate()`; `evaluateSync()` exists | ✔ API |
| `roll.render({ template, flavor })` abused to pass data | Render the card from `message.system` in `renderHTML`; keep `rolls` for Dice So Nice and totals | — |
| `roll.toMessage(data)` with roll modes | `toMessage(data, { messageMode, create })`; roll modes → message visibility modes | ✔ API, ✔ R14.355 |
| Counting 3+ by hand | Dice modifier `cs`, e.g. `6d6cs>2`. Die results expose per-die data. Our rules take plain faces, so either works. | ✔ API (`cs>`) · ◐ (result shape) |
| `game.dice3d.waitFor3DAnimationByMessageID` | Dice So Nice API — check its v14 release | ◐ |
| Rich text via TinyMCE | ProseMirror only (`<prose-mirror>`); TinyMCE removed | ✔ R14.354 |

## 3. Core facilities that replace legacy machinery

### 3.1 Queries: the GM-authority channel ✔ R13.335, ✔ API

`await user.query(queryName, queryData, { timeout })` runs a handler registered in `CONFIG.queries[queryName]` on that
user's client and resolves with its JSON-serialisable return value. `game.users.activeGM` picks the GM (◐ exact
accessor; `User#isActiveGM` ✔). `User.queryMany` fans out (✔ R14.352). The handler also receives the sender (✔ R14.352;
◐ exact signature).

This replaces the socket protocol, the `turnTakable` lock, the "Updating…" curtain and the `createChatMessage`
appliers (D1, D5): the player awaits one call, the GM client validates and applies, the promise resolves when it is done.

### 3.2 Combatant and Combat data models ✔ API

Turn state becomes explicit data (`combatant.system.turnState: "waiting" | "acted" | "idle"`, `system.actedOrder`)
instead of magic initiative ranges; boost and reroll bookkeeping becomes `combat.system`. `_sortCombatants` orders the
tracker from it.

### 3.3 ChatMessage sub-types ✔ API (fields)

One sub-type per card kind (`skill`, `maneuver`, `strike`, `achievement`, `action`), each with a small schema: actor and
item UUIDs, choices made, die faces, computed outcome, commit state. Kills D2 and makes cards re-renderable in a new
visual identity without touching stored messages.

### 3.4 Effect expiry events ✔ R14.353

"Until the end of combat" is a duration, not cleanup code. *Supported* ("until your next maneuver") can be a custom
event announced through `ActiveEffect.registry` (◐ API details).

### 3.5 `<code-mirror>` and data-model forms ✔ API

Script editing needs no dependency and no extra window. `formGroup`/`formInput` render inputs straight from model fields
with labels from `LOCALIZATION_PREFIXES`.

### 3.6 `DialogV2.query` ✔ API

Ask one specific user something — e.g. offer a reaction to its owner, or confirm end of turn.

### 3.7 Not needed, but be aware

CombatantGroup documents (✔ R13.338) could model factions; token turn markers (✔ R13.332) highlight the acting unit for
free; Scene Regions replaced measured templates (✔ R14.352) should zones ever be modelled; ProseMirror is the only rich
text editor.

## 4. Rules for new code

1. `foundry.*` namespaces only; no global class aliases, no jQuery, no ApplicationV1. Lint fails otherwise.
2. No `template.json`. Stored data is declared in `src/data/` and nowhere else.
3. Privileged changes go through one query to the GM client. Never apply game results from a chat or render hook.
4. Messages store ids and outcomes, never document snapshots.
5. Never touch `document`/`window` globals from an application — use `this.element` and its `ownerDocument`.
6. Every user-visible string is a localization key present in **all** `lang/*.json` files.
7. One awaited operation per user action; no timers for sequencing.

## 5. Legacy world upgrade path

Worlds keep working only if the package id stays `animaprime` ([ADR-0002](adr/0002-system-id.md)).

- Actor/item data: `migrateData` in each model normalises old shapes on load (covered for every field found in the
  extracted compendia; real world data may hold more — WP-012).
- Combats in progress and old chat cards: not migrated. Old cards render as plain messages.
- A v11/v13 world must be opened by Foundry v14 itself first (core migration), on a **copy**.

## 6. To verify in a running v14 (WP-001)

| # | Check | Why it is uncertain |
|---|---|---|
| V1 | The skeleton loads with no console errors or deprecation warnings | Never executed |
| V2 | `CONFIG.statusEffects` assigned as a record of `{ id, name, img }` shows our conditions on the Token HUD, localized | Shape from release notes only |
| V3 | Where `changes` live on a v14 ActiveEffect, and the `type` string for "add" | Sources conflict |
| V4 | `CONFIG.queries` handler signature and how to address the active GM | Not in the pages read |
| V5 | Registering ChatMessage / Combatant / Combat sub-types: `documentTypes` entry + `CONFIG.<Doc>.dataModels`; whether a `base` type is still creatable | Not in the pages read |
| V6 | `render({ parts })`, `static TABS` config shape, `HandlebarsTemplatePart` fields | API page 404 |
| V7 | Programmatic target clearing | Not found |
| V8 | `flags.hotReload` works for CSS/HBS/lang | Prior knowledge |
| V9 | How system CSS is layered by core, and that our nested `@layer animaprime.*` order holds | Stated in one line of R13.332 |
| V10 | `ColorField` world/client setting renders a colour picker | Prior knowledge |
| V11 | Compendia built by `@foundryvtt/foundryvtt-cli` 3.x open in 14.371 | Never executed |
| V12 | A copy of a legacy world loads: actor/item `system` data survives `migrateData` | Never executed |
| V13 | Dice So Nice has a v14 release and how to await its animation | External module |
