# WP-023 · Apply the owner's rule decisions, round 3

|                 |                                                         |
| --------------- | ------------------------------------------------------- |
| **Lead**        | lead-engine                                             |
| **State**       | done, waiting for the gate                              |
| **Base commit** | `88610bb`                                               |
| **Branch**      | shared working tree on `main`; the orchestrator commits |
| **Depends on**  | WP-012 (done) · **Blocks** WP-014                       |

## Goal

The rules, the stored data and the shipped cards follow the owner's decisions Q2, Q5, Q11, Q25, Q37 and Q38, so that the pipeline (WP-014) and the second half of the script blocks (WP-024) are built on final rules.

## Read first

- `docs/rules-spec.md` §1, §3 to §6, §8 and rows Q2, Q3, Q5, Q11, Q25, Q37, Q38 of §10.
- `src/rules/{maneuver,strike,targets}.mjs`, `src/data/{actor-models,item-models,migrations}.mjs`, `tools/packs.mjs`.

## Scope

**In** — `src/rules`, `src/data`, their tests, `packs-src`, the pack tool, the texts these need, `docs/rules-spec.md`, this file.

1. Q2: dazed and the defensive style may void any successful maneuver die, bonus dice included.
2. Q25: a strike that does not hit causes at least 1 threat while an unvoided success on a natural die remains.
3. Q11: `range` is `short` or `long`; old numbers migrate, also as text or empty; shipped cards updated.
4. Q5: a goal is one-time (default) or repeatable. A completed goal is refused as a target and its countdown stands still.
5. The cards in `packs-src` carry nothing of the world they were made in, and `packs:extract` leaves it out.
6. Q37, added during the work: a wound also takes all strike dice, the counter, edge and guard dice. One pure place for what a wound does to the pools.
7. Q38, added during the work: bonus dice do not count when hampering. Confirmed, pinned.
8. Q39, added during the work: _Ramming_ becomes 2d, limit 3, 1 threat on the rammer.
9. After the gate: the order of an action decided anew (F1, F2), and the pack tool (F3 to F5).

**Out** — `src/scripting` (its part of Q37 is listed below), `src/net`, `src/documents`, applying any of this in a fight (WP-014, 016), Foundry, `dist/` and the build (used by WP-026 at the time).

## Acceptance

- [x] Lint, format check, layer boundaries, i18n and the unit tests pass.
- [x] A test for each decision that names its question; the legacy pins are gone.
- [x] Old numeric ranges migrate: numbers, text and empty.
- [x] rules-spec no longer marks Q2, Q5, Q11, Q25 as pending; Q37 and Q38 are in it.
- [x] Nothing changes but what the decisions say (comparison with the code before).
- [x] Saved scripts keep their meaning.

## Decisions and context

- Owner, 2026-12-22, on a wound: "Levar um crítico faz a entidade perder completamente o momentum. Ele também deve perder os strike dice que tiver." "Crítico" is the owner's word for a wound. For every type of unit, by a strike or by a card. Charge and focus stay.
- Edge and guard dice after a wound: 0 as well. The owner asked to implement Fable's recommendation (2026-12-22, after the first report). The strike that wounds uses up the victim's guard dice first; what a card gives after the wound in the same action stays.
- The gate found counterexamples to the first order for WP-014 (F1, F2). The orchestrator decided another, below; payment for every action is at the roll (Q9).
- Owner, on _Ramming_: "É imperativo que as ações básicas não tenham custo e sejam balanceadas." Whether that covers the three basic cards that have a cost is being asked.
- New goals are one-time: the orchestrator's default, told to the owner.

---

## Plan

Done by the lead, without workers: small changes in files that depend on each other.

1. Replace the legacy pins with tests of the decisions, then change `maneuver.mjs` and `strike.mjs`.
2. `goals.mjs`: what an achievement and the end of a round do to a goal. `targets.mjs`: refuse completed goals.
3. Goal fields, range choice, migration, cards, texts, extract tool.
4. `wounds.mjs`: what a wound does to the pools, used for strikes and later for scripts.
5. rules-spec. Then scratch checks: compare with the old code, load the models in the real Foundry `common`, mutate.

## Result

### Changed

- **`src/rules/maneuver.mjs`** (Q2): dazed, then defensive, each void the first eligible die in roll order that is not voided yet, of any source.
- **`src/rules/strike.mjs`** (Q25): the cap on threat is never below 1. `progressAfterAchievement` and `threatAfterStrike` are gone; nothing but tests used them.
- **`src/rules/goals.mjs`**, new: `goalAfterAchievement(goal, outcome)` returns the fields to write; `loomingAfterRound(goal)` the countdown.
- **`src/rules/wounds.mjs`**, new (Q37): `poolsAfterWound(pools)` for any wound and `poolsAfterStrike(pools, outcome)` for the target of a strike. Threat, strike dice, `counter`, `edgeDice` and `guardDice` go to 0; charge, focus and rerolls stay. The last three are always in the answer; until their fields exist (WP-024) the caller leaves them out.
- **`src/rules/targets.mjs`**: reason `completed`; `validateStyleTargets(targets, style)`; `hasCompletedGoal(targets)` for actions without a check of their own. A goal given without a `completed` of true or false is an error, so that nobody forgets it silently.
- **`src/data`**: goal fields `repeatable`, `completed`, `completions`; strike `range` with the choices `short` and `long`; its migration.
- **`packs-src`**: the two strikes say `"range": "short"`. _Ramming_: 2d, limit 3, "Add 1 threat to self" (Q39); cost 0 and the rest as they were. A test pins that basic maneuvers, strikes, achievements and powers cost 0.
- **`tools/packs.mjs`**, `packs:extract`:
  - _World data_ (F3, F4): in every contained document, a token's `delta` included, it resets ownership, clears four fields of `_stats`, and drops the author, the fight an effect began in, an effect's `origin` unless it is relative or in our own packs, and all flags but the system's own. It prints whose flags it left out. A file that differs only by an old `lastModifiedBy` is written again.
  - It _refuses_, before writing anything, when a card has a picture in a world's folder or a link into a world's compendium, and names the card: only a person can say what belongs there.
  - _Files_ (F5): the id goes into the name when two cards share it or the name gives nothing to write. The old file of a renamed card is removed, known by the id inside. A file whose card is no longer in the pack stays, with a warning; a new card of the same name gets its id into the name. Only `.json` files directly in `packs-src/<pack>` are ever removed.
- **`lang`**: `ANIMAPRIME.Range.short`, `.long` and `ANIMAPRIME.Target.completed`, in both languages.

**What an existing goal becomes:** open, one-time, never completed, with its progress and countdown as they were. The old system did not store that a goal had been completed, so a goal finished in an old world must be marked by the GM.

**What an existing range becomes:** 0, empty and words ("melee", also "Long") are short; 1 or more is long. WP-053 reports ranges that held words.

### Order for WP-014 (Q9, Q37)

The order is in rules-spec §4: charge, `before`, choice and payment of the dice, roll with everything fixed, results, `after`. It replaces the first one, which failed the gate. `requirements` and the gates (turn, boost, charge) come ahead of it.

**Checked** by a scratch simulation with the real rules and the real script interpreter (a wound by a script imitated with `poolsAfterWound`). All of the gate's cases come out right: the payment with a wound while pending (2 left either way), a bonus from the user's own strike dice, weakened lost while pending, S8 with 0 strike dice, wounds by the own card before and after the roll, a strike at itself with and without a hit, a weakened owner that strikes itself and another in either order, a target wounded by `before` or while pending, gains after the hit, `Infinity` wounds.

**Three things still come out wrong or are not settled:**

1. **Supported ending on commit (step 5) is wrong.** Rolled with supported, wounded while pending, supported again: the commit takes the _new_ one. And with two pending rolls it adds a die to both. If it ends **when the roll is made**, like the dice, both cases are right. §3 already says that the roll consumes it. Recommended; step 5 stands as decided until the orchestrator changes it.
2. **Guard dice** (WP-024) need the same: used up when the roll is made. At the commit, dice gained while it was pending would be lost, and two pending strikes would both be weakened by the same ones.
3. **A goal completed while another roll on it is pending** gets progress, or is completed a second time. WP-014 must ask `hasCompletedGoal` again at the commit; what then becomes of the roll (nothing, or a refund) is not decided.

**For WP-014 to design:**

- **The secret defense.** Resolving a commit needs the defense of the roll, and players can read every message. §4 says that it is not stored there. Either keep it where players cannot read it, or fix the outcome instead. Nothing is chosen here. The total needed and an outcome for other faces would give it away just as well.
- **Dice in a `before`.** The GM's client has to roll them before the player chooses, while the dialog is still to come. They must not be rolled anew when the player cancels and tries again.
- **When steps 1 and 2 are written.** If at once, cancelling the dialog has to undo them. If with the roll, the pools may have changed since the dialog opened, and the choice must be checked again.
- **A pending roll that is never committed** has been paid. Refund on cancel: WP-014 and WP-019.
- **Two copies of one being:** owner and target must be the same running pools (the id of WP-025). The striker loses nothing for wounding somebody else.
- **`Infinity`** does not survive JSON: a stored outcome of `wounds` turns into null. Store it stopped at the maximum, or work it out again.

### What must change in `src/scripting` (second half of WP-024)

1. `interpret.mjs`, `changePool`, where wounds go up: take the result from `poolsAfterWound`. Strike dice, counter, edge and guard dice go to 0 with each of the four choices of today; threat unless `keep` is `threat` or `both`; conditions as now. The numbers there are named by pool id (`strike`, `counter`, `edge`, `guard`, `threat`), not by field.
2. A pool the unit does not have must stay unknown, not become 0, so that no change to a missing field is returned.
3. `registry.mjs`: the four ids of `keep` stay and keep only what they name, so none of them saves strike dice, counter, edge or guard dice. Add **a fifth, `everything`**, for a wound that takes nothing else at all: threat, conditions and all those pools stay. `nothing` stays the default. Correct the comment.
4. `lang`, both languages: `Script.Keep.nothing`, `.threat`, `.conditions` and `.both` say in full what a wound does, so they must tell that strike dice, counter, edge and guard dice are lost. `both` must not read like the new `everything`. Add the text of `everything`.
5. `README.md`, "Wounds stop at the unit's maximum…": threat, strike dice, counter, edge and guard dice, conditions; the five choices; Q37 beside Q3.
6. Tests that change: `interpret.test.mjs` ("wounds"), `effects.test.mjs` (F5 Blood Price: a user with strike dice loses them), `summarize.test.mjs` (the sentences). To add: strike dice gained before the wound are lost, gained after it stay; at the maximum there is no wound and they stay; each of the five choices against every pool; `registry.test.mjs` pins the ids.
7. Saved scripts stay valid, but one that wounds now also takes strike dice, with `keep: "both"` too. That is the owner's rule, not a change of format.
8. Edge dice are neither rolled nor spent when hampering, and a script's `dice` do nothing there (Q38, items 10 and 12 of its list).

Nothing else there depends on this package: it reads `progressDice`, `loomingTurns`, `difficulty` and the numbers of a roll, all unchanged.

### For the other packages

- **WP-014:** `validateStyleTargets` instead of reading `STYLE_TARGETS`; `hasCompletedGoal` for powers, boosts, reactions and extras; `goalAfterAchievement`. A script can still add progress to a goal in the action that completed it; harmless, but decide it with WP-022.
- **WP-014 or WP-016, `src/documents/units.mjs`:** `makeUnit` should give a goal its `completed`: `...(actor.type === "goal" && { completed: actor.system.completed })`.
- **WP-016:** `loomingAfterRound`, for each goal once.
- **WP-022:** the script of _Ramming_ gives its user **1** threat after the roll, not 2. The script fields of the card are empty.
- **WP-053:** copies of _Ramming_ that actors in a world already have keep the old numbers (2d+1, limit 4, 2 threat): actors hold copies, and no migration touches them. Tell the GM, or offer to replace them; a copy the GM changed on purpose looks the same.
- **WP-034:** fields `repeatable`, `completed` (switching it off reopens the goal) and `completions`. Completing resets progress to 0, as before, so the sheet shows "completed" and not 0 %. A goal left completed stays so when it is made repeatable.
- **WP-035:** `range` is a choice field; `formGroup` with `localize: true` has the texts.

### Proposed for files outside the scope

- `work/ROADMAP.md`, WP-023, the line on private data: "The cards were clean since WP-012; `packs:extract` now leaves it out." WP-014: add "a wound also takes strike dice, counter, edge and guard dice (Q37); order in the WP-023 result".
- `work/ROADMAP.md`, WP-053 or the first public release: the founding commit still contains the private data in its history. Publish from a clean history, or rewrite it, before the repository becomes public.
- `docs/card-effects.md` E4 _Blood Price_ and question 1 of its last table, `docs/gm-guide-abilities.md`, `docs/recommended-cost.md`: a card's wound also takes the strike dice.
- `docs/recommended-cost.md` 2.1, the table of shipped cards and question 4, `docs/card-effects.md` A2: _Ramming_ is now 2d, limit 3, 1 threat.
- `docs/architecture.md` §2: the diagram has the player choose before the GM's client is asked; now charge and `before` come first. "Nothing was applied yet, so there is nothing to restore" becomes "no result was applied yet; what the roll cost stays paid". Step 9: "resolves from what the message keeps, never from current numbers".

### Points for the owner

1. **A hit on a unit that is already at its maximum wounds:** by the rules a hit is a wound and takes the pools; a script says that at the maximum nothing goes up, so there is no wound. The two differ only for a fallen unit. Proposed: leave it.
2. **Wounds the GM enters by hand on a sheet** take nothing by themselves: the decision speaks of strikes and cards. Proposed: leave it.
3. **Completing a one-time goal is not counted** in `completions`; a repeatable looming goal keeps counting down after a completion. Both follow the text of §5 and the old behaviour.

### Verified

- `npm run lint`, `format:check`, `check:boundaries`, `check:i18n` (243 keys × 2): clean. `npx vitest run`: 25 files, 1428 tests pass, on a tree that also holds the unfinished work of WP-026.
- Against the code of `88610bb`, scratch, before Q37: 321,360 strikes, of which 3,621 differ, all from 0 to 1 threat, below the target's scale, without a hit and with an unvoided natural success. 6,750 achievements identical. 18,720 maneuvers, 888 differ; all of them equal a second implementation written from the text of §3. By the lead, so not an independent reading.
- Models in the real `common` of 14.371, in Node: ranges 0, 1, 3, "0", "1", empty, null, "melee", "far", "long" and none load as described; partial updates too; an object is refused. An old goal loads as described. The 13 cards load unchanged.
- Extract tool, by tests that compile and extract in a temporary folder: invented private values are gone from a card, its effect, and a scene's token with its `delta` and an item in it; same names, names without Latin letters, renamed and swapped cards, cards gone from the pack, a file that cannot be read, files beside the pack's own. The 13 shipped cards come back byte for byte.
- The order of an action: 20 cases in a scratch simulation, 17 right. Wrong: supported ending on commit (2 cases) and the goal completed meanwhile. Guard dice were run only as used up at the roll, which is right; at the commit is reasoned, not run.
- `packs-src`: no card holds a world name, a user id or an ownership entry besides the default. They were clean before this package.
- 62 mutations in scratch copies, 13 of them in `wounds.mjs`, 24 in the new extract tool: all caught. The unchanged copies pass.

### Not verified

- Nothing ran in Foundry: no goal, card or sheet was opened with the new fields. No build and no `npm run check`, as agreed.
- `packs:extract` on the real `dist/packs`, and on a pack that Foundry itself has edited; it was run only in a temporary folder.
- The order of an action beyond the simulation: the pipeline does not exist. The simulation is mine, as is the text it checks.
- Nothing calls `wounds.mjs`, `goals.mjs` or the new target checks yet. That a wound in a fight takes the strike dice is for WP-014 to show.
- The pt-BR texts were not read by a player.

**Docs updated:** rules-spec §1 (what a wound takes), §3, §4 (cap, outcome, order), §5, §6, §8, §9 and rows Q2, Q5, Q9, Q11, Q25, Q37, Q38, Q39.

## Gate

**Verdict:** **pass with follow-ups** (lead-quality, 2026-12-22, uncommitted tree on `88610bb`, with the edge and guard dice of 16:16). The rules, data, texts and spec do what the owner decided and nothing else. I found no defect in `src/`. **The order for WP-014 has counterexamples (F1, F2) and is not ready to build on**; it is a proposal on paper, so it does not hold back this package. F3 to F5 are the pack tool.

**Checks run**

| Check | Result |
| --- | --- |
| `npm run lint` · `format:check` · `check:boundaries` · `check:i18n` | clean, 243 keys × 2 |
| `npx vitest run` | 25 files, 1403 passed, on the shared tree (with WP-026's files) |
| Second implementation of mine from the text of the spec, 3 seeds | 900,000 strikes with what they do to the pools, 600,000 maneuvers, 450,000 achievements with their goal, 180,000 target lists: all equal. The pools with edge and guard dice in the last seed |
| New against `88610bb`, same inputs | Strikes: every difference is 0 → 1 threat, lower scale, no hit, an unvoided natural success. Maneuvers: only where dazed or defensive voids a bonus die. Achievements: none. Targets: only completed goals |
| Range and goals in the real `common` of 14.371, in Node | 33 range values, each loaded, loaded twice and as three partial updates; 7 old goals, 5 updates: as described. Unreadable text and damaged values load as short; an update with a boolean, object or list is refused; an update of another field leaves the range |
| Mutations of mine | all 31 caught |
| Compile, then extract, in temporary folders | the 13 cards come back equal (package test); invented private values: F3, F4 |
| Private values taken from the git history, searched in the tree | none left. See F6 |

**Findings**

- **F1, order for WP-014: a pending roll whose owner is wounded meanwhile comes out wrong.** Run with the real functions:
  - _Payment._ 5 strike dice, 3 on the roll. Committed at once, then wounded, then +2: ends with 2. Rolled, pending, wounded, +2, then committed: ends with 0. The package names this and accepts it, but it breaks the reason given for the order ("must not take the dice spent on the roll out of the new ones"). Guard dice gained since then would be used up in the same way.
  - _The roll no longer fits._ A `before` that adds "bonus dice equal to the user's strike dice" gave 5 at the roll and 2 when recomputed at the commit: `Expected 7 faces for this pool, got 10`, and the action cannot be committed.
  - _The result changes._ A weakened owner's strike was shown as no hit. The wound removed weakened, and the recomputed strike hits.
  - _Needed:_ the message keeps what the roll was made of (kinds of dice, faces, modifier, scale, conditions that counted, the results of `before`). The commit resolves from that and applies the changes to the current pools. If the owner was wounded since the roll, the strike and edge dice on it are gone already and are not charged again. The same holds for a target whose pools or conditions changed.
- **F2, order for WP-014: strike dice given by `before` can no longer be used in that roll.** In the old system `before` ran ahead of the options dialog (`attack-roll.js:88-107`). Pattern S8 of the owner's world (WP-003, one achievement card, "self strike dice + 1") let a unit with 0 strike dice roll 1; when choosing and paying come first it rolls 0 and keeps the die. Either accept it and convert that card to "add bonus dice: 1" (WP-022, but a bonus die earns no progress), or run `before` ahead of the choice. For the orchestrator to decide.
- **To write into the order**, no counterexample: the pool, the defense, the threat dice and the conditions of the roll are those left by `before`, so a wound by `before` also takes the target's threat dice and _shielded_ out of this strike, and the owner's _empowered_. The surcharge of _hexed_ is read when paying. _Supported_ ends in step 3. All targets must be rolled before any result is applied: a weakened owner that strikes itself and somebody else loses _weakened_ by its own wound, and if the results are applied one by one, the second strike hits or not depending on the order of the targets.
- **Came out right in a small simulation with the real rules:** wounded by the own card before and after the roll, dice gained before and after that wound, a strike at itself with and without a hit, a target wounded by `before`, and a condition and dice given to the target after the hit. The wound by a script was imitated with `poolsAfterWound`, as `src/scripting` does not use it yet.
- **F3, `packs:extract` does not go into a single contained document** (`forgetWorld` follows lists only). A scene token's `delta` keeps `ownership` and all four `_stats` fields. No pack holds scenes today. Items inside actors and effects inside those items are cleaned.
- **F4, `packs:extract` leaves other fields that can name a world:** `flags.core.sourceId`, flags of modules, and `origin` of an effect. `packs.test.mjs` refuses flags on the card itself, but not `flags` or `origin` of a contained effect. Also: when a file is there already and only volatile fields differ, the old file stays, its `lastModifiedBy` included.
- **F5, `packs:extract` loses a card when two have the same name** (older than this package). Two cards "Movement" give one file; a name without Latin letters gives `.json`. A renamed card leaves its old file behind, with the same id. The file name needs the id when it is empty or taken.
- **F6, private values in the history.** None in the files of today. Every commit from `728e50d` to `d286cd9` holds them in `packs-src`: `_stats.lastModifiedBy`, `_stats.compendiumSource`, `_stats.exportSource.worldId` and a key of `ownership`. `9916ef7` removed them. They are on `origin/main`, which is private. Clean the history before the repository becomes public, as the package says.

**The lead's points for the owner:** I agree with all three proposals. For WP-014, add that `wounds` can be `Infinity` against a defense of 0, so health needs a limit at its maximum there, as scripts have.

**Not verified:** anything in Foundry; the build and `npm run check` as a whole; `packs:extract` on the real `dist/packs`; the pipeline, which does not exist: F1 and F2 come from the order as written. The pt-BR texts ("Curto", "Longo", "Este objetivo já foi concluído. O Mestre pode reabri-lo.") are correct to me, but no player read them.

## Acceptance by the orchestrator

2026-12-22: accepted. Diffs read; the gate passed and F1 to F5 are answered. The three points left in the order are decided, in rules-spec §4: supported and guard dice end when the roll is made; a goal completed meanwhile takes nothing from a pending roll, without a refund. The founding commits still hold private values in the history: to be settled before the repository is ever made public. Whether the owner's principle on basic actions covers the three basic cards with a cost is with the owner. Nothing here has run in Foundry.
