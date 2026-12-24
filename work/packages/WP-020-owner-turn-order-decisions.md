# WP-020 · Apply the owner's turn-order decisions

|                 |                                                         |
| --------------- | ------------------------------------------------------- |
| **Lead**        | lead-engine                                             |
| **State**       | done                                                    |
| **Base commit** | `34d9b84`                                               |
| **Branch**      | shared working tree on `main`; the orchestrator commits |
| **Depends on**  | WP-011 (done)                                           |

## Goal

The turn order never locks a fight and never costs a unit its turn. The legacy behaviours that WP-011 pinned give way to the owner's decisions.

## Read first

- `docs/rules-spec.md` §8 and Q18–Q22, Q24. The Result and Gate of `work/packages/WP-011-turn-order.md`, above all F1–F4.
- `src/rules/turn-order.mjs` and its test.

## Scope

**In** — this package owns `src/rules/turn-order.mjs`, `tests/rules/turn-order.test.mjs`, `docs/rules-spec.md` §8 and rows Q18–Q22 of §10, this file.

Decided by the owner, 2026-12-22:

1. **Q18** Fallen units hold nobody back and are not offered the turn. An ally may act once no other friendly that _can still act_ is left (Q24 stands: allies and helping NPCs only after the human players). A side with only fallen units is passed over.
2. **Q19** With no friendly able to act, the hostile side opens the round.
3. **Q20** A unit that changes side before acting still acts this round, on its new side, even if that side had finished. It never takes over a turn in progress.
4. **Q21** A unit hidden after acting and revealed in a later round acts in it. Hiding or deleting the acting unit ends its turn, and the fight goes on. A unit revealed during someone's turn does not stop that turn.
5. **Q22** Doomed, poisoned, burning and bleeding apply once per round, however often the turn is taken and cancelled.

Also the test findings F3 and F4 of the WP-011 gate.

The owner also asked for every bug found to be fixed. If another lock-up, lost turn or double turn shows up, fix it when only one result makes sense, and list it. If two reasonable rules are possible, stop on that point and report it.

**Out** — `src/rules/index.mjs`, applying the effects (WP-016), any Foundry code.

## Acceptance

- [x] Lint, format check, layer boundaries and `npm run test` pass (commands under Decisions).
- [x] A named test for each decision; no test marked "legacy behaviour" remains for Q18–Q22.
- [x] The random walk takes, ends, cancels, joins, removes, defeats, revives, hides, reveals and changes side at any moment, without exclusions, and shows: in every reachable state where a unit can still act, some transition leads on; no unit acts twice in a round; every unit able to act gets its turn before the round ends; start-of-turn effects once per unit per round.
- [x] Ordinary rounds (nobody hidden, removed, fallen or changing side) are unchanged from `34d9b84`.
- [x] rules-spec §8 describes the code, and Q18–Q22 say "Implemented".

## Decisions and context

- The state is stored in `combat.system`, keyed by combatant id (ADR-0008). A new field is allowed if a decision needs it; say so.
- If deleting or hiding the acting unit needs a transition the caller must invoke, name it in the Result for WP-016.
- WP-013 is using Foundry and `dist/`; WP-012 is editing `src/data` and `tests/data`, in this same tree. No commits, branch switches, stashes or resets. Do not run `npm run build`, `npm run check` or `npm run format`; use `npm run lint`, `npm run check:boundaries`, `npm run test`, and `npx prettier` on your own files. `npx vitest` run directly fails from a lower-case `e:`; `npm run test -- <path>` works.

---

## Plan

Done by the lead alone; the work is one module whose rules hang together.

1. Every lock-up and lost turn of WP-011 has one cause: whose turn it is was worked out from per-unit marks (`waiting`, `acted`) that a hide, fall, removal or change of side leaves stale. So the module keeps a small record of the round (side, acting unit, who acted, whose start was announced) and works out everything else from the current facts. No caller exists yet, so the signatures can change.
2. Named tests per decision; the comparison with the legacy arithmetic kept for ordinary rounds and joins; the random walk rewritten without exclusions, with its own ledger.
3. One-off checks outside the repository: exhaustive search over small line-ups, comparison with `34d9b84`, mutations.
4. rules-spec §8 and Q18–Q22.

## Result

**Changed:** `src/rules/turn-order.mjs` (rewritten), `tests/rules/turn-order.test.mjs`, `docs/rules-spec.md` §8 and Q18–Q22, this file.

**The state and every signature changed.** The per-unit `state` and `actedOrder` are gone; so are `join` and `changeFaction`. There are two inputs:

- `turn`, stored whole in `combat.system`: `{ side, acting, acted: string[], started: string[] }`. `side` is "friendly" or "hostile", `acting` a combatant id or null, `acted` the ids that took a turn this round in order (the acting one included), `started` the ids whose start of turn was announced this round (Q22).
- `units`, read from the documents at every call and never stored: `{ id, faction, isAlly, defeated, hidden }[]`.

| Function | Returns |
| --- | --- |
| `start(units)`, `nextRound(units)`, `takeTurn(turn, units, id)`, `endTurn(turn, units)`, `cancelTurn(turn, units)`, `settle(turn, units)` | `{ turn, effects, rejected }` |
| `actingId(turn, units)` | id or null |
| `choosingSide(turn, units)` | side; null during a turn, or when nobody is left to act |
| `takeTurnBlocker(turn, units, id)` | code or null |

Effects are unchanged, except that `startOfTurn` comes once per unit and round. Codes gone: `notOffered`, `noSideChoosing`, `noTurnToEnd`, `alreadyInCombat`. ADR-0008 holds: ids only, in `combat.system`, one write per transition.

**For WP-016**

- Call `settle` after a combatant is hidden or deleted or changes side, and store `result.turn` if it is not the object passed in. If the call is missed nothing locks, but a unit hidden during its turn gets the turn back when revealed.
- Joining, defeat, revival and reveal need no call and no write.
- When `actingId` and `choosingSide` are both null, the round is over: show End Turn.
- Read the acting unit through `actingId`, never `turn.acting`: the latter may name a deleted combatant.
- Still valid from WP-011: goals stay out of the list, an accepted cancel disarms the boost, and end/cancel queries carry the id the player saw acting.

**Verified** (each line names the command run or the observation made):

- `npm run lint`: exit 0, no findings. `npm run check:boundaries`: "layer boundaries ok".
- `npx prettier --check` on the two code files: formatted.
- `npm run test`: 10 files, 375 tests passed (WP-012 and WP-013 files as they were then); 58 tests in `turn-order.test.mjs`.
- The random walk (400 fights, 60 steps) does every listed operation at any moment on any unit, also on the acting one, skips no situation, and leaves out `settle` after half of the GM's changes. From each state it also plays the round to its end: each unit able to act does so exactly once, nobody else does. Both generated tests passed with 10 other seeds too.
- Exhaustive search, one-off script outside the repository: line-ups of 0 to 4 units, 6 to 3 operations deep, every operation, with and without `settle`: 332 579 states, no lock, no double turn, no interrupted turn, allies last.
- Same script, against the module of `34d9b84`: every line-up of 1 to 5 units with a friendly, nobody hidden, removed, fallen or changing side, take, end, cancel, next round and one join: 160 253 states with the same acting unit, choices, order, rejection codes and round ends. The committed test does this against the legacy arithmetic, at random.
- 19 deliberate faults, one at a time: 18 caught, one not (`side` not recorded by `takeTurn`); a test added for it catches it. All temporary edits restored.

**Not verified:** anything in Foundry; the module still has no caller. Storage of `turn` in `combat.system` is untried.

**Extra bugs fixed**

- F1.1 to F1.4 of the WP-011 gate: first unit of a round hidden or deleted during its turn; combatants deleted in general; a friendly joining a fight without friendlies; a reveal that stopped a turn.
- The previous unit got its turn back when the last unit of the choosing side was hidden, removed or changed side.
- Cancel could offer the turn to both sides at once.
- A unit revived or changing side while its side was choosing could be refused until the next go, and an ally could go before a revived character, against Q24. It may now go at once, as a unit that joins always could.
- Findings F3 and F4: no exclusions are left, and the function F4 was about is gone.

**Points with two reasonable rules** (none can lock a fight or cost a turn)

1. _A unit changes side during its own turn: who goes next?_ Friendly a, b; hostile v, x. a acts; v takes its turn and turns friendly; v ends. Kept as in the legacy: x goes, because v now counts as friendly. The other reading: the turn was the hostile side's, so b goes.
2. _The last unit able to act falls, is hidden or removed: does the round end by itself?_ a has acted; x, the only one left, is choosing and is marked fallen. Now the GM presses End Turn, so a wrong click can be undone. The other reading: the next round opens at once, and looming goals tick.

**Docs updated:** rules-spec §8 and Q18–Q22 ("Implemented"). Outside this package, proposed text for architecture §3:

> `rules/turn-order.mjs` is a pure state machine. The record of the round, `{ side, acting, acted[], started[] }`, is stored whole in `combat.system` (ADR-0008). Facts about the units, `{ id, faction, isAlly, defeated, hidden }[]`, are read from the documents at every call. Transitions `start`, `takeTurn`, `endTurn`, `cancelTurn`, `nextRound` and `settle` each return the new record, the effects to carry out (`startOfTurn`, `roundEnded`) and, when not allowed, a `rejected` code. Whose turn it is and who may go is always worked out from both, so nothing the GM does to a combatant can lock the fight.

The roadmap entry of WP-016 still names `changeFaction` and items of the old state.

## Gate

**Verdict:** **pass with follow-ups** (lead-quality, 2026-12-22, working tree on `34d9b84`). The goal is met: I found no lock-up, no double turn, no lost turn, no ally before a character and no repeated start of turn, whether `settle` is called, missed, late or repeated. No change to `src/rules/turn-order.mjs` is asked for. F1 is a sentence of rules-spec §8 that does not describe the code; correct it before the commit.

**Checks run**

| Check | Result |
| --- | --- |
| `npm run lint` · `npm run check:boundaries` | exit 0, no findings · "layer boundaries ok" |
| `npx prettier --check`, the module and its test | clean |
| `npm run test -- tests/rules/turn-order.test.mjs` | 1 file, 58 tests, all pass |
| Own exhaustive search, own ledger: every line-up of 0 to 4 units, 7 to 4 operations deep; take, end, cancel, next round, settle, join, remove, fall, revive, hide, show, change side; each GM change both with and without `settle` | 440 925 states, 1 964 766 steps, no violation. `settle` is idempotent and never changes who acts or may go |
| Own random walk, up to 14 units, `settle` after 0, 10, 50 and 100 % of the changes, plus late and double calls | 2 400 000 steps, about 420 000 rounds, no violation |
| Ordinary rounds with joins, against `34d9b84` **and** the unmodified legacy classes with its real tracker template | 136 277 operations: same acting unit, choices, order, rejection codes, round ends and buttons |
| Everything else against `34d9b84`, 150 000 mixed fights, first difference sorted by operation | differences in lock-ups, turns that came back or were taken over, reveals, revivals, and cancels that offered the wrong units. All follow from Q18–Q21 or the Result's list of extra bugs |
| §8 implemented from its text alone, compared after each operation | one difference (F1). With that one rule changed: 2 400 000 operations, none |
| Own mutations in a scratch copy | 50 made, 47 caught, 3 survived (F4) |

**Findings**

- **F1 · `docs/rules-spec.md` §8.5: a side that lost the choice gets it back, the text says it waits.** The text: "If nobody on the choosing side can act any more, the other side chooses", and a unit on the other side "waits for that side's next go". In the code the other side only stands in; `turn.side` is unchanged. Friendly a, b; hostile x. a acts and ends; x is choosing and falls: b may go. Now hostile y joins (or x is revived, or revealed): y may go and b is refused with `wrongSide`. If x had fallen _before_ a ended its turn, b would keep the choice when y joins. Nobody loses a turn. The code's rule makes a wrong click undoable, the reason given in Q27, so I would change the text: "the other side chooses until the first has somebody who can act again". If the owner should decide, it belongs with Q27.
- **F2 · Q26 also covers cancel.** a acts and ends; hostile v takes its turn, turns friendly, and the turn is cancelled: the friendly side chooses (b, v) and hostile x waits. §8.8 "its side chooses again" reads either way. The answer to Q26 should settle both cases.
- **F3 · For WP-016, not in the Result.**
  1. _There is no "not started" state._ The empty record is a running round: `takeTurn` accepts it. A `turn` that is null or `{}` makes every function throw, although the header says none does. The old code `noSideChoosing` covered this. The Combat class must check that the fight has begun, and store the whole record at the start.
  2. _A combatant deleted and added again acts again in the same round_, with a second start of turn: Foundry gives it a new id (`TokenDocument.createCombatants` passes none). a acts, is taken out of the fight and put back, x acts: a may go. The legacy did the same. Either accept it or match by token id; the module cannot tell.
  3. _A missed `settle` after a change of side has a second effect:_ a takes its turn, turns hostile (not settled), is deleted: the hostile side goes next instead of the friendly one. No lock.
  4. The WP-016 entry of the roadmap refers to "What WP-016 must know"; the heading in the Result is "For WP-016".
- **F4 · Three small behaviours have no test.** `endTurn` and `cancelTurn` return the very object given when they reject, also when the acting unit was hidden and not settled (`turn-order.mjs:156`, `:177`); and which side is recorded when nobody can act (`:47`). All three are correct today.

**The stored record.** Ids of deleted combatants do no harm: they are ignored, and gone with the next round. A combatant restored under its own id keeps "has acted". An empty fight, or one where all are fallen, hidden or deleted, only allows End Turn or Next round, each of which counts as a round, so looming goals tick. Duplicate ids and an `acting` that names nobody are tolerated. Damage that does cost turns needs a hand edit or a wrong schema default: `side: ""` with only hostiles left ends the round at once. Give `side` its two choices and "friendly" as the initial value.

Q18–Q22 rows and architecture §3 match the code.

**Follow-ups:** F1, F2 and F3.4 are text for the orchestrator. F3.1 to F3.3 belong in the WP-016 entry. F4 is for lead-engine, whenever the test is next opened.

**Not verified**

- Anything in Foundry: the module still has no caller, and storing `turn` in `combat.system` is untried. That a re-added combatant gets a new id was read in the installed v14 source, not observed.
- `npm run check`, the full test suite and the build: excluded by the package's limits.
- Two changes arriving at once, or a deletion and `settle` as two separate writes seen by other clients.
- The lead's figures (332 579 states, 160 253 states, 19 faults, 10 seeds) were not repeated; own tools were used.
- No separate code-reviewer was used; the gate was done by lead-quality alone.

## Acceptance by the orchestrator

2026-12-22. F1 and F2 fixed in rules-spec, F3 added to the WP-016 entry, F4 noted on the board. Full test suite, lint, format and boundaries run by the orchestrator; no build, because the WP-013 gate is using `dist/`. Owner told.
