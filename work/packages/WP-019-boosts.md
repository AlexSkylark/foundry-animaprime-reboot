# WP-019 · Boosts in the pipeline

|                 |                                                   |
| --------------- | ------------------------------------------------- |
| **Lead**        | lead-engine                                       |
| **State**       | in progress                                       |
| **Base commit** | the first commit of the branch                    |
| **Branch**      | `wp/019-boosts`, in a working copy of its own     |
| **Depends on**  | WP-014, 016, 022 (built) · **Blocks** merging 027 |

## Goal

A boost that was paid does something: it is armed, adds itself to the unit's next action, and is given back when the turn is cancelled.

## Read first

- rules-spec §4, §6, §7, Q6, Q9, Q31, Q37 · ADR-0004, 0005, 0008 · architecture §2 and §6 · Results of WP-014, 016, 022 ("For the next packages") · WP-024 decision 21 (`disarmed`) · WP-025 F3 · `src/net/use-action.mjs` (`armedBoost`, `scriptsOf`), `scripted-action.mjs`, `ledger.mjs`, `fight.mjs` (`cancelTurn`), `src/gm.mjs`
- The legacy boost, for what the action types of a boost allow: `reference/legacy-v11/` (read only)

## Scope

**In:**

- Arm: a boost used is paid and stays with that unit (`unit.id`), not with the actor or whoever strikes next (F3). It is kept where a reload and a change of GM do not lose it.
- Restrict: while armed, only actions of its `actionTypes` may be used; the refusal names the boost.
- Combine: its script runs before the action's own; the sums of Q31. A boost with a _before_ makes the boosted card one that must be opened, so `useItem` asks with `open` for it too.
- End: when the unit's next action resolves. Only that unit's action ends it.
- Cancel the turn or retract the boost: disarmed, and its charge refunded (Q6), once only. A way to retract, for whom the rules allow, with a plain button until WP-037, 038.
- `disarmed` in the ledger is written by the block that exists for it.
- The conditions of §6 that touch an action (supported, shielded, hexed): check that each row has a test through the whole pipeline, and add what is missing. What already works is not rebuilt.

**Out:** triggers, durations, choices (WP-027), looks (WP-037, 038), the hotbar.

**Files:** `src/net`, `src/data` where the armed boost is stored, own tests, own keys in `lang/`. **`gm.mjs` has 143 bytes left**: new code goes into `scripted-action.mjs` or a file of its own that is loaded on demand.

## Acceptance

- [ ] `npm run check` passes in your copy
- [ ] A test for each step of the life of a boost: armed, refused action, combined, ended, cancelled, retracted, disarmed by an enemy
- [ ] Two units with a boost at once; two tokens of one linked actor; a reaction of somebody else in between; the unit wounded, knocked out or removed while armed; the fight ends
- [ ] No double refund: the same request twice, or cancel after retract
- [ ] Power Strike does what its text says
- [ ] A player cannot arm, keep or refund a boost by a hand-made request
- [ ] The limits of architecture §6
- [ ] Steps for Foundry with the expected result

## Decisions and context

- To ask, with a recommendation: is the charge of a boost lost to an enemy refunded? What does a boost do on a maneuver or a power?
- You work in a copy of the project of your own (`.local/wt/019`, branch `wp/019-boosts`): run the whole `npm run check` and builds there, never `npm run link`. Do not commit; the orchestrator commits and merges.
- Foundry and the browser are shared, one team at a time. Build and test without them, write the steps for Foundry into the Result, and say when you are ready to look.
- A rule that is not settled: build the plainest way, pin it with a test, and list it in the Result with a recommendation. Only the owner decides rules.

## Result

_To be filled in by the lead._
