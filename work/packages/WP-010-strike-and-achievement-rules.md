# WP-010 · Strike and achievement rules

|                 |                                                                         |
| --------------- | ----------------------------------------------------------------------- |
| **Lead**        | lead-engine                                                             |
| **State**       | done                                                                    |
| **Base commit** | `728e50d`                                                               |
| **Branch**      | shared working tree on `main`; the orchestrator commits (see Decisions) |
| **Depends on**  | —                                                                       |

## Goal

Strikes and achievements, the two rolls that decide a conflict, exist as pure, tested functions that produce exactly the legacy outcomes for given faces. The action pipeline (WP-014) will call them on the player client to show a result and again on the GM client to recompute it, so they must be deterministic and complete.

## Read first

- `docs/rules-spec.md` §4, §5, §6 (empowered, weakened, supported, shielded) and Q3, Q4, Q5, Q13 of §10.
- `docs/architecture.md` §1, §2.
- `src/rules/maneuver.mjs`, `src/rules/dice.mjs` and their tests: the conventions to follow.
- `reference/legacy-v11/src/dice-rolls/attack-roll.js` and `dice-rolls.js` (`splitRollResult`, `checkSuccess`, `checkVariableGain`, `checkItemResult`).

## Scope

**In** — this package owns only: `src/rules/strike.mjs`, `tests/rules/strike.test.mjs`, this file. A second module, `src/rules/targets.mjs` with its test, is allowed if target validation reads better apart.

- `strikePool` / `achievementPool`: ordered dice kinds after resistance, with the budget limits (SDL, focus ≤ 2, shared across targets).
- `resolveStrike` / `resolveAchievement`: hit or complete, wounds, threat or progress gain, per-die detail (kind, success, voided by weakened / scale / resistance).
- `validateStrikeTargets` / `validateAchievementTargets`: by actor type and count.

**Out** — `src/rules/index.mjs` and `docs/rules-spec.md` (the orchestrator integrates them; put the text you want there in the Result), any Foundry code, dialogs, cost payment.

## Acceptance

- [x] Lint, format check, layer boundaries and `npm run test` pass (commands under Decisions).
- [x] Characterization cases traced through the legacy functions, each citing legacy file:line, cover: weakness doubling, resistance larger than the pool, weakened with one success, scale 2 and ½, the threat cap, hampering, supported on achievements.
- [x] Every sentence of rules-spec §4–5 maps to a named test, or is listed as belonging to another package.
- [x] Legacy quirks are pinned with `// legacy behaviour, see Qn` and listed in the Result. None is "fixed".
- [x] Any place where the spec and the legacy code disagree is reported, with the legacy behaviour implemented.

## Decisions and context

- Q3, Q4, Q5 and Q13 are **not** decided by the owner. Port the legacy behaviour.
- WP-011 and WP-001 run at the same time in the same working tree. Edit only the files listed above; no commits, branch switches, stashes or resets.
- Do not run `npm run build`, `npm run check` or `npm run format`: they rebuild `dist/`, which a running Foundry is loading for WP-001, or rewrite files of other packages. Use `npm run lint`, `npm run check:boundaries`, `npm run test`, and `npx prettier --check` / `--write` on your own files. A failure in a file you do not own belongs to another package: mention it, leave it.

---

## Plan

Done by the lead, without workers: one small module whose difficulty is entirely in reading one legacy function.

1. Trace `attackRoll`, `splitRollResult`, `checkSuccess`, `checkVariableGain`, `checkItemResult` and the GM applier by hand.
2. `src/rules/targets.mjs` + test: who may be targeted, how many.
3. `src/rules/strike.mjs` + test: budget, pools, resolution, value of the pool afterwards. Expected values come from step 1.
4. Independent check, not committed: run the unmodified legacy `attackRoll` with stubbed Foundry globals (scratchpad copy) and compare every outcome with the new functions over exhaustive small pools.

## Result

**Changed:** `src/rules/strike.mjs`, `src/rules/targets.mjs`, `tests/rules/strike.test.mjs`, `tests/rules/targets.test.mjs` (all new) and this file. Not exported from `src/rules/index.mjs` yet: add `export * from "./strike.mjs";` and `export * from "./targets.mjs";` (no name clashes with the modules present at the base commit).

| Function | Returns |
| --- | --- |
| `validateStrikeTargets(types, maxTargets = 1)` · `validateAchievementTargets(types, maxTargets = 1)` | `{ valid, reason: null \| "none" \| "wrongType" \| "mixedSides" \| "tooMany" }` |
| `diceBudget({ type, strikeDice, focusDice }, strikeDiceLimit)` | `{ strikeDice, focusDice }` |
| `isWithinBudget(choices[], budget)` | boolean, over all targets of the action |
| `resistanceAgainst(damageType, [{ name, rating }])` | number |
| `effectiveDefense(defense, { shielded })` · `powerScaleFactor(owner, target)` · `isHampering(ownerDisp, goalDisp)` | number · number · boolean |
| `strikePool({ abilityDice, weakness, strikeDice, focusDice, threatDice, bonusDice, empowered, resistance })` | `{ rolled: kind[], resisted: kind[] }` |
| `achievementPool({ abilityDice, strikeDice, focusDice, progressDice, bonusDice, supported, hampering })` | same |
| `resolveStrike({ pool, faces, modifier, defense, scale, weakened })` | `{ hit, missed, wounds, threatGain, successes, modifier, total, scaleBonus, dice[] }` |
| `resolveAchievement({ pool, faces, modifier, difficulty, hampering })` | `{ completed, progressDelta, successes, modifier, total, dice[] }` |
| `threatAfterStrike(threat, outcome)` · `progressAfterAchievement(progress, outcome)` | the stored value after applying |

`dice[]` is `{ kind, face, success, voidedBy: null | "resistance" | "scale" | "weakened", gains }`; resisted dice come last with `face: null`. `MAX_FOCUS_DICE` and `STRIKE_TARGET_SIDES` are exported too.

**Spec coverage** (rules-spec §4–5; test names in `strike.test.mjs` unless noted)

| Sentence | Test |
| --- | --- |
| §4 notation N + M | parsing: `dice.test.mjs`; use of M: "hits when the total beats the defense…", "counts a minus in the roll notation as no modifier" |
| §4 Targets | `targets.test.mjs`, "validateStrikeTargets" |
| §4 Pool order, weakness doubling, empowered | "lists the dice in roll order", "doubles the ability dice, and only those, against a weakness" |
| §4 strike ≤ SDL, focus ≤ 2, characters only, shared budget | "dice budget" group |
| §4 all of the target's threat, "never optional" | the caller passes it (WP-014); order and effect are tested here |
| §4 Resistance: match, removal from the end | "resistanceAgainst" group; "removes resisted dice from the end", "resistance" group |
| §4 Successes: 3+, weakened, scale, floors | "weakened" and "power scale" groups |
| §4 hit, wounds, threat reset | "hits when the total beats the defense…", "deals one wound at equal power scale…", "deals a wound per time…", "resets the target's threat on a hit…" |
| §4 threat gain, natural dice, scaling, cap | "threat gain" group, "multiplies successes, modifier and threat", "multiplies the threat cap", "lowers the threat cap by each ability die it takes" |
| §4 scaling losses from the end | "takes the lost successes from the end of the pool" |
| §4 zero successes is a miss (Q13) | the three "gains … threat from …" tests under "weakened" |
| §4 Costs | WP-014 (`chargeCost` exists; the dice spent are the choices themselves) |
| §5 targets are goals | `targets.test.mjs`, "validateAchievementTargets" |
| §5 `total >= difficulty` | "completes when the total reaches the difficulty" |
| §5 no weakness, resistance, scale, empowered, weakened | "ignores what only concerns strikes…", "ignores power scale and weakened" |
| §5 supported adds a die | "adds one bonus die when supported"; consuming the condition is WP-014 |
| §5 advancing | "resets the goal's progress on completion…", "caps the progress at the ability dice plus one" |
| §5 hampering | "rolls natural dice only when hampering…", "hampering" group |
| §6 empowered, weakened, supported, shielded | above, and "effectiveDefense" |

**Verified** (each line names the command run or the observation made):

- `npm run lint`: exit 0. `npm run check:boundaries`: "layer boundaries ok". `npx prettier --check` on the four files: clean.
- `npm run test`: 188 tests in 7 files pass, 78 of them in the two files of this package. An earlier run had 4 failures while WP-011 was editing its test file in the same tree; the six other files passed on their own.
- Expected values in the tests were traced by hand from the cited legacy lines before the run; none needed changing.
- Legacy as oracle (scratch script, not committed): the unmodified legacy `attackRoll` ran in Node with stubbed Foundry globals and random or exhaustive faces. Hit, wounds, successes, gain and scale bonus were equal in 121 391 strikes (80 358 from an enumeration of small pools) and 60 000 achievements; target validation in 1 248 combinations. The strikes where the legacy throws or rolls a negative number of dice (deviations 1 and 2) cannot be compared and were set aside.
- 24 hand-made mutations of `strike.mjs` in a scratch copy: 23 made a test fail. The survivor (the clamp for a resistance larger than the pool) led to a stronger test, which kills it.

**Not verified:** anything in Foundry; these functions have no caller yet. `npm run check` was not run, per Decisions. That Foundry v11 rolls two dice for "-2d6" (deviation 1) is inferred from the installed v14 parser (`client/dice/parser.mjs`, `_wrapNegativeTerm`), not observed in v11.

**Legacy quirks pinned / questions raised:** AR = `attack-roll.js`, DR = `dice-rolls.js`, AP = `AnimaPrime.js`.

_Pinned as they are:_ Q3 (AP:294), Q4 (AR:240, 289), Q5 (AP:311-312), Q12 including "only the first match counts" (AR:156-158), Q13 (DR:280-297).

_The spec says one thing and the legacy does another; the legacy is implemented:_

- Q13 is narrower than written. The die voided by weakened still causes threat **only when the next die in the pool is a natural one**; not when it is the last die, nor when a threat, bonus or condition die follows (DR:284 shortens the list of kinds, not the list of results).
- The threat cap uses the ability dice **left** after voiding, not the ones rolled (DR:337). This changes results only below the target's power scale: 4 ability dice, all successes, at ½ give 1 threat, not 2.
- A minus in the notation ("3d-1") is ignored (AR:113-115).
- `targets: 99` is a limit of 99, not "no limit" (AR:77). No practical difference.
- An achievement has no `targets` field, so it takes exactly one goal (AR:77).

_Deviations: the legacy accident is **not** reproduced. Needs a decision:_

1. **Resistance larger than the pool.** The legacy asks Foundry for "-2d6" (AR:196), which rolls 2 dice whose successes count: more resistance means more dice. Here nothing is rolled, as in rules-spec §4.
2. **Resistance together with a lower power scale.** With at least one success the legacy throws (DR:270-272) and no strike is posted. There is no result to port; this follows rules-spec §4.
3. **A goal that owns a resistance item** whose name occurs in "physical" would lose dice (AR:154-160, DR:232). No goal sheet shows such an item; not ported, as rules-spec §5 says.

_For WP-014:_

- Against a defense of 0 with a higher power scale `wounds` is `Infinity` (AR:291 divides by zero). Do not store it.
- Supported is consumed by any achievement, hampering included, though it adds no die there (AP:305-309, AR:211-217).
- The modifier M can be changed in the dialog, per target, for strikes and achievements (`dialog-itemroll.hbs:156-171`); so can the damage type (`:181-186`). The spec does not mention it.
- Script additions to strike or focus dice are not limited by the budget; script changes to weakness or to the modifier have no effect (AR:162-193).
- The achievement card reads only the first target's result (`roll-achievement.hbs:48-65`).

**Docs updated** (proposed text for rules-spec.md; applied by the orchestrator, who also added Q17 and the index exports):

- §4 and §5 titles: ✅ `strike.mjs`, `targets.mjs`. §6: empowered, weakened, supported and shielded applied there.
- §4 Targets, replace "(99 = no limit)" with "(99 is used for "all")". §5: "Exactly one target, a goal."
- §4 notation, add: "M is never negative: the legacy ignores a minus. The player may change M for each target when rolling."
- §4 Resistance, add: "Only the first matching resistance counts. It never removes more dice than the pool holds."
- §4 Outcome, replace "where `abilityDice` already includes the weakness doubling" with "where `abilityDice` includes the weakness doubling and excludes ability dice whose success was lost to a lower scale".
- §4 Outcome, add: "Weakened voids the last success in the pool. The voided die still causes threat when the die after it is a natural die (Q13)."
- §5 Supported, add: "Hampering consumes it without adding a die."
- §10 Q13, legacy behaviour: "Depends on the order of the dice: the voided die still causes threat only if the next die in the pool is an ability, strike or focus die."
- §10, new rows:

| # | Question | Legacy behaviour | Recommendation |
| --- | --- | --- | --- |
| Q14 | Resistance larger than the whole pool. | Rolls the difference as dice, which can hit | No dice rolled (implemented) |
| Q15 | Resistance on a target of higher power scale. | The strike fails with an error | Remove the resisted dice, then halve (implemented) |
| Q16 | Should the threat cap shrink when a higher-scale target takes ability successes away? | Yes | Cap from the ability dice rolled |

## Gate

**Verdict:** **pass with follow-ups** (lead-quality, 2026-12-22, working tree on base `728e50d`). The code matches the legacy system everywhere the two can be compared. The follow-ups concern the spec text, the tests and the record of one deviation; none asks for a change in `src/rules`.

**Checks run**

| Check | Result |
| --- | --- |
| `npm run lint` · `check:boundaries` · `check:i18n` | exit 0 each; "layer boundaries ok"; "i18n ok — 30 keys × 2 languages" |
| `npx vitest run` on the two test files | 2 files, 78 tests, all pass |
| `npx prettier --check`, the 5 `.mjs` files | clean |
| `npx prettier --check`, `rules-spec.md` and this file | both reported. `rules-spec.md` is also reported at the base commit, and `format:check` does not cover Markdown: not a finding |
| Own oracle: unmodified legacy `attackRoll` in Node with stubbed globals, written without the lead's script, random pools | 173 854 strikes (43 839 resisted, 24 862 weakened below the target's scale) and 100 000 achievements (66 640 hampering): no difference in dice rolled, hit, wounds on a hit, successes, gain, scale bonus or resulting progress |
| Same, target validation: every list of 0 to 4 actor types, five target limits, both action types | 7 810 combinations: accepted or refused alike, "too many" in the same cases |
| Cases the oracle cannot compare | 25 225 strikes where the legacy throws, all with resistance, lower scale and a success (Q15); 921 with a negative dice count (Q14) |
| Own mutations of `strike.mjs` and `targets.mjs` in a scratch copy | 39 made, 35 caught, 4 survived (F3) |
| `rules-spec.md` §4 implemented from its text alone and compared with the code, small pools | equal, except weakened together with a lower power scale (F1) |

**The three deviations.** Q15 confirmed: the legacy throws at `dice-rolls.js:271`. Q14: the legacy formula "-2d6" is confirmed, what Foundry v11 rolls for it is not; the spec says so. During the gate the orchestrator recorded the owner's decisions in rules-spec §10: Q14 and Q15 stay as implemented, so they are no longer provisional. The third deviation has no record there (F2). Q13 and Q16 were decided against the legacy behaviour; the code still shows the legacy on purpose until WP-021, and that is not a finding.

**Findings**

- **F1 · `docs/rules-spec.md` §4 does not define weakened together with `scale < 1`.** The code and the legacy count the dice lost to scale _before_ the weakened penalty, and weakened then takes the last success even if scale already took it. Read as written ("−1 if weakened, then scaled"; "voids the last success"), the text gives another threat gain in 793 of 2 940 small cases, or 288 if scale is taken first. Example: 3 ability dice 5, 1, 1, weakened, scale ¼: code and legacy 0 threat, the text gives 1. The combination is pinned in `strike.test.mjs`, "combines with weakened…", but is not listed in the Result. WP-021 removes the behaviour; until then §4 needs one sentence saying what the code does.
- **F2 · The goal-resistance deviation is not recorded as an open question.** Rules-spec §5 states "No … resistance" as the rule and §10 has no question for it. In the legacy a goal with a "Physical" 1 resistance makes an achievement of 3 dice roll 2 (observed with the oracle). It needs its own row in §10, referenced from §5.
- **F3 · Four behaviours can break without a test failing.** All four are correct today.
  1. Weakness doubling: both strike tests use 2 ability dice (`strike.test.mjs:55`, `:221`), so "+2 dice" passes as "doubled". Use 3 dice.
  2. No test hits at a lower scale, so wounds could be `floor(total / defense)` there. Legacy: 1 (8 ability dice, all successes, ½, defense 2).
  3. `missed` on a hit made by the modifier alone, with no success on the dice, is not asserted (must be false).
  4. A negative modifier is tested for strikes only, not for achievements.
- **F4 · Undeclared difference in the die detail (display only).** With more resistance than dice left, the legacy card shows at most as many resisted dice as were rolled (`dice-rolls.js:299`); `dice[]` lists every one removed. Example: 5 dice, resistance 3: legacy 2, new 3. The new detail is the sensible one; WP-015 should know it is a change.
- **F5 · Stale text.** Rules-spec §4 still says "WP-010 starts by pinning that behaviour … then restructures".

**Follow-ups:** F1, F2 and F5 are edits to `rules-spec.md` (orchestrator), best made before the commit because the spec is normative. F3 is a small test change for lead-engine and fits in WP-021. F4 is a note for WP-015. For WP-012 and WP-014: legacy "shielded" effects carry their own +2 defense change (`AnimaPrime.js:561-571`); if one survives migration, `effectiveDefense` would add it twice.

**On the WP-021 entry:** consistent, with one point to settle first. The owner's answer covers a strike whose _only_ success is voided. The general form in the entry, marked there as inferred, also lowers threat on strikes that do not miss: weakened, 3 ability dice 5, 5, 1 at equal scale is 1 success and 2 threat today, and would be 1 threat. Get the owner's yes to that case, or record that it was given.

**Not verified**

- Anything in Foundry: the functions have no caller.
- `npm run check`, the full test suite and the build: excluded by the package's limits; the orchestrator runs them.
- What Foundry v11 rolls for "-2d6" (Q14).
- The legacy dialog's budget sharing and the GM applier were read, not run.
- Effects of legacy before-resolve scripts on a pool: stubbed out in the oracle.
- No separate code-reviewer was used; the gate was done by lead-quality alone.

## Acceptance by the orchestrator

2026-12-22. F1, F2 (now Q23) and F5 fixed in rules-spec.md; F3 goes to WP-021, F4 to WP-015, the shielded note to WP-012. Lint, format, boundaries, i18n and the full test suite run by the orchestrator; the build was left out because WP-001 is testing the current `dist/`. Owner told: the rules match the legacy system; Q13–Q16 answered.
