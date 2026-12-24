# Roadmap

Every work package of the project. Status lives in [BOARD.md](BOARD.md); briefs and results in [packages/](packages/). The process is in [docs/orchestration.md](../docs/orchestration.md) §4. Feature ids (F), defects (D), questions (Q) and checks (V) refer to `docs/legacy-analysis.md`, `docs/rules-spec.md` and `docs/foundry-migration.md`.

Each entry is the starting brief: the orchestrator sharpens it when opening the package, and may split it. "Legacy" paths are under `reference/legacy-v11/`.

---

## Phase 0 — Foundation ✅ (done by the founding session)

Repository, toolchain (`npm run check` green), legacy snapshot and analysis, rules spec, v11→v14 API research, architecture and 7 ADRs, all 14 data models with migrations, compendia extracted to JSON, conditions registry, pure rules for skill checks, maneuvers, damage-over-time, charge cost and readouts (61 tests), placeholder sheets, team definitions, this roadmap.

---

## Phase 1 — Ground truth

### WP-001 · Boot and API verification in Foundry v14

**Lead** lead-quality → qa-tester; foundry-engineer for fixes · **Needs** O1 (a Foundry v14) · **Blocks** G1

Run the skeleton in Foundry 14.371 and settle what the research could not.

- Build, link, create a world on the system. Record every console error and warning.
- Execute checks **V1–V13** of foundry-migration.md §6; for each, write the observed answer into that file and flip its mark.
- Create one actor and one item of every type; confirm defaults match the data models; import each compendium entry.
- Toggle every condition from the Token HUD; confirm name (both languages) and icon.
- Fix what is broken in the skeleton (via foundry-engineer) until the console is clean.

**Accept:** clean console on load and during the steps above; §6 of foundry-migration.md updated with observations; `work/smoke-checklist.md` section A passes; findings that change the architecture are listed for the orchestrator.

### WP-002 · Owner decisions, round 1

**Owner** orchestrator · **Blocks** G1, WP-018, WP-052

Obtain O4 (package id), O5 (script language), O7 (icon source), O8 (hosting), O9 (commit permission) and start on O6 (rule questions). Record each answer in the ADR or spec it belongs to and set ADR status to `accepted`/`superseded`.

**Accept:** no ADR is `proposed`; rules-spec §10 has a "Decision" for every question answered so far.

### WP-003 · Legacy world survey

**Lead** lead-engine → scout, foundry-engineer · **Needs** O2 (a world copy) · **Blocks** WP-012, WP-018

From a copy of a real legacy world (LevelDB under `data/`; read with `tools/packs.mjs extract <path>`-style code, on a **copy**): list every distinct shape of actor and item `system` data, every non-empty script with its item, every flag the legacy system wrote, and counts.

**Accept:** a report in the package file; `migrateData` gaps listed against `src/data`; the catalogue of script patterns needed by ADR-0005; nothing from the owner's world committed except anonymised shapes.

---

## Phase 2 — Engine

### WP-010 · Strike and achievement rules

**Lead** lead-engine → rules-engineer · **Depends** — (can start now) · **Spec** rules-spec §4, §5, Q3, Q4, Q13

Port `attack-roll.js` and the pool logic of `dice-rolls.js` (`splitRollResult`, `checkSuccess`, `checkVariableGain`, `checkItemResult`) to `src/rules/strike.mjs` as pure functions:

- `strikePool(...)` / `achievementPool(...)` → ordered list of dice kinds after resistance, with the budget limits (SDL, focus ≤ 2, shared across targets).
- `resolveStrike({ faces, pool, modifier, defense, scale, weakened })` and `resolveAchievement({ …, difficulty, hampering })` → hit/complete, wounds, threat or progress gain, and per-die detail (kind, success, voided by weakened/scale/resistance).
- Target validation (`validateStrikeTargets`, `validateAchievementTargets`) by actor type and count.

Start with characterization tests traced through the legacy functions (include: weakness doubling, resistance larger than the pool, weakened with one success, scale 2 and ½, the threat cap, hampering, supported on achievements).

**Accept:** every sentence of spec §4–5 has a test; legacy quirks pinned and listed; no Foundry in the module.

### WP-011 · Turn-order state machine

**Lead** lead-engine → rules-engineer · **Depends** — (can start now) · **Spec** rules-spec §8, legacy-analysis §4

`src/rules/turn-order.mjs`: pure transitions over a list of combatants as designed in architecture §3 — `start`, `takeTurn`, `endTurn`, `cancelTurn`, `join`, `changeFaction`, `nextRound` — each returning the new list plus effects (`startOfTurn`, `roundEnded`). Port from `AnimaPrimeCombat.js` and `AnimaPrimeCombatTracker.js` (`performTakeTurn`, `performEndTurn`, `performCancelTurn`, `resetInitiative`, `handleDispositionChange`), replacing the initiative-range encoding with explicit states.

**Accept:** tests for: alternation; a side continuing when the other has nobody left; allies last; defeated and hidden skipped; cancel restoring the prior state exactly; joining mid-round on the waiting and the idle side; round end. A property-style test: from any reachable state, every non-defeated visible unit acts exactly once per round.

### WP-012 · Data hardening and compendium normalisation

**Lead** lead-engine → foundry-engineer · **Depends** WP-001, WP-003

Close the `migrateData` gaps found by WP-003: `targets: "All"` must become 99, not 1; guard gain values outside 0–2 and an unparsable `actionDiceMax`. Test with the anonymised shapes on Foundry's own `common` library in Node (method in `.claude/agent-memory/lead-engine/`; it must stay optional, since CI has no Foundry). Rewrite `packs-src/*.json` to the new shapes (numbers, single `additionalEffect`, no `originalValues`/`system.img`/empty flags), keeping `_id`/`_key`. Add effective-defense and other derived getters the engine needs. Decide, with the owner if visible, the fate of `enableEdit` (UI state on the actor).

**Accept:** unit tests for each `migrateData` on the surveyed shapes; compendia compile and open in v14; a legacy actor and item load with no validation errors (qa-tester).

### WP-013 · Query layer

**Lead** lead-engine → foundry-engineer · **Depends** WP-001 (V4) · **ADR** 0004, 0008

`src/net/`: registration of named queries in `CONFIG.queries`; `askGM(name, data)` helper that runs locally for a GM and queries the active GM otherwise, with a clear error when none is connected; sender-ownership checks; a serial queue so handlers never interleave; batched update helper (one update per document).

**Accept:** a trivial query round-trips GM↔player in Foundry (qa-tester, two browser profiles); unit tests for the queue and the validation helpers; no `game.socket` use.

### WP-014 · Action pipeline with reroll and commit

**Lead** lead-engine → foundry-engineer, rules-engineer · **Depends** WP-010, 011, 013, 015 · **Spec** rules-spec §3–5, §7, §9; architecture §2

The action pipeline, implementing steps 1–9 of architecture §2 for all seven action types and skill checks; gates (turn, boost, charge); reroll (spend through a query, replace faces on the pending message); commit query that recomputes and applies. The options step takes an injected `chooseOptions(context)` so the UI (WP-037) plugs in later; until then a minimal DialogV2.

`documents` may not import `net`, so the entry point lives in `src/net` (for example `net/use-action.mjs`), not on the Item class. The order of an action is rules-spec §4, with cases and open design points in the WP-023 result; a wound takes strike dice too (Q37). Read `src/net/README.md` first: one request id per user intent, the message created with that id in the same `applyChanges` call as the updates, and no waiting for people or animations inside a handler. Read "For WP-014" in the WP-010 result first: wounds can be `Infinity` against defense 0, and the player may change the modifier and damage type per target.

New rule from the owner (rules-spec §3): only _the_ basic maneuver may use a style other than regular. It is marked by a field of its own on the maneuver model, set on one card in each basic pack; not by name, nor by `system.basic`. No sheet offers the field for editing, it is listed in `gmOnlyFields`, copies of the card keep it, and the card shows it to the reader. The rule goes in `src/rules/maneuver.mjs`, tested, and is enforced on the GM side: a style sent for any other maneuver is refused. Vehicles stay regular (Q28).

Owner, 2026-12-22: a wound removes every condition of the target, good and bad (Q3); conditions the same action applies come after that, so they stay (inferred by the orchestrator). An action that needs a target is refused with a warning when used without one, and spends nothing (Q29).

**Accept:** from the console/placeholder UI, as GM and as a player, each action type resolves and applies exactly the legacy outcomes for a set of fixed faces; a player cannot alter a posted message (ADR-0008), a repeated commit changes nothing; writes per action within budget.

### WP-015 · Chat message sub-types

**Lead** lead-engine → foundry-engineer · **Depends** WP-001 (V5) · **ADR** 0007, 0008

Data models for the card kinds; `ChatMessage` class with `renderHTML` delegating to a renderer registry (plain structural template now; styling in WP-038). Size test: a 3-target strike message under 2 kB.

Note: a strike's `dice[]` lists every resisted die, where the legacy card showed at most as many as were rolled.

An enemy's defense is always secret (rules-spec §4): a strike message holds the outcome, never the defense or the total needed.

**Accept:** messages persist and re-render after reload; `migrateData` in place; nothing rendered is stored in `content`.

### WP-016 · Combat and Combatant documents

**Lead** lead-engine → foundry-engineer · **Depends** WP-011, 013 · **Spec** rules-spec §6, §8

Combat data model, registered for `base` too (the `TurnState` record of `turn-order.mjs`, stored whole; round; boost and reroll bookkeeping; ADR-0008). `CONFIG.ActiveEffect.expiryAction = "delete"`. Combat class exposing the WP-011 transitions, with the queries that reach them in `src/net` (a player may act for a combatant whose actor they own, never for the Combat itself); `_sortCombatants`; combat start/end pool resets; start-of-turn conditions (doomed, DoT rolls with their own small chat card); looming goals on round end; joins and disposition changes; effect clean-up at combat end (expiry events, observed in V3).

Read "For WP-016" in the WP-020 result and F3 of its gate first: call `settle` after a combatant is hidden, deleted or changes side; read the acting unit through `actingId`; joining, falling, revival and reveal need no call. Goals stay out of the units. Check that the fight has begun before any transition: the module takes an empty record for a running round, and throws on null. Give `side` its two choices and "friendly" as initial value. A combatant deleted and added again gets a new id and could act twice: match by the being, `unit.id` of WP-025, never by combatant or token. One unit per being, however many combatants it has: hidden only when all are, defeated when any is marked. In v14 an active effect can change `token.disposition` without any `updateToken` hook, so `settle` must follow effect changes too. Read the Result and Gate of WP-025 first.

**Accept:** a scripted two-faction round runs in Foundry with correct state on every client; no initiative-range encoding anywhere; lifecycle work happens once with two GMs connected.

### WP-017 · Actor and token lifecycle

**Lead** lead-engine → foundry-engineer · **Depends** WP-012 · **Legacy** hooks in `AnimaPrime.js` (F13, F14)

Basic actions granted on actor creation (ordered by a `sort` value, not by the legacy name-swap trick) and a "restore basic actions" operation; prototype-token defaults per actor type; keep or drop the rename propagation depending on what v14 does natively (check first).

**Accept:** creating each actor type yields the legacy defaults; no duplicate grants when two GMs are connected.

### WP-018 · Script blocks: format, interpreter, converter

**Lead** lead-engine → rules-engineer · **Depends** WP-003 · **ADR** 0005

In `src/scripting`, pure: the block registry, validation of a stored script, the interpreter that turns a script and a context into intended changes, and the converter for legacy scripts with a report of what it could not convert. WP-003 §4 catalogues the nine patterns; legacy never ran `before` for anything but strikes and achievements, so converting pattern S9 literally would double its effect.

**Accept:** the nine surveyed patterns convert and give the legacy result; every block and limit tested; malformed scripts refused with a reason the editor can show; no `Function` or `eval`.

### WP-019 · Boosts and condition effects in the pipeline

**Lead** lead-engine → rules-engineer, foundry-engineer · **Depends** WP-014, 016 · **Spec** rules-spec §6, §7, Q6

Arming, restricting, combining and disarming boosts; consumption of _supported_; _shielded_ in effective defense; _hexed_ surcharge everywhere a cost is checked or paid. Cancelling or retracting a boost refunds its charge (Q6).

**Accept:** tests per condition row of spec §6; boost lifecycle verified in Foundry including cancel-turn.

### WP-020 · Apply the owner's turn-order decisions

**Lead** lead-engine → rules-engineer · **Needs** answers to Q18–Q22 · **Depends** WP-011 · **Blocks** G2

Replace the legacy lock-ups pinned by WP-011 with the behaviour the owner chooses, and update rules-spec §8.

Also close findings F3 and F4 of the WP-011 gate: narrower exclusions, removal and unrestricted hiding in the random walk, and a test for re-placing a unit on its own side.

**Accept:** the once-per-round property test runs without exclusions for every question answered; no reachable state leaves nobody able to act while a unit can, with combatants removed and hidden at any moment.

### WP-021 · Apply the owner's strike decisions

**Lead** lead-engine → rules-engineer · **Depends** WP-010 accepted · **Blocks** WP-014

Owner, 2026-12-22 (rules-spec Q13, Q16):

- A strike whose successes were all voided is a miss and causes no threat. General form, inferred by the orchestrator and told to the owner: a voided success, whatever voided it, never causes threat.
- The threat cap counts the ability dice rolled, including those whose success was voided afterwards.

Also remove the slip where weakened and a lower scale void the same die: spec §4 takes the weakened success first and scales what is left, so the unvoided successes must equal `successes`. Q14 and Q15 are confirmed as implemented.

**Accept:** tests for each decision, including weakened at scale ½; property: a missed strike never causes threat; legacy pins of Q13 and Q16 replaced; rules-spec §4 updated; achievements unchanged; the four test gaps of finding F3 in the WP-010 gate closed.

The owner confirmed the general form on 2026-12-22. Weakened, faces 5, 5, 1 at equal scale: one success, and 1 threat (2 in the legacy system, which the owner calls a bug).

### WP-022 · Scripts in the action pipeline

**Lead** lead-engine → foundry-engineer · **Depends** WP-014, 018 · **ADR** 0005, 0008

Script fields on the action models and in `gmOnlyFields`; the three slots wired into the pipeline; the three shipped cards converted in `packs-src`.

Read "Using it" in `src/scripting/README.md`. Limit the total size of the notes in a message; always write all three slots of a script; load the converter only when it is needed (3.8 kB) if the budget asks for it.

**Accept:** Focus Mind, Tactical Assist and Power Strike behave as in the legacy system in Foundry; observed: a player cannot write a script field by update, creation or import, not even on an item they own.

### WP-024 · More script blocks, from the effect catalogue

**Lead** lead-engine → rules-engineer · **Depends** WP-018; its rules and data half also WP-025 · **ADR** 0005 · **Source** `docs/card-effects.md`

Owner, 2026-12-22, on the catalogue: "write a guide for the GM on how to build balanced abilities, but block nothing in the system. Every effect that has fixed numbers, make them variable." So:

- **Nothing is refused for balance.** No caps, no enforced defaults. The recommended limits of the catalogue go to the guide. What stays is technical: a script always ends, pools do not go below 0, damaged scripts are refused.
- **Overlaps are merged** (owner, same day): effects or blocks that differ only by what is now variable become one.
- **Every number is the GM's:** amounts, thresholds, ceilings, durations, uses. Each takes a value block, so a formula too.
- **Conditions that have a number** (shielded +2, supported +1 and so on) get an optional strength on the card that applies them. Without one, the rule's number.
- **Use limits** are a tool the GM may set on a card (times per turn, round or fight). Empty means unlimited, for every type.
- **A wound by a card** counts as a full wound by default; the block lets the GM keep threat or conditions.

First half, pure, in `src/scripting`: items 2, 3, 4, 6, 7, 8, 9 and 10 of the catalogue's §3.1. Second half, after WP-025: the fields and rules behind them (edge and guard dice, counters, unguarded, strength of conditions, use limits), as listed in the package. Add to it the value "divide, rounded down" (`docs/card-effects.md` §3.1 item 6), which the first half does not have. Owner, 2026-12-22 (Q37): a wound also takes all strike dice and empties the counter, so the wound of a script and its `keep` choices change; the counter needs no option for it.

**Accept:** every effect marked _small_ in the catalogue can be built with numbers of the GM's choice; saved scripts still mean the same.

### WP-028 · Recommended cost

**Lead** lead-engine → rules-engineer; shown by WP-035 and WP-042 · **Needs** `docs/recommended-cost.md` (Fable) · **Depends** WP-024 · Asked for by the owner, 2026-12-22

Beside a card's cost field the system shows a recommended cost with its breakdown: effects raise it, limitations lower it, never below 0. It is worked out from the card's own fields and blocks; what cannot be read there (how often a reaction comes up, an effect in text) the GM adds from short lists. An adversity has a category (common, sub-boss, boss, major boss) that gives a discount. Power scale is no part of it (rules-spec Q36). **Advice only:** the GM writes whatever cost they want, and nothing is refused or changed. Based on the owner's own cost calculator, a separate project of theirs, improved by Fable.

A pure function in `src/rules` or `src/scripting`, a category field on the adversity model, the GM's additions on the action model; GM only.

**Accept:** set when the design is approved by the owner.

### WP-029 · A cancelled turn is undone

**Lead** lead-engine · **Depends** WP-016, 019, 022, 027 · **Spec** rules-spec Q55 · Asked for by the owner, 2026-12-22

Cancelling a turn takes back all that the cards used in it did. The same card used again gives the same dice. Brief: [WP-029](packages/WP-029-undo-a-turn.md).

### WP-027 · Cards that fire by themselves, last, ask, or change turns

**Lead** lead-engine · **Depends** WP-016, 022, 024 · **Source** `docs/card-effects.md` §3.1 items 5, 11, 12, 13

Triggers after an event, conditions with a duration, a choice when the card is used, turns lost and one more action. Extra turns and several turns a round were built too, and taken out by the owner on 2026-12-24 (WP-027d). Not planned, for technical reasons and not for balance: interrupting another player's roll, creating tokens, zones on the map.

**Accept:** set when opened.

### WP-025 · Tokens, actors and sides

**Lead** lead-engine → rules-engineer, foundry-engineer · **Depends** WP-012 · **Blocks** WP-014, 016, 017 · Asked for by the owner, 2026-12-22

One tested place that says which being a token stands for, which side it is on, and who advances or hampers a goal. Brief, legacy defects and rules: [WP-025](packages/WP-025-tokens-actors-and-sides.md). **WP-014, 016, 017, 033, 034, 036 and 039 must use it and run their rows of its Foundry matrix.** WP-034 and 033 change sides through it; WP-016 counts a looming goal once, wherever its tokens are.

### WP-026 · Recovering from a lost connection

**Lead** lead-engine → foundry-engineer · **Depends** WP-013 · Asked for by the owner, 2026-12-22

Notice a dead connection in seconds, not minutes, reconnect alone and never show an old state: [WP-026](packages/WP-026-connection-recovery.md).

### WP-023 · Apply the owner's rule decisions, round 3

**Lead** lead-engine → rules-engineer, foundry-engineer · **Depends** WP-012 accepted · **Blocks** WP-014 · **Spec** Q2, Q5, Q11, Q25

- Dazed and the defensive style may void any successful maneuver die, bonus dice included (first eligible in roll order).
- A strike that does not hit causes at least 1 threat while an unvoided success on a natural die remains, however low the cap.
- `range` becomes a choice, `short` or `long`; migrate 0 to `short` and 1 or more to `long`; update the cards in `packs-src` and both languages.
- Drop the world name and user ids from the cards in `packs-src` (`_stats.exportSource`, `lastModifiedBy`, `ownership`) and have `packs:extract` leave them out.
- Goals: a `repeatable` field and a completed state, as in rules-spec §5. New goals are one-time (orchestrator's default, told to the owner). A completed goal is refused as a target and its looming countdown stops.

**Accept:** a test per decision, legacy pins replaced; old numeric ranges migrate; rules-spec no longer marks these as pending.

---

## Phase 3 — Interface

Structure first with provisional tokens; styling after WP-030. Every package: both languages, both core themes, read-only and popped-out states, screenshots in the result.

### WP-030 · Design system from the owner's proofs

**Lead** lead-interface → visual-designer · **Needs** O3 (proofs) · **Blocks** all styling

The five steps of visual-identity.md: inventory, tokens, component specs, gap list for the owner, then go.

**Accept:** `styles/tokens.css` and visual-identity.md complete; the owner approved the gap proposals (recorded).

### WP-031 · Shared components

**Lead** lead-interface → ui-engineer · **Depends** WP-001

Partials + CSS components used everywhere: action card (F2), die pip per kind, pool counter with ±, wound track, condition chip, readout indicator. A dev-only gallery sheet to view them all.

### WP-032 · Character sheet

**Depends** WP-031, WP-014 · **Legacy** `actor-character-sheet.hbs`, `AnimaPrimeActorSheet.js`

All content of the legacy sheet (legacy-analysis §8); parts split so a pool change re-renders only its counter; edit lock; item drag/drop and sort; generic roll.

The lock (`enableEdit`), owner 2026-12-22: only the GM edits a character sheet, unless the GM releases it to the player. Locked is the default. Keep it as the GM's padlock on the actor, for characters and vehicles.

### WP-033 · Adversity, ally and vehicle sheets

**Depends** WP-031 · Observer (compact) vs owner (full) views by prepared context, not by resizing the window.

### WP-034 · Goal sheet

**Depends** WP-031 · GM controls, including one-time or repeatable, completed, and reopen (Q5); players see percentage only for hostile goals (never the numbers in the DOM).

### WP-035 · Item sheets

**Depends** WP-031 · Action sheet driven by the model's fields (`formGroup`), gain-table editor, skill/resistance sheets. Scripts are edited in the block editor of WP-042.

### WP-036 · Combat tracker

**Depends** WP-016 · Subclass of the core tracker: queue, friendly (allies last) and hostile sections, take/cancel/end turn, readouts for hostiles, no curtain, no timers.

Owner, 2026-12-22: the game has **no initiative**, which is why the legacy sidebar was so heavily modified. Combatants form two teams: **blue** (players and helping NPCs) and **red** (adversities and others the GM controls). The teams alternate turns, and within a team anyone may take the turn, in free order, except that allies and helping NPCs go only after the human players (Q24). So: no initiative value, roll or reset control anywhere in the tracker or its menus, and the two teams must be recognisable at a glance (not by colour alone).

### WP-037 · Roll dialogs

**Depends** WP-014 · Skill difficulty; maneuver style with target hint (the marked basic maneuver only; any other maneuver rolls without asking); strike/achievement allocation as **one** dialog for all targets with a shared strike/focus budget (replaces the per-target windows and polling, D5). Show the total needed ("completes on 4+", "hits on 5+") only when the user may know it: never a player against a hostile unit, nor the difficulty of a hostile goal.

### WP-038 · Chat cards

**Depends** WP-015, WP-031 · Renderers per card kind: dice grouped by kind with voided dice marked, result line, reroll/commit controls with correct visibility per user. Name a tie in words ("held", "completed"); never show an enemy's defense to a player, not even in the DOM (rules-spec §4).

### WP-039 · Cards on Foundry's hotbar, and a row of basic actions

**Depends** WP-014, 016, 017, 031, 032 · Owner, 2026-12-22, instead of a panel on the map: cards are dragged onto the slots of Foundry's hotbar and become shortcuts; the basic actions stand in a second row above it, looking like part of it, only while the player's unit has the turn. Brief: [WP-039](packages/WP-039-hotbar-actions.md).

### WP-040 · GM tools

**Depends** WP-014 · Custom ability roll without creating an actor (D8); one-use overrides of an action's cost/SDL/targets as an explicit, visible, self-expiring state (D9) — design to be approved by the owner.

### WP-041 · Settings and localization completion

**Depends** most of Phase 3 · Accent colour setting if the identity keeps one; sweep for unlocalized strings; pt-BR review pass by the owner.

### WP-042 · Visual script editor

**Lead** lead-interface → ui-engineer · **Depends** WP-018, 022, 031 · **ADR** 0005

GM-only editor for script blocks: a palette and a nested list per slot, blocks added, moved, copied and removed by mouse and keyboard, fields drawn from the registry, errors shown on the block that has them, and a plain-language summary of the script ("Before the roll: for each target, add 2 bonus dice").

**Accept:** the owner builds the Power Strike script without help; every surveyed pattern can be built; players find no way to open it; within budget.

### WP-043 · Multi-language support

**Lead** lead-interface → ui-engineer, chore-runner · **Depends** WP-015, WP-041; script summaries after WP-042

Asked for by the owner on 2026-12-22. English and Brazilian Portuguese interface strings are already mandatory in every package. This package covers what that rule does not:

- **Not card content.** Names and texts of cards, shipped ones included, stay as written (owner, 2026-12-22). Only the interface around them is translated: labels, field names, action types, buttons.
- **One table, several languages.** Each person sees the interface of chat cards, conditions and script summaries in their own language. Known gap: an applied condition stores its name in the language of whoever applied it (V2).
- **Adding a language** means adding one file and one manifest entry: `check:i18n` covers every file in `lang/`, reports what is missing, and a short guide explains it to translators. Untranslated strings fall back to English.
- Plurals, word order and longer texts: no sentence assembled from fragments; layouts hold with text about 40% longer.

**Accept:** a GM in Portuguese and a player in English at the same table each see the whole interface in their language; a trial third language is added following only the guide.

---

### WP-045 · One type for NPCs

**Lead** orchestrator · **ADR** 0011 · Asked for by the owner, 2026-12-24 · Adversity and ally become the type NPC, which may be neutral; existing worlds and the converter follow.

## Phase 4 — Release

### WP-050 · Smoke suite and playtest script

**Lead** lead-quality · Complete `work/smoke-checklist.md` for every feature F1–F16; a one-session playtest script for the owner.

### WP-051 · Budget and API-hygiene audit

**Lead** lead-quality · Measure every row of architecture §6; zero deprecation warnings; security review of `src/net` and `src/scripting`.

### WP-052 · CI and release pipeline

**Lead** lead-quality · **Needs** O8 · The owner plays on The Forge: find out how a system from a private repository is installed there, and which v14 builds it offers · Finish `.github/workflows` (check on push; tagged release building the zip and manifest with correct `manifest`/`download` URLs); versioning policy; no auto-commits (D17).

### WP-053 · Legacy world conversion and rehearsal

**Lead** lead-engine for the converter, lead-quality → qa-tester for the rehearsal · **Needs** O2 · **Depends** WP-003, WP-012 · **ADR** 0002

The package id changed, so a legacy world no longer opens in the new system by itself. Build a converter that takes a **copy** of a legacy world, rebinds it to `animaprime-reboot` and rewrites the old-id references catalogued by WP-003. Settle the method with a small experiment first. WP-003 §6–7 also lists duplicated basic cards, images hosted on The Forge, and chat flags to drop. Then convert a copy of the owner's world end to end and document the steps for GMs.

Converter rule for _shielded_ (WP-012): on effects whose `statuses` include it, in actors and token deltas, remove changes to `system.defense` and keep the effect. The surveyed world has none, so use a made-up fixture. Once 14.371 has loaded such an effect, the change shows in both `changes` and `system.changes`: cover the form being read. The converter also reports every value it could not read, from the raw text, before Foundry loads the document: a boost whose `actionTypes` names no known type (it then allows nothing), words in `range`, and `targets` such as "3 targets" (unlimited in the legacy). Decided in WP-012: the schema has no way to say "allows nothing", and no surveyed card needs one.

Legacy copies of the two basic maneuver cards must receive the marker that allows styles (rules-spec §3).

**Accept:** the original world is never written to; the converted copy opens in v14 with every actor and item valid; what is not carried over is reported; the GM guide was followed literally by qa-tester.

### WP-054 · User documentation

**Lead** lead-interface · README for players and GMs (EN + PT), changelog, credits (O7), migration guide.
