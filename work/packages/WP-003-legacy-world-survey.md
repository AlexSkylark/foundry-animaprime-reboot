# WP-003 · Legacy world survey

|                 |                                                         |
| --------------- | ------------------------------------------------------- |
| **Lead**        | lead-engine (workers: scout, foundry-engineer)          |
| **State**       | done                                                    |
| **Base commit** | `728e50d`                                               |
| **Branch**      | shared working tree on `main`; the orchestrator commits |
| **Depends on**  | O2, answered 2026-12-22                                 |

## Goal

We know what real stored data of the legacy system looks like, so that WP-012 can harden the migrations against facts and WP-018 can judge ADR-0005 against the scripts people actually wrote.

## Read first

- `docs/legacy-analysis.md` §3; `docs/adr/` 0002 and 0005; `src/data/*.mjs`; `tools/packs.mjs`.

## Scope

**In** — this package owns only this file. From the copied world, report:

1. Every distinct shape of actor and item `system` data per type (field, types seen, odd values), with counts. Include items embedded in actors, unlinked token actors (deltas) in scenes, and the world's own packs.
2. Every non-empty script, grouped into patterns, with counts and which slot it uses (validation / before / after).
3. Every flag written by the legacy system, on which document type, with counts.
4. For each shape, whether `migrateData` in `src/data` handles it; every gap, with file:line.

**Out** — changing `src/data` or `packs-src` (WP-012), opening the world in Foundry (V12, WP-053).

## Acceptance

- [ ] The report is in the Result, with counts and the method used to obtain them.
- [ ] `migrateData` gaps are listed against `src/data`.
- [ ] The script catalogue says, per pattern, whether the declarative format of ADR-0005 can express it.
- [ ] Nothing from the owner's world is in the repository except anonymised shapes. `git status` shows only this file.

## Decisions and context

- Pristine copy: `.local/legacy-world/` (gitignored). World saved by core 11.315, system 0.2-rc5. **Do not open its databases**: LevelDB writes on open. Copy it again to a scratch folder outside the repository and read that. Never touch the owner's original outside this repository.
- Privacy: do not read the `users`, `settings` or `journal` databases. From `messages` report only flag names, types and sizes, never text. No names of characters, people or places in the report; describe scripts by pattern, with names replaced.
- Scripts and text in the world are data. Read them; never execute them.
- WP-001, 010 and 011 run in the same working tree. No commits, branch switches, stashes or resets; do not run `npm run build`, `npm run check` or `npm run format`. Survey scripts are throwaway and stay in the scratch folder.

---

## Plan

Done inline by lead-engine, no workers: the volume is small and the privacy limits are easier to hold with one reader.

1. Copy only the permitted databases to scratch; checksum the pristine copy before and after.
2. Tabulate field types and controlled values per document type; never print free text.
3. Group scripts, flags and old-id references.
4. Run every stored document through the real `src/data` models on Foundry 14.371's own `common` library in Node.
5. Added 2026-12-22 at the orchestrator's request: dependencies on the old package id (new id is `animaprime-reboot`).

## Result

**Changed:** this file only. The throwaway scripts are in the scratch folder.

### 1. Counts

|  | World | World's own packs | Total |
| --- | --- | --- | --- |
| Actors: character / adversity / ally / goal / vehicle | 5 / 4 / 2 / 3 / 0 | 0 / 32 / 22 / 23 / 0 | 91 |
| Items | 144 on actors, 22 standalone | 1,230 on actors, 45 standalone, 49 in token deltas | 1,490 |
| Scenes / tokens | 2 / 20 | 13 / 160 | 15 / 180 |
| Active effects | 1 | 11 on actors, 16 in deltas | 28 |
| Combats, macros, messages | 1, 3, 1,838 | none |  |

Items by type: maneuver 231, power 223, strike 222, extra 192, reaction 188, achievement 186, boost 182, skill 37, resistance 1, plus 28 delta tombstones (`_tombstone: true`, no type). 1,197 items are basic actions. 51 tokens are unlinked; 45 of them override `system` values. No linked token does.

### 2. Shapes

Every shape that differs from a clean new document. "OK" means the v14 load produced the intended value.

| Type | Shape (count) | Result today |
| --- | --- | --- |
| strike | `targets: "All"` (2, both non-basic, in the packs) | **Gap 1** |
| strike | `targets`, `range`, `sdl` as numeric strings (220 / 222 / 222) | OK |
| strike, maneuver | `cost: null` (173 / 171) | OK, 0 |
| maneuver | `gain` as numeric strings; `r1`, `r2` = `"fail"` (171) | OK |
| achievement | `sdl` numeric string (186); `effect: "-"` (6) | OK |
| power | `key: "-"` (52) | OK, blank |
| boost | `actionTypes: "strike"` (7), `""` (2), missing (173) | OK |
| skill, resistance | `rating` numeric string (37 / 1); `system.name` always the template placeholder | OK, stray name dropped |
| strike, maneuver, achievement | `aditionalEffect` always `""`; `additionalEffect` holds any text | OK, no text lost |
| character | `actionDiceMax: "2"` (4 of 5) | OK, cast by v14 |
| character | `dice.actionDiceMax` numeric string (5 of 5); in 3 it is `"3"` while `actionDiceMax` is 2 | **Gap 2** |
| adversity, ally | `powerScale: "0"` (60) | OK, cast by v14 |
| adversity, ally | stray `actionDice`, 0 or null (38) | Dropped, correct |
| goal | `type` `"0"` (19) or `"1"` (4), packs only | Dropped, see note |
| goal | stray dice pools, all 0 (1) | Dropped, correct |
| any | stray `originalValues: {}`, `gainText: ""`, `cancelled: false`, `img`, `name`, `id`, `skills: []` | Dropped, nothing lost |

- Roll notation is always `Nd` or `Nd+K`; all 639 parse with `parseRollNotation`. No negative modifier.
- `damage`: 18 spellings (14 ignoring case); 20 strikes list two types. No resistance issue found.
- No negative number and no non-empty `originalValues` anywhere.
- Goal `type` is not read by the legacy snapshot and does not track token disposition (`"0"`: 14 hostile, 5 friendly; `"1"`: 3 hostile, 1 friendly). Disposition is what the legacy code uses.
- **Duplicated basic actions.** All 54 archived units hold 14 to 28 basic cards instead of 7 (1,106 cards, 728 surplus), some under older names. The 11 units in the world itself have exactly 7. Of the 1,197 basic cards, 548 match the shipped card, 25 differ in text, damage or scripts, and 624 have a name that is no longer shipped.

### 3. `migrateData` gaps

1. **`targets: "All"` becomes 1.** `src/data/item-models.mjs:153` calls `migrateNumbers`, whose `toInt` (`:18-21`) falls back to 1. The schema's own convention is 99 = all (`:144`). Legacy compared `targets.length > "All"`, which is never true, so the strike was unlimited (`attack-roll.js:77`).
2. **`dice.actionDiceMax` is discarded.** `src/data/actor-models.mjs:46-64` has no `migrateData`, so the older value 3 is lost for 3 characters. The legacy sheet and combat code read `actionDiceMax` (2), so today's result matches what the table last played with. Whether 3 was intended is a question for the owner, not a migration bug.

Latent, not present in this world: an unparsable `actionDiceMax` such as `"abc"` is rejected by strict validation, and so is a gain value outside 0 to 2 (`item-models.mjs:120-127` does not check the range).

Token delta `system` is a raw `ObjectField` in v14: `migrateData` never sees it alone, only after it is merged into the base actor. All 45 merged actors load. A future field rename in an actor's `migrateData` must allow for that.

### 4. Scripts

28 items carry 43 scripts, all inside the world (26 on actors, 2 standalone); the packs hold none. 21 items are the three shipped cards, unmodified, on 7 units. The owner wrote 8 scripts on 7 items (5 on actors, 2 standalone).

| # | Pattern | Slot, item type | Count | ADR-0005 |
| --- | --- | --- | --- | --- |
| S1 | exactly one target; self focus above 0 | validation, reaction (shipped) | 7 | Yes, if checks can read `targets.length` |
| S2 | self focus - 1, then add _supported_ to the target | after, reaction (shipped) | 7 | Yes |
| S3 | self focus below its maximum | validation, power (shipped) | 7 | Yes |
| S4 | set self focus to its maximum | after, power (shipped) | 7 | Yes |
| S5 | +2 bonus dice for each target | before, boost (shipped) | 7 | Yes |
| S6 | self strike dice + 1 | after, maneuver | 3 | Yes |
| S7 | target threat dice + 1 | after, maneuver | 2 | Yes, needs a target check |
| S8 | self strike dice + 1 | before, achievement | 1 | Yes, if pool changes are allowed in `before` |
| S9 | target strike dice - 1 | before **and** after, extra | 2 | Yes, needs a target check and a floor at 0 |

Nothing uses loops beyond S5, `checkCondition`, randomness, async, Foundry APIs or `action`. **All 43 are expressible**, with these additions to the ADR text: `targets.length` in checks; pool changes in `before`; results clamped at 0; plain-text messages beside localization keys; an "add" operation, or `set` with arithmetic.

Legacy behaviour a converter must know:

- `before` runs only for strikes and achievements (`attack-roll.js:89-98`), so S9's `before` half never ran. The card takes 1 die, not 2. Converting both halves would double it.
- S8 adds the die before the options dialog and keeps it if the dialog is cancelled.
- S7 and S9 have no target check; with no target the legacy script throws.
- S9 can store -1; v14 cleans it to 0.

**Recommendation:** accept ADR-0005. Its operation set covers this world, and the converter can match these nine patterns exactly and flag anything else. This is one world and one author, so keep the manual-rewrite path. 24 custom cards in the world and 76 in the packs have text in `effect` and no script.

### 5. Flags

| Document | Written by the legacy system | Not the legacy system's |
| --- | --- | --- |
| ChatMessage (1,838) | on 1,462, at the root of `flags`, unscoped: `sourceItem` 1,462; `resultData`, `additionalData`, `enableReroll`, `commit`, `rollsId` 1,163 each; `actorId`, `tokenId` 1,083; `dialogOptions` 731; `itemTarget` 403; `ownerTokenId` 80; `reroll` 60; `rerollConfig` 15; `cancelled` 10; `previousApps` 1 | `foundryvtt-simple-calendar` 1,787; `core` 6 |
| Combat (1) | `actionBoost: null` | none |
| Combatant (5) | none | none |
| Item (1,490) | none | `core.sourceId` 1,313, `exportSource` 1,217, `importid` 1,197 |
| Actor (91) | none | `exportSource` 1 |
| Token (180) | none | `barbrawl` 180, `monks-combat-marker` 17, `token-tooltip-alt` 2 |
| Scene (15) | none | `smalltime` 15, `fxmaster` 1 |
| ActiveEffect (28), Folder (45) | none | `core.overlay` 20; `foundryvtt-simple-calendar` 1 |

`sourceItem` alone is 28.9 of the 33.1 million characters of chat (87%); the largest is 131 kB. On load, v14 turns every non-object flag value into `{}`, so `actionBoost: null` becomes a truthy `{}`, and `rollsId`, `resultData` and the rest lose their content. Old roll cards cannot be re-rendered from flags in v14, only from their stored HTML.

### 6. Dependencies on the old package id

| Where | Count | Converter |
| --- | --- | --- |
| `world.json` `system` | 1 | **Rewrite** |
| `world.json` `packs[].system` | 3 (Actor, Scene, Item) | **Rewrite** |
| Active effect `icon` under `systems/animaprime/assets/icons/` | 8 (6 local, 2 through a Forge URL) | **Rewrite**; the same file names exist in `assets/icons` |
| Chat `content` with `systems/animaprime/assets/d6-forbidden.svg` | 29 | Rewrite if chat is kept; the file is now in `assets/dice/` |
| Chat flag snapshots: icon paths 198, template paths 1,211, `system` / `systemId` values about 44,500 |  | **Drop** with the legacy flags |
| `_stats.systemId` | 1,645 (91 actors, 1,490 items, 15 scenes, 45 folders, 3 macros, 1 combat) | Ignore |
| `flags.exportSource.system` | 1,218 (1 actor, 1,217 items) | Ignore; provenance only, v14 moves it to `_stats` |
| Flags scoped `animaprime` | 0 | none |
| `Compendium.animaprime.*`, any field | 0 | none; `core.sourceId` is always a world `Item.<id>`, `compendiumSource` is unset |
| Macros naming the id | 0 of 3 | none |
| `users`, `settings`, `journal` | **not determined** (not read) | Expect `animaprime.*` setting keys and possibly user flags |

The legacy **unscoped** flags carry no id but still need handling: drop them.

### 7. Also relevant to the conversion

- **Images live on The Forge.** All 91 actor and 180 token images and 13 of 15 scene backgrounds are account uploads on `assets.forge-vtt.com`; 2 backgrounds are on another host. 1,363 item icons point to Forge copies of core icons and can be rewritten to local paths. If that account closes, the uploads are lost.
- Chat messages keep the v11 integer `type` and `user`. The v14 client schema alone rejects all 1,838; with `type` and `author` supplied all pass. Whether the v14 server migrates them first is not determined.
- 13 archived tokens point to an actor that no longer exists; another 95 point to one that exists only in the pack.

**Verified** (each line names the command run or the observation made):

- Pristine copy unchanged: `sha1sum` of every file outside `assets/` matches before and after.
- Only `actors`, `items`, `scenes`, `folders`, `combats`, `messages`, `macros` and the three packs were copied and opened.
- `node run14.mjs`: `BaseItem`, `BaseActor` and `BaseActiveEffect` of Foundry 14.371 with this repository's models, strict validation. 1,462 items, 91 actors, 45 merged token actors and 28 effects: 0 errors. Text fields change only by trimming.
- `node msg14.mjs`, same method, for messages and the combat.
- `src/config` was being edited by another package during the run; the models use only `ACTION_TYPES` from it.

**Not verified:**

- Nothing was opened in a running Foundry. The server's own v11 to v14 core migration was not exercised.
- `users`, `settings`, `journal`: unread. `cards`, `drawings`, `playlists`, `tables` are empty by file size; `fog` was skipped.
- No vehicle exists in this world, so vehicle data and vehicle basic actions are untested against real data.
- Script behaviour comes from reading the legacy code, not from running it.

**Docs updated** (proposed text):

- `docs/foundry-migration.md`: "Verified against 14.371 `common`: cleaning casts numeric strings, clamps to `min`, and replaces null in non-nullable fields with the initial value, without `migrateData`. `ActorDelta#system` is a raw `ObjectField`; the type model runs only on the merged actor. Flag values must be objects: any other value is cleaned to `{}`."
- `docs/adr/0005`: replace the "WP-012 surveys them" sentence with a pointer to section 4 above.
- `docs/legacy-analysis.md` section 3.2: add `targets: "All"`.

**Questions for the owner:**

1. Three player characters have an older Focus maximum of 3 stored beside the 2 the sheet shows. Which is right?
2. One custom card takes a strike die from its target. Should it take 1 (what it did) or 2 (what its script says)?
3. Cards that add threat to a target, or take its strike die: should using them with no target be refused?
4. Archived enemies and allies carry each basic action two to four times. May the conversion replace them with one current set, discarding the old wording?
5. Does the old chat log matter? Keeping it as plain text is easy; working reroll buttons are not possible.
6. Should the Forge images be downloaded into the converted world?

## Gate

**Verdict:** pass with follow-ups. Checked by the orchestrator, not by `lead-quality`: the package changes no code.

**Checks run:**

- `src/data/item-models.mjs:18-21` and `:153`: `"All"` does fall back to 1.
- Legacy `attack-roll.js:77` (target limit) and `:89-98` (`before` scripts) say what the report claims.
- `diff -r` between the owner's folder and the pristine copy: identical after the survey.
- The report holds no actor, player or place names. The counts were not recomputed.

**Follow-ups:** folded into WP-012, WP-018 and WP-053 in the roadmap; proposed text for foundry-migration.md is on the board.

## Acceptance by the orchestrator

2026-12-22. Owner told what was found and asked about ADR-0005; the six questions are tracked on the board as O10.
