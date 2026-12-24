# WP-018 · Script blocks: format, interpreter, converter

|                 |                                                         |
| --------------- | ------------------------------------------------------- |
| **Lead**        | lead-engine                                             |
| **State**       | done                                                    |
| **Base commit** | `34d9b84`                                               |
| **Branch**      | shared working tree on `main`; the orchestrator commits |
| **Depends on**  | WP-003 (done)                                           |

## Goal

A script is a tree of blocks that a GM can assemble without knowing how to program. This package builds what is under the visual editor: the format, the rules for a valid script, the interpreter, and the converter for legacy scripts.

## Read first

- `docs/adr/0005-action-scripts.md`: the decision, normative. `docs/adr/0008-gm-rolls-and-owns-the-record.md`.
- `work/packages/WP-003-legacy-world-survey.md` §4; `docs/legacy-analysis.md` §5 and §6; `AnimaPrimeScriptEngine.js` in the legacy source.
- `docs/architecture.md` §1, §2; `docs/rules-spec.md` §1, §6, §7; `src/rules/strike.mjs` and `maneuver.mjs` for the outcomes a script may read.

## Scope

**In** — this package owns `src/scripting/`, `tests/scripting/`, this file.

1. **Registry:** one description per block, value and test: id, fields with their kinds and allowed values, slots where it may stand, action types it makes sense for. Labels are localization keys, listed in the Result for the orchestrator to add.
2. **Validation:** returns every problem with the path of the block and a reason key, so the editor can mark it.
3. **Interpreter:** script, slot and context (plain values) in; intended changes, dice to add, refusals and card notes out. It changes nothing.
4. **Converter:** legacy text in; blocks out, or a report saying which part was not understood. It reads the text and never runs it.

**Out** — model fields, manifest, pipeline (WP-022), the editor (WP-042), `packs-src`, `lang/`.

## Acceptance

- [x] Lint, format check, layer boundaries and `npm run test` pass (commands under Decisions).
- [x] The nine surveyed patterns convert, and interpreting the result gives what the legacy did, traced by hand from the legacy code.
- [x] Anything else is reported, never guessed: near misses of the nine patterns are in the tests.
- [x] Every block, value and test has a test, control flow and nesting included; so has every limit.
- [x] A hostile or damaged script (unknown ids, wrong types, cycles, huge numbers, `__proto__`) is refused by validation, and the interpreter given it neither throws an obscure error, nor hangs, nor returns a change.
- [x] A script saved today still loads after a block is added: the format says how it evolves.
- [x] No `eval`, `Function`, Foundry global or dependency. Added weight in the production bundle is estimated and reported.

## Decisions and context

- Owner, 2026-12-22: ready-made actions, a visual programming scheme with control flow, GM only. Simple for the GM comes before powerful.
- Convert to what the legacy card _did_: pattern S9's `before` half never ran, so the card takes 1 strike die.
- Q in WP-003 (cards that need a target used without one) is open. Legacy threw an error; refuse with a message and note it.
- WP-013's gate is using Foundry and `dist/`, and WP-020 is editing `src/rules/turn-order.mjs`, in this same tree. No commits, branch switches, stashes or resets. Do not run `npm run build`, `npm run check` or `npm run format`; use `npm run lint`, `npm run check:boundaries`, `npm run test`, and `npx prettier` on your own files.

---

## Plan

Done by the lead alone: the four files share one format, and briefing workers would cost more than writing them.

1. `registry.mjs`: blocks, values, tests, slots, limits as data.
2. `validate.mjs`: generic over the registry.
3. `interpret.mjs`.
4. `convert.mjs`: a reader for the surveyed forms only.
5. Tests per file, saved scripts for the evolution rule, and outside the repository: the legacy engine as oracle, mutations, random scripts, bundle size.

## Result

**Changed:** `src/scripting/{registry,validate,interpret,convert}.mjs` and `README.md` (format, meaning, evolution, use); `tests/scripting/` (5 test files, `helpers.mjs`, `saved-v1.json`).

**The format.** The three shipped cards, as the converter writes them (also in `saved-v1.json`):

```js
// Tactical Assist (reaction)
{ version: 1,
  requirements: [
    { type: "require", message: "This ACTION needs a single target!",
      test: { type: "compare", left: { type: "targetCount" }, operator: "equal", right: { type: "number", number: 1 } } },
    { type: "require", message: "Not enough FOCUS dice to use this ACTION.",
      test: { type: "compare", left: { type: "stat", who: "self", stat: "focus" }, operator: "more", right: { type: "number", number: 0 } } } ],
  before: [],
  after: [
    { type: "changePool", who: "self", change: "remove", amount: { type: "number", number: 1 }, pool: "focus" },
    { type: "changeCondition", who: "target", change: "add", condition: "supported" } ] }
// Focus Mind (power)
{ version: 1,
  requirements: [
    { type: "require", message: "Your Focus pool is already at full!",
      test: { type: "compare", left: { type: "stat", who: "self", stat: "focus" }, operator: "less", right: { type: "stat", who: "self", stat: "focusMax" } } } ],
  before: [],
  after: [{ type: "changePool", who: "self", change: "set", amount: { type: "stat", who: "self", stat: "focusMax" }, pool: "focus" }] }
// Power Strike (boost)
{ version: 1, requirements: [], before: [{ type: "forEachTarget", blocks: [{ type: "addDice", amount: { type: "number", number: 2 } }] }], after: [] }
```

**Blocks**

| Id | Fields | Requirements | Before | After |
| --- | --- | --- | --- | --- |
| `if` | `branches` (`test`, `blocks`), `else` | x | x | x |
| `forEachTarget` | `blocks` | x | x | x |
| `repeat` | `times`, `blocks` |  | x | x |
| `stop` |  | x | x | x |
| `require` | `test`, `message` | x |  |  |
| `changePool` | `who`, `change` (add, remove, set), `amount`, `pool` (strike, charge, threat, focus, progress) |  | x | x |
| `addDice` | `amount` |  | x |  |
| `changeCondition` | `who`, `change` (add, remove), `condition` |  | x | x |
| `note` | `text` |  | x | x |

Values: `number`, `stat` (the pools, focusMax, difficulty, defense, wounds, woundsMax), `targetCount`, `roll` (after; successes, wounds, progress, strike, charge, by card type), `math` (add, subtract, multiply). Tests: `compare`, `hasCondition`, `isType`, `roll` (hit, completed), `all`, `any`, `not`. "Before" exists only on strikes, achievements and boosts, "after" on all but boosts, as in the legacy. Limits: 12 deep, 200 nodes, numbers to 999, texts to 500 characters, 100 rounds per repeat, 1000 steps, 99 bonus dice per roll.

**API**

- `validateScript(script, { actionType })` → `[{ path, reason }]`
- `runScript(script, slot, { actionType, self, targets, rolls })` → `{ status: "done"|"refused"|"failed", message, path, problems, changes, conditions, dice, notes, skipped }`. `changes` are final values, one per unit and path.
- `advance(context, result)` → the context for the next script (boost, then action).
- `convertLegacyScripts(card)` → `{ script | null, unconverted, dropped }`
- For the editor: `SLOTS`, `BLOCKS`, `VALUES`, `TESTS`, `isOffered(entry, { slot, actionType })`, `createNode(entry, place)`, `defaultOf`, `emptyScript`. The editor draws eight kinds of field and needs to know no block by name. Each entry has a `label` and a `summary` sentence with `{field}` placeholders.

**Choices made here**

- A card that is certain to need a target and has none is refused by its requirements, before anything is spent, with no block for it. A GM who forgets the check is covered too. If the need depends on a test, the run is refused when it gets there, with no change.
- "The target" outside `forEachTarget` is the first one, as in the legacy.
- A number that a unit does not have makes a comparison false; a change of a pool it does not have is skipped and reported.
- A card with any part not understood converts to nothing (`script: null`) and is listed.
- Notes and messages may be localization keys; WP-022 passes them through `localize` and escapes them.

**Differs from the legacy, on purpose**

- Self and target being the same unit: the legacy wrote the owner last and lost the change to the target. Now both count.
- Two targeted tokens of one actor: the legacy started both from the same number and lost one change. Now both count.
- Pools stop at 0 (ADR-0005).

**Left out,** as no surveyed card or rule needs it: wounds, rerolls, defense and power scale as things a script may _change_; division, minimum and maximum; random numbers; variables; text with numbers in it; other units than self and targets; conditions with a duration; the damage type and strike dice used; `repeat` in the requirements; a boost's "after" and a "before" on maneuvers. All can be added without a new version.

**Verified** (each line names the command run or the observation made):

- `npm run test`: see the last line of this list. `npm run lint`, `npm run check:boundaries`, `npx prettier --check` on `src/scripting` and `tests/scripting`: clean.
- **`npm run check:i18n` fails** with three messages until the texts below are in `lang/`, so `npm run check` fails too. In a scratch copy with them added it passes, and so does the test that was skipped until then (every label has a text).
- Legacy engine as oracle, scratch copy: `AnimaPrimeScriptEngine.js` itself, with Foundry stubbed, ran the three shipped cards (S1 to S5) in 768 states (focus, maximum, 0 to 3 targets, condition held or not, character or adversity). Refusals, messages, pools, conditions and bonus dice were all equal. 440 states were refused, 328 went on to run.
- S6 to S9 come from the owner's world, whose scripts are not to be run: traced by hand from the legacy code, expected values in `convert.test.mjs`.
- 71 mutations of the four files, scratch copy: 68 fail tests, 1 hangs (the guard against endless lists), 2 survive and are equivalent (`=== true` on a boolean; a look-up guard whose removal validation still catches).
- _Corrected:_ the "150,000 random scripts" and "200,000 random texts" reported here before the gate were worth far less. The generator ran in a short cycle and made 106 different scripts and 1,192 different texts. Repeated with a sound one, figures below.
- Bundle (esbuild, minified, in memory): +15.6 kB (+5.4 kB gzipped), of which the converter 3.7 kB. The entry went from 19.6 to 35.2 kB of the 60 kB allowed.
- Last run of `npm run test` on the shared tree: 15 files, 908 passed, 1 skipped (the texts test above).

**Not verified:** nothing here ran in Foundry. That texts reach the page escaped, and that `skipped` and `failed` reach the GM, is WP-022.

**Docs updated** (proposed text for files outside the scope):

- `lang/en.json` and `lang/pt-BR.json`: the texts are there, under `ANIMAPRIME.Script`.
- ROADMAP WP-022: "Give each script the units as the pipeline has them at that moment; `changes` replace the pipeline's own values. Run an armed boost's `before` first with `actionType: "boost"`, then `advance`, then the action's, and add up the dice."
- `docs/rules-spec.md` §10: the questions became Q30 to Q33, answered by the owner.

### Fixes after the gate

- **F1.** `completeBlocks` fills in every missing optional field, at any depth, before a script is run, searched for its target or written out, so no reader meets an absent one. A field may state its own default, `initial` (a number whose neutral value is 0). The evolution test adds an optional field of each of the eight kinds, with the default of its kind and with its own, to the real registry, and compares every saved script with two targets, none and a hit. One limit remains and is in the README: a default may not hold a node that needs the same default again.
- **F2.** Separate texts instead of inflection. No text agrees in number or gender with what is put in it; pool before amount; symbols for comparisons and arithmetic; bare nouns for user and target ("do {who}"); an empty message, note or `else` adds nothing (`clause`). Added `summarize.mjs`, a pure function that writes a slot out, because the rules for joining needed running to be checked: WP-042 can call it. The rules are in the README under "Sentences".
- **F3, F4.** A change of the target in `before` is reported; so are more than 99 bonus dice. Reading the target's numbers there still converts, as that worked for every user.
- **F5.** New `target-need.mjs`: looks at every way through the blocks, with typed-in numbers and the number of targets known. The README says what stays undecidable: whatever depends on a unit's numbers, conditions or type, or on the roll.
- **F6.** Reading stops at 200 statements and reports from there.
- **F7.** The paths of all numbers and all limits are pinned by value; each of the three places that hold a number to 999,999 has its own test.

**The sentences of the nine patterns** (S1 to S5 are the first three cards; messages are the cards' own, in English):

```text
en · Focus Mind
  Before using the action: require: the user's focus dice < the user's maximum focus dice, or refuse with "Your Focus pool is already at full!"
  After the roll: the user's focus dice: set to the user's maximum focus dice
en · Power Strike
  Before the roll: for each target, add bonus dice: 2
en · Tactical Assist
  Before using the action: require: number of targets = 1, or refuse with "This ACTION needs a single target!"; require: the user's focus dice > 0, or refuse with "Not enough FOCUS dice to use this ACTION."
  After the roll: the user's focus dice: lose 1; the target's conditions: add Supported
en · S6 maneuver
  After the roll: the user's strike dice: gain 1
en · S7 maneuver
  After the roll: the target's threat dice: gain 1
en · S8 achievement
  Before the roll: the user's strike dice: gain 1
en · S9 extra
  After the roll: the target's strike dice: lose 1
pt-BR · Focus Mind
  Antes de usar a ação: exigir: dados de foco do usuário < máximo de dados de foco do usuário, ou recusar com "Your Focus pool is already at full!"
  Depois da rolagem: dados de foco do usuário: mudar para máximo de dados de foco do usuário
pt-BR · Power Strike
  Antes da rolagem: para cada alvo, adicionar dados de bônus: 2
pt-BR · Tactical Assist
  Antes de usar a ação: exigir: número de alvos = 1, ou recusar com "This ACTION needs a single target!"; exigir: dados de foco do usuário > 0, ou recusar com "Not enough FOCUS dice to use this ACTION."
  Depois da rolagem: dados de foco do usuário: perder 1; condições do alvo: adicionar Apoiado
pt-BR · S6 maneuver
  Depois da rolagem: dados de golpe do usuário: ganhar 1
pt-BR · S7 maneuver
  Depois da rolagem: dados de ameaça do alvo: ganhar 1
pt-BR · S8 achievement
  Antes da rolagem: dados de golpe do usuário: ganhar 1
pt-BR · S9 extra
  Depois da rolagem: dados de golpe do alvo: perder 1
```

**Verified after the fixes**

- `npm run lint`, `check:boundaries`, `check:i18n` (168 keys × 2), `npx prettier --check src/scripting tests/scripting lang`: clean. `npm run test`: 16 files, 940 passed.
- 116 mutations in a scratch copy: 112 fail tests, 2 hang (without the guards against endless lists and texts), 2 survive and are equivalent, as before.
- 131,849 different random scripts, half of them damaged, each in every slot: no exception, and nothing returned by an invalid, refused or failed run. 153,366 different random texts through the converter: no exception, all results valid.
- F5: 119,960 random scripts without targets, 64,899 of them different, compared with running each in 20 states. Of 20,968 refused up front, none ever got through. 951 were let pass though refused in all 20 states; the ten shortest all hang on a pool or the roll.
- F6: 80,000 statements 0.2 s (gate: 20 s); 5 MB of quotation marks 0.9 s, the slowest text tried.
- The legacy engine on the three shipped cards, 768 states: still equal.
- Bundle, minified, in memory: entry 20.8 kB, with scripting 34.4 kB, with the converter 38.2 kB (14.2 kB gzipped), of 60 kB. `summarize.mjs` adds 1.0 kB when WP-042 uses it.

**Open:** notes have no total limit (WP-022); the converter could be loaded on demand (3.8 kB). Nothing ran in Foundry.

## Gate

**Verdict:** **pass with follow-ups** (lead-quality, 2026-12-22, working tree on `69d3ab3`). Today's format, validation, interpreter and converter do what ADR-0005 asks. I found no script that hangs, pollutes a prototype, runs text or leaves a change after a refusal. Nothing uses the code yet, so nothing is broken now, but F1 to F4 should be fixed before WP-022 builds on it.

**Checks run**

| Check | Result |
| --- | --- |
| `npm run lint` · `check:boundaries` · `check:i18n` | exit 0 · "layer boundaries ok" · "158 keys × 2 languages" |
| `npx prettier --check src/scripting tests/scripting lang` | clean |
| `npm run test` | 15 files, 909 passed, none skipped: the label test now runs |
| Own interpreter, written from the README and compared with `runScript`; one script in three damaged; frozen inputs | 235 000 random scripts, each in the three slots: equal in status, message, changes, conditions, dice, notes and skipped. Every invalid, refused or failed run returned nothing. Built-in prototypes and the registry unchanged. Slowest run 39 ms |
| Hostile scripts: cycle, 200 000 levels, 5 million blocks, sparse array, 1 million unknown keys, 50 MB text, nested repeats, `__proto__` and `constructor` everywhere | all refused with a reason, at most 0.35 s |
| Own differential test of the converter: 646 000 harmless texts made here, evaluated as JavaScript in a `vm`, against the converted blocks | 15 600 converted. Same result except below 0 (deliberate) and F4 |
| Unmodified legacy engine on the three shipped cards | 1 008 states, also with the owner as its own target and two tokens of one actor: no difference |
| No text is executed | the four files read in full; node with `--disallow-code-generation-from-strings` runs everything; texts with side effects are refused and have none |
| The three deliberate differences | the legacy's behaviour confirmed by reading `AnimaPrimeScriptEngine.js:33-39`; the new one observed: both changes count, both tokens count, pools stop at 0 |
| `lang/` against the table above | 121 of 121 equal, both languages; every validation reason has a text |
| Own mutations in scratch copies | 65 made, 52 fail tests, 1 hangs, 12 survive (F7) |

**Findings**

- **F1 · The documented way to grow the format makes saved scripts throw** (`interpret.mjs:355-373`). The README allows new optional fields without a new version. `usesTarget` reads `node[name]` without checking that an optional field is there. Reproduce in a copy: add `field("value", "sides", { optional: true })` to `addDice`, or an optional `test` to `note`. A script saved today is still valid, but `runScript(script, "requirements", …)` without targets throws `TypeError: Cannot read properties of undefined (reading 'type')`. The evolution test adds only a text field and always has targets. Related: `defaultOf` gives one default per _kind_ (a number is always 1), so a new field whose neutral value is 0 cannot be described; and `optional()` only looks in `BLOCKS`.
- **F2 · The assembled sentences do not read well, above all in pt-BR.** Built from the registry and the texts:
  - "defesa **de o** alvo é no mínimo …": must be "do alvo". Every number of the target is affected.
  - Focus Mind: "quem usa a ação: mudar para foco máximo de quem usa a ação dados de foco" (en: "set to maximum focus of the user of the action focus dice"). The pool must come before the amount: "dados de foco: mudar para …".
  - "dados de foco … **é** maior que 0", "sucessos da rolagem **é** no mínimo", "perder **1 dados**", "repetir **1 vezes**"; in English "focus dice … is less than", "lose 1 focus dice", "repeat 1 times". Symbols (≥, =, ×) and "1 × dado(s)" avoid agreement.
  - "A ação pode ser usada se: …; caso contrário, recusar com """ when no message was written.
- **F3 · The converter guesses about a target in `before`.** `target.threatDice += 1;` on a strike converts to a change of the target. In the legacy `before` ran on the client of whoever rolled, and target pools were written only if that was the GM (`AnimaPrimeScriptEngine.js:33`): for a player nothing happened, and `addCondition` needed a permission players lack. None of the nine patterns does this. Report such a script instead of converting it, or note the choice.
- **F4 · Bonus dice from 100 to 999 convert, but give 99.** `dialogOptions.push({ bonusDice: 999 })` gave 999 in the legacy; the interpreter caps at 99 without a word. Report anything above `LIMITS.dice`.
- **F5 · A certain need for a target is not always found up front**, although the README says so. On a power with `after: [if target has marked: stop; target gains 1 threat]` and no targets, the requirements answer `done`, then `after` answers `refused`, when the cost may be spent. `findTargetUse` leaves at a block that may stop before looking at that block's own test (`:341`). The same for `repeat 2 times: target …`, and for an `if` whose branches and `else` all use the target.
- **F6 · Conversion time grows with the square of the text** (`convert.mjs:146`): 20 000 statements 0.7 s, 80 000 (1.7 MB) 20 s. Only a deliberately huge card does this, but legacy cards could be written by players. Refuse once past `LIMITS.size` statements.
- **F7 · Two gaps in the tests; the acceptance says every value and limit has one.** Swapping the path of `wounds` with that of `woundsMax` fails nothing, and neither does removing the 999 999 cap (three places). The other survivors are limits the tests read from `LIMITS`, a default, or equivalent.

**For WP-022 and WP-042**

- Notes have no total limit: a valid script of 190 notes returns 98 kB, against 2 kB per message (architecture §6).
- No text says how a branch reads (condition, then blocks) or how lists are joined; WP-042 needs them.
- An update of a stored script should write all three slots. If the field merges objects, an omitted slot would keep its old blocks. Not checked in Foundry.

**Weight** (esbuild, minified, in memory): the entry is 20.8 kB now, 32.7 kB with scripting, 36.4 kB with the converter too (13.6 kB gzipped), of 60 kB. It fits, but scripting takes a quarter of the budget before any sheet, tracker or editor exists. The converter (3.7 kB) is needed only for migration and could be loaded on demand.

**Not verified**

- Anything in Foundry: storage, `gmOnlyFields`, escaping of texts, the editor. The build and `npm run check` were not run.
- S6 to S9 on the legacy engine, as agreed: the forms were compared through plain JavaScript evaluation of texts made here.
- Objects that are not plain data: a script with a getter that throws makes `runScript` throw. Stored JSON cannot contain one.
- The lead's own figures were not repeated. No separate code-reviewer was used; the gate was done by lead-quality alone.

## Acceptance by the orchestrator

2026-12-22. Gate passed with follow-ups; F1 to F7 fixed by the lead and reviewed by the orchestrator, not gated again. `summarize.mjs`, added unasked, is accepted: WP-042 needs it. Nothing has run in Foundry; that is WP-022.
