# WP-011 · Turn-order state machine

|                 |                                                                         |
| --------------- | ----------------------------------------------------------------------- |
| **Lead**        | lead-engine                                                             |
| **State**       | done                                                                    |
| **Base commit** | `bf59eba`                                                               |
| **Branch**      | shared working tree on `main`; the orchestrator commits (see Decisions) |
| **Depends on**  | —                                                                       |

## Goal

The alternating-sides turn order exists as a pure state machine with explicit states, replacing the legacy encoding in initiative ranges. The Combat document (WP-016) will persist this state and the tracker (WP-036) will only render it.

## Read first

- `docs/rules-spec.md` §8; `docs/legacy-analysis.md` §4; `docs/architecture.md` §3.
- `reference/legacy-v11/src/AnimaPrimeCombat.js` and `src/sidebars/AnimaPrimeCombatTracker.js` (`performTakeTurn`, `performEndTurn`, `performCancelTurn`, `resetInitiative`, `handleDispositionChange`).
- `src/rules/maneuver.mjs` and its test: the conventions to follow.

## Scope

**In** — this package owns only `src/rules/turn-order.mjs`, `tests/rules/turn-order.test.mjs`, this file.

Pure transitions over a list of combatants as designed in architecture §3: `start`, `takeTurn`, `endTurn`, `cancelTurn`, `join`, `changeFaction`, `nextRound`. Each returns the new list plus effects (`startOfTurn`, `roundEnded`) and never mutates its input.

**Out** — `src/rules/index.mjs` and `docs/rules-spec.md` (the orchestrator integrates them; put the text you want there in the Result), pool resets, conditions, looming goals, any Foundry code.

## Acceptance

- [x] Lint, format check, layer boundaries and `npm run test` pass (commands under Decisions).
- [x] Tests for: alternation; a side continuing when the other has nobody left; allies last; defeated and hidden skipped; cancel restoring the prior state exactly; joining mid-round on the waiting and on the idle side; round end.
- [ ] A property-style test over many generated sequences, with a fixed seed and no new dependency: from any reachable state, every non-defeated visible unit acts exactly once per round.
- [x] Illegal transitions (wrong side, already acted, someone else acting, ally too early) have a defined, tested result.
- [x] Any place where the documents and the legacy code disagree is reported, with the legacy behaviour implemented. If a legacy quirk contradicts the property above, stop and report it; do not choose.

## Decisions and context

- The state must be serialisable per combatant: WP-016 stores it in `combatant.system`. If cancelling needs more than the fields in architecture §3, say so in the Result.
- WP-010 and WP-001 run at the same time in the same working tree. Edit only the files listed above; no commits, branch switches, stashes or resets.
- Do not run `npm run build`, `npm run check` or `npm run format`: they rebuild `dist/`, which a running Foundry is loading for WP-001, or rewrite files of other packages. Use `npm run lint`, `npm run check:boundaries`, `npm run test`, and `npx prettier --check` / `--write` on your own files. A failure in a file you do not own belongs to another package: mention it, leave it.

---

## Plan

_Numbering: questions A, B, C, D, E below are Q18, Q19, Q20, Q21, Q22 in rules-spec §10. The orchestrator applied the proposed spec and architecture text and exported the module as `turnOrder`._

Done by the lead alone: one module of about 200 lines where every line hinges on the legacy reading, so a brief would have cost more than the code.

1. Trace the legacy initiative arithmetic through every entry point (start, take, end, cancel, next round, join, disposition change, hidden and defeated toggles) and list where it disagrees with rules-spec §8.
2. Write `src/rules/turn-order.mjs`: explicit states, one result shape, a rejection code instead of a throw for a transition that is not allowed now.
3. Tests, in three parts: named cases from the acceptance list; a differential test that drives a transcription of the legacy arithmetic and the new module with the same seeded random operations; the once-per-round property.
4. Quirks that break the once-per-round property: keep the legacy behaviour, pin each with its own test, keep them out of the property test by an explicit rule, and raise them here.

## Result

**Changed:** `src/rules/turn-order.mjs` and `tests/rules/turn-order.test.mjs` (new), this file.

API. Every transition returns `{ combatants, effects, rejected }`, never mutates, never throws:

| Function | Effects | `rejected` codes |
| --- | --- | --- |
| `start(list)` | — | — |
| `takeTurn(list, id)` | `{ type: "startOfTurn", id }` | the `takeTurnBlocker` codes |
| `endTurn(list)` | `{ type: "roundEnded" }` when it closes the round (the next one is already open in the returned list) | `sideStillChoosing`, `noTurnToEnd` |
| `cancelTurn(list)` | — | `noTurnToCancel` |
| `join(list, newcomer)` | — | `alreadyInCombat` |
| `changeFaction(list, id, faction)` | — | `unknownCombatant` |
| `nextRound(list)` | `{ type: "roundEnded" }` | — |
| `takeTurnBlocker(list, id)` → code or `null` |  | `unknownCombatant`, `hidden`, `defeated`, `alreadyActed`, `turnInProgress`, `noSideChoosing`, `wrongSide`, `notOffered`, `allyTooEarly` |
| `actingId(list)` → id, or `null` while a side is choosing |  |  |

A rejected transition returns the very list it was given. State per combatant, all JSON values: `{ id, faction, isAlly, defeated, hidden, state: "idle"|"waiting"|"acted", actedOrder: number|null }`. This is the shape in architecture §3; cancelling needs no further field. `actedOrder` counts in steps of 10, because legacy slots a unit that changes side behind one that has acted (question C). If C is decided otherwise it can become 1, 2, 3.

**Verified** (each line names the command run or the observation made):

- `npm run lint`: no findings. `npm run check:boundaries`: "layer boundaries ok".
- `npx prettier --check` on the two files: both formatted. The repository-wide format check was not run.
- `npm run test`: 7 files, 188 tests passed, 49 of them in `turn-order.test.mjs` (the run includes WP-010's files as they were at that moment).
- Differential test, part of the 49: the legacy initiative arithmetic is transcribed in the test file and driven with the same random operations as the new module, 500 combats of 60 steps. State, order and acting unit were equal after every step. Skipped: `join` in the two cases under "Differences from legacy".
- Both generated tests also passed with 12 other seeds each (temporary edit, restored).
- 10 deliberate faults put into the module one at a time each made the test file fail (temporary edits, restored).

**Not verified:**

- Nothing was run in Foundry, v11 or v14. "Legacy behaviour" means the legacy source as read, plus Foundry v11's sort and `isDefeated`, which were taken to equal those in the installed v14 source; v11 itself was not available.
- The once-per-round property does **not** hold from every reachable state, because legacy breaks it (questions A–D). The property test avoids exactly those situations. That acceptance item stays open until the owner decides.

**Legacy quirks pinned / questions raised:**

`Combat` is `reference/legacy-v11/src/AnimaPrimeCombat.js`, `Tracker` is `src/sidebars/AnimaPrimeCombatTracker.js`, `hbs` is `templates/sidebars/combat-tracker/combat-tracker.hbs`. A–D break once per round and are implemented as legacy has them, each with a test marked `legacy behaviour, see WP-011 question …`.

- **A. The defeated are offered the turn when a round opens.** `Combat:27,36` make every friendly waiting, defeated or not. The defeated get no button (`hbs:113`), yet hold allies back (`Combat:158-166`, `hbs:150`) and block End Turn (`Tracker:273-276`). Sequence: the only character is defeated, an ally stands; the next round opens; the ally has no button, nobody can end the turn, and the GM's "next round" opens the same dead round. The same happens if the last unit that could go is defeated while its side is choosing, or if a unit is defeated during its own turn and that turn is cancelled (`Tracker:249` offers it again).
- **B. A fight without friendlies never starts.** Friendlies always open (`Combat:27`); with none, nobody is waiting and End Turn reads the side of a unit that does not exist (`Tracker:292-295`, TypeError).
- **C. Changing to a side that has finished costs the turn.** `Combat:118-119` place the unit just behind the last of its new side; if all of them have acted, that is in the "has acted" range. Sequence 1: character A acts; enemy X takes its turn; meanwhile enemy vehicle V, which has not acted, turns friendly. V counts as having acted and the round ends without it. Sequence 2: V turns friendly during A's own turn, A being the only friendly: V takes over A's turn, with no start-of-turn effects. In both, V disappears from the legacy tracker (`hbs:51`).
- **D. Hidden units keep their state** (`Combat:128-172` skip them everywhere). (1) X acts, is hidden, the round ends, X is revealed: it still counts as having acted and misses the new round. (2) Hiding the acting unit hands the turn back to whoever acted before it. (3) A unit hidden while it could go and revealed during someone's turn stops that turn until it goes. (4) Hiding the only friendly as the round opens leaves nobody able to act, as in B.

These do not break the property:

- **E. Cancelling does not undo start-of-turn effects.** `Tracker:191-230` apply doomed and roll poisoned, burning and bleeding on every Take Turn; `Tracker:234-266` give nothing back. Take, cancel, take again: a doomed unit gains 4 threat. The module emits `startOfTurn` each time, as legacy did; resuming an ended turn does not emit it.
- **F. Goals in the combat list.** A goal counts as a hostile unit (`AnimaPrimeCombatant.js:24-32`) but gets no button (`hbs:89,126,171`), so its side would wait for it for ever. The module expects a list without goals; WP-016 must leave them out.
- **G. Token disposition of characters, allies and adversities.** It does not change their side (`AnimaPrimeCombatant.js:24-32`), but legacy still re-slotted them (`Combat:111-126`, called from `AnimaPrime.js:103`), so a character could lose its go. The module cannot express this: WP-016 should call `changeFaction` only when the side really changes. Not pinned.

Documents against legacy code:

- rules-spec §8.2 (allies wait for friendlies "that can still act") and §8.5 (defeated units are skipped): not so when a round opens, see A. Also, a character revived after its side began choosing has to wait for the side's next go, and an ally may go before it (`Tracker:300-301`).
- rules-spec §8.4: true only outside C and D.
- legacy-analysis §4, "Cancel turn: undoes the last _Take Turn_": only during a turn. While a side is choosing, it resumes the turn that ended last (`Tracker:253-261`); repeated, it walks back to the opening of the round.
- legacy-analysis §4, "changing disposition … slotted into the right list": not when the new side has finished, see C.

Differences from legacy, on purpose:

- `join` while a side is choosing. Legacy crashed if the unit at the head of the choosing side had just been hidden or removed (`Combat:86-88`), leaving the newcomer for the side's next go, and picked one side if both were waiting. Here a newcomer may go at once whenever its side is choosing.
- Cancelling the first turn of a round leaves defeated friendlies idle instead of waiting, as legacy did (`Tracker:251`). This is the one case, besides C, where cancel does not restore the prior state exactly.
- Transitions legacy did not guard (its socket accepted any id, `Tracker:11-17`) are rejected by the rules its buttons showed. The order of the waiting lists on screen, which legacy reshuffled, is not kept.

For WP-016: store `state` and `actedOrder` (in `combat.system`, ADR-0008), write all changed combatants in one batch, disarm the boost on an accepted `cancelTurn`, and let the end/cancel queries carry the id the player saw acting and compare it with `actingId` (legacy ended whichever turn was current). In the installed v14 source, `Combat#setupTurns` (`client/documents/combat.mjs`) sets `turn` to 0 and adds 1 to `round` when `turn` falls past the end of the list, so removing a combatant can move the round counter by itself.

**Docs updated** (proposed text for rules-spec.md; nothing outside this package was edited):

Heading: `## 8. Turn structure ✅ turn-order.mjs and readouts ✅ readouts.mjs`. Replace items 1–5 by:

> 1. The friendly side opens each round. (B)
> 2. When a side's go begins, its units that have not acted this round and are not defeated may take the turn; one of them does. An **ally** may only once no other friendly is waiting. When a round opens, defeated friendlies count as waiting too. (A)
> 3. After a turn the other side goes if it has a unit left to act; otherwise the same side goes again.
> 4. When no unit is left to act, the round ends. Looming goals lose one turn; at 0 they expire.
> 5. Hidden combatants do not take part and keep the state they had when hidden. (D)
> 6. **Cancel** during a turn: the unit has not acted and its side chooses again. Cancel while a side is choosing: the turn that ended last resumes. The opening of a round cannot be taken back. Start-of-turn effects stay. (E)
> 7. A unit **joining** may go at once if its side is choosing, otherwise at its side's next go.
> 8. A unit **changing side** keeps "has acted"; otherwise it takes the state of its new side, and counts as having acted if nobody there is left to act. (C)

New rows for §10, to be numbered after the ones WP-010 added (letters as above). The recommendations are the lead's, not decisions:

| # | Question | Legacy behaviour | Recommendation |
| --- | --- | --- | --- |
| A | May an ally act when every character is down? And should a side with only fallen units be passed over? | Nobody can act; the fight locks | Yes to both |
| B | Who opens a round when there is no friendly able to act? | Nobody; the fight never starts | The hostile side |
| C | A vehicle changes side before acting, and its new side has already finished. Does it still act this round? | It loses its turn, or takes over the turn in progress | It still acts, on its new side |
| D | A unit is hidden and comes back in a later round. Does it act in that round? If it is hidden during its own turn, is the turn over? | It misses the round it returns in; the previous unit gets the turn back | It acts; its turn is over |
| E | Taking a turn, cancelling and taking it again applies doomed, poisoned, burning and bleeding twice. | As stated | Apply them once per round |

Architecture §3: the transitions are `join(newcomer)` and `changeFaction(id, faction)`, and each also returns `rejected`. The function names are general, so `export * as turnOrder from "./turn-order.mjs"` may suit `src/rules/index.mjs`. When the numbers are assigned, the marks in the test file ("see WP-011 question A") should follow.

## Gate

**Verdict:** **pass with follow-ups** (lead-quality, 2026-12-22, working tree on `1376e87`). The module does what the legacy does in every case that can be compared, and Q18–Q21 are real. No change to `src/rules/turn-order.mjs` is asked for now. F1 and F2 should be settled before the owner answers Q18–Q22 and WP-020 starts: the questions miss a lock-up, and the spec text would lead WP-020 to another result than the code. Once per round stays open, as agreed.

**Checks run**

| Check | Result |
| --- | --- |
| `npm run lint` · `npm run check:boundaries` | exit 0, no findings · "layer boundaries ok" |
| `npx vitest run tests/rules/turn-order.test.mjs` | 1 file, 49 tests, all pass |
| `npx prettier --check` | the module, its test and `index.mjs` clean. `rules-spec.md`, `architecture.md` and this file are reported; `format:check` does not cover Markdown: not a finding |
| The transcription, read against the source | arithmetic, sort, null initiative and order of updates agree with `AnimaPrimeCombat.js:85-126` and `AnimaPrimeCombatTracker.js:169-307` |
| Own oracle: the **unmodified** legacy Combat, Combatant and tracker classes in Node with stubbed Foundry globals, and the real `combat-tracker.hbs` rendered with Handlebars | 2 500 random combats, 126 765 operations: state, order and acting unit equal after each. 44 435 renders for a GM: the Take Turn, End and Cancel buttons shown are exactly the transitions the module allows (hidden units left out of the render, see F5) |
| Same, `join` | differs in 258 joins (247 where the legacy throws, 11 with both sides waiting), all in the two declared cases |
| Exhaustive search: every line-up of 1 to 3 units to 5 operations and of 4 units to 4, with take, end, cancel, next round, defeat, hide, change side, join, remove | 918 857 states, sorted into lock-ups, lost turns and turns that change hands. Shortest sequences replayed on the unmodified legacy: identical |
| Own mutations in a scratch copy | 48 made, 47 caught, 1 survived (F4) |

**Q18–Q21** are each confirmed on the unmodified legacy code. Two notes: the mid-round form of Q18 (a unit falls while its side is choosing) can be undone by Cancel then End Turn, the form at the opening of a round cannot; and the rules-spec rows are narrower than items A–D above (F1).

**Findings**

- **F1 · A lock-up and a returning turn that Q18–Q21 do not describe.** Legacy and module agree on all of these.
  1. _The first unit of a round is hidden or removed during its turn: the fight locks although others stand._ Friendlies a, b; hostile x. a takes the turn; a is hidden, or its combatant deleted. Nobody has a button, End Turn throws in the legacy (`AnimaPrimeCombatTracker.js:292-295`; module: `noTurnToEnd`), cancel does nothing. Only Next round frees it. Q21 says "the previous unit gets the turn back"; here there is none.
  2. _Removing a combatant is not covered at all_, though it is an everyday GM action. Besides 1: a acts and ends; x, the only hostile, is choosing; x is deleted. The turn is a's again (`actingId` = a) and a may act once more. The same happens if x is hidden, or changes side while friendly b has yet to act.
  3. A friendly who joins a fight without friendlies cannot act before the next round (part of Q19, not stated).
  4. In item D above but missing from Q21: a unit hidden while waiting and revealed during a turn stops that turn.
- **F2 · `docs/rules-spec.md` §8 differs from the code in two rules.**
  1. _§8.8, "counts as having acted if nobody there is left to act"._ The code also counts fallen units (`turn-order.mjs:209`, as `AnimaPrimeCombat.js:119`). Friendly a has acted, friendly d is down; x takes its turn; vehicle v turns friendly. Text: v has acted. Code and legacy: v is idle and gets its turn.
  2. _§8.8, "takes the state of its new side"._ Not if that side has a fallen unit that is not waiting. a and x have acted, d was down from the start of the side's go, b is waiting; v turns friendly: idle, not offered. A unit that _joins_ at that same moment is offered the turn.
  3. _§8.6, "its side chooses again"._ Cancel can offer both sides: a, x, b take turns; during b's turn friendly vehicle v turns hostile, whose units have all acted; cancel: b and v are both waiting.
- **F3 · The exclusions of the property test are wider than needed and conceal F1.1** (`turn-order.test.mjs:596-645`).
  1. "Nobody is hidden after having acted" (`:635`) is too broad. A scratch copy of the test that allows it, adds removals, and only drops units still hidden with "acted" when the round ends, passes with 1 500 combats.
  2. `isStuck` (`:642`) skips any dead end without checking which one it is; only `cancel` asserts a cause. With hiding and removal allowed, 247 + 273 steps skipped in my version of the walk were F1.1. It should assert that each is a known question.
  3. The walk has no `remove`, and the comment does not say so.
  4. The protected "hero" is wider than needed too: without it, "from any state, each eligible unit acts once" held in 208 227 states of my own version of the walk, which stops only when a round opens dead. The exclusion for changing to a side that has finished is needed.
- **F4 · Re-placing a unit on the side it is already on is documented (`turn-order.mjs:194-195`) but untested**: the surviving mutation drops `c !== unit` at `:208`. It matters because item G above omits vehicles: in the legacy, a hostile vehicle set to _neutral_ stays hostile, yet is placed anew and can take over x's turn. The advice to WP-016 (call it only on a real change of side) covers it.
- **F5 · Facts for the owner and for WP-016/WP-036.** With a hidden combatant in the fight, the legacy template throws for the GM (`AnimaPrimeCombatTracker.js:51` sets no faction, `Handlebars.js:78` calls `toUpperCase` on it), so Q21 has little table practice behind it. Goals lose their button by _name_ containing "goal" (`Handlebars.js:73-75`), not by type: a character called "Goalkeeper" gets none either. This rests on the turn data of Foundry v14, which has no faction; v11 was not available.
- **F6 · Stale text.** The Result says the state is stored in `combatant.system`; ADR-0008 and architecture §3 now say `combat.system`. `legacy-analysis.md` §4, which §8 refers to, still has the two inaccuracies the Result lists.

Architecture §3 matches the code.

**Follow-ups:** F1, F2 and F6 are text for the orchestrator: add removal and the first-turn lock-up to Q21, the revealed unit to Q21, and correct §8.6 and §8.8. F3 and F4 are test changes for lead-engine, best in WP-020, whose acceptance ("no reachable state leaves nobody able to act") needs `remove` and unrestricted hiding in the walk. WP-016 needs a defined outcome when a combatant is deleted.

**Not verified**

- Anything in Foundry, v11 or v14: the module has no caller. The oracle's stubs re-sort after each update, as the v14 source does.
- `npm run check`, the full test suite and the build: excluded by the package's limits; the orchestrator runs them.
- Line-ups of five or more units were tested at random only, not exhaustively.
- Two GMs connected, or simultaneous clicks: the legacy runs its hooks on every client. Not simulated.
- The lead's own claims of 12 further seeds and 10 deliberate faults were not repeated; own mutations were used.
- No separate code-reviewer was used; the gate was done by lead-quality alone.

## Acceptance by the orchestrator

2026-12-22. Accepted with one item open on purpose: "exactly once per round" moves to WP-020, because the legacy itself breaks it and the owner has not answered Q18–Q22 yet. F1, F2 and F6 fixed in rules-spec, legacy-analysis and the roadmap.
