# WP-028 · Recommended cost

|                 |                                                               |
| --------------- | ------------------------------------------------------------- |
| **Lead**        | lead-engine                                                   |
| **State**       | done; nothing shows it yet (WP-035, 042)                      |
| **Base commit** | `b49653b`                                                     |
| **Branch**      | shared working tree on `main`; the orchestrator commits       |
| **Depends on**  | WP-024 (done) · **Blocks** the cost part of WP-035 and WP-042 |

## Goal

Beside a card's cost the GM sees a recommended cost and the list of lines behind it. The owner asked for it and approved the design. This package builds the calculation and the data it needs; WP-035 and WP-042 show it.

## Read first

- `docs/recommended-cost.md`, whole: it is the specification
- `docs/card-effects.md` for the example cards · `docs/gm-guide-abilities.md` for what the GM is told
- `src/scripting/README.md`, `registry.mjs`, `summarize.mjs`, `target-need.mjs` · `docs/architecture.md` §6

## Scope

**In**

1. A pure function: a card (type, fields, script), the GM's additions and corrections, and the owner's category in; the recommended cost, the number before the category discount, the lines and the advice lines out.
2. The reading of scripts (section 3), limitations, targets, enhancements, the catalogue of section 2.8, categories (section 4).
3. The shape in which the GM's additions and corrections are stored, and the category of an adversity.
4. Texts for every line and advice, in both languages, under keys of their own.

**Out:** any sheet or editor (WP-035, 042); writing the cost field; WP-053.

**Files:** new files in `src/scripting/` (for example `cost/`), its README, `tests/scripting/` (new files), own keys in `lang/`. **Not yet** `src/data/item-models.mjs` and `actor-models.mjs`: WP-014 is working in `src/data`. Hand in the fields as a proposal; they are added when WP-014 is in.

## Acceptance

- [ ] `npm run check` passes (all its parts do except the build, which was not run)
- [x] Tests: the thirteen shipped cards come out as in section 5.1, and the example cards of section 5.2 as in its table
- [x] Any valid script gives a finite whole number of 0 or more, without an exception, damaged ones included (property test)
- [x] Every block of the registry is either priced or named as "not read"; a new block without either fails a test
- [x] The prices are in one table that the owner can have changed without touching the logic
- [ ] The entry does not grow: this code is loaded with the scripting file, and its size is reported (reported; it does not fit the scripting file's budget, see Result)

## Decisions and context

- **Advice only** (owner): nothing is refused, changed or marked wrong. Never call a card "wrong" or "unbalanced" in a text.
- **Only the GM sees it.** Power scale is no input (Q36).
- Owner, 2026-12-22: the flat category discount −1 / −2 / −3, taken last, both numbers shown; reactions priced as powers without the free points; the 3 free points of a power; basic actions that take the turn are the zero.
- If the document contradicts itself or leaves a case open, take the reading that matches the tables of section 5, write it down, and tell the orchestrator. The numbers themselves are the owner's.
- Where the shipped cards have their effect only as text, test them with the script they should have (as `effects.test.mjs` does for _Attack Support_), and say so.

---

## Plan

By the lead alone: five small files that share one shape of line, so a briefing would cost more than the work.

1. `src/scripting/cost/prices.mjs`: every number of the document and nothing else. Changing one touches no logic.
2. `read.mjs`: a script to raw items (who, what, how much, under which tests), with the typical values of section 3. One table for each kind of node, keyed by type, so that a test can compare it with the registry.
3. `price.mjs`: which side an item lands on, and what it is worth. Netting, ceilings, "only one of the two happens".
4. `recommend.mjs`: steps 1 to 7 of section 1, the GM's additions and corrections, the category, the advice.
5. `describe.mjs`: lines and advice as text, with the existing texts of the script blocks where they fit.
6. Tests: the thirteen shipped cards, the example cards, all effects of section 2.8 that scripts can express, coverage of the registry, a property test with damaged data.
7. Outside the repository: size in memory, mutations with a control run.

Stored corrections name a line by what it says (`target.threat`), not by its place in the script, so that moving a block does not move a correction to another line.

## Result

Built, to be gated. Nothing of it has run in Foundry, and nothing shows it yet (WP-035, WP-042).

**What there is.** `recommendCost({ type, system, script, costing }, { category, turns })` returns the recommended cost, the cost before the category discount, the lines and the advice. `describeCost()` turns that into text. Every number is in `src/scripting/cost/prices.mjs`. How to use it, how a line is named, and all readings of open cases: `src/scripting/README.md`, "The recommended cost".

**Against the document.**

- 5.1: all 13 shipped cards come out at their printed cost. _Attack Support_, _Defensive Maneuvers_, _Ramming_ and _Supercharge Engine_ have their effect only as text and were tested with the script they should have.
- 5.2: all match; _Turn the Tables_ and _Unleash_ need the GM's corrections.
- Example and catalogue cards together: 108, all as in the corrected document (seen uncommitted in the working tree on 2026-12-22). Against its first, approved version four figures of section 2.8 differ. The correction takes over the code's figures, and a test pins the points of each:

  | Card | First version | Code | Why |
  | --- | --- | --- | --- |
  | B3 _Fuel Leak_ | 1 | 2 (1.58) | 2 charge × 1.4 as a rider × 0.75 × 0.75 |
  | C2 _Critical Mass_ | 1 | 0 (0) | doomed 4 × 0.7 × 0.7 for a pair of conditions, less 2 for the two that go |
  | C3 _Return to Sender_ | 3 | 6 (6.15) | three conditions at 2 × 0.7, and the cleanse 3 × 0.65 |
  | C7 _Withering_ | 3 | 1 (1) | one strike die for each firing |

- 23 of the 108 use the GM's word (corrections, ticks, additions). Without it 21 come out differently, some by far: _Devour_ 13 instead of 1, _Detonate_ 6 instead of 1, _Unleash_ 14 instead of 8, _Turn the Tables_ 0 instead of 4.

**Checks.** On the shared tree: lint, format, boundaries, i18n (432 keys × 2) and 1885 tests pass, 165 of them for this package (before the gate; see "After the gate"). No build was run (`dist/` was in use). Property tests cover random valid scripts, damaged cards and junk in every field. A test compares the readers with the registry. Mutations with a green control: the last pass over all files (691) left 45 undetected, mostly boundaries that change nothing. Tests were added after it; only the last 211 mutations were run again (14 left, all but one of them in `recommend.mjs`).

**Size (minified; gzip in brackets).** Scripting without the converter 22.5 kB (8.1), with this code 48.3 kB (18.0). **That breaks the 30 kB budget of the scripting file.** Recommendation: a file of its own, loaded when the GM opens a card; the interpreter never needs it. The entry does not contain this code. It measured 59,981 B of its 60 kB on the shared tree, from other packages' unfinished work.

### Proposed fields (not in `src/data`)

Every action:

```
costing: {
  added:     [{ effect, amount, who: "self" | "target", as: "gain" | "drawback", everyTarget, often, note }],
  corrected: [{ line, amount, as, often }],     // null = leave as read
  ticked:    [id],                              // limitations only the GM can confirm
  moment:    "often" | "sometimes" | "rarely",  // default often
  targets:   number | null
}
```

Ids are plain strings without `choices`, because `src/data` may not import `src/scripting`; the calculation ignores unknown ones. All default to empty, so no migration is needed.

Adversity: `category`: `common` (default) | `subBoss` | `boss` | `majorBoss`. The turns per round come with WP-027.

Every client receives all world data, so the interface can hide `costing` and `category` from players, but they are not secret.

### Contradictions and gaps in `docs/recommended-cost.md`

As found in its first version. The correction in progress settles most; what is left for the owner is in its section 6.

1. _Fuel Leak_: the table says 1, the document's own prices give 1.58, rounded 2.
2. "All multiplies" (section 3) against the GM guide's _Ember Lash_, which counts two roll tests as one ×0.75. The rounded costs are the same.
3. _Critical Mass_: multiplying gives 0, the table says 1. It counts a single ×0.7.
4. Section 2.6 lists "4 threat" as sometimes (×0.75); _Wrath_ only fits the table with ×0.5.
5. No typical focus maximum is given. _Overclock_ = 2 needs 3; a new character has 2.
6. Requirements that only ask whether the card can do its work (_Grit Your Teeth_, _Turn the Tables_) would be limitations by the letter and miss the table. Read as none.
7. _Return to Sender_: the table says 3. Written as a script for three conditions it gives 6.15, rounded 6. _Withering_: the table says 3 a firing, one strike die gives 1.
8. A strike with one die against every target costs 0, although it is better than the Basic Attack.
9. Number of enemies when unknown: _Underdog_ needs 4, section 2.5 says 3. Used: 4 where a card counts them, 3 for the target factor.
10. An own condition spent by the card (_Unleash_) has no price. Read as neutral.
11. A power "for each target" without a target number is read as all targets.
12. The target factor stands on each line instead of as a step of its own as in section 1. The totals are equal.
13. The "endless" and "drawbacks" advice also appears on cards the document uses as good examples (_Tactical Assist_, _Take the Heat_), as its wording demands.

### For later packages

- WP-035, WP-042: load the calculation on demand and only for the GM; show the cost before and after the discount. The pt-BR texts have been read only by the lead.
- WP-035 (F4 of the gate): a number the system cannot know may come out as nothing or far off (_Turn the Tables_ 0, _Devour_ 13), and no advice says so. Show lines with `isTypical`, and those the GM can flip, clearly beside the cost. Write points and factors with `numberText`, so that Portuguese gets its comma.
- WP-027: pass `turns`. WP-022: a new script block needs a reader here, or a test fails.

## Gate

**Verdict (lead-quality, 2026-12-22): pass with follow-ups.** The calculation does what the document says. F1 and F2 are small and best fixed before the commit.

**Checked, with my own scripts**

- **My own cards.** 52 new cards, their points worked out by hand from the tables of the document before running the code: all types, targets, riders, ceilings, the free points of a power, enhancements, the 0.2 floor, Last Breath, dice, "otherwise". All 52 agree to the hundredth. The category table with one to three turns, and the stop at 1 for free cards, agree too.
- **Shipped and example cards.** 13 of 13; 100 of the lead's 101, with _Fuel Leak_ the exception. 21 use the GM's word and 19 come out differently without it, as reported.
- **Any input.** 12,000 random valid scripts in two runs, each also with every correction, tick and addition at once: always finite, whole, 0 or more, 14 ms at most. 12,000 damaged cards and junk in every field: F1 is the only exception. Adding a gain never lowered a cost and adding a drawback never raised one (5,464 cards).
- **Texts.** 66 keys, the same in both languages with the same fields; every line, factor and advice of those cards had a text in both. I read them all: none judges a card. The advice is worded as in section 1.
- **Code.** Pure; every number is in `prices.mjs`. Lint, format, boundaries, i18n and all 1885 tests pass on the shared tree.
- **Size (minified; gzip in brackets).** Scripting 22.7 kB (8.3), with this code 48.0 (17.7), so about 25 kB for the file of its own beside the scripting file. The entry does not contain it.

**Follow-ups**

| # | Where | What happens | What should happen |
| --- | --- | --- | --- |
| F1 | `recommend.mjs`, `discounted`, `ownNumbers`, advice `unused` | Two kinds of input still throw: `null` as the owner, and an object that cannot be made text (`{"toString": 1}`) as the roll or as the `line` of a correction. Fields of Foundry cannot hold the second, so only code that passes raw data meets it | No exception, as acceptance asks |
| F2 | `price.mjs`, `credit` | The order of independent blocks changes the cost. A power with 5 charge, doomed, 2 strike dice off the target, 1 threat for each target, 2 threat on the user, and 3 more on the user if marked: 8.3 (cost 8) or 8.75 (cost 9), depending on which threat block stands first. The ceiling is filled in the order of the script | The same cost in any order, for example drawbacks that always happen first |
| F3 | Result, tests | "100 of 101 match" leaves out three figures of section 2.8 that do not match and have no test: _Critical Mass_ (0, table 1), _Return to Sender_ (6, table 3), _Withering_ (1 a firing, table 3). The first two are under "Contradictions", the third nowhere | Say so, and pin the three in the tests like _Fuel Leak_ |
| F4 | For WP-035 | A number the system cannot know may come out as nothing: _Turn the Tables_ without the GM's word recommends 0, and _Devour_ 13 instead of 1. The line is marked `isTypical` or can be flipped, but no advice says so | The view shows such lines clearly beside the cost |
| F5 | `describe.mjs` | In Portuguese decimals keep the point: "× 0.2" | "× 0,2" |

**The 13 readings.** All are sound for building. By number:

| Reading | Judgement |
| --- | --- |
| 1, 2, 3, 7 | Sound: the document's own prices and "all multiplies" win over the table. _Return to Sender_ gives the table's order of size when only one condition is moved (2.38). Its author should correct the four entries |
| 4 | Sound in the code (× 0.75). The document contradicts itself, and _Wrath_ costs 4 read by itself, 3 in the table. For its author |
| 5 | **For the owner:** what focus maximum do characters usually have? With 3 _Overclock_ costs 2, with the 2 of a new character 1 |
| 6, 10, 11, 12 | Sound. 10 is needed for _Unleash_ to cost 5 with its use limit |
| 8 | **For the owner, the one that matters.** A 1-die strike at two, three or all targets is recommended at 0 and is plainly better than the _Basic Attack_. That is against his rule that a card which beats a basic action must cost something |
| 9 | Sound for now. **For the owner** together with 5: how many enemies does a usual fight have? |
| 13 | Sound: the wording of the document asks for it, and it is only advice |

Not among the 13, though a choice as well: a boost that names no type counts as four types (+1.2 points), and nine typical values are ours (defense 5, difficulty 8, counter 2 and so on). They are marked in `prices.mjs`; its author should see them.

**Not verified.** Foundry (nothing shows it yet), the build and the separate file, and whether the prices are good at a table. I did not repeat the lead's mutation runs.

## After the gate

- **F1** Nothing given throws: `null` or junk as the owner, and values that cannot be made text (such as `{ toString: 1 }`, a symbol) in every field, corrections and additions included. Tested.
- **F2** The surest drawbacks fill a ceiling first. The gate's example costs 8 (8.3) in both orders. Tested with 3,000 random scripts in three orders each.
- **F3** The four figures that differ are in the table above and pinned in the tests, with their points. _Ward_ and _Dilemma_ had no test either; both match.
- **F5** The decimal mark is a text, `ANIMAPRIME.Cost.decimalMark`. `numberText(value, format)` is exported for the numbers a view writes itself.
- **F4** Noted under "For later packages".
- **Size** of a file of its own, bundled in memory beside the entry and the interpreter: 25.8 kB (gzip 10.5). What it shares with them stays in shared files.
- **Checks** on the shared tree afterwards: lint, format, boundaries, i18n and all 1918 tests pass. Undoing F1, F2 or F5 in a copy fails tests. No build, no Foundry.
- **If the owner decides the open questions** of the document's section 6: 2 and 3 are one number each in `prices.mjs`; 1 (the basic die counts in the targets factor) is a small change in `ownNumbers` too. Decided the same day, see below.

## Acceptance by the orchestrator

2026-12-22: accepted. The gate passed; F1, F2, F3 and F5 are fixed, F4 is noted for WP-035, and the document was corrected to agree with itself. Its own file and budget line: architecture §6, added with the WP-014 follow-ups. Open for the owner: recommended-cost §6. Nothing shows it yet.

## The owner's three answers (2026-12-22)

He took all three recommendations of section 6. Calculation, tests, `recommended-cost.md` (2, 3, 5, 6 and the example of section 1), `card-effects.md` and both GM guides are in step.

1. The basic die of a strike counts for each target. 1d comes to 1, 1 and 2 at two, three and all targets. What a card gives up still counts once.
2. The typical focus maximum is 2.
3. The typical number of enemies stays 4.

Of the 108 example and catalogue cards, three changed their points and two their cost: _Unleash_ 8 to 9 (7.8 to 8.6), _Overclock_ 2 to 1 (2 to 0.5); _Unleash_ once per fight stays 5 (4.68 to 5.16). All 13 shipped cards come out as printed.
