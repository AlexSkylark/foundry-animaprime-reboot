# WP-012 · Data hardening and compendium normalisation

|                 |                                                         |
| --------------- | ------------------------------------------------------- |
| **Lead**        | lead-engine                                             |
| **State**       | done                                                    |
| **Base commit** | the commit "WP-001: System boots clean…"                |
| **Branch**      | shared working tree on `main`; the orchestrator commits |
| **Depends on**  | WP-001, WP-003 (done)                                   |

## Goal

Every shape of legacy data found in a real world loads as intended, and our own compendia hold only the new shapes, so the action pipeline never meets a legacy oddity.

## Read first

- `work/packages/WP-003-legacy-world-survey.md` §2, §3, §7. The WP-012 entry in `work/ROADMAP.md`.
- `src/data/*.mjs`, `packs-src/`, `tools/packs.mjs`; `docs/foundry-migration.md` §5.
- `.claude/agent-memory/lead-engine/foundry-common-runs-in-node.md`.

## Scope

**In** — this package owns `src/data/`, `packs-src/`, `tests/data/`, this file.

1. `migrateData`: `targets: "All"` → 99; gain values outside 0–2 and an unparsable `actionDiceMax` fall back safely.
2. `packs-src/*.json` rewritten to the new shapes (numbers, single `additionalEffect`, no `originalValues`, `system.img` or empty flags), keeping `_id` and `_key`. Card text and numbers do not change.
3. Derived getters the engine needs and does not have. Effective defense uses `effectiveDefense` from `src/rules/strike.mjs`.
4. Legacy _shielded_ effects carry their own +2 defense: say where that must be stripped (model, or converter in WP-053).

**Out** — `src/rules`, `src/net`, `src/animaprime.mjs`, scripts in the cards (WP-018), the world converter (WP-053). `enableEdit`: report what it does and recommend; do not remove it.

## Acceptance

- [x] Lint, format check, layer boundaries and `npm run test` pass (commands under Decisions).
- [x] A committed test for each `migrateData` on the surveyed shapes, anonymised, that runs without Foundry installed.
- [x] The same shapes, and all 13 compendium documents, pass strict validation on Foundry 14.371's `common` in Node (method stated; not part of CI).
- [x] A field-by-field comparison shows no card text or number changed in `packs-src`.
- [x] Loading a normalised document through `migrateData` again changes nothing.

## Decisions and context

- The older `dice.actionDiceMax` stays discarded for now; the owner has not been asked yet.
- The owner's world is private. This package does not need to open it: use the shapes in the WP-003 report.
- WP-013 (query layer), WP-021 (strike decisions) and WP-011's gate run in this same tree. No commits, branch switches, stashes or resets. Do not run `npm run build`, `npm run check` or `npm run format`: only WP-013 may build. Use `npm run lint`, `npm run check:boundaries`, `npm run test`, and `npx prettier` on your own files. Compile packs, if needed, into a scratch folder.

---

## Plan

Done inline by lead-engine, no workers: one small module, its tests and a generated rewrite.

1. Move the repairs out of the model classes into `src/data/migrations.mjs`, which touches no Foundry global, so that they can be tested in CI without a mock (architecture §8). The models only call them.
2. Close the gaps; add the missing getters.
3. Rewrite `packs-src` by loading each card through the models on 14.371's `common` and writing what they store.
4. Tests in `tests/data/`; second check on the real `common` library, in scratch.

## Result

**Changed:**

- `src/data/migrations.mjs` (new): one pure function per type.
  - Text is read as the legacy code read it, field by field; see "How each text is read" below.
  - Gain values are repaired only when they are text or null. A bad _number_ is left for validation to refuse (gate F3).
  - A focus maximum with no number in it becomes 2. The other two actor numbers that legacy sheets took as free text get the same care: `chargeDiceMax` (10) and `powerScale` (0). An emptied field counts as "no number"; v14 alone would read it as 0.
  - v14 runs migrations on partial updates too, where a value may be an update operator. The old code turned an operator into the default number; now only text and null are converted.
- `src/data/item-models.mjs`, `src/data/actor-models.mjs`: `migrateData` calls those functions and passes `options` on.
- New getters: `effectiveDefense` on units (base plus _shielded_, through `src/rules/strike.mjs`) and `parsedRoll` on maneuvers, strikes and achievements (`{ dice, modifier }`; throws on text that is not a roll). Everything else the rules take as input is a stored field, or needs both the owner and the action (charge cost, budget) and belongs to WP-014.
- `packs-src/**` (13 files): new shapes, all declared fields present, scripts verbatim. Beyond the brief: `ownership` held user ids, and `_stats` named the world the cards came from and its users. Those are cleared, and `_stats` now names `animaprime-reboot` 0.3.0 and core 14.371. The old values remain in the git history.
- `tests/data/migrations.test.mjs`, `tests/data/packs.test.mjs` (new, 148 tests). The second fails if a card is ever saved back in a legacy shape, without a declared field, with the old system id or with traces of a world, for instance after `npm run packs:extract`.

**How each text is read** (revised after the gate, F1–F3). "Differs" marks where the legacy meaning and the author's likely intent part ways. The code follows the legacy unless the last column says otherwise. None of these texts was in the surveyed world, apart from `"All"`.

| Field | Legacy reading | Null or empty text | Differs from the likely intent |
| --- | --- | --- | --- |
| strike `targets` | `chosen > targets` (`attack-roll.js:77`): any text that is not a number is unlimited → 99 | null → 1. Empty text or `"0"` refused every target; the schema's minimum is 1, so → **1, not the legacy meaning** | `"3 targets"` is unlimited; the author surely meant 3 |
| strike and achievement `sdl` | `Math.min(strike dice, sdl)` (`:125`, one code path for both types): text that is not a number adds no dice → 0. Achievements had the same defect | null and empty → 0 | `"3 dice"` gives 0; an emptied field may have meant the default |
| boost `actionTypes` | the type's name anywhere in the text, lower case only (`AnimaPrimeItem.js:99-101`) | null and empty → any type | `"Strike"` allowed nothing, and `"Strike, achievement"` only achievements; `"any"` allowed nothing |
| maneuver `gain` | loose `== 1`, `== 2` (`maneuver-roll.js:209-212`): anything else is a fail | fail | none |
| strike `range` | shown as written, never used | hidden | words cannot be stored in a number: `"melee"` → 0, `"1-2"` → 1. **The text is lost** |

Not changed, because the gate did not ask for it; the orchestrator may want them aligned:

- `actionDiceMax`: an empty field meant a focus pool of 0 in the legacy (`AnimaPrimeCombat.js:18`, `attack-roll.js:126`); here it becomes 2. Text that is not a number gave no usable focus dice either; here also 2, as the brief asked.
- `rating` of skills and resistances, and `powerScale`: `parseInt` in the legacy too. With no number in it the roll failed with an error or could never hit, so there is no meaning to keep; the default is used (3, 1 and 0).
- `chargeDiceMax`: `parseInt` too (`AnimaPrimeCombat.js:19`); with no number the vehicle's charge became unusable. The default 10 is used.

**A boost restriction that names no known type** cannot be stored: an empty list means _any_ type. The migration leaves the text as it is, and on 14.371's `common`:

- creating such a card (strict validation) is refused; an update to such a value is ignored without a message, and the old list stays;
- a card already stored with it loads leniently with a list holding one undefined entry. It is not empty and matches no type, so the boost allows nothing, as in the legacy. If that card is saved whole, the list is stored as `[null]`, still allows nothing, and the text is lost. Text of spaces only behaves the same, except that creating it is not refused.
- This rests on how v14 handles a bad list entry, not on a rule of ours. Options, for the orchestrator:
  1. **Keep this, and have the converter list such cards for the GM to fix** (recommended: none is known to exist, and the author meant _something_). The converter must read the raw text before Foundry loads the card.
  2. Make the field nullable: null means any type, an empty list means none. Exact, but a schema change, and every reader of the field must know it. Best done before WP-014 if wanted.
  3. Treat it as any type. Rejected by the gate: it lifts a restriction silently.

**Legacy _shielded_ effects: strip them in the converter (WP-053), not in a model.**

- On 14.371 such an effect loads with its change intact: `{ key: "system.defense", type: "add", value: 2 }`. Defense would then get +2 from the effect and +2 from `effectiveDefense`.
- A legacy world can only arrive through the converter, because the id changed. A rule in the model would run forever and would also strip a +2 defense that a GM adds on purpose, which ADR-0006 allows.
- Converter rule: on every effect whose `statuses` include `shielded`, in actors and in token deltas, remove the changes with key `system.defense`. Keep the effect. The surveyed world has none, so this needs a made-up fixture.
- Uncovered: a legacy actor exported to a JSON file and imported by hand while shielded. Toggling the condition off and on fixes it.

**`enableEdit`: what it does, and the recommendation.**

- It is the padlock on the character and vehicle sheets. The GM clicks it for one actor; it decides whether the _owning player_ can use the edit controls. On the character sheet every text field is disabled while it is closed: name, race, profession, passion, background, traits and the focus maximum. The ± buttons on dice, health and defense, and the controls to add, edit or delete cards, are hidden. The GM can always use them. (An earlier version of this report said passion and background stay editable; that was wrong: `actor-character-sheet.hbs:59`, `:66`.)
- Adversity and ally sheets read it but have no padlock, so there it always stays false.
- It hides or disables controls only. An owner can still change the actor by other means (ADR-0008 accepts that).
- Recommendation: **keep it**, on characters and vehicles, as a GM-controlled lock. It is a permission shared by every client, not one user's view state, so it belongs on the actor. The per-window edit mode of a v14 sheet would not replace it. Dropping the field from adversity and ally is harmless and can wait for the sheets package. The owner should confirm (question 1).

**Verified** (each line names the command run or the observation made):

- After the gate's fixes: `npm run lint`: no findings. `npm run check:boundaries`: "layer boundaries ok". `npx prettier --check` on `src/data` and `tests/data`: clean. `npm run test -- tests/data`: 2 files, 148 tests passed. The full `npm run test` in the shared tree has one failing file, `tests/rules/turn-order.test.mjs` (`units.find is not a function`), while another package edits `src/rules/turn-order.mjs`; the other 9 files pass (317 tests). In a scratch copy with that one file as committed in `3a528cb`: 10 files, 366 tests passed.
- The tests bite: on a scratch copy, undoing each of 14 behaviours of `migrations.mjs` in turn made between 1 and 79 tests fail, and each of 4 kinds of damage to a card, the two of F5 included, made one fail.
- Method for "on Foundry's `common`": `common/server.mjs` of the installed 14.371 imported in plain Node, with this repository's models and strict validation. Script in scratch, not committed. Rerun after the fixes: 453 assertions, 0 failures:
  - 36 legacy shapes, covering every row of WP-003 §2 and the texts of the table above, with the stray keys added: accepted, expected values, only declared keys left, and reloading the result changes nothing;
  - `update({"system.gain.r1": 5})` and a new card with it are refused; the text `"7"` becomes a fail;
  - unreadable boost restrictions behave as described above, on creation, update, lenient load and reload;
  - other updates: `"All"`, a numeric string and a `ForcedReplacement` operator give the right value; other fields are untouched;
  - both getters, with _shielded_, another condition and none;
  - all 13 cards load, and loading changes nothing.
- One consequence of F3: a bad gain _number_ already in the database is replaced on a lenient load by the default of that face, so 5 on face 3 becomes a strike, not a fail. Legacy sheets only stored text, so no such data is known.
- No card text or number changed: field by field against the files as they were, comparing by value. The only differences are text to number, `null` to 0, `"fail"` to 0, `"-"` to blank, a list instead of comma-separated text, legacy keys gone and missing fields added blank. Name, type, image, `_id`, `_key` and sort order are identical.
- Both packs compile into a scratch folder with `compilePacks`; the 13 entries read back equal to their sources.

**Not verified:**

- Nothing was opened in a running Foundry: neither the rewritten compendia nor `effectiveDefense` with a real condition on a token (`statuses` was set by hand in Node).
- `npm run build` and `npm run check` were not run, as instructed. `dist/` still holds the old packs until the next build.

**Docs updated** (proposed text for files outside the scope):

The orchestrator has applied the first four. For WP-053, in addition: the converter reports boost restrictions, ranges and limits that hold words, from the raw data.

- `docs/foundry-migration.md` §5, first bullet: "Actor/item data: `src/data/migrations.mjs` repairs every shape found in the extracted compendia and in a real world (WP-003, WP-012). Migrations also run on partial updates, whose values may be update operators: convert only text and null."
- `docs/legacy-analysis.md` §3.2: add `targets: "All"` to the data-quality problems.
- `docs/architecture.md` §4: "Repairs are pure functions in `src/data/migrations.mjs`; the models only call them."
- `work/ROADMAP.md`, WP-053: add the converter rule for _shielded_ above.

**Questions for the owner:**

1. Today the GM has a padlock on each character's sheet, and while it is closed the player cannot change the sheet. Keep it that way, or may players always edit their own character?

## Gate

**Verdict:** **pass with follow-ups** (lead-quality, 2026-12-22, working tree on `3a528cb`). Every surveyed shape loads as intended and the 13 cards kept their content. The follow-ups are about values the survey did _not_ find: three repairs replace them silently, two with a meaning the legacy did not give them (F1, F2).

**Checks run**

| Check | Result |
| --- | --- |
| `npm run lint` · `check:boundaries` · `check:i18n` · `npx prettier --check src/data tests/data` | clean |
| `npm run test -- tests/data` | 114 tests pass. No file there touches a `foundry` global or the installation |
| `npm run test` | 332 tests in 10 files pass, WP-013's unfinished ones included |
| Own fixtures for the WP-003 §2 shapes, with and without the stray keys, through the real models on 14.371's `common`, strict | all load with the expected values; only declared keys are left; loading the result again changes nothing |
| Updates on the same library: nested, dotted, one gain face, whole gain table, embedded item, `ForcedReplacement` on a field, on `gain` and on `system`, `==` keys | right value, other fields untouched |
| `ForcedDeletion` and `-=` keys | refused, "may not be undefined". Core does the same to `goal.difficulty`, which has no migration: not caused by this package |
| 13 cards against `HEAD`, every leaf value | `_id`, `_key`, name, type, image, sort, texts and scripts identical. All differences are the ones the Result lists |
| 13 cards through the models, strict | load, and loading changes nothing |
| Legacy _shielded_ effect on the same library | loads with `system.defense` add 2, as the Result says |
| 20 mutations of `migrations.mjs` in a scratch copy | 19 caught (F5) |
| 9 kinds of damage to a card | 7 noticed by `packs.test.mjs` (F5) |

**Findings**

- **F1 · `src/data/migrations.mjs:75-76` · Text target limits other than "All" become 1.** The legacy compares `targets.length > item.system.targets` (`attack-roll.js:77`), which is false for any text that is not a number, so "Todos", "any" or "3 targets" are unlimited there. Here "Todos" gives 1 and "3 targets" gives 3. Should be 99 for any non-empty text that is not a number. Same family, smaller: an empty or non-numeric `sdl` allows no strike dice in the legacy (`attack-roll.js:125`: 0 or NaN) and becomes 3 here. Reproduce: `migrateStrike({ targets: "Todos" })`.
- **F2 · `migrations.mjs:84-89` · An unreadable boost restriction becomes "no restriction".** Unknown words are filtered out, and an empty list means _any_ type. The legacy looks for the type inside the text (`AnimaPrimeItem.js:101`), so "strike;achievement" and "strike and power" allow two types there, and "attack" allows none. All three become `[]`, any type. Should find the known types inside the text as the legacy does, and must not turn a non-empty text into `[]`. Reproduce: `migrateBoost({ actionTypes: "strike;achievement" })`.
- **F3 · `migrations.mjs:68` · The gain repair also swallows bad numbers written by our own code.** Migrations run on updates, so `update({"system.gain.r1": 5})` stores 0 instead of being refused, and the field's `choices` can no longer reject anything. The brief asked for the fallback and the legacy result is the same, so this is a choice, not an error. Legacy sheets stored text only: limiting the repair to text and null keeps it and gives validation back.
- **F4 · Documentation.** `legacy-analysis.md` §3.2 still names `src/data/item-models.mjs` as the place of the repairs; it is `migrations.mjs`. `foundry-migration.md` §5 says every shape found in a real world is repaired; the older `dice.actionDiceMax` is discarded, by decision, and the line should say so.
- **F5 · Small test gaps.** No test gives a boost a `cost: null` (dropping the common repairs from `migrateBoost` passes). `packs.test.mjs` does not notice a missing declared field or a `_stats.systemId` of `animaprime`, which a card saved from an old world would have.
- **F6 · The `enableEdit` report is wrong on one point.** The Result says passion and background stay editable while the padlock is closed. They do not: both inputs are disabled like the rest (`actor-character-sheet.hbs:59`, `:66`). The other claims I checked hold (only the GM can toggle it, `AnimaPrimeActorSheet.js:175-177`; no padlock on adversity and ally). Correct it before the owner is asked and before the sheets package relies on it.

**Follow-ups:** F1 and F2 are a few lines each and best fixed before WP-053, because a converted world stores the replaced value and the original text is lost; the converter must also report what it could not read. F3 and F5 fit in the same change. F4 and F6 are text only. For WP-053: a legacy _shielded_ effect shows its change in both `changes` and `system.changes` once 14.371 has loaded it; the converter rule must cover the form it reads.

**Not verified**

- The rewritten compendia in a running Foundry: left to the WP-013 gate by the orchestrator.
- `effectiveDefense` with a real condition: `statuses` was set by hand in Node.
- Real world data: the owner's world was not opened; fixtures follow the survey's list. No vehicle was ever surveyed.
- `npm run check`, the build and `packs:compile`: not run. The lead's compile round trip was not repeated.
- No separate code-reviewer was used; the gate was done by lead-quality alone.

## Acceptance by the orchestrator

2026-12-22. F1, F2, F3, F5 and F6 fixed by the lead after the gate; the fixes were reviewed by the orchestrator, not gated again. The WP-013 gate then observed in Foundry 14.371, on a build newer than the last change here: all 13 cards open, one card of each of the 7 types dragged onto a character arrives identical, `effectiveDefense` 5 → 7 → 5 with _shielded_, no warning or error. A legacy world's actors and items have not been loaded in Foundry: that is WP-053.
