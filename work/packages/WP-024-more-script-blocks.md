# WP-024 · More script blocks, from the effect catalogue

|                 |                                                                        |
| --------------- | ---------------------------------------------------------------------- |
| **Lead**        | lead-engine                                                            |
| **State** | first half (pure) done: gate passed, F1 to F5 fixed; second half to be planned from its list |
| **Base commit** | `bf92b09`                                                              |
| **Branch**      | shared working tree on `main`; the orchestrator commits                |
| **Depends on**  | WP-018 (done); the second half on WP-025 (done)                        |

## Goal

A GM can build the effects the catalogue marks _small_. This half is `src/scripting` only: the blocks, what they mean and their texts.
Nothing in the system supplies them yet; "The second half" below is the exact list.

## Read first

- `docs/card-effects.md` as committed in `6cfcba3` (ids below are of that version), §2 and §3.1 to §3.3; `docs/rules-spec.md` Q3, Q30 to Q35.
- `src/scripting/README.md`: the format, and what a script means.

## Scope

**In:** items 2, 3, 4, 6, 7, 8, 9 and 10 of §3.1, in `src/scripting/`, `tests/scripting/`, `ANIMAPRIME.Script.*` in `lang/`.
**Out:** actor fields, conditions, rules, pipeline, the editor, use limits (a field of the card), items 1, 5 and the _engine_ effects.

## Decisions and context

- Owner: nothing is refused for balance, only for technical safety; every number is variable; effects that then overlap become one.
- Coordinator: the same for blocks, with two limits: a saved script keeps its meaning, and a block still reads as a plain sentence.
- No new version of the format. Dice come from the context, never from `Math.random`.

---

## Plan

By the lead alone, as WP-018: one format, shared by every file. 1. Registry. 2. Interpreter, validation, target need, sentences. 3. Texts. 4. Every small effect as a test. 5. Outside the repository: old interpreter against new, random scripts, mutations, weight.

## Result

**Changed:** all files of `src/scripting/`; `ANIMAPRIME.Script.*` in `lang/`; `tests/scripting/` with `effects.test.mjs` new and two scripts added to `saved-v1.json`
(none changed).

### What was added

| Kind                       | Id                                                                                                | Reads as                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| pools of `changePool`      | `wounds`, `rerolls`, `edge`, `guard`, `counter`, `countdown`                                      | the target's wounds: gain 1 (a wound keeps threat and conditions) |
| field of `changePool`      | `keep`: nothing, threat, conditions, both                                                         | shown only for a change that can cause wounds               |
| field of `addDice`         | `what`: `dice`, `modifier`, `ignoredResistance`, `extraWounds`, `abilityFactor`                   | ignore points of resistance: 99                             |
| field of `changeCondition` | `strength`, a value                                                                               | the target's conditions: add Shielded (strength: 3)       |
| blocks                     | `forEachUnit` (`group`, `condition`, `blocks`)                                                    | for each one of the enemies (only those with Marked), …                  |
|                            | `rollDice` (`dice`, `sides`)                                                                      | roll dice (how many: 1, sides: 6)                           |
|                            | `disarmBoost` (`who`)                                                                             | the target's armed boost is lost                            |
| `who`                      | `unit`, only inside `forEachUnit`                                                                 | the unit in question |
| values                     | `unitCount`, `round`, `conditionStrength`, `rollFaces` (`face`), `dice`, `pick` (smaller, larger) | dice of the roll showing 6 or more                          |
| tests                      | `isOnSide`, `threatReads` (`readout`)                                                             | the target looks at least vulnerable                        |
| slots                      | `before` on maneuvers, `after` on boosts; a boost reads the roll of its action                    |                                                             |

### The small effects as scripts

All 22 can be built. Each is a script in `tests/scripting/effects.test.mjs`, validated for its type of card and run; numbers are examples.
Texts are from `summarize`, shortened to the part that matters. Use limits and costs are of the card, not of the script.

| Effect                              | Card          | Script                                                                                                                           |
| ----------------------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| A6 Second Gear                      | boost         | Before: add bonus dice: 2 (also on a maneuver)                                                                                   |
| B8 Piercing                         | strike        | Before: ignore points of resistance: 99 · or multiply the ability dice by: 2 · or add to the flat modifier: 1                    |
| B9 Critical                         | strike        | After: if dice of the roll showing 6 or more ≥ 2: the target's conditions: add Dazed                                             |
| B10 Twin Wound                      | strike        | Before: for each target, (if the target's conditions include Marked: add wounds if it hits: 1)                                   |
| C6 Exposed, now Unguarded | power, strike | After: the target's conditions: add Unguarded (strength: 3) |
| D6 Combo Counter                    | strike        | After: if the strike hit: do nothing; otherwise: the target's counter: gain 1                                                    |
|                                     | finisher      | Before: add bonus dice: the smaller of (4, the target's counter); the target's counter: set to 0                                 |
| D7 Open the Line, K7 Attack Support | reaction      | After: the target's edge dice: gain 2                                                                                            |
| E9 Brace                            | reaction      | After: if number of targets = 1: the target's guard dice: gain 2; otherwise: the user's guard dice: gain 2                       |
| E10 Break Concentration             | reaction      | After: the target's armed boost is lost                                                                                          |
| F5 Blood Price                      | power         | Requires (maximum wounds − wounds) > 1. After: the user's wounds: gain 1; the user's charge dice: gain 4                         |
| F6 Gambler's Die                    | extra         | After: roll dice (how many: 1, sides: 6); if total of the script's dice ≤ 2: …; otherwise, if … ≤ 5: …; otherwise: …             |
| G6 Underdog                         | strike        | Before: add bonus dice: the smaller of (3, the larger of (0, (number of enemies − number of allies)))                            |
| H3 Rising Tempo                     | strike        | Before: add bonus dice: the smaller of (3, (round number − 1))                                                                   |
| H4 Enrage Timer | strike | Before: if round number ≥ 5: add bonus dice: 2. "Or a second target" is left out |
| H5 Building Rage                    | several       | After: the user's counter: gain 1 · Before: add bonus dice: the smaller of (4, the user's counter); the user's counter: set to 0 |
| J5 Buy Time, Hasten                 | power         | After: the target's countdown: gain 1 · lose 1                                                                                   |
| J6 Weak Point                       | achievement   | After: if the goal was completed: (for each one of the enemies, (remove Shielded; add Unguarded))                                  |
| K6 Recalibrate                      | power         | Requires the user's rerolls < 2. After: the user's rerolls: gain 1                                                               |
| M6 Devour                           | power         | After: the target's wounds: gain 1; the user's wounds: lose 1                                                                    |
| N3 Swarm | strike | Before: add bonus dice: the smaller of (3, number of allies). Counts every other standing unit on the user's side, minion or not |
| N4 Sacrificial Lunge                | power         | After: the user's wounds: set to the user's maximum wounds; the target's threat dice: gain 3                                     |

Also now possible and tested: B7 with a readout instead of the defense; J2 only on goals of the user's side; the healing of G7 (its use limit is a
card field); B3, B4, B5, F1 and J1 as boosts. _Unguarded_ was tested with a mocked condition table, as `src/rules` does not have it.

### Merged and kept apart

**One block instead of several**

- Wounds, healing, rerolls, edge, guard, the counter and a goal's countdown are pools of the block that already changed pools. "The user's wounds: lose 1" is as
  plain as a block "heal" would be.
- Ignore resistance, count as weakness, flat modifier and one more wound are choices of `addDice`, now labelled "Change this roll". Its id stays, and without
  the new field it still adds dice. Weakness is a factor, so it is variable: 2 is the rules' weakness, 3 a stronger one.
- Allies, enemies, the user's side and everyone are one loop and one count, with an optional condition.
- "Sixes rolled" is "dice showing N or more"; smaller and larger are one value.
- The strength belongs to the block that adds a condition, not to a block of its own.

**Kept apart**

- `forEachTarget` and `forEachUnit`. They look alike, but a script may need both at once (for each target that was hit, each ally gains…), a roll belongs to a
  target and not to a unit, and saved scripts hold the first.
- `disarmBoost`: a boost is neither a number nor a condition.
- `rollDice` and the value `dice`. As a value alone, a die would be rolled again in each branch that looks at it, and "1 or 2, 3 to 5, 6" would be three rolls.
- `isType` still asks for the type of the actor. "Is an ally" in the sense of Q34 is `isOnSide`.

### Decisions

- **One counter for each unit**, named on the unit's sheet. A name written in a script would be a key in stored data: a typo makes a second counter, a rename
  orphans the first, and `__proto__` or a dot in it is a danger. With one, there is no name to get wrong and nothing to clean but one number. Its limit is that two
  mechanics on one unit share it. Several can come later as an optional field that chooses among fixed slots, without a new version.
- **Dice are rolled by the caller.** A script that needs dice answers `needsRoll` with how many and which, and changes nothing. The GM's client rolls them as a real,
  visible roll and runs the script again with the faces. The same faces give the same result. Not offered in requirements, where one could click until it passes.
- **A wound from a card is a full wound**: threat to 0 and all conditions cleared, also when wounds are `set` higher, once however many are caused. `keep` changes that. Wounds stop
  at the maximum, where gaining one changes nothing at all. What a later block adds stays, so a card may wound and then daze.
- **`extraWounds` was added** to the list I was given. After a hit the target's conditions are already gone, so "1 wound more against a marked target" (B10) can only be told before
  the roll.
- **Groups leave out the fallen**, as does the count. A loop can therefore not heal the fallen; a target can be healed whether fallen or not.
- **A strength** may be given to any condition, also to one the rules have no number for; `conditionStrength` can read it. The last one given wins; below 1 nothing is added.
  A script without a strength means the rules' number, and does not touch a strength that is there.
- **`unguarded` is not in the registry by hand.** Conditions come from `src/rules/conditions.mjs`, so the second half's one line there offers it. Until then it would be a choice that does nothing.
- **A maneuver has one roll**, so `dice` and the others are one number for it and for a boost on it, whatever the targets.

### Numbers still fixed

- **Technical limits, on purpose:** 999 typed in, 999,999 calculated, 99 bonus dice for each roll and 99 for each `rollDice`, 50 of those in one run, 100 rounds of a `repeat`, 1000 steps,
  200 nodes, 12 levels, 500 characters. Too much of any stops or refuses the script, except the two caps on results (99 and 999,999), which hold without a word.
- **In blocks:** total bonus dice are never below 0, so a script cannot take dice from a roll; that is guard dice or a condition. It was so in WP-018, and changing it would change
  saved scripts: as a new choice "remove dice" it would be possible. `keep` is all or nothing: a wound cannot halve the threat, though a script can read it before and set it after.
- **In the rules, out of reach of a script:** at most 2 focus dice in a roll; the numbers of the maneuver styles; the face that ends burning, bleeding and poisoned (6, 2, 1), and their d6;
  the thresholds of the threat readout; the success threshold of a die; each step of power scale doubling or halving.
- **In rules that a strength will make variable** (second half): dazed, quickened, empowered, weakened, hexed, shielded, supported, doomed, the threat of the three damage conditions.
- **On the card:** cost, ability dice and modifier, strike dice limit and number of targets are typed numbers, not values. "Costs 1 less for each…" cannot be built.

### Weight

esbuild, minified, in memory; gzipped in brackets. Before is `bf92b09` or its scripting, now is the shared tree.

|                                           | Before         | Now            | Change                                                     |
| ----------------------------------------- | -------------- | -------------- | ---------------------------------------------------------- |
| scripting without the converter | 14.8 kB (5.5) | 20.4 kB (7.4) | **+5.6 kB (+1.8)** |
| scripting with the converter              | 18.6 kB (6.9)  | 24.2 kB (8.8)  | +5.6 kB (+1.8)                                             |
| entry with all scripting, as it will ship | 36.0 kB (13.3) | 46.4 kB (17.1) | +10.4 kB, of which +5.0 kB is others' unfinished `src/net` |

Of 60 kB. Texts are separate. It is a third more scripting before a sheet or tracker exists; loading the converter on demand would give back 3.9 kB.

### The second half: what the system must supply

This is the brief of the next package half. **[decided]** marks what the orchestrator decided on 2026-12-22 and the owner may still change.
Effect ids are those of `6cfcba3`; the catalogue has been renumbered since.

**0. Write the rules first.** `docs/rules-spec.md` gets edge dice, guard dice, Unguarded and the strength of conditions before items 7 to 12 are written in `src/rules`.

**Stored data** (`src/data`), all whole numbers from 0 unless said

1. `edgeDice`, `guardDice` on units (character, adversity, ally, vehicle).
2. `counter: { value, name }` on units; the name is text of the GM, shown on the sheet. Goals need none: a change is skipped there.
3. `reroll`, `loomingTurns` and `health.value` exist. A script writes `system.loomingTurns` by itself: raising it on a goal that is not looming must turn `looming` on, and
   reaching 0 by a script must do what reaching 0 by a round does.
4. The strength of a condition, on whatever holds the condition (its ActiveEffect), absent when it is the rules' own.
5. Use limits on cards, as the ROADMAP says.

**Conditions** (`src/rules/conditions.mjs`)

6. **[decided]** `{ id: "unguarded", … }`, "Unguarded" / "Desprotegido", with an icon and `ANIMAPRIME.Condition.unguarded` in both languages. Defense −2 without a strength. The registry offers it at
   once. The threat readout keeps the word "exposed". A unit may be Shielded and Unguarded at once; the two add up.
7. Rules that read a strength, each with today's number as default: `effectiveDefense` (shielded, unguarded), `strikePool` (empowered), `resolveStrike` (weakened), `maneuverPoolSize` and
   `resolveManeuver` (quickened, supported, dazed), `achievementPool` (supported), `chargeCost` (hexed), `resolveDamageOverTime`, doomed.
8. `interpret.mjs` calls `effectiveDefense` in one place (`threatReads`), with `shielded` only. When its inputs change, that call must pass the strengths and `unguarded`.

**Inputs of the rolls** (`src/rules/strike.mjs`, `maneuver.mjs`)

9. Strike: `dice` → `bonusDice`; `ignoredResistance` → resistance less that many, not below 0; `abilityFactor` → instead of `weakness`, the larger of the script's and the dialog's 2; `modifier` → added to the
   card's M before scaling (the rules count a negative sum as 0); `extraWounds` → added to `wounds` only on a hit. **One ceiling on the dice of a whole pool**, all sources together: a factor of 99 on the ability
   dice has none today. It is for technical safety and for the 2 kB of a message (`architecture.md` §6), never for balance; the GM is told when it cuts.
10. Achievement: `dice` and `modifier`. The other three are not offered there, but a boost may carry them: ignore them. **Hampering** drops all bonus dice in `achievementPool`, so a script's `dice`, and edge with them, do nothing
    there. Either keep that and say it on the card, or let them in: a rule, so for the owner. Until then keep today's, and do not spend edge on a hampering roll.
11. Maneuver: `dice[0]` more dice in `maneuverPoolSize`, with a source of their own in the faces ("bonus").
12. **[decided]** Edge dice go into the owner's next roll with a pool, maneuvers included, then 0. Guard dice are removed from the end of the pool of the next strike against that unit, then 0; in a strike at several
    targets each spends its own.

**Context for `runScript`** (`src/documents`, pipeline)

13. Every unit: `id`, `side`, `type`, `system`, `conditions`, `strengths`. **`side` is always given**, for the user, targets, `units` and goals: without one, units count as allies of a user without one and as enemies of any other.
    It comes from WP-025, the token's, or `sideOnSheet` without a token.
14. `units`: the fighters of the combat, user included, no goals, each being once, as `turnUnits` finds them, without those marked defeated. **[decided]** Without hidden combatants either, so that no count tells the players that somebody
    hides. The user stays in, hidden or not. Outside a fight leave `units` and `round` out.
15. `round`; for a boost also `boosted`, the type of the action.
16. `rolls`: outcomes of `src/rules`, with `dice[].face`; one for a maneuver.
17. The `needsRoll` loop: roll, show the dice, add to `faces`, store them with the action, run again. A repeat of the query must use the stored faces. **One list for each card and slot**: every run counts its
    rolls from 0, so with a shared list a boost's first die would silently be the action's first die too. Damaged faces are asked for again; the pipeline must then replace the stored entry at `roll.index`, not append.

**Applying the result**

18. Order: boost `before`, `advance`, action `before`, roll, the pipeline's own results, `advance`, boost `after`, `advance`, action `after`. The two changes of a roll are added up, factors by the larger.
19. `changes` as before. Wounds that reach the maximum mark the unit defeated, whoever caused them. **And back:** healing below the maximum clears the mark, or a revived unit (G7) stays outside every group by item 14.
20. `conditions` with `strength`: create or update with it. Without: create plain, no strength left over from before. In the same step as `changes`, as a wound comes with both.
21. `disarmed`: take the armed boost from those units; its cost stays paid, unless decided otherwise.
22. **[decided]** At the end of a fight edge, guard and counter go to 0. The counter's name stays.

**Showing it**

23. Edge, guard, counter with its name, and the strength of a condition are visible to players like conditions are: on the sheet, and the strength also in the condition's name and tooltip ("+3 defense", not the rules' "+2").
    What the readouts hide of an enemy stays hidden: an enemy's defense may not be worked out from anything shown (owner: always secret), so an enemy's strength of Shielded or Unguarded needs a look before it is shown.
24. Editor (WP-042): offer what `isOffered` allows with `inside`, the types of the blocks around; hide a field when `matters` says no; leave a field with `initial: null` out until the GM adds it, and
    remove it to clear it (a stored `null` is a problem). It still needs to know no block by name.

**Shipped cards**

25. **Attack Support** (`packs-src/basic-vehicle-actions/attack-support.json`, K7) has an empty script, and no other package lists it. It should be, as tested in `effects.test.mjs`: requirements "number of targets = 1" and "the target
    is on the user's side"; after: "the target's edge dice: gain 1". Its text says "to their STRIKE", while edge goes into the next roll with a pool: change the text, or it promises something else.

**For the owner, not to be built before an answer**

- Does a wound empty the counter? The catalogue says so for D6; nothing does it now. A card can: "the target's counter: set to 0".
- Bonus and edge dice on hampering (item 10).

**Left out**

- H4's "or a second target": how many targets a card has is a field of the card, decided before any script runs.
- N3 as "each other standing *minion*": groups know sides, not kinds of minion. It counts every ally of the user, the boss and helpers included, and the text of the card should say "each ally".

### Verified

- `npm run lint`, `check:boundaries`, `check:i18n` (236 keys × 2), `npx prettier --check` on my files: clean. `npm run test` on the shared tree: 21 files, 1327 passed, of which 826 in `tests/scripting`.
- **Saved scripts mean what they meant.** Scratch: the interpreter of `bf92b09` against this one, on 26,819 different random scripts of the old format, each in the three slots and a random
  state: 90,000 runs, no difference in status, message, changes, conditions, dice, notes or skipped. Set aside: `dice` on maneuvers and boosts of maneuvers, now one number instead of
  one for each target. Nothing reads it yet. The legacy engine on the three shipped cards, 768 states: still equal.
- 27,923 different random scripts of the new format, every entry in thousands of them: no exception, no input changed, nothing returned by a run that was refused, failed or still needs dice, every number within its
  bounds, the same faces give the same result. Slowest slot 13 ms.
- Certain need for a target: 15,122 different scripts without targets; of 7,661 refused up front none got through in any of 12 states. This found and fixed a defect of mine: a strength on "remove a
  condition", which does not matter, counted as needing the target. 142 were let pass though refused in all 12.
- 69 mutations of the new code in a scratch copy. At first 9 survived: 3 were in code that did nothing, now gone, 6 showed missing tests, now added. Run again, every one that still applies fails tests, and so do two of the later fixes.
- `saved-v1.json` has two scripts more that use every new block, value and test; the test that adds an optional field of each kind to the registry runs on them, now also in a fight.

### Not verified

- Nothing ran in Foundry, and nothing in the system calls these blocks yet. No build and no `npm run check`, as agreed.
- That the numbers of the catalogue are balanced: they are only examples here.
- The pt-BR texts were read by me, not by a player. "Força" for strength and "combatente em questão" for the unit in question deserve the owner's eye.
- `effects.test.mjs` proves what a script answers, not that the pipeline does it.

### Proposed for files outside the scope

- `docs/card-effects.md` §3.1: items 2, 3, 4, 6, 7, 8, 9, 10 have their blocks; what is missing is the list above.
- ROADMAP WP-024: "first half done", and the numbered list above as the brief of the second.

## Gate

**Verdict, first (pure) half:** **pass with follow-ups** (lead-quality, 2026-12-22, uncommitted tree on `f0584dc`). Saved scripts keep their meaning, and no defect found touches a script the editor could
write today. F1 is one word per language and best done before the commit; F2 to F5 are small. The list for the second half needs the additions below before it becomes a brief.

**Checks run**

| Check | Result |
|---|---|
| `npm run lint` · `check:boundaries` · `format:check` | clean |
| `npm run check:i18n` | 236 keys × 2 |
| `npm run test` | 21 files, 1327 passed, on the shared tree (includes the uncommitted `src/net` of WP-013) |
| Old against new interpreter (scripts made from the *old* registry, `bf92b09`) | 39,225 different scripts, 226,908 runs, contexts with the new data too: same status, message, path, changes, notes, skipped, `advance` and sentences in both languages. Differences: see below |
| My own second interpreter against this one | 143,488 different scripts of the new format, 895,589 runs: equal in every field. About 35,000 `needsRoll` answers returned nothing else; same faces, same result; 12,497 runs refused up front, all rightly |
| 1034 damaged versions of a script using most new pieces | no exception; each refused, or still a legitimate value |
| 51 mutations of my own, in scratch copies | all caught by `tests/scripting`; none was a syntax error |
| The 22 small effects against `docs/card-effects.md` of `6cfcba3` | read by hand; all scripts match except the open points D6, H4 and N3 below |
| 17 scripts in both languages, read as sentences | grammar and gender agree; F1 and F5 |

**Saved scripts: the differences, all accepted**

- `dice` for a maneuver or its boost is one number. Before, it was one per target, and an empty list without targets, so such a card could never gain a die. One side effect: "for each target: add N" on a
  boost of a maneuver now gives N times the targets. Nothing consumed it before.
- "Remove X, then add X" resets a stored strength of X to the rules' own. Strengths did not exist before.
- 469 generated scripts that were refused (`before` on a maneuver, `after` on a boost) are valid now. None became invalid.

**Findings** (none severe)

- **F1, the text for `unit` says something else** (`Who.unit`, `lang/pt-BR.json`). "Combatente da vez" is the one whose turn it is; in a game of turns a GM will read "condições do combatente da vez: adicionar
  Marcado" as that. It should name the unit the loop is at. Suggestion: "combatente em questão", which fits every sentence. For the owner's eye.
- **F2, `keep` acts where it is said not to** (`interpret.mjs`, `changePool`). Target with 1 wound, 3 threat, dazed: "lose −1 wounds" with a stored `keep: "both"` gives 2 wounds and keeps threat and dazed;
  without `keep` both are cleared. The README, `when` and the sentence say `keep` does not matter on "lose". Reachable by changing "gain" to "lose" with the field left behind, and an amount below 0.
- **F3, gaining a wound can heal** (same place). Wounds 6 of 4 (maximum lowered by the GM): "gain 1" writes 4. Expected: no change. The same clamp exists for the other pools with a maximum.
- **F4, damaged context throws instead of answering.** `faces: null`, `"3"`, `["3"]`, `[{length: 1}]`, `units: null` and `strengths: null` throw a TypeError. `faces` will come back from stored data
  (item 17), so make it "roll again" or `failed`, or let the pipeline check it. Wrong counts, sides and types *inside* a list are handled: they ask again. Surplus lists are ignored.
- **F5, clumsy sentences.** "adicionar Protegido com força força de Protegido no combatente…" and "with strength strength of Shielded on…"; "combatentes do lado do usuário com Marcado" can be read as the user
  being marked. No sentence says that a wound clears threat and conditions when `keep` is not set.

To know, not a defect: units without a `side` count as allies of a user without one, and an unknown side counts as hostile. Item 13 must therefore always give a side.

**Additions to the list for the second half**

- **17, faces:** one list for each card *and* slot. Every run counts its rolls from 0: with one shared list, a boost's first d6 is silently reused as the action's first d6. I ran this; it answers `done`.
- **19, defeated:** also the way back. Healing below the maximum must remove the mark, or a revived unit (G7) stays outside every group by item 14.
- **10, hampering:** `achievementPool` drops all bonus dice when hampering, so `dice` of a script do nothing there. Decide it with item 12 and say it on the card.
- **9, total pool:** `abilityFactor` up to 99 times the ability dice has no common ceiling. Set one for technical safety and message size, not for balance.
- **Missing: showing the new state.** Strength, edge, guard and counter are visible like conditions, and need a place on the sheet and in the texts of the conditions.
- **Missing: `docs/rules-spec.md`** for edge, guard, exposed and strengths, before items 7 to 12 are written in `src/rules`.
- **Missing: the shipped card Attack Support** (K7, `packs-src/basic-vehicle-actions/attack-support.json`). Its script is empty, the catalogue counts on this wave to repair it, and WP-022 does not list it.
- **To decide:** whether a wound empties the counter (D6: the catalogue says so, nothing does it); whether "each other standing minion" (N3) may count the boss and helpers, as `allies` does. "Or a second
  target" (H4) cannot be built with scripts; the package says so.

The rest of the list is right as far as reading it against `src/rules` and the catalogue shows.

**Not verified:** anything in Foundry; the pipeline, which does not exist; the build and the bundle weights in the result; `npm run check` as a whole; balance. I did not repeat the lead's comparison with the legacy
engine beyond running its tests. The pt-BR texts were not read by a player.

### Fixes after the gate

- **F1.** "combatente em questão", and "unit in question" in English: "at hand" does not say whose turn it is, but could be read as "near", which means something in a game of zones.
- **F2.** `completeBlocks` puts the default into a field that does not matter, so no reader sees what was left behind: it now holds for `keep`, `strength` and any field with `when` that comes later.
  "Lose −1 wounds" is a full wound, whatever `keep` was stored. The special case in `target-need.mjs` is gone.
- **F3.** Wounds above the maximum stay when more are gained, by any of "gain", "set" and "lose" with a negative amount; "lose" and "set" still lower them. At the maximum nothing goes up, so it is not a wound: threat and
  conditions stay, as before. In the README.
- **F4.** Damaged `faces`, whole or in part, are asked for again. `units`, `strengths` and `rolls` of null are missing ones; a strength that is no number is unknown.
- **F5.** "add Shielded (strength: strength of Shielded on the target)", "the units on the user's side (only those with Marked)", and "the target's wounds: gain 1 (a wound clears threat and conditions)". The last stands wherever a block can cause wounds, and
  the choices of `keep` say in full what a wound does, so the editor shows it too. "Lose" does not say it: only an amount below 0 could cause one.
- The condition is `unguarded` in the mocked test and in this file.

Checked again: lint, format check, boundaries, i18n (236 keys × 2) clean; `npm run test` 21 files, 1332 passed, 831 of them in `tests/scripting`. The interpreter of `bf92b09` against this one: 22,400 different scripts of the old format, 75,000 runs, equal
but for the one number of a maneuver, and 148,866 sentences in both languages equal. The legacy engine on the shipped cards, 768 states: equal. 23,324 different scripts of the new format, some units above their maximum: no
exception. 11,365 without targets: none of the 5,725 refused up front got through. 13 mutations of the fixes: all fail tests. Not gated again; nothing ran in Foundry.

## Acceptance by the orchestrator

2026-12-22: first half accepted. Diff and fixes read; the gate passed and F1 to F5 are fixed. Nothing here has run in Foundry, and no pipeline calls it yet.
The second half is planned from its list. Answered by the owner the same day: a wound always empties the counter and also takes all strike dice (Q37); bonus and edge dice do not count when hampering (Q38).
