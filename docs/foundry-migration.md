# Foundry API migration: v11 → v14

How every Foundry API the legacy system uses maps onto the current one, and which newer facilities replace hand-built machinery. Researched on 2026-12-22 against the official release notes and the Version 14 API reference.

**Target: Foundry VTT 14.371** ("Version 14 Stable 13", 2026-11-26) — the newest release. Version 15 development had not started. Server needs Node.js 24.22.3+ (LTS) or 26.13.1+.

## How to read the confidence marks

| Mark | Meaning |
| --- | --- |
| ✔ obs | **Observed in 14.371** by WP-001 (2026-12-22): run in the test world, not only read |
| ✔ API | Read in the v14 API reference (`foundryvtt.com/api/`, footer "14.371 Stable") |
| ✔ R13.x / R14.x | Stated in that build's release notes (`foundryvtt.com/releases/<build>`) |
| ◐ | Known from earlier versions or secondary sources; **not** confirmed against v14 in this research |
| ✘ | Sources conflict or the detail could not be found — settle it in a running v14 before relying on it |

The first version of this file was written without a running Foundry. WP-001 then ran the skeleton in 14.371; §6 holds the results, and rows marked ✔ obs were seen working. Every other mark is still documentation only. When you confirm or refute an item, edit this file.

Reference entry points: API <https://foundryvtt.com/api/> · release notes <https://foundryvtt.com/releases/> · v14 breaking-changes board <https://github.com/orgs/foundryvtt/projects/67/views/8>.

---

## 1. Timeline that matters

| Version | What happened | Mark |
| --- | --- | --- |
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
| --- | --- | --- |
| `template.json` | `documentTypes` in `system.json` + `TypeDataModel` classes in `CONFIG.Actor.dataModels` / `CONFIG.Item.dataModels` | ✔ obs |
| `gridDistance`, `gridUnits` | `grid: { distance, units }` | ✔ obs |
| `compatibility.minimum: "0.10.0"` | `{ minimum: "14", verified: "14.371" }` | ✔ API |
| `relationships.requires: _CodeMirror` | none — `<code-mirror>` is core | ✔ R13.332, ✔ API |
| `ColorPicker.register(...)` (undeclared module) | `game.settings.register` with `type: new ColorField(...)`: the settings window renders a `<color-picker>`; the value read back is a `Color` (`.css` gives `#rrggbb`) | ✔ obs |
| `"socket": true` + `game.socket.emit("system.animaprime")` | `CONFIG.queries` + `User#query` (see §3.1) | ✔ obs |
| `Actors.registerSheet(...)`, `Items.unregisterSheet("core", ItemSheet)` | `foundry.documents.collections.Actors.registerSheet(scope, SheetClass, { types, makeDefault, label })`. Core no longer registers default sheets, so there is nothing to unregister. | ✔ obs |
| `loadTemplates([...])`, `renderTemplate(path, data)` | `foundry.applications.handlebars.loadTemplates` / `renderTemplate`. Parts declared in `PARTS` are loaded automatically. | ✔ API |
| `mergeObject`, `duplicate` | `foundry.utils.mergeObject`, `foundry.utils.deepClone` | ◐ |
| `CONFIG.statusEffects = [{ id, label, icon, changes }]` | Assign a record `{ [id]: { id, name, img } }` or an array. Core copies either into one array that is **also** indexed by id, so `CONFIG.statusEffects.poisoned` works and `Array.isArray` is true. Optional per entry: `order`, `hud`, `duration`. | ✔ obs (record, `name`, `img`, `duration`) |
| Handlebars helpers `eq ne lt gt lte gte and or not` registered by the system | Core provides exactly these (`eq` is strict `===`), plus `ifThen`, `checked`, `selectOptions`, `formGroup`, `formInput`, `numberInput`, `concat`, `localize`. **Register none of them.** | ✔ API |
| `flags.hotReload` in the manifest | Still the mechanism for CSS/HBS/JSON hot reload, but only when the **server** option `hotReload` is on (default off; Foundry's application configuration) | not observed, see V8 |

### 2.2 Applications

| Legacy | v14 | Mark |
| --- | --- | --- |
| `class X extends ActorSheet` / `ItemSheet` | `HandlebarsApplicationMixin(foundry.applications.sheets.ActorSheetV2 \| ItemSheetV2)` | ✔ API |
| `static get defaultOptions()` | `static DEFAULT_OPTIONS = { classes, position, window: { title, icon, resizable, controls }, actions, form: { handler, submitOnChange, closeOnSubmit } }` (merged up the class chain) | ✔ API |
| `get template()` | `static PARTS = { name: { template, scrollable, classes } }`; re-render one with `render({ parts: ["name"] })` (the other parts keep their DOM nodes) | ✔ obs |
| `getData()` | `async _prepareContext(options)`; per part `_preparePartContext(partId, context, options)` | ✔ API |
| `activateListeners(html)` + jQuery | `actions: { name: handler }` + `data-action="name"` in the template; handler is `(event, target)` with `this` = the app. Non-click listeners in `_onRender(context, options)` on `this.element`. | ✔ API |
| `tabs: [{ navSelector, contentSelector, initial }]` | `static TABS = { group: { tabs: [{ id, icon, label }], initial, labelPrefix } }`, `tabGroups`, `changeTab(tab, group)`; details in V6 | ✔ obs |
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
| Window chrome styled by overriding core selectors | System CSS is in its own cascade layer; core themes are `.theme-dark` / `.theme-light` on **`body`** (✔ obs; the app root had no theme class with the default settings); opt elements in with `.themed`. Style through custom properties. | ✔ R13.332–13.333 |
| — | Any ApplicationV2 can be popped out into its own browser window (`detachWindow`). Do not assume `document` is the app's document — use `this.element.ownerDocument`. | ✔ R14.349, ✔ API |

### 2.3 Documents and data

| Legacy | v14 | Mark |
| --- | --- | --- |
| `this._source.img = x; await this.updateSource()` in `_preCreate` | `this.updateSource({ img })` | ◐ |
| `actor.update({ system: wholeObject })` | Update only changed paths: `actor.update({ "system.threatDice": n })`; batch across documents with `Actor.updateDocuments([...])` | ◐ |
| `actor.temporaryEffects.filter(e => e.name == x)` | `actor.statuses.has(id)` | ✔ API |
| `token.object.toggleEffect(cfg, false)`, `tokenDoc.toggleActiveEffect(cfg, { active })` | `actor.toggleStatusEffect(statusId, { active, overlay })`. Beware expired effects, see §3.4 | ✔ obs (new) · ◐ (old ones gone) |
| Active Effect `changes: [{ key, mode: 2, value }]` | Changes are `{ key, type, value, phase, priority }`; `mode` became a string `type`; `value` is JSON-parsed | ✔ obs (`key`, `type`, `value`, `phase`) |
| ″ location of `changes` | Stored in `effect.system.changes`. `effect.changes` still reads them; a top-level `changes` with a numeric `mode` is converted on creation, without a warning. | ✔ obs |
| Deleting temporary effects by hand at combat end | Effects can carry a duration with an **expiry event** (start/end of combat, round or turn); `ActiveEffect.registry` expires them (§3.4) | ✔ obs |
| `actor.getActiveTokens()[0]` to find "the" token | Carry the token's UUID through the workflow; resolve with `fromUuid` | — |
| `game.user.targets`, `game.user.updateTokenTargets([])` | `game.user.targets` is still a `Set<Token>`. Clear all: `canvas.tokens.setTargets([])`; set many: `setTargets(ids, { mode: "replace" \| "acquire" \| "release" })`. `user.updateTokenTargets` is gone. | ✔ obs |
| `Combatant` state smuggled through `initiative` | `Combatant` has `type` and `system`: give it a `TypeDataModel`. Owners may update `system` on their own combatants, **so turn state stored there is player-writable** (§3.2). | ✔ obs |
| `combat.update({ "flags.actionBoost": … })` | `Combat` has `system` too: model it. Players cannot write it, but they **can** write `round` and `turn` (§3.2). | ✔ obs |
| `Combat#startCombat/nextRound/endCombat` overrides | Same methods exist. Prefer the lifecycle callbacks, which run **once, on one designated GM client**: `_onStartTurn(combatant, context)`, `_onEndTurn`, `_onStartRound(context)`, `_onEndRound`, `_onEnter`, `_onExit` | ✔ API |
| `combat.setInitiative(id, value)`, custom sort | `setInitiative` exists; ordering via `_sortCombatants(a, b)` | ✔ API |
| — | Hooks `combatStart`, `combatTurn`, `combatRound` (initiating client, before the update); `combatTurnChange(combat, prior, current)` (all clients, after) | ✔ API |
| — | Combats are no longer tied to a scene by default | ✔ R13.334 |
| `-=key` deletion syntax | Deprecated for `DataFieldOperator` values | ✔ R14.349 |
| Assigning to documented-readonly members | Now throws | ✔ R14.355 |

### 2.4 Chat and dice

| Legacy | v14 | Mark |
| --- | --- | --- |
| `ChatMessage.create({ user: game.user._id, … })` | `author` (defaults to the current user — omit it) | ✔ API (field) |
| `message.type == 5` | `message.isRoll`; presentation is `style` (`CONST.CHAT_MESSAGE_STYLES`); `type` is now the document **sub-type** | ✔ API (`isRoll`, `style`, `type`) · ◐ (constants) |
| Everything in `message.flags` | `ChatMessage` has `type` + `system`: register sub-types with data models in `CONFIG.ChatMessage.dataModels` and declare them under `documentTypes.ChatMessage` | ✔ obs |
| `Hooks.on("renderChatMessage", (msg, [html]) => …)` | `renderChatMessageHTML(message, html: HTMLElement, context)`; or override `ChatMessage#renderHTML()` in the document class | ✔ obs (override) · ✔ API (hook) |
| `roll.evaluate({ async: true })` | `await roll.evaluate()`; `evaluateSync()` exists | ✔ API |
| `roll.render({ template, flavor })` abused to pass data | Render the card from `message.system` in `renderHTML`; keep `rolls` for Dice So Nice and totals | — |
| `roll.toMessage(data)` with roll modes | `toMessage(data, { messageMode, create })`; roll modes → message visibility modes | ✔ API, ✔ R14.355 |
| Counting 3+ by hand | Dice modifier `cs`, e.g. `6d6cs>2`. Die results expose per-die data. Our rules take plain faces, so either works. | ✔ API (`cs>`) · ◐ (result shape) |
| `game.dice3d.waitFor3DAnimationByMessageID` | Same method; module 6.4.6 lists 14.371 as verified (V13) | read in public sources, not run |
| Rich text via TinyMCE | ProseMirror only (`<prose-mirror>`); TinyMCE removed | ✔ R14.354 |

## 3. Core facilities that replace legacy machinery

### 3.1 Queries: the GM-authority channel ✔ obs

`await user.query(queryName, queryData, { timeout })` runs a handler registered in `CONFIG.queries[queryName]` on that user's client and resolves with its JSON-serialisable return value. `game.users.activeGM` is the GM to ask. `User.queryMany` fans out (✔ R14.352, not run). Observed between a player and a GM client:

- Handler signature: `async (queryData, { user, timeout }) => result`. `user` is the sending `User` document.
- The name must also be registered on the **sender**, or `query` throws `User query '…' is not registered`.
- An error thrown in the handler rejects the sender's promise with the same message.
- `timeout` rejects with `operation has timed out`. Nothing cancels the handler on the GM (read in the client source, not observed), so it may still apply its changes: a retry must be harmless. Without `timeout`, a 1.5 s handler was awaited normally.
- A user may query themself, so a GM can use the same path as a player.
- The sender needs the `QUERY_USER` permission; the Player role has it by default and the GM can take it away.
- The query goes to **every window** the asked user has open; each runs the handler and the first answer wins. `src/net/window.mjs` picks one window.
- Always pass `timeout`. Without one, an asked user who disconnects leaves the asker waiting for ever (read in the server code). If the asker's own connection drops, neither answer nor timeout arrives; `askGM` keeps its own deadline.
- Queries that arrive while a client loads are held and delivered just before `ready` (read in the client source).
- `foundry.documents.modifyBatch` writes several operations in one request, and the server checks all before writing any. It does not reject when the server refuses (it returns fewer results), and it skips an invalid update but writes the rest (read). `create` with `keepId: true` fails if the `_id` exists.
- One batch may hold updates of an unlinked token's actor (sent as its `ActorDelta`), updates and deletions of effects on it, and a new message (run with the installed client classes in Node and an imitation server, WP-014; not in Foundry).

This replaces the socket protocol, the `turnTakable` lock, the "Updating…" curtain and the `createChatMessage` appliers (D1, D5): the player awaits one call, the GM client validates and applies, the promise resolves when it is done.

#### 3.1.1 Lost connections (WP-026)

- The server pings every 20 s and allows 600 s for the answer, so a connection that dies in silence goes unnoticed for up to about ten minutes (read in the installed source).
- After a noticed drop core tries 10 times, about 0.5 s apart, then leaves for an error page (read). It reloads after a drop of 5 s or more; after a shorter one the page goes on without what it missed (✔ obs).
- `src/net/connection.mjs` replaces both. `game.socket.io.reconnectionAttempts()` and `reconnectionDelayMax()` can be set on the live socket, and `game.socket.io.engine.close()` starts the reconnection (✔ obs).
- `<prose-mirror>.isDirty()` stays true after its value was reset, as in the chat input (✔ obs).
- Until the interface exists, core's `disconnect` listener throws, and socket.io then never reconnects (✔ obs). `game.socket.connect()` starts it again.
- After each connection the server sends `session`: `null` when the session is gone, followed by a disconnect (read); `userId: null` when the user is no longer logged in to the world (✔ obs).
- `foundry.applications.detached.querySelectorAll()` searches the main and all detached windows (✔ obs).

### 3.2 Combatant and Combat data models ✔ obs

Turn state becomes explicit data (`combatant.system.turnState: "waiting" | "acted" | "idle"`, `system.actedOrder`) instead of magic initiative ranges; boost and reroll bookkeeping becomes `combat.system`. `_sortCombatants` orders the tracker from it. _(Built differently in WP-016: all of it is in `combat.system`, see architecture §3.)_

Observed write access of a **player** (no query involved): `system` of a combatant they own, and `round` and `turn` of any combat, can be written; `combat.system` and other users' combatants cannot. Turn state that must be trustworthy belongs in `combat.system`, or the GM side must not trust `combatant.system`.

Core UI creates combats and combatants **without a type**, which makes them `base`. Registering the model for `base` (`CONFIG.Combatant.dataModels.base = Model` during `init`) covers those documents and needs no `documentTypes` entry; observed for `Combatant`, including after a reload.

- Observed in 14.371 (WP-031): while a button outside a `<form>` has the focus, Foundry takes Tab and Space for its own shortcuts (next token, pause). Windows with buttons need `tag: "form"`.

Observed for WP-016 with the installed client classes of 14.371 in Node, without a server; to be seen in Foundry:

- `Combat#setupTurns` hands `_sortCombatants` to `sort` without `this`, and runs again only when `combatants` changed. An order that depends on `system` needs a sort in `prepareDerivedData`.
- The lifecycle callbacks and the expiry events `turnStart` and `turnEnd` come from a change of `round` or `turn`. With `turn` null in between, Foundry reports neither the end of a turn nor the start of the first one of a round: call `ActiveEffect.registry.refresh("turnStart", { combat })` oneself. `roundEnd` and `roundStart` effects expire already when a fight begins.
- `Combat#_manageTurnEvents` walks through every turn between `previous` and `current` on the active GM's client, and effects end on the way. Any player can write `round` and `turn`, so a false number ends effects for good, and a large one blocks the page. `ActiveEffect.registry.refresh`, with any event, also ends whatever is over by the `round` of the moment. Read in the source of 14.371 and seen with its classes in Node, not in a running Foundry (WP-016).
- `ActiveEffect#isTemporary` is true only with an expiry or a finite duration. In v11 every effect with a status was temporary; now a condition without a duration is not.
- The hooks `create…`, `update…` and `deleteActiveEffect` run before the token of the actor has its new values, `disposition` for one. Both happen without a pause, so a microtask later all is up to date.
- Deleting a Combat refreshes `combatEnd` by itself. Effects deleted before it in the same `modifyBatch` are gone by then.

Records that grow, seen in Node with the client and the server classes of 14.371 together, not in a running Foundry (WP-029b):

- An update of one key of a `TypedObjectField`, `{ "system.states.12": entry }`, sends that entry only, and the server stores it beside the others. An `ArrayField` is sent whole each time.
- `new foundry.data.operators.ForcedDeletion()` as the value of a key takes it out, and `new foundry.data.operators.ForcedReplacement({})` empties the whole field. Both work inside `system` too, though the server has no model of a system's types, and in schema fields of messages.
- A batch that deletes a document and creates one with the same id is refused, whole: "The _id […] already exists within the parent collection". Update the one that is there instead.
- An effect of an actor is inherited by the copies of its unlinked tokens, and goes with it. A batch that deletes or creates the same effect on the actor and then on such a copy is written up to there and fails at the copy, though every part was fine when it was looked at. With the copy first, both are written (WP-029e; `applyChanges` orders them). An effect created on a copy like that is its own afterwards: it stays when the one of the actor ends.
- A field that a new version no longer has is dropped by the client when it loads the document, but stays in the stored document until that is deleted. Harmless for a fight.
- The server refuses a player's update of `system` of a Combat ("lacks permission to update Combat"). `round` and `turn` are what it lets players write.

### 3.3 ChatMessage sub-types ✔ obs

One sub-type per card kind (`skill`, `maneuver`, `strike`, `achievement`, `action`), each with a small schema: actor and item UUIDs, choices made, die faces, computed outcome, commit state. Kills D2 and makes cards re-renderable in a new visual identity without touching stored messages.

Observed: a message with 3 faces, an actor UUID and a state, with empty `content`, took 586 bytes, and re-rendered when its `system` changed. **An author can edit their own message**, faces and state included, after posting it: neither is proof of anything for the GM side.

Read in the installed 14.371 source for WP-015, not run:

- The server sends every client the whole world: all messages, whispers to others included, and all settings of all users. **No field of a world document can be secret.** Whispers and blind messages are only hidden by the client. The socket action "get" asks for no permission either, compendiums included (read for WP-029), so the only place a player cannot read is the storage of a GM's own browser, which another GM or another machine does not have.
- A player can create messages of any type, only with themselves as `author`, and cannot change or delete those of others. So a card is genuine when a GM wrote it.
- `ChatMessage#renderHTML(options)` hands unknown options on to the third argument of the `renderChatMessageHTML` hook, which runs before it returns.
- A `system` with its own `renderHTML` replaces the whole message, header and buttons included, and its hook gets no third argument.
- Each serialized `Roll` in `rolls` takes about 250 bytes and 31 more for each die. `isRoll` looks at `rolls` only.
- `TypedObjectField` stores only the keys it is given, and `new NumberField({ required: false, initial: undefined })` nothing when it has no value (✔ obs in Node, with Foundry's own `common`).

Read in the installed 14.371 source for WP-014, and the first point observed in Node with its client classes:

- `ChatMessage.applyMode(data, mode)` takes `game.user` for the roller: "self" whispers to them, "gm" to the GMs without them. Whoever writes a message for somebody else has to fill `whisper` and `blind` itself. `game.settings.get("core", "messageMode")` is a client setting: `public`, `gm`, `blind`, `self`, `ic`, or a module's. Rolls treat `ic` as public.
- A message without `rolls` that is whispered to others is not in the log at all, where a roll shows "rolled privately".
- `Scene#view` asks for no permission. Navigation offers a scene that is active, in view, or has `navigation` and LIMITED permission; a GM or a teleporter can pull anyone to any scene. `user.viewedScene` is what that user's client says of itself; the server passes it on unchecked.
- A dynamic `import()` that failed is fetched again on the next call in Chrome and Edge (✔ obs), but older rules let a browser remember the failure for the address until the page reloads: use another address, such as `?attempt=1`.

Documents created together come back in arbitrary order (✔ obs, 14.371: scenes, actors, tokens and items; 7 to 9 of 12 runs differed). Never match a result to its input by position.

### 3.4 Effect expiry events ✔ obs

"Until the end of combat" is a duration, not cleanup code. _Supported_ ("until your next maneuver") can be a custom event announced through `ActiveEffect.registry`. Observed:

- `duration: { expiry: "combatEnd" }` with no `value` lasted until the combat was deleted (combat started, actor in it; by the source, an actor outside the combat does not expire). Core events: `combatStart`, `roundStart`, `turnStart`, `combatEnd`, `roundEnd`, `turnEnd`. The duration can sit in the `CONFIG.statusEffects` entry, so toggling the condition carries it.
- Custom event: register `CONFIG.ActiveEffect.expiryEvents["animaprime-reboot.x"] = label`, then call `ActiveEffect.registry.refresh("animaprime-reboot.x", { actors: new Set([actor]) })`. Only the active GM's client writes.
- **Set `CONFIG.ActiveEffect.expiryAction = "delete"`.** The default `"update"` keeps the effect with `duration.expired: true`. The status goes away, but `toggleStatusEffect(id, { active: true })` then finds the expired effect, returns `true` and applies nothing: the condition cannot be applied again until that effect is deleted.

### 3.5 `<code-mirror>` and data-model forms ✔ API

Script editing needs no dependency and no extra window. `formGroup`/`formInput` render inputs straight from model fields with labels from `LOCALIZATION_PREFIXES`.

### 3.6 `DialogV2.query` ✔ API

Ask one specific user something — e.g. offer a reaction to its owner, or confirm end of turn.

### 3.7 Not needed, but be aware

CombatantGroup documents (✔ R13.338) could model factions; token turn markers (✔ R13.332) highlight the acting unit for free; Scene Regions replaced measured templates (✔ R14.352) should zones ever be modelled; ProseMirror is the only rich text editor.

### 3.8 Actors, their tokens and their names (WP-017)

Read in the installed 14.371 client, and seen with its client classes in Node against an imitated server; not yet in a running Foundry:

- Renaming an actor changes nothing else: neither its prototype nor its tokens. A duplicate is called "Goblin (Copy)", its prototype still "Goblin".
- An unlinked token that is created under another name than its actor's, "Goblin (2)" for one, gets that name in `delta.name` too. So `delta.name` does not mean that somebody renamed the copy.
- A combatant shows a new token name only once the combat is prepared again: `name` is filled in when it is empty, and then stays.
- `_preCreate(data)` of an actor gets only what the creator asked for, `prototypeToken` without defaults. A copy, an import and `Actor.create(new Actor(…))` bring all of it.
- `WorldCollection#fromCompendium` drops `sort` unless told `clearSort: false`. Items made from compendium data keep it if one copies the data oneself.
- The world setting `prototypeTokenOverrides` has the last word over what `_preCreate` writes. The part for one actor type does not reach a new actor before the page is loaded again.
- Creating and deleting items of an actor, of an unlinked copy too, and an update of the actor go into one `modifyBatch`.
- Replacing an item of a base actor leaves a copy that had changed that item with both: its changed one is now a card of its own.
- `createItem` is not called for the items an actor is created with; `updateActor` is called for a copy when its delta changes, `createActor` never.
- `gmOnlyFields` guard the update of a world actor, of its items and of world items: a player's request that names one is refused whole ("may only be modified by a GM or Assistant GM user"), however it is written (dotted, with an operator, through the actor). On creation by a player the value is dropped, so a player's duplicate of an actor loses it, and items that come inside another document do too. Run with the server's own classes in Node (WP-022b), the update of an actor seen in 14.371. What they do not guard:
  - **What an unlinked token holds of its own** (`ActorDelta`). The server knows the type of an item in `actor.update({ items })` or `token.update({ delta: { items } })` only from the request or from what the token holds already. For a card that it does not hold yet, a request without `type`, or with another one, writes every field; so does a token that a player creates with such a delta. `delta.system` is not checked at all (`enableEdit`, `category`). Seen in 14.371 for the script of a card and for `enableEdit`, the rest run with the server's classes in Node.
  - **Taking them away.** An owner may replace `system` as a whole with a `ForcedReplacement` that leaves them out, and delete the card.
  - Never go by such a value on the GM's client without `trustedValue` of `src/documents/trust.mjs`, or `isTrusted` or `requireTrusted` of `src/net/gm-only.mjs`. ESLint refuses to read one from `system` in `src/net`, `src/documents` and `src/gm*.mjs`.
- **Effects pass every guard, on linked actors too.** Whoever owns an actor may give it any effect, and Foundry follows the `key` of a change wherever it leads, on every page. `system.turns` changes what is read after effects. `_source.system.turns` changes the **stored** value in memory, so reading `_source` is not enough either. Run with the client classes of 14.371 in Node (WP-027b); not the server's answer to such an effect. Keys that go through `items`, `parent`, `collection` or `token` reached nothing, but some broke the actor's preparation. `AnimaPrimeActiveEffect` lets an effect change declared fields only, and none that is GM-only.
- **An unlinked token without a stored `delta` loses the first change of its actor with the second.** The server keeps scenes in memory, and there the token does not take the first change over. Open pages stay right until they are loaded again. Seen in 14.371, and reproduced with its own client and server classes in Node (WP-022c). Affected: tokens that came with their scene, linked ones that were unlinked, those that got their actor later. `token._source.delta` tells, not `token.delta`, which builds one.
  - The cure is an empty delta before the first change: `token.update({ delta: {} }, { diff: false })`. Without `diff: false` the client sends nothing. Together with `actorLink: false` the server refuses it. `src/net/token-deltas.mjs` does it on the active GM's page.
- `_stats.lastModifiedBy` is set by the server on every write and cannot be sent along. It names who wrote the document last, whatever they changed. `ActorDelta` has no `_stats`; its items do.
- A player can write the flags of a scene only as an owner of it, and world settings only with the permission `SETTINGS_MODIFY`. The rest of what everybody can read is open to whoever owns the document.
- An option that a `preUpdate…` hook adds comes back in the `update…` hook, on every client. A player can send any option, so check the `userId` first.
- `ActiveEffect.fromStatusEffect(id)` has to be waited for. What it makes can be written by hand: localized `name`, `img`, `statuses: [id]` and `showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS`. Creating it in a `modifyBatch` with the update of its actor was run on the client's own classes in Node (WP-022).
- `game.i18n.localize(key, data)` with `data` puts "undefined" for every `{word}` that is not in it. Text that a user wrote goes in as a value, or is localized without `data`.

- `actor.hasPlayerOwner` is a getter of every client document (`client/documents/abstract/client-document.mjs`): some user who is no GM owns it.
- Several chat messages in one `modifyBatch`: each gets its `timestamp` from the server only if it has none, and then all have the same. The log is sorted by it, so messages that belong in an order bring their own (WP-027b).
- `game.time.serverTime` is **not a time of day**: it counts the milliseconds since the world was launched (`client/helpers/time.mjs:78`, `dist/components/activity.mjs`). As a `timestamp` it dates a message in 1970, at the top of the chat for good. Seen in Foundry. Nothing on the client says what time it is on the server. What comes near: `lastActivityTime` of a user, which the server gives with every write and every activity of others (0 until then), and the `Date` header of any answer. `src/net/chat-time.mjs` uses both.

### 3.9 The hotbar and its macros (WP-039)

Read in the installed 14.371 client, and seen at work in Foundry on 2026-12-22, except the approval of a script macro and unlinked copies:

- `hotbarDrop(hotbar, data, slot)` is called after the bar was found unlocked, and `slot` is text. Only the answer `false`, given at once and not as a promise, keeps Foundry from making its own macro.
- A script macro needs the permission `MACRO_SCRIPT` to be created (default: players, but a table may take it away) and, when somebody else wrote it, an approval. A chat macro needs neither. It runs `ui.chat.processMessage(command)`.
- `CONFIG.ui.chat.CHAT_COMMANDS.<name> = { rgx, fn }` adds a chat command. When `fn` answers `false`, no message is made. What it throws is shown as a mistake in the syntax.
- `Hotbar` has one root part: every drawing replaces all children of `#hotbar`. What is to stay in it is put back in `renderHotbar`.
- Its classes for the width (`sm`, `md`, `lg`, `min`) and `offset` change without a hook, so what must follow them has to stand inside it.
- `document.apps` gets `render` for every change of that document and what is embedded in it, also for an unlinked copy, and `close` when it is deleted.
- `data-keyboard-focus` on a control tells Foundry that it wants the keys itself, like a button in a form.
- The number keys do nothing while the focus is on such a control or on a button in a form. Sheets are forms, so also after a click on a card there, or after dragging one.
- On a page with a scene, Tab goes to the next token, unless the focus is on such a control. So nobody gets from the map to the bar with it.

## 4. Rules for new code

1. `foundry.*` namespaces only; no global class aliases, no jQuery, no ApplicationV1. Lint fails otherwise.
2. No `template.json`. Stored data is declared in `src/data/` and nowhere else.
3. Privileged changes go through one query to the GM client. Never apply game results from a chat or render hook.
4. Messages store ids and outcomes, never document snapshots.
5. Never touch `document`/`window` globals from an application — use `this.element` and its `ownerDocument`.
6. Every user-visible string is a localization key present in **all** `lang/*.json` files.
7. One awaited operation per user action; no timers for sequencing.

## 5. Legacy world upgrade path

The package id is `animaprime-reboot`, so a legacy world (bound to `animaprime`) does not open in this system by itself: it needs a conversion, always on a copy ([ADR-0002](adr/0002-system-id.md), WP-003, WP-053).

- Actor/item data: `src/data/migrations.mjs` repairs every shape found in the extracted compendia and in a real world (WP-003, WP-012). Migrations also run on partial updates, whose values may be update operators: convert only text and null. One value is dropped on purpose: the older `dice.actionDiceMax`, until the owner says which maximum is right.
- Read with 14.371's own `common` library (WP-003): cleaning casts numeric strings, clamps to `min` and replaces null in non-nullable fields without `migrateData`. `ActorDelta#system` is a raw `ObjectField`; the type model runs only on the merged actor. Flag values must be objects: any other value is cleaned to `{}`.
- The same library, run in Node (WP-035): what cleaning cannot repair, such as a word in a `NumberField` or an unknown choice, becomes the field's initial value when a stored document is loaded, and is refused when one is created (strict). A `StringField` that is `required` and `blank` begins as `""` even with `initial: null`; with `blank: false` and `nullable` it begins as null, and a stored `""` becomes null. Texts are trimmed unless `trim: false`.
- Combats in progress and old chat cards: not migrated. Old cards render as plain messages.
- Foundry 14 updates its own part of a v11 world when it opens it, for each document by `_stats.coreVersion` (read, and run in Node with its own classes, WP-053). So a world is converted **before** v14 opens it (ADR-0010), and `_stats` and the `coreVersion` of the world stay as they are. Opening a LevelDB, even to read, rewrites its files: only ever a **copy**.

## 6. Verified in a running v14 (WP-001)

Foundry 14.371, Chrome, no modules, 2026-12-22. Observations used package id `animaprime-reboot`; V1 and V2's record shape were also seen under the former id `animaprime`.

| # | Check | Observed |
| --- | --- | --- |
| V1 | The skeleton loads with no console errors or deprecation warnings | **Yes.** GM (English and Portuguese) and player: no warning, no error. All resources came from the local server, none failed. |
| V2 | `CONFIG.statusEffects` assigned as a record of `{ id, name, img }` shows our conditions on the Token HUD, localized | **Yes.** All 14, plus core's _Dead_ and _Unconscious_ (kept by our code), in both languages. Toggling sets and clears `actor.statuses`. The effect stores the name in the language of whoever applied it. _Dead_/_Unconscious_ stay English in Portuguese: they are core strings and no core translation is installed. |
| V3 | Where `changes` live on a v14 ActiveEffect, and the `type` string for "add" | `effect.system.changes`, `type: "add"`. `{ key: "system.defense", type: "add", value: "2" }` took defense from 5 to 7. Expiry: §3.4. |
| V4 | `CONFIG.queries` handler signature and how to address the active GM | `(queryData, { user, timeout })`; `game.users.activeGM.query(name, data, { timeout })`. Details in §3.1. |
| V5 | Registering ChatMessage / Combatant / Combat sub-types; whether `base` is still creatable | `documentTypes.<Doc>.<type>` in the manifest plus `CONFIG.<Doc>.dataModels.<type>` in `init` works for all three. `base` is still creatable and is what you get when no type is given. An undeclared type or an invalid value is refused with a console error. §3.2, §3.3. |
| V6 | `render({ parts })`, `static TABS` config shape, `HandlebarsTemplatePart` fields | `TABS = { main: { tabs: [{ id, icon, label, tooltip, cssClass }], initial, labelPrefix } }`. With exactly one group, `super._prepareContext` returns `context.tabs[id] = { id, group, active, cssClass, label, icon }`; with more, call `_prepareTabs(group)` per group. Nav elements sit in `.tabs` with `data-action="tab" data-group data-tab`; panels are `.tab[data-group][data-tab]`. Part fields exercised: `template`, `classes`, `id` (prefixed with the app id); also exist: `root`, `templates`, `scrollable`, `forms`. |
| V7 | Programmatic target clearing | `canvas.tokens.setTargets([])`. |
| V8 | `flags.hotReload` works for CSS/HBS/lang | **Not observed.** With `npm run dev` running, an edited CSS file reached `dist/` but no `hotReload` event arrived: the server option `hotReload` is `false`, and the server code only watches packages when it is on. Needs the owner to enable it. |
| V9 | How system CSS is layered by core, and that our nested `@layer animaprime.*` order holds | Core imports our stylesheet into its layer `system`, which comes after `applications` and before `modules`. Our order `tokens < base < components < apps` holds inside it, and in a probe a class rule in our layers beat an id rule in the core `applications` layer. |
| V10 | `ColorField` world/client setting renders a colour picker | **Yes**, for both scopes. |
| V11 | Compendia built by `@foundryvtt/foundryvtt-cli` 3.x open in 14.371 | **Yes.** 7 + 6 entries, all open, no invalid documents; all 13 dragged onto an actor. |
| V12 | A copy of a legacy world loads: actor/item `system` data survives `migrateData` | **Open** (WP-003, WP-053). Only hand-written legacy-shaped maneuver, boost and strike data was tried: normalised correctly. |
| V13 | Dice So Nice has a v14 release and how to await its animation | **Read, not run.** Version 6.4.6 lists 14.371 as verified ([package page](https://foundryvtt.com/packages/dice-so-nice)). Its source on the `master` branch has `async waitFor3DAnimationByMessageID(messageId)`, resolving to `true` after the hook `diceSoNiceRollComplete` ([source](https://gitlab.com/riccisi/foundryvtt-dice-so-nice/-/raw/master/module/Dice3D.js)). |
