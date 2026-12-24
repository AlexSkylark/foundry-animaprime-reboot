# WP-021 · Apply the owner's strike decisions

|                 |                                                         |
| --------------- | ------------------------------------------------------- |
| **Lead**        | lead-engine                                             |
| **State**       | done                                                    |
| **Base commit** | `c0434e1`                                               |
| **Branch**      | shared working tree on `main`; the orchestrator commits |
| **Depends on**  | WP-010 (done)                                           |

## Goal

`resolveStrike` follows the owner's decisions on Q13 and Q16 instead of the legacy accidents that WP-010 pinned, so the action pipeline (WP-014) is built on final strike rules.

## Read first

- `docs/rules-spec.md` §4 and Q13–Q16 of §10. The Gate section of `work/packages/WP-010-strike-and-achievement-rules.md` (F1, F3).
- `src/rules/strike.mjs` (`readDice`, `voidSuccesses`), `tests/rules/strike.test.mjs`.

## Scope

**In** — this package owns `src/rules/strike.mjs`, `tests/rules/strike.test.mjs`, `docs/rules-spec.md` §4 and rows Q13 and Q16 of §10, this file.

1. A voided success never causes threat, whatever voided it.
2. The threat cap counts the ability dice **rolled** (weakness doubling included, resisted dice excluded), whether or not their success was voided.
3. Order as in §4: weakened takes one success first, then a lower scale takes its share of what is left. They never take the same die, so the unvoided successes add up to `successes` when scale ≤ 1. Dice are voided from the end of the pool.
4. The four test gaps of F3.

**Out** — achievements' behaviour, §8 and the other rows of rules-spec, every other file.

## Acceptance

- [x] Lint, format check, layer boundaries and `npm run test` pass (commands under Decisions).
- [x] A test for each decision, among them the owner's own case: weakened, ability dice 5, 5, 1, equal scale, no hit → 1 threat.
- [x] Property test, over exhaustive small pools: a strike with zero successes never causes threat; for scale ≤ 1 the unvoided successes equal `successes`.
- [x] Hit, wounds, `successes`, `modifier` and `total` are unchanged from WP-010 in every case; only threat gain and per-die detail may differ.
- [x] Achievement results are unchanged.
- [x] rules-spec §4 describes the code, checked by implementing it from the text alone; Q13 and Q16 say "Implemented".
- [x] The four F3 mutations are caught.

## Decisions and context

- Owner, 2026-12-22, on Q13: "não ganha threat. O ataque entra como missed". On weakened with 5, 5, 1: "ganha 1 de threat. Se isso não ocorria antes, era bug". On Q16: the cap should not shrink.
- Scale above 1 still multiplies the gain and the cap, as in §4; only which dice count changes.
- WP-001 is testing `dist/` in Foundry and WP-011 (`turn-order.mjs`) is in its gate, in this same tree. No commits, branch switches, stashes or resets. Do not run `npm run build`, `npm run check` or `npm run format`; use `npm run lint`, `npm run check:boundaries`, `npm run test` and `npx prettier` on your own files.

---

## Plan

Done by the lead, without workers: one private function changes.

1. Replace the legacy pins of Q13 and Q16 with tests of the decisions; add the property test and the F3 cases. See them fail on the old code.
2. `strike.mjs`: void weakened first, then scale, from the end; only unvoided natural successes gain; cap from the dice rolled.
3. rules-spec §4 and rows Q13, Q16.
4. Scratch checks: compare with `c0434e1`, implement §4 from its text and compare, mutate.

## Result

**Changed:** `src/rules/strike.mjs` (`readDice`; `voidSuccesses` replaced by `voidLastSuccesses`), `tests/rules/strike.test.mjs`, `docs/rules-spec.md` §4 and rows Q13 and Q16, this file. No exported signature or result shape changed.

- A voided success never gains threat, whatever voided it. `dice[].gains` can no longer be true on a voided die.
- The cap counts the ability dice rolled.
- Weakened voids the last success, then a lower scale voids its share of the rest, never the same die.
- The legacy pins of Q13 and Q16 are gone from the tests; the four F3 cases, the owner's case and three property tests are in.

**Verified** (each line names the command run or the observation made):

- `npm run lint`: exit 0. `npm run check:boundaries`: "layer boundaries ok". `npx prettier --check` on both `.mjs` files: clean.
- `npm run test`: 194 tests in 7 files pass; 84 of them in `strike.test.mjs` and `targets.test.mjs`.
- The new tests fail on the `c0434e1` code: 7 failures, covering each decision and all three properties.
- Scratch comparison with `c0434e1` (not committed): 781 424 strikes, 581 424 of them from an enumeration of small pools. Hit, miss, wounds, successes, modifier, total and scale bonus equal in all. Threat gain differs in 102 169 (37 737 higher, 64 432 lower), only when the owner is weakened or below the target's scale; every other strike is identical down to the die detail. 200 000 achievements: identical.
- rules-spec §4 implemented from its text in the same script: hit, miss, wounds, successes, total and threat gain equal in all 781 424 strikes. The lead wrote both, so it is not an independent reading.
- 19 mutations of `strike.mjs` in a scratch copy, the four of F3 among them: all caught.

**Not verified:** anything in Foundry; the functions still have no caller. `npm run check`, build and format scripts were not run, per Decisions.

**Left open by the decisions:** far below the target's scale the cap itself can be 0, because the scale still multiplies it. 2 ability and 2 strike dice, all successes, two steps below (¼), no hit: 1 success is left, the cap is floor((2 + 1) × ¼) = 0, so 0 threat although the strike is not a miss. One step below (½), 2 ability and 4 strike dice, all successes: 3 successes left, cap 1, so 1 threat. Implemented as §4 states; unchanged by Q16.

**Docs updated:** rules-spec §4 (new "Voided successes" paragraph, Outcome, the owner's example; the paragraph on legacy bookkeeping removed) and rows Q13 and Q16, now "Implemented".

## Gate

**Verdict:** **pass** (lead-quality, 2026-12-22, working tree on `fa89ac9`, compared with the code of `c0434e1`). No findings and no follow-ups. Every acceptance criterion was checked independently of the lead's scripts, except the full `npm run test` (see Not verified).

**Checks run**

| Check | Result |
| --- | --- |
| `npm run lint` · `check:boundaries` · `check:i18n` | exit 0 each |
| `npx prettier --check` on the two `.mjs` files | clean |
| `npx vitest run` on `strike.test.mjs` and `targets.test.mjs` | 84 tests, all pass |
| New code against `c0434e1`: enumerated small pools plus 150 000 random ones | 273 480 strikes: pool, hit, miss, wounds, successes, modifier, total and scale bonus equal in all |
| Where threat differs | 24 799 strikes (11 324 higher, 13 475 lower), all with a weakened owner or below the target's scale; every other strike is identical down to the die detail |
| Achievements against `c0434e1`, negative modifiers included | 150 000: pool and result identical |
| New code against the unmodified legacy `attackRoll` | 130 820 strikes: hit, successes and wounds equal; 19 180 more are cases the legacy cannot run (Q14, Q15) |
| Rules-spec §4 implemented from its text alone, rewritten for this gate | equal to the code in all 273 480 strikes: outcome, threat gain and which dice keep their success |
| Owner's case: weakened, 5, 5, 1, equal scale, no hit | 1 success, 1 threat, not a miss |
| Mutations in a scratch copy | 47 made, 47 caught, among them the four of F3 and "scale before weakened" |
| New tests on the `c0434e1` code | 7 fail, as the Result says: each decision and all three properties |

The exported functions of `strike.mjs` and `targets.mjs` are unchanged. Q25 reproduces as described (1 success, 0 threat, not a miss) and is an open question, not a defect.

**Not verified**

- Anything in Foundry: the functions have no caller.
- `npm run check`, the build and the full `npm run test`: other packages are being edited in this tree. The orchestrator runs the full check before accepting.
- No separate code-reviewer was used; the gate was done by lead-quality alone.

## Acceptance by the orchestrator

2026-12-22. Gate passed without findings. Full test suite, lint, format and boundaries run by the orchestrator; no build, because WP-013 is using `dist/`. Owner told; Q25 (threat cap rounding down to 0) brought to them.
